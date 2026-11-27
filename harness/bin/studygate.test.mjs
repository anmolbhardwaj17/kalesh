// Tests for the layout study gate (P2-147): the pure logic of studygate.mjs, the facts files of the repo, and task.mjs start
// on a scratch copy of the harness (HARNESS_ROOT, HARNESS_STATE=local) so the real state is never touched.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FACT_KINDS, GATED_TYPES, LIGHTS, entriesOfZone, entriesOfArea, factsProblems, loadStudyContext, namedZones, zonesOfTask, resolveZone, zoneStatus, studyGate, placesOf, statusLine } from './studygate.mjs';
import { FACT_KINDS as ZONEFIT_KINDS, checkFactsFile } from '../../tools/bake/areas/zonefit.ts';
import * as target from '../../tools/benchmark/target.mjs';

vi.setConfig({ testTimeout: 30000 });

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const TASK = path.join(HERE, 'task.mjs');
const GATE = path.join(HERE, 'studygate.mjs');

const fact = (id, extra = {}) => ({ id, text: `the fact ${id} holds in the area`, source: 'section 1', check: null, ...extra });
const factsFile = (area, zones, facts = [fact('a'), fact('b')]) => ({ area, study: `harness/design/areas/${area}_layout.md`, zones, facts });
const frame = (id) => ({ id, kind: 'game', file: `harness/design/reference/games/${id}.jpg`, why: 'x', signed: null });
const boardEntry = (id, zones, areas, lights = { day: 1, dusk: 1, night: 1 }) => ({ id, zones, areas,
  lights: Object.fromEntries(Object.entries(lights).map(([l, n]) => [l, { frames: Array.from({ length: n }, (_, i) => frame(`${id}_${l}_${i}`)) }])) });

/** A scratch repo: area alpha complete in zone XA-01, beta without a blueprint (XB-01), gamma without target frames (XC-01),
 * delta without a study (XD-01), eps with a dusk light missing (XE-01). */
function scratchRepo(root) {
  const w = (rel, v) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v)); };
  const areas = ['alpha', 'beta', 'gamma', 'delta', 'eps'];
  w('harness/data/areas/areas.geojson', { type: 'FeatureCollection', features: areas.map((id) => ({ type: 'Feature', properties: { id }, geometry: { type: 'Polygon', coordinates: [] } })) });
  w('harness/data/zones.json', { zones: ['XA-01', 'XB-01', 'XC-01', 'XD-01', 'XE-01', 'XF-01'].map((id) => ({ id, name: id })) });
  const zoneOf = { alpha: 'XA-01', beta: 'XB-01', gamma: 'XC-01', delta: 'XD-01', eps: 'XE-01' };
  for (const a of areas) {
    if (a !== 'delta') w(`harness/design/areas/${a}_layout.md`, `# Layout study ${a}\n`);
    w(`harness/design/areas/${a}_layout_facts.json`, factsFile(a, [zoneOf[a]]));
    if (a !== 'beta') w(`harness/data/blueprints/${a}.json`, { area: a, blocks: [{ id: 'A1', ring: [], type: 'shop_house', floors: 2 }] });
  }
  w('harness/data/blueprints/_format.json', { area: '<area id>', blocks: [] });
  w('harness/data/target_board.json', { version: 1, lights: ['day', 'dusk', 'night'], districts: [
    boardEntry('xa', ['XA-01'], ['alpha']), boardEntry('xb', ['XB-01'], ['beta']), boardEntry('xd', ['XD-01'], ['delta']),
    boardEntry('xe', ['XE-01'], ['eps'], { day: 2, dusk: 0, night: 1 }),
  ] });
}

const task = (id, title, extra = {}) => ({ id, phase: 'P2', title, desc: '', accept: [], deps: [], agent: 'builder', priority: 3, kind: 'feature', status: 'todo', attempts: 0, notes: [], ...extra });

describe('studygate.mjs pure logic', () => {
  let root; let ctx;
  beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'studygate-')); scratchRepo(root); ctx = loadStudyContext(root); });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('the check kinds are the ones zonefit.ts runs', () => {
    expect(FACT_KINDS).toEqual([...ZONEFIT_KINDS]);
    expect(GATED_TYPES).toEqual(['area', 'landmark']);
  });

  it('the board lookups are the ones of tools/benchmark/target.mjs', () => {
    expect(LIGHTS).toEqual(target.LIGHTS);
    const board = JSON.parse(fs.readFileSync(path.join(REPO, 'harness/data/target_board.json'), 'utf8'));
    for (const z of ['PD-01', 'RL-01', 'XA-01']) expect(entriesOfZone(board, z)).toEqual(target.entriesOfZone(board, z));
    for (const a of ['chandni_chowk_main', 'cp_inner_circle', '', undefined]) expect(entriesOfArea(board, a)).toEqual(target.entriesOfArea(board, a));
    expect(entriesOfZone(ctx.board, 'XA-01').map((e) => e.id)).toEqual(['xa']);
  });

  it('factsProblems: names the wrong area, a missing study, bad zones, twice ids, short text, unknown kinds, no facts', () => {
    expect(factsProblems(factsFile('alpha', ['XA-01']), 'alpha')).toEqual([]);
    expect(factsProblems(factsFile('beta', []), 'alpha')[0]).toContain('file name says alpha');
    expect(factsProblems({ ...factsFile('alpha', []), study: 'x.md' }, 'alpha')).toEqual(['study must name the layout study file']);
    expect(factsProblems(factsFile('alpha', ['cp one']), 'alpha')[0]).toContain('block zone ids');
    expect(factsProblems(factsFile('alpha', [], [fact('a'), fact('a')]), 'alpha')[0]).toContain('twice');
    expect(factsProblems(factsFile('alpha', [], [{ id: 'a', text: 'short', source: 's', check: null }]), 'alpha')[0]).toContain('needs its text');
    expect(factsProblems(factsFile('alpha', [], [fact('a', { check: { kind: 'no_railings' } })]), 'alpha')[0]).toContain('unknown check kind');
    expect(factsProblems(factsFile('alpha', [], [fact('a', { check: { kind: 'max_floors', floors: 3 } })]), 'alpha')).toEqual([]);
    expect(factsProblems(factsFile('alpha', [], []), 'alpha')).toEqual(['no facts']);
    expect(factsProblems(factsFile('omega', []), 'omega', new Set(['alpha']))[0]).toContain('no drawn area');
    expect(factsProblems(null, 'alpha')).toEqual(['not a JSON object']);
  });

  it('loadStudyContext reads studies, facts, blueprints (not _format) and the board', () => {
    expect([...ctx.studies].sort()).toEqual(['alpha', 'beta', 'eps', 'gamma']);
    expect(Object.keys(ctx.blueprints).sort()).toEqual(['alpha', 'delta', 'eps', 'gamma']);
    expect(ctx.zoneIds.has('XF-01')).toBe(true);
    expect(ctx.areaIds.has('delta')).toBe(true);
  });

  it('zones of a task: --zone wins, then the task fields, then ids in the title (whole words only)', () => {
    expect(namedZones('Area pass: XA-01 and the beta lanes, not alphabet or XZ-99', ctx)).toEqual(['XA-01', 'beta']);
    const t = task('P2-001', 'Area pass: XA-01', { zones: ['XB-01'] });
    expect(zonesOfTask(t, ctx)).toEqual({ zones: ['XB-01'], from: 'task' });
    expect(zonesOfTask(t, ctx, 'XC-01, gamma,XC-01')).toEqual({ zones: ['XC-01', 'gamma'], from: '--zone' });
    expect(zonesOfTask(task('P2-002', 'Area pass: XA-01'), ctx)).toEqual({ zones: ['XA-01'], from: 'title' });
    expect(zonesOfTask(task('P2-003', 'Interior kit'), ctx)).toEqual({ zones: [], from: 'title' });
  });

  it('resolveZone: a block zone maps to the areas whose facts list it; an area to its zones; else unknown', () => {
    expect(resolveZone('XA-01', ctx)).toEqual({ kind: 'zone', areas: ['alpha'], zones: ['XA-01'] });
    expect(resolveZone('alpha', ctx)).toEqual({ kind: 'area', areas: ['alpha'], zones: ['XA-01'] });
    expect(resolveZone('XF-01', ctx)).toEqual({ kind: 'zone', areas: [], zones: ['XF-01'] });
    expect(resolveZone('nowhere', ctx).kind).toBe('unknown');
  });

  it('zoneStatus: complete, and each missing part named', () => {
    expect(zoneStatus('XA-01', ctx)).toMatchObject({ ok: true, missing: [], frames: { perLight: { day: 1, dusk: 1, night: 1 } } });
    expect(zoneStatus('alpha', ctx).ok).toBe(true);
    expect(zoneStatus('XB-01', ctx).missing).toEqual(['beta: blueprint harness/data/blueprints/beta.json']);
    expect(zoneStatus('XC-01', ctx).missing).toEqual(['target frames: no target board entry names XC-01 or gamma']);
    expect(zoneStatus('XD-01', ctx).missing).toEqual(['delta: layout study harness/design/areas/delta_layout.md']);
    expect(zoneStatus('XE-01', ctx).missing).toEqual(['target frames for dusk (board entries xe)']);
    expect(zoneStatus('XF-01', ctx).missing[0]).toContain('a layout study that covers XF-01');
    expect(zoneStatus('nowhere', ctx).missing[0]).toContain('neither a block zone');
  });

  it('names the zone place of a blueprint (P2-366): the zone asked about only, every place for an area; no place is not missing', () => {
    expect(placesOf({ area: 'a', blocks: [], golden: { zone: 'XA-01' }, pd02: { zone: 'XA-02' }, _doc: { zone: 'X' }, restyle: { x: 1 } })).toEqual({ 'XA-01': 'golden', 'XA-02': 'pd02' });
    expect(placesOf(null)).toEqual({});
    fs.writeFileSync(path.join(root, 'harness/data/blueprints/alpha.json'), JSON.stringify({ area: 'alpha', blocks: [{ id: 'A1', ring: [], type: 'shop_house', floors: 2 }], xa01: { zone: 'XA-01', plots: [] }, other: { zone: 'XF-01' } }));
    const c = loadStudyContext(root);
    const z = zoneStatus('XA-01', c);
    expect(z.parts[0].places).toEqual([{ zone: 'XA-01', place: 'xa01' }]);
    expect(statusLine(z)).toBe('XA-01 [zone]: alpha (study ok, facts 2, blueprint ok, place xa01); target frames day 1, dusk 1, night 1 from xa: READY');
    expect(statusLine(zoneStatus('alpha', c))).toContain('blueprint ok, place xa01 (XA-01), other (XF-01))');
    expect(statusLine(zoneStatus('XE-01', c))).toContain('eps (study ok, facts 2, blueprint ok);');
  });

  it('the real repo: PD-02 is ready on the pd02 place of chandni_chowk_main and its own board entry (P2-366)', () => {
    const c = loadStudyContext(REPO);
    const s = zoneStatus('PD-02', c);
    expect(s.ok).toBe(true);
    expect(s.parts.find((p) => p.area === 'chandni_chowk_main').places).toEqual([{ zone: 'PD-02', place: 'pd02' }]);
    expect(s.frames.entries).toContain('pd02_chowk_east');
    // the PD-02 entry names no area, so PD-01 reads none of its frames
    expect(zoneStatus('PD-01', c).frames.entries).not.toContain('pd02_chowk_east');
  });

  it('the real repo: PD-07 has its place pd07 in chandni_chowk_galis and its own board entry in three lights, shared with PD-05 and PD-06 (P2-367)', () => {
    const c = loadStudyContext(REPO);
    const s = zoneStatus('PD-07', c);
    expect(s.parts.find((p) => p.area === 'chandni_chowk_galis').places).toEqual([{ zone: 'PD-07', place: 'pd07' }]);
    expect(s.frames.entries).toEqual(['pd07_old_city_lane']);
    for (const z of ['PD-05', 'PD-06']) expect(zoneStatus(z, c).frames.entries).toContain('pd07_old_city_lane');
    expect(zoneStatus('PD-01', c).frames.entries).not.toContain('pd07_old_city_lane');
  });

  it('the real repo: ST-01 has its place st01 in gb_road_ajmeri_gate and CP-05 its place cp05 in janpath, each with its own board entry in three lights (P2-368, P2-390)', () => {
    const c = loadStudyContext(REPO);
    for (const [zone, area, place, entry] of [['ST-01', 'gb_road_ajmeri_gate', 'st01', 'st01_transit_forecourt'], ['CP-05', 'janpath', 'cp05', 'cp05_janpath_market']]) {
      const s = zoneStatus(zone, c);
      expect(s.parts.find((p) => p.area === area).places).toEqual([{ zone, place }]);
      expect(s.frames.entries).toEqual([entry]);
    }
    // neither entry reaches the neighbour that shares its area
    expect(zoneStatus('ST-02', c).frames.entries).not.toContain('st01_transit_forecourt');
    expect(zoneStatus('CP-04', c).frames.entries).not.toContain('cp05_janpath_market');
  });

  it('a broken facts file or blueprint counts as missing; an open-ground blueprint with only clear rings counts', () => {
    fs.writeFileSync(path.join(root, 'harness/design/areas/alpha_layout_facts.json'), JSON.stringify(factsFile('alpha', ['XA-01'], [])));
    fs.writeFileSync(path.join(root, 'harness/data/blueprints/gamma.json'), '{ not json');
    const c = loadStudyContext(root);
    expect(zoneStatus('alpha', c).missing).toEqual(['alpha: a valid facts file harness/design/areas/alpha_layout_facts.json (no facts)']);
    expect(zoneStatus('gamma', c).missing).toContain('gamma: a valid blueprint harness/data/blueprints/gamma.json (not valid JSON)');
    fs.writeFileSync(path.join(root, 'harness/data/blueprints/gamma.json'), JSON.stringify({ area: 'gamma', blocks: [], clear: [[[77.2, 28.6]]] }));
    expect(areaBlueprintOk(loadStudyContext(root), 'gamma')).toBe(true);
    fs.writeFileSync(path.join(root, 'harness/data/blueprints/gamma.json'), JSON.stringify({ area: 'gamma', blocks: [] }));
    expect(areaBlueprintOk(loadStudyContext(root), 'gamma')).toBe(false);
  });

  it('studyGate: other types and resumed tasks pass untouched; bad flags exit 2; refusals exit 1; force is recorded', () => {
    expect(studyGate(task('A', 'Tooling: XB-01', { type: 'tooling' }), ctx)).toEqual({ gated: false });
    expect(studyGate(task('A', 'Area pass: XB-01'), ctx)).toEqual({ gated: false }); // no type: not gated
    expect(studyGate(task('A', 'Area pass: XB-01', { type: 'area', status: 'doing' }), ctx)).toEqual({ gated: false });
    const area = task('P2-010', 'Area pass: XB-01', { type: 'area' });
    expect(studyGate(area, ctx, { zone: true }).exit).toBe(2);
    expect(studyGate(area, ctx, { force: true }).exit).toBe(2);
    const r = studyGate(area, ctx);
    expect(r.exit).toBe(1);
    expect(r.error).toContain('start P2-010 refused');
    expect(r.error).toContain('blueprint harness/data/blueprints/beta.json');
    expect(studyGate(area, ctx, { zone: 'XA-01' })).toMatchObject({ gated: true, ok: true, zones: ['XA-01'], from: '--zone' });
    expect(studyGate(area, ctx, { zone: 'XA-01,XB-01' }).exit).toBe(1); // every zone must be complete
    expect(studyGate(task('P2-011', 'Landmark: the tower', { type: 'landmark' }), ctx).error).toContain('names no zone');
    const f = studyGate(area, ctx, { force: 'the owner asked for a quick fix' });
    expect(f.forced).toEqual({ reason: 'the owner asked for a quick fix', zones: ['XB-01'], missing: ['XB-01: beta: blueprint harness/data/blueprints/beta.json'] });
    expect(studyGate(task('P2-012', 'Interior kit', { type: 'area' }), ctx, { force: 'not about one zone' }).forced.missing[0]).toContain('names no block zone');
  });
});

const areaBlueprintOk = (ctx, area) => !!ctx.blueprints[area] && !ctx.blueprints[area].problems.length;

describe('the facts files of the repo', () => {
  it('every layout study has a valid facts file that zonefit.ts accepts too, with zones; the CP corrections are in', () => {
    const ctx = loadStudyContext(REPO);
    expect(ctx.studies.size).toBeGreaterThanOrEqual(11);
    const geo = JSON.parse(fs.readFileSync(path.join(REPO, 'harness/data/areas/areas.geojson'), 'utf8'));
    const ids = new Set(geo.features.map((f) => f.properties.id));
    for (const a of ctx.studies) {
      const f = ctx.facts[a];
      expect(f, `${a} has a facts file`).toBeTruthy();
      expect(f.problems, a).toEqual([]);
      expect(checkFactsFile(f.file, a, ids), a).toEqual([]);
      expect(f.file.zones.length, `${a} names its block zones`).toBeGreaterThan(0);
      for (const z of f.file.zones) expect(ctx.zoneIds.has(z), `${a}: ${z} is a block zone`).toBe(true);
    }
    const inner = ctx.facts.cp_inner_circle.file.facts;
    const byId = Object.fromEntries(inner.map((x) => [x.id, x]));
    expect(byId.middle_circle_no_colonnade.source).toMatch(/#289.*#299/);
    expect(byId.middle_circle_no_colonnade.text).toContain('no colonnade');
    expect(byId.central_park_no_railings.source).toContain('#342');
    expect(byId.middle_circle_not_thin.source).toContain('#299');
    expect(ctx.facts.cp_outer_circle.file.facts.find((x) => x.id === 'middle_circle_back_sides').source).toContain('#289');
  });

  it('the golden street block PD-01 maps to its two studied areas and has its target frames', () => {
    const s = zoneStatus('PD-01', loadStudyContext(REPO));
    expect(s.areas).toEqual(['chandni_chowk_main', 'red_fort_surroundings']);
    expect(s.frames.missingLights).toEqual([]);
  });
});

describe('studygate.mjs CLI', () => {
  const cli = (...a) => spawnSync(process.execPath, [GATE, ...a], { cwd: REPO, encoding: 'utf8' });
  it('--help prints the usage; a wrong flag or command prints it and exits 2', () => {
    const h = cli('--help');
    expect(h.status).toBe(0);
    expect(h.stdout).toContain('usage: node harness/bin/studygate.mjs');
    for (const bad of [['status', '--zonez', 'x'], ['check', '--json'], ['frob'], []]) {
      const r = cli(...bad);
      expect(r.status, bad.join(' ')).toBe(2);
      expect(r.stdout).toContain('usage: node harness/bin/studygate.mjs');
    }
  });
  it('check passes on the repo; status names what a zone lacks', () => {
    const c = cli('check');
    expect(c.status, c.stdout).toBe(0);
    expect(c.stdout).toContain('0 bad; 0 layout studies without a facts file');
    const s = cli('status', 'RL-01', '--json');
    expect(s.status).toBe(0);
    const [rl] = JSON.parse(s.stdout);
    expect(rl).toMatchObject({ id: 'RL-01', kind: 'zone', areas: ['india_gate_kartavya_path'] });
  });
});

describe('task.mjs start enforces the study gate', () => {
  let root;
  const run = (...a) => spawnSync(process.execPath, [TASK, ...a], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const file = (...p) => path.join(root, 'harness', ...p);
  const backlog = () => JSON.parse(fs.readFileSync(file('state', 'backlog.json'), 'utf8'));
  const get = (id) => backlog().tasks.find((t) => t.id === id);
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'studygate-task-'));
    scratchRepo(root);
    for (const d of ['state', 'reports', 'requests']) fs.mkdirSync(file(d), { recursive: true });
    fs.writeFileSync(file('kit.config.json'), JSON.stringify({ game: 'T', owner: 'Anmol' }));
    fs.writeFileSync(file('data', 'milestones.json'), JSON.stringify({ milestones: [] }));
    fs.writeFileSync(file('state', 'state.json'), '{}');
    fs.writeFileSync(file('state', 'journal.md'), '');
    fs.writeFileSync(file('state', 'backlog.json'), JSON.stringify({
      phases: [{ id: 'P2', name: 'P2', goal: '', exit: [], milestones: [], status: 'active', planned: true, playtest: [] }],
      tasks: [
        task('P2-001', 'Area pass: XA-01 market front', { type: 'area' }),
        task('P2-002', 'Area pass: XB-01 lanes', { type: 'area' }),
        task('P2-003', 'Landmark: the clock tower', { type: 'landmark' }),
        task('P2-004', 'Area pass: XC-01', { type: 'area' }),
        task('P2-005', 'Area pass: XD-01', { type: 'area' }),
        task('P2-006', 'Tooling for XB-01', { type: 'tooling' }),
        task('P2-007', 'Interior kit', { type: 'area' }),
      ],
    }));
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('refuses a missing blueprint, target frames or study, and allows a complete zone', () => {
    const cases = [['P2-002', 'blueprint harness/data/blueprints/beta.json'], ['P2-004', 'no target board entry names XC-01 or gamma'], ['P2-005', 'layout study harness/design/areas/delta_layout.md']];
    for (const [id, why] of cases) {
      const r = run('start', id);
      expect(r.status, id).toBe(1);
      expect(r.stderr).toContain(`start ${id} refused`);
      expect(r.stderr).toContain(why);
      expect(get(id).status).toBe('todo');
      expect(get(id).attempts).toBe(0);
    }
    const ok = run('start', 'P2-001');
    expect(ok.status, ok.stderr).toBe(0);
    expect(ok.stdout).toContain('started P2-001 (attempt 1) (zones XA-01 ready)');
    expect(get('P2-001').status).toBe('doing');
    expect(fs.readFileSync(file('state', 'journal.md'), 'utf8')).toContain('[zones XA-01: layout study, blueprint and target frames ready]');
    expect(run('start', 'P2-006').status).toBe(0); // tooling is not gated
  });

  it('a task without a zone in its title is refused until --zone names one; --zone is kept on the task', () => {
    const r = run('start', 'P2-003');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('names no zone');
    expect(r.stderr).toContain('--zone');
    expect(run('start', 'P2-003', '--zone', 'XB-01').status).toBe(1);
    const ok = run('start', 'P2-003', '--zone', 'alpha');
    expect(ok.status, ok.stderr).toBe(0);
    expect(get('P2-003').zones).toEqual(['alpha']);
  });

  it('--force-study needs a reason, is recorded on the task, noted and journaled', () => {
    expect(run('start', 'P2-007', '--force-study').status).toBe(2);
    const s = run('start', 'P2-007', '--force-study', 'an interior kit is not about one zone');
    expect(s.status, s.stderr).toBe(0);
    expect(s.stdout).toContain('FORCED without a complete layout study');
    const t = get('P2-007');
    expect(t.forcedStudy).toMatchObject([{ attempt: 1, reason: 'an interior kit is not about one zone', zones: [] }]);
    expect(t.notes.at(-1)).toContain('start forced without a complete layout study');
    expect(fs.readFileSync(file('state', 'journal.md'), 'utf8')).toContain('[FORCED without a complete layout study (no zone): an interior kit is not about one zone]');
  });

  it('a wrong flag on start prints the start usage and exits 2 without touching the state; --help exits 0', () => {
    const before = fs.readFileSync(file('state', 'backlog.json'), 'utf8');
    const r = run('start', 'P2-001', '--zoen', 'XA-01');
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('start: unknown --zoen');
    expect(r.stderr).toContain('start <id> [--approach "..."]');
    expect(run('start', 'P2-001', 'extra').status).toBe(2);
    expect(run('start').status).toBe(2);
    const h = run('start', '--help');
    expect(h.status).toBe(0);
    expect(h.stdout).toContain('--force-study "reason"');
    expect(fs.readFileSync(file('state', 'backlog.json'), 'utf8')).toBe(before);
  });
});

// Tests for the look judge's pure logic (P2-136, tools/judge/packet.mjs): neighbours and boundary sites, the transition
// belts of STAGE2_DISTRICTS.md, boundary poses and the drive on a synthetic raster, the walk pick, the blind order, the
// checks of compare.json and judgement.json (refusals and edge cases) and the unblinded report.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { K } from '../walk/walk.mjs';
import * as P from './packet.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const Z = (id, tiles, district = id.slice(0, 2)) => ({ id, name: `Zone ${id}`, district, tier: 'walkable', tiles });

/** A raster of w x h metres at 1 m, every cell `fill`, ground at y 0. */
function raster(w, h, fill = K.OPEN, x0 = 0, z0 = 0) {
  const N = w * h;
  return { grid: { x0, z0, res: 1, w, h }, cls: new Uint8Array(N).fill(fill), y: new Float32Array(N).fill(0), top: new Float32Array(N).fill(-Infinity), deck: new Float32Array(N).fill(Infinity) };
}
const paint = (r, x0, z0, x1, z1, k, top = 12) => {
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { const c = (z - r.grid.z0) * r.grid.w + (x - r.grid.x0); r.cls[c] = k; if (k === K.BLOCK) r.top[c] = top; }
};

describe('neighbours and boundary sites', () => {
  const A = Z('RL-01', ['0_0', '1_0']);
  const zones = [A, Z('IT-S1', ['2_1']), Z('RL-H1', ['-1_0']), Z('CP-01', ['0_-6']), Z('XX-01', ['1_0', '1_1'])];
  it('a neighbour is within one tile (8 way); far zones are not', () => {
    expect(P.neighboursOf(A, zones).map((n) => [n.id, n.dist])).toEqual([['XX-01', 0], ['IT-S1', 1], ['RL-H1', 1]]);
    expect(P.tileDist(A, zones[3])).toBe(6);
  });
  it('a shared edge wins, then a corner, then a shared tile; the normal points into the neighbour', () => {
    expect(P.boundarySite(A, zones[2])).toEqual({ point: [0, 125], normal: [-1, 0], kind: 'edge', edges: 1 });
    const c = P.boundarySite(A, zones[1], { size: 250, offset: [10, 20] });
    expect(c.kind).toBe('corner');
    expect(c.point).toEqual([510, 270]);
    expect(c.normal[0]).toBeCloseTo(Math.SQRT1_2);
    // XX-01 shares tile 1_0 and touches 0_0 by an edge below: the edge is the site
    const e = P.boundarySite(A, zones[4]);
    expect(e.kind).toBe('edge');
    expect([[1, 0], [0, 1]]).toContainEqual(e.normal);
    expect(e.edges).toBe(2);
    expect(P.boundarySite(Z('ONE', ['5_5']), Z('YY', ['5_5'])).kind).toBe('overlap');
    expect(P.boundarySite(A, zones[3])).toBeNull();
  });
});

describe('transition belts (STAGE2_DISTRICTS.md)', () => {
  const rows = P.parseTransitions(readText('harness/design/map/STAGE2_DISTRICTS.md'));
  it('every row of the real table maps both districts to block codes', () => {
    expect(rows.length).toBeGreaterThanOrEqual(15);
    for (const r of rows) { expect(r.fromCode, r.from).toMatch(/^[A-Z]{2}$/); expect(r.toCode, r.to).toMatch(/^[A-Z]{2}$/); expect(r.crosses.length).toBeGreaterThan(5); }
    expect(rows.find((r) => r.fromCode === 'IT' && r.toCode === 'RL').crosses).toMatch(/Tilak Marg/);
    expect(P.parseTransitions('no table here')).toEqual([]);
  });
  it('on the real zones, India Gate touches the ITO belt only; the far belts are listed with their distance', () => {
    const zones = JSON.parse(readText('harness/data/zones.json')).zones;
    const b = P.beltsOf(zones.find((z) => z.id === 'RL-01'), zones, rows);
    expect(b.touched.map((t) => [t.id, t.from, t.to, t.other])).toEqual([['t01', 'ITO', 'Raisina and Lutyens', 'IT-S1']]);
    expect(b.far.map((f) => f.to).sort()).toEqual(['Raisina and Lutyens', 'South spine', 'the Ridge']);
    expect(b.far.every((f) => f.dist > P.BELT_TILES)).toBe(true);
  });
  it('a district with no row, or a zone with no tiles, touches nothing', () => {
    expect(P.beltsOf(Z('QQ-01', ['0_0']), [], rows).touched).toEqual([]);
    expect(P.beltsOf(Z('RL-01', []), [Z('IT-01', ['0_0'])], rows).touched).toEqual([]);
  });
});

describe('poses and the drive on a synthetic raster', () => {
  it('a boundary view stands on our side and looks across; a wall in the way moves it along the edge', () => {
    const r = raster(200, 200);
    const site = { point: [100, 100], normal: [1, 0] };
    const out = P.poseAcross(r, site, 'out');
    expect(out.blocked).toBe(0);
    expect(out.cam[0]).toBeLessThan(100);
    expect(out.target[0]).toBeGreaterThan(100);
    const inn = P.poseAcross(r, site, 'in');
    expect(inn.cam[0]).toBeGreaterThan(100);
    // a building on the line straight ahead: the camera slides along the edge to a clear line
    paint(r, 95, 90, 105, 110, K.BLOCK);
    const slid = P.poseAcross(r, site, 'out');
    expect(slid.blocked).toBe(0);
    expect(Math.abs(slid.side)).toBeGreaterThan(0);
    const job = P.poseJob('b01_out_day', slid, 15, { fov: 60 });
    expect(job).toMatchObject({ key: 'b01_out_day', hour: 15, ground: true, pair: true, fov: 60 });
    expect(job.target[1]).toBeCloseTo(slid.target[1] - slid.camGround - slid.eyeH, 5);
    // the ground probe starts a margin over the planned ground, so a deck over the road is passed over (P2-308 t01_f41)
    expect(job.fromY).toBeCloseTo(slid.camGround + P.PROBE_FROM_M, 2);
    expect(P.poseJob('t01_f00', { ...slid, camGround: undefined }, 15).fromY).toBeUndefined();
    // nowhere to stand (all buildings): null
    expect(P.poseAcross(raster(100, 100, K.BLOCK), { point: [50, 50], normal: [1, 0] }, 'out')).toBeNull();
  });
  it('the drive follows the road round a corner at play speed; no road route gives null', () => {
    const r = raster(400, 400);
    paint(r, 20, 50, 380, 58, K.ROAD); // east-west road
    paint(r, 372, 50, 380, 380, K.ROAD); // then south
    const a = P.nearestRoad(r, 25, 30);
    expect(a[1]).toBeGreaterThanOrEqual(50);
    const b = P.nearestRoad(r, 376, 360);
    const route = P.roadRoute(r, a, b);
    expect(route.length).toBeGreaterThan(300);
    expect(P.driveFrames(r, route).frames.length).toBeLessThanOrEqual(P.DRIVE.maxFrames);
    const d = P.driveFrames(r, route, { ...P.DRIVE, maxFrames: 500 });
    expect(d.step).toBeCloseTo((P.DRIVE.kmh / 3.6) * P.DRIVE.everyS, 1);
    // the first frames look east, the last south
    expect(d.frames[1].heading).toBeCloseTo(Math.PI / 2, 1);
    const south = d.frames.filter((f) => f.cam[2] > 120 && f.cam[2] < 300);
    expect(south.length).toBeGreaterThan(10);
    for (const f of south) expect(Math.abs(f.heading - Math.PI)).toBeLessThan(0.1);
    expect(d.frames.every((f, i) => i === 0 || f.t > d.frames[i - 1].t)).toBe(true);
    // a long route spreads its frames to the cap
    const long = P.driveFrames(r, route, { ...P.DRIVE, maxFrames: 10 });
    expect(long.frames.length).toBeLessThanOrEqual(11);
    // two roads that never meet
    const r2 = raster(200, 200);
    paint(r2, 10, 10, 190, 16, K.ROAD);
    paint(r2, 10, 150, 190, 156, K.ROAD);
    expect(P.roadRoute(r2, [20.5, 12.5], [20.5, 152.5])).toBeNull();
    expect(P.roadRoute(r2, [20.5, 80.5], [20.5, 152.5])).toBeNull(); // the start is not on a road
    expect(P.nearestRoad(raster(50, 50), 25, 25, 20)).toBeNull();
    expect(P.driveEnds(Z('A', ['0_0']), Z('B', ['2_0']))).toEqual({ a: [5, 125], b: [745, 125] });
  });
});

describe('walk pick, blind order, headings, areas', () => {
  const rows = [];
  for (let s = 0; s < 12; s++) for (const d of [2, 15, 60]) for (const light of ['day', 'night']) rows.push({ key: `w${s}_${d}_${light}`, stop: s, d, light, shot: 'x.png' });
  it('picks an even spread of every distance and light over the stops', () => {
    const p = P.pickWalk(rows, 24);
    expect(p.length).toBe(24);
    for (const d of [2, 15, 60]) for (const l of ['day', 'night']) expect(p.filter((r) => r.d === d && r.light === l).length).toBe(4);
    expect(new Set(p.map((r) => r.stop)).size).toBeGreaterThanOrEqual(8);
    expect(P.pickWalk(rows.slice(0, 5), 24).length).toBe(5);
    expect(P.pickWalk([{ ...rows[0], shot: null }], 24)).toEqual([]);
  });
  it('the blind order and shuffle are seeded', () => {
    expect(P.blindOrder(20, 7)).toEqual(P.blindOrder(20, 7));
    expect(P.blindOrder(40, 7).some(Boolean) && !P.blindOrder(40, 7).every(Boolean)).toBe(true);
    const s = P.shuffle([1, 2, 3, 4, 5, 6], 3);
    expect([...s].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(P.shuffle([1, 2, 3, 4, 5, 6], 3)).toEqual(s);
  });
  it('WORLD_LOGIC.md has its six numbered headings; areas count from a share of the zone', () => {
    expect(P.logicHeadings(readText('harness/design/WORLD_LOGIC.md'))).toEqual(['1. Light and shadow', '2. Gravity and support', '3. Scale and proportion', '4. Cause and effect in wear and weather', '5. Urban logic', '6. Physics in motion']);
    const a = P.zoneAreas({ x0: 0, z0: 0, x1: 250, z1: 250 }, (x) => (x < 200 ? 'big' : x < 225 ? 'thin' : null));
    expect(a).toEqual([{ id: 'big', share: 0.8 }, { id: 'thin', share: 0.1 }]);
  });
});

describe('the judge answers and the report', () => {
  const packet = {
    views: [{ id: 'v01' }, { id: 'v02' }],
    boundaries: [{ id: 'b01', neighbour: 'IT-S1', shots: 4 }, { id: 'b02', neighbour: 'RL-H1', shots: 0 }],
    transitions: [{ id: 't01', from: 'ITO', to: 'Raisina and Lutyens', frames: 30 }],
    objects: [{ id: 'veg_tree_neem' }, { id: 'plot_bench' }],
    headings: ['1. Light and shadow', '2. Gravity and support'],
    missing: [],
    shotKeys: ['b01_out_day', 't01_f03'],
  };
  const good = () => ({
    views: [{ id: 'v01', bar: true, weakest: 'kerb edges are clean' }, { id: 'v02', bar: true, weakest: 'far trees repeat' }],
    findings: [{ view: 't01_f03', class: 'empty', severity: 'polish', note: 'few people at the far junction' }],
    logic: [{ heading: '1. Light and shadow', ok: true, answer: 'shadows agree (v01, v02)' }, { heading: '2. Gravity and support', ok: true, answer: 'nothing floats' }],
    objects: [{ id: 'plot_bench', view: 'v01', scores: { shape: 8, wear: 6.5 }, note: 'too clean' }, { id: 'veg_tree_neem', view: 'v02', scores: { shape: 9 } }],
    boundaries: [{ id: 'b01', oneLevel: true, kitChange: false, pass: true, note: 'one level both ways' }],
    transitions: [{ id: 't01', line: false, blend: true, marker: true, oneCity: true, pass: true, note: 'the court dome marks it' }],
    verdict: 'not_final', reasons: ['b02 was not shot'],
  });
  it('a complete judgement checks clean; not_final may stand with an unshot boundary', () => {
    expect(P.checkJudgement(good(), packet)).toEqual([]);
  });
  it('refuses missing answers, unknown ids, wrong classes, bad scores and inconsistent passes', () => {
    const j = good();
    j.views.pop();
    j.views.push({ id: 'v09', bar: 'yes', weakest: '' });
    j.findings.push({ view: 'zz', class: 'ugly', severity: 'meh', note: '' });
    j.logic.pop();
    j.objects.push({ id: 'nope', scores: { shine: 11, shape: 7.3 } });
    j.boundaries[0].pass = false; // oneLevel true and no kit change, so it must pass
    j.transitions[0] = { id: 't01', line: true, blend: true, marker: true, oneCity: true, pass: true, note: 'x' };
    j.reasons = [];
    const e = P.checkJudgement(j, packet).join('\n');
    for (const m of ['view v02: not answered', 'view v09 is not in the packet', 'view zz is not in the packet', 'class ugly is not a ledger class', 'severity is', 'note says', 'WORLD_LOGIC "2. Gravity and support": not answered', 'not a catalog object', 'shine is not a scorecard line', 'shape is 0 to 10 in halves', 'boundary b01: pass is true only with one fidelity level', 'transition t01: pass is true only with no line', 'reasons: at least one']) expect(e).toContain(m);
    expect(P.checkJudgement(null, packet)).toEqual(['judgement.json is missing or not an object']);
    const n = good();
    n.boundaries = [];
    n.transitions = [];
    expect(P.checkJudgement(n, packet).join()).toMatch(/boundary b01 \(IT-S1\): not answered.*transition t01 \(ITO to Raisina and Lutyens\): not answered/);
    const unshot = good();
    unshot.boundaries.push({ id: 'b02', oneLevel: true, kitChange: false, pass: true, note: 'guess' });
    expect(P.checkJudgement(unshot, packet).join()).toContain('boundary b02: not shot, so it cannot pass');
  });
  it('a final verdict is refused with a failing or unshot boundary, a failing drive, a view under the bar, a gap or a missing input', () => {
    const shotAll = { ...packet, boundaries: [packet.boundaries[0]] };
    const fin = { ...good(), verdict: 'final', reasons: ['all at the bar'] };
    expect(P.checkJudgement(fin, shotAll)).toEqual([]);
    expect(P.checkJudgement(fin, packet).join()).toContain('boundary views not passed: b02 (RL-H1)');
    const fb = structuredClone(fin);
    fb.boundaries[0] = { id: 'b01', oneLevel: false, kitChange: false, pass: false, note: 'finished lawns beside grey court blocks' };
    expect(P.checkJudgement(fb, shotAll).join()).toContain('verdict final is not allowed: boundary views not passed: b01 (IT-S1)');
    const ft = structuredClone(fin);
    ft.transitions[0] = { id: 't01', line: true, blend: false, marker: true, oneCity: false, pass: false, note: 'hard line at the court' };
    expect(P.checkJudgement(ft, shotAll).join()).toContain('transition drives not passed: t01 (ITO to Raisina and Lutyens)');
    const fv = structuredClone(fin);
    fv.views[1].bar = false;
    fv.findings.push({ view: 'v01', class: 'toy_prop', severity: 'gap', note: 'bench is a box' });
    expect(P.checkJudgement(fv, shotAll).join()).toMatch(/1 views under the bar \(v02\); 1 blocker or gap findings/);
    expect(P.checkJudgement(fin, { ...shotAll, missing: [{ what: 'the target board frames', blocksFinal: true }, { what: 'owner frames', blocksFinal: false }] }).join()).toContain('missing: the target board frames');
    const fl = structuredClone(fin);
    fl.logic[0].ok = false;
    expect(P.checkJudgement(fl, shotAll).join()).toContain('WORLD_LOGIC fails: 1. Light and shadow');
  });
  it('compare.json: every pair answered with a, b or same and both weak places', () => {
    const pairs = [{ id: 'c01' }, { id: 'c02' }];
    expect(P.checkCompare({ pairs: [{ id: 'c01', closer: 'a', weakest: { a: 'x', b: 'y' } }, { id: 'c02', closer: 'same', weakest: { a: 'x', b: 'y' } }] }, pairs)).toEqual([]);
    const e = P.checkCompare({ pairs: [{ id: 'c01', closer: 'left', weakest: { a: 'x' } }, { id: 'c09', closer: 'a', weakest: { a: 'x', b: 'y' } }] }, pairs).join('\n');
    expect(e).toMatch(/c01: closer is a, b or same[\s\S]*c01: weakest[\s\S]*c02: not answered[\s\S]*c09 is not in the packet/);
    expect(P.checkCompare(null, [])).toEqual([]);
  });
  it('the report unblinds each comparison, sorts objects worst first and never passes an unshot boundary', () => {
    const key = {
      zone: 'RL-01', name: 'India Gate', packet: 'p', build: 'abc', inputs: { digest: 'd' }, baseline: { report: 'r.json', build: 'old' },
      pairs: [{ id: 'c01', view: 'v01', candidate: 'b' }, { id: 'c02', view: 'v02', candidate: 'a' }],
      views: [{ id: 'v01', kind: 'walk', source: 'walk w00', light: 'day', d: 2, flags: ['clone'] }, { id: 'v02', kind: 'board', source: 'board ig', light: 'golden', d: 'd15' }],
      boundaries: packet.boundaries, transitions: packet.transitions, missing: [{ what: 'x', blocksFinal: false }],
    };
    const compare = { pairs: [{ id: 'c01', closer: 'b', weakest: { a: 'old lawns flat', b: 'new kerbs clean' } }, { id: 'c02', closer: 'same', weakest: { a: 'new', b: 'old' } }] };
    const r = P.makeReport({ key, compare, judgement: good(), at: '2026-11-20T10:00:00Z' });
    expect(r.views.map((v) => [v.id, v.closer, v.same, v.compare.candidate, v.bar])).toEqual([['v01', 'yes', false, 'new kerbs clean', true], ['v02', 'no', true, 'new', true]]);
    expect(r.counts).toMatchObject({ views: 2, compared: 2, closer: 1, notCloser: 1, underBar: 0, findings: 1 });
    expect(r.objects.map((o) => [o.id, o.worst, o.min])).toEqual([['plot_bench', 'wear', 6.5], ['veg_tree_neem', 'shape', 9]]);
    expect(r.boundaries.map((b) => [b.id, b.pass, b.note])).toEqual([['b01', true, 'one level both ways'], ['b02', false, 'not shot']]);
    expect(r.transitions[0]).toMatchObject({ id: 't01', pass: true, marker: true });
    expect(r).toMatchObject({ zone: 'RL-01', at: '2026-11-20T10:00:00Z', verdict: 'not_final', reasons: ['b02 was not shot'], build: 'abc', baseline: { build: 'old' } });
    // no pairs: closer is null for every view
    const lone = P.makeReport({ key: { ...key, pairs: [] }, compare: { pairs: [] }, judgement: good(), at: 't' });
    expect(lone.views.every((v) => v.closer === null && v.compare === null)).toBe(true);
  });
});

describe('scope (owner 2026-11-18: judge against what is being built now)', () => {
  const tasks = [
    { id: 'P2-159', title: 'Golden street build: PD-01 buildings and ground', accept: ['the facades of PD-01'], status: 'doing', agent: 'builder' },
    { id: 'P2-162', title: 'Golden street life 2', desc: 'people on PD-01', status: 'todo', agent: 'builder' },
    { id: 'P2-160', title: 'props', accept: ['PD-01 props by recipe'], status: 'todo' },
    { id: 'P2-150', title: 'old', desc: 'PD-01', status: 'done', agent: 'builder' },
    { id: 'P2-165', title: 'PD-01 gate', status: 'todo', agent: 'orchestrator' },
    { id: 'P2-170', title: 'PD-012 elsewhere', status: 'todo', agent: 'builder' },
  ];
  it('lists the reviewed task and the open builder tasks that name the zone, in id order', () => {
    const s = P.scopeOf({ zone: { id: 'PD-01', state: 'blockout', tier: 'walkable' }, tasks, review: 'P2-159' });
    expect(s).toMatchObject({ stage: 'blockout walkable', review: { id: 'P2-159', accept: ['the facades of PD-01'] }, later: [{ id: 'P2-160', title: 'props' }, { id: 'P2-162', title: 'Golden street life 2' }] });
    expect(s.rule).toMatch(/severity later/);
    expect(P.scopeOf({ zone: { id: 'PD-01' }, tasks }).review).toBe(null);
  });
  it('a later finding needs a later task, and final is refused while one stands', () => {
    expect(P.JUDGE_SEVERITIES).toEqual(['blocker', 'gap', 'polish', 'later']);
    const packet = { views: [{ id: 'v01' }], scope: { later: [{ id: 'P2-162' }] }, headings: [] };
    const j = (f, verdict = 'not_final') => ({ views: [{ id: 'v01', bar: true, weakest: 'x' }], findings: [f], verdict, reasons: ['people come later'] });
    expect(P.checkJudgement(j({ view: 'v01', class: 'empty', severity: 'later', task: 'P2-162', note: 'no people yet' }), packet)).toEqual([]);
    expect(P.checkJudgement(j({ view: 'v01', class: 'empty', severity: 'later', note: 'no people yet' }), packet).join('\n')).toMatch(/names the later task/);
    expect(P.checkJudgement(j({ view: 'v01', class: 'empty', severity: 'later', task: 'P2-162', note: 'no people yet' }, 'final'), packet).join('\n')).toMatch(/verdict final with a later finding/);
    expect(P.checkJudgement(j({ view: 'v01', class: 'empty', severity: 'later', task: 'P2-162', note: 'x y' }), { ...packet, scope: { later: [] } }).join('\n')).toMatch(/none planned for this zone/);
  });
});


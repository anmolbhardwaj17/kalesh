// The piece board on scratch copies of the demo project: scripted stage outputs, no engine, no media needed
// (except the one scout run through the footage adapter).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterAll } from 'vitest';
import { readConfig } from '../src/config.mjs';
import { loadFormats } from '../src/formats.mjs';
import { makePiece } from '../src/piece.mjs';
import { readBoard, nextStep, roleBrief } from '../src/board.mjs';
import { outputPath, STAGE_DEFS } from '../src/stages.mjs';
import { makeDemo } from '../fixtures/demo/make.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(HERE, '..', 'bin', 'cutroom.mjs');
const DEMO = path.join(HERE, '..', 'fixtures', 'demo');
const DEMO01 = path.join(DEMO, 'pieces', 'demo01');
const { rows: ROWS, files: FILES } = loadFormats();
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const run = (...args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8' });

const tmps = [];
afterAll(() => { for (const d of tmps) fs.rmSync(d, { recursive: true, force: true }); });

/** A scratch project with an empty pieces folder, the demo's style, rules and clips. */
function project() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-board-'));
  tmps.push(dir);
  fs.mkdirSync(path.join(dir, 'pieces'));
  const file = path.join(dir, 'cutroom.config.json');
  fs.writeFileSync(file, JSON.stringify({
    adapter: 'footage', adapter_options: { clips: path.join(DEMO, 'clips'), sidecar: path.join(DEMO, 'footage.json') },
    style: path.join(DEMO, 'style'), pieces: './pieces', output: './out', rules: [path.join(DEMO, 'rules', 'house.md')],
  }));
  return { dir, file, cfg: readConfig(file) };
}

const BRIEFS = {
  short_vertical: (id) => ({ ...read(path.join(DEMO01, 'brief.json')), id }),
  still: (id) => ({ id, format: 'still', subject: 'A roof at dusk', mood: 'golden', idea: 'One roof, one kite, the city behind.', hook: { frame0: 'Roofs at dusk, one kite' }, shapes: ['3840x2160'], layers: ['footage', 'text'], lines: ['a', 'b', 'c', 'd', 'e'], line: 'a', platforms: ['x'] }),
  cutscene_previs: (id) => ({ id, format: 'cutscene_previs', subject: 'A roof at dusk', mood: 'golden', idea: 'The fixer meets the cop on the roof.', hook: { frame0: 'Roofs at dusk', first2s: 'The cop turns' }, shapes: ['1920x1080'], fps: 30, length_s: 8, structure: [{ section: 'setup', from_s: 0, to_s: 8, what: 'The roof' }], layers: ['footage'] }),
};

/** A writer of scripted stage outputs with a clock that moves 10 s per file, so every file is newer than the last. */
function writer(p, id, format = 'short_vertical') {
  let t = Date.now() / 1000 - 100000;
  const swap = (f, extra = {}) => ({ ...read(path.join(DEMO01, f)), piece: id, ...extra });
  const docs = {
    treatment: () => BRIEFS[format](id),
    scout: () => ({ kind: 'scout', piece: id, log: 'scout/all/shotlog.json', clips: ['roof_dusk'] }),
    plan: () => swap('plan.json'),
    previs: (shape) => ({ kind: 'plates', piece: id, level: 'previs', shape, plates: [{ shot: 's01' }] }),
    animatic: () => swap('edit.json', { stage: 'animatic' }),
    plates: (shape) => ({ kind: 'plates', piece: id, level: 'final', shape, plates: [{ shot: 's01' }] }),
    edit: () => swap('edit.json'),
    sound: () => swap('sound.json'),
    finish: () => swap('delivery.json'),
    preflight: () => ({ kind: 'preflight', piece: id, verdict: 'pass', checks: [{ id: 'length', pass: true, value: 12 }] }),
    critic: () => ({ kind: 'critic', piece: id, verdict: 'pass', notes: [] }),
    fix: () => ({ kind: 'fix', piece: id, redo: [{ stage: 'edit', note: 'cut the second shot on the drop, not a beat late' }] }),
  };
  const w = (stage, doc, round = 1) => {
    const b = board(p, id);
    const file = outputPath(stage, b.ctx, round);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof doc === 'string' ? doc : `${JSON.stringify(doc ?? docs[stage](b.ctx.shape), null, 2)}\n`);
    t += 10;
    fs.utimesSync(file, t, t);
    return file;
  };
  return w;
}

const board = (p, id) => readBoard({ cfg: p.cfg, id, rows: ROWS, files: FILES });
const step = (p, id) => nextStep(board(p, id));

/** Walks a piece with the library: the next step's stage, then its scripted output, until no stage is named. */
function walkLib(p, id, w, { round2 = {} } = {}) {
  const trace = [];
  for (let i = 0; i < 40; i++) {
    const b = board(p, id);
    const n = nextStep(b);
    if (!n.stage) { trace.push(n.kind); return trace; }
    trace.push(n.stage);
    w(n.stage, round2[`${n.stage}@${b.round}`], VERDICT(n.stage) ? b.round : 1);
  }
  throw new Error(`no end after 40 steps: ${trace.join(' ')}`);
}
const VERDICT = (s) => s === 'preflight' || s === 'critic';

describe('the piece board walks a piece in the order of its format row', () => {
  for (const format of ['short_vertical', 'still', 'cutscene_previs']) {
    it(`${format}: next walks treatment to READY, the trace equals the row`, () => {
      const p = project();
      makePiece(p.cfg.paths.pieces, 'p1', ROWS.get(format));
      const trace = walkLib(p, 'p1', writer(p, 'p1', format));
      console.log(`board ${format}: ${trace.join(' > ')}`);
      expect(trace).toEqual([...ROWS.get(format).stages, 'READY']);
      expect(board(p, 'p1').label).toEqual([]);
    });
  }

  it('the CLI prints the same trace: one RUN or SPAWN line per stage, then READY', () => {
    const p = project();
    expect(run('new', 'p2', '--format', 'short_vertical', '--config', p.file).status).toBe(0);
    const w = writer(p, 'p2');
    const trace = [];
    for (let i = 0; i < 20; i++) {
      const r = run('next', 'p2', '--config', p.file);
      expect(r.status, r.stderr).toBe(0);
      const first = r.stdout.split('\n')[0];
      if (first === 'READY') { trace.push('READY'); break; }
      const stage = /^stage: (\w+)/m.exec(r.stdout)[1];
      expect(first).toMatch(STAGE_DEFS[stage].who === 'producer' ? /^RUN node \S+ \w+ .*--config / : new RegExp(`^SPAWN ${STAGE_DEFS[stage].who}$`));
      if (first.startsWith('SPAWN')) expect(r.stdout).toMatch(new RegExp(`^BRIEF ${STAGE_DEFS[stage].who} for piece p2, stage ${stage}`, 'm'));
      trace.push(stage);
      w(stage);
    }
    console.log(`board CLI: ${trace.join(' > ')}`);
    expect(trace).toEqual([...ROWS.get('short_vertical').stages, 'READY']);
    const s = run('status', 'p2', '--config', p.file);
    expect(s.stdout).toMatch(/^label: production$/m);
    expect(s.stdout).toMatch(/^next: READY$/m);
  });
});

describe('a stage advances only on a file that exists, validates and is newer than its inputs', () => {
  it('a missing, an invalid and a stale plan each hold the board at plan with the reason named', () => {
    const p = project();
    makePiece(p.cfg.paths.pieces, 'p3', ROWS.get('short_vertical'));
    const w = writer(p, 'p3');
    w('treatment');
    w('scout');
    const missing = step(p, 'p3');
    expect([missing.kind, missing.stage, missing.role, missing.why]).toEqual(['SPAWN', 'plan', 'dp', 'no output yet']);

    const bad = read(path.join(DEMO01, 'plan.json'));
    bad.piece = 'p3';
    bad.shots[0].lens.focal_mm = 2;
    w('plan', bad);
    const invalid = step(p, 'p3');
    expect([invalid.kind, invalid.stage]).toEqual(['SPAWN', 'plan']);
    expect(invalid.why).toMatch(/^plan\.json does not validate: shots\[0\]\.lens\.focal_mm must be at least 8, got 2/);
    w('plan', '{ not json');
    expect(step(p, 'p3').why).toMatch(/plan\.json does not validate: \(file\) does not parse/);
    w('plan', { ...read(path.join(DEMO01, 'plan.json')) });
    expect(step(p, 'p3').why).toBe('plan.json does not validate: piece must be the piece id p3, got demo01');

    w('plan');
    expect(step(p, 'p3').stage).toBe('previs');
    w('scout'); // a new scout after the plan: the plan is stale
    const stale = step(p, 'p3');
    expect([stale.kind, stale.stage, stale.why]).toEqual(['SPAWN', 'plan', 'plan.json is older than its input scout.json (scout)']);
    const r = run('next', 'p3', '--config', p.file);
    expect(r.stdout.split('\n').slice(0, 3)).toEqual(['SPAWN dp', 'stage: plan', 'why: plan.json is older than its input scout.json (scout)']);
    w('plan');
    expect(step(p, 'p3').stage).toBe('previs');
  });

  it('an animatic file is refused at edit, and a plates manifest of the wrong level at previs', () => {
    const p = project();
    makePiece(p.cfg.paths.pieces, 'p4', ROWS.get('short_vertical'));
    const w = writer(p, 'p4');
    for (const s of ['treatment', 'scout', 'plan']) w(s);
    w('previs', { kind: 'plates', piece: 'p4', level: 'final', shape: '1080x1920', plates: [{}] });
    expect(step(p, 'p4').why).toMatch(/level must be previs, got final/);
    for (const s of ['previs', 'animatic', 'plates']) w(s);
    w('edit', { ...read(path.join(DEMO01, 'edit.json')), piece: 'p4', stage: 'animatic' });
    expect(step(p, 'p4').why).toMatch(/stage is animatic: the edit stage writes the cut/);
  });

  it('a preflight fail goes back to the maker its failed check names, with the number', () => {
    const p = project();
    makePiece(p.cfg.paths.pieces, 'p5', ROWS.get('short_vertical'));
    const w = writer(p, 'p5');
    for (const s of ['treatment', 'scout', 'plan', 'previs', 'animatic', 'plates', 'edit', 'sound', 'finish']) w(s);
    w('preflight', { kind: 'preflight', piece: 'p5', verdict: 'fail', checks: [{ id: 'length', pass: true }, { id: 'loudness', pass: false, stage: 'sound', value: -9.5, limit: -14 }] });
    const n = step(p, 'p5');
    expect([n.kind, n.role, n.stage]).toEqual(['SPAWN', 'sound', 'sound']);
    expect(n.why).toBe('preflight.json failed loudness (loudness -9.5, limit -14): back to sound');
    expect(roleBrief(board(p, 'p5'), 'sound', { rules: [] })).toMatch(/preflight .*preflight\.json {2}\(the failed checks\)/);
    w('sound');
    expect(step(p, 'p5').stage).toBe('finish'); // the finish is older than the new cue sheet
    w('finish');
    expect(step(p, 'p5')).toMatchObject({ kind: 'RUN', stage: 'preflight' });
    w('preflight', { kind: 'preflight', piece: 'p5', verdict: 'pass', checks: [{ id: 'length', pass: false }] });
    expect(step(p, 'p5').why).toMatch(/verdict is pass but 1 check failed/);
  });
});

describe('the fix round runs once; a second critic fail is SHELVED', () => {
  const FAIL = (id) => ({ kind: 'critic', piece: id, verdict: 'fail', notes: [{ at: '00:00:04:00', note: 'the drop lands a beat late' }] });

  it('critic fail, fix list, the named stage redone, preflight and critic again, second fail: SHELVED', () => {
    const p = project();
    makePiece(p.cfg.paths.pieces, 'p6', ROWS.get('short_vertical'));
    const w = writer(p, 'p6');
    const trace = walkLib(p, 'p6', w, { round2: { 'critic@1': FAIL('p6'), 'critic@2': FAIL('p6') } });
    console.log(`board fix round: ${trace.join(' > ')}`);
    const row = ROWS.get('short_vertical').stages;
    expect(trace).toEqual([...row, 'fix', 'edit', 'sound', 'finish', 'preflight', 'critic', 'SHELVED']);
    const b = board(p, 'p6');
    expect(b.round).toBe(2);
    expect(fs.existsSync(path.join(b.pieceDir, 'critic_2.json')) && fs.existsSync(path.join(b.pieceDir, 'preflight_2.json'))).toBe(true);
    const r = run('next', 'p6', '--config', p.file);
    expect([r.status, r.stdout.split('\n')[0]]).toEqual([1, 'SHELVED']);
    w('edit'); // a change after the second fail does not open a third round
    expect(step(p, 'p6').kind).toBe('SHELVED');
  });

  it('a pass after the fix round is READY; the fix brief and the redo brief carry the notes', () => {
    const p = project();
    makePiece(p.cfg.paths.pieces, 'p7', ROWS.get('short_vertical'));
    const w = writer(p, 'p7');
    for (const s of ROWS.get('short_vertical').stages) w(s, s === 'critic' ? FAIL('p7') : undefined);
    const fixStep = step(p, 'p7');
    expect([fixStep.kind, fixStep.role, fixStep.stage, fixStep.why]).toEqual(['SPAWN', 'showrunner', 'fix', 'critic.json failed: write the fix list (1 note)']);
    expect(roleBrief(board(p, 'p7'), 'showrunner', { stage: 'fix' })).toMatch(/output \(write only this file\): .*fix\.json/);
    w('fix', { kind: 'fix', piece: 'p7', redo: [{ stage: 'critic', note: 'score it again' }] });
    expect(step(p, 'p7').why).toMatch(/redo\[0\]\.stage must be a stage this piece runs .*got critic/);
    w('fix');
    const redo = step(p, 'p7');
    expect([redo.kind, redo.role, redo.stage]).toEqual(['SPAWN', 'editor', 'edit']);
    expect(redo.why).toBe('the fix list sends edit back: cut the second shot on the drop, not a beat late');
    const eb = roleBrief(board(p, 'p7'), 'editor');
    expect(eb).toMatch(/stage edit \(fix round\)/);
    expect(eb).toMatch(/fix note: cut the second shot on the drop/);
    const trace = walkLib(p, 'p7', w);
    expect(trace).toEqual(['edit', 'sound', 'finish', 'preflight', 'critic', 'READY']);
  });

  it('a verdict written at a maker stage is refused, in round 1 and in the fix round', () => {
    const p = project();
    makePiece(p.cfg.paths.pieces, 'p8', ROWS.get('short_vertical'));
    const w = writer(p, 'p8');
    for (const s of ['treatment', 'scout', 'plan']) w(s);
    const critic = w('critic'); // the DP scores its own plan
    const n = step(p, 'p8');
    expect([n.kind, n.stage]).toEqual(['REFUSED', 'previs']);
    expect(n.why).toBe('critic.json is a verdict written before the previs stage ran: a maker never scores; delete it');
    expect(board(p, 'p8').label.join()).toMatch(/previs has no output while critic has one/);
    w('previs');
    expect(step(p, 'p8').why).toBe('critic.json is a verdict written at a maker stage (animatic has no output yet): a maker never scores; delete it');
    const r = run('next', 'p8', '--config', p.file);
    expect([r.status, r.stdout.split('\n')[0]]).toEqual([1, `REFUSED ${critic}`]);
    fs.rmSync(critic);
    expect(step(p, 'p8')).toMatchObject({ kind: 'SPAWN', stage: 'animatic' });
    for (const s of ['animatic', 'plates', 'edit', 'sound', 'finish', 'preflight']) w(s);
    w('critic', FAIL('p8'));
    w('fix');
    // the fix round: critic_2 written before the named edit is redone
    w('critic', { kind: 'critic', piece: 'p8', verdict: 'pass', notes: [] }, 2);
    const r2 = step(p, 'p8');
    expect([r2.kind, r2.stage, r2.why]).toEqual(['REFUSED', 'edit', 'critic_2.json is a verdict written at a maker stage (edit is not redone yet): a maker never scores; delete it']);
  });
});

describe('a machinery test never reaches READY', () => {
  it('a hand-made piece with every file is held, and so is one whose stages lost some of the row', () => {
    const p = project();
    const dir = path.join(p.cfg.paths.pieces, 'p9');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'brief.json'), JSON.stringify(BRIEFS.short_vertical('p9')));
    const w = writer(p, 'p9');
    for (const s of ROWS.get('short_vertical').stages) w(s);
    const b = board(p, 'p9');
    expect(b.label).toEqual(['no piece.json: made by hand, not by cutroom new']);
    expect(nextStep(b)).toEqual({ kind: 'HELD', why: 'machinery test: no piece.json: made by hand, not by cutroom new; a machinery test never reaches ready' });

    makePiece(p.cfg.paths.pieces, 'p10', ROWS.get('short_vertical'));
    const rec = path.join(p.cfg.paths.pieces, 'p10', 'piece.json');
    fs.writeFileSync(rec, JSON.stringify({ ...read(rec), stages: ['treatment', 'scout', 'finish', 'critic'] }));
    const w10 = writer(p, 'p10');
    expect(walkLib(p, 'p10', w10)).toEqual(['treatment', 'scout', 'finish', 'critic', 'HELD']);
    expect(board(p, 'p10').label[0]).toBe('stages of short_vertical missing from piece.json: plan, previs, animatic, plates, edit, sound, preflight');
    const s = run('status', 'p10', '--config', p.file);
    expect(s.stdout).toMatch(/^label: MACHINERY TEST \(stages of short_vertical missing/m);
  });

  it('the committed demo piece is a machinery test: no piece.json and the scout skipped', () => {
    const r = run('status', 'demo01', '--config', path.join(DEMO, 'cutroom.config.json'));
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/label: MACHINERY TEST \(no piece\.json: made by hand, not by cutroom new; scout has no output while plan, (previs, plates, )?edit, sound, finish have one\)/);
    // previs and plates live in the generated out/ folder (gitignored): a fresh checkout has none.
  });
});

describe('role briefs', () => {
  it('the editor brief lists its inputs, its output, the house rules and its skills in under 4 KB', () => {
    const p = project();
    makePiece(p.cfg.paths.pieces, 'p11', ROWS.get('short_vertical'));
    const w = writer(p, 'p11');
    for (const s of ['treatment', 'scout', 'plan', 'previs', 'animatic', 'plates']) w(s);
    const r = run('brief', 'p11', '--role', 'editor', '--config', p.file);
    expect(r.status, r.stderr).toBe(0);
    const bytes = Buffer.byteLength(r.stdout);
    console.log(`board brief editor: ${bytes} bytes\n${r.stdout}`);
    expect(bytes).toBeLessThan(4096);
    expect(r.stdout).toMatch(/^BRIEF editor for piece p11, stage edit$/m);
    for (const f of ['piece.json', 'short_vertical.json', 'brief.json', 'plan.json', 'animatic.json', 'p11_final_1080x1920.json']) expect(r.stdout).toContain(f);
    expect(r.stdout).toMatch(/^output \(write only this file\): \S*p11[/\\]edit\.json$/m);
    expect(r.stdout).toMatch(/^house rules:\n {2}\S*house\.md$/m);
    expect(r.stdout).toMatch(/^skills: beat-sync, editing-montage$/m);
    const a = run('brief', 'p11', '--role', 'editor', '--stage', 'animatic', '--config', p.file);
    expect(a.stdout).toMatch(/stage animatic/);
    expect(a.stdout).toContain('p11_previs_1080x1920.json');
  });

  it('the critic reads the output only: never the plan or the edit list', () => {
    const p = project();
    makePiece(p.cfg.paths.pieces, 'p12', ROWS.get('short_vertical'));
    const text = roleBrief(board(p, 'p12'), 'critic', { rules: p.cfg.paths.rules });
    expect(text).toMatch(/delivery\.json/);
    expect(text).toMatch(/preflight\.json/);
    expect(text).not.toMatch(/plan\.json|edit\.json|animatic\.json/);
  });

  it('refusals: an unknown role or a wrong flag prints the usage and exits 2; a role with no stage exits 1', () => {
    const p = project();
    makePiece(p.cfg.paths.pieces, 's1', ROWS.get('still'));
    for (const args of [['brief', 's1', '--role', 'gaffer'], ['brief', 's1', '--role', 'producer'], ['brief', 's1'], ['next', 's1', '--role', 'dp'], ['next'], ['status', 's1', '--wrong', 'x']]) {
      const r = run(...args, '--config', p.file);
      expect(r.status, args.join(' ')).toBe(2);
      expect(r.stderr).toMatch(/cutroom brief <piece> --role <role>/);
    }
    const none = run('brief', 's1', '--role', 'editor', '--config', p.file);
    expect([none.status, none.stderr]).toEqual([1, expect.stringMatching(/role editor has no stage in piece s1 \(stages: treatment, scout, finish, critic\)/)]);
    const st = run('brief', 's1', '--role', 'showrunner', '--stage', 'plan', '--config', p.file);
    expect([st.status, st.stderr]).toEqual([1, expect.stringMatching(/stage plan is not showrunner's/)]);
    expect(run('next', 'nope', '--config', p.file).stderr).toMatch(/no piece nope at/);
  });
});

describe('the scout stage', () => {
  it('scout --piece before the plan scouts the subjects its brief names and writes them as the piece\'s clips', () => {
    makeDemo();
    const p = project();
    makePiece(p.cfg.paths.pieces, 'p13', ROWS.get('short_vertical'));
    writer(p, 'p13')('treatment');
    // the brief names two clips in its text (its never list is not read)
    const bf = path.join(p.cfg.paths.pieces, 'p13', 'brief.json');
    const b = read(bf);
    b.structure[0].what = 'Roofs, slow fall (roof_dusk)';
    b.structure[1].what = 'The street, fast and alive (street_day)';
    b.never = ['never chase_night'];
    fs.writeFileSync(bf, JSON.stringify(b));
    const cmd = step(p, 'p13');
    expect(cmd).toMatchObject({ kind: 'RUN', stage: 'scout' });
    const r = run('scout', '--piece', 'p13', '--config', p.file);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/p13 names roof_dusk, street_day \(by its text\)/);
    const s = read(path.join(p.cfg.paths.pieces, 'p13', 'scout.json'));
    expect([s.kind, s.piece, s.clips, s.shapes]).toEqual(['scout', 'p13', ['roof_dusk', 'street_day'], ['1080x1920', '1920x1080']]);
    expect(s.log).toBe(path.join(p.dir, 'out', 'scout', 'p13', 'shotlog.json'));
    expect(fs.existsSync(s.log)).toBe(true);
    expect(step(p, 'p13')).toMatchObject({ kind: 'SPAWN', role: 'dp', stage: 'plan' });
  });
  it('takes the brief\'s subjects list over its text, and refuses an unknown subject or a brief that names none', () => {
    makeDemo();
    const p = project();
    const bf = path.join(p.cfg.paths.pieces, 'p14', 'brief.json');
    makePiece(p.cfg.paths.pieces, 'p14', ROWS.get('short_vertical'));
    writer(p, 'p14')('treatment');
    const scoutFile = path.join(p.cfg.paths.pieces, 'p14', 'scout.json');
    // names none: refused, no scout.json, the board stays at scout
    const none = run('scout', '--piece', 'p14', '--config', p.file);
    expect([none.status, none.stderr]).toEqual([1, expect.stringMatching(/brief p14 names no subject of the adapter: give "subjects"/)]);
    expect(fs.existsSync(scoutFile)).toBe(false);
    expect(step(p, 'p14')).toMatchObject({ kind: 'RUN', stage: 'scout' });
    // an unknown subject in the list: refused by name
    fs.writeFileSync(bf, JSON.stringify({ ...read(bf), subjects: ['roof_dusk', 'nope'] }));
    expect(run('validate', 'brief', bf).status).toBe(0);
    const bad = run('scout', '--piece', 'p14', '--config', p.file);
    expect([bad.status, bad.stderr]).toEqual([1, expect.stringMatching(/subject nope is not a subject of the adapter/)]);
    expect(fs.existsSync(scoutFile)).toBe(false);
    // the list wins over the text
    fs.writeFileSync(bf, JSON.stringify({ ...read(bf), idea: 'A quiet roof_dusk turns into a loud street.', subjects: ['temple_still'] }));
    const ok = run('scout', '--piece', 'p14', '--config', p.file);
    expect(ok.status, ok.stderr).toBe(0);
    expect(read(scoutFile).clips).toEqual(['temple_still']);
  });
});

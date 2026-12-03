// P2-950 (enforcement E4): the look-dev lock. A library kind turns approved only with lookdev {sheet, date, lights,
// reader} whose reader check (lookdevread.mjs checkReader) holds; the 24 kinds approved before the lock are listed as
// "approved before look-dev" while their model is the same. Pure logic on in-memory kinds, then the file side and the
// CLI on a scratch HARNESS_ROOT (HARNESS_STATE=local): the real library and harness/reports/lookdev are never written.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { deriveState, withState, kindProblems, entryFromCatalog } from '../../harness/bin/asset_library_lib.mjs';
import { lookdevProblems, lookdevHolds, lookdevStatus, statusText, folderKind, lookdevFiles, APPROVED_BEFORE_LOOKDEV, FIXED_LIGHTS, BEFORE_LOOKDEV_TEXT } from './lookdev_lock_lib.mjs';
import { recordLookdev, recheckLookdev } from './lookdev_lock.mjs';
import { copyToScratch } from './scratch_root.mjs';

const HERE = import.meta.dirname;
const REPO = path.resolve(HERE, '..', '..');
const CLI = path.join(HERE, 'intake.mjs');
const readJ = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const LIB = readJ(path.join(REPO, 'harness', 'data', 'asset_library.json'));
const MATS = new Set(Object.keys(readJ(path.join(REPO, 'game', 'data', 'materials.json')).materials));
const BOLLARD = LIB.kinds.find((k) => k.id === 'road_bollard');
const JUDGED = { average: 8.4, bar: 7.5, pass: true, meets: true, scorer: 'critic', verified: true };
const FOLDER = 'road_bollard__bake_used';
const SHEET = `harness/reports/lookdev/${FOLDER}/2026-12-03.jpg`;
const RECORD = {
  sheet: SHEET, date: '2026-12-03', lights: { rig: 'calibrated', ids: [...FIXED_LIGHTS] }, reader: `harness/reports/lookdev/${FOLDER}/reader.json`,
  lock: { ok: true, bar: 'common', rows: 2, blocking: 0, checked: '2026-12-03' },
};
/** road_bollard with a new model (another sha256) and a verified judge pass: the case the lock is for. */
const changed = (o = {}) => ({ ...BOLLARD, intake: { ...BOLLARD.intake, sha256: 'f'.repeat(64) }, score: JUDGED, ...o });
const readerDoc = (o = {}) => ({
  asset: FOLDER, sheet: '2026-12-03.jpg', photo: 'photo 2025-10, Google Street View (owner reference)', maker: 'builder P2-830',
  reader: 'reader P2-830 look-dev reader', model: 'sonnet', batch: [FOLDER, 'handcart__bake_used'], bar: 'common', minutes: 11,
  rows: [{ differs: 'too clean: no road dust on the base', notice: 3 }, { differs: 'reflector band a touch narrow', notice: 0 }], ...o,
});

describe('the record (pure)', () => {
  it('a whole record for the kind has no problems; the folder may be the kind or a bake of it', () => {
    expect(lookdevProblems(RECORD, 'road_bollard')).toEqual([]);
    expect(folderKind('handcart__bake_used')).toBe('handcart');
    expect(lookdevProblems({ ...RECORD, sheet: 'harness/reports/lookdev/road_bollard/2026-12-03.png', reader: 'harness/reports/lookdev/road_bollard/reader.json' }, 'road_bollard')).toEqual([]);
  });
  it('names each missing or wrong part: sheet, date, lights, reader, lock', () => {
    expect(lookdevProblems(null, 'road_bollard')).toEqual(['no look-dev record (lookdev {sheet, date, lights, reader})']);
    const bad = lookdevProblems({ sheet: 'shots/x.png', date: '3 Dec', lights: { rig: 'studio', ids: ['noon'] }, reader: 'r.json' }, 'road_bollard').join('\n');
    expect(bad).toMatch(/sheet shots\/x.png is not an image under harness\/reports\/lookdev/);
    expect(bad).toMatch(/date 3 Dec is not YYYY-MM-DD/);
    expect(bad).toMatch(/lights.rig studio is not day_cycle or calibrated/);
    expect(bad).toMatch(/lights.ids must be the four fixed lights noon, shade, dusk, lamp \(missing shade, dusk, lamp\)/);
    expect(bad).toMatch(/no lock: the reader check/);
    expect(lookdevProblems(RECORD, 'traffic_cone').join()).toMatch(/sheet folder road_bollard__bake_used is for road_bollard, not traffic_cone/);
    expect(lookdevProblems({ ...RECORD, reader: 'harness/reports/lookdev/other/reader.json' }, 'road_bollard').join()).toMatch(/not the list beside the sheet/);
    expect(lookdevProblems({ ...RECORD, lock: { ...RECORD.lock, ok: false, blocking: 1, bar: 'hero' } }, 'road_bollard').join()).toMatch(/blocks the lock \(1 row\(s\) noticed at the 3 m bar\)/);
  });
  it('the fixed lights are the four of game/data/lookdev.json', () => {
    expect(readJ(path.join(REPO, 'game', 'data', 'lookdev.json')).lights.map((l) => l.id)).toEqual(FIXED_LIGHTS);
  });
});

describe('approved needs the record (deriveState, validator)', () => {
  it('a judge pass without a look-dev record stays a candidate, with the command to record one', () => {
    const d = deriveState(changed(), MATS);
    expect(d.state).toBe('candidate');
    expect(d.reasons.join()).toMatch(/but no look-dev record .*intake.mjs lookdev road_bollard --sheet/);
  });
  it('the same kind with a whole record whose lock holds is approved', () => {
    const d = deriveState(changed({ lookdev: RECORD }), MATS);
    expect(d.state).toBe('approved');
    expect(d.reasons[1]).toMatch(/look-dev 2026-12-03, reader lock ok \(bar common\)/);
    expect(kindProblems(withState(changed({ lookdev: RECORD }), MATS), { materialIds: MATS })).toEqual([]);
  });
  it('the intake refuses a stored approved state without the record, and a broken record', () => {
    const probs = kindProblems({ ...withState(changed(), MATS), state: 'approved' }, { materialIds: MATS }).join('\n');
    expect(probs).toMatch(/state approved but the evidence gives candidate .*no look-dev record/);
    const half = kindProblems(withState(changed({ lookdev: { ...RECORD, lights: undefined } }), MATS), { materialIds: MATS }).join('\n');
    expect(half).toMatch(/look-dev record: lights.rig \(none\)/);
  });
  it('a kind approved before the lock keeps approved while its model is the same, and loses it with a new model', () => {
    const same = { ...BOLLARD, score: JUDGED };
    expect(lookdevHolds(same)).toMatchObject({ ok: false, legacy: true });
    expect(deriveState(same, MATS)).toMatchObject({ state: 'approved', reasons: [expect.any(String), expect.stringMatching(/^approved before look-dev \(P2-950\)/)] });
    expect(lookdevHolds(changed()).legacy).toBe(false);
  });
  it('the record survives a sync', () => {
    const e = entryFromCatalog({ id: 'road_bollard', kind: 'street_prop', name: 'bollard' }, { prev: changed({ lookdev: RECORD }), materialIds: MATS });
    expect(e.lookdev).toEqual(RECORD);
  });
});

describe('approved before look-dev', () => {
  it('the list only shrinks: 24 kinds on 2026-12-03, each a kind of the library', () => {
    const ids = Object.keys(APPROVED_BEFORE_LOOKDEV);
    expect(ids.length).toBeLessThanOrEqual(24);
    for (const id of ids) expect(LIB.kinds.some((k) => k.id === id), id).toBe(true);
  });
  it('every approved kind of the real library is locked or approved before look-dev, none refused', () => {
    const s = lookdevStatus(LIB);
    expect(s.refused).toEqual([]);
    expect(s.locked.length + s.before.length).toBe(LIB.kinds.filter((k) => k.state === 'approved').length);
    expect(statusText(s)).toMatch(new RegExp(`${BEFORE_LOOKDEV_TEXT}\\s+${s.before.length}`));
  });
});

describe('the file side and the CLI on a scratch root', () => {
  let root;
  const folder = () => path.join(root, 'harness', 'reports', 'lookdev', FOLDER);
  const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8', timeout: 20000 });
  const lib = () => readJ(path.join(root, 'harness', 'data', 'asset_library.json'));
  const realHash = crypto.createHash('sha256').update(fs.readFileSync(path.join(REPO, 'harness', 'data', 'asset_library.json'))).digest('hex');
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-lookdev-lock-'));
    copyToScratch(REPO, root, ['harness/data/asset_library.json', 'game/data/materials.json', 'harness/kit.config.json']); // P2-1007: also the look-dev files the library points at
    // the scratch library: road_bollard with a new model and a judge pass, so it waits for its look-dev sheet
    const l = lib();
    const i = l.kinds.findIndex((k) => k.id === 'road_bollard');
    l.kinds[i] = withState(changed(), MATS);
    fs.writeFileSync(path.join(root, 'harness', 'data', 'asset_library.json'), JSON.stringify(l));
    fs.mkdirSync(folder(), { recursive: true });
    fs.writeFileSync(path.join(folder(), '2026-12-03.jpg'), 'jpg');
    fs.writeFileSync(path.join(folder(), 'reader.json'), JSON.stringify(readerDoc()));
  });
  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
    expect(crypto.createHash('sha256').update(fs.readFileSync(path.join(REPO, 'harness', 'data', 'asset_library.json'))).digest('hex')).toBe(realHash);
  });

  it('recordLookdev: a passing reader list gives the record and approved; a blocking or refused list gives nothing', () => {
    const l = lib();
    const ok = recordLookdev(l, 'road_bollard', { root, sheet: path.join(folder(), '2026-12-03.jpg'), rig: 'calibrated', today: '2026-12-03', materialIds: MATS });
    expect(ok.refused).toEqual([]);
    expect(ok.record).toEqual({ ...RECORD, lock: { ...RECORD.lock, reader: 'reader P2-830 look-dev reader' } });
    expect(ok.kind.state).toBe('approved');
    const hero = recordLookdev(l, 'road_bollard', { root, sheet: path.join(folder(), '2026-12-03.jpg'), rig: 'calibrated', bar: 'hero', materialIds: MATS });
    expect(hero).toMatchObject({ ok: false, refused: [], kind: null });
    expect(hero.blocking.map((r) => r.differs)).toEqual(['too clean: no road dust on the base']);
    fs.writeFileSync(path.join(folder(), 'reader.json'), JSON.stringify(readerDoc({ reader: 'builder P2-830' })));
    expect(recordLookdev(l, 'road_bollard', { root, sheet: path.join(folder(), '2026-12-03.jpg'), rig: 'calibrated' }).refused.join()).toMatch(/the reader is the maker/);
    fs.rmSync(path.join(folder(), 'reader.json'));
    expect(recordLookdev(l, 'road_bollard', { root, sheet: path.join(folder(), '2026-12-03.jpg'), rig: 'calibrated' }).refused.join()).toMatch(/no reader list/);
    expect(recordLookdev(l, 'traffic_cone', { root, sheet: path.join(folder(), '2026-12-03.jpg'), rig: 'noon' }).refused.join('\n')).toMatch(/--lights must name the rig[\s\S]*is for road_bollard, not traffic_cone/);
  });
  it('recheckLookdev names a record whose reader list is gone or now blocks', () => {
    const l = lib();
    l.kinds.find((k) => k.id === 'road_bollard').lookdev = RECORD;
    expect(recheckLookdev(l, root).filter((m) => m.includes('road_bollard'))).toEqual([]); // only the test kind: real records come and go
    fs.writeFileSync(path.join(folder(), 'reader.json'), JSON.stringify(readerDoc({ rows: [{ differs: 'reads white, the photo is yellow', notice: 10 }] })));
    expect(recheckLookdev(l, root).join()).toMatch(/now blocks the lock \(1 row\(s\) at the common bar\)/);
    fs.rmSync(path.join(folder(), '2026-12-03.jpg'));
    expect(recheckLookdev(l, root).join()).toMatch(/look-dev sheet .* is missing/);
  });
  it('copyToScratch carries the files of every real look-dev record, and a sheet gone from the scratch is still named (P2-1007)', () => {
    const real = LIB.kinds.filter((k) => k.lookdev);
    const files = lookdevFiles(LIB);
    expect(files.length).toBe(2 * new Set(real.map((k) => k.lookdev.sheet)).size);
    for (const f of files) expect(fs.existsSync(path.join(root, f)), f).toBe(true);
    const own = (l) => recheckLookdev(l, root).filter((m) => real.some((k) => m.startsWith(`${k.id}:`)));
    expect(own(lib())).toEqual([]);
    if (!real.length) return;
    fs.rmSync(path.join(root, real[0].lookdev.sheet));
    expect(own(lib()).join()).toMatch(new RegExp(`${real[0].id}: look-dev sheet .* is missing`));
  });
  it('intake.mjs lookdev: lists the standing, records a kind, refuses a blocked one, prints the usage on a wrong flag', () => {
    const st = run('lookdev');
    expect(st.status, st.stdout).toBe(0);
    expect(st.stdout).toMatch(/approved before look-dev\s+\d+ \(/); // the count follows the real library (a re-taken model drops out)
    expect(st.stdout).toMatch(/waiting on look-dev\s+\d+ \([^)]*road_bollard/);
    const blocked = run('lookdev', 'road_bollard', '--sheet', path.join(folder(), '2026-12-03.jpg'), '--lights', 'calibrated', '--bar', 'hero');
    expect(blocked.status).toBe(1);
    expect(blocked.stdout).toMatch(/LOCK BLOCKED road_bollard \(bar hero\): 1 reader row/);
    expect(lib().kinds.find((k) => k.id === 'road_bollard').lookdev).toBeUndefined();
    const ok = run('lookdev', 'road_bollard', '--sheet', path.join(folder(), '2026-12-03.jpg'), '--lights', 'calibrated');
    expect(ok.status, ok.stdout).toBe(0);
    expect(ok.stdout).toMatch(/LOOK-DEV road_bollard: .* state approved/);
    expect(lib().kinds.find((k) => k.id === 'road_bollard')).toMatchObject({ state: 'approved', lookdev: { sheet: SHEET, lights: { rig: 'calibrated' } } });
    expect(run('lookdev').stdout).toMatch(/approved with look-dev\s+\d+ \([^)]*road_bollard/);
    const bad = run('lookdev', 'road_bollard', '--sheet', 'x.jpg', '--light', 'calibrated');
    expect(bad.status).toBe(2);
    expect(bad.stdout).toMatch(/unknown --light[\s\S]*usage: node tools\/assets\/intake.mjs[\s\S]*lookdev <kind> --sheet/);
    expect(run('lookdev', '--help').status).toBe(0);
  });
});

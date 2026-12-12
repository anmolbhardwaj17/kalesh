// P2X-009: the Kalesh adapter through the cutroom contract: the config loads it (doctor's check), subjects() lists the
// corridor views, and scout and capture refuse a bad plan, level or shape before any game starts. The game runs
// themselves are film.mjs scout and capture (numbers in the task report). No harness state is read or written.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig, checkConfig, openAdapter } from '../../../cutroom/src/config.mjs';
import { capture as contractCapture } from '../../../cutroom/src/adapter.mjs';
import { create, sourceInfo } from './index.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CONFIG = path.join(ROOT, 'harness', 'film', 'cutroom.config.json');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-film-adapter-'));
const adapter = () => create({ quiet: true }, { dir: out, output: out });
const plan = (cap, over = {}) => ({ piece: 'p', line: 'a test plan line', scout: { id: 'p' }, shapes: ['1080x1920'], shots: [{ id: 's', why: 'test', lens: { focal_mm: 24 }, move: { type: 'static' }, light: { time: '15' }, duration_s: 2, capture: cap, ...over }] });

describe('the Kalesh adapter behind the cutroom contract', () => {
  it('is loaded by the project config and passes the contract check', async () => {
    const cfg = readConfig(CONFIG);
    expect(cfg.errors).toEqual([]);
    const rows = await checkConfig(cfg);
    expect(rows.find((r) => r.part === 'adapter')).toMatchObject({ ok: true, detail: 'subjects, scout, capture' });
    const a = await openAdapter({ ...cfg, raw: { ...cfg.raw, adapter_options: { ...cfg.raw.adapter_options, quiet: true } } });
    expect(typeof a.capture).toBe('function');
  });
  it('lists the corridor views as subjects and bans the approach view outside it', () => {
    const s = adapter().subjects();
    expect(s.subjects.map((x) => x.id)).toContain('pd01_stand');
    expect(s.subjects.map((x) => x.id)).toContain('pd01_market_fp_n');
    expect(s.banned.map((x) => x.id)).toEqual(['pd01_south_drive']);
  });
  it('refuses wrong options when it is made', () => {
    expect(() => create({ corridor_km: [1, 2] }, { dir: out })).toThrow(/corridor_km/);
    expect(() => create({ life: 'maybe' }, { dir: out })).toThrow(/life must be on or off/);
    expect(() => create({ views: 'nope.json' }, { dir: out })).toThrow(/no zone views/);
  });
  it('refuses a plan outside the corridor, a slow motion shot, a bad level and a bad shape before any game starts', async () => {
    const a = adapter();
    await expect(a.capture(plan({ keys: [{ t: 0, pos: [1350.6, 1.4, -4402.8] }] }), { level: 'previs', shape: '1080x1920' })).rejects.toThrow(/outside the golden corridor/);
    await expect(a.scout(plan({ keys: [{ t: 0, pos: [0, 2, 0] }] }), ['1080x1920'])).rejects.toThrow(/the plan is refused/);
    await expect(a.capture(plan({ view: 'pd01_stand' }, { speed: 0.5 }), { level: 'final', shape: '1080x1920' })).rejects.toThrow(/slow motion is not built yet/);
    await expect(a.capture(plan({ view: 'pd01_stand' }), { level: 'draft', shape: '1080x1920' })).rejects.toThrow(/level must be previs or final/);
    await expect(contractCapture(a, plan({ view: 'pd01_stand' }), { level: 'final', shape: 'tall' })).rejects.toThrow(/shape must be WxH/);
    // a piece's scout (no plan) of a subject the zone has not, or of none, is refused before any game starts
    await expect(a.scout(null, ['1080x1920'], { id: 'p', subjects: ['pd01_south_drive'] })).rejects.toThrow(/pd01_south_drive is banned/);
    await expect(a.scout(null, ['1080x1920'], { id: 'p', subjects: [] })).rejects.toThrow(/names no subject view/);
    expect(fs.readdirSync(out)).toEqual([]); // nothing captured, no lock log written
  });
  it('records where a capture runs: the commit and whether game/ is main\'s', () => {
    const answers = { 'rev-parse HEAD': 'c1', 'rev-parse HEAD:game': 'g1', 'rev-parse --verify -q origin/main': 'm1', 'rev-parse origin/main:game': 'g1', 'rev-parse origin/main': 'm1', 'status --porcelain -- game': '' };
    expect(sourceInfo((args) => answers[args.join(' ')] ?? null)).toEqual({ commit: 'c1', main: 'origin/main', main_commit: 'm1', game_matches_main: true, dirty_game_files: 0 });
    const dirty = { ...answers, 'status --porcelain -- game': ' M game/x.gd\n' };
    expect(sourceInfo((args) => dirty[args.join(' ')] ?? null)).toMatchObject({ game_matches_main: false, dirty_game_files: 1 });
    const other = { ...answers, 'rev-parse origin/main:game': 'g2' };
    expect(sourceInfo((args) => other[args.join(' ')] ?? null).game_matches_main).toBe(false);
  });
});

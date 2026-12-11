// The mix end to end on the demo project (ffmpeg only, no engine): a scratch copy of the demo01 piece with its cue
// sheet, its edit and its brief, a plates manifest whose s02 plate carries the demo street sound, and the demo style
// pack's sound map. Everything is written to a temp folder; the demo media is made first, so a fresh checkout passes.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readConfig } from '../src/config.mjs';
import { loadFormats } from '../src/formats.mjs';
import { mix } from '../src/mix.mjs';
import { Refusal } from '../src/assemble.mjs';
import { pngSize } from '../src/raster.mjs';
import { makeDemo } from '../fixtures/demo/make.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEMO = path.join(HERE, '..', 'fixtures', 'demo');
const BIN = path.join(HERE, '..', 'bin', 'cutroom.mjs');
const LONG = 120000;
let tmp, cfg, rows;

/** A scratch piece: the demo01 files, the cue sheet changed by `edit`. */
function piece(id, change = (s) => s) {
  const dir = path.join(tmp, 'pieces', id);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of ['brief.json', 'edit.json']) {
    const d = JSON.parse(fs.readFileSync(path.join(DEMO, 'pieces', 'demo01', f), 'utf8'));
    if (f === 'edit.json') d.piece = id; else d.id = id;
    fs.writeFileSync(path.join(dir, f), JSON.stringify(d));
  }
  const s = JSON.parse(fs.readFileSync(path.join(DEMO, 'pieces', 'demo01', 'sound.json'), 'utf8'));
  s.piece = id;
  fs.writeFileSync(path.join(dir, 'sound.json'), JSON.stringify(change(s)));
  // the final plates: s02 is the demo street clip, which carries a sound (its stem)
  const plates = path.join(tmp, 'out', 'plates', `${id}_final_1080x1920.json`);
  fs.mkdirSync(path.dirname(plates), { recursive: true });
  fs.writeFileSync(plates, JSON.stringify({ kind: 'plates', piece: id, plates: [{ shot: 's01', file: path.join(DEMO, 'clips', 'roof_dusk.mp4') }, { shot: 's02', file: path.join(DEMO, 'clips', 'street_day.mp4') }] }));
  return dir;
}

beforeAll(() => {
  makeDemo();
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-mix-'));
  cfg = readConfig(path.join(DEMO, 'cutroom.config.json'));
  cfg.paths.pieces = path.join(tmp, 'pieces');
  cfg.paths.output = path.join(tmp, 'out');
  rows = loadFormats().rows;
  fs.writeFileSync(path.join(tmp, 'cutroom.config.json'), JSON.stringify({ adapter: 'footage', adapter_options: { clips: path.join(DEMO, 'clips') }, style: path.join(DEMO, 'style'), pieces: './pieces', output: './out', rules: [] }));
}, LONG);
afterAll(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

describe('cutroom mix on the demo project', () => {
  let r;
  beforeAll(async () => {
    piece('mix01');
    r = await mix({ cfg, piece: 'mix01', rows });
  }, LONG);

  it('starts the J cut audio 0.5 s before the picture cut and every cue within 1 frame of its plan', () => {
    const lead = r.leads.find((l) => l.id === 'street_sync');
    expect(lead.picture_frame).toBe(78);
    expect(Math.abs(lead.audio_frame - 63)).toBeLessThanOrEqual(1);
    expect(Math.abs(lead.lead_s - 0.5)).toBeLessThanOrEqual(1 / 30);
    expect(r.onsets.map((o) => o.id).sort()).toEqual(['drop_hit', 'music', 'rise', 'street', 'street_sync', 'swish']);
    for (const o of r.onsets) expect(Math.abs(o.off_frames), o.id).toBeLessThanOrEqual(1);
    expect(r.missing).toEqual([]);
  });

  it('masters to the row loudness within 1 LU with the true peak under -1 dBTP', () => {
    expect(r.loudness.row).toBe('short_vertical');
    expect(Math.abs(r.loudness.lufs - -14)).toBeLessThanOrEqual(1);
    expect(r.loudness.true_peak_db).toBeLessThan(-1);
    expect(r.loudness.ok).toBe(true);
  });

  it('sets the stem under the music at its level and ducks the bed and the music under the hit', () => {
    const [s] = r.stems;
    expect(Math.abs(s.gain_db - -18)).toBeLessThanOrEqual(1);
    expect(s.under_music_db).toBeGreaterThan(0);
    const bed = r.ducks.find((d) => d.kind === 'bed');
    expect(Math.abs(bed.measured_db - -10)).toBeLessThanOrEqual(1);
    expect(bed.before_rms_db - bed.under_rms_db).toBeGreaterThan(8);
    expect(Math.abs(r.ducks.find((d) => d.kind === 'music').measured_db - -6)).toBeLessThanOrEqual(1);
    expect(r.ok).toBe(true);
  });

  it('writes the mix, the report and the timeline view', () => {
    expect(fs.existsSync(r.files.mix)).toBe(true);
    expect(JSON.parse(fs.readFileSync(r.files.report, 'utf8')).kind).toBe('mix');
    const { w, h } = pngSize(fs.readFileSync(r.files.timeline));
    expect(w).toBe(1560);
    expect(h).toBeGreaterThan(400);
    expect(h).toBeLessThan(1600);
  });

  it('plays nothing for a cue with no file and lists it', async () => {
    piece('mix02', (s) => { s.cues[5].source = 'no_such_sound'; return s; });
    const m = await mix({ cfg, piece: 'mix02', rows });
    expect(m.missing).toEqual([{ id: 'rise', kind: 'riser', source: 'no_such_sound' }]);
    expect(m.onsets.find((o) => o.id === 'rise')).toBeUndefined();
    expect(m.loudness.ok).toBe(true);
  }, LONG);

  it('refuses a loudness target that is not the row\'s and a J lead before frame 0', async () => {
    piece('mix03', (s) => { s.loudness_lufs = -16; s.cues[3].at = 5; s.cues[3].lead = 'J'; s.cues[3].lead_frames = 10; return s; });
    const e = await mix({ cfg, piece: 'mix03', rows }).catch((x) => x);
    expect(e).toBeInstanceOf(Refusal);
    expect(e.lines.join('\n')).toMatch(/loudness_lufs -16 differs from the format row short_vertical \(-14 LUFS\)/);
    expect(e.lines.join('\n')).toMatch(/drop_hit: its J lead of 10 frames starts the audio before frame 0/);
  }, LONG);
});

describe('cutroom mix CLI', () => {
  const run = (...args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', cwd: tmp });
  it('prints the onsets, levels and loudness and exits 0', () => {
    piece('mix04');
    const r = run('mix', 'mix04');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/lead {3}ok {4}street_sync: J cut at picture frame 78, audio measured from frame 63\.\d\d: 0\.5\d\d s before the picture/);
    expect(r.stdout).toMatch(/loud {3}ok {4}ebur128 on the master: I -1[34]\.\d LUFS/);
    expect(r.stdout).toMatch(/cutroom mix: ok/);
  }, LONG);
  it('a wrong flag prints the usage and exits 2; a missing piece is refused with 1', () => {
    const bad = run('mix', 'mix04', '--loud', '-9');
    expect(bad.status).toBe(2);
    expect(bad.stderr).toMatch(/unknown flag --loud/);
    expect(bad.stderr).toMatch(/cutroom mix <piece> \[--sound <file>\]/);
    const none = run('mix', 'nothing_here');
    expect(none.status).toBe(1);
    expect(none.stderr).toMatch(/no cue sheet at/);
  }, LONG);
});

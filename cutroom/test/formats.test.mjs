import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterAll } from 'vitest';
import { loadFormats, checkBrief, validateBrief, BUILTIN_FORMATS } from '../src/formats.mjs';
import { validate, STAGES } from '../src/schemas.mjs';
import { pieceRecord } from '../src/piece.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.join(HERE, '..');
const BIN = path.join(PKG, 'bin', 'cutroom.mjs');
const DEMO = path.join(PKG, 'fixtures', 'demo');
const run = (bin, ...args) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8' });
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const tmps = [];
const scratch = (tag) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), `cutroom-${tag}-`)); tmps.push(d); return d; };
afterAll(() => { for (const d of tmps) fs.rmSync(d, { recursive: true, force: true }); });

/** A scratch project: a config whose pieces folder is empty, the demo's style pack and the footage adapter. */
function project(extra = {}) {
  const dir = scratch('proj');
  fs.mkdirSync(path.join(dir, 'pieces'));
  const cfg = path.join(dir, 'cutroom.config.json');
  fs.writeFileSync(cfg, JSON.stringify({ adapter: 'footage', adapter_options: { clips: path.join(DEMO, 'clips') }, style: path.join(DEMO, 'style'), pieces: './pieces', output: './out', ...extra }));
  return { dir, cfg };
}

const ROWS = loadFormats().rows;
const brief = () => read(path.join(DEMO, 'pieces', 'demo01', 'brief.json'));
const paths = (errs) => errs.map((e) => e.path);

describe('format rows', () => {
  it('9 rows pass the schema, three of them untested', () => {
    const { rows, errors } = loadFormats();
    expect(errors).toEqual([]);
    expect([...rows.keys()].sort()).toEqual(['build_story', 'cutscene_previs', 'feature_spotlight', 'gameplay_showcase', 'long_cut', 'short_vertical', 'still', 'teaser_wide', 'trailer_wide']);
    expect([...rows.values()].filter((r) => r.untested).map((r) => r.id).sort()).toEqual(['cutscene_previs', 'long_cut', 'trailer_wide']);
    for (const r of rows.values()) expect(validate('format', r), r.id).toEqual({ ok: true, errors: [] });
    console.log(`formats: ${rows.size} rows pass the schema: ${[...rows.keys()].sort().join(', ')}`);
  });

  it('short_vertical carries the house numbers of a reel unchanged', () => {
    const r = ROWS.get('short_vertical');
    expect(r.shapes).toEqual([{ size: '1080x1920', role: 'master' }, { size: '1920x1080', role: 'cut' }]);
    expect([r.length_s, r.fps, r.pacing.hook.line_by_s, r.pacing.end_card_s]).toEqual([{ min: 12, max: 30 }, [30], 0.5, 1.2]);
    expect([r.text.max_chars, r.text.events.max, r.text.lines_on_screen, r.text.candidates]).toEqual([42, 3, 1, 5]);
    expect([r.audio.loudness_lufs, r.audio.true_peak_dbtp, r.delivery.cover.safe]).toEqual([-14, -1, '1080x1440']);
    expect(r.stages).toEqual(STAGES);
  });

  it('refuses a broken row with the field named', () => {
    const r = structuredClone(ROWS.get('short_vertical'));
    r.structure[0].share = 0.5;
    r.stages = ['treatment', 'plan', 'scout'];
    r.delivery.masters[0].platform = 'fax';
    expect(paths(validate('format', r).errors).sort()).toEqual(['delivery.masters[0].platform', 'stages[2]', 'structure']);
    const s = structuredClone(ROWS.get('still'));
    s.layers.push('music');
    s.fps = [30];
    expect(paths(validate('format', s).errors).sort()).toEqual(['fps', 'layers[3]']);
  });

  it('a row whose id is not its file name, or an id defined twice, is refused', () => {
    const dir = scratch('rows');
    fs.writeFileSync(path.join(dir, 'square.json'), JSON.stringify({ ...ROWS.get('still'), id: 'other' }));
    fs.writeFileSync(path.join(dir, 'still.json'), JSON.stringify(ROWS.get('still')));
    const { rows, errors } = loadFormats([BUILTIN_FORMATS, dir]);
    expect(rows.size).toBe(9);
    expect(errors).toEqual(['format square: id must equal the file name, got other', expect.stringMatching(/^format still: id is already defined in /)]);
  });
});

describe('the brief against its format row', () => {
  it('the demo brief passes its row', () => {
    expect(validateBrief(brief(), ROWS)).toEqual({ ok: true, errors: [] });
  });

  it('refuses a length outside the row, naming length_s', () => {
    const b = brief();
    b.length_s = 45;
    b.structure[1].to_s = 45;
    const errs = checkBrief(b, ROWS.get('short_vertical'));
    expect(paths(errs)).toEqual(['length_s']);
    expect(errs[0].message).toBe('must be 12 to 30 s for short_vertical, got 45');
  });

  it('refuses a shape outside the row, naming the shape', () => {
    const b = brief();
    b.shapes = ['1080x1920', '1080x1080'];
    const errs = checkBrief(b, ROWS.get('short_vertical'));
    expect(paths(errs)).toEqual(['shapes[1]']);
    expect(errs[0].message).toBe('1080x1080 is not a shape of short_vertical (1080x1920, 1920x1080)');
  });

  it('refuses a layer or a platform the row does not allow, naming it', () => {
    const b = brief();
    b.format = 'build_story';
    b.length_s = 40;
    b.shapes = ['1080x1920'];
    b.layers.push('voice');
    b.platforms = ['instagram_reels', 'cinema'];
    const errs = checkBrief(b, ROWS.get('build_story'));
    expect(paths(errs)).toEqual(['layers[4]', 'platforms[1]']);
    expect(errs[0].message).toBe('voice is not allowed by build_story (footage, text, card, music, sfx)');
  });

  it('applies a per-shape length, the lines rule, the structure end, the frame rate and an unknown row', () => {
    const b = brief();
    b.format = 'build_story';
    b.length_s = 50;
    b.shapes = ['1080x1920'];
    b.structure[1].to_s = 50;
    b.platforms = ['youtube'];
    b.fps = 24;
    b.lines = b.lines.slice(0, 3);
    b.line = 'Not a candidate';
    expect(paths(checkBrief(b, ROWS.get('build_story')))).toEqual(['length_s', 'fps', 'lines', 'line']);
    const c = brief();
    c.structure[1].to_s = 14;
    expect(paths(checkBrief(c, ROWS.get('short_vertical')))).toEqual(['structure[1].to_s']);
    expect(paths(validateBrief({ ...brief(), format: 'square_promo' }, ROWS).errors)).toEqual(['format']);
  });

  it('a still has no length, no sound and no structure on a track', () => {
    const b = brief();
    b.format = 'still';
    b.shapes = ['2160x3840'];
    b.platforms = ['instagram_feed'];
    b.layers = ['footage', 'text'];
    delete b.fps;
    delete b.hook.first2s;
    expect(paths(checkBrief(b, ROWS.get('still')))).toEqual(['length_s', 'track']);
    delete b.length_s;
    delete b.track;
    delete b.structure;
    expect(checkBrief(b, ROWS.get('still'))).toEqual([]);
  });

  it('a cutscene previs takes no lines and no platforms, and any length', () => {
    const b = brief();
    Object.assign(b, { format: 'cutscene_previs', shapes: ['1920x1080'], layers: ['footage'], platforms: [], length_s: 400 });
    b.structure[1].to_s = 400;
    delete b.track;
    expect(paths(checkBrief(b, ROWS.get('cutscene_previs')))).toEqual(['lines', 'line']);
    delete b.lines;
    delete b.line;
    expect(checkBrief(b, ROWS.get('cutscene_previs'))).toEqual([]);
  });

  it('cutroom validate brief checks the row and names the field', () => {
    const p = project();
    const f = path.join(p.dir, 'brief.json');
    fs.writeFileSync(f, JSON.stringify({ ...brief(), length_s: 8 }));
    const r = run(BIN, 'validate', 'brief', f, '--config', p.cfg);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/brief: length_s must be 12 to 30 s for short_vertical, got 8/);
    expect(run(BIN, 'validate', 'brief', path.join(DEMO, 'pieces', 'demo01', 'brief.json')).status).toBe(0);
  });
});

describe('cutroom new', () => {
  it('short_vertical and still make piece folders whose stages differ as the rows say', () => {
    const p = project();
    const a = run(BIN, 'new', 'reel01', '--format', 'short_vertical', '--config', p.cfg);
    const b = run(BIN, 'new', 'cover01', '--format', 'still', '--config', p.cfg);
    console.log(a.stdout + b.stdout);
    expect([a.status, b.status]).toEqual([0, 0]);
    const ra = read(path.join(p.dir, 'pieces', 'reel01', 'piece.json'));
    const rb = read(path.join(p.dir, 'pieces', 'cover01', 'piece.json'));
    expect(ra.stages).toEqual(ROWS.get('short_vertical').stages);
    expect(rb.stages).toEqual(['treatment', 'scout', 'finish', 'critic']);
    expect(a.stdout).toMatch(/stages \(11\): treatment scout plan previs animatic plates edit sound finish preflight critic/);
    expect(b.stdout).toMatch(/stages \(4\): treatment scout finish critic/);
    expect(ra).toEqual({ ...pieceRecord('reel01', ROWS.get('short_vertical'), ra.made) });
    expect(Date.parse(ra.made)).toBeGreaterThan(0);
  });

  it('marks an untested row and refuses an unknown row, a piece that exists and a bad id', () => {
    const p = project();
    const t = run(BIN, 'new', 'trailer01', '--format', 'trailer_wide', '--config', p.cfg);
    expect(t.status).toBe(0);
    expect(t.stdout).toMatch(/UNTESTED row/);
    expect(read(path.join(p.dir, 'pieces', 'trailer01', 'piece.json')).untested).toBe(true);
    const u = run(BIN, 'new', 'x1', '--format', 'square_promo', '--config', p.cfg);
    expect([u.status, u.stderr]).toEqual([1, expect.stringMatching(/format square_promo names no row \(rows: build_story, /)]);
    expect(run(BIN, 'new', 'trailer01', '--format', 'still', '--config', p.cfg).stderr).toMatch(/piece trailer01 is already there/);
    const bad = run(BIN, 'new', 'Bad Id', '--format', 'still', '--config', p.cfg);
    expect([bad.status, bad.stderr]).toEqual([1, expect.stringMatching(/piece id must match/)]);
    expect(fs.readdirSync(path.join(p.dir, 'pieces')).sort()).toEqual(['trailer01']);
  });

  it('a wrong flag or a missing --format prints the usage and exits 2', () => {
    for (const args of [['new', 'x', '--format', 'still', '--shape', '1x1'], ['new', 'x'], ['new', '--format', 'still'], ['formats', '--piece', 'x']]) {
      const r = run(BIN, ...args);
      expect(r.status, args.join(' ')).toBe(2);
      expect(r.stderr).toMatch(/cutroom new <id> --format <row>/);
    }
  });

  it('a new format added as one JSON file in a scratch copy of the package works with 0 code changes', () => {
    const copy = path.join(scratch('copy'), 'cutroom');
    const skip = new Set(['node_modules', 'out', 'test', 'fixtures', '.git']);
    fs.cpSync(PKG, copy, { recursive: true, filter: (src) => !skip.has(path.basename(src)) || src === PKG });
    const before = fs.readdirSync(path.join(copy, 'src')).map((f) => fs.readFileSync(path.join(copy, 'src', f), 'utf8')).join('');
    const row = { ...structuredClone(ROWS.get('feature_spotlight')), id: 'square_promo', title: 'Square promo', untested: true };
    row.shapes = [{ size: '1080x1080', role: 'master' }];
    row.platforms = ['instagram_feed'];
    row.delivery = { masters: [{ platform: 'instagram_feed', shape: '1080x1080' }], cover: { shape: '1080x1080' }, caption: true, sync_note: false };
    row.stages = ['treatment', 'plan', 'edit', 'finish', 'critic'];
    fs.writeFileSync(path.join(copy, 'formats', 'square_promo.json'), JSON.stringify(row, null, 2));
    const p = project();
    const bin = path.join(copy, 'bin', 'cutroom.mjs');
    const f = run(bin, 'formats');
    expect(f.status, f.stdout).toBe(0);
    expect(f.stdout).toMatch(/cutroom formats: 10 rows/);
    const n = run(bin, 'new', 'promo01', '--format', 'square_promo', '--config', p.cfg);
    console.log(n.stdout);
    expect(n.status, n.stderr).toBe(0);
    expect(n.stdout).toMatch(/stages \(5\): treatment plan edit finish critic/);
    expect(read(path.join(p.dir, 'pieces', 'promo01', 'piece.json')).shapes).toEqual(['1080x1080']);
    const after = fs.readdirSync(path.join(copy, 'src')).map((x) => fs.readFileSync(path.join(copy, 'src', x), 'utf8')).join('');
    expect(after).toBe(before);
    // the package itself still has its nine rows
    expect(loadFormats().rows.size).toBe(9);
  });

  it('a project may add rows in its own formats folder through the config', () => {
    const p = project({ formats: './formats' });
    fs.mkdirSync(path.join(p.dir, 'formats'));
    fs.writeFileSync(path.join(p.dir, 'formats', 'poster_tall.json'), JSON.stringify({ ...ROWS.get('still'), id: 'poster_tall', title: 'Poster, tall' }));
    const f = run(BIN, 'formats', '--config', p.cfg);
    expect(f.status).toBe(0);
    expect(f.stdout).toMatch(/ok {4}poster_tall .*\(project\)/);
    expect(run(BIN, 'new', 'poster01', '--format', 'poster_tall', '--config', p.cfg).status).toBe(0);
  });
});

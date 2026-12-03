// Tripwires (P2-947): frozen code prop kinds and a noise ceiling in the five look shaders. The first block runs both
// checks on the real tree (this is the tripwire npm test trips); the rest prove the logic on scratch copies in the OS
// temp folder (HARNESS_ROOT plus HARNESS_STATE=local for the CLI runs), never on the real state or the real game folder.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  KINDS_FILE, CEILING_FILE, EXCEPTIONS_FILE, KINDS_DIR,
  kindFiles, checkKinds, stripComments, functionsOf, closure, noiseHits, checkNoise, countAll, applyExceptions, lowerCeiling,
} from './lookguard_lib.mjs';
import { runKinds, runNoise, parseArgs, USAGE } from './lookguard.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CLI = path.join(REPO, 'harness', 'bin', 'lookguard.mjs');
const tmps = [];
const scratch = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lookguard-')); tmps.push(d); return d; };
afterAll(() => { for (const d of tmps) fs.rmSync(d, { recursive: true, force: true }); });
const write = (root, rel, text) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const cli = (root, args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' } });

// A scratch repo: the real kinds folder listing (empty files), the real five shaders with their includes, the real data.
function copyRepo() {
  const root = scratch();
  for (const f of fs.readdirSync(path.join(REPO, KINDS_DIR))) write(root, `${KINDS_DIR}/${f}`, '');
  for (const f of [KINDS_FILE, CEILING_FILE, EXCEPTIONS_FILE]) write(root, f, fs.readFileSync(path.join(REPO, f), 'utf8'));
  const ceiling = readJson(path.join(REPO, CEILING_FILE));
  for (const row of Object.values(ceiling.shaders)) {
    const cl = closure(path.join(REPO, row.file), path.join(REPO, 'game'), (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } });
    for (const f of cl.files) write(root, path.relative(REPO, f.file), f.src);
  }
  return root;
}

describe('the real tree (the tripwire itself)', () => {
  it('every code kind is on the frozen blockout list with a reason, and no shader is over its noise ceiling, in under 5 s', () => {
    const t0 = Date.now();
    const k = runKinds(REPO);
    const n = runNoise(REPO);
    const ms = Date.now() - t0;
    expect(k.errors).toEqual([]);
    expect(n.errors).toEqual([]);
    expect(Object.keys(n.counts).sort()).toEqual(['crowd_body', 'lib_surface', 'road_b', 'vehicle_b', 'wear_ground']);
    expect(ms).toBeLessThan(5000);
  });
});

describe('frozen kinds', () => {
  it('ignores Godot side files and dot files', () => {
    expect(kindFiles(['a.gd', 'a.gd.uid', 'b.glb.import', '.DS_Store', 'c.tscn'])).toEqual(['a.gd', 'c.tscn']);
  });

  it('a new file in the kinds folder fails until it is listed with a reason (a temp file in a scratch copy)', () => {
    const root = copyRepo();
    expect(runKinds(root).ok).toBe(true);
    write(root, `${KINDS_DIR}/zz_new_code_kind.gd`, 'extends Node3D\n');
    write(root, `${KINDS_DIR}/zz_new_code_kind.gd.uid`, 'uid://x\n');
    const r = runKinds(root);
    expect(r.ok).toBe(false);
    expect(r.unlisted).toEqual(['zz_new_code_kind.gd']);
    expect(r.errors[0]).toMatch(/new code kind .*zz_new_code_kind\.gd.*lk_blender_makes_code_places/);
    // listed without a reason: still refused
    const list = readJson(path.join(root, KINDS_FILE));
    list.kinds.push({ file: 'zz_new_code_kind.gd', reason: ' ' });
    write(root, KINDS_FILE, JSON.stringify(list));
    expect(runKinds(root).noReason).toEqual(['zz_new_code_kind.gd']);
    expect(runKinds(root).ok).toBe(false);
    // listed with a reason: passes
    list.kinds[list.kinds.length - 1].reason = 'blockout stand-in for the CP trial until its Blender model lands';
    write(root, KINDS_FILE, JSON.stringify(list));
    expect(runKinds(root).ok).toBe(true);
  });

  it('a removed kind is a stale row, never a failure; a duplicate row and a malformed list fail', () => {
    expect(checkKinds(['a.gd'], { kinds: [{ file: 'a.gd', reason: 'old one' }, { file: 'gone.gd', reason: 'old one' }] })).toMatchObject({ ok: true, stale: ['gone.gd'] });
    expect(checkKinds(['a.gd'], { kinds: [{ file: 'a.gd', reason: 'old one' }, { file: 'a.gd', reason: 'again' }] })).toMatchObject({ ok: false, duplicate: ['a.gd'] });
    expect(checkKinds(['a.gd'], {}).ok).toBe(false);
    expect(checkKinds(['a.gd'], { kinds: [{ reason: 'no file' }, { file: 'a.gd', reason: 'old one' }] }).ok).toBe(false);
  });
});

describe('noise counting', () => {
  const lib = [
    'uniform sampler2D noise_tex : repeat_enable;',
    'uniform sampler2D albedo_tex;',
    '// float fake_noise(vec2 p) { return 0.0; }  a comment is not code',
    'float h2(vec2 p) { uint h = uint(p.x); h ^= h >> 16u; return float(h); }',
    'float n2(vec2 p) { return texture(noise_tex, p).r; }',
    'float fbm(vec2 p) {',
    '  return 0.5 * n2(p) + 0.5 * n2(p * 2.0);',
    '}',
    'float rowhash(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }',
    'float mystery(vec2 p) { return fract(sin(p.x) * 9.0); }',
    'vec3 plain(vec2 p) { return texture(albedo_tex, p).rgb; }',
  ].join('\n');
  const main = [
    'shader_type spatial;',
    '#include "res://lib.gdshaderinc"',
    '/* fbm(x) in a block comment',
    '   n2(y) */',
    'void fragment() {',
    '  float a = fbm(UV) + h2(UV);',
    '  float b = texture(noise_tex, UV * 3.0).r;',
    '  float c = fract(sin(UV.x * 91.0) * 1e4);',
    '  vec3 d = plain(UV);',
    '}',
  ].join('\n');
  const files = (more = {}) => {
    const src = { '/g/main.gdshader': main, '/g/lib.gdshaderinc': lib, ...more };
    return closure('/g/main.gdshader', '/g', (f) => (f in src ? src[f] : null));
  };

  it('strips comments but keeps line numbers', () => {
    const s = stripComments('a // b\n/* c\n d */ e');
    expect(s.split('\n').length).toBe(3);
    expect(s).not.toMatch(/[bcd]/);
    expect(s).toMatch(/e$/);
  });

  it('finds function bodies with nested braces', () => {
    const fns = functionsOf('float f(vec2 p) { if (p.x > 0.0) { return 1.0; } return 0.0; }\nvoid fragment() { }');
    expect(fns.map((f) => f.name)).toEqual(['f', 'fragment']);
  });

  it('knows noise functions by name, by a noise texture read and by a hash idiom; counts calls, inline reads and inline hashes, never a definition or a comment', () => {
    const cl = files();
    expect(cl.missing).toEqual([]);
    const { fns, hits } = noiseHits(cl.files);
    expect(fns).toEqual(['fbm', 'h2', 'mystery', 'n2', 'rowhash']);
    const what = hits.map((h) => `${path.basename(h.file)}:${h.line}:${h.what}`);
    expect(what).toEqual([
      'lib.gdshaderinc:7:n2', 'lib.gdshaderinc:7:n2',
      'main.gdshader:6:fbm', 'main.gdshader:6:h2', 'main.gdshader:7:noise texture', 'main.gdshader:8:fract(sin()',
    ]);
  });

  it('a name listed in noise_fns counts even when it reads as nothing', () => {
    const cl = files({ '/g/main.gdshader': main.replace('vec3 d = plain(UV);', 'vec3 d = plain(UV) + plain(UV);') });
    expect(noiseHits(cl.files).hits.length).toBe(6);
    expect(noiseHits(cl.files, { noiseFns: ['plain'] }).hits.length).toBe(8);
  });

  it('follows includes recursively, stops on a cycle and reports a missing include', () => {
    const src = { '/g/a.gdshader': '#include "res://b.gdshaderinc"\n', '/g/b.gdshaderinc': '#include "c.gdshaderinc"\n#include "res://a.gdshader"\n', '/g/c.gdshaderinc': 'float hashy(float x) { return x; }\nfloat k = hashy(1.0);' };
    const cl = closure('/g/a.gdshader', '/g', (f) => (f in src ? src[f] : null));
    expect(cl.files.map((f) => f.file)).toEqual(['/g/a.gdshader', '/g/b.gdshaderinc', '/g/c.gdshaderinc']);
    expect(noiseHits(cl.files).hits.length).toBe(1);
    const miss = closure('/g/a.gdshader', '/g', (f) => (f === '/g/a.gdshader' ? src[f] : null));
    expect(miss.missing).toEqual(['/g/b.gdshaderinc']);
  });
});

describe('noise ceiling', () => {
  const ceiling = { shaders: { s: { file: 'x', ceiling: 3, files: { x: 3 } } } };
  const hits = (n, text = 'float a = n2(p);') => Array.from({ length: n }, (_, i) => ({ file: 'x', line: i + 1, text, what: 'n2' }));
  const count = (h, ex = { exceptions: [] }) => { const c = applyExceptions(h, ex); return { s: { total: c.total, files: c.files, excepted: c.excepted } }; };

  it('at the ceiling passes, under it passes with a note, over it fails naming the rule and the file that rose', () => {
    expect(checkNoise(count(hits(3)), ceiling, {}).ok).toBe(true);
    const low = checkNoise(count(hits(2)), ceiling, {});
    expect(low.ok).toBe(true);
    expect(low.notes[0]).toMatch(/under its ceiling 3/);
    const high = checkNoise(count(hits(4)), ceiling, {});
    expect(high.ok).toBe(false);
    expect(high.errors[0]).toMatch(/s: 4 noise calls, ceiling 3.*lk_wear_built_into_the_asset.*x 3 -> 4/);
  });

  it('an excepted line with a reason is not counted; an exception without a reason fails', () => {
    const h = [...hits(3), { file: 'x', line: 9, text: '  float k = n2(q);  ', what: 'n2' }];
    const ok = { exceptions: [{ file: 'x', line: 'float k = n2(q);', reason: 'kerb chips at 1.5 m, owner asked', task: 'P2-000' }] };
    expect(checkNoise(count(h, ok), ceiling, ok)).toMatchObject({ ok: true, rows: [{ count: 3, excepted: 1 }] });
    const bad = { exceptions: [{ file: 'x', line: 'float k = n2(q);', reason: '' }] };
    const r = checkNoise(count(h, bad), ceiling, bad);
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/has no reason/);
  });

  it('a missing shader file, a shader without a ceiling and a malformed ceiling fail', () => {
    expect(checkNoise({}, ceiling, {}, { s: ['x'] }).ok).toBe(false);
    expect(checkNoise({ ...count(hits(1)), t: { total: 0, files: {} } }, ceiling, {}).ok).toBe(false);
    expect(checkNoise(count(hits(1)), {}, {}).ok).toBe(false);
    expect(checkNoise(count(hits(1)), { shaders: { s: { file: 'x', ceiling: -1 } } }, {}).ok).toBe(false);
  });

  it('lower only ever lowers', () => {
    const { ceiling: next, lowered } = lowerCeiling({ shaders: { s: { file: 'x', ceiling: 3 }, t: { file: 'y', ceiling: 1 } } }, { s: { total: 2, files: { x: 2 } }, t: { total: 5, files: { y: 5 } } });
    expect(lowered).toEqual([{ shader: 's', from: 3, to: 2 }]);
    expect(next.shaders.s).toEqual({ file: 'x', ceiling: 2, files: { x: 2 } });
    expect(next.shaders.t.ceiling).toBe(1);
  });

  it('one new noise call in a real shader (road_b, scratch copy) fails; its line in the exceptions file passes', () => {
    const root = copyRepo();
    expect(runNoise(root).ok).toBe(true);
    const inc = 'game/render/shaders/road_b.gdshaderinc';
    const src = fs.readFileSync(path.join(root, inc), 'utf8');
    const line = 'float tripwire_probe(vec2 p) { return fbm(p * 3.0); }';
    write(root, inc, `${src}\n${line}\n`);
    const r = runNoise(root);
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/road_b: \d+ noise calls, ceiling \d+/);
    write(root, EXCEPTIONS_FILE, JSON.stringify({ exceptions: [{ file: inc, line, reason: 'probe of the tripwire test', task: 'P2-947' }] }));
    expect(runNoise(root).ok).toBe(true);
    // a call removed: the count falls, still green, and lower holds the gain
    write(root, EXCEPTIONS_FILE, JSON.stringify({ exceptions: [] }));
    write(root, inc, src.replace(/\bfbm\(/, 'n2('));
    const fell = runNoise(root);
    expect(fell.ok).toBe(true);
    expect(fell.notes.join(' ')).toMatch(/road_b: .* under its ceiling/);
  });

  it('countAll counts a stale exception row as stale, not as a failure', () => {
    const root = copyRepo();
    const ceil = readJson(path.join(root, CEILING_FILE));
    const r = countAll(root, ceil, { exceptions: [{ file: 'game/x.gdshader', line: 'float q = n2(p);', reason: 'gone' }] });
    expect(r.staleExceptions.length).toBe(1);
  });
});

describe('the command', () => {
  let root;
  beforeAll(() => { root = copyRepo(); });

  it('parses flags, refuses an unknown flag or argument', () => {
    expect(parseArgs([])).toMatchObject({ cmd: 'check', json: false, error: null });
    expect(parseArgs(['noise', '--json'])).toMatchObject({ cmd: 'noise', json: true });
    expect(parseArgs(['lines', 'road_b'])).toMatchObject({ cmd: 'lines', shader: 'road_b', error: null });
    expect(parseArgs(['lines']).error).toMatch(/needs a shader/);
    expect(parseArgs(['--nope']).error).toMatch(/unknown flag/);
    expect(parseArgs(['bake']).error).toMatch(/unknown argument/);
  });

  it('--help prints the usage and exits 0; a wrong flag prints it and exits non-zero', () => {
    const h = cli(root, ['--help']);
    expect(h.status).toBe(0);
    expect(h.stdout).toContain(USAGE);
    const bad = cli(root, ['--frobnicate']);
    expect(bad.status).not.toBe(0);
    expect(bad.stderr).toContain(USAGE);
  });

  it('check exits 0 on a clean scratch root and 1 after a new kind; lower rewrites a fallen ceiling only', () => {
    expect(cli(root, ['--root', root]).status).toBe(0);
    write(root, `${KINDS_DIR}/zz_cli_kind.gd`, '');
    const r = cli(root, ['kinds', '--root', root, '--json']);
    expect(r.status).toBe(1);
    expect(JSON.parse(r.stdout).kinds.unlisted).toEqual(['zz_cli_kind.gd']);
    fs.rmSync(path.join(root, `${KINDS_DIR}/zz_cli_kind.gd`));
    const before = fs.readFileSync(path.join(root, CEILING_FILE), 'utf8');
    expect(cli(root, ['lower', '--root', root]).stdout).toMatch(/no ceiling to lower/);
    expect(fs.readFileSync(path.join(root, CEILING_FILE), 'utf8')).toBe(before);
    const c = readJson(path.join(root, CEILING_FILE));
    c.shaders.vehicle_b.ceiling += 2;
    write(root, CEILING_FILE, JSON.stringify(c));
    expect(cli(root, ['lower', '--root', root]).stdout).toMatch(/vehicle_b: ceiling \d+ -> \d+/);
    expect(readJson(path.join(root, CEILING_FILE)).shaders.vehicle_b.ceiling).toBe(c.shaders.vehicle_b.ceiling - 2);
  });
});

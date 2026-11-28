import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { provideInputs } from './snapinputs.mjs';

// P2-306: a verify snapshot gets the gitignored test inputs of the main checkout (data/ folders, harness/reports/map
// without pictures) as clones, so npm test there runs the same tests. Scratch repos only.

const SNAPSHOT = path.join(path.dirname(new URL(import.meta.url).pathname), 'snapshot.mjs');
let main, snap;
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const put = (root, f, text) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); };
const has = (root, f) => fs.existsSync(path.join(root, f));

beforeEach(() => {
  main = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-snapinputs-'));
  git(main, 'init', '-q');
  put(main, '.gitignore', 'harness/reports/*\n!harness/reports/.gitkeep\n/data/*\n!/data/SOURCES.json\n.worktrees/\n');
  put(main, 'data/SOURCES.json', '{"files":{}}\n');
  put(main, 'harness/reports/.gitkeep', '');
  git(main, 'add', '-A'); git(main, 'commit', '-q', '-m', 'base');
  put(main, 'data/pilot_centre/osm.json', '{"osm":1}\n');
  put(main, 'data/ual/clips/walk.glb', 'glb');
  put(main, 'data/loose.bin', 'bin');
  put(main, 'harness/reports/map/lanes.json', '{"lanes":[]}\n');
  put(main, 'harness/reports/map/zoning/summary.json', '{}\n');
  put(main, 'harness/reports/map/repairs.jsonl', '{}\n');
  put(main, 'harness/reports/map/graph_pilot.png', 'png');
  put(main, 'harness/reports/map/graph_pilot.svg', '<svg/>');
  // P2-727: the built MakeHuman FBX copies (gitignored game/characters/mh_src/)
  put(main, '.gitignore', fs.readFileSync(path.join(main, '.gitignore'), 'utf8') + 'game/characters/mh_src/\n');
  put(main, 'game/characters/mh_src/male.fbx', 'fbx');
  put(main, 'game/characters/mh_src/male.fbx.import', '[remap]\n');
  snap = path.join(main, '.worktrees', 'verify');
  git(main, 'worktree', 'add', '-q', '--detach', snap, 'HEAD');
});
afterEach(() => { fs.rmSync(main, { recursive: true, force: true }); });

describe('provideInputs (P2-306)', () => {
  it('clones the gitignored data entries and the map reports without pictures; the tracked pin file stays the commit\'s', () => {
    put(snap, 'harness/reports/map/old_left_over.json', '{}');
    put(snap, 'data/pilot_centre/stale.json', '{}');
    const out = provideInputs(snap, main);
    expect(out.map((o) => o.path)).toEqual(['data/loose.bin', 'data/pilot_centre', 'data/ual', 'harness/reports/map', 'game/world/baked/lib', 'game/characters/mh_src']);
    // P2-727: test:godot in a snapshot loads the built MakeHuman body's FBX and its import setting
    for (const f of ['game/characters/mh_src/male.fbx', 'game/characters/mh_src/male.fbx.import']) expect(fs.readFileSync(path.join(snap, f), 'utf8'), f).toBe(fs.readFileSync(path.join(main, f), 'utf8'));
    for (const f of ['data/pilot_centre/osm.json', 'data/ual/clips/walk.glb', 'data/loose.bin', 'harness/reports/map/lanes.json', 'harness/reports/map/zoning/summary.json', 'harness/reports/map/repairs.jsonl']) {
      expect(fs.readFileSync(path.join(snap, f), 'utf8'), f).toBe(fs.readFileSync(path.join(main, f), 'utf8'));
    }
    expect(has(snap, 'harness/reports/map/graph_pilot.png')).toBe(false);
    expect(has(snap, 'harness/reports/map/graph_pilot.svg')).toBe(false);
    // what an earlier snapshot left is replaced
    expect(has(snap, 'harness/reports/map/old_left_over.json')).toBe(false);
    expect(has(snap, 'data/pilot_centre/stale.json')).toBe(false);
    expect(out.find((o) => o.path === 'harness/reports/map')).toMatchObject({ status: 'cloned', files: 3 });
    // a copy, not a link: a write in the snapshot never reaches the main checkout
    fs.writeFileSync(path.join(snap, 'data/pilot_centre/osm.json'), 'changed');
    expect(fs.readFileSync(path.join(main, 'data/pilot_centre/osm.json'), 'utf8')).toBe('{"osm":1}\n');
    expect(fs.lstatSync(path.join(snap, 'data/pilot_centre')).isSymbolicLink()).toBe(false);
  });

  it('names a missing input and never runs on the main checkout itself', () => {
    fs.rmSync(path.join(main, 'harness/reports/map'), { recursive: true });
    expect(provideInputs(snap, main).find((o) => o.path === 'harness/reports/map')).toEqual({ path: 'harness/reports/map', status: 'missing' });
    expect(() => provideInputs(main, main)).toThrow(/main checkout/);
  });
});

describe('snapshot.mjs usage (P2-306)', () => {
  it('--help prints the usage; a wrong flag or a bad --name prints it and exits non-zero, with no worktree made', () => {
    const run = (...a) => spawnSync(process.execPath, [SNAPSHOT, ...a], { env: { ...process.env, HARNESS_ROOT: main }, encoding: 'utf8' });
    const help = run('--help');
    expect(help.status).toBe(0);
    expect(help.stdout).toMatch(/^Usage: node harness\/bin\/snapshot\.mjs/);
    for (const a of [['--bogus'], ['--name'], ['--name', '../x'], ['HEAD', 'HEAD~1']]) {
      const r = run(...a);
      expect(r.status, a.join(' ')).toBe(2);
      expect(r.stderr).toMatch(/Usage: node harness\/bin\/snapshot\.mjs/);
    }
    expect(has(main, '.worktrees/x')).toBe(false);
  });
});

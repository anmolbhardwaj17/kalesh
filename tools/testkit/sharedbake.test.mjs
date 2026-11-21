// The cache key of the shared pilot bake (P1-038 acceptance: a code change in tools/bake invalidates the shared bake).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { hashInputs, restoreStage } from './sharedbake.mjs';

function tempRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sharedbake-key-'));
  const put = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  };
  put('tools/bake/main.ts', 'export const a = 1;\n');
  put('tools/bake/graph/build.ts', 'export const b = 1;\n');
  put('tools/bake/graph/build.test.ts', 'test\n');
  put('tools/geo/projection.ts', 'export const p = 1;\n');
  put('harness/data/districts.json', '{}\n');
  put('harness/data/milestones.json', '{}\n');
  put('data/SOURCES.json', JSON.stringify({ files: { osm: { sha256: 'aa' }, other: { sha256: 'bb' } } }));
  return { root, put };
}

describe('shared bake cache key', () => {
  it('the same inputs give the same key; a code, data or pin change gives another; a test, the milestones file or an unrelated pin does not', () => {
    const { root, put } = tempRoot();
    const key = () => hashInputs(root, ['osm']);
    const base = key();
    expect(base).toMatch(/^[0-9a-f]{16}$/);
    expect(key()).toBe(base);
    // not bake inputs
    put('tools/bake/graph/build.test.ts', 'a different test\n');
    put('harness/data/milestones.json', '{"x":1}\n');
    put('data/SOURCES.json', JSON.stringify({ files: { osm: { sha256: 'aa' }, other: { sha256: 'cc' } } }));
    // P2-306: score and state files (lib.mjs TREE_SKIP) are not bake inputs either
    put('harness/data/reality_scores.json', '{"objects":[1]}\n');
    put('harness/data/rules.json', '{"rules":[1]}\n');
    put('harness/data/critic/P2-1/2026-11-22.json', '{}\n');
    expect(key()).toBe(base);
    // bake inputs
    put('tools/bake/graph/build.ts', 'export const b = 2;\n');
    const code = key();
    expect(code).not.toBe(base);
    put('tools/geo/projection.ts', 'export const p = 2;\n');
    const geo = key();
    expect(geo).not.toBe(code);
    put('harness/data/districts.json', '{"a":1}\n');
    const data = key();
    expect(data).not.toBe(geo);
    put('data/SOURCES.json', JSON.stringify({ files: { osm: { sha256: 'zz' } } }));
    expect(key()).not.toBe(data);
    put('tools/bake/new.ts', 'export {};\n');
    expect(key()).not.toBe(data);
    fs.rmSync(root, { recursive: true, force: true });
  });
});

describe('the stage folder after a special bake (P2-191)', () => {
  it('the whole bake\'s stage files go back: a changed one is replaced, an equal one and other files are left, no whole bake in the cache touches nothing', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sharedbake-stage-'));
    const base = path.join(tmp, 'cache');
    const stage = path.join(tmp, 'stage');
    fs.mkdirSync(stage, { recursive: true });
    fs.writeFileSync(path.join(stage, 'graph_repaired.json'), '{"edges":6739}');
    fs.writeFileSync(path.join(stage, 'lanes.json'), '{"lanes":1}');
    fs.writeFileSync(path.join(stage, 'osm.json'), '{"source":true}');
    // no whole bake yet
    expect(restoreStage(base, stage)).toEqual([]);
    expect(fs.readFileSync(path.join(stage, 'graph_repaired.json'), 'utf8')).toBe('{"edges":6739}');
    // the whole bake kept its copies but is not finished: still nothing
    fs.mkdirSync(path.join(base, 'full', 'stage'), { recursive: true });
    fs.writeFileSync(path.join(base, 'full', 'stage', 'graph_repaired.json'), '{"edges":6751}');
    fs.writeFileSync(path.join(base, 'full', 'stage', 'lanes.json'), '{"lanes":1}');
    expect(restoreStage(base, stage)).toEqual([]);
    fs.writeFileSync(path.join(base, 'full', 'done.json'), '{}');
    const lanesTime = fs.statSync(path.join(stage, 'lanes.json')).mtimeMs;
    expect(restoreStage(base, stage)).toEqual(['graph_repaired.json']);
    expect(fs.readFileSync(path.join(stage, 'graph_repaired.json'), 'utf8')).toBe('{"edges":6751}');
    expect(fs.statSync(path.join(stage, 'lanes.json')).mtimeMs).toBe(lanesTime);
    expect(fs.readFileSync(path.join(stage, 'osm.json'), 'utf8')).toBe('{"source":true}');
    expect(fs.readdirSync(stage).sort()).toEqual(['graph_repaired.json', 'lanes.json', 'osm.json']);
    // nothing to do the second time
    expect(restoreStage(base, stage)).toEqual([]);
    fs.rmSync(tmp, { recursive: true, force: true });
  });
});

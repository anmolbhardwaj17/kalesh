#!/usr/bin/env node
// Crowd body build (P2-162): every body of game/data/people/bodies.json baked for the crowd's one draw call a body:
// the mesh at three detail levels and every clip as a texture of bone matrices.
//   node tools/characters/crowd_build.mjs [<body id> ...]
// Runs game/characters/tools/build_crowd.gd headless (bake code: game/characters/crowd/crowd_bake.gd) and writes
// game/characters/rig/crowd/<id>.res (committed). Prints one line per body and per clip: rows, length, the ground
// height, a walk's own speed, a sit's seat height. A new character model: add its row to bodies.json, run this.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ids = process.argv.slice(2);
const bin = spawnSync('node', ['harness/bin/godot.mjs', 'path'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
const r = spawnSync(bin, ['--headless', '--path', 'game', '-s', 'res://characters/tools/build_crowd.gd', '--quit-after', '200000', ...(ids.length ? ['--', ...ids] : [])],
  { cwd: ROOT, encoding: 'utf8', timeout: 900000, maxBuffer: 64 * 1024 * 1024 });
const text = `${r.stdout}\n${r.stderr}`;
const bad = r.status !== 0 || /SCRIPT ERROR|^ERROR: (?!.*(leaked|still in use|Pages in use))/m.test(text) || !/build_crowd: ok/.test(text);
const lines = text.split('\n').filter((l) => /^(body|clip|build_crowd)/.test(l) || (bad && /ERROR|error|at:/.test(l)));
console.log(lines.join('\n'));
if (bad) { console.log(`crowd_build: failed (exit ${r.status})`); process.exit(1); }
const dir = path.join(ROOT, 'game/characters/rig/crowd');
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.res'))) console.log(`${path.relative(ROOT, path.join(dir, f))} ${(fs.statSync(path.join(dir, f)).size / 1e6).toFixed(2)} MB`);

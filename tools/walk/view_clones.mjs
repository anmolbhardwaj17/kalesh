#!/usr/bin/env node
// P2-436: the clone check of the walk (tools/walk/walk.mjs cloneCheck: identical plants in view, same mesh and form,
// height within 6 percent, crown or width within 8 percent) on fixed board views instead of walk poses: the views of
// harness/data/benchmark.json whose id starts with a prefix (default the PD-01 golden street's ten fixed views,
// pd01_*_day). Each view's eye and target (ground metres, heights over the ground under them, which the planting gives:
// the median height of the plants within 30 m) make the pose; its tier (d15 or d60) the range. Placement data only, no
// game run: prints per view the trees and shrubs in view, how many have an identical twin and the share.
// usage: node tools/walk/view_clones.mjs [--prefix pd01_] [--suffix _day] [--zone PD-01] [--game <game dir>] [--json]
// (a view from high over the street, pd01_top, sees no plant within the d60 range: it prints 0 of 0)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zoneRect, cloneCheck } from './walk.mjs';
import { loadPlacements, tileIndex, loadWorld } from './io.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const prefix = arg('prefix', 'pd01_');
const suffix = arg('suffix', '_day');
const zoneId = arg('zone', 'PD-01');
const gameDir = path.resolve(arg('game', path.join(ROOT, 'game')));
const views = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'benchmark.json'), 'utf8')).views.filter((v) => v.id.startsWith(prefix) && v.id.endsWith(suffix));
const zone = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'zones.json'), 'utf8')).zones.find((z) => z.id === zoneId);
const idx = tileIndex(gameDir);
const rect = zoneRect(zone, { size: idx.size ?? 250, offset: idx.offset ?? [0, 0] });
const world = loadWorld(gameDir, rect, 100);
const items = loadPlacements(gameDir, rect, { origins: world.origins, size: world.size });
const groundAt = (x, z) => {
  const ys = items.filter((it) => Math.hypot(it.x - x, it.z - z) < 30).map((it) => it.y).sort((a, b) => a - b);
  return ys.length ? ys[Math.floor(ys.length / 2)] : 0;
};
const out = [];
for (const v of views) {
  const [ex, ez] = v.pose.eye;
  const [tx, tz, th] = v.pose.target;
  const gy = groundAt(ex, ez);
  const cam = [ex, gy + v.pose.h, ez];
  const target = [tx, (th <= -1 ? gy : groundAt(tx, tz)) + Math.max(th, 0), tz];
  const d = v.tier === 'd60' ? 60 : 15;
  const cc = cloneCheck(items, { d, cam, target });
  const t = cc.clone.per.tree;
  const b = cc.clone.per.bush;
  out.push({ view: v.id, trees: { n: t.n, twins: t.twins, share: t.share, top: t.top }, shrubs: { n: b.n, twins: b.twins, share: b.share, top: b.top } });
}
if (process.argv.includes('--json')) console.log(JSON.stringify(out, null, 1));
else {
  for (const r of out) console.log(`${r.view.padEnd(30)} trees ${String(r.trees.twins).padStart(3)} of ${String(r.trees.n).padStart(3)} with a twin (${Math.round(r.trees.share * 100)}%)   shrubs ${String(r.shrubs.twins).padStart(3)} of ${String(r.shrubs.n).padStart(3)} (${Math.round(r.shrubs.share * 100)}%)`);
  const mt = Math.max(0, ...out.map((r) => r.trees.share));
  const mb = Math.max(0, ...out.map((r) => r.shrubs.share));
  console.log(`${out.length} views: worst tree share ${Math.round(mt * 100)}%, worst shrub share ${Math.round(mb * 100)}% (limit 30%)`);
}

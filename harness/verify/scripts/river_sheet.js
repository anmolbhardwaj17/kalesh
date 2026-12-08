// P2-555 the Yamuna outside the pilot (P2-1038: one level at the pilot outline, the bank skirt, the carve): the water sheet over the frame's channel (game/data/river_sheet.json, npm run
// yamuna). Prints the bake's own checks from the file (water faces over a road or deck, ground over the water, the
// join to the pilot's water at the outline with its gap and level step, the map edge, the edge over the bank; fails
// on a water face over a road, a gap at the outline or ground over the water), then shoots each view of params.views: [name, x, z, headingDeg, heightM, lookM, aheadM] from heightM over the ground at (x, z) moved aheadM
// along headingDeg (toward the river), looking toward a point lookM ahead at the ground's height. Camera poses only.
// (P2-1040) a view's eighth item {clear: true, trees: r}: the haze off for the shot (city('lod', {clear})), and the
// live trees and shrubs within r metres of (x, z) (city('lod', {trees})) tested against the sheet: one whose foot is
// inside a sheet triangle or in its wet mask stands in the water (fails).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const DATA = window.__scriptData || {};
const c = DATA.checks || {};
if (!DATA.pos || !DATA.idx) return S.failed('no river sheet (game/data/river_sheet.json): npm run yamuna');
S.log(`sheet: ${DATA.idx.length / 3} triangles, ${c.areaM2} m2; water faces over a road or bridge deck face ${c.waterOverRoad?.faces}; ground over the water ${c.groundOverWater?.under} of ${c.groundOverWater?.samples} samples`);
S.log(`join to the pilot's water at the outline: ${c.outlineGap?.samples} m of pilot water edge facing the frame's channel, longest gap ${c.outlineGap?.longestRunM} m; level step (P2-1038) at ${c.join?.samples} points: median ${c.join?.stepMedianM} m, p95 ${c.join?.stepP95M} m, max ${c.join?.stepMaxM} m`);
S.log(`map edge across the channel ${c.mapEdge?.channelM} m, the sheet reaches it on ${c.mapEdge?.sheetM} m`);
const k = c.skirt || {}, cv = c.carve || {};
S.log(`the bank skirt (P2-1038): ${k.skipped} edges at the pilot's water or the map edge, ${k.water} continued as water, ${k.bank} as an earth bank; its outer edge over the floor by more than 0.1 m at ${k.outerLips} of ${k.outerVertices} vertices, ${k.outerNoFloor} over no ground; the bank over the ground p50 ${k.bankOverGroundP50M} m, p99 ${k.bankOverGroundP99M} m; the carve lowers ${cv.vertices} frame ground vertices in ${cv.tiles} tiles (up to ${cv.maxM} m)`);
const bad = [];
if (c.waterOverRoad?.faces !== 0) bad.push(`${c.waterOverRoad?.faces} water faces over a road or deck`);
if (c.outlineGap?.longestRunM !== 0) bad.push(`gap ${c.outlineGap?.longestRunM} m at the pilot outline`);
if (c.groundOverWater?.under !== 0) bad.push(`${c.groundOverWater?.under} ground samples over the water`);
if (!(c.join?.stepMaxM <= 0.1)) bad.push(`level step ${c.join?.stepMaxM} m at the pilot outline (line 0.1 m)`);
if (k.outerLips !== 0) bad.push(`${k.outerLips} skirt edge vertices stand over the bank by more than 0.1 m`);
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.hud(false);
const VIEWS = P.views || [];
const out = { checks: c, views: {} };
// (P2-1040) the sheet's triangles in world metres, binned by 50 m, for the tree test
const O = DATA.origin || [0, 0, 0];
const bins = new Map();
for (let t = 0; t + 2 < DATA.idx.length; t += 3) {
  const vs = [0, 1, 2].map((q) => DATA.idx[t + q] * 3);
  const xs = vs.map((v) => DATA.pos[v] + O[0]), zs = vs.map((v) => DATA.pos[v + 2] + O[2]);
  for (let j = Math.floor(Math.min(...zs) / 50); j <= Math.floor(Math.max(...zs) / 50); j++) for (let i = Math.floor(Math.min(...xs) / 50); i <= Math.floor(Math.max(...xs) / 50); i++) {
    const k = `${i}_${j}`;
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k).push(t);
  }
}
const sheetY = (x, z) => {
  let best = null;
  for (const t of bins.get(`${Math.floor(x / 50)}_${Math.floor(z / 50)}`) || []) {
    const [a, b, d] = [0, 1, 2].map((q) => DATA.idx[t + q] * 3);
    const ax = DATA.pos[a] + O[0], az = DATA.pos[a + 2] + O[2], bx = DATA.pos[b] + O[0], bz = DATA.pos[b + 2] + O[2], cx = DATA.pos[d] + O[0], cz = DATA.pos[d + 2] + O[2];
    const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(den) < 1e-12) continue;
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den, w = 1 - u - v;
    if (u < -1e-9 || v < -1e-9 || w < -1e-9) continue;
    const y = u * (DATA.pos[a + 1] + O[1]) + v * (DATA.pos[b + 1] + O[1]) + w * (DATA.pos[d + 1] + O[1]);
    if (best == null || y > best) best = y;
  }
  return best;
};
for (const [name, x0, z0, heading, h, look, ahead = 0, opt = {}] of VIEWS) {
  const rad = (heading * Math.PI) / 180;
  const fx = Math.sin(rad), fz = -Math.cos(rad);
  const x = x0 + fx * ahead, z = z0 + fz * ahead;
  await D.teleport([x0, 0, z0]);
  await S.until(() => { const w = D.state().world; return w.ready && w.queue.attach === 0 && w.queue.reading === 0; }, { sim: 40, label: `${name}: tiles attached` });
  const y = D.state().player.pos[1];
  const ty = P.waterY ?? y;
  // (P2-1038) the player stands on the collider ground: the carve lowers it with the drawn ground
  S.log(`${name}: the player stands at ${y.toFixed(2)} m at ${x0}, ${z0}`);
  let trees = null;
  if (opt.trees) {
    const tr = await D.city('lod', { trees: { near: [x0, z0], r: opt.trees } });
    const inWater = (tr.pos || []).filter(([tx, , tz]) => sheetY(tx, tz) != null);
    trees = { trees: tr.trees, shrubs: tr.shrubs, wetMask: tr.wet, inSheet: inWater.length, first: inWater.slice(0, 5) };
    S.log(`${name}: ${tr.trees} trees and ${tr.shrubs} shrubs live within ${opt.trees} m; in the water: ${inWater.length} over a sheet triangle, ${tr.wet} in its wet mask${inWater.length ? ` (first ${JSON.stringify(inWater.slice(0, 5))})` : ''}`);
    if (inWater.length + tr.wet > 0) bad.push(`${name}: ${inWater.length + tr.wet} trees or shrubs in the water`);
  }
  if (opt.clear) await D.city('lod', { clear: false });
  await D.setCamera({ pos: [x, y + h, z], target: [x + fx * look, Math.min(ty, y + h - 0.2), z + fz * look] });
  await S.waitSim(4);
  await S.frames(20);
  const perf = await D.perf(1000);
  S.log(`${name}: camera ${h} m over the ground at ${Math.round(x)}, ${Math.round(z)} (${ahead} m on from ${x0}, ${z0}) looking ${heading} deg; frame p95 ${perf.frameMs?.p95} ms, ${perf.drawCalls} calls`);
  await S.shot(`river_${name}`);
  if (opt.clear) await D.city('lod', { clear: true });
  out.views[name] = { p95Ms: perf.frameMs?.p95 ?? null, drawCalls: perf.drawCalls ?? null, trees };
}
await D.setCamera(null);
if (bad.length) return S.failed(bad.join('; '));
return S.ok(out);

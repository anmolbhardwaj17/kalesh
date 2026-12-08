// P2-555 the Yamuna outside the pilot: the water sheet over the frame's channel (game/data/river_sheet.json, npm run
// yamuna). Prints the bake's own checks from the file (water faces over a road or deck, ground over the water, the
// join to the pilot's water at the outline with its gap and level step, the map edge, the edge over the bank; fails
// on a water face over a road, a gap at the outline or ground over the water), then shoots each view of params.views: [name, x, z, headingDeg, heightM, lookM, aheadM] from heightM over the ground at (x, z) moved aheadM
// along headingDeg (toward the river), looking toward a point lookM ahead at the ground's height. Camera poses only.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const DATA = window.__scriptData || {};
const c = DATA.checks || {};
if (!DATA.pos || !DATA.idx) return S.failed('no river sheet (game/data/river_sheet.json): npm run yamuna');
S.log(`sheet: ${DATA.idx.length / 3} triangles, ${c.areaM2} m2; water faces over a road or bridge deck face ${c.waterOverRoad?.faces}; ground over the water ${c.groundOverWater?.under} of ${c.groundOverWater?.samples} samples`);
S.log(`join to the pilot's water at the outline: ${c.outlineGap?.samples} m of pilot water edge facing the frame's channel, longest gap ${c.outlineGap?.longestRunM} m; level step median ${c.join?.stepMedianM} m, p95 ${c.join?.stepP95M} m, max ${c.join?.stepMaxM} m`);
S.log(`map edge across the channel ${c.mapEdge?.channelM} m, the sheet reaches it on ${c.mapEdge?.sheetM} m; the sheet's edge over the bank 2 m out: median ${c.edgeOverBank?.medianM} m, p90 ${c.edgeOverBank?.p90M} m`);
const bad = [];
if (c.waterOverRoad?.faces !== 0) bad.push(`${c.waterOverRoad?.faces} water faces over a road or deck`);
if (c.outlineGap?.longestRunM !== 0) bad.push(`gap ${c.outlineGap?.longestRunM} m at the pilot outline`);
if (c.groundOverWater?.under !== 0) bad.push(`${c.groundOverWater?.under} ground samples over the water`);
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.hud(false);
const VIEWS = P.views || [];
const out = { checks: c, views: {} };
for (const [name, x0, z0, heading, h, look, ahead = 0] of VIEWS) {
  const rad = (heading * Math.PI) / 180;
  const fx = Math.sin(rad), fz = -Math.cos(rad);
  const x = x0 + fx * ahead, z = z0 + fz * ahead;
  await D.teleport([x0, 0, z0]);
  await S.until(() => { const w = D.state().world; return w.ready && w.queue.attach === 0 && w.queue.reading === 0; }, { sim: 40, label: `${name}: tiles attached` });
  const y = D.state().player.pos[1];
  const ty = P.waterY ?? y;
  await D.setCamera({ pos: [x, y + h, z], target: [x + fx * look, Math.min(ty, y + h - 0.2), z + fz * look] });
  await S.waitSim(4);
  await S.frames(20);
  const perf = await D.perf(1000);
  S.log(`${name}: camera ${h} m over the ground at ${Math.round(x)}, ${Math.round(z)} (${ahead} m on from ${x0}, ${z0}) looking ${heading} deg; frame p95 ${perf.frameMs?.p95} ms, ${perf.drawCalls} calls`);
  await S.shot(`river_${name}`);
  out.views[name] = { p95Ms: perf.frameMs?.p95 ?? null, drawCalls: perf.drawCalls ?? null };
}
await D.setCamera(null);
if (bad.length) return S.failed(bad.join('; '));
return S.ok(out);

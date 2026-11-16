// P2-188 (one ground model): six fixed places shot before and after a change of the ground, at street level and from
// 30 m up, plus a flush probe across the street at each place. The places: an old city lane, the Connaught Place
// inner circle, the road into the India Gate hexagon, the ITO crossing (from Bahadur Shah Zafar Marg), the mouth of the Pragati Maidan tunnel and
// the ramp of the ITO flyover. A place is a WGS84 point (or world metres) on a road and a compass heading along it;
// camera heights are read from the drawn surface, never written down, so the same script frames the same view on
// any ground. The probe reads city('surface') every 0.5 m on a 50 m line across the road: the largest gap between
// the collider and the drawn surface, and the largest step between neighbouring samples that are not a kerb or a wall.
// Shots gv_<place>_street and gv_<place>_high. Params: {prefix: 'gv', only: [ids]}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const prefix = P.prefix || 'gv';
const PLACES = [
  { id: 'old_city_lane', lat: 28.657608, lon: 77.229239, heading: 171 },
  { id: 'cp_inner_circle', lat: 28.631834, lon: 77.220021, heading: 285 },
  { id: 'india_gate', lat: 28.610641, lon: 77.226026, heading: 63 },
  { id: 'ito_crossing', x: 1772.2, z: -1290.0, heading: 357 },
  { id: 'pragati_tunnel_mouth', x: 1627.0, z: 52.1, heading: 64.5 },
  { id: 'ito_flyover_ramp', lat: 28.62559, lon: 77.246876, heading: 0 },
];
const dir = (deg) => [Math.sin((deg * Math.PI) / 180), -Math.cos((deg * Math.PI) / 180)];
const ready = (label) => S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label });
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const out = {};
const problems = [];
for (const pl of PLACES) {
  if (P.only && !P.only.includes(pl.id)) continue;
  let x = pl.x;
  let z = pl.z;
  if (x === undefined) {
    const g = (await D.city('geo', { places: [{ id: pl.id, lat: pl.lat, lon: pl.lon }] }))[0];
    x = g.x;
    z = g.z;
  }
  const f = dir(pl.heading);
  const left = dir(pl.heading - 90);
  // the player stands 30 m behind the view point, out of both frames
  if (!(await D.teleport([x - f[0] * 30, 0, z - f[1] * 30, (pl.heading * Math.PI) / 180]))) { problems.push(`${pl.id}: the teleport failed`); continue; }
  await ready(`${pl.id}: tiles attached`);
  await S.waitSim(0.8);
  const base = D.state().player.pos[1];
  // the road under the view point and under the street camera (14 m behind it); a roof or a deck far off the
  // player's level is not the street
  const pts = [[x, z], [x - f[0] * 14, z - f[1] * 14]];
  const sf = await D.city('surface', { points: pts });
  const yOf = (r) => { const y = r.drawn ? r.drawnY : r.hit ? r.colliderY : base; return Math.abs(y - base) < 6 ? y : base; };
  const yAt = yOf(sf[0]);
  const yCam = yOf(sf[1]);
  // the flush probe across the street
  const line = [];
  for (let d = -25; d <= 25; d += 0.5) line.push([x + left[0] * d, z + left[1] * d]);
  const pr = await D.city('surface', { points: line });
  let maxGap = 0;
  let undrawn = 0;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const r of pr) {
    if (!r.drawn) { undrawn++; continue; }
    if (r.hit && Math.abs(r.gapM) > maxGap && Math.abs(r.gapM) < 3) maxGap = Math.abs(r.gapM);
    if (Math.abs(r.drawnY - yAt) < 8) { minY = Math.min(minY, r.drawnY); maxY = Math.max(maxY, r.drawnY); }
  }
  out[pl.id] = { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, roadY: Math.round(yAt * 100) / 100, playerY: Math.round(base * 100) / 100, crossMinY: Math.round(minY * 100) / 100, crossMaxY: Math.round(maxY * 100) / 100, maxGapM: Math.round(maxGap * 1000) / 1000, undrawn };
  await D.setCamera({ pos: [x - f[0] * 14, yCam + 2.0, z - f[1] * 14], target: [x + f[0] * 40, yAt + 1.0, z + f[1] * 40] });
  await S.waitSim(1.5);
  await S.shot(`${prefix}_${pl.id}_street`);
  await D.setCamera({ pos: [x - f[0] * 70 + left[0] * 12, yAt + 30, z - f[1] * 70 + left[1] * 12], target: [x + f[0] * 10, yAt, z + f[1] * 10] });
  await S.waitSim(1.5);
  await S.shot(`${prefix}_${pl.id}_high`);
}
await D.setCamera(null);
S.log('ground views', out);
if (problems.length) return S.failed(problems.join('; '));
return S.ok(out);

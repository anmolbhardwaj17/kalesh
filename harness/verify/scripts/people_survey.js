// P2-162: the stand-on plan of a piece of the streamed city (people('survey')), logged as rows of letters for
// tools/people/survey_map.mjs. Params: rect [x0, z0, x1, z1] (world metres), step (m), y (a height near the ground),
// at [x, z] (where to stand the player so the tiles and colliders are attached; the rect's middle when left out).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const rect = P.rect || [1221.6, -4340, 1440, -4150];
const step = P.step || 0.5;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const at = P.at || [(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2];
await D.teleport([at[0], 0, at[1]]);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: 'tiles attached' });
await S.waitSim(1);
const y = P.y || D.state().player.pos[1];
const z0 = Math.min(rect[1], rect[3]);
const z1 = Math.max(rect[1], rect[3]);
const strip = 20;
let things = null;
for (let z = z0; z < z1; z += strip) {
  const r = await D.people('survey', { rect: [rect[0], z, rect[2], Math.min(z1, z + strip - step)], step, y });
  if (r.error) throw new Error(r.error);
  things = r.things;
  S.log(`SURVEY ${JSON.stringify({ x0: r.x0, z0: r.z0, step: r.step, rows: r.rows })}`);
}
return S.ok({ y, things });

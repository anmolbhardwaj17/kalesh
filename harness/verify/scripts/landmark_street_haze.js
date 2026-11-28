// P2-312 round 2: the street haze ceiling keeps a far landmark readable from the street (verifier round 1: with the
// engine's fog on the ceiling, golden hour washed Rashtrapati Bhavan out to the sky at 2.3 to 2.9 km and turned the
// Red Fort at 2.5 km into a near-white slab, because the engine's fog toward the sun is near white). The views are the
// cameras of landmark_distances (P2-106): Rashtrapati Bhavan on the backdrop down Kartavya Path from 2.3 and 2.6 km at
// eye height, the Red Fort from 2.5 km at 120 m. For each view and light the mean luma of the landmark's screen box is
// read with the landmarks shown and hidden (city('pixels'), the debug show toggle city('kit', {visible})): the
// difference is how much the monument stands out of what is behind it. It must be at least the view's floor (the
// street ceiling keeps heroes visible over the city, DELHI_WORLD.md; P2-106 at cb7a9f61 gave 0.15 for Rashtrapati
// Bhavan at golden hour and 0.05 for the Red Fort over the city from 120 m; round 1 gave 0.000 and 0.015) and the landmark must read darker than the sky behind it at golden
// hour (a silhouette against the low sun, never a pale slab). Shots p2312_street_<id>_<distance>_<light>, the same
// camera as p2106_<id>_<distance>_<light>.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
// (P2-677) the camera stands on Kartavya Path's own axis, which runs about 3 degrees off east-west and points at the
// silhouette (its middle line measured with city('surface'): z 421 at x -150, 385 at x -800, 361 at x -1300). The
// P2-106 camera took the axis as z 445 east-west; once the whole map streamed there (P2-468) that put it 14 to 30 m
// north of the road in the lawn's tree rows, whose canopies at 150 to 500 m covered the box (city('materials') ids:
// 1072 of 1424 box pixels foliage) and the test read trees, not the monument. Down the avenue the tree rows frame
// the silhouette's middle block, about one height wide on screen: the box is that wide (halfW 1.0; it was 2.2, half
// of it the tree rows and the bright haze between them).
const RB = { id: 'rashtrapati_bhavan', pos: [-2277.3, 234, 306.4], h: 55, dir: [0.99855, 0.0538], eye: 1.7, fov: 24, halfW: 1.0 };
const VIEWS = P.views || [
  { m: RB, d: 2300, light: 'golden', floor: 0.08 },
  { m: RB, d: 2600, light: 'golden', floor: 0.08 },
  { m: RB, d: 2300, light: 'afternoon', floor: 0.06 },
  // (P2-360: the box sits on the south wall in front of the camera, 381 m south of the fort's middle, its crest 19 m
  // over its ground 1.6 m up: from the middle at the fort's full height it framed haze over the wall, where a far
  // tower stood before the P2-311 front split; the camera is P2-106's, unchanged)
  { m: { id: 'red_fort', dir: [0, 1], eye: 120, fov: 12, halfW: 2.0, box: { dx: 0, dz: 381, y: 1.6, h: 19 } }, d: 2500, light: 'golden', floor: 0.03 },
];
const HOURS = { afternoon: 15.0, golden: 17.75, night: 22.0 };
const problems = [];
const out = { views: {} };
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
let kit = await D.city('kit');
for (let i = 0; i < 120 && !kit.ready; i++) {
  await S.waitSim(0.5);
  kit = await D.city('kit');
}
const lms = new Map(kit.landmarks.map((l) => [l.id, l]));
for (const v of VIEWS) {
  const m = v.m;
  const l = lms.get(m.id);
  const pos = m.pos || (l ? l.pos : null);
  const h = m.h || (l ? l.heightM : 30) || 30;
  const name = `${m.id}_${v.d}_${v.light}${v.tag ? `_${v.tag}` : ''}`;
  if (!pos) {
    problems.push(`${m.id}: not found`);
    continue;
  }
  const x = pos[0] + m.dir[0] * v.d;
  const z = m.axisZ !== undefined ? m.axisZ : pos[2] + m.dir[1] * v.d;
  const ok = await D.teleport([x + m.dir[0] * 12, 0, z + m.dir[1] * 12]);
  if (ok !== true) problems.push(`${name}: teleport answered ${ok}`);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const surf = (await D.city('surface', { points: [[x, z]] }))[0];
  const y = surf && surf.drawn ? surf.drawnY : D.state().player.pos[1];
  await D.timeOfDay({ hour: HOURS[v.light], pin: true });
  await D.setCamera({ pos: [x, y + m.eye, z], target: [pos[0], pos[1] + h * 0.4, pos[2]], fov: m.fov });
  await S.waitSim(1.5);
  // the landmark's screen box: from a fifth of its height to three fifths (the body, not the dome's thin top or the
  // trees at its foot), as wide as halfW heights each side of its axis
  // (a view's `box` puts it on a part of the landmark instead: dx, dz metres east and south of its middle, its foot y
  // over the landmark's ground and its own height h)
  const bx = m.box || { dx: 0, dz: 0, y: 0, h };
  const bp = [pos[0] + bx.dx, pos[1] + bx.y, pos[2] + bx.dz];
  const sc = await D.city('screen', { points: [[bp[0], bp[1] + bx.h * 0.2, bp[2]], [bp[0], bp[1] + bx.h * 0.6, bp[2]]] });
  const [a, b] = sc.points;
  const hpx = Math.max(Math.abs(a.y - b.y), 2) / 0.4;
  const rect = [Math.round(a.x - hpx * m.halfW * 0.5), Math.round(b.y), Math.round(hpx * m.halfW), Math.max(2, Math.round(Math.abs(a.y - b.y)))];
  // the sky just over the landmark's top, for the golden silhouette check
  const skyRect = [rect[0], Math.round(b.y - hpx * 0.9), rect[2], Math.max(2, Math.round(hpx * 0.25))];
  const inView = a.front && a.x > 0 && a.x < sc.size[0] && a.y > 0 && a.y < sc.size[1];
  const shown = (await D.city('pixels', { rects: [rect, skyRect] })).rects;
  await S.shot(`p2312_street_${name}`);
  await D.city('kit', { visible: false });
  await S.frames(3);
  const hidden = (await D.city('pixels', { rects: [rect] })).rects[0];
  await D.city('kit', { visible: true });
  await S.frames(3);
  const contrast = Math.abs(shown[0].luma - hidden.luma);
  const r4 = (n) => Math.round(n * 1e4) / 1e4;
  out.views[name] = { rect, boxPx: Math.round(hpx), lumaShown: r4(shown[0].luma), lumaHidden: r4(hidden.luma), lumaSkyOver: r4(shown[1].luma), contrast: r4(contrast), floor: v.floor };
  if (!inView) problems.push(`${name}: the landmark is not on screen (${Math.round(a.x)}, ${Math.round(a.y)})`);
  if (contrast < (v.floor ?? 0)) problems.push(`${name}: the landmark stands out of what is behind it by only ${contrast.toFixed(3)} luma (floor ${v.floor}): washed out into the haze`);
  if (v.light === 'golden' && shown[0].luma >= hidden.luma) problems.push(`${name}: at golden hour the landmark is paler (${shown[0].luma.toFixed(3)}) than the sky behind it (${hidden.luma.toFixed(3)}): a pale slab, not a silhouette`);
}
await D.setCamera(null);
const info = await D.stream('info');
if (info.errors && info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);

// P2-688 round 2: the sky's horizon fog (sky_b.gdshader horizon_fog) against the far ring's whole fog colour, measured.
// For each view (params.views: [name, x, y, z, target x, y, z, fov]) and light (params.lights: [name, hour]) it finds
// the horizon line with the horizon fog off (the biggest luma step between two rows in the middle half of the frame,
// rows 80 to 500), then for each variant (params.variants: uniform sets for city('sky')) reads the sky just over the
// line and the ring just under it (city('pixels')) and logs the step (sky minus ring, rgb in 0 to 255) and the worst
// row step over the 40 rows round the line (a stripe shows as a dip or a bump there). Shots horizon_cal_<view>_<light>_<i>
// when params.shots. Measures only.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const VIEWS = P.views || [];
const LIGHTS = P.lights || [['dawn', 6.5], ['afternoon', 15.0], ['golden', 17.75], ['dusk', 19.0], ['night', 22.0]];
const VARIANTS = P.variants || [{}];
const out = {};
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const rows = async (x0, w, y0, y1) => {
  const rects = [];
  for (let y = y0; y < y1; y++) rects.push([x0, y, w, 1]);
  return (await D.city('pixels', { rects })).rects.map((r) => r.rgb.map((c) => c * 255));
};
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
let kit = await D.city('kit');
for (let i = 0; i < 120 && !kit.ready; i++) {
  await S.waitSim(0.5);
  kit = await D.city('kit');
}
const lms = new Map(kit.landmarks.map((l) => [l.id, l]));
for (const v of VIEWS) {
  // a landmark view as landmark_distances.js: {name, id, dir, d, eye, fov}; else [name, x, y, z, tx, ty, tz, fov]
  let name, x, y, z, tx, ty, tz, fov;
  if (!Array.isArray(v)) {
    const l = lms.get(v.id);
    const pos = v.pos || l.pos;
    const h = v.h || l.heightM || 30;
    name = v.name;
    x = pos[0] + v.dir[0] * v.d;
    z = pos[2] + v.dir[1] * v.d;
    await D.teleport([x + v.dir[0] * 12, 0, z + v.dir[1] * 12]);
    await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
    const surf = (await D.city('surface', { points: [[x, z]] }))[0];
    y = (surf && surf.drawn ? surf.drawnY : D.state().player.pos[1]) + v.eye;
    [tx, ty, tz] = [pos[0], pos[1] + h * 0.4, pos[2]];
    fov = v.fov;
  } else {
    [name, x, y, z, tx, ty, tz, fov] = v;
    await D.teleport([x, 0, z]);
    await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  }
  for (const [ln, hour] of LIGHTS) {
    await D.timeOfDay({ hour, pin: true });
    await D.setCamera({ pos: [x, y, z], target: [tx, ty, tz], fov });
    await S.waitSim(1.5);
    // the look's own strength for this light (stylised_b.gd), put back for a variant {asIs: true}
    const own = (await D.city('sky', {})).horizon_fog;
    await D.city('sky', { params: { horizon_fog: 0.0 } });
    await S.frames(4);
    const base = await rows(440, 400, 80, 500);
    let line = 0;
    let best = 0;
    for (let i = 1; i < base.length; i++) {
      const s = Math.abs(lum(base[i - 1]) - lum(base[i]));
      if (s > best) { best = s; line = 80 + i; }
    }
    const live = D.state().time.live || {};
    const res = { line, night: live.night, own, stepOff: Math.round(best * 10) / 10, variants: [] };
    for (let k = 0; k < VARIANTS.length; k++) {
      const { asIs, ...vk } = VARIANTS[k];
      await D.city('sky', { params: { horizon_fog: asIs ? own : 1.0, ...vk } });
      await S.frames(4);
      const r = await rows(440, 400, Math.max(0, line - 30), line + 12);
      const sky = r[30 - 4];
      const ring = r[30 + 3];
      let worst = 0;
      for (let i = 1; i < r.length; i++) worst = Math.max(worst, Math.abs(lum(r[i]) - lum(r[i - 1])));
      // a stripe: the darkest or most saturated row over the line, against both ends
      const sat = (c) => Math.max(...c) - Math.min(...c);
      const satMax = Math.max(...r.slice(0, 30).map(sat));
      res.variants.push({ v: VARIANTS[k], sky: sky.map(Math.round), ring: ring.map(Math.round), step: sky.map((c, i) => Math.round(c - ring[i])), worstRowStep: Math.round(worst * 10) / 10, satOverLine: Math.round(satMax), satRing: Math.round(sat(ring)) });
      if (P.shots) await S.shot(`horizon_cal_${name}_${ln}_${k}`);
    }
    out[`${name}_${ln}`] = res;
    S.log(`HCAL ${name} ${ln} ${JSON.stringify(res)}`);
  }
}
await D.setCamera(null);
return S.ok(out);

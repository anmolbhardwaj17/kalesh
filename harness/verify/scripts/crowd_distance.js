// P2-768: the crowd at street distance. In three fixed views of the golden street (harness/data/zone_views.json
// "PD-01" poses: the Chowk crossing, the Chowk mouth from the west, the market footpath north), in the light the game is
// started with (--query "time=15&people=on" day, "time=22&people=on" night), the people the camera sees by the counting
// rule (people('view', {looks: true})), and of them those at `band` (8 to 40 m, the middle level and the far line):
//   bald     a head with no hair: no style (hair -1) or a near or middle level without its hair cards (the far level
//            paints the scalp in the hair colour, crowd_body.gdshaderinc)
//   grey     a body that is not a dressed MakeHuman row (a plain grey row or a stand-in mannequin)
//   pairs    look-alike pairs (the same dressed row, the same look and the same colours) within `pairM` (5 m) of
//            each other, at any distance in view
//   colours  the colour classes of the tops and bottoms at the band (a named class per hex: white, cream, grey,
//            black, navy, blue, teal, green, olive, khaki, brown, mustard, orange, red, maroon, pink, purple)
//   families the outfit silhouettes at the band (tee and trousers, tee and jeans, shirt and trousers, polo and
//            trousers, tee and shorts, kurta pyjama, salwar kameez)
// Each over `samples` (3) reads a second apart: the least colours and families and the most bald, grey and pairs of
// any read are judged. Fails (strict) on any bald or grey head at the band, any pair, and by day under `colours` (6)
// colour classes or `families` (3) outfit silhouettes. Shot cd_<view>_<light>.
// Then the walk strip (`strip`, the first view by default): a standing dressed person near the band is approached by
// the camera on foot at walking pace (1.33 m/s) across the 8 m line and away across the 40 m line, `fovFit` keeping the
// person the same size in frame (a dolly zoom: the level picks by distance only, crowd_bodies.gd _level_for), a frame
// every 0.25 s for 3 s each: cd_strip<k>_<line>m_<i>_<light> (harness/verify/scripts/crowd_strip_sheet.mjs makes the
// sheet), with the person's level at each frame logged (the line must be crossed inside the strip).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const Z = window.__zoneViews ? window.__zoneViews('PD-01') : { ok: false, reason: 'the driver has no __zoneViews' };
if (!Z.ok) return S.failed(`crowd_distance.js: ${Z.reason}`);
const NAMES = P.views || ['pd01_crossing_chowk', 'pd01_chowk_mouth_w', 'pd01_market_fp_n'];
const poseOf = new Map(Z.zone.views.map((v) => [v[0], v]));
const BAND = P.band || [8, 40];
const PAIR_M = P.pairM || 5;
const samples = P.samples || 3;
const WANT_COLOURS = P.colours || 6;
const WANT_FAMILIES = P.families || 3;
const FAMILY = { o1m: 'tee_trousers', o1f: 'tee_trousers', o2m: 'tee_jeans', o2f: 'tee_jeans', o3m: 'shirt_trousers', o4m: 'shirt_trousers', o5m: 'polo_trousers', o6m: 'tee_shorts', o7m: 'tee_shorts', o8m: 'kurta_pyjama', o9f: 'salwar_kameez' };
// a hex colour to a named class a viewer would say: by lightness first (white, cream, grey, black), then by hue
const colourClass = (hex) => {
  const n = parseInt(String(hex).replace('#', ''), 16);
  if (!Number.isFinite(n)) return '';
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const c = mx - mn;
  const s = c === 0 ? 0 : c / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (c > 0) h = mx === r ? 60 * (((g - b) / c) % 6) : mx === g ? 60 * ((b - r) / c + 2) : 60 * ((r - g) / c + 4);
  if (h < 0) h += 360;
  if (l > 0.8 && s < 0.35) return h > 20 && h < 70 && s > 0.12 ? 'cream' : 'white';
  if (l < 0.17) return 'black';
  if (s < 0.12 || c < 0.06) return l > 0.55 ? 'light grey' : 'grey';
  if (h < 15 || h >= 340) return l < 0.32 ? 'maroon' : l > 0.6 ? 'pink' : 'red';
  if (h < 40) return l < 0.35 ? 'brown' : s < 0.4 ? 'khaki' : 'orange';
  if (h < 65) return s < 0.35 ? 'khaki' : 'mustard';
  if (h < 90) return 'olive';
  if (h < 160) return 'green';
  if (h < 200) return 'teal';
  if (h < 250) return l < 0.32 ? 'navy' : 'blue';
  if (h < 290) return 'purple';
  return l > 0.55 ? 'pink' : 'maroon';
};
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, hour, band: BAND, views: {}, strips: [] };
const problems = [];
let first = true;
const place = async (name) => {
  const [, x, z, heading, h] = poseOf.get(name);
  const rad = (heading * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const g = await D.stream('probe', { x, z });
  const y = g && g.hit ? g.colliderY : D.state().player.pos[1];
  const eye = [x, y + h, z];
  await D.setCamera({ pos: eye, target: [x + fx * 40, y + h + 0.5, z + fz * 40] });
  return { eye, fx, fz };
};
const views = {};
for (const name of NAMES) {
  if (!poseOf.has(name)) { problems.push(`${name}: not a PD-01 view`); continue; }
  const at = await place(name);
  if (first) {
    let info = null;
    await S.until(async () => { info = await D.people('info'); return info && info.ready; }, { sim: 40, label: 'the people zone is awake' });
    await S.waitSim(3);
    first = false;
  }
  await S.waitSim(1.5);
  // the first read after the zone woke can come before the bodies are placed (0 in view): wait for the view to fill
  await S.until(async () => ((await D.people('view', { reach: 80 })).count || 0) > 0, { sim: 10, label: `${name}: people in view` });
  const reads = [];
  for (let i = 0; i < samples; i++) {
    const v = await D.people('view', { reach: 80, looks: true });
    const rows = v.looks || [];
    const band = rows.filter((r) => r.d >= BAND[0] && r.d <= BAND[1]);
    const bald = band.filter((r) => r.hair < 0 || (r.level >= 0 && r.level <= 1 && !r.cards));
    const grey = band.filter((r) => r.kind !== 'dressed');
    const pairs = [];
    for (let a = 0; a < rows.length; a++) for (let b = a + 1; b < rows.length; b++) {
      const p = rows[a];
      const q = rows[b];
      if (p.row === q.row && p.key === q.key && Math.hypot(p.pos[0] - q.pos[0], p.pos[2] - q.pos[2]) < PAIR_M) pairs.push([p.id, q.id, p.row, p.key]);
    }
    const colours = new Set();
    for (const r of band) for (const c of [r.top, r.bottom]) { const k = colourClass(c); if (k) colours.add(k); }
    const fams = new Set(band.map((r) => FAMILY[r.outfit] || r.outfit));
    const levels = {};
    for (const r of band) levels[r.level] = (levels[r.level] || 0) + 1;
    reads.push({ inView: rows.length, band: band.length, bald: bald.length, grey: grey.length, pairs: pairs.length, colours: [...colours].sort(), families: [...fams].sort(), levels,
      baldAt: bald.slice(0, 6).map((r) => ({ id: r.id, row: r.row, d: r.d, level: r.level, hair: r.hair, cards: r.cards })), greyAt: grey.slice(0, 6).map((r) => ({ id: r.id, row: r.row, kind: r.kind, d: r.d })), pairsAt: pairs.slice(0, 6),
      rows: band.map((r) => ({ id: r.id, d: r.d, level: r.level, row: r.row, hair: r.hair, top: r.top, bottom: r.bottom, walk: r.walk })) });
    if (i < samples - 1) await S.waitSim(1);
  }
  // a read with nobody in view at all (the zone placing its bodies) is left out when another read has people
  const judged = reads.some((r) => r.inView > 0) ? reads.filter((r) => r.inView > 0) : reads;
  const worst = {
    band: Math.min(...judged.map((r) => r.band)), bald: Math.max(...judged.map((r) => r.bald)), grey: Math.max(...judged.map((r) => r.grey)), pairs: Math.max(...judged.map((r) => r.pairs)),
    colours: Math.min(...judged.map((r) => r.colours.length)), families: Math.min(...judged.map((r) => r.families.length)),
  };
  views[name] = { worst, reads: reads.map(({ rows, ...r }) => r), last: reads[reads.length - 1].rows, eye: at.eye };
  const lr = reads[reads.length - 1];
  S.log(`CROWD ${name} (${light}) at ${BAND[0]} to ${BAND[1]} m: people ${reads.map((r) => r.band).join(' ')} (in view ${reads.map((r) => r.inView).join(' ')}), levels ${JSON.stringify(lr.levels)}; bald ${worst.bald}, grey ${worst.grey}; look-alike pairs within ${PAIR_M} m ${worst.pairs}; colours ${worst.colours} (${lr.colours.join(', ')}); outfit families ${worst.families} (${lr.families.join(', ')})`);
  for (const r of reads) {
    if (r.bald) S.log(`CROWD ${name} bald ${JSON.stringify(r.baldAt)}`);
    if (r.grey) S.log(`CROWD ${name} grey ${JSON.stringify(r.greyAt)}`);
    if (r.pairs) S.log(`CROWD ${name} pairs ${JSON.stringify(r.pairsAt)}`);
  }
  if (worst.bald) problems.push(`${name}: ${worst.bald} bald heads at ${BAND[0]} to ${BAND[1]} m`);
  if (worst.grey) problems.push(`${name}: ${worst.grey} grey or stand-in bodies at ${BAND[0]} to ${BAND[1]} m`);
  if (worst.pairs) problems.push(`${name}: ${worst.pairs} look-alike pairs within ${PAIR_M} m`);
  if (light === 'day' && worst.colours < WANT_COLOURS) problems.push(`${name}: ${worst.colours} clothing colour classes at the band, want ${WANT_COLOURS} or more`);
  if (light === 'day' && worst.families < WANT_FAMILIES) problems.push(`${name}: ${worst.families} outfit families at the band, want ${WANT_FAMILIES} or more`);
  if (P.shots !== false) await S.shot(`cd_${name.replace(/^pd01_/, '')}_${light}`);
}
out.views = views;
// the walk strip: the camera walks toward (8 m line) and away from (40 m line) one standing dressed person
const strips = P.strip === false ? [] : (P.stripViews || [NAMES[0]]);
let k = 0;
for (const name of strips) {
  const at = await place(name);
  await S.waitSim(1);
  const v = await D.people('view', { reach: 80, looks: true });
  const cands = (v.looks || []).filter((r) => !r.walk && r.kind === 'dressed' && r.d > 10 && r.d < 35).sort((a, b) => a.d - b.d);
  const t = cands[0] || (v.looks || []).filter((r) => r.kind === 'dressed').sort((a, b) => Math.abs(a.d - 20) - Math.abs(b.d - 20))[0];
  if (!t) { problems.push(`strip ${name}: nobody to walk to`); continue; }
  const head = [t.pos[0], t.pos[1] + 1.0, t.pos[2]];
  const dx = at.eye[0] - t.pos[0];
  const dz = at.eye[2] - t.pos[2];
  const base = Math.atan2(dz, dx);
  // the bearing from the person whose 36 to 44 m camera spots all see it (the view's own first, then turned 15
  // degrees at a time either way): a lamp post or a sign in the line hid the person in the first try
  const seen = async (ang, d) => {
    await D.setCamera({ pos: [t.pos[0] + Math.cos(ang) * d, t.pos[1] + 1.6, t.pos[2] + Math.sin(ang) * d], target: head, fov: (2 * Math.atan(1.6 / d) * 180) / Math.PI });
    await S.frames(2);
    const rv = await D.people('view', { reach: 80, looks: true });
    return (rv.looks || []).some((r) => r.id === t.id);
  };
  let ang = base;
  for (const step of [0, 1, -1, 2, -2, 3, -3, 4, -4, 6, -6, 8, -8, 12]) {
    const a = base + (step * 15 * Math.PI) / 180;
    if ((await seen(a, 5.5)) && (await seen(a, 36)) && (await seen(a, 40)) && (await seen(a, 44))) { ang = a; break; }
  }
  const ux = Math.cos(ang);
  const uz = Math.sin(ang);
  for (const [line, d0, d1] of [[8, 9.0, 5.0], [40, 38.0, 42.0]]) {
    const frames = [];
    for (let i = 0; i <= 12; i++) {
      const d = d0 + ((d1 - d0) * i) / 12;
      const fov = (2 * Math.atan(1.6 / d) * 180) / Math.PI;
      await D.setCamera({ pos: [t.pos[0] + ux * d, t.pos[1] + 1.6, t.pos[2] + uz * d], target: head, fov });
      await S.waitSim(0.25);
      const rv = await D.people('view', { reach: 80, looks: true });
      const me = (rv.looks || []).find((r) => r.id === t.id);
      frames.push({ i, d: Math.round(d * 100) / 100, level: me ? me.level : null, cards: me ? me.cards : null });
      await S.shot(`cd_strip${k}_${line}m_${String(i).padStart(2, '0')}_${light}`);
    }
    const lv = frames.map((f) => f.level);
    const crossed = new Set(lv.filter((l) => l !== null)).size > 1;
    S.log(`STRIP ${k} ${name} ${line} m line, person ${t.id} (${t.row}, hair ${t.hair}): distance ${frames[0].d} to ${frames[frames.length - 1].d} m over 3 s, levels ${lv.join(' ')}${crossed ? '' : ' (no level change)'}`);
    if (!crossed) problems.push(`strip ${k} ${line} m: the person did not change level inside the strip`);
    out.strips.push({ k, view: name, line, person: { id: t.id, row: t.row, hair: t.hair }, frames });
  }
  k += 1;
}
await D.setCamera(null);
if (problems.length && P.strict !== false) return S.failed(problems.join('; '), out);
for (const p of problems) S.log(`OUT OF RANGE ${p}`);
return S.ok(out);

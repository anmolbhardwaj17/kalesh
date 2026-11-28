// P2-083: the owner's complaint views for the material library, shot before and after (scenario material_views), and
// the material audit over the same views plus two street views (scenario material_audit, params.audit): at every
// day view city('materials') measures each visible material on the frame against the material library
// (game/debug/material_probe.gd). The audit fails on any problem the registry does not list as debt: a flat colour
// surface, a material the library does not know, no wear, no contact layer, no depth, hard unbevelled kit edges near
// the camera, a footpath flush with a carriageway. node harness/bin/materialaudit.mjs prints the report.
// Five places at the play eye: a gali with doors (Chandni Chowk), a median at ITO, the CP colonnade (day, then
// night at the end), a kerb from 2 m at CP and at ITO, and the inside of the Pragati Maidan tunnel. Views are world
// metres of the pilot frame; the kerb and median are found with city('surface') along a line from a road point, so a
// rebake that moves them a little still frames them. The script checks the ring is attached and that each close
// view found what it looks at; the look is judged by eye (VERIFY.md rubric, OWNER_EYE.md, FIDELITY_BAR.md).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const problems = [];
const out = {};
const audit = { views: {}, problems: [], debt: [] };
// shoots the view; in audit mode also measures its materials
async function view(name, opts = {}) {
  await S.shot(name);
  if (!P.audit || opts.audit === false) return;
  const r = await D.city('materials', { nearM: 25, ...(P.probe || {}) });
  audit.views[name] = {
    counts: r.counts, sky: r.sky, mixed: r.mixed, blocks: r.blocks,
    materials: r.materials.filter((m) => m.blocks >= 20).map((m) => ({ material: m.material, id: m.id, share: m.share, near: m.nearBlocks, detail: m.detail, exempt: m.exempt ? 1 : 0 })),
  };
  for (const p of r.problems) (p.debt ? audit.debt : audit.problems).push({ view: name, ...p });
}
// the streamed city around the view is in (P2-696: S.tilesReady waits on while the streaming still moves, so a loaded
// machine that attaches fewer steps per sim second no longer fails a view; a tile that never attaches still does).
// P.busy {ms} (scenario material_audit_busy) holds the game's low priority pool threads from the first teleport until
// its tiles are in (stream('busy'), game/debug/pool_hog.gd), as the boot's landmark builds held them on the loaded
// machine where this view failed: the teleport's tile reads must not queue behind that work.
let hog = false;
const ready = async (label) => {
  try { out.waits = out.waits || {}; out.waits[label] = await S.tilesReady(label); } finally { if (hog) { hog = false; await D.stream('busy', { ms: 0 }); } }
};
const dir = (deg) => [Math.sin((deg * Math.PI) / 180), -Math.cos((deg * Math.PI) / 180)];
const geo = async (p) => { const r = (await D.city('geo', { places: [{ id: 'p', lat: p.lat, lon: p.lon }] }))[0]; return [r.x, r.z]; };
async function stage(x, z, f, back) {
  await D.teleport([x - f[0] * back, 0, z - f[1] * back]);
  await ready(`tiles at ${Math.round(x)}, ${Math.round(z)}`);
  await S.waitSim(0.5);
  const top = (await D.city('surface', { points: [[x, z]] }))[0];
  return top.drawn ? top.drawnY : top.colliderY;
}
// the first point along a line from (x, z) whose drawn material passes `test` (0.1 m steps)
async function find(x, z, f, maxM, test) {
  const pts = [];
  for (let d = 0; d <= maxM; d += 0.1) pts.push([x + f[0] * d, z + f[1] * d]);
  const res = await D.city('surface', { points: pts });
  const hit = res.find((r) => test(r.material));
  return hit ? { x: hit.x, z: hit.z, y: hit.drawnY, material: hit.material } : null;
}
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
// (P2-696) the boot's landmark builds run on the pool's low priority threads, where a teleport's tile reads queue behind
// them: on a loaded machine (a 34 s boot) mv_doors_gali's reads waited over 60 s (4 reading, 10 waiting). Teleport once
// they are done (world.landmarks.pending 0), waiting on while the count still falls.
{
  const lm = () => (D.state().world.landmarks || {});
  let left = lm().pending;
  let movedT = S.clock().t;
  const t0 = S.clock().t;
  await S.until(() => {
    const p = lm().pending;
    if (!p) return true;
    if (p !== left) { left = p; movedT = S.clock().t; }
    if (S.clock().t - movedT > 60) throw new Error(`the boot's landmark builds stood still at ${p} for 60 s of sim`);
    return false;
  }, { sim: 150, label: "the boot's landmark builds" });
  out.landmarkWait = { sim: +(S.clock().t - t0).toFixed(2), built: lm().built, kit: lm().kit };
  S.log('landmark builds done', out.landmarkWait);
}

// a wall view the way city_kit_shots.js frames one: [name, origin x, y, z, wall normal x, z, out, back, look, eye]
async function wallView(name, x, y, z, nx, nz, o, back, look, h = 1.7, opts = {}) {
  const tx = nz;
  const tz = -nx;
  await D.teleport([x + nx * Math.min(o, 3) - tx * (back + 8), y, z + nz * Math.min(o, 3) - tz * (back + 8)]);
  await ready(`${name}: tiles attached`);
  await D.setCamera({ pos: [x + nx * o - tx * back, y + h, z + nz * o - tz * back], target: [x + tx * look, y + 2.4 + (h - 1.7) * 0.5, z + tz * look] });
  await S.waitSim(1.5);
  await view(name, opts);
}

// 1. doors in a gali off Chandni Chowk, 1.5 m off the wall, and the same wall square on from 2.2 m
if (P.busy) { hog = true; out.busy = await D.stream('busy', P.busy); S.log('pool held', out.busy); }
await wallView('mv_doors_gali', 87.8, 225.8, -4276.4, 1.0, 0.08, 1.5, 3, 14);
// the audit proves it can fail before it is trusted to pass (step 2, criterion 2): with its own fixture in the frame (a
// flat colour box and a library surface with no wear layer, game/debug/material_probe.gd _fixture) it must name both
// as problems outside the debt list, and they must be gone on the next measure
if (P.audit) {
  const r = await D.city('materials', { nearM: 25, fixture: true, edges: false, flush: false });
  const hit = (node, kind) => r.problems.find((p) => String(p.node).endsWith(`/${node}`) && p.kind === kind && !p.debt);
  const flat = hit('AuditFixtureFlat', 'flat');
  const noWear = hit('AuditFixtureNoWear', 'no_wear');
  out.fixture = { flat: flat ? flat.why : null, noWear: noWear ? noWear.why : null };
  if (!flat) problems.push('the audit did not fail its flat colour fixture (AuditFixtureFlat)');
  if (!noWear) problems.push('the audit did not fail its no-wear fixture (AuditFixtureNoWear)');
  await S.waitSim(0.3);
  const after = await D.city('materials', { nearM: 25, edges: false, flush: false });
  if (after.problems.some((p) => String(p.node).includes('AuditFixture'))) problems.push('the audit fixture stayed in the scene');
}
await D.setCamera({ pos: [87.8 + 2.2, 225.8 + 1.6, -4276.4 + 0.18 - 3.0], target: [87.8, 225.8 + 1.2, -4276.4 - 3.0] });
await S.waitSim(1);
await view('mv_doors_gali_close');
// the foot of the same wall from 1.6 m at knee height (step 2, criterion 4: bevels, contact grime, edge wear up close)
await D.setCamera({ pos: [87.8 + 1.6, 225.8 + 0.9, -4276.4 + 0.13 + 1.2], target: [87.8, 225.8 + 0.25, -4276.4 - 0.6] });
await S.waitSim(1);
await view('mv_close_wall_base');

// 2. the CP colonnade by day (the night view is last)
await wallView('mv_cp_colonnade', -0.6, 216.7, -1630.4, -0.27, 0.96, 7, 12, 8);
// a pillar's foot and plinth from 2 m (step 2, criterion 4)
{
  const [ox, oy, oz, nx, nz] = [-0.6, 216.7, -1630.4, -0.27, 0.96];
  const [tx, tz] = [nz, -nx];
  const C = P.pillar || { out: 5.6, along: -3.2, h: 1.0, tOut: 3.7, tAlong: -1.6, tH: 0.35 };
  await D.setCamera({ pos: [ox + nx * C.out + tx * C.along, oy + C.h, oz + nz * C.out + tz * C.along], target: [ox + nx * C.tOut + tx * C.tAlong, oy + C.tH, oz + nz * C.tOut + tz * C.tAlong] });
  await S.waitSim(1);
  await view('mv_close_pillar');
}

// 3. a kerb at CP (Janpath, footpath side) from 2 m
{
  const [x, z, heading] = [-356.8, -1370.7, 3];
  const f = dir(heading);
  const left = dir(heading - 90);
  await stage(x, z, f, 16);
  const k = await find(x, z, left, 14, (mt) => mt !== 'road' && mt !== '');
  if (!k) problems.push('no kerb within 14 m west of the Janpath view');
  else {
    out.kerb_cp = k.material;
    await D.setCamera({ pos: [k.x - left[0] * 1.5 - f[0] * 1.0, k.y + 1.2, k.z - left[1] * 1.5 - f[1] * 1.0], target: [k.x + f[0] * 0.8, k.y + 0.05, k.z + f[1] * 0.8] });
    await S.waitSim(1);
    await view('mv_kerb_cp');
    // the same kerb from 1 m (step 2, criterion 4)
    await D.setCamera({ pos: [k.x - left[0] * 0.95 - f[0] * 0.3, k.y + 0.75, k.z - left[1] * 0.95 - f[1] * 0.3], target: [k.x + f[0] * 0.7, k.y + 0.05, k.z + f[1] * 0.7] });
    await S.waitSim(1);
    await view('mv_close_kerb');
    // the footpath behind the kerb at eye height, looking along it
    await D.setCamera({ pos: [k.x + left[0] * 1.2 - f[0] * 2.0, k.y + 1.7, k.z + left[1] * 1.2 - f[1] * 2.0], target: [k.x + left[0] * 1.0 + f[0] * 10, k.y + 0.2, k.z + left[1] * 1.0 + f[1] * 10] });
    await S.waitSim(1);
    await view('mv_footpath_cp');
  }
}

// 4. the median at ITO (the Ring Road south of the flyover): from the carriageway at eye height, and from 2 m
{
  const [x, z] = await geo({ lat: 28.62559, lon: 77.246876 });
  const f = dir(0);
  const y = await stage(x, z, f, 16);
  let m = null;
  let side = null;
  for (const s of [dir(90), dir(-90)]) {
    m = await find(x, z, s, 30, (mt) => mt === 'median' || mt === 'planter');
    if (m) { side = s; break; }
  }
  if (!m) problems.push('no median within 30 m of the ITO road point');
  else {
    out.median_ito = m.material;
    await D.setCamera({ pos: [m.x - side[0] * 4.5 - f[0] * 6, y + 1.5, m.z - side[1] * 4.5 - f[1] * 6], target: [m.x + side[0] * 0.5 + f[0] * 24, y + 0.3, m.z + side[1] * 0.5 + f[1] * 24] });
    await S.waitSim(1.5);
    await view('mv_median_ito');
    await D.setCamera({ pos: [m.x - side[0] * 2.0 - f[0] * 1.2, m.y + 1.3, m.z - side[1] * 2.0 - f[1] * 1.2], target: [m.x + side[0] * 0.3 + f[0] * 1.0, m.y, m.z + side[1] * 0.3 + f[1] * 1.0] });
    await S.waitSim(1);
    await view('mv_median_ito_close');
  }
}

// 5. inside the Pragati Maidan tunnel at the driver's eye, from a point of the tunnel route (params.tunnel: [[x, y, z], [x, y, z]])
{
  const t = P.tunnel || [[1693.88, 199.96, 53.27], [1722.08, 200.150, 66.19]];
  const [a, b] = t;
  await D.teleport([a[0], a[1] + 0.5, a[2]]);
  await ready('the tunnel tiles');
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const f = [(b[0] - a[0]) / len, (b[2] - a[2]) / len];
  await D.setCamera({ pos: [a[0] + f[0] * 6, a[1] + 1.3, a[2] + f[1] * 6], target: [b[0], b[1] + 1.2, b[2]] });
  await S.waitSim(2);
  await view('mv_tunnel');
  // the tunnel wall and kerb from 2 m
  await D.setCamera({ pos: [a[0] + f[0] * 8, a[1] + 1.4, a[2] + f[1] * 8], target: [a[0] + f[0] * 11 + f[1] * 5, a[1] + 0.6, a[2] + f[1] * 11 - f[0] * 5] });
  await S.waitSim(1);
  await view('mv_tunnel_wall');
}

// coverage views of the audit: the CP inner circle and Chandni Chowk at street eye (the look proof poses)
if (P.audit) {
  await D.teleport([-351.9, 214.6, -1616.7]);
  await ready('cp_street_eye');
  await D.setCamera({ pos: [-392.2, 216.3, -1634.8], target: [-440, 218.0, -1670] });
  await S.waitSim(1.5);
  await view('ma_cp_street_eye');
  await D.teleport([1113.5, 222.3, -4316.2]);
  await ready('chandni');
  await D.setCamera({ pos: [1093.5, 223.9, -4316.2], target: [1060, 223.6, -4318] });
  await S.waitSim(1.5);
  await view('ma_chandni_street_eye');
}

// 6. the CP colonnade at night (the owner's shot: "too clean and sharp")
if (P.night !== false && !P.audit) {
  await D.timeOfDay({ hour: 21.5, pin: true });
  await wallView('mv_cp_colonnade_night', -0.6, 216.7, -1630.4, -0.27, 0.96, 7, 12, 8, 1.7, { audit: false });
  // closer, under the colonnade: floor, pillar feet, the shop fronts
  await D.setCamera({ pos: [-0.6 - 0.27 * 3.4 - 0.96 * 7, 216.7 + 1.6, -1630.4 + 0.96 * 3.4 - 0.27 * 7], target: [-0.6 - 0.27 * 1.2 + 0.96 * 6, 216.7 + 0.9, -1630.4 + 0.96 * 1.2 + 0.27 * 6] });
  await S.waitSim(1.5);
  await view('mv_cp_colonnade_night_in', { audit: false });
}
await D.setCamera(null);
const info = await D.stream('info');
if (info.errors && info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
if (P.audit) {
  out.audit = audit;
  const kinds = {};
  for (const p of audit.problems) kinds[p.kind] = (kinds[p.kind] || 0) + 1;
  out.problemKinds = kinds;
  out.debtCount = audit.debt.length;
  if (audit.problems.length) {
    const first = audit.problems.slice(0, 6).map((p) => `${p.view}: ${p.kind} ${p.material} (${p.mesh} at ${p.pos}): ${p.why}`);
    problems.push(`material audit: ${audit.problems.length} problems (${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ')}); ${first.join(' | ')}`);
  }
}
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);

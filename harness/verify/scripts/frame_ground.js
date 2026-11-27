// P2-471: the frame's open ground by district zone (game/data/ground_class.bin, ground_class.gdshaderinc) at the rough
// nine views of the whole-map pass (the composite city). Each place of harness/data/fixtures/city_rough_views.json is
// staged on its car lane (as frame_surfaces.js) and shot at eye level (fg_<tag>_<id>_eye) and from 120 m
// (fg_<tag>_<id>_120). At the 120 m view:
//  - tile step (acceptance 2): along each 250 m tile line through the view, 16 point pairs 5 m either side of it, each a
//    7 x 7 px screen patch (city('screen') then city('pixels')); the step is |mean luma one side - mean the other|. The
//    same at a line half a tile off (no tile edge there) is the control: what the content alone gives.
//  - ring step (acceptance 7, params.ring ids): the live tiles' outer edges (state().world.loaded) toward the camera's
//    look, point pairs 8 m inside (the full tile) and 8 m outside (the far shell), only where the tile files say the
//    inside point is open ground; the step is |mean inside - mean outside| (and the control a line 60 m inside).
//  - cost (acceptance 3, params.cost): the frame p95 with the ground class on and off on the ground materials
//    (stream layers param gc_on), median of params.costRuns windows each way; and city('vram') per view (acceptance 8).
// The machine load is printed with every number (perf is provisional on a loaded machine).
const S = window.__sim;
const D = window.__game.debug;
const P = window.__scriptParams || {};
const log = [];
const problems = [];
const NINE = ['ix_ridge_cross', 'lm_hanuman_statue', 'lm_kashmere_gate', 'ix_nizamuddin', 'join_vikas_marg', 'ix_dhaula_kuan', 't3_fork', 'ix_cyber_city', 'lm_qutub_minar'];
const ids = P.places || NINE;
const ringIds = P.ring || ['ix_dhaula_kuan', 'ix_ridge_cross'];
const tag = P.tag || 'day';
const TILE = 250;
const DATA = window.__scriptData || null;
const all = (DATA && (DATA.places || DATA)) || [];
const res = (r) => (r && r.result) || r || {};
const ready = (label) => S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label });
const out = { tile: {}, ring: {}, cost: {}, vram: {} };

await S.until(() => D.state().world && D.state().world.booted, { sim: 120, label: 'city booted' });
D.hud(false);

// mean luma of a 7 x 7 px patch round each world point, null where it is off screen or behind the camera
async function lumas(points) {
  const sc = res(await D.city('screen', { points }));
  const [w, h] = sc.size || [0, 0];
  const rects = [];
  const at = [];
  (sc.points || []).forEach((p, i) => {
    if (p.front && p.x > 8 && p.y > 8 && p.x < w - 8 && p.y < h - 8) {
      at.push(i);
      rects.push([Math.round(p.x) - 3, Math.round(p.y) - 3, 7, 7]);
    }
  });
  const vals = new Array(points.length).fill(null);
  if (!rects.length) return vals;
  const px = res(await D.city('pixels', { rects }));
  (px.rects || []).forEach((r, k) => { vals[at[k]] = r.luma; });
  return vals;
}

// the step across a line: pairs of points either side (a = one side, b = the other), both on screen
async function step(pairsA, pairsB) {
  const la = await lumas(pairsA);
  const lb = await lumas(pairsB);
  const A = [];
  const B = [];
  la.forEach((v, i) => { if (v !== null && lb[i] !== null) { A.push(v); B.push(lb[i]); } });
  if (A.length < 4) return { n: A.length, step: null };
  const m = (xs) => xs.reduce((s, v) => s + v, 0) / xs.length;
  return { n: A.length, step: Math.round(Math.abs(m(A) - m(B)) * 10000) / 10000, a: Math.round(m(A) * 10000) / 10000, b: Math.round(m(B) * 10000) / 10000 };
}

// the tile lines through a view: the x line and the z line nearest the place, and the control lines half a tile off
async function tileSteps(id, cx, cz, y) {
  const rows = [];
  const xl = Math.round(cx / TILE) * TILE;
  const zl = Math.round(cz / TILE) * TILE;
  for (const [kind, v, ctrl] of [['x', xl, false], ['z', zl, false], ['x', xl + TILE / 2, true], ['z', zl + TILE / 2, true]]) {
    const A = [];
    const B = [];
    for (let i = 0; i < 16; i++) {
      const t = (kind === 'x' ? cz : cx) - 120 + i * 16;
      if (kind === 'x') { A.push([v - 5, y, t]); B.push([v + 5, y, t]); } else { A.push([t, y, v - 5]); B.push([t, y, v + 5]); }
    }
    rows.push({ line: `${kind}=${v}`, control: ctrl, ...(await step(A, B)) });
  }
  return rows;
}

async function ringStep(id, cx, cz, y) {
  const live = new Set((D.state().world.loaded || []).map(String));
  const isLive = (x, z) => live.has(`${x}_${z}`);
  const edges = [];
  for (const k of live) {
    const [x, z] = k.split('_').map(Number);
    if (!isLive(x + 1, z)) edges.push({ nx: 1, nz: 0, x: (x + 1) * TILE, z0: z * TILE, z1: (z + 1) * TILE });
    if (!isLive(x - 1, z)) edges.push({ nx: -1, nz: 0, x: x * TILE, z0: z * TILE, z1: (z + 1) * TILE });
    if (!isLive(x, z + 1)) edges.push({ nx: 0, nz: 1, z: (z + 1) * TILE, x0: x * TILE, x1: (x + 1) * TILE });
    if (!isLive(x, z - 1)) edges.push({ nx: 0, nz: -1, z: z * TILE, x0: x * TILE, x1: (x + 1) * TILE });
  }
  // the edge nearest the place: the camera stands 120 m over the place and looks at it from 140 m inside
  const mid = (e) => (e.nx ? [e.x, (e.z0 + e.z1) / 2] : [(e.x0 + e.x1) / 2, e.z]);
  edges.sort((a, b) => Math.hypot(mid(a)[0] - cx, mid(a)[1] - cz) - Math.hypot(mid(b)[0] - cx, mid(b)[1] - cz));
  const e = edges[0];
  if (!e) return { error: 'no live edge' };
  const [mx, mz] = mid(e);
  await D.setCamera({ pos: [mx - e.nx * 160, y + 120, mz - e.nz * 160], target: [mx + e.nx * 40, y, mz + e.nz * 40] });
  await S.frames(40);
  await window.__shot(`fg_${tag}_${id}_ring`);
  // pairs along the edge: inside 8 m (full tile), outside 8 m (far shell); control 60 m and 76 m inside
  const IN = [];
  const OUTP = [];
  const C1 = [];
  const C2 = [];
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const along = e.nx ? [e.x, e.z0 + 5 + t * (TILE - 10)] : [e.x0 + 5 + t * (TILE - 10), e.z];
    const at = (d) => [along[0] + e.nx * d, y, along[1] + e.nz * d];
    const inner = at(-8);
    const pr = res(await D.stream('probe', { x: inner[0], z: inner[2] }));
    const yy = Number.isFinite(pr.drawnY) ? pr.drawnY : y;
    if (pr.material !== 'ground') continue;
    IN.push([inner[0], yy, inner[2]]);
    OUTP.push([at(8)[0], yy, at(8)[2]]);
    C1.push([at(-60)[0], yy, at(-60)[2]]);
    C2.push([at(-76)[0], yy, at(-76)[2]]);
  }
  const ring = await step(IN, OUTP);
  const control = await step(C1, C2);
  return { edge: e, groundPairs: IN.length, ring, control };
}

for (const id of ids) {
  const p = all.find((q) => q.id === id);
  if (!p || !p.lane) { problems.push(`no place ${id}`); continue; }
  await D.teleport([p.lane.at[0], p.lane.at[1] + 0.5, p.lane.at[2], p.lane.heading]);
  await S.frames(30);
  await ready(`${id}: tiles attached`);
  const pl = D.state().player;
  const pos = pl.pos;
  const y = Number(pos[1]) || 0;
  const h = Number(pl.heading) || p.lane.heading || 0;
  const f = [Math.sin(h), -Math.cos(h)];
  await D.setCamera({ pos: [pos[0] - f[0] * 12, y + 1.6, pos[2] - f[1] * 12], target: [pos[0] + f[0] * 60, y + 2.0, pos[2] + f[1] * 60] });
  await S.frames(30);
  await window.__shot(`fg_${tag}_${id}_eye`);
  const vr = res(await D.city('vram', {}));
  out.vram[id] = { videoMB: vr.videoMB, textureMB: vr.textureMB, scriptMB: vr.scriptMB };
  await D.setCamera({ pos: [pos[0] - f[0] * 170, y + 120, pos[2] - f[1] * 170], target: [pos[0], y, pos[2]] });
  await S.frames(30);
  await window.__shot(`fg_${tag}_${id}_120`);
  if (!P.noSteps) {
    out.tile[id] = await tileSteps(id, pos[0], pos[2], y);
    const worst = Math.max(...out.tile[id].filter((r) => !r.control && r.step !== null).map((r) => r.step), 0);
    log.push(`${id}: tile step ${JSON.stringify(out.tile[id])} worst ${worst}`);
    if (worst > 0.04) problems.push(`${id}: luma step ${worst} at a tile line (limit 0.04)`);
  }
  if (P.cost) {
    const pf = async () => { const r = res(await D.perf(Number(P.perfMs) || 2000)); return r.frameMs ? r.frameMs.p95 : r.p95FrameMs; };
    const on = [];
    const offv = [];
    for (let k = 0; k < (Number(P.costRuns) || 3); k++) {
      await D.stream('layers', { param: { gc_on: false }, of: ['ground_roads', 'plot_dress'] });
      await S.frames(10);
      offv.push(await pf());
      await D.stream('layers', { param: { gc_on: true }, of: ['ground_roads', 'plot_dress'] });
      await S.frames(10);
      on.push(await pf());
    }
    const med = (xs) => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)];
    out.cost[id] = { p95On: med(on), p95Off: med(offv), costMs: Math.round((med(on) - med(offv)) * 100) / 100, on, off: offv };
    log.push(`${id}: cost ${JSON.stringify(out.cost[id])}`);
  }
  if (ringIds.includes(id) && !P.noSteps) {
    out.ring[id] = await ringStep(id, pos[0], pos[2], y);
    log.push(`${id}: ring ${JSON.stringify(out.ring[id])}`);
    const r = out.ring[id].ring;
    if (r && r.step !== null && r.step > 0.04) problems.push(`${id}: ring step ${r.step} (limit 0.04)`);
  }
}
await D.setCamera(null);
log.push(`vram MB by view: ${JSON.stringify(out.vram)}`);
return { ok: problems.length === 0, reason: problems.join('; '), log, ...out };

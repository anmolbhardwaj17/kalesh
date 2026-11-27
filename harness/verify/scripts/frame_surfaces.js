// P2-469: the frame road surfaces in look B at the rough nine views of the whole-map pass (the composite city). Each
// place of harness/data/fixtures/city_rough_views.json is staged on its car lane at grade (as city_rough_views.js) and
// shot at eye level (1.6 m, 12 m behind the vehicle looking along the road) and from 120 m; at the eye view
// city('materials') (game/debug/material_probe.gd) counts the surfaces drawn with a plain stand-in material or flat
// (no near detail) and debug.perf reads the frame time. A reference view on the CP-05 road (Janpath, a pilot street in
// look B) is shot first at the same light, for the side by side read (criterion 2). Shots fs_<id>_eye, fs_<id>_120,
// with params.tag (default 'day') in the name: fs_<tag>_<id>_eye. Fails on a plain or unregistered surface at a view.
const S = window.__sim;
const D = window.__game.debug;
const P = window.__scriptParams || {};
const log = [];
const problems = [];
const NINE = ['ix_ridge_cross', 'lm_hanuman_statue', 'lm_kashmere_gate', 'ix_nizamuddin', 'join_vikas_marg', 'ix_dhaula_kuan', 't3_fork', 'ix_cyber_city', 'lm_qutub_minar'];
const ids = P.places || NINE;
const tag = P.tag || 'day';
const DATA = window.__scriptData || null;
const all = (DATA && (DATA.places || DATA)) || [];
const perfMs = Number(P.perfMs) || 2000;
const census = {};
const perf = {};
const ready = (label) => S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label });

await S.until(() => D.state().world && D.state().world.booted, { sim: 120, label: 'city booted' });
if (!D.state().world.city) problems.push('state().world.city is null: the city did not stream the composite');
D.hud(false);

async function measure(id) {
  const r = await D.city('materials', { nearM: 25, edges: false, flush: false });
  const res = (r && r.result) || r || {};
  const mats = res.materials || [];
  const plain = mats.filter((m) => m.plain && m.blocks >= 20);
  const probs = (res.problems || []).filter((p) => !p.debt && (p.kind === 'flat' || p.kind === 'unregistered'));
  census[id] = {
    materials: mats.length,
    plain: plain.map((m) => `${m.material} (${m.mesh}, share ${m.share})`),
    flat: probs.filter((p) => p.kind === 'flat').map((p) => `${p.material} ${p.mesh} share ${p.share}`),
    unregistered: probs.filter((p) => p.kind === 'unregistered').map((p) => `${p.material} ${p.mesh} share ${p.share}`),
    top: mats.slice(0, 8).map((m) => `${m.id || m.material}:${m.share}:${m.detail}`),
  };
  const pf = await D.perf(perfMs);
  const p = (pf && pf.result) || pf || {};
  const veg = D.state().world.vegetation || {};
  perf[id] = { p95: p.frameMs ? p.frameMs.p95 : p.p95FrameMs, p50: p.frameMs ? p.frameMs.p50 : null, drawCalls: p.drawCalls, forcedDraws: p.forcedDraws, triangles: p.triangles, trees: veg.trees, plants: veg.plants };
}

async function stage(id, at, heading, eyeOnly) {
  await D.teleport([at[0], at[1] + 0.5, at[2], heading]);
  await S.frames(30);
  await ready(`${id}: tiles attached`);
  const pl = D.state().player;
  const pos = pl.pos;
  const y = Number(pos[1]) || 0;
  const h = Number(pl.heading) || heading || 0;
  const f = [Math.sin(h), -Math.cos(h)];
  await D.setCamera({ pos: [pos[0] - f[0] * 12, y + 1.6, pos[2] - f[1] * 12], target: [pos[0] + f[0] * 60, y + 2.0, pos[2] + f[1] * 60] });
  await S.frames(30);
  await window.__shot(`fs_${tag}_${id}_eye`);
  if (!P.noMeasure) await measure(id);
  if (!eyeOnly) {
    await D.setCamera({ pos: [pos[0] - f[0] * 170, y + 120, pos[2] - f[1] * 170], target: [pos[0], y, pos[2]] });
    await S.frames(30);
    await window.__shot(`fs_${tag}_${id}_120`);
  }
  log.push(`${id}: player ${pos.map((v) => Number(v).toFixed(1)).join(', ')} heading ${h.toFixed(2)}; census ${JSON.stringify(census[id] || {})}; perf ${JSON.stringify(perf[id] || {})}`);
}

// the CP-05 reference: the pilot's Janpath in look B at the same light (params.ref [x, y, z, heading] overrides)
const ref = P.ref || [-378.4, 0, -1157.8, 0];
await stage('ref_cp05', ref.slice(0, 3), ref[3], true);
for (const id of ids) {
  const p = all.find((q) => q.id === id);
  if (!p || !p.lane) { problems.push(`no place ${id}`); continue; }
  await stage(id, p.lane.at, p.lane.heading, false);
  const c = census[id];
  if (c && (c.plain.length || c.unregistered.length)) problems.push(`${id}: ${c.plain.length} plain and ${c.unregistered.length} unregistered surfaces`);
}
// criterion 9: the plots cover image ends at world x 3270 (east) and z 1270 (south); from 120 m over a point on each
// edge, looking along it, a 200 m strip shows whether its clamped edge pixels still draw stripes (params.edges)
const EDGES = P.edges || [['east_a', 3270, -2400, 0], ['east_b', 3270, -400, 0], ['south_a', 200, 1270, 90], ['south_b', 2000, 1270, 90]];
if (!P.noEdges) {
  for (const [name, ex, ez, deg] of EDGES) {
    await D.teleport([ex, 0, ez]);
    await S.frames(30);
    await ready(`edge ${name}: tiles attached`);
    const y = Number(D.state().player.pos[1]) || 0;
    const h = (deg * Math.PI) / 180;
    const f = [Math.sin(h), -Math.cos(h)];
    // 120 m up, 60 m out across the edge, looking 100 m along it so the strip runs up the frame
    await D.setCamera({ pos: [ex - f[0] * 100 + f[1] * 60, y + 120, ez - f[1] * 100 - f[0] * 60], target: [ex + f[0] * 60, y, ez + f[1] * 60] });
    await S.frames(40);
    await window.__shot(`fs_${tag}_edge_${name}`);
  }
}
await D.setCamera(null);
const p95s = Object.entries(perf).map(([k, v]) => `${k} ${v.p95}`);
log.push(`p95 by view (ms): ${p95s.join(', ')}`);
return { ok: problems.length === 0, reason: problems.join('; '), log, census, perf };

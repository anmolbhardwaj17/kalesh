// P2-012 (scaling review 2026-11-27, change 2): the far rings' cost at the golden street. At each view (the two
// worst-case views of P2-508 and one open view down Netaji Subhash Marg) with life on, the same window twice: the far
// rings shown, then hidden (city('lod', {far})). Each window answers frame p95 (the larger of the cpu p95 and the GPU
// cost by the ballast method, as worst_case_frame.js), draw calls and triangles; the difference is the far ring's cost
// row. The load is read round every window and printed with every number; a window that is not quiet is marked
// notJudged. Measures only (fails only when the far ring is missing). params: {views, windowMs, bandview (P2-1023),
// toggle: 'bandblocks' and pairs (P2-1028: the band blocks shown and hidden in place, the cost the median of the pairs);
// (P2-1040) toggle 'river': the Yamuna water sheet the same way (scenario river_ab), params.budgetMs printed against
// the median}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const PW = window.__perfWindow;
if (!PW) return S.failed('the perf window (window.__perfWindow) needs the godot target harness (godotdriver.mjs)');
const VIEWS = P.views || [
  ['pd01_market_fp_n', 1306.5, -4187.8, 10, 1.7],
  ['pd01_crossing_chowk', 1333.6, -4303.8, 274, 1.7],
  ['pd01_nsm_open_s', 1340.0, -4330.0, 175, 1.7],
];
const WIN = P.windowMs ?? 4000;
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const r2 = (v) => (num(v) ? Math.round(v * 100) / 100 : null);
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (!D.state().world.farRing) return S.failed("no far ring in this world: verify checks the inputs first (needs farRing, tileset.mjs farRingInputs); the game log line 'far ring:' says why");
await D.hud(false);
// the ballast size: a frame with no 3D takes 12 to 20 ms (as worst_case_frame.js)
let n = 1200;
await D.bench('blank', { on: true });
try {
  for (let i = 0; i < 6; i++) {
    await D.bench('ballast', { n });
    await D.perf(300);
    const f = (await D.perf(700)).frameMs?.p50;
    const nn = !(f > 0) ? Math.round(n * 1.5) : f < 12 ? Math.round(n * Math.min(3, Math.max(1.5, 15 / f))) : f > 20 ? Math.max(1, Math.round(n * (15 / f))) : null;
    if (nn == null) break;
    n = nn;
  }
} finally {
  await D.bench('ballast', { n: 0 });
  await D.bench('blank', { on: false });
}
const blank = async () => {
  await D.bench('blank', { on: true });
  try { await D.bench('ballast', { n }); await D.perf(400); return await D.perf(1200); } finally { await D.bench('ballast', { n: 0 }); await D.bench('blank', { on: false }); }
};
const measure = async (label) => {
  const quiet = await PW.waitQuiet(P.noWait ? { maxMs: 0 } : {});
  const loads = [quiet.load];
  const plain = await D.perf(WIN);
  loads.push(PW.load());
  await D.bench('ballast', { n });
  let busy;
  try { await D.perf(500); busy = await D.perf(WIN); } finally { await D.bench('ballast', { n: 0 }); }
  const bl = await blank();
  loads.push(PW.load());
  const gpu = num(busy.frameMs?.p95) && num(bl.frameMs?.p95) ? r2(busy.frameMs.p95 - bl.frameMs.p95) : null;
  const cpu = r2(plain.cpuMs?.p95);
  const win = PW.verdict({ loads });
  const row = { p95Ms: num(gpu) && gpu > (cpu ?? 0) ? gpu : cpu, cpuP95Ms: cpu, gpuCostP95Ms: gpu, drawCalls: plain.drawCalls ?? null, triangles: plain.triangles ?? null, load: win.loadMax, clean: win.clean };
  S.log(`${label}: p95 ${row.p95Ms} ms (cpu ${cpu}, gpu cost ${gpu}), ${row.drawCalls} calls, ${row.triangles != null ? Math.round(row.triangles / 1000) + 'k' : '-'} tris; ${PW.text(win)}${win.clean ? '' : ' NOT JUDGED'}`);
  return row;
};
const out = { ballastN: n, views: {} };
for (const [name, x, z, heading, h] of VIEWS) {
  const rad = (heading * Math.PI) / 180;
  const fx = Math.sin(rad), fz = -Math.cos(rad);
  await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(() => { const w = D.state().world; return w.ready && w.queue.attach === 0 && w.queue.reading === 0 && w.farRing.shells.pending === 0; }, { sim: 30, label: `${name}: tiles attached` });
  const y = D.state().player.pos[1];
  await D.setCamera({ pos: [x, y + h, z], target: [x + fx * 40, y + h + 0.5, z + fz * 40] });
  await S.waitSim(3);
  const lod = await D.city('lod', { far: true });
  await S.frames(10);
  // (P2-1023) params.bandview: the band's draws in view by kind (one a shell tile, one a massing cell, one for all
  // the cards, one for the rim) and the lights' one draw, printed
  let bv = null;
  if (P.bandview) {
    bv = await D.city('lod', { bandview: true });
    S.log(`${name} band in view: calls ${JSON.stringify(bv.calls ?? null)}, lights ${bv.lightDraws}, ${Math.round((bv.tris ?? 0) / 1000)}k band tris, rim ${bv.rimDraws}`);
  }
  if (P.toggle === 'bandblocks' || P.toggle === 'river') {
    // (P2-1028) the band blocks' cost in one run: their nodes shown and hidden in place, params.pairs pairs per view in
    // the order on off, off on, ... (a drift of the machine cancels), the cost the median of the pairs' differences
    // (P2-1040: the river sheet alike)
    const what = P.toggle === 'river' ? 'river sheet' : 'band blocks';
    if (P.toggle === 'river') {
      const t = await D.city('lod', { river: true });
      if (!t.found) return S.failed('no river sheet in this world (game/data/river_sheet.json of another bake: npm run yamuna)');
    }
    const pairs = [];
    for (let i = 0; i < (P.pairs ?? 3); i++) {
      const order = i % 2 === 0 ? [true, false] : [false, true];
      const r = {};
      for (const v of order) {
        await D.city('lod', { [P.toggle]: v });
        await S.frames(10);
        r[v ? 'on' : 'off'] = await measure(`${name} ${what} ${v ? 'on' : 'off'} (pair ${i + 1})`);
      }
      pairs.push({ p95Ms: r2(r.on.p95Ms - r.off.p95Ms), gpuMs: r2((r.on.gpuCostP95Ms ?? 0) - (r.off.gpuCostP95Ms ?? 0)), drawCalls: (r.on.drawCalls ?? 0) - (r.off.drawCalls ?? 0), triangles: (r.on.triangles ?? 0) - (r.off.triangles ?? 0), load: Math.max(r.on.load ?? 0, r.off.load ?? 0), clean: r.on.clean && r.off.clean });
    }
    await D.city('lod', { [P.toggle]: true });
    const med = (a) => { const s = a.filter(num).sort((p, q) => p - q); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : r2((s[s.length / 2 - 1] + s[s.length / 2]) / 2)) : null; };
    const cost = { p95Ms: med(pairs.map((q) => q.p95Ms)), gpuMs: med(pairs.map((q) => q.gpuMs)), drawCalls: med(pairs.map((q) => q.drawCalls)), triangles: med(pairs.map((q) => q.triangles)), loadMax: Math.max(...pairs.map((q) => q.load)), clean: pairs.every((q) => q.clean) };
    if (num(P.budgetMs)) cost.withinBudget = num(cost.p95Ms) && cost.p95Ms <= P.budgetMs;
    S.log(`${name} ${what} cost: ${cost.p95Ms} ms p95 median of ${pairs.length} pairs [${pairs.map((q) => q.p95Ms).join(', ')}] (gpu ${cost.gpuMs} [${pairs.map((q) => q.gpuMs).join(', ')}]), ${cost.drawCalls} draw calls, ${Math.round((cost.triangles ?? 0) / 1000)}k triangles; load max ${cost.loadMax}${cost.clean ? ', clean' : ', NOT JUDGED'}${num(P.budgetMs) ? `; budget ${P.budgetMs} ms: ${cost.withinBudget ? 'within' : 'OVER'}` : ''}`);
    await S.shot(`far_ring_cost_${name}`);
    out.views[name] = { pairs, cost, far: lod.far, bandview: bv };
    continue;
  }
  const on = await measure(`${name} far on`);
  await D.city('lod', { far: false });
  await S.frames(10);
  const off = await measure(`${name} far off`);
  await D.city('lod', { far: true });
  const cost = { p95Ms: r2(on.p95Ms - off.p95Ms), gpuMs: r2((on.gpuCostP95Ms ?? 0) - (off.gpuCostP95Ms ?? 0)), cpuMs: r2((on.cpuP95Ms ?? 0) - (off.cpuP95Ms ?? 0)), drawCalls: (on.drawCalls ?? 0) - (off.drawCalls ?? 0), triangles: (on.triangles ?? 0) - (off.triangles ?? 0) };
  S.log(`${name} far ring cost: ${cost.p95Ms} ms p95 (gpu ${cost.gpuMs}, cpu ${cost.cpuMs}), ${cost.drawCalls} draw calls, ${Math.round(cost.triangles / 1000)}k triangles; shells shown ${lod.far.shells.shown}, sky cells ${lod.far.sky.loaded}`);
  await S.shot(`far_ring_cost_${name}`);
  out.views[name] = { on, off, cost, far: lod.far, bandview: bv };
}
await D.setCamera(null);
await D.city('lod', { far: true });
return S.ok(out);

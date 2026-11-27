// P2-435: the open shops' pools on the walk (sign_pool.gdshader project, module_library.gd shop_pool) on and off in one
// session at the golden street's two heaviest night views, by the golden street's frame method (golden_pd01_frame.js):
// on, off, on, off, so a shared GPU or a load drift shows as a disagreement between the two rounds of one setting.
// params: {only: [view names] (pd01_crossing_chowk, pd01_fortside_to_market), rounds (4)}. Measures only.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const only = P.only || ['pd01_crossing_chowk', 'pd01_fortside_to_market'];
const rounds = P.rounds || 4;
const rows = [];
for (let i = 0; i < rounds; i++) {
  const on = i % 2 === 0;
  const r = await D.city('shops', { pool: on, at: [0, 0], radiusM: 1 });
  const res = await window.__runScript('harness/verify/scripts/golden_pd01_frame.js', { only });
  const views = (res && res.summary && res.summary.views) || {};
  for (const [name, v] of Object.entries(views)) {
    const line = `round ${i + 1} pool ${on ? 'on ' : 'off'} (hook ${r && r.result ? r.result.pool : '?'}): ${name} p95 ${v.p95Ms} ms (cpu ${v.cpuP95Ms}, gpu cost ${v.gpuCostP95Ms}), ${v.drawCalls} calls, load max ${v.loadMax}, ${v.clean ? 'clean' : 'not clean'}`;
    rows.push(line);
    S.log(line);
  }
}
await D.city('shops', { pool: true, at: [0, 0], radiusM: 1 });
return S.ok({ rows });

// P2-510: video memory by district. The game boots on the golden street (the scenario's spawn pin) and reads
// city('vram'): the engine totals and the texture bytes per owner (kits per kit, landmarks, props, script images) with
// the kit residency set. Then a teleport to India Gate (under 2 s with the district swap) and the same read there.
// After the teleport the old district's kits stay for the grace (kit_residency.gd GRACE_S), then are freed: the script
// waits for the swap (the golden street's kits gone, India Gate's in) and reads again. Each read: video memory under
// params.maxMB (1200). Shots kit_residency_golden and kit_residency_india_gate.
const S = window.__sim;
const D = S.D;
const R = window.__scriptData || {};
const P = window.__scriptParams || {};
const MAX = P.maxMB || 1200;
const problems = [];
const out = {};
const read = async (tag) => {
  await S.waitSim(1.0);
  await S.frames(4);
  const v = await D.city('vram', { top: 12 });
  const r = v.result || v;
  out[tag] = { videoMB: r.videoMB, textureMB: r.textureMB, bufferMB: r.bufferMB, groups: r.groups, residency: r.residency, top: r.top };
  S.log(`vram ${tag}`, { videoMB: r.videoMB, textureMB: r.textureMB, bufferMB: r.bufferMB, residency: r.residency });
  S.log(`vram ${tag} groups`, r.groups);
  S.log(`vram ${tag} top`, (r.top || []).map((t) => `${t.path} ${t.mb} MB ${t.w}x${t.h}x${t.depth}`));
  if (!(r.videoMB < MAX)) problems.push(`${tag}: video memory ${r.videoMB} MB, limit ${MAX}`);
};
await S.until(() => D.state().world && D.state().world.ready && D.state().world.booted, { sim: 30, label: 'the city booted' });
await read('golden');
await S.shot('kit_residency_golden');
for (const id of P.places || ['india_gate']) {
  const place = R.places && R.places[id];
  if (!place) { problems.push(`no place ${id} in the routes fixture`); continue; }
  const t0 = S.clock().t;
  const wall0 = performance.now();
  const ok = await D.teleport(place.at);
  const wallMs = Math.round(performance.now() - wall0);
  await S.frames(1);
  const simS = S.clock().t - t0;
  if (ok !== true) problems.push(`${id}: teleport answered ${ok}`);
  if (!(simS <= 2)) problems.push(`${id}: the teleport took ${simS.toFixed(2)} s of sim (limit 2 s)`);
  out[`${id}_teleport`] = { simS: Math.round(simS * 100) / 100, wallMs };
  S.log(`teleport ${id}`, out[`${id}_teleport`]);
  await read(id);
  // the swap: the kits no held tile wants are freed after the grace
  const res0 = (D.state().world.buildings || {}).residency || {};
  if (res0.on) {
    const t0s = S.clock().t;
    let res = res0;
    while (S.clock().t - t0s < (P.swapS || 45)) {
      await S.waitSim(1.0);
      res = D.state().world.buildings.residency;
      if (res.frees > (res0.frees || 0) && !res.loading.length) break;
    }
    out[`${id}_swap`] = { afterS: Math.round((S.clock().t - t0s) * 10) / 10, before: res0.resident, after: res.resident, frees: res.frees, loads: res.loads, syncLoads: res.syncLoads };
    S.log(`swap ${id}`, out[`${id}_swap`]);
    if (!(res.frees > (res0.frees || 0))) problems.push(`${id}: no kit was freed ${P.swapS || 45} s after the teleport (resident ${res.resident.join(', ')})`);
    await read(`${id}_settled`);
  } else problems.push('the kit residency set is off');
  await S.shot(`kit_residency_${id}`);
}
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);

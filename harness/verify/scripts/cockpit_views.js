// P2-630: the cockpit and bonnet views of one imported pack (query spawn=chandni_bollards_nsm&vehicle=<id>&time=15), the
// views reached by real C key events (fly('key')) from the far chase: C goes bonnet, then cockpit; each shot at rest
// (cam_<tag>_bonnet, cam_<tag>_cockpit); then the car at a 0.6 m eye from the side (sim held, camera staged for the
// eye only) for its contact shadow (cam_<tag>_close_side), and from above (cam_<tag>_shadow_top). Logs the cockpit pose and the bonnet camera's height.
// params: {id, tag}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const id = P.id || 'suv_bichhoo';
const tag = P.tag || id;
const problems = [];
const need = (ok, text) => { if (!ok) problems.push(text); };
const view = async () => { const i = await D.vehicle('info'); return i.camera ? i.camera.view : null; };
const pressC = async () => { await D.fly('key', { key: 'C' }); await S.waitSim(0.2); return view(); };

await S.until(() => D.state().world && D.state().world.ready, { sim: 20, label: 'the city ring is attached' });
await S.waitSim(1.5);
const st = D.state();
need(st.player.mode === 'vehicle' && st.player.vehicle === id, `the start is ${st.player.mode} in ${st.player.vehicle}, not ${id}`);
const order = [];
for (const want of ['bonnet', 'cockpit']) {
  const v = await pressC();
  order.push(v);
  await S.waitSim(0.3);
  const s = D.state();
  S.log(want, { upM: +(s.camera.pos[1] - s.player.pos[1]).toFixed(2), pitchDeg: +((Math.asin(s.camera.dir[1]) * 180) / Math.PI).toFixed(2) });
  await S.shot(`cam_${tag}_${want}`);
}
need(order.join(',') === 'bonnet,cockpit', `C cycled ${order.join(',')} (want bonnet,cockpit)`);
await D.hold({ at: D.clock().t });
await S.until(() => D.hold().paused, { sim: 1, label: 'hold for the close shot' });
const pl = D.state().player;
const fx = Math.sin(pl.heading);
const fz = -Math.cos(pl.heading);
const at = (f, r, up) => [pl.pos[0] + fx * f - fz * r, pl.pos[1] + up, pl.pos[2] + fz * f + fx * r];
await D.setCamera({ pos: at(0.3, -2.6, 0.6), target: at(0.0, 0, 0.1) });
await D.frames(3);
await S.shot(`cam_${tag}_close_side`);
// from above and behind on the right, the contact shadow's whole footprint
await D.setCamera({ pos: at(-3.5, 2.2, 3.2), target: at(0.4, 0, 0) });
await D.frames(3);
await S.shot(`cam_${tag}_shadow_top`);
await D.setCamera(null);
await D.hold({ release: true });
await pressC(); // cockpit -> near chase, as the car starts
if (problems.length) return S.failed(problems.join('; '));
return S.ok({ id, order });

// P2-568: the player at the start in normal play, seen from the chase camera as the game frames it (no camera staging):
// the city ring attached, 1.5 s of sim, then shot spawn_chase_<tag>. Checks the player starts seated in params.id.
// params: {id, tag}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const id = P.id || 'sedan_sultan';
const tag = P.tag || id;
const problems = [];
await S.until(() => D.state().world && D.state().world.ready, { sim: 20, label: 'the city ring is attached' });
await S.waitSim(1.5);
const st = D.state();
if (!(st.player.mode === 'vehicle' && st.player.vehicle === id)) problems.push(`the start is ${st.player.mode} in ${st.player.vehicle}, not ${id}`);
S.log('start', { mode: st.player.mode, vehicle: st.player.vehicle, pos: st.player.pos.map((x) => +x.toFixed(2)), view: (await D.vehicle('info')).camera?.view });
await S.shot(`spawn_chase_${tag}`);
if (problems.length) return S.failed(problems.join('; '));
return S.ok({ vehicle: st.player.vehicle, mode: st.player.mode });

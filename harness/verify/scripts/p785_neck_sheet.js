// P2-785: the jaw and neck of dressed rows up close (the forecourt man of people_forecourt_close is mh_male_o3m in
// shirt_out, clip idle_e). Each row of `rows` stands alone in the course scene (people('sheet'), rest height, sim
// held) in `clip` at `phase`, painted from its family look (`looks` {row: look}) or plain grey with `plain`; shots
// p785n_<row>_<side>_<clip> from `dist` m (1.2) at neck height, for the sides of `sides` ([[name, heading]]).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
await D.load('course');
await S.until(() => D.state().player && D.state().player.pos, { sim: 20, label: 'course loaded' });
const st = D.state();
const at = [st.player.pos[0] + 20, st.player.pos[1], st.player.pos[2] - 40];
const rows = P.rows || ['mh_male_o3m'];
const clips = P.clips || ['idle_e'];
const sides = P.sides || [['left', 90], ['right', 270], ['front', 180], ['back', 0]];
const dist = P.dist || 1.2;
const out = [];
for (const id of rows) for (const clip of clips) for (const [side, heading] of sides) {
  const looks = P.looks && P.looks[id] ? { looks: [P.looks[id]] } : {};
  const s = await D.people('sheet', { at, bodies: [id], n: 1, clips: [clip], phase: P.phase ?? 0.3, rest: true, heading, seed: 7, plain: !!P.plain, ...looks });
  if (!s || s.error) return S.failed(`sheet ${id}: ${JSON.stringify(s)}`);
  const h = s.people[0].height || 1.7;
  const y = at[1] + h * 0.84;
  // the camera always on +Z of the person: the heading turns the person, so each side faces the lens
  await D.setCamera({ pos: [at[0], y + 0.04, at[2] + dist], target: [at[0], y, at[2]], fov: P.fov || 35 });
  await S.frames(4);
  await S.shot(`p785n_${id}_${side}_${clip}`);
  out.push({ id, clip, side, look: s.people[0].look, height: h });
}
await D.people('sheet', { clear: true });
await D.setCamera(null);
return S.ok({ shots: out });

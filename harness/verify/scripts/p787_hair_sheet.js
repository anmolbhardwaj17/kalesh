// P2-787: the men's hair styles up close. Each style of `hair` (hair.json index) worn by `row` (mh_male_o3m, the
// forecourt man) in `look` (shirt_out) and `clip` (idle_e), alone in the course scene (people('sheet'), rest height),
// shot from `dist` m (1.2) at head height for each side of `sides`: p787h_<row>_<style>_<side>.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
await D.load('course');
await S.until(() => D.state().player && D.state().player.pos, { sim: 20, label: 'course loaded' });
const st = D.state();
const at = [st.player.pos[0] + 20, st.player.pos[1], st.player.pos[2] - 40];
const row = P.row || 'mh_male_o3m';
const hair = P.hair || [0, 1, 2];
const sides = P.sides || [['left', 90], ['front', 180]];
const dist = P.dist || 1.2;
const out = [];
for (const hs of hair) for (const [side, heading] of sides) {
  const s = await D.people('sheet', { at, bodies: [row], n: 1, clips: [P.clip || 'idle_e'], phase: 0.3, rest: true, heading, seed: 7, looks: [P.look || 'shirt_out'], hair: [hs], hairCol: [0] });
  if (!s || s.error) return S.failed(`sheet ${row}: ${JSON.stringify(s)}`);
  const h = s.people[0].height || 1.7;
  const y = at[1] + h * 0.93;
  await D.setCamera({ pos: [at[0], y + 0.03, at[2] + dist], target: [at[0], y, at[2]], fov: P.fov || 35 });
  await S.frames(4);
  await S.shot(`p787h_${row}_${hs}_${side}`);
  out.push({ row, hs, side, look: s.people[0].look });
}
await D.people('sheet', { clear: true });
await D.setCamera(null);
return S.ok({ shots: out });

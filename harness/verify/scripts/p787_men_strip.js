// P2-787: a strip of men up close, to read their haircuts. `rows` (male dressed rows) stand side by side in the course
// scene (people('sheet'), rest height, 1 m apart), each pass of `passes` [[tag, hair]] wearing the hair.json styles of
// `hair` (by person, -1: the drawn one, the street's own draw) and black hair, shot from each distance of `dists` (2
// and 5 m) at head height for each side of `sides`: p787s_<tag>_<dist>m_<side>.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
await D.load('course');
await S.until(() => D.state().player && D.state().player.pos, { sim: 20, label: 'course loaded' });
const st = D.state();
const at = [st.player.pos[0] + 20, st.player.pos[1], st.player.pos[2] - 40];
const rows = P.rows || ['mh_male_o3m', 'mh_male_middle_o4m', 'mh_male_thin_o2m', 'mh_male_heavy_o5m', 'mh_male_old_o1m'];
const passes = P.passes || [['drawn', [-1]]];
const dists = P.dists || [2, 5];
const sides = P.sides || [['front', 180], ['side', 90]];
const out = [];
const mid = at[0] + (rows.length - 1) * 0.5;
for (const [tag, hair] of passes) for (const [side, heading] of sides) {
  const s = await D.people('sheet', { at, bodies: rows, n: rows.length, cols: rows.length, spacing: 1.0, clips: ['idle_e'], phase: 0.3, rest: true, heading, seed: P.seed || 11, hair, ...(hair[0] >= 0 ? { hairCol: [0, 1, 0, 3, 4] } : {}) });
  if (!s || s.error) return S.failed(`sheet ${tag}: ${JSON.stringify(s)}`);
  const y = at[1] + 1.62;
  for (const d of dists) {
    if (side !== 'front' && d > 2) continue;
    await D.setCamera({ pos: [mid, y, at[2] + d], target: [mid, y - 0.1, at[2]], fov: d > 3 ? 50 : 70 });
    await S.frames(4);
    await S.shot(`p787s_${tag}_${d}m_${side}`);
    out.push({ tag, d, side, people: s.people.map((p) => p.look) });
  }
}
await D.people('sheet', { clear: true });
await D.setCamera(null);
return S.ok({ shots: out });

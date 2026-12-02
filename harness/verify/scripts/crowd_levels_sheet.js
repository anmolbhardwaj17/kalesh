// P2-768: every dressed street row (params.rows, bodies.json outfit rows with weight above 0) standing in rows of
// `per` (12) on the course pad, rest height, 1 m apart, each wearing its drawn look, shot from each of `dists` (7 m: the
// near level, 20 m: the middle level, 60 m: the far level) with a field of view that keeps the row the same width in
// frame (a level picks by distance only), so a level that loses a head, the hair or the outfit's colours shows beside
// the others: p768l_<chunk>_<dist>m.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
await D.load('course');
await S.until(() => D.state().player && D.state().player.pos, { sim: 20, label: 'course loaded' });
const st = D.state();
const at = [st.player.pos[0] + 20, st.player.pos[1], st.player.pos[2] - 40];
const rows = P.rows || [];
const per = P.per || 12;
const dists = P.dists || [7, 20, 60];
const out = [];
for (let c = 0; c * per < rows.length; c++) {
  const part = rows.slice(c * per, (c + 1) * per);
  const s = await D.people('sheet', { at, bodies: part, n: part.length, cols: part.length, spacing: 1.0, clips: ['idle_e'], phase: 0.3, rest: true, heading: 180, seed: (P.seed || 7) + c });
  if (!s || s.error) return S.failed(`sheet ${c}: ${JSON.stringify(s)}`);
  const mid = at[0] + (part.length - 1) * 0.5;
  for (const d of dists) {
    const fov = (2 * Math.atan(((per * 0.5 + 0.5) * 9) / 16 / d) * 180) / Math.PI;
    await D.setCamera({ pos: [mid, at[1] + 1.5, at[2] + d], target: [mid, at[1] + 0.95, at[2]], fov });
    await S.frames(6);
    await S.shot(`p768l_${c}_${d}m`);
  }
  out.push({ chunk: c, rows: part, people: s.people.map((p) => `${p.body}:${p.look}`) });
  S.log(`LEVELS chunk ${c}: ${part.join(' ')}`);
}
await D.people('sheet', { clear: true });
await D.setCamera(null);
return S.ok({ chunks: out });

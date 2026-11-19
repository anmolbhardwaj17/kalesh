// P2-155: the props test street (game/scenes/props/props_street.gd): every library prop of the jobs file
// (window.__scriptData, harness/data/props_street_jobs.json from node tools/assets/props_jobs.mjs) shot the way the
// reality sweep shoots an object: alone (front, three quarter, close at 1 to 3 m) and at eye height from 2, 15 and
// 60 m; night (params.night): three quarter, 2, 15 and 60 m; the kit reference figure (1.74 m) stands beside each prop in
// the front and context views. Shots <id>__<view>[_night].png, read on the reality sheets
// (node harness/bin/reality.mjs sheet <id>). params.audit: also measures the materials of each prop's close view
// (city('materials'), the material audit of P2-083) and fails on any problem the registry does not list as debt; the
// reference figures are hidden for the audit (they are the stand-in kit's scale figure, not a library prop).
// params.only: a list of ids. Fails when the scene does not load, a job has no prop, or (audit) a material problem.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const J = window.__scriptData || {};
const night = !!P.night;
const views = P.views || (night ? (J.nightViews || ['q3', 'd2', 'd15', 'd60']) : (J.dayViews || ['front', 'q3', 'close', 'd2', 'd15', 'd60']));
const jobs = (J.jobs || []).filter((j) => !P.only || P.only.includes(j.id));
const FIGURE_VIEWS = ['front', 'd2', 'd15', 'd60'];
if (!jobs.length) return S.failed('no props street jobs: run node tools/assets/props_jobs.mjs');
await D.load('props');
await S.until(() => D.state().scene === 'props', { sim: 20, label: 'the props street is loaded' });
await D.hud(false);
await S.waitSim(1.0);
const out = { shots: [], audit: { views: {}, problems: [], debt: [] } };
for (const j of jobs) {
  for (const v of views) {
    const pose = j.views[v];
    if (!pose) continue;
    // the kit reference figure stands in the front and context views (scale), not in the three quarter and close
    await D.stream('layers', FIGURE_VIEWS.includes(v) ? { show: ['figure_*'] } : { hide: ['figure_*'] });
    await D.setCamera({ pos: pose.pos, target: pose.target });
    await S.waitSim(0.5);
    const name = `${j.id}__${v}${night ? '_night' : ''}`;
    await S.shot(name);
    out.shots.push(name);
  }
  if (P.audit && !night) {
    const pose = j.views.close;
    await D.stream('layers', { hide: ['figure_*'] });
    await D.setCamera({ pos: pose.pos, target: pose.target });
    await S.waitSim(0.5);
    const r = await D.city('materials', { nearM: 25, edgeM: 4 });
    await D.stream('layers', { show: ['figure_*'] });
    out.audit.views[j.id] = { counts: r.counts, materials: r.materials.filter((m) => m.blocks >= 20).map((m) => ({ material: m.material, id: m.id, share: m.share, detail: m.detail })) };
    for (const p of r.problems) (p.debt ? out.audit.debt : out.audit.problems).push({ view: j.id, ...p });
  }
}
await D.setCamera(null);
if (P.audit) for (const p of out.audit.problems) S.log('audit problem', JSON.stringify(p));
if (P.audit && out.audit.problems.length) return S.failed(`material audit: ${out.audit.problems.length} problem(s): ${out.audit.problems.slice(0, 6).map((p) => `${p.view} ${p.kind} ${p.material || p.id || ''}`).join('; ')}`, out);
return S.ok(out);

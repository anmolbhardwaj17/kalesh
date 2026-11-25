// The panel audit (P2-332, harness/design/VEHICLE_PLATFORM.md section 8 table "Panel gaps"): the parts the panel
// cutter makes of a lofted body (game/vehicles/platform/body/panels.gd), dumped by game/vehicles/tools/panel_dump.gd.
// Per level: triangles (the loft task's bands plus 15 percent: the cutter's skin, borders and glass, the arch liners
// apart), the largest angle between neighbouring faces on smooth skin (feature strips, flares and borders left out),
// slivers (an edge under 4 mm on the skin; the 3 mm roll's two rows are 2.3 mm apart by design, so on borders only
// the thinness rule), coplanar faults. On the player level the cutter's own checks (panel_check.gd): panel gaps 3 to
// 5 mm wide and 6 mm deep or more (bumper gaps 5 to 7 mm), every border rolled in 2 rows, every open edge flanged
// (body_pack_check's rule per part), CUSTOM0, the arch lip 12 to 25 mm proud, the hinged parts' edge thickness and
// the swing check (no vertex more than 3 mm behind the skin of the parts that stay, at 5 angles).
//   node tools/vehicles/audit.mjs <body> --panels [--json]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { faceAngles, slivers } from './audit_metrics.mjs';

// P2-334: the bumpers are their own lofts (parts/bumper.gd), cheaper than the skin's end zones they replace at the
// far levels: the traffic and level 1 floors come down with them
const BAND = { player: [14000, 18000], traffic: [3400, 5000], l1: [1100, 2000], l2: [400, 600] };
export const PANEL_TARGETS = {
  tris: Object.fromEntries(Object.entries(BAND).map(([k, [lo, hi]]) => [k, [lo, Math.round(hi * 1.15)]])),
  // the loft task's smooth skin numbers, printed as warnings: P2-332's acceptance holds gaps, borders, slivers,
  // coplanar faults and triangles (the pair columns follow the surface's stretch row by row, which costs about a
  // degree on the tail's plan corner)
  warnFaceDeg: { player: 12, traffic: 18 },
  gapMm: { panel: [3, 5], bumper: [5, 7] },
  gapDepthMm: 6,
  lipMm: [12, 25],
  edgeMm: 6,
  crossMm: 3,
};

/** The audit report of a panel dump. */
export function auditPanels(dump) {
  const fails = [];
  const warns = [];
  const T = PANEL_TARGETS;
  const levels = dump.levels.map((l) => {
    const skin = { verts: l.verts, idx: [], strip: [] };
    const all = { verts: l.verts, idx: l.idx, strip: l.strip };
    for (let t = 0; t < l.idx.length / 3; t++) {
      if (l.strip[t] === 2) continue;
      skin.idx.push(l.idx[t * 3], l.idx[t * 3 + 1], l.idx[t * 3 + 2]);
      skin.strip.push(l.strip[t]);
    }
    const fa = faceAngles(all);
    const sk = slivers(skin);
    const th = slivers(skin, 0, 30);
    const bmesh = { verts: l.verts, idx: l.idx.filter((_, i) => l.strip[Math.floor(i / 3)] === 2) };
    const bt = slivers(bmesh, 0, 30);
    return { name: l.name, tris: l.tris, cutterTris: l.skinTris, parts: l.parts, faceDeg: fa.maxDeg, faceWorst: fa.worst,
      skinShortEdges: sk.short, skinMinEdgeMm: sk.minEdgeMm, thin: th.thin, thinnest: th.thinnest, sliverSample: [...sk.sample, ...th.sample].slice(0, 5),
      borderThin: bt.thin, borderThinnest: bt.thinnest, faults: l.faults, faultSample: l.faultSample };
  });
  for (const l of levels) {
    const b = T.tris[l.name];
    if (b && !(l.cutterTris >= b[0] && l.cutterTris <= b[1])) fails.push(`${l.name} ${l.cutterTris} triangles (${b[0]} to ${b[1]})`);
    const wf = T.warnFaceDeg[l.name];
    if (wf && !(l.faceDeg <= wf)) warns.push(`${l.name} face angle ${l.faceDeg} degrees on smooth skin (section 8 asks ${wf} or less)`);
    if (l.skinShortEdges || l.thin) fails.push(`${l.name} slivers: ${l.skinShortEdges} short skin edges, ${l.thin} thin triangles`);
    if (l.faults) fails.push(`${l.name} ${l.faults} coplanar faults`);
  }
  const c = dump.check;
  const g = c.gaps;
  for (const k of ['panel', 'bumper']) {
    const s = g[k];
    const [lo, hi] = T.gapMm[k];
    if (!s.n) { fails.push(`no ${k} gaps measured`); continue; }
    if (!(s.minMm >= lo && s.maxMm <= hi)) fails.push(`${k} gaps ${s.minMm} to ${s.maxMm} mm wide (${lo} to ${hi})`);
    if (!(s.minDepthMm >= T.gapDepthMm)) fails.push(`${k} gaps ${s.minDepthMm} mm deep (${T.gapDepthMm} or more)`);
  }
  if (g.unpaired) fails.push(`${g.unpaired} border chains with no partner across their cut`);
  if (c.rolled.notRolled || c.rolled.rows !== 2) fails.push(`${c.rolled.notRolled} borders not rolled in 2 rows`);
  const loose = Object.entries(dump.parts).filter(([, p]) => p.loose > 0);
  if (loose.length) fails.push(`open edges without a flange: ${loose.map(([k, p]) => `${k} ${p.loose}`).join(', ')}`);
  const cu = c.custom;
  for (const k of ['badPartId', 'glassDent', 'hingeDent', 'borderNotOne', 'farNotZero']) if (cu[k]) fails.push(`CUSTOM0 ${k} ${cu[k]}`);
  const lip = c.lip;
  if (!(lip.chains > 0 && lip.proudMinMm >= T.lipMm[0] && lip.proudMaxMm <= T.lipMm[1])) fails.push(`arch lip ${lip.proudMinMm} to ${lip.proudMaxMm} mm proud (${T.lipMm[0]} to ${T.lipMm[1]})`);
  for (const [id, mm] of Object.entries(c.edges)) if (!(mm >= T.edgeMm)) fails.push(`${id} edge ${mm} mm thick (${T.edgeMm} or more)`);
  const swing = {};
  for (const [id, rows] of Object.entries(c.swing)) {
    const worst = Math.max(...rows.map((r) => r.maxCrossMm));
    swing[id] = { worstMm: worst, degs: rows.map((r) => r.deg), at: rows.find((r) => r.maxCrossMm === worst)?.at };
    if (!(worst <= T.crossMm)) fails.push(`${id} swing crosses the body by ${worst} mm (${T.crossMm} or less)`);
  }
  if (dump.errors?.length) fails.push(`build errors: ${dump.errors.join(', ')}`);
  return { ok: fails.length === 0, fails, warnings: warns, levels, gaps: g, rolled: c.rolled, custom: cu, lip, edges: c.edges, swing,
    loose: Object.fromEntries(Object.entries(dump.parts).map(([k, p]) => [k, p.loose])), grids: dump.grids, buildMs: dump.buildMs };
}

export function dumpPanels(root, godot, body) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'panel-audit-')), `${body}.json`);
  const r = spawnSync(godot, ['--headless', '--path', path.join(root, 'game'), '-s', 'res://vehicles/tools/panel_dump.gd', '--', body, out], { cwd: root, encoding: 'utf8', timeout: 300000 });
  const errs = `${r.stdout}\n${r.stderr}`.split('\n').filter((l) => /^\s*(ERROR|SCRIPT ERROR)/.test(l));
  if (r.status !== 0 || !fs.existsSync(out)) throw new Error(`panel_dump failed (${r.status}): ${errs.slice(0, 5).join(' | ') || r.stdout.slice(-400)}`);
  if (errs.length) throw new Error(`panel_dump printed engine errors: ${errs.slice(0, 5).join(' | ')}`);
  return JSON.parse(fs.readFileSync(out, 'utf8'));
}

export function printPanels(body, res) {
  console.log(`panel audit ${body}: ${res.ok ? 'PASS' : 'FAIL'} (build ${res.buildMs.toFixed(1)} ms, grids ${res.grids.map((g) => `${g.columns}x${g.rows}`).join(', ')})`);
  for (const l of res.levels) {
    console.log(`  ${l.name.padEnd(8)} ${String(l.cutterTris).padStart(6)} tris (${l.tris} with liners)  face ${l.faceDeg} deg  skin min edge ${l.skinMinEdgeMm} mm (${l.skinShortEdges} short)  thinnest 1:${l.thinnest} (${l.thin} thin; border rolls ${l.borderThin} thinner than 1:30, by design)  coplanar ${l.faults}`);
  }
  const g = res.gaps;
  console.log(`  gaps: panel ${g.panel.minMm} to ${g.panel.maxMm} mm (n ${g.panel.n}, depth ${g.panel.minDepthMm} mm), bumper ${g.bumper.minMm} to ${g.bumper.maxMm} mm (n ${g.bumper.n}, depth ${g.bumper.minDepthMm} mm), unpaired ${g.unpaired}`);
  console.log(`  borders: ${res.rolled.chains} chains rolled in ${res.rolled.rows} rows (${res.rolled.notRolled} not); open edges without a flange ${Object.values(res.loose).reduce((a, b) => a + b, 0)}`);
  console.log(`  CUSTOM0: ${JSON.stringify(res.custom)}`);
  console.log(`  arch lip ${res.lip.proudMinMm} to ${res.lip.proudMaxMm} mm proud over ${res.lip.chains} chains`);
  console.log(`  hinged edges (mm): ${JSON.stringify(res.edges)}`);
  console.log(`  swing worst (mm): ${Object.entries(res.swing).map(([k, s]) => `${k} ${s.worstMm}`).join(', ')}`);
  for (const f of res.fails) console.log(`  FAIL ${f}`);
  for (const w of res.warnings) console.log(`  WARN ${w}`);
}

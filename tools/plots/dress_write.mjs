// Street dressing by recipe (P2-013): writes what the plot pass's recipe step made into the tile folder and the
// metric report. The tile folder gets dress/<id>.json per tile ({d: library props [kind, x, y, z, yaw, scale],
// life: seeded life points [kind, x, y, z, yaw]}, tile metres from the tile's origin, y from the walk top or the
// ground) and dress.json (the index: tiles, the kinds used, the life count per kind); the report
// harness/reports/map/dressing/metric.json holds props per 100 m of street per area and ring against its profile
// (within 15 percent passes), life points per area, the tiles with a footpath and no life point, and the refusals.
// game/world/systems/dressing.gd draws the props; the crowd system of P3 reads the life points.
import fs from 'node:fs';
import path from 'node:path';
import { cellOf } from './raster.ts';

const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;

export function writeDress({ root, tilesDir, index, plan, grid, walkY, groundY, edges, log = () => {} }) {
  const size = index.size ?? 250;
  const originY = {};
  for (const t of index.tiles) originY[`${t.x}_${t.z}`] = t.origin[1];
  // what stands on a raised front walk (P2-310, plan.raised) stands on its top
  const yAt = (x, z) => {
    const c = cellOf(grid, x, z);
    const w = c >= 0 ? walkY[c] : NaN;
    return (Number.isFinite(w) ? w : groundY(x, z)) + (plan.raised ? plan.raised.liftAt(x, z) : 0);
  };
  const out = {};
  const slot = (x, z) => {
    const id = `${Math.floor(x / size)}_${Math.floor(z / size)}`;
    if (!(id in originY)) return null;
    out[id] ??= { d: [], life: [] };
    return { ox: Math.floor(x / size) * size, oy: originY[id], oz: Math.floor(z / size) * size, rec: out[id] };
  };
  let dropped = 0;
  const kinds = {};
  for (const p of plan.dress ?? []) {
    const s = slot(p.x, p.z);
    if (!s) { dropped++; continue; }
    const y = Number.isFinite(p.y) ? p.y : yAt(p.x, p.z);
    // a formal item (P2-310: a designed line, a blueprint place, the median) carries a 1 at its end: the walk shots'
    // clone check leaves it out (tools/walk/io.mjs); the game reads the first six, and a hung bay's span (P2-353: its
    // chord over the bay and its vertical scale) as the eighth
    const rec = [p.k, r2(p.x - s.ox), r3(y - s.oy), r2(p.z - s.oz), r3(p.yaw), r3(p.s)];
    if (p.f || p.span) rec.push(1);
    if (p.span) rec.push(p.span.map((v) => Math.round(v * 10000) / 10000));
    s.rec.d.push(rec);
    kinds[p.k] = (kinds[p.k] ?? 0) + 1;
  }
  // (P2-1041) the wire mass of the trial streets: its own list `m` per tile (same record), drawn only with --wire-mass=on
  const massKinds = {};
  for (const p of plan.dressMass ?? []) {
    const s = slot(p.x, p.z);
    if (!s) { dropped++; continue; }
    const rec = [p.k, r2(p.x - s.ox), r3(p.y - s.oy), r2(p.z - s.oz), r3(p.yaw), r3(p.s), 1];
    if (p.span) rec.push(p.span.map((v) => Math.round(v * 10000) / 10000));
    (s.rec.m ??= []).push(rec);
    massKinds[p.k] = (massKinds[p.k] ?? 0) + 1;
  }
  const lifeKinds = {};
  const lifeByArea = {};
  for (const p of plan.life ?? []) {
    const s = slot(p.x, p.z);
    if (!s) { dropped++; continue; }
    s.rec.life.push([p.k, r2(p.x - s.ox), r3(yAt(p.x, p.z) - s.oy), r2(p.z - s.oz), r3(p.yaw)]);
    lifeKinds[p.k] = (lifeKinds[p.k] ?? 0) + 1;
    const a = (lifeByArea[p.area ?? '(none)'] ??= {});
    a[p.k] = (a[p.k] ?? 0) + 1;
  }
  const dir = path.join(tilesDir, 'dress');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const tiles = {};
  for (const [id, rec] of Object.entries(out)) {
    fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(rec));
    tiles[id] = [rec.d.length, rec.life.length];
  }
  fs.writeFileSync(path.join(tilesDir, 'dress.json'), JSON.stringify({
    _doc: 'Street dressing by recipe and the seeded life points (P2-013, tools/plots/place_recipes.ts, dress_write.mjs). tiles: id -> [props, life points] of dress/<id>.json, whose d = library props [kind, x, y, z, yaw, scale, formal 1 or none, a hung bay\'s span [chord x, y, z over its bay, vertical scale] or none] and life = [kind, x, y, z, yaw] (tile metres from the tile origin; yaw is Godot rotation.y of the kind\'s front, -Z). kinds: props per library kind; life: points per kind (person, vendor, dog, cow, pigeons, two_wheeler). game/world/systems/dressing.gd draws the props; the crowd system of P3 reads the life points.',
    version: 1,
    bakeHash: index.bakeHash,
    kinds,
    ...(Object.keys(massKinds).length ? { massKinds } : {}),
    life: lifeKinds,
    tiles,
  }, null, 1));
  // every tile with a footpath and no life point (the criterion: none)
  const T = size;
  const footTiles = new Set();
  for (const e of edges) if (e.kind.startsWith('foot:')) for (const p of e.pts) { const id = `${Math.floor(p[0] / T)}_${Math.floor(p[1] / T)}`; if (id in originY) footTiles.add(id); }
  const noLife = [...footTiles].filter((id) => !(tiles[id]?.[1] > 0)).sort();
  const report = {
    bakeHash: index.bakeHash,
    props: (plan.dress ?? []).length,
    life: (plan.life ?? []).length,
    dropped,
    kinds,
    lifeKinds,
    lifeByArea,
    tilesWithFootpath: footTiles.size,
    tilesWithFootpathNoLife: noLife,
    metric: plan.dressMetric ?? [],
    // (P2-160) the planted beds laid and the things at blueprint points, per place and kind
    beds: plan.dressBeds ?? [],
    audit: plan.dressAudit ?? {},
    // (P2-321) every prop of a kind with kerb_m (the bus shelters) too near a kerb or on the carriageway: want none
    overhangs: plan.dressOverhangs ?? [],
    // (P2-321) the medians' screened beds: the jaali ring round each, closed when laid equals want
    // (P2-353) the electric poles and cable bays: counts, refusals by reason, each span's least clear height over a lane
    wires: plan.dressWires ?? null,
    // (P2-1041) the wire mass of the trial streets, per kind (records `m`, drawn only with --wire-mass=on)
    mass: massKinds,
    // (P2-353) kinds laid under the critic bar for a builder's look only (DRESS_PREVIEW): never a counted result
    preview: plan.dressPreview ?? [],
    screenRings: (plan.dressScreenRings ?? []).map((r) => ({ ...r, x: Math.round(r.x * 100) / 100, z: Math.round(r.z * 100) / 100 })),
    // (P2-160) props per kind in each golden street ring and place, and each zone's (P2-372: pdNN_; the placement report reads it)
    byArea: (plan.dress ?? []).filter((p) => /^(pd0\d_|cc_main)/.test(p.area ?? '')).reduce((m, p) => { const a = (m[p.area] ??= {}); a[p.k] = (a[p.k] ?? 0) + 1; return m; }, {}),
    points: (plan.dress ?? []).filter((p) => String(p.edge ?? '').endsWith(':point')).reduce((m, p) => { const a = (m[p.area ?? '(none)'] ??= {}); a[p.k] = (a[p.k] ?? 0) + 1; return m; }, {}),
    refusals: Object.fromEntries(Object.entries(plan.stats).filter(([k]) => k.startsWith('dress_refused') || k === 'dress_religious_dropped' || k.startsWith('life_'))),
  };
  const rep = path.join(root, 'harness', 'reports', 'map', 'dressing');
  fs.mkdirSync(rep, { recursive: true });
  fs.writeFileSync(path.join(rep, 'metric.json'), JSON.stringify(report, null, 1));
  log(`dressing: ${report.props} library props in ${Object.keys(tiles).length} tiles (${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}); ${report.life} life points (${Object.entries(lifeKinds).map(([k, n]) => `${k} ${n}`).join(', ')}); ${footTiles.size} tiles with a footpath, ${noLife.length} of them without life points`);
  log(`dressing kerb check: ${report.overhangs.length} overhangs${report.overhangs.length ? `: ${report.overhangs.slice(0, 8).map((o) => `${o.k} ${o.area ?? '-'} (${o.x}, ${o.z}) ${o.clear} of ${o.want} m`).join('; ')}` : ''}`);
  log(`dressing jaali beds: ${report.screenRings.length} screened beds, ${report.screenRings.filter((r) => r.laid < r.want).length} not closed all round`);
  for (const line of metricLines(report.metric)) log(line);
  return report;
}

/** The metric as lines: area, street metres, props per 100 m against the profile, and the verdict. */
export function metricLines(rows) {
  return rows.slice().sort((a, b) => b.lengthM - a.lengthM).map((r) => `dressing metric: ${r.area.padEnd(28)} ${String(r.lengthM).padStart(6)} m  ${String(r.per100).padStart(6)} per 100 m against ${String(r.target).padStart(6)} (${(r.within * 100).toFixed(1)} percent off) ${r.ok ? 'ok' : 'OFF'}`);
}

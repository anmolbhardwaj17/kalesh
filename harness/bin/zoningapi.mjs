// The dashboard's Zoning page (P2-121): the district heat map (which buildings belong where, with the belts), every
// zone with its name and building set, the district bible, and the zone-fit check of the last bake and passes.
//   GET /zoning                 the page (harness/dashboard/zoning.html)
//   GET /api/zoning             the bible (harness/data/districts.json `bible`), the zones and sets of the zone map
//                               (harness/data/areas/zone_map.json), the last zone map check (harness/reports/map/zoning/
//                               summary.json) and the zone-fit records (fit_buildings.json, fit_props.json, fit_plants.json)
//   GET /zoning/img/<file>      the heat maps (harness/design/map/zoning/, committed) and the pictures and sheets of
//                               harness/reports/map/zoning/ (this checkout, the main one or any lane; the newest wins)
// Node built-ins only. Pure data function: zoningData(root).
import fs from 'node:fs';
import path from 'node:path';

const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };

/** The folders that may hold a file of this page: this checkout, the main checkout and every lane worktree. */
export function zoningRoots(root, sub) {
  const parent = path.dirname(root);
  const main = path.basename(parent) === '.worktrees' ? path.dirname(parent) : root;
  const out = [path.join(root, sub), path.join(main, sub)];
  try { for (const d of fs.readdirSync(path.join(main, '.worktrees'))) out.push(path.join(main, '.worktrees', d, sub)); } catch { /* no lanes */ }
  return [...new Set(out)];
}

function newest(roots, rel) {
  let best = null;
  for (const r of roots) {
    const f = path.join(r, rel);
    if (!f.startsWith(r + path.sep) || !fs.existsSync(f)) continue;
    const t = fs.statSync(f).mtimeMs;
    if (!best || t > best.t) best = { f, t };
  }
  return best;
}

/** The page data. Everything is read from files; a missing report leaves its part null. */
export function zoningData(root) {
  const bible = readJ(path.join(root, 'harness', 'data', 'districts.json'), {}).bible || null;
  const map = readJ(path.join(root, 'harness', 'data', 'areas', 'zone_map.json'), null);
  const rep = (name) => { const hit = newest(zoningRoots(root, path.join('harness', 'reports', 'map', 'zoning')), name); return hit ? readJ(hit.f, null) : null; };
  const summary = rep('summary.json');
  const fit = { buildings: rep('fit_buildings.json'), props: rep('fit_props.json'), plants: rep('fit_plants.json') };
  const slim = (r) => (r ? { stage: r.stage, checked: r.checked, failures: r.failures, noZone: r.noZone, bySet: r.bySet, facts: r.facts, list: (r.list || []).slice(0, 40) } : null);
  const blocks = (readJ(path.join(root, 'harness', 'design', 'map', 'block_sheet.json'), { blocks: [] }).blocks || []).map((b) => ({ id: b.id, district: b.district, name: b.name, type: b.type, anchor: b.anchor, reach: b.reach }));
  const haByZone = Object.fromEntries((summary?.zoneRows || []).map((z) => [z.id, z.ha]));
  const pictures = ['heatmap_pilot.png', 'heatmap_india_gate.png', 'heatmap_all.png'].filter((n) => fs.existsSync(path.join(root, 'harness', 'design', 'map', 'zoning', n)));
  const sheets = [];
  for (const r of zoningRoots(root, path.join('harness', 'reports', 'map', 'zoning'))) {
    try { for (const n of fs.readdirSync(r)) if (/\.(jpg|png)$/.test(n) && !pictures.includes(n) && !sheets.includes(n)) sheets.push(n); } catch { /* no folder */ }
  }
  return {
    ok: !!bible && !!map,
    pilot: bible?.pilot || [],
    minZoneHa: bible?.min_zone_ha ?? null,
    districts: bible ? Object.entries(bible.districts).map(([id, d]) => ({ id, pilot: (bible.pilot || []).includes(id), ...d })) : [],
    sets: bible ? bible.sets.map((s) => ({ id: s.id, name: s.name, archetype: s.archetype, strays: s.strays || null, kits: s.kits, landmarks: s.landmarks || [], plot_pattern: s.plot_pattern, planting: s.planting, props: s.props, colour: s.colour })) : [],
    areas: bible?.areas || {},
    markets: bible?.markets || {},
    overrides: bible?.zone_overrides || {},
    zones: map ? map.zones.map((z) => ({ id: z.id, district: z.district, block: z.block, name: z.name, type: z.type, set: z.set, archetype: z.archetype, ha: haByZone[z.id] ?? null })) : [],
    belts: map ? { inside: map.belts.length, withWidth: map.belts.filter((b) => b.widthM > 0).length, seams: map.belts.filter((b) => b.widthM === 0 && /^seam/.test(b.why)).length, district: map.districtBelts.length, widths: [...new Set(map.belts.map((b) => b.widthM))].sort((a, b) => a - b), list: map.belts.filter((b) => b.widthM > 0).map((b) => ({ a: b.a, b: b.b, widthM: b.widthM })) } : null,
    blocks,
    check: summary ? { ok: summary.ok, speckle: summary.speckle, diff: summary.diff, merges: summary.merges, filled: summary.filled, problems: summary.problems, zoneMap: summary.zoneMap, beltShare: summary.beltShare } : null,
    fit: { buildings: slim(fit.buildings), props: slim(fit.props), plants: slim(fit.plants) },
    pictures, sheets: sheets.sort(),
  };
}

export function zoningHandler(root, dashDir) {
  const imgRoots = [path.join(root, 'harness', 'design', 'map', 'zoning'), ...zoningRoots(root, path.join('harness', 'reports', 'map', 'zoning'))];
  const send = (res, code, v, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(typeof v === 'string' ? v : JSON.stringify(v)); };
  return async (req, res, url) => {
    const p = url.pathname;
    if (req.method !== 'GET') return false;
    if (p === '/zoning' || p === '/zoning/') {
      const f = path.join(dashDir, 'zoning.html');
      if (!fs.existsSync(f)) { send(res, 404, 'missing zoning page', 'text/plain'); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(res);
      return true;
    }
    if (p === '/api/zoning') { send(res, 200, zoningData(root)); return true; }
    if (p.startsWith('/zoning/img/')) {
      const rel = path.normalize(decodeURIComponent(p.slice(12))).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');
      const hit = MIME[path.extname(rel).toLowerCase()] ? newest(imgRoots, rel) : null;
      if (!hit) { send(res, 404, 'not found', 'text/plain'); return true; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(hit.f).toLowerCase()], 'Cache-Control': 'no-store' });
      fs.createReadStream(hit.f).pipe(res);
      return true;
    }
    return false;
  };
}

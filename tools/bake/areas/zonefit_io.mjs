// The zone-fit check of the plot pass and the vegetation pass (P2-121): the files side of tools/bake/areas/zonefit.ts.
// Reads the zone map (harness/data/areas/zone_map.json), the drawn areas and the layout studies' facts files, checks
// what a pass placed and writes harness/reports/map/zoning/fit_<part>.json. Positions are world metres of the tile
// folder; `off` is the folder's offset (world minus block metres), as in its index.json.
import fs from 'node:fs';
import path from 'node:path';
import { geoToWorld } from '../../geo/projection.ts';
import { ZoneField } from './zonemap.ts';
import { checkFactsFile, factBreaches, fitRecord, plantFit, propFit } from './zonefit.ts';
import * as vegModel from '../../vegetation/model.ts';

const inRing = (x, z, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

/** The zone field, the facts and the drawn areas of a repo; null when it has no zone map. */
export function readZoning(root) {
  const dir = path.join(root, 'harness', 'data', 'areas');
  const file = path.join(dir, 'zone_map.json');
  if (!fs.existsSync(file)) return null;
  const field = new ZoneField(JSON.parse(fs.readFileSync(file, 'utf8')));
  const areas = JSON.parse(fs.readFileSync(path.join(dir, 'areas.geojson'), 'utf8')).features.map((f) => ({
    id: f.properties.id,
    rings: (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((poly) => poly.map((r) => r.map(([lon, lat]) => { const w = geoToWorld(lat, lon); return [w.x, w.z]; }))),
  }));
  const inArea = (id, x, z) => areas.some((a) => a.id === id && a.rings.some((poly) => inRing(x, z, poly[0]) && !poly.slice(1).some((h) => inRing(x, z, h))));
  const ids = new Set(areas.map((a) => a.id));
  const fdir = path.join(root, 'harness', 'design', 'areas');
  const facts = [];
  if (fs.existsSync(fdir)) for (const name of fs.readdirSync(fdir).sort()) {
    if (!name.endsWith('_layout_facts.json')) continue;
    const f = JSON.parse(fs.readFileSync(path.join(fdir, name), 'utf8'));
    const bad = checkFactsFile(f, `harness/design/areas/${name}`, ids);
    if (bad.length) throw new Error(`layout facts: ${bad[0]}`);
    facts.push(f);
  }
  // the tree species each drawn area's own profile names (its sheet): they may stand inside its outline
  const { speciesOf } = vegModel;
  const areaSpecies = {};
  for (const a of areas) {
    const pf = path.join(dir, 'profiles', `${a.id}.json`);
    if (!fs.existsSync(pf)) continue;
    const p = JSON.parse(fs.readFileSync(pf, 'utf8'));
    const arch = JSON.parse(fs.readFileSync(path.join(dir, 'archetypes', `${p.archetype}.json`), 'utf8'));
    const named = (p.greenery?.species ?? arch.greenery?.species ?? []).map((n) => speciesOf(String(n))).filter(Boolean);
    // an area that names no tree species of its own is planted with the common Delhi street mix
    areaSpecies[a.id] = named.length > 1 || (named.length === 1 && named[0] !== 'neem') ? named : vegModel.DELHI_MIX;
  }
  const areasAt = (x, z) => areas.filter((a) => a.rings.some((poly) => inRing(x, z, poly[0]) && !poly.slice(1).some((h) => inRing(x, z, h)))).map((a) => a.id);
  return { field, facts, inArea, areaSpecies, areasAt };
}

/**
 * The plot pass's zone recipe: takes out of the plan every prop and wall of a kind that every building set with a
 * weight at its place never has. Returns the counts, or null without a zone map.
 */
export function dropByZone(root, plan, off) {
  const z = readZoning(root);
  if (!z) return null;
  const never = (kind, x, zz) => {
    const sets = z.field.setsAt(x - off[0], zz - off[1]);
    return sets.length > 0 && sets.every((s) => (z.field.map.sets[s]?.never ?? []).includes(kind));
  };
  const byKind = {};
  const count = (k) => { byKind[k] = (byKind[k] ?? 0) + 1; };
  const props = plan.props.filter((p) => { const no = never(p.k, p.x, p.z); if (no) count(p.k); return !no; });
  const walls = plan.walls.filter((w) => { const m = w.pts[Math.floor(w.pts.length / 2)]; const no = !!m && never(w.k, m[0], m[1]); if (no) count(w.k); return !no; });
  const out = { props: plan.props.length - props.length, walls: plan.walls.length - walls.length, byKind };
  plan.props = props;
  plan.walls = walls;
  return out;
}

function write(root, record, doc) {
  const dir = path.join(root, 'harness', 'reports', 'map', 'zoning');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `fit_${record.part}.json`), JSON.stringify({ _doc: doc, ...record }, null, 1) + '\n');
  return record;
}

/** The plot pass: every prop and every wall run (at its middle point) against the prop recipe of its zone. */
export function plotZoneFit(root, stage, plan, off) {
  const z = readZoning(root);
  if (!z) return null;
  const props = plan.props.map((p) => ({ kind: p.k, x: p.x - off[0], z: p.z - off[1] }));
  for (const w of plan.walls) {
    const m = w.pts[Math.floor(w.pts.length / 2)];
    if (m) props.push({ kind: w.k, x: m[0] - off[0], z: m[1] - off[1] });
  }
  const fit = propFit(props, z.field);
  const fb = factBreaches(z.facts, { props }, z.inArea);
  return write(root, fitRecord('props', stage, fit, { files: z.facts.length, ...fb }), 'The zone-fit check of the plot pass (P2-121, tools/bake/areas/zonefit.ts): every plot piece (props, and walls at their middle point) against the prop recipe of the building set of its zone (the `never` lists of harness/data/districts.json bible) and the layout studies\' facts on props. x, z are block metres.');
}

/** The vegetation pass: every tree against the planting of its zone. `species`: the ids in index order. */
export function plantZoneFit(root, stage, trees, species, off) {
  const z = readZoning(root);
  if (!z) return null;
  // a tree the map names by species is a real tree and is not held to the zone's planting
  const plants = trees.filter((t) => !t.tagged).map((t) => ({ species: species[t.s], x: t.x - off[0], z: t.z - off[1] }));
  const fit = plantFit(plants, z.field, (x, zz) => z.areasAt(x, zz).flatMap((id) => z.areaSpecies[id] ?? []), 15);
  const fb = factBreaches(z.facts, { plants }, z.inArea);
  return write(root, fitRecord('plants', stage, fit, { files: z.facts.length, ...fb }), 'The zone-fit check of the vegetation pass (P2-121, tools/bake/areas/zonefit.ts): every tree against the planting list of the building set of its zone (harness/data/districts.json bible) and the layout studies\' facts on trees. x, z are block metres.');
}

export const fitLine = (r) => `zone fit: ${r.checked} ${r.part} checked against their zone, ${r.failures} do not belong${r.failures ? ` (${r.list.slice(0, 3).map((f) => f.what).join('; ')})` : ''}; layout study facts: ${r.facts.checked} checked, ${r.facts.failures} broken`;

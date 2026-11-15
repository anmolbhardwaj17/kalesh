// Reality match shots (P2-069): where each sweep object stands in the pilot and the camera poses that shoot it.
// harness/data/reality_sweep.json names the objects (a catalog id, how to find one in the baked data or a fixed spot,
// its size); `locate` finds a real instance in the tile folder, `views` makes the poses:
//   alone (tight framing of the object where it stands, the game's own materials and light): front, q3 (three quarter),
//   close (a detail at 1 to 2 m);
//   context at player height (eye 1.7 m over the ground): d2, d15, d60 (metres from the object).
// Day takes all six, night q3, d2, d15 and d60. The scenario script harness/verify/scripts/reality_shots.js reads the
// jobs file (harness/data/reality_jobs.json) and shoots <id>__<view>[_night].png. Pure except locate's file reads.
import fs from 'node:fs';
import path from 'node:path';
import { areaLookup } from './catalog.mjs';

export const DAY_VIEWS = ['front', 'q3', 'close', 'd2', 'd15', 'd60'];
export const NIGHT_VIEWS = ['q3', 'd2', 'd15', 'd60'];
const r2 = (v) => Math.round(v * 100) / 100;
const rot = ([x, z], deg) => { const a = (deg * Math.PI) / 180; return [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)]; };
const norm = ([x, z]) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };

/** Camera poses for one located object: {at [x, y, z] (ground under it), facing [nx, nz] (its front, horizontal),
 * size [w, h], ctx: 'front' (context views out along the front) | 'along' (facade objects: the context camera stands
 * `out` metres off the wall and d metres along the street), look (target height over the ground, default h / 2),
 * eye (alone view height over the ground, default look)}. Returns {view: {pos, target}} and the player's spot. */
export function views(o) {
  const [x, y, z] = o.at;
  const f = norm(o.facing || [0, 1]);
  const [w, h] = o.size || [1, 1];
  const look = o.look ?? h * 0.5;
  const eye = o.eye ?? Math.max(1.2, look);
  const T = [x, y + look, z];
  const fit = Math.max(w, h) * 1.15 + 0.9;
  const out = {};
  const at = (dir, d, hgt) => [r2(x + dir[0] * d), r2(y + hgt), r2(z + dir[1] * d)];
  out.front = { pos: at(f, fit, eye), target: T.map(r2) };
  out.q3 = { pos: at(rot(f, 40), fit * 1.05, eye + Math.min(1.5, h * 0.2)), target: T.map(r2) };
  const cd = o.close ?? Math.min(w * 0.5 + 1.0, Math.max(w, h) * 0.5 + 0.8);
  const closeT = [x, y + (o.closeLook ?? look), z];
  out.close = { pos: at(rot(f, -20), cd, o.closeEye ?? Math.min(eye, 1.7)), target: closeT.map(r2) };
  const tangent = [f[1], -f[0]];
  for (const d of [2, 15, 60]) {
    let p;
    if (o.ctx === 'along') {
      const off = o.out ?? 3;
      p = [x + f[0] * off + tangent[0] * d, y + 1.7, z + f[1] * off + tangent[1] * d];
    } else {
      const dir = rot(f, 25);
      p = [x + dir[0] * (d + w * 0.5), y + 1.7, z + dir[1] * (d + w * 0.5)];
    }
    out[`d${d}`] = { pos: p.map(r2), target: T.map(r2) };
  }
  // the player waits out of every frame: behind the 60 m camera (context along a street: past it, on the street)
  const far = out.d60.pos;
  const back = o.ctx === 'along' ? [x + f[0] * (o.out ?? 3) + tangent[0] * 75, z + f[1] * (o.out ?? 3) + tangent[1] * 75] : [far[0] + (far[0] - x) * 0.25, far[2] + (far[2] - z) * 0.25];
  return { views: out, player: [r2(back[0]), r2(y + 0.5), r2(back[1])] };
}

/** The facing of a plot prop from its yaw (Godot: -Z forward turned by yaw about +Y). */
export const yawFacing = (yaw) => [-Math.sin(yaw), -Math.cos(yaw)];

/** Finds the instance a sweep item asks for in the tile folder. spec.from: 'plots' (kind, wall), 'veg' (tree or
 * bush), 'infra' (v, part), or a fixed `at` + `facing`. `area` prefers an instance in that area; `pick` takes the
 * n-th match (default 0). Returns {at, facing} or null. */
export function locate(spec, { tiles, root }) {
  if (spec.at) return { at: spec.at, facing: spec.facing || [0, 1] };
  const index = JSON.parse(fs.readFileSync(path.join(tiles, 'index.json'), 'utf8'));
  const origin = Object.fromEntries(index.tiles.map((t) => [t.id, t.origin]));
  const geo = JSON.parse(fs.readFileSync(path.join(root, 'harness', 'data', 'areas', 'areas.geojson'), 'utf8'));
  const areaAt = areaLookup(geo.features, index.offset || [0, 0]);
  const hits = [];
  if (spec.from === 'plots') {
    for (const f of fs.readdirSync(path.join(tiles, 'plots')).sort()) {
      const tid = f.replace(/\.json$/, '');
      const o = origin[tid];
      if (!o) continue;
      const j = JSON.parse(fs.readFileSync(path.join(tiles, 'plots', f), 'utf8'));
      if (spec.wall) {
        for (const w of j.w || []) if (w[0] === spec.wall && w[1].length >= 6) {
          const p = w[1];
          const a = [o[0] + p[0], o[1] + p[1], o[2] + p[2]];
          const b = [o[0] + p[3], o[1] + p[4], o[2] + p[5]];
          const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
          if (len < (spec.minLen ?? 4)) continue;
          const t = Math.min(0.5, 3 / len);
          const mid = [a[0] + (b[0] - a[0]) * t, a[1], a[2] + (b[2] - a[2]) * t];
          hits.push({ at: mid.map(r2), facing: norm([-(b[2] - a[2]), b[0] - a[0]]), area: areaAt(mid[0], mid[2]) });
        }
      } else {
        for (const p of j.p || []) if (p[0] === spec.kind) {
          const at = [o[0] + p[1], o[1] + p[2], o[2] + p[3]];
          hits.push({ at: at.map(r2), facing: yawFacing(p[4]).map(r2), area: areaAt(at[0], at[2]) });
        }
      }
    }
  } else if (spec.from === 'veg') {
    const vi = JSON.parse(fs.readFileSync(path.join(root, 'game', 'data', 'vegetation', 'index.json'), 'utf8'));
    const list = spec.tree ? vi.species : vi.bushes;
    const k = list.findIndex((s) => s.id === (spec.tree || spec.bush));
    const sz = vi.size || 250;
    for (const tid of Object.keys(vi.tiles).sort()) {
      const j = JSON.parse(fs.readFileSync(path.join(root, 'game', 'data', 'vegetation', `${tid}.json`), 'utf8'));
      const [tx, tz] = tid.split('_').map(Number);
      const oy = origin[tid]?.[1] ?? 0;
      for (const t of (spec.tree ? j.t : j.b) || []) if (t[0] === k) {
        const at = [tx * sz + t[1], oy + t[2], tz * sz + t[3]];
        hits.push({ at: at.map(r2), facing: yawFacing(t[4] || 0).map(r2), area: areaAt(at[0], at[2]) });
      }
    }
  } else if (spec.from === 'infra') {
    const inf = JSON.parse(fs.readFileSync(path.join(tiles, 'infra.json'), 'utf8'));
    for (const id of Object.keys(inf.tiles).sort()) for (const r of inf.tiles[id][spec.part] || []) {
      if (r.v !== spec.v) continue;
      if (spec.part === 'fobs' && Array.isArray(r.p) && r.p.length >= 4) {
        // a foot over bridge deck: the middle of its span, seen along the road it crosses; ground from its nearest pier
        const m = [(r.p[0] + r.p[2]) / 2, (r.p[1] + r.p[3]) / 2];
        let ground = r.h - 6.5;
        let best = 1e9;
        for (const q of inf.tiles[id].piers || []) if (q.v === r.v && q.y0 !== undefined) { const d = Math.hypot(q.x - m[0], q.z - m[1]); if (d < best) { best = d; ground = q.y0; } }
        hits.push({ at: [r2(m[0]), r2(ground), r2(m[1])], facing: norm([r.p[3] - r.p[1], -(r.p[2] - r.p[0])]), area: areaAt(m[0], m[1]), deck: r.h });
        continue;
      }
      if (r.a && r.b) { const m = [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2]; hits.push({ at: [r2(m[0]), r2(r.y0 ?? 0), r2(m[1])], facing: norm(r.n || [0, 1]), area: areaAt(m[0], m[1]) }); continue; }
      if (r.x !== undefined) hits.push({ at: [r2(r.x), r2(r.y0 ?? r.y ?? 0), r2(r.z)], facing: norm([r.dz ?? 0, -(r.dx ?? 1)]), area: areaAt(r.x, r.z), deck: r.y1 });
    }
  }
  if (!hits.length) return null;
  const inArea = spec.area ? hits.filter((h) => h.area === spec.area) : hits;
  const list = inArea.length ? inArea : hits;
  return list[Math.min(spec.pick ?? 0, list.length - 1)];
}

/** Builds the jobs file from the sweep list: one job per object with its poses (day and night views). */
export function buildJobs(sweep, ctx) {
  const jobs = [];
  const missing = [];
  for (const s of sweep.objects) {
    const loc = locate(s, ctx);
    if (!loc) { missing.push(s.id); continue; }
    const size = s.size || [1, 1];
    // turn: degrees to turn the found facing (a prop whose yaw faces the wall it stands against)
    const facing = s.facing || (s.turn ? rot(loc.facing, s.turn) : loc.facing);
    const v = views({ ...s, at: s.lift ? [loc.at[0], loc.at[1] + s.lift, loc.at[2]] : loc.at, facing, size, look: s.look ?? (loc.deck && s.deckLook ? (loc.deck - loc.at[1]) * 0.8 : undefined) });
    jobs.push({ id: s.id, at: loc.at, area: loc.area ?? s.area ?? null, player: v.player, views: v.views });
  }
  return { jobs, missing };
}

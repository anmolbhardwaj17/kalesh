// Routing over the baked pilot graph plus the design edges of world.mjs, for either layout.
// Gives road km and minutes for auto, scooter and car at the average speeds in world.mjs.
// Needs data/pilot_centre/graph_repaired.json (local). One-way rules are ignored (noted in the docs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { A, EDGES, VIRTUAL, SPEED, vpos } from './world.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const dataRoot = fs.existsSync(path.join(root, 'data/pilot_centre')) ? root : path.resolve(root, '../..');
let G = null;
function loadPilot() {
  if (G) return G;
  const g = JSON.parse(fs.readFileSync(path.join(dataRoot, 'data/pilot_centre/graph_repaired.json'), 'utf8'));
  const idx = new Map();
  const nodes = [];
  const edges = [];
  const nid = (id, x, y) => { if (!idx.has(id)) { idx.set(id, nodes.length); nodes.push([x, y]); } return idx.get(id); };
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  for (const e of g.edges) {
    const c = e.road?.cls;
    if (e.access?.motor_vehicle === 'no' || c === 'pedestrian' || c === 'road') continue;
    const tun = (e.pieces || []).some((p) => p.tunnel);
    if (c === 'service' && !tun) continue;
    let kind = 'lane';
    if (c === 'trunk' || c === 'primary' || /Flyover|Tunnel|^Vikas Marg$/.test(e.name || '') || (c === 'service' && tun)) kind = 'fast';
    else if (c === 'secondary') kind = 'city';
    else if (c === 'tertiary' || c === 'unclassified') kind = 'street';
    const a = byId.get(e.a), b = byId.get(e.b);
    if (!a || !b) continue;
    const ia = nid(e.a, a.x / 1000, -a.z / 1000), ib = nid(e.b, b.x / 1000, -b.z / 1000);
    edges.push({ a: ia, b: ib, km: e.len / 1000, kind, name: e.name || '', pts: e.pts.map((p) => [p.x / 1000, -p.z / 1000]), major: kind !== 'lane' });
  }
  const outline = g.outline.map((p) => [p.x / 1000, -p.z / 1000]);
  G = { nodes, edges, outline };
  return G;
}
function inside(pt, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

export function buildRouter(layout = 'new') {
  const P = loadPilot();
  const nodes = P.nodes.map((n) => n.slice());
  const adj = nodes.map(() => []);
  const majorNode = new Uint8Array(nodes.length);
  for (const e of P.edges) {
    adj[e.a].push({ to: e.b, km: e.km, kind: e.kind, name: e.name, pts: e.pts });
    adj[e.b].push({ to: e.a, km: e.km, kind: e.kind, name: e.name, pts: e.pts.slice().reverse() });
    if (e.major) { majorNode[e.a] = 1; majorNode[e.b] = 1; }
  }
  const pilotCount = nodes.length;
  const snap = (pt, majorOnly) => {
    let best = -1, bd = 1e9;
    for (let i = 0; i < pilotCount; i++) {
      if (majorOnly && !majorNode[i]) continue;
      const d = Math.hypot(nodes[i][0] - pt[0], nodes[i][1] - pt[1]);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  };
  const named = new Map();
  const resolve = (id) => {
    if (named.has(id)) return named.get(id);
    let n;
    if (id.startsWith('P:')) { n = snap(id.slice(2).split(',').map(Number), true); }
    else {
      const real = VIRTUAL[id] ? null : [A[id][0], A[id][1]];
      if (real && A[id][2] === 'core' && inside(real, P.outline)) n = snap(real, false);
      else { n = nodes.length; nodes.push(vpos(id, layout)); adj.push([]); }
    }
    named.set(id, n);
    return n;
  };
  for (const [a, b, kind, wig, name] of EDGES) {
    const ia = resolve(a), ib = resolve(b);
    const pa = nodes[ia], pb = nodes[ib];
    const km = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) * wig;
    adj[ia].push({ to: ib, km, kind, name, pts: [pa, pb] });
    adj[ib].push({ to: ia, km, kind, name, pts: [pb, pa] });
  }
  for (const id of Object.keys(A)) resolve(id);

  function route(from, to, vehicle = 'car', opts = {}) {
    const s = resolve(from), t = resolve(to);
    const n = nodes.length;
    const dist = new Float64Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const prevE = new Array(n);
    dist[s] = 0;
    const heap = [[0, s]];
    const push = (x) => { heap.push(x); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    while (heap.length) {
      const [d, u] = pop();
      if (d > dist[u]) continue;
      if (u === t) break;
      for (const e of adj[u]) {
        if (opts.avoid && opts.avoid.test(e.name)) continue;
        if (opts.noLanes && e.kind === 'lane') continue;
        const w = (e.km / SPEED[e.kind][vehicle]) * 60;
        if (d + w < dist[e.to]) { dist[e.to] = d + w; prev[e.to] = u; prevE[e.to] = e; push([d + w, e.to]); }
      }
    }
    if (!isFinite(dist[t])) return null;
    let km = 0; const line = []; const names = []; const kinds = {};
    for (let u = t; u !== s; u = prev[u]) {
      const e = prevE[u]; km += e.km; kinds[e.kind] = (kinds[e.kind] || 0) + e.km;
      line.unshift(...e.pts.slice().reverse().reverse());
      if (e.name && names[0] !== e.name) names.unshift(e.name);
    }
    // rebuild the line in travel order
    const path2 = []; const order = [];
    for (let u = t; u !== s; u = prev[u]) order.unshift(prevE[u]);
    for (const e of order) for (const p of e.pts) path2.push(p);
    return { km, min: dist[t], line: path2, names: names.filter((x, i, a) => i === 0 || a[i - 1] !== x), kinds };
  }
  return { route, nodes, resolve };
}

if (process.argv[1] && process.argv[1].endsWith('route.mjs')) {
  for (const layout of ['old', 'new']) {
    const R = buildRouter(layout);
    const show = (a, b) => {
      const r = ['auto', 'scooter', 'car'].map((v) => R.route(a, b, v));
      console.log(layout, a.padEnd(10), b.padEnd(10), r.map((x) => (x ? x.km.toFixed(1) + ' km ' + x.min.toFixed(1) + ' min' : 'none')).join(' | '), (r[2]?.names || []).slice(0, 9).join(' > '));
    };
    show('isbt', 'hub'); show('home', 'hub'); show('home', 'cp_stand'); show('home', 'ito'); show('cp_stand', 'ndls'); show('cc_stand', 'ndls');
    show('cp_stand', 't3'); show('cp_stand', 'aiims'); show('isbt', 'skk'); show('dk', 't3'); show('qutub', 'hub'); show('hkv', 'qutub'); show('cp_stand', 'ito'); show('cp_stand', 'redfort');
  }
}

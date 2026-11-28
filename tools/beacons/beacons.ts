// Aviation obstruction lamps (P2-442): the tall structures of the baked city and the lamp points on their roofs. Pure:
// build.ts reads the tiles and writes game/data/beacons.json, game/render/beacons.gd draws the lamps at night.
// A body is a joined part of a tile's `building` mesh (the shells, flat shaded: faces share positions, not vertex
// indices, so the vertices are joined by position). Owner 2026-11-28 ("red beacons on all buildings top will make it
// look off ... on certain buildings or monuments, skyscrapers"): only a body that stands MIN_HEIGHT_M or more over its
// foot AND is the tallest within ALONE_M (a twin within TWIN_M of its height keeps its lamp too) gets lamps, and only
// one or two: on the two farthest corners of its roof (the convex hull of its top vertices) when the roof is wider
// than WIDE_M, else one over its middle. Bodies within GROUP_M of each other are one site: their lamps blink in step.
// (The first cut, every body over 45 m with a lamp on each corner, put 2,320 lamps in 210 sites on the pilot.)

export const MIN_HEIGHT_M = 60;
export const ALONE_M = 500;
export const TWIN_M = 0.5;
export const WIDE_M = 25;
export const SPACING_M = 45;
export const GROUP_M = 60;
/** The top vertices: within this of the body's highest point (m). */
export const TOP_BAND_M = 0.8;
/** A lamp sits this far in from the roof's outline and up from its top (m). */
export const INSET_M = 0.3;
export const LIFT_M = 0.25;
/** Hull simplification: an edge shorter than this is merged, a turn flatter than this (degrees) is dropped. */
export const MIN_EDGE_M = 4;
export const MIN_TURN_DEG = 20;
export const MAX_CORNERS = 8;

export type P2 = [number, number];
export interface Body { lo: number; hi: number; top: P2[] }
export interface Site { id: string; kind: string; h: number; c: P2; mode: 'blink' | 'steady'; phase: number; lamps: [number, number, number][] }

/** The joined bodies of one mesh: vertices at one position (to 5 cm) are one, faces join their vertices. */
export function bodies(pos: Float32Array, idx: Uint32Array): Body[] {
  const n = pos.length / 3;
  const par = new Int32Array(n);
  for (let i = 0; i < n; i++) par[i] = i;
  const find = (x: number): number => {
    while (par[x] !== x) {
      par[x] = par[par[x] as number] as number;
      x = par[x] as number;
    }
    return x;
  };
  const join = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) par[rb] = ra;
  };
  const at = new Map<string, number>();
  for (let v = 0; v < n; v++) {
    const k = `${Math.round((pos[v * 3] as number) * 20)},${Math.round((pos[v * 3 + 1] as number) * 20)},${Math.round((pos[v * 3 + 2] as number) * 20)}`;
    const o = at.get(k);
    if (o === undefined) at.set(k, v);
    else join(o, v);
  }
  for (let i = 0; i + 2 < idx.length; i += 3) {
    join(idx[i] as number, idx[i + 1] as number);
    join(idx[i] as number, idx[i + 2] as number);
  }
  const groups = new Map<number, number[]>();
  for (let v = 0; v < n; v++) {
    const r = find(v);
    const g = groups.get(r);
    if (g) g.push(v);
    else groups.set(r, [v]);
  }
  const out: Body[] = [];
  for (const vs of groups.values()) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of vs) {
      const y = pos[v * 3 + 1] as number;
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
    const top: P2[] = [];
    for (const v of vs) if ((pos[v * 3 + 1] as number) >= hi - TOP_BAND_M) top.push([pos[v * 3] as number, pos[v * 3 + 2] as number]);
    out.push({ lo, hi, top });
  }
  return out;
}

/** The convex hull, counter-clockwise in x and z (Andrew's monotone chain). */
export function hull(pts: readonly P2[]): P2[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: P2, a: P2, b: P2): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: P2[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2] as P2, lower[lower.length - 1] as P2, q) <= 1e-9) lower.pop();
    lower.push(q);
  }
  const upper: P2[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i] as P2;
    while (upper.length >= 2 && cross(upper[upper.length - 2] as P2, upper[upper.length - 1] as P2, q) <= 1e-9) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

const turn = (a: P2, b: P2, c: P2): number => {
  const u = [b[0] - a[0], b[1] - a[1]];
  const w = [c[0] - b[0], c[1] - b[1]];
  const lu = Math.hypot(u[0] as number, u[1] as number);
  const lw = Math.hypot(w[0] as number, w[1] as number);
  if (lu < 1e-6 || lw < 1e-6) return 0;
  const cos = ((u[0] as number) * (w[0] as number) + (u[1] as number) * (w[1] as number)) / (lu * lw);
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
};

/** The roof's corners: the hull without near-straight corners and short edges, at most MAX_CORNERS (the sharpest). */
export function corners(h: readonly P2[]): P2[] {
  let c = [...h];
  for (let pass = 0; pass < 4 && c.length > 3; pass++) {
    const keep: P2[] = [];
    for (let i = 0; i < c.length; i++) {
      const a = (keep.length ? keep[keep.length - 1] : c[(i + c.length - 1) % c.length]) as P2;
      const b = c[i] as P2;
      const d = c[(i + 1) % c.length] as P2;
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < MIN_EDGE_M || turn(a, b, d) < MIN_TURN_DEG) continue;
      keep.push(b);
    }
    if (keep.length < 3) break;
    c = keep;
  }
  if (c.length > MAX_CORNERS) {
    const sharp = c.map((b, i) => ({ i, t: turn(c[(i + c.length - 1) % c.length] as P2, b, c[(i + 1) % c.length] as P2) }));
    const pick = new Set(sharp.sort((x, y) => y.t - x.t).slice(0, MAX_CORNERS).map((s) => s.i));
    c = c.filter((_, i) => pick.has(i));
  }
  return c;
}

/** The lamp points of a roof outline at height y: each corner, and along an edge every SPACING_M or less, inset. */
export function lamps(c: readonly P2[], y: number): [number, number, number][] {
  if (!c.length) return [];
  let cx = 0;
  let cz = 0;
  for (const q of c) {
    cx += q[0];
    cz += q[1];
  }
  cx /= c.length;
  cz /= c.length;
  const inset = (q: P2): [number, number, number] => {
    const d = Math.hypot(cx - q[0], cz - q[1]);
    const k = d > INSET_M * 2 ? INSET_M / d : 0;
    return [r2(q[0] + (cx - q[0]) * k), r2(y + LIFT_M), r2(q[1] + (cz - q[1]) * k)];
  };
  const out: [number, number, number][] = [];
  for (let i = 0; i < c.length; i++) {
    const a = c[i] as P2;
    out.push(inset(a));
    if (c.length < 2) break;
    const b = c[(i + 1) % c.length] as P2;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.ceil(len / SPACING_M) - 1;
    for (let k = 1; k <= n; k++) {
      const t = k / (n + 1);
      out.push(inset([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]));
    }
  }
  return out;
}

/** One or two lamps on a roof outline at height y: its two farthest corners when wider than WIDE_M, else its middle. */
export function fewLamps(c: readonly P2[], y: number): [number, number, number][] {
  if (!c.length) return [];
  let best = [0, 0, -1];
  for (let i = 0; i < c.length; i++)
    for (let j = i + 1; j < c.length; j++) {
      const d = Math.hypot((c[i] as P2)[0] - (c[j] as P2)[0], (c[i] as P2)[1] - (c[j] as P2)[1]);
      if (d > (best[2] as number)) best = [i, j, d];
    }
  const all = lamps(c, y);
  // lamps() lists the corners first in order when no edge is long; find each picked corner's inset lamp by position
  const near = (q: P2): [number, number, number] => all.reduce((a, b) => (Math.hypot(b[0] - q[0], b[2] - q[1]) < Math.hypot(a[0] - q[0], a[2] - q[1]) ? b : a));
  if ((best[2] as number) > WIDE_M) return [near(c[best[0] as number] as P2), near(c[best[1] as number] as P2)];
  let cx = 0;
  let cz = 0;
  for (const q of c) {
    cx += q[0];
    cz += q[1];
  }
  return [[r2(cx / c.length), r2(y + LIFT_M), r2(cz / c.length)]];
}

/** The bodies that stand out: MIN_HEIGHT_M or more and no body within ALONE_M taller by more than TWIN_M. */
export function standouts<T extends { c: P2; h: number }>(list: readonly T[]): T[] {
  return list.filter((a) => a.h >= MIN_HEIGHT_M && !list.some((b) => b !== a && b.h > a.h + TWIN_M && Math.hypot(b.c[0] - a.c[0], b.c[1] - a.c[1]) <= ALONE_M));
}

const r2 = (v: number): number => Math.round(v * 100) / 100;

/** A stable 0..1 hash of a point (the site's blink phase and its steady or blink choice). */
export function hash01(x: number, z: number, salt = 0): number {
  const s = Math.sin(x * 12.9898 + z * 78.233 + salt * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

/** The tall bodies as sites: bodies within GROUP_M are one site (their lamps in step). `tall` [{c, h, lamps}]. */
export function sites(tall: { c: P2; h: number; lamps: [number, number, number][] }[], kind = 'tower', steadyShare = 0.35): Site[] {
  const par = tall.map((_, i) => i);
  const find = (x: number): number => (par[x] === x ? x : (par[x] = find(par[x] as number)));
  for (let i = 0; i < tall.length; i++)
    for (let j = i + 1; j < tall.length; j++) {
      const a = (tall[i] as { c: P2 }).c;
      const b = (tall[j] as { c: P2 }).c;
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= GROUP_M) par[find(j)] = find(i);
    }
  const groups = new Map<number, number[]>();
  tall.forEach((_, i) => {
    const r = find(i);
    groups.set(r, [...(groups.get(r) ?? []), i]);
  });
  const out: Site[] = [];
  for (const g of groups.values()) {
    let cx = 0;
    let cz = 0;
    let h = 0;
    const ls: [number, number, number][] = [];
    for (const i of g) {
      const t = tall[i] as { c: P2; h: number; lamps: [number, number, number][] };
      cx += t.c[0];
      cz += t.c[1];
      h = Math.max(h, t.h);
      ls.push(...t.lamps);
    }
    cx /= g.length;
    cz /= g.length;
    out.push({
      id: `${kind}_${Math.round(cx)}_${Math.round(cz)}`, kind, h: r2(h), c: [r2(cx), r2(cz)],
      mode: hash01(cx, cz, 1) < steadyShare ? 'steady' : 'blink', phase: r2(hash01(cx, cz, 2)), lamps: ls,
    });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

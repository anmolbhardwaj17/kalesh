// The layout warp of the map design (P2-191, harness/design/map/roads/warp.json, made by
// harness/design/map/tools/roads_warp.mjs): where a real point lands in the game, and back. A triangle mesh with a
// real and a game position at every corner; a point keeps its barycentric position inside its triangle. Inside the
// pilot outline and the 3 km circle round India Gate every corner has the same real and game position, so the warp
// changes nothing there and is continuous at their edge. Positions in km from India Gate, x east, y north, as the
// design files; the callers turn them into block metres (x = km * 1000, z = -km * 1000). No mirror: both spaces
// have east +x and north +y. Pure.

export interface WarpFile {
  rule: { coreRadiusKm: number };
  points: { real: [number, number]; game: [number, number] }[];
  triangles: [number, number, number][];
}

type Tri = [[number, number], [number, number], [number, number]];

interface Space {
  T: Tri[];
  idx: Map<string, number[]>;
}

const CELL = 0.5;

function space(file: WarpFile, key: 'real' | 'game'): Space {
  const T = file.triangles.map((t) => t.map((i) => (file.points[i] as WarpFile['points'][number])[key]) as Tri);
  const idx = new Map<string, number[]>();
  T.forEach((t, k) => {
    const x0 = Math.floor(Math.min(t[0][0], t[1][0], t[2][0]) / CELL);
    const x1 = Math.floor(Math.max(t[0][0], t[1][0], t[2][0]) / CELL);
    const y0 = Math.floor(Math.min(t[0][1], t[1][1], t[2][1]) / CELL);
    const y1 = Math.floor(Math.max(t[0][1], t[1][1], t[2][1]) / CELL);
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        const k2 = `${x}_${y}`;
        const list = idx.get(k2);
        if (list) list.push(k);
        else idx.set(k2, [k]);
      }
    }
  });
  return { T, idx };
}

function bary(p: readonly [number, number], t: Tri): [number, number, number] {
  const [a, b, c] = t;
  const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
  const u = ((b[1] - c[1]) * (p[0] - c[0]) + (c[0] - b[0]) * (p[1] - c[1])) / d;
  const v = ((c[1] - a[1]) * (p[0] - c[0]) + (a[0] - c[0]) * (p[1] - c[1])) / d;
  return [u, v, 1 - u - v];
}

function through(p: readonly [number, number], from: Space, to: Space): [number, number] | null {
  const list = from.idx.get(`${Math.floor(p[0] / CELL)}_${Math.floor(p[1] / CELL)}`);
  if (!list) return null;
  let best: { k: number; w: [number, number, number] } | null = null;
  let bw = -1e9;
  for (const k of list) {
    const w = bary(p, from.T[k] as Tri);
    const m = Math.min(w[0], w[1], w[2]);
    if (m > bw) {
      bw = m;
      best = { k, w };
    }
    if (m >= 0) break;
  }
  if (!best || bw <= -1e-6) return null;
  const t = to.T[best.k] as Tri;
  const w = best.w;
  return [t[0][0] * w[0] + t[1][0] * w[1] + t[2][0] * w[2], t[0][1] * w[0] + t[1][1] * w[1] + t[2][1] * w[2]];
}

export interface Warp {
  /** Real km to game km; null outside the frame box of the warp. */
  realToGame(p: readonly [number, number]): [number, number] | null;
  /** Game km to real km; null outside the warped frame. */
  gameToReal(q: readonly [number, number]): [number, number] | null;
}

export function loadWarp(file: WarpFile): Warp {
  const real = space(file, 'real');
  const game = space(file, 'game');
  return {
    realToGame: (p) => through(p, real, game),
    gameToReal: (q) => through(q, game, real),
  };
}

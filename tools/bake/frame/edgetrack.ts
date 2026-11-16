// Where a barrier of the edge layer may stand (P2-193): a track gives, by metres from the listed place, the point
// and the way in there. Pure.
import type { P2 } from '../geom.ts';

/** The point and the way in at s metres along (null past the end). */
export type Track = (s: number) => { q: P2; dir: [number, number] } | null;

const unit = (x: number, z: number): [number, number] => {
  const l = Math.hypot(x, z) || 1;
  return [x / l, z / l];
};

/** Straight on from c along dir. */
export const ray = (c: P2, dir: [number, number]): Track => (s) => ({ q: { x: c.x + dir[0] * s, z: c.z + dir[1] * s }, dir });

/**
 * Along a line from its first point: a closure follows its arm round a bend (a straight ray left the arm there).
 * Past the line's end it runs straight on (an arm's first piece is often a mouth of 8 m: the street goes on as
 * the next piece).
 */
export const alongLine = (line: readonly P2[]): Track => (s) => {
  let left = s;
  let last: { a: P2; dir: [number, number] } | null = null;
  for (let k = 0; k + 1 < line.length; k++) {
    const a = line[k] as P2;
    const b = line[k + 1] as P2;
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    if (L < 1e-6) continue;
    const dir = unit(b.x - a.x, b.z - a.z);
    if (left <= L) return { q: { x: a.x + dir[0] * left, z: a.z + dir[1] * left }, dir };
    left -= L;
    last = { a: b, dir };
  }
  return last ? { q: { x: last.a.x + last.dir[0] * left, z: last.a.z + last.dir[1] * left }, dir: last.dir } : null;
};

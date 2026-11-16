// The ground of the map frame (P2-191): the one ground model (tools/bake/heights.ts oneGround) carried through the
// layout warp, so real ground lands where the warp puts it. The one ground rule runs once on the real GLO-30 window
// of the whole frame; the frame's own grid (25 m, on the world tile grid like the pilot's) takes, at every cell, the
// real model's height at the real point that lands there. Inside the pilot outline and the 3 km circle the warp
// changes nothing, so the frame ground there is the real model cell for cell: no step where the frame meets the
// pilot. Lookups are the one ground's own (bicubic). Pure.
import type { Box2, P2 } from '../geom.ts';
import { pointInRing, pointSegment } from '../geom.ts';
import { bicubicAt } from '../heights.ts';
import type { GroundModel } from '../heights.ts';
import type { Warp } from './warp.ts';

/**
 * `real` is the one ground on the real frame box in block metres (x east, z south of India Gate, true scale);
 * `box` the game box the frame ground covers, block metres; `align` the block's world offset (cells sit on the tile
 * grid). A game point outside the warp's frame keeps its own position (the clamped edge of the real model).
 */
export function warpedGround(real: GroundModel, warp: Warp, box: Box2, align: { x: number; z: number }): GroundModel & { outsideWarp: number } {
  const c = real.cell;
  const x0 = Math.floor((box.minX + align.x) / c) * c - align.x;
  const z0 = Math.floor((box.minZ + align.z) / c) * c - align.z;
  const cols = Math.ceil((box.maxX - x0) / c) + 1;
  const rows = Math.ceil((box.maxZ - z0) / c) + 1;
  const h = new Float32Array(cols * rows);
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  let outside = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = x0 + i * c;
      const z = z0 + j * c;
      // design km: x east, y north (z is south, so y = -z)
      const r = warp.gameToReal([x / 1000, -z / 1000]);
      if (!r) outside++;
      const v = r ? real.at(r[0] * 1000, -r[1] * 1000) : real.at(x, z);
      h[j * cols + i] = v;
      min = Math.min(min, v);
      max = Math.max(max, v);
      sum += v;
    }
  }
  const n = cols * rows;
  return {
    source: real.source, method: `${real.method}; carried through the layout warp onto a ${c} m grid in game space`, x0, z0, cell: c, cols, rows, h,
    at: bicubicAt(h, cols, rows, x0, z0, c), stats: { samples: n, dropped: real.stats.dropped, min, max, mean: sum / Math.max(1, n), holes: real.stats.holes }, outsideWarp: outside,
  };
}

/** The frame ground is the pilot's own ground up to this far outside the pilot outline (m)... */
export const PILOT_HOLD_M = 60;
/** ...and fades to the frame's own over this much more (m): the one ground on two windows differs by up to 0.2 m. */
export const PILOT_FADE_M = 300;

const smooth = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/**
 * The frame ground with the pilot's own ground model inside the pilot outline and in a band round it, fading out
 * (PILOT_HOLD_M, then PILOT_FADE_M). The pilot was baked on the one ground of its own window; the same rule on the
 * whole frame's window leaves out other cells near its edges and differs by up to 0.2 m, so without this a frame road
 * would step where it meets a pilot road. Inside the pilot and the 3 km circle the warp is the identity, so the
 * pilot's model is the real ground there. Both grids sit on the same 25 m lattice (the tile grid). Pure.
 */
export function holdPilotGround(frame: GroundModel, pilot: GroundModel, ring: readonly P2[]): GroundModel & { held: number } {
  const c = frame.cell;
  const h = new Float32Array(frame.h);
  const reach = PILOT_HOLD_M + PILOT_FADE_M;
  const minX = Math.min(...ring.map((p) => p.x)) - reach;
  const maxX = Math.max(...ring.map((p) => p.x)) + reach;
  const minZ = Math.min(...ring.map((p) => p.z)) - reach;
  const maxZ = Math.max(...ring.map((p) => p.z)) + reach;
  let held = 0;
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  for (let j = 0; j < frame.rows; j++) {
    const z = frame.z0 + j * c;
    for (let i = 0; i < frame.cols; i++) {
      const x = frame.x0 + i * c;
      const k = j * frame.cols + i;
      if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) {
        const p = { x, z };
        const d = pointInRing(p, ring as P2[]) ? 0 : ringDistance(p, ring);
        const w = 1 - smooth((d - PILOT_HOLD_M) / PILOT_FADE_M);
        if (w > 0) {
          h[k] = w * pilot.at(x, z) + (1 - w) * (frame.h[k] as number);
          held++;
        }
      }
      const v = h[k] as number;
      min = Math.min(min, v);
      max = Math.max(max, v);
      sum += v;
    }
  }
  return {
    ...frame, method: `${frame.method}; the pilot's own ground inside its outline and ${PILOT_HOLD_M} m round it, fading to the frame's over ${PILOT_FADE_M} m`, h,
    at: bicubicAt(h, frame.cols, frame.rows, frame.x0, frame.z0, c), stats: { ...frame.stats, min, max, mean: sum / Math.max(1, h.length) }, held,
  };
}

function ringDistance(p: P2, ring: readonly P2[]): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) best = Math.min(best, pointSegment(p, ring[i] as P2, ring[(i + 1) % ring.length] as P2).d);
  return best;
}

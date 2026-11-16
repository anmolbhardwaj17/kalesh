// The frame tile set (P2-191): the pilot's tiles and the frame's tiles as one folder. A tile only the pilot has is
// the pilot's file, byte for byte. A tile only the frame has is the frame's. A tile both have (the pilot outline
// runs through it) holds both: the pilot's meshes, colliders, lanes and pins as they are, and the frame's beside
// them, moved to the pilot tile's own origin height. Where a pilot road ends at the outline and a frame road goes on
// (a join), the lanes of the two name each other in `next`, so a route runs through. Pure.
import type { TileContent, TileLane } from '../tile/codec.ts';
import { snap } from '../tile/cutter.ts';
import { yieldGround } from './groundyield.ts';
import type { YieldResult } from './groundyield.ts';

/** Frame lane ids start with this: the pilot numbers its strips from 0 too ("s12.1"). */
export const FRAME_LANE_PREFIX = 'f';

/** A lane or path id of the frame lane graph as the frame tile set names it. */
export const frameLaneId = (id: string): string => (/^s\d/.test(id) ? `${FRAME_LANE_PREFIX}${id}` : id);

/** Renames the lane ids of frame lane pieces (id, of, next, back) so none is a pilot lane's id. */
export function renameFrameLanes<T extends Pick<TileLane, 'id' | 'of' | 'next' | 'back'>>(lanes: readonly T[]): T[] {
  return lanes.map((l) => ({ ...l, id: frameLaneId(l.id), of: frameLaneId(l.of), next: l.next.map(frameLaneId), ...(l.back ? { back: l.back.map(frameLaneId) } : {}) }));
}

/** A lane end point this close to another lane's start point is the same lane going on across a join (m). */
export const LINK_REACH_M = 1.2;

export interface MergeResult {
  content: TileContent;
  /** Lane links made across the pilot outline, as [from lane piece, to lane piece]. */
  links: [string, string][];
  /** The ground of each bake lowered under the road faces of the other (P2-192, groundyield.ts). */
  yielded: { pilotGround: YieldResult; frameGround: YieldResult };
}

/** The pilot tile and the frame tile of one grid cell as one tile, on the pilot tile's origin. */
export function mergeTiles(pilot: TileContent, frame: TileContent): MergeResult {
  if (pilot.tx !== frame.tx || pilot.tz !== frame.tz) throw new Error(`merge of two different tiles: ${pilot.tx}_${pilot.tz} and ${frame.tx}_${frame.tz}`);
  const dy = snap(frame.origin[1] - pilot.origin[1]);
  const liftY = (a: readonly number[]): number[] => a.map((v, i) => (i % 3 === 1 ? v + dy : v));
  const pilotLanes = (pilot.lanes ?? []).map((l) => ({ ...l, next: l.next.slice(), ...(l.back ? { back: l.back.slice() } : {}) }));
  const frameLanes = (frame.lanes ?? []).map((l) => ({ ...l, pts: liftY(l.pts), next: l.next.slice(), ...(l.back ? { back: l.back.slice() } : {}) }));
  const links = linkLanes(pilotLanes, frameLanes);
  // the pilot's ground and colliders are copied: the ground of each bake goes down under the other's roads (P2-192)
  const pilotMeshes = pilot.meshes.map((m) => (m.material === 'ground' ? { ...m, pos: m.pos.slice() } : m));
  const frameMeshes = frame.meshes.map((m) => ({ ...m, name: `frame_${m.name}`, pos: liftY(m.pos) }));
  const pilotColliders = pilot.colliders.map((c) => ({ name: c.name, faces: c.faces.slice() }));
  const frameColliders = frame.colliders.map((c) => ({ name: `frame_${c.name}`, faces: liftY(c.faces) }));
  const yielded = {
    pilotGround: yieldGround(pilotMeshes, pilotMeshes, frameMeshes, pilotColliders, pilot.size),
    frameGround: yieldGround(frameMeshes, frameMeshes, pilotMeshes, frameColliders, pilot.size),
  };
  const content: TileContent = {
    district: pilot.district, tx: pilot.tx, tz: pilot.tz, size: pilot.size, origin: pilot.origin,
    meshes: [...pilotMeshes, ...frameMeshes],
    colliders: [...pilotColliders, ...frameColliders],
    placements: pilot.placements,
    lanes: [...pilotLanes, ...frameLanes],
    pins: [...(pilot.pins ?? []), ...(frame.pins ?? []).map((p) => ({ ...p, pos: [p.pos[0], p.pos[1] + dy, p.pos[2]] as [number, number, number] }))],
    ...(pilot.margin !== undefined ? { margin: pilot.margin } : {}),
  };
  return { content, links, yielded };
}

const first = (l: TileLane): [number, number, number] => [l.pts[0] as number, l.pts[1] as number, l.pts[2] as number];
const last = (l: TileLane): [number, number, number] => [l.pts[l.pts.length - 3] as number, l.pts[l.pts.length - 2] as number, l.pts[l.pts.length - 1] as number];
const near = (a: readonly number[], b: readonly number[]): number => Math.hypot((a[0] as number) - (b[0] as number), (a[2] as number) - (b[2] as number));

/**
 * Links across the outline: a lane piece with nothing after it whose last point lies on the first point of a lane of
 * the other set (in plan, within LINK_REACH_M and half a metre of height) names it in `next`; a lane both ways names
 * it in `back` the same way at its near end. Only lanes (not junction paths) are linked.
 */
export function linkLanes(a: TileLane[], b: TileLane[]): [string, string][] {
  const links: [string, string][] = [];
  const pass = (from: TileLane[], to: TileLane[]): void => {
    for (const p of from) {
      if (p.kind !== 'lane') continue;
      if (p.next.length === 0) {
        const e = last(p);
        let best: TileLane | null = null;
        let bd = LINK_REACH_M;
        for (const q of to) {
          if (q.kind !== 'lane') continue;
          // the other lane starts here (one way), or is a lane both ways that ends here
          for (const [at, ok] of [[first(q), true], [last(q), q.back !== undefined && p.back !== undefined]] as [[number, number, number], boolean][]) {
            const d = near(e, at);
            if (ok && d < bd && Math.abs(e[1] - at[1]) < 0.5) {
              bd = d;
              best = q;
            }
          }
        }
        if (best) {
          p.next.push(best.id);
          links.push([p.id, best.id]);
        }
      }
      if (p.back !== undefined && p.back.length === 0) {
        const s = first(p);
        let best: TileLane | null = null;
        let bd = LINK_REACH_M;
        for (const q of to) {
          if (q.kind !== 'lane') continue;
          for (const [at, ok] of [[last(q), true], [first(q), q.back !== undefined]] as [[number, number, number], boolean][]) {
            const d = near(s, at);
            if (ok && d < bd && Math.abs(s[1] - at[1]) < 0.5) {
              bd = d;
              best = q;
            }
          }
        }
        if (best) {
          p.back.push(best.id);
          links.push([p.id, best.id]);
        }
      }
    }
  };
  pass(a, b);
  pass(b, a);
  return links;
}

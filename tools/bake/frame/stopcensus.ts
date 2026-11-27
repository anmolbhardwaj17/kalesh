// The stop line and zebra census of a baked tile set (P2-470): every junction arm the lane model says stops (the one
// stop rule, mesh/input.ts: a lane arrives and the arm has a stop line back from the cut or the junction has signals)
// against the marking surface the tiles carry. For each such arm the expected line is placed exactly as the mesh
// paints it (mesh/paint.ts paintStops: `back` metres from the strip end, across the arriving lanes), and the middle of
// every arriving driving lane on it must lie on a marking triangle of the tile the player sees there; an arm with a
// crossing (paintStops' rule: a crossing, a stop line 2.5 m or more back and a strip long enough) must carry its zebra
// (half of its bars or more on paint, half way between the line and the junction). Lane lines are not counted: road_b.gdshader draws them from the
// lane UV, so they are not geometry. Pure: the caller hands in the lane model and a reader of a tile's marking faces.
import { arrivingLanes, sectionAt, STOP_LINE_M } from '../mesh/paint.ts';
import type { LaneDef, Station, Strip } from '../roads/model.ts';

/** The parts of the lane model file (roads/laneout.ts LaneModelFile) the census reads. */
export interface CensusModel {
  strips: { id: string; edge?: string; cls: string; lanes: LaneDef[]; st: number[][] }[];
  junctions: { id: string; control: string; arms: { strip: number; end: 'start' | 'end'; stopBack: number; crossing: boolean }[] }[];
}

/** The marking triangles of one tile, world metres, flat: x0, z0, x1, z1, x2, z2 per triangle. Null: no such tile. */
export type MarkingReader = (tx: number, tz: number) => Float64Array | null;

export interface CensusArm {
  junction: string;
  arm: number;
  strip: string;
  cls: string;
  /** The composite set of the tile under the line (frame, framerim, rim, pilot). */
  set: string;
  /** A piece of the final road map (frame) or a road of the pilot stage's map data (pilot). */
  road: 'frame' | 'pilot';
  tile: string;
  x: number;
  z: number;
  /** Unit vector in plan along the arriving lanes toward the junction at the line. */
  dir: [number, number];
  lanes: number;
  lanesOnPaint: number;
  zebra: 'none' | 'present' | 'missing';
}

export interface StopCensus {
  armsThatStop: number;
  withStopLine: number;
  missing: number;
  zebrasExpected: number;
  zebrasPresent: number;
  zebrasMissing: number;
  /** The same counts per composite set. */
  bySet: Record<string, { armsThatStop: number; withStopLine: number; missing: number; zebrasExpected: number; zebrasMissing: number }>;
  /** Arms whose line or zebra is missing (all of them), then a sample of the good ones. */
  list: CensusArm[];
  /** Arms in pilot tiles: the pilot bake draws them, not this tile set; counted, not checked. */
  pilotArms: number;
  /**
   * Arms on roads of the pilot stage's map data outside the pilot tiles (in a rim tile: the pilot bake's paint, whose
   * lane model is not this one): counted apart, the counts above are the final road map's pieces only.
   */
  pilotRoads: { armsThatStop: number; withStopLine: number; missing: number; zebrasExpected: number; zebrasMissing: number };
}

/** A strip of the model file as the paint code reads it (heights are not needed: the census is in plan). */
export function stripOf(f: CensusModel['strips'][number]): Strip {
  const st = f.st.map((r) => ({ x: r[0], z: r[1], nx: r[2], nz: r[3], s: r[4], layer: r[5], bridge: r[6] === 1, h: 0, g: 0, b: r.slice(7), structure: 0, edgeRaise: 0 }) as Station);
  return { id: f.id, edge: '', kind: 'road', cls: f.cls, link: false, name: '', ways: [], lanes: f.lanes, st, hero: null };
}

const TOL = 0.05;

function onTriangle(tris: Float64Array, x: number, z: number): boolean {
  for (let i = 0; i + 5 < tris.length; i += 6) {
    const ax = tris[i] as number, az = tris[i + 1] as number, bx = tris[i + 2] as number, bz = tris[i + 3] as number, cx = tris[i + 4] as number, cz = tris[i + 5] as number;
    if (x < Math.min(ax, bx, cx) - TOL || x > Math.max(ax, bx, cx) + TOL || z < Math.min(az, bz, cz) - TOL || z > Math.max(az, bz, cz) + TOL) continue;
    const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz);
    const d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz);
    const d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az);
    const neg = d1 < -1e-9 || d2 < -1e-9 || d3 < -1e-9;
    const pos = d1 > 1e-9 || d2 > 1e-9 || d3 > 1e-9;
    if (!(neg && pos)) return true;
    // within TOL of an edge counts (a point on the seam of two tiles' clipped faces)
    const near = (px: number, pz: number, qx: number, qz: number): boolean => {
      const dx = qx - px, dz = qz - pz;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - px) * dx + (z - pz) * dz) / l2));
      return Math.hypot(x - (px + dx * t), z - (pz + dz * t)) <= TOL;
    };
    if (near(ax, az, bx, bz) || near(bx, bz, cx, cz) || near(cx, cz, ax, az)) return true;
  }
  return false;
}

/**
 * The census. `offset` turns block metres into world metres; `setOf` names the composite set of a world tile (frame,
 * framerim, rim, pilot; '' for none); `read` gives a tile's marking triangles; `tileM` is the tile size.
 */
export function stopCensus(model: CensusModel, offset: [number, number], setOf: (tx: number, tz: number) => string, read: MarkingReader, tileM = 250, keepGood = 20, framePiece: (edge: string) => boolean = () => true): StopCensus {
  const out: StopCensus = { armsThatStop: 0, withStopLine: 0, missing: 0, zebrasExpected: 0, zebrasPresent: 0, zebrasMissing: 0, bySet: {}, list: [], pilotArms: 0, pilotRoads: { armsThatStop: 0, withStopLine: 0, missing: 0, zebrasExpected: 0, zebrasMissing: 0 } };
  const strips = new Map<number, Strip>();
  const strip = (i: number): Strip => {
    let s = strips.get(i);
    if (!s) strips.set(i, (s = stripOf(model.strips[i] as CensusModel['strips'][number])));
    return s;
  };
  const onPaint = (wx: number, wz: number): boolean => {
    const tx = Math.floor(wx / tileM);
    const tz = Math.floor(wz / tileM);
    // a face belongs to one tile and may hang past its square (the tile margin): the eight neighbours too
    for (const [dx, dz] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const tris = read(tx + dx, tz + dz);
      if (tris && onTriangle(tris, wx, wz)) return true;
    }
    return false;
  };
  let good = 0;
  for (const j of model.junctions) {
    j.arms.forEach((arm, ai) => {
      const s = strip(arm.strip);
      const span = arrivingLanes(s, arm.end);
      if (!span || !(arm.stopBack > 0 || j.control === 'signals')) return;
      const length = Math.abs((s.st[s.st.length - 1] as Station).s - (s.st[0] as Station).s);
      const back = Math.min(arm.stopBack + STOP_LINE_M / 2, Math.max(STOP_LINE_M / 2, length - STOP_LINE_M / 2));
      const at = sectionAt(s, arm.end, back);
      const pts: [number, number][] = [];
      for (let k = span[0]; k <= span[1]; k++) {
        if ((s.lanes[k] as LaneDef).type !== 'drive') continue;
        const lat = ((at.b[k] as number) + (at.b[k + 1] as number)) / 2;
        pts.push([at.x + at.nx * lat + offset[0], at.z + at.nz * lat + offset[1]]);
      }
      if (!pts.length) return;
      const mid = pts[Math.floor(pts.length / 2)] as [number, number];
      const tx = Math.floor(mid[0] / tileM);
      const tz = Math.floor(mid[1] / tileM);
      const set = setOf(tx, tz) || 'none';
      if (set === 'pilot') {
        out.pilotArms++;
        return;
      }
      const lanesOnPaint = pts.filter(([x, z]) => onPaint(x, z)).length;
      let zebra: CensusArm['zebra'] = 'none';
      if (arm.crossing && arm.stopBack >= 2.5 && length >= arm.stopBack + 1) {
        // the bars of paintStops: lateral from the first driving lane's left border - 0.4, 0.5 m wide every 1 m, between
        // 0.5 m and stopBack - 0.6 m from the strip end; their middles. Present when half of them or more lie on paint
        // (a rim tile clips the frame faces at the pilot ground, which may cut a bar)
        const drive = s.lanes.map((l, k) => (l.type === 'drive' ? k : -1)).filter((k) => k >= 0);
        const zs = sectionAt(s, arm.end, (0.5 + arm.stopBack - 0.6) / 2);
        const left = zs.b[drive[0] as number] as number;
        const right = zs.b[(drive[drive.length - 1] as number) + 1] as number;
        let bars = 0;
        let on = 0;
        for (let lat = left - 0.4; lat - 0.5 > right + 0.3; lat -= 1) {
          bars++;
          if (onPaint(zs.x + zs.nx * (lat - 0.25) + offset[0], zs.z + zs.nz * (lat - 0.25) + offset[1])) on++;
        }
        if (bars > 0) zebra = on * 2 >= bars ? 'present' : 'missing';
      }
      const ok = lanesOnPaint === pts.length;
      const p0 = sectionAt(s, arm.end, back + 1);
      const p1 = sectionAt(s, arm.end, Math.max(0, back - 1));
      const dl = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1;
      const dir: [number, number] = [Math.round(((p1.x - p0.x) / dl) * 1000) / 1000, Math.round(((p1.z - p0.z) / dl) * 1000) / 1000];
      const road: CensusArm['road'] = framePiece((model.strips[arm.strip] as CensusModel['strips'][number]).edge ?? '') ? 'frame' : 'pilot';
      const rec: CensusArm = { junction: j.id, arm: ai, strip: s.id, cls: s.cls, set, road, tile: `${tx}_${tz}`, x: Math.round(mid[0] * 10) / 10, z: Math.round(mid[1] * 10) / 10, dir, lanes: pts.length, lanesOnPaint, zebra };
      if (road === 'pilot') {
        const p = out.pilotRoads;
        p.armsThatStop++;
        if (ok) p.withStopLine++;
        else p.missing++;
        if (zebra !== 'none') p.zebrasExpected++;
        if (zebra === 'missing') p.zebrasMissing++;
        if (!ok || zebra === 'missing') out.list.push(rec);
        return;
      }
      const b = (out.bySet[set] ??= { armsThatStop: 0, withStopLine: 0, missing: 0, zebrasExpected: 0, zebrasMissing: 0 });
      out.armsThatStop++;
      b.armsThatStop++;
      if (ok) {
        out.withStopLine++;
        b.withStopLine++;
      } else {
        out.missing++;
        b.missing++;
      }
      if (zebra !== 'none') {
        out.zebrasExpected++;
        b.zebrasExpected++;
        if (zebra === 'present') out.zebrasPresent++;
        else {
          out.zebrasMissing++;
          b.zebrasMissing++;
        }
      }
      if (!ok || zebra === 'missing') out.list.push(rec);
      else if (good++ < keepGood) out.list.push(rec);
    });
  }
  return out;
}

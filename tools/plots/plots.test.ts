// Tests of the plot edge pass (P2-038): the rasters and distance fields, the ground's edge runs, and the plan on a
// small made-up block (a road along the south of a lot, a building to the north): stalls along the kerb with cars that
// never reach into the lane, a compound wall where the frontage asks for one, two-wheelers along the building front.
import { describe, expect, it } from 'vitest';
import { CL_BUILDING, CL_GREEN, CL_OPEN, CL_ROAD, CL_WALK, CL_WATER, cellOf, distanceField, makeGrid, sampleField, scanPolygon, scanTriangle } from './raster.ts';
import { Path, boundaryRuns, joinRuns, simplify } from './edges.ts';
import type { Rules } from './plan.ts';
import type { Plan, Row } from './plan.ts';
import { LANE_CLEAR, SIZES, VEHICLES, checkPlan, footOverlap, footprintOf, makePlan, rectCorners } from './plan.ts';
import { pruneEmptyLots } from './place_finish.ts';
import { lampFeet } from './place_rows.ts';
import { joinRailings } from './place_edges.ts';

describe('raster', () => {
  it('fills the cells whose centres lie in a triangle, with its height', () => {
    const g = makeGrid(0, 0, 10, 10, 1);
    const seen = new Map<number, number>();
    scanTriangle(g, 0, 0, 0, 10, 10, 0, 0, 0, 10, (c, y) => seen.set(c, y));
    expect(seen.size).toBe(55);
    // the height runs from 0 at x = 0 to 10 at x = 10
    expect(seen.get(cellOf(g, 4.5, 0.5))).toBeCloseTo(4.5, 5);
  });

  it('gives exact distances to the nearest feature cell', () => {
    const g = makeGrid(0, 0, 50, 30, 1);
    const d = distanceField(g, (c) => c % g.w === 10);
    expect(d[cellOf(g, 13.5, 5.5)]).toBeCloseTo(3, 5);
    expect(d[cellOf(g, 10.5, 20.5)]).toBe(0);
    const pt = distanceField(g, (c) => c === cellOf(g, 20.5, 10.5));
    expect(pt[cellOf(g, 23.5, 14.5)]).toBeCloseTo(5, 5);
    expect(sampleField(g, d, 15, 5.5)).toBeCloseTo(4.5, 5);
  });
});

describe('edges', () => {
  it('finds the boundary of a square of two triangles and what lies outside it', () => {
    const g = makeGrid(-5, -5, 15, 15, 0.5);
    const cls = new Uint8Array(g.w * g.h);
    // open ground 0..10; a road south of it (z > 10), a building north (z < 0)
    scanPolygon(g, [[-5, -5], [15, -5], [15, 15], [-5, 15]], (c) => { cls[c] = CL_OPEN; });
    scanPolygon(g, [[-5, 10], [15, 10], [15, 15], [-5, 15]], (c) => { cls[c] = CL_ROAD; });
    scanPolygon(g, [[-5, -5], [15, -5], [15, 0], [-5, 0]], (c) => { cls[c] = CL_BUILDING; });
    const xz = new Float64Array([0, 0, 10, 0, 10, 10, 0, 10]);
    const runs = boundaryRuns(xz, new Uint32Array([0, 1, 2, 0, 2, 3]), g, cls);
    const road = runs.filter((r) => r.kind === 'road');
    const build = runs.filter((r) => r.kind === 'building');
    expect(road.length).toBe(1);
    expect(build.length).toBe(1);
    // the ground is on the left of travel: from the road edge the inward normal points north (-z)
    const p = new Path(road[0]!.pts).at(2);
    expect(p.nz).toBeLessThan(-0.99);
    const q = new Path(build[0]!.pts).at(2);
    expect(q.nz).toBeGreaterThan(0.99);
  });

  it('joins runs cut at a tile line and simplifies straight runs', () => {
    const joined = joinRuns([{ kind: 'road', pts: [[0, 0], [5, 0]] }, { kind: 'road', pts: [[5, 0], [9, 0]] }, { kind: 'walk', pts: [[9, 0], [12, 0]] }]);
    expect(joined.length).toBe(2);
    expect(joined.find((r) => r.kind === 'road')!.pts.length).toBe(3);
    expect(simplify([[0, 0], [1, 0.001], [2, 0], [3, 0]], 0.01)).toEqual([[0, 0], [3, 0]]);
  });
});

/** A 120 x 60 m block: open ground z 0..40 with a building z < 0, a footpath z 40..42 and a road z 42..50. */
function block(frontage: 'open' | 'compound', kerb: boolean, twoWheelers: boolean, lamp = false, rows: Row[] = [], walls: unknown[] = []) {
  const g = makeGrid(-10, -20, 130, 60, 1);
  const cls = new Uint8Array(g.w * g.h);
  scanPolygon(g, [[-10, -20], [130, -20], [130, 60], [-10, 60]], (c) => { cls[c] = CL_OPEN; });
  scanPolygon(g, [[-10, 40], [130, 40], [130, 42], [-10, 42]], (c) => { cls[c] = CL_WALK; });
  scanPolygon(g, [[-10, 42], [130, 42], [130, 60], [-10, 60]], (c) => { cls[c] = CL_ROAD; });
  scanPolygon(g, [[10, -20], [110, -20], [110, frontage === 'compound' ? -5 : 0], [10, frontage === 'compound' ? -5 : 0]], (c) => { cls[c] = CL_BUILDING; });
  const height = new Float32Array(g.w * g.h).fill(0);
  const roadDist = distanceField(g, (c) => cls[c] === CL_WALK || cls[c] === CL_ROAD);
  const buildDist = distanceField(g, (c) => cls[c] === CL_BUILDING);
  const rules: Rules = {
    covers: { verge: 0 },
    default: {
      cover: 'verge', wear: 0.5, frontage, wall: 'compound', green_edge: 'none',
      kerb_parking: kerb ? { fill: 1, rows: 3 } : null, two_wheelers: twoWheelers ? { fill: 1, offset_m: 1 } : null,
      mix: { hatch: 1 },
    },
    areas: {},
  };
  // the road edge runs east along z = 40 with the ground on its left (north); the building front along z = 0 runs west
  const runs = [
    { kind: 'walk' as const, pts: [[120, 40], [0, 40]] as [number, number][] },
    { kind: 'building' as const, pts: [[10, 0], [110, 0]] as [number, number][] },
  ];
  // a lane in the middle of the road, 3.5 m wide, and one that runs over the edge of the ground at x 100..120
  const lanes = [
    { pts: [[0, 0, 46], [120, 0, 46]] as [number, number, number][], half: 1.75, lamp },
    { pts: [[100, 0, 38], [120, 0, 38]] as [number, number, number][], half: 1.75 },
  ];
  const inp = {
    grid: g, cls, height, roadDist, buildDist, runs, greenRuns: [], lanes, areaAt: () => null, rules,
    lots: [], stands: [], roadworks: [], osm: { lots: [], walls: [], sites: [], fuel: [], taxi: [] }, seed: 1, rows, walls,
  };
  return Object.assign(makePlan(inp), { inp });
}

const ZERO = { vehicle_overlap: 0, vehicle_wall: 0, vehicle_prop: 0, vehicle_off_ground: 0, vehicle_in_lane: 0, vehicle_no_exit: 0, wall_stubs: 0, wall_on_path: 0, gate_no_way: 0, row_short: 0 };
const noScrap = (c: Record<string, number>) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== 'scrap'));

describe('plan', () => {
  it('lays stalls along the kerb and parks cars in them, clear of every lane', () => {
    const plan = block('open', true, false);
    const cars = plan.props.filter((p) => p.k === 'hatch');
    expect(plan.stats.kerb_stalls).toBeGreaterThan(40);
    expect(cars.length).toBeGreaterThan(30);
    expect(plan.lines.length).toBeGreaterThan(40);
    // no part of a car within LANE_CLEAR of a lane's edge, and none on the lane over the ground at x 100..120
    for (const c of cars) {
      const [len, wid] = SIZES.hatch as [number, number];
      const fx = -Math.sin(c.yaw);
      const fz = -Math.cos(c.yaw);
      for (const [x, z] of rectCorners(c.x, c.z, fx, fz, len / 2, wid / 2)) {
        expect(Math.abs(z - 46) - 1.75).toBeGreaterThan(LANE_CLEAR - 1e-6);
        if (x > 100 && x < 120) expect(Math.abs(z - 38) - 1.75).toBeGreaterThan(LANE_CLEAR - 1e-6);
      }
      // on the ground, never on the footpath or the road
      expect(c.z).toBeLessThan(40);
    }
    expect(plan.laneRefusals).toBeGreaterThan(0);
    // rows go deep where the ground allows: three rows and their aisles
    expect(Math.min(...cars.map((c) => c.z))).toBeLessThan(25);
    // a deep band keeps a low kerb to the road with entry and exit gaps; row 0 is empty in each gap
    const kerbs = plan.walls.filter((w) => w.k === 'band_kerb');
    expect(kerbs.length).toBeGreaterThan(1);
    expect(plan.props.filter((p) => p.k === 'island').length).toBeGreaterThan(0);
  });

  it('keeps car park asphalt and bay lines only in groups where parked cars stand', () => {
    const plan = block('open', true, false);
    const cars = plan.props.filter((p) => p.by === 'kerb');
    expect(plan.lotQuads.length).toBeGreaterThan(10);
    for (const q of plan.lotQuads) {
      const x = q.reduce((a, p) => a + p[0], 0) / q.length;
      const z = q.reduce((a, p) => a + p[1], 0) / q.length;
      expect(cars.some((c) => Math.hypot(c.x - x, c.z - z) <= 6.0)).toBe(true);
    }
    // an empty plan keeps no asphalt and no lines
    const empty = { ...plan, props: plan.props.filter((p) => p.by !== 'kerb'), lotQuads: [...plan.lotQuads], lines: [...plan.lines] };
    pruneEmptyLots(empty);
    expect(empty.lotQuads.length).toBe(0);
    expect(empty.lines.length).toBe(0);
  });

  it('starts every stretch of aisle with a driveway, so the deep rows can drive out', () => {
    const plan = block('open', true, false);
    const deep = plan.props.filter((p) => p.by === 'kerb' && p.k === 'hatch' && p.z < 33);
    expect(deep.length).toBeGreaterThan(5);
    expect(plan.checks.vehicle_no_exit).toBe(0);
  });

  it('builds a compound wall with gates where the frontage asks for one, none where it is open', () => {
    const walled = block('compound', false, false);
    expect(walled.walls.filter((w) => w.k === 'compound').length).toBeGreaterThan(0);
    expect(walled.props.filter((p) => p.k === 'gate').length).toBeGreaterThan(0);
    expect(walled.stats.compound_wall_m).toBeGreaterThan(60);
    const open = block('open', false, false);
    expect(open.walls.length).toBe(0);
  });

  it('parks two-wheelers in rows along the building front', () => {
    const plan = block('open', false, true);
    const bikes = plan.props.filter((p) => p.k === 'scooter' || p.k === 'moto');
    expect(bikes.length).toBeGreaterThan(20);
    for (const b of bikes) expect(b.z).toBeGreaterThan(0.9);
    // (P2-161: the cycle rickshaw and the police van joined the ten)
    expect([...VEHICLES].length).toBe(12);
  });

  it('passes its own checks: no overlap, no vehicle off the ground or in a lane, every car can drive out, no wall stub', () => {
    for (const plan of [block('open', true, true), block('compound', false, true), block('compound', true, false)]) {
      expect(noScrap(plan.checks)).toEqual(ZERO);
    }
  });

  it('keeps cars off the street lamps line of a lamp road', () => {
    const plan = block('open', true, false, true);
    for (const c of plan.props.filter((p) => p.k === 'hatch')) {
      const f = footprintOf(c)!;
      for (const [, z] of rectCorners(f.x, f.z, f.fx, f.fz, f.hu, f.hv)) expect(44.25 - z).toBeGreaterThan(1.65 + LANE_CLEAR - 1e-6);
    }
  });

  it('finds an overlap, a car with no way out, a wall stub and a gate to nowhere', () => {
    const base = block('open', false, false);
    const plan: Plan = { ...base, props: [], walls: [], checks: {} };
    // two cars on top of each other in the middle of the lot, and one boxed in by four walls
    plan.props.push({ k: 'sedan', x: 50, z: 20, yaw: 0, v: 0, by: 'test' }, { k: 'sedan', x: 50.5, z: 21, yaw: 0, v: 0, by: 'test' });
    plan.props.push({ k: 'hatch', x: 90, z: 15, yaw: 0, v: 0, by: 'test' });
    const box: [number, number][] = [];
    for (let x = 87; x <= 93; x += 0.5) box.push([x, 11.5], [x, 18.5]);
    for (let z = 11.5; z <= 18.5; z += 0.5) box.push([87, z], [93, z]);
    plan.walls.push({ k: 'compound', pts: box, by: 'test', v: 0 });
    plan.walls.push({ k: 'compound', pts: [[20, 10], [22, 10]], by: 'test', v: 0 });
    plan.props.push({ k: 'gate', x: 50, z: -10, yaw: 0, v: 0, by: 'test' });
    const c = checkPlan(base.inp, plan);
    expect(c.vehicle_overlap).toBe(1);
    expect(c.vehicle_no_exit).toBe(1);
    expect(c.wall_stubs).toBe(1);
    expect(c.gate_no_way).toBe(1);
    expect(footOverlap(footprintOf(plan.props[0]!)!, footprintOf(plan.props[1]!)!)).toBe(true);
  });
});

describe('pinned rows of an area study (P2-161)', () => {
  // the block's footpath is z 40..42, its open ground z 0..40; a row runs from a toward b
  const rank: Row = { id: 'rank', a: [100, 41], b: [70, 41], kinds: { auto: 1 }, count: 6, min: 5, face: 'along', on: 'walk' };
  const bikes: Row = { id: 'bikes', a: [30, 30], b: [38.5, 30], kinds: { scooter: 0.5, moto: 0.5 }, count: 7, min: 5, face: 'across', flip: 0 };
  const angled: Row = { id: 'angled', a: [50, 20], b: [70, 20], kinds: { hatch: 1 }, count: 5, min: 3, face: -60, gap: [0.6, 0.9] };

  it('lays a rank nose to tail on a footpath strip when the row says it may stand on a walk', () => {
    const plan = block('open', false, false, false, [rank]);
    const autos = plan.props.filter((p) => p.k === 'auto');
    expect(autos.length).toBe(6);
    for (const a of autos) {
      expect(a.by).toBe('row');
      expect(a.on).toBe('walk');
      expect(a.z).toBeGreaterThan(40.5);
      expect(a.z).toBeLessThan(41.5);
      // facing from a toward b: west
      expect(-Math.sin(a.yaw)).toBeLessThan(-0.99);
    }
    // nose to tail: 2.9 m bodies with a gap of 0.6 to 1.0 m
    const xs = autos.map((a) => a.x).sort((p, q) => p - q);
    for (let i = 1; i < xs.length; i++) {
      expect(xs[i]! - xs[i - 1]!).toBeGreaterThan(2.9 + 0.55);
      expect(xs[i]! - xs[i - 1]!).toBeLessThan(2.9 + 1.05);
    }
    expect(noScrap(plan.checks)).toEqual(ZERO);
  });

  it('refuses the same row on the footpath without that word, and counts the row as short', () => {
    const plan = block('open', false, false, false, [{ ...rank, on: undefined }]);
    expect(plan.props.filter((p) => p.k === 'auto').length).toBe(0);
    expect(plan.checks.row_short).toBe(1);
    expect(plan.stats.row_short_rank).toBe(0);
  });

  it('lays a rank in a lay-by on the road surface outside the lanes when the row says bay (P2-292), never without it', () => {
    // the road strip z 42 to 44.25 lies between the walk and the lane's edge (the lane is z 44.25 to 47.75)
    const bay: Row = { ...rank, id: 'bay', a: [98, 43.05], b: [70, 43.05], count: 5, min: 4, on: 'bay' };
    const plan = block('open', false, false, false, [bay]);
    const autos = plan.props.filter((p) => p.k === 'auto');
    expect(autos.length).toBeGreaterThanOrEqual(4);
    for (const a of autos) {
      expect(a.on).toBe('bay');
      expect(a.z).toBeGreaterThan(42.5);
      expect(a.z).toBeLessThan(43.6);
    }
    expect(noScrap(plan.checks)).toEqual(ZERO);
    const none = block('open', false, false, false, [{ ...bay, on: undefined }]);
    expect(none.props.filter((p) => p.k === 'auto').length).toBe(0);
  });

  it('keeps a queue rank behind its side rail: each auto drives out forward past the ones ahead (P2-774)', () => {
    const bay: Row = { ...rank, id: 'bay', a: [98, 43.05], b: [70, 43.05], count: 5, min: 4, on: 'bay' };
    const rail = { id: 'rail', kind: 'pipe_rail', pts: [[96, 44.15], [74, 44.15]] as [number, number][], gates_m: [], gate_kind: null };
    const queued = block('open', false, false, false, [{ ...bay, queue: true }], [rail]);
    const autos = queued.props.filter((p) => p.k === 'auto');
    expect(autos.length).toBeGreaterThanOrEqual(4);
    for (const a of autos) expect(a.queue).toBe('bay');
    expect(queued.walls.filter((w) => w.k === 'pipe_rail').length).toBe(1);
    expect(queued.checks.wall_on_path ?? 0).toBe(0);
    expect(queued.checks.vehicle_wall ?? 0).toBe(0);
  });

  it('stands bikes side by side with their fronts to the left of the line, and cars at an angle to its right', () => {
    const plan = block('open', false, false, false, [bikes, angled]);
    const two = plan.props.filter((p) => p.k === 'scooter' || p.k === 'moto');
    expect(two.length).toBeGreaterThanOrEqual(6);
    expect(two.length).toBeLessThanOrEqual(7);
    // the line runs east: its left is north (-z)
    for (const b of two) expect(-Math.cos(b.yaw)).toBeLessThan(-0.95);
    const xs = two.map((b) => b.x).sort((p, q) => p - q);
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeLessThan(1.6);
    const cars = plan.props.filter((p) => p.k === 'hatch');
    expect(cars.length).toBeGreaterThanOrEqual(3);
    // 60 degrees to the right of an east line: noses to the south east
    for (const c of cars) {
      expect(-Math.cos(c.yaw)).toBeGreaterThan(0.75);
      expect(-Math.sin(c.yaw)).toBeGreaterThan(0.35);
    }
    expect(noScrap(plan.checks)).toEqual(ZERO);
  });

  it('gives a row its ground before the kerb parking and the bike rows of the area', () => {
    const plan = block('open', true, true, false, [bikes, angled, rank]);
    expect(plan.props.filter((p) => p.by === 'row').length).toBeGreaterThanOrEqual(14);
    expect(noScrap(plan.checks)).toEqual(ZERO);
  });

  it('knows where street lamp poles may stand: both sides of a lamp lane, every 30 m from 15 m', () => {
    const feet = lampFeet([{ pts: [[0, 0, 46], [120, 0, 46]], half: 1.75, lamp: true }, { pts: [[0, 0, 10], [120, 0, 10]], half: 1.75 }]);
    expect(feet.length).toBe(8);
    expect(feet.map((f) => f[0]).filter((x, i, a) => a.indexOf(x) === i)).toEqual([15, 45, 75, 105]);
    for (const [, z] of feet) expect(Math.min(Math.abs(z - (46 - 3.05)), Math.abs(z - (46 + 3.05)))).toBeLessThan(1e-6);
  });
});

describe('area dressing (P2-021)', () => {
  /** A lawn z 0..30 with a canal z 10..16 in it, a walk z 30..38 south of the lawn, x 0..100. */
  function park(dress: boolean) {
    const g = makeGrid(-10, -10, 120, 60, 1);
    const cls = new Uint8Array(g.w * g.h);
    scanPolygon(g, [[-10, -10], [110, -10], [110, 50], [-10, 50]], (c) => { cls[c] = CL_OPEN; });
    scanPolygon(g, [[0, 0], [100, 0], [100, 30], [0, 30]], (c) => { cls[c] = CL_GREEN; });
    scanPolygon(g, [[10, 10], [90, 10], [90, 16], [10, 16]], (c) => { cls[c] = CL_WATER; });
    scanPolygon(g, [[0, 30], [100, 30], [100, 38], [0, 38]], (c) => { cls[c] = CL_WALK; });
    const height = new Float32Array(g.w * g.h).fill(0);
    const rules: Rules = {
      covers: { verge: 0 },
      default: { cover: 'verge', wear: 0.1, frontage: 'open', green_edge: 'none', kerb_parking: null, two_wheelers: null, mix: { hatch: 1 }, dress: dress ? { bench_every_m: 20, canal_edge: true } : null },
      areas: {},
    };
    // lawn edge runs: the lawn on the left of travel; the walk edge along z = 30 runs west, the canal's north bank
    // (z = 10) runs west too (the lawn north of it)
    const greenRuns = [
      { kind: 'walk' as const, pts: [[100, 30], [0, 30]] as [number, number][] },
      { kind: 'water' as const, pts: [[90, 10], [10, 10]] as [number, number][] },
    ];
    const inp = {
      grid: g, cls, height, roadDist: distanceField(g, (c) => cls[c] === CL_WALK), buildDist: distanceField(g, () => false), runs: [], greenRuns, lanes: [], areaAt: () => null, rules,
      lots: [], stands: [], roadworks: [], osm: { lots: [], walls: [], sites: [], fuel: [], taxi: [], water: [{ id: 'w1', ring: [[10, 10], [90, 10], [90, 16], [10, 16], [10, 10]] as [number, number][] }] }, seed: 3,
      vendors: dress ? [{ id: 'v', x: 50, z: 34, r: 4, count: 2, kinds: { cart_icecream: 1 } }] : [],
    };
    return makePlan(inp);
  }

  it('benches stand on the walk facing the lawn, a coping runs along the water, carts stand near their pin; nothing without the rule', () => {
    const plan = park(true);
    const benches = plan.props.filter((p) => p.k === 'bench');
    expect(benches.length).toBeGreaterThanOrEqual(3);
    for (const b of benches) {
      expect(b.z).toBeGreaterThan(30);
      expect(b.z).toBeLessThan(32);
      // the front (-Z of its frame) points north, into the lawn
      expect(-Math.cos(b.yaw)).toBeLessThan(-0.99);
    }
    // the coping runs round the whole outline, 0.3 m out on the bank
    const coping = plan.walls.filter((w) => w.k === 'canal_edge');
    expect(coping.length).toBeGreaterThanOrEqual(1);
    const pts = coping.flatMap((w) => w.pts);
    expect(pts.length).toBeGreaterThan(300);
    for (const [x, z] of pts) {
      const out = Math.max(10 - x, x - 90, 10 - z, z - 16);
      expect(out).toBeGreaterThan(0.2);
      expect(out).toBeLessThan(0.45);
    }
    const carts = plan.props.filter((p) => p.k === 'cart_icecream');
    expect(carts.length).toBe(2);
    for (const c of carts) expect(Math.hypot(c.x - 50, c.z - 34)).toBeLessThanOrEqual(4);
    expect(noScrap(plan.checks)).toEqual(ZERO);
    const bare = park(false);
    expect(bare.props.length + bare.walls.length).toBe(0);
  });
});

describe('plinth railings (P2-275)', () => {
  it('joins the panels of one fence across short breaks, keeps a gate gap and a turn apart', () => {
    const walls = [
      { k: 'fort_fence', pts: [[0, 0], [5, 0]] as [number, number][], by: 'compound', v: 0.2 },
      { k: 'fort_fence', pts: [[7, 0], [12, 0]] as [number, number][], by: 'compound', v: 0.2 },
      { k: 'fort_fence', pts: [[14.5, 0], [20, 0]] as [number, number][], by: 'compound', v: 0.2, gate: true },
      // a gate gap of 5.2 m: stays open
      { k: 'fort_fence', pts: [[25.2, 0], [30, 0]] as [number, number][], by: 'compound', v: 0.2, gate: true },
      // a piece at a right angle 2 m off the end: not the same run
      { k: 'fort_fence', pts: [[32, 2], [32, 8]] as [number, number][], by: 'compound', v: 0.2 },
      // a compound wall is never joined
      { k: 'compound', pts: [[-5, 0], [-1, 0]] as [number, number][], by: 'compound', v: 0.2 },
    ];
    joinRailings(walls);
    const fences = walls.filter((w) => w.k === 'fort_fence');
    expect(fences.length).toBe(3);
    expect(fences[0]!.pts).toEqual([[0, 0], [5, 0], [7, 0], [12, 0], [14.5, 0], [20, 0]]);
    expect(walls.find((w) => w.k === 'compound')!.pts).toEqual([[-5, 0], [-1, 0]]);
  });
});

describe('pinned wall lines (P2-275)', () => {
  it('lays a pinned railing first, open at its gate, the gate facing the inside, and nothing else on its line', () => {
    const plan = block('open', true, true, false, [], [{ id: 'm6', kind: 'temple_railing', pts: [[20, 30], [60, 30]], inside: [40, 10], gates_m: [20], v: 0.55 }]);
    const pieces = plan.walls.filter((w) => w.k === 'temple_railing');
    expect(pieces.length).toBe(2);
    expect(pieces.every((w) => w.by === 'pinned' && w.pts.every(([, z]) => Math.abs(z - 30) < 1e-6))).toBe(true);
    // the gap is the gate: 2.6 m each side of 20 m along
    expect(Math.max(...pieces[0]!.pts.map(([x]) => x))).toBeCloseTo(37.4, 5);
    expect(Math.min(...pieces[1]!.pts.map(([x]) => x))).toBeCloseTo(42.6, 5);
    const g = plan.props.find((p) => p.k === 'gate' && p.by === 'pinned')!;
    expect(g.x).toBeCloseTo(40, 5);
    // its front toward the inside (z 10): yaw atan2(-nx, -nz) with n = (0, -1)
    expect(Math.abs(g.yaw - Math.atan2(0, 1))).toBeLessThan(1e-6);
    // nothing else stands on the railing line
    expect(plan.props.filter((p) => p !== g && Math.abs(p.z - 30) < 1 && p.x > 20 && p.x < 60).length).toBe(0);
  });
  it('a pinned line with gate_kind null leaves an open way and no gate prop', () => {
    const plan = block('open', true, true, false, [], [{ id: 'm6', kind: 'temple_railing', pts: [[20, 30], [60, 30]], inside: [40, 10], gates_m: [20], gate_kind: null }]);
    expect(plan.walls.filter((w) => w.k === 'temple_railing').length).toBe(2);
    expect(plan.props.filter((p) => p.by === 'pinned').length).toBe(0);
    expect(plan.props.filter((p) => Math.abs(p.z - 30) < 3 && Math.abs(p.x - 40) < 2).length).toBe(0);
  });
});

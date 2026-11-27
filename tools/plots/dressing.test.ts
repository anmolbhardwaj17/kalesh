// Tests of the street dressing by recipe (P2-013): the recipes name library kinds only (and only kinds a zone may
// place); on a 500 m fixture street the recipe pass lays its props with spacing and turn drawn inside the recipe's
// range, never in a lane, a zebra crossing, a junction or a doorway; the clone and pattern check of the walk shots
// (P2-135) finds nothing on it; a religious kind stands only inside a place of worship; the metric reports props per
// 100 m against the plan; every tile with a footpath gets life points.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CL_BUILDING, CL_OPEN, CL_ROAD, CL_WALK, cellOf, distanceField, makeGrid, scanPolygon } from './raster.ts';
import { boundaryRuns } from './edges.ts';
import type { DressInput, Plan as PlotPlan, Rules } from './plan.ts';
import { makePlan } from './plan.ts';
import { auditPlaced, derow, detwin, kerbClear, kerbOverhangs } from './place_recipes.ts';
import { footOverlap } from './check.ts';
import type { DressData, Edge } from '../bake/areas/dressing.ts';
import { checkDressing, layEntry, layPlans, metric, planOf, recipeOf, religiousOutside, rng, withoutUnaccepted } from '../bake/areas/dressing.ts';
import { dirOf, layBeds, layMedian, layPoints, screensAcross } from '../bake/areas/dressing_fixed.ts';
import type { BedSpec, FitFn, MedianSpec, PointEntry, Try } from '../bake/areas/dressing.ts';
// @ts-expect-error a plain .mjs module without types
import { blueprintPer100, hull, pieces, placeable } from './dress_input.mjs';
// @ts-expect-error a plain .mjs module without types
import { cloneCheck, findPatterns } from '../walk/walk.mjs';

const ROOT = path.resolve(__dirname, '..', '..');
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'dressing.json'), 'utf8')) as DressData & { rings: { id: string; per100_from: string; recipe: string }[] };

/** The fixture street: x 0..520 m, buildings north of z -1, open ground z -1..0, a footpath z 0..4 (kerb at z 4), the
 * road z 4..14 with one lane each way, a side road across at x 250..262 (the junction), a zebra across at x 180..184,
 * a doorway in front of the buildings at x 100..103. */
const L = 520;
function street(religious = false, views: [number, number][] = []) {
  const g = makeGrid(-10, -30, L + 10, 40, 1);
  const cls = new Uint8Array(g.w * g.h);
  scanPolygon(g, [[-10, -30], [L + 10, -30], [L + 10, 40], [-10, 40]], (c) => { cls[c] = CL_OPEN; });
  scanPolygon(g, [[-10, -30], [L + 10, -30], [L + 10, -1], [-10, -1]], (c) => { cls[c] = CL_BUILDING; });
  scanPolygon(g, [[-10, 0], [L + 10, 0], [L + 10, 4], [-10, 4]], (c) => { cls[c] = CL_WALK; });
  scanPolygon(g, [[-10, 4], [L + 10, 4], [L + 10, 14], [-10, 14]], (c) => { cls[c] = CL_ROAD; });
  scanPolygon(g, [[250, -30], [262, -30], [262, 14], [250, 14]], (c) => { cls[c] = CL_ROAD; });
  const height = new Float32Array(g.w * g.h).fill(0);
  const roadDist = distanceField(g, (c) => cls[c] === CL_WALK || cls[c] === CL_ROAD);
  const buildDist = distanceField(g, (c) => cls[c] === CL_BUILDING);
  // the footpath as triangles, west and east of the side road: its edges are the recipe's
  const xz = new Float64Array([-10, 0, 250, 0, 250, 4, -10, 4, 262, 0, L + 10, 0, L + 10, 4, 262, 4]);
  const tris = new Uint32Array([0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6]);
  const edges: Edge[] = [];
  for (const r of boundaryRuns(xz, tris, g, cls)) for (const pc of pieces(r.pts, 24)) edges.push({ kind: `foot:${r.kind}`, pts: pc, area: 'fixture' });
  const blocked = new Uint8Array(g.w * g.h);
  const zebra: [number, number][] = [[180, 4], [184, 4], [184, 14], [180, 14]];
  scanPolygon(g, [[178, 2], [186, 2], [186, 14], [178, 14]], (c) => { blocked[c] = 1; });
  const junction = hull([[250, 4], [262, 4], [262, 14], [250, 14], [256, 2], [256, 16]]) as [number, number][];
  scanPolygon(g, junction, (c) => { if (cls[c] === CL_ROAD) blocked[c] = 2; });
  const door: [number, number][] = [[100, -1], [103, -1], [103, 0.5], [100, 0.5]];
  // the pass blocks a door's box as deep as the real one (dress_input.mjs DOORS: gf_door 1.5 m off the front): a 0.5 m
  // box on the 1 m raster blocks no cell of the walk, and a formal bench line (P2-310) may then touch its corner
  scanPolygon(g, [[100, -1], [103, -1], [103, 1.5], [100, 1.5]], (c) => { blocked[c] = 3; });
  const lanes = [
    { pts: [[-10, 0, 6.5], [L + 10, 0, 6.5]] as [number, number, number][], half: 2.5 },
    { pts: [[-10, 0, 11.5], [L + 10, 0, 11.5]] as [number, number, number][], half: 2.5 },
  ];
  const data: DressData = {
    ...DATA,
    kinds: religious ? { ...DATA.kinds, sign_post: { ...DATA.kinds.sign_post!, religious: true } } : DATA.kinds,
  };
  const targets = { bollards: 12, bins: 2, benches: 1, barricades: 3, poles_and_wires: 2, street_signs: 3, vendors: 6, bus_shelters: 0 };
  const plans = [planOf(data, 'fixture', 'old_city', L, targets)];
  const dress: DressInput = {
    data, edges, plans, walkY: new Float32Array(g.w * g.h).fill(0.15), blocked, worship: [[50, 2, 60]],
    valuesOf: () => ({ life: { pedestrians: 'high', parked_two_wheelers: 'medium', animals: { dogs: 'low' } } }), tileM: 250, views,
  };
  const rules: Rules = { covers: { verge: 0 }, default: { cover: 'verge', wear: 0.5, frontage: 'open', wall: 'compound', green_edge: 'none', kerb_parking: null, two_wheelers: null, mix: { hatch: 1 } }, areas: {} };
  const inp = {
    grid: g, cls, height, roadDist, buildDist, runs: [], greenRuns: [], lanes, areaAt: () => null, rules,
    lots: [], stands: [], roadworks: [], osm: { lots: [], walls: [], sites: [], fuel: [], taxi: [] }, seed: 1, dress,
  };
  const plan: PlotPlan = makePlan(inp);
  return { plan, g, cls, lanes, zebra, junction, door, data };
}

const inPoly = (x: number, z: number, ring: [number, number][]): boolean => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!;
    const b = ring[j]!;
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
/** The corners and middle of a placement's footprint. */
function cornersOf(p: { x: number; z: number; yaw: number; s: number; k: string }, data: DressData): [number, number][] {
  const kd = data.kinds[p.k]!;
  const fx = -Math.sin(p.yaw);
  const fz = -Math.cos(p.yaw);
  // (5 cm inside the corners: the pass samples its footprint 2 cm inside its edges)
  const hu = kd.half[0] * p.s - 0.05;
  const hv = kd.half[1] * p.s - 0.05;
  const out: [number, number][] = [[p.x, p.z]];
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) out.push([p.x + fx * hu * a - fz * hv * b, p.z + fz * hu * a + fx * hv * b]);
  return out;
}

describe('recipes', () => {
  it('name library kinds only, each with a model, and only kinds a zone may place (criterion 8)', () => {
    const { library, accepted } = placeable(ROOT, DATA);
    expect(library.size).toBeGreaterThan(20);
    // the data's own faults stop the plot pass; a kind under the critic bar only leaves the street (P2-160 round 2)
    expect(checkDressing(DATA, library)).toEqual([]);
    const placed = withoutUnaccepted(DATA, accepted);
    expect(checkDressing(placed.data, library, accepted)).toEqual([]);
    // every recipe resolves (extends) and every class it names has a rate or is a ring's own kind
    for (const name of Object.keys(DATA.recipes)) expect(Object.keys(recipeOf(DATA, name)).length).toBeGreaterThan(0);
    // a kind that is not in the library is refused
    const bad = { ...DATA, recipes: { ...DATA.recipes, x: { classes: { bins: [{ kind: 'gold_statue', edges: ['foot:road'], out: [0.3, 0.4] as [number, number] }] } } } };
    expect(checkDressing(bad, library, accepted).some((p) => p.includes('gold_statue is not a library kind'))).toBe(true);
    // a library kind the critic has not passed (and the owner has not accepted) is refused too
    const notYet = { ...DATA, kinds: { ...DATA.kinds, billboard_scaffold: { half: [0.5, 3] as [number, number] } }, recipes: { ...DATA.recipes, y: { classes: { bins: [{ kind: 'billboard_scaffold', edges: ['foot:road'], out: [0.3, 0.4] as [number, number] }] } } } };
    expect(checkDressing(notYet, library, accepted).some((p) => p.includes('billboard_scaffold is not an accepted kind'))).toBe(true);
    // ... and the plot pass leaves it out of every recipe, point and bed instead of stopping
    const left = withoutUnaccepted({ ...notYet, points: [...(notYet.points ?? []), { id: 'bb', area: 'pd01_market', kind: 'billboard_scaffold', at_km: [0.7, 4.7], set: ['foot'] } as never] }, accepted);
    expect(left.dropped).toContain('billboard_scaffold');
    expect(JSON.stringify(left.data.recipes)).not.toContain('billboard_scaffold');
    expect((left.data.points ?? []).some((pt) => pt.kind === 'billboard_scaffold')).toBe(false);
    expect(checkDressing(left.data, library, accepted)).toEqual([]);
  });

  it('keep a kind merged under the one round rule on the street (P2-351: critic 7.0, no line under 6, from 2026-11-24)', () => {
    const { accepted } = placeable(ROOT, DATA);
    const scores = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'reality_scores.json'), 'utf8')).objects as { id: string; history?: { scorer?: string; date?: string; scores?: Record<string, number> }[]; scorer?: string; date?: string; scores?: Record<string, number> }[];
    const oneRound: string[] = [];
    for (const o of scores) {
      const last = [...(o.history ?? []), o].filter((r) => ['critic', 'judge', 'owner'].includes(String(r.scorer))).pop();
      const v = Object.values(last?.scores ?? {});
      if (last?.scorer !== 'critic' || String(last.date) < '2026-11-24' || v.length !== 8) continue;
      if (v.reduce((a, b) => a + b, 0) / 8 >= 7 && Math.min(...v) >= 6) oneRound.push(o.id);
    }
    expect(oneRound.length).toBeGreaterThan(0);
    for (const id of oneRound) expect(accepted.has(id), `${id} passed the one round rule`).toBe(true);
    // a critic REDO from before the rule (billboard_scaffold 7.25 on 2026-11-20) stays off until it is scored again
    expect(accepted.has('billboard_scaffold')).toBe(false);
  });

  it('take the golden street rings from their blueprint (the midpoints of its ranges)', () => {
    const market = blueprintPer100(ROOT, DATA.rings.find((r) => r.id === 'pd01_market')!.per100_from);
    expect(market.bollard_striped).toBe(50);
    expect(market.wall_railing_m).toBeUndefined();
    const chowk = blueprintPer100(ROOT, DATA.rings.find((r) => r.id === 'pd01_chowk')!.per100_from);
    const plan = planOf(DATA, 'pd01_chowk', 'ring_pd01_chowk', 104, chowk);
    // the median's planters, saplings and jaali are laid by the designed median (P2-310), never by a recipe entry
    for (const k of ['cc_planter_terracotta', 'veg_planter_sapling', 'cc_jaali_screen']) expect(plan.entries.some((e) => e.e.kind === k)).toBe(false);
    const m = DATA.medians?.pd01_chowk;
    expect(m && [m.planter, m.sapling, m.screen, m.box, m.fence, m.plant]).toEqual(['cc_planter_terracotta', 'veg_planter_sapling', 'cc_jaali_screen', 'electric_box', 'cc_median_fence', 'veg_median_shrub']);
    // the bollards stand in formal lines (one pitch, one offset), the median's on its edge
    const b = plan.entries.filter((e) => e.e.kind === 'cc_bollard_octagonal');
    expect(b.length).toBe(2);
    expect(b.every((e) => e.e.formal && e.e.pitch && e.e.out[0] === e.e.out[1])).toBe(true);
  });
});

describe('the 500 m fixture street', () => {
  const { plan, g, cls, lanes, zebra, junction, door, data } = street();
  const placed = plan.dress ?? [];

  it('is dressed: every class of the plan has props', () => {
    expect(placed.length).toBeGreaterThan(100);
    // (barricades: none on this 4 m footpath since the cones are no scatter kind (P2-310, a cone stands only where it has
    // a reason, at a blueprint point); a plot or water barricade at the kerb is laid where the ground is open)
    for (const c of ['bollards', 'bins', 'benches', 'street_signs', 'vendors', 'poles_and_wires']) expect(placed.filter((p) => p.cls === c).length).toBeGreaterThan(0);
  });

  it('has 0 props in a lane, a crossing, a junction or a doorway, all on the walk (criterion 2)', () => {
    let lane = 0;
    let crossing = 0;
    let jn = 0;
    let doorway = 0;
    let off = 0;
    for (const p of placed) {
      for (const [x, z] of cornersOf(p, data)) {
        for (const l of lanes) if (Math.abs(z - (l.pts[0]![2] as number)) < l.half) lane++;
        if (inPoly(x, z, zebra)) crossing++;
        if (inPoly(x, z, junction)) jn++;
        if (inPoly(x, z, door)) doorway++;
        if (cls[cellOf(g, x, z)] !== CL_WALK) off++;
      }
    }
    expect({ lane, crossing, jn, doorway, off }).toEqual({ lane: 0, crossing: 0, jn: 0, doorway: 0, off: 0 });
    // and the pass's own audit of its final placements says the same (the report the golden street reads, P2-160)
    const au = plan.dressAudit?.fixture;
    expect(au && { lane: au.lane, crossing: au.crossing, junction: au.junction, doorway: au.doorway }).toEqual({ lane: 0, crossing: 0, junction: 0, doorway: 0 });
  });

  it('draws spacing and turn inside the recipe range: no fixed step, no repeated turn (criterion 8)', () => {
    const bollards = placed.filter((p) => p.k === 'bollard_striped').sort((a, b) => a.x - b.x);
    expect(bollards.length).toBeGreaterThan(30);
    // the gaps along the kerb, leaving out the ones across the zebra's pad and the side road
    const gaps = bollards.slice(1).map((p, i) => [bollards[i]!.x, p.x] as const).filter(([a, b]) => !(a < 186 && b > 178) && !(a < 262 && b > 250)).map(([a, b]) => b - a);
    const mean = gaps.reduce((s, v) => s + v, 0) / gaps.length;
    const sd = Math.sqrt(gaps.reduce((s, v) => s + (v - mean) ** 2, 0) / gaps.length);
    expect(sd / mean).toBeGreaterThan(0.25);
    // a round kind takes any turn: the turns spread over the circle
    const turns = new Set(bollards.map((p) => Math.round(((p.yaw % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) * 4)));
    expect(turns.size).toBeGreaterThan(18);
    // a kind with a front faces the road give or take its jitter, each a little differently
    const bins = placed.filter((p) => p.k === 'dustbin_street');
    expect(new Set(bins.map((p) => p.yaw.toFixed(3))).size).toBe(bins.length);
    expect(new Set(bollards.map((p) => p.s.toFixed(3))).size).toBeGreaterThan(bollards.length * 0.5);
  });

  it('passes the clone and pattern check of the walk shots on the dressed street (criterion 9, P2-135)', () => {
    const items = placed.map((p, i) => ({ id: `d:${i}`, cls: 'prop', kind: p.k, mesh: `lib:${p.k}`, x: p.x, y: 0.15, z: p.z, yaw: p.yaw, h: 1, scale: p.s, spread: null, front: true }));
    let flags = 0;
    const r = rng(9);
    for (let k = 0; k < 40; k++) {
      // eye height on the footpath, looking along the street (both ways) and across it, at 2, 15 and 60 m distances
      const x = 20 + r() * 480;
      const a = r() * Math.PI * 2;
      for (const d of [2, 15, 60]) {
        const cam = [x - Math.cos(a) * d, d === 60 ? 22 : d === 15 ? 4.5 : 1.65, 2 - Math.sin(a) * d];
        const out = cloneCheck(items, { cam, target: [x, 1, 2], d });
        if (!out.clone.ok || !out.pattern.ok) {
          flags++;
          if (process.env.DRESS_DEBUG) console.log(d, out.clone.note, out.pattern.note);
        }
      }
    }
    expect(flags).toBe(0);
    // and no straight row at a fixed step or zigzag of any kind along the whole street
    for (const k of new Set(placed.map((p) => p.k))) {
      const pts = items.filter((i) => i.kind === k);
      expect(findPatterns(pts).filter((f: { kind: string }) => f.kind !== 'parallel')).toEqual([]);
    }
  });

  it('keeps each kind its gap from its own kind (no clump where two edges meet)', () => {
    let close = 0;
    for (const [k, kd] of Object.entries(data.kinds)) {
      if (!kd.gap) continue;
      const mine = placed.filter((p) => p.k === k);
      for (let i = 0; i < mine.length; i++) for (let j = i + 1; j < mine.length; j++) if (Math.hypot(mine[i]!.x - mine[j]!.x, mine[i]!.z - mine[j]!.z) < kd.gap - 1e-6) close++;
    }
    expect(close).toBe(0);
  });

  it('reports props per 100 m against the plan (criterion 1, the metric)', () => {
    const rows = plan.dressMetric ?? [];
    expect(rows.length).toBe(1);
    expect(rows[0]!.area).toBe('fixture');
    expect(rows[0]!.target).toBeCloseTo(29, 5);
    expect(rows[0]!.per100).toBeGreaterThan(0);
    expect(rows[0]!.classes.bollards!.n).toBeGreaterThan(0);
    if (process.env.DRESS_DEBUG) console.log('fixture metric', JSON.stringify(rows[0]));
    // the calibration brings the street to its plan within 15 percent
    expect(rows[0]!.ok).toBe(true);
  });

  it('writes life points on the footpath: people, vendors at the stalls, two-wheelers at the kerb (criterion 4)', () => {
    const life = plan.life ?? [];
    expect(life.filter((p) => p.k === 'person').length).toBeGreaterThan(10);
    expect(life.filter((p) => p.k === 'vendor').length).toBe(placed.filter((p) => data.kinds[p.k]?.vendor).length);
    expect(life.filter((p) => p.k === 'two_wheeler').length).toBeGreaterThan(5);
    for (const p of life.filter((q) => q.k !== 'vendor')) {
      expect(cls[cellOf(g, p.x, p.z)] === CL_WALK || cls[cellOf(g, p.x, p.z)] === CL_OPEN).toBe(true);
      for (const l of lanes) expect(Math.abs(p.z - (l.pts[0]![2] as number))).toBeGreaterThanOrEqual(l.half);
    }
  });
});

describe('fixed views keep their sightline (P2-307)', () => {
  // the balance pass: an electric box 4.4 m and a tea stall 7.3 m from pd01_market_fp_n's eye hid a third of the
  // traffic the view looks at (golden_pd01_life median 7 against 8 to 20); both kinds keep view_m off every view eye
  it('gives the tall kerb kinds a view_m in the data', () => {
    expect(DATA.kinds.electric_box?.view_m).toBeGreaterThanOrEqual(6);
    expect(DATA.kinds.tea_stall?.view_m).toBeGreaterThanOrEqual(12);
  });
  it('lays no kind with a view_m nearer a view eye than it, and still lays them elsewhere', () => {
    const eyes: [number, number][] = [[60, 2], [140, 2], [320, 2], [420, 2]];
    const { plan } = street(false, eyes);
    const placed = plan.dress ?? [];
    const near = placed.filter((p) => {
      const vm = DATA.kinds[p.k]?.view_m ?? 0;
      return vm > 0 && eyes.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < vm);
    });
    expect(near).toEqual([]);
    const free = street(false, []).plan.dress ?? [];
    const kept = (list: typeof placed) => list.filter((p) => (DATA.kinds[p.k]?.view_m ?? 0) > 0).length;
    // the free street lays some within reach of those eyes, so the check could fail
    expect(free.filter((p) => (DATA.kinds[p.k]?.view_m ?? 0) > 0 && eyes.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < (DATA.kinds[p.k]?.view_m ?? 0))).length).toBeGreaterThan(0);
    expect(kept(placed)).toBeGreaterThan(0);
  });
});

describe('respect rule', () => {
  it('a religious kind stands only inside a registry place of worship (criterion 6)', () => {
    const { plan, data } = street(true);
    const signs = (plan.dress ?? []).filter((p) => p.k === 'sign_post');
    // the fixture's place of worship is a 60 m disc round x 50: every religious piece is inside it, some were placed
    expect(signs.length).toBeGreaterThan(0);
    expect(signs.every((p) => Math.hypot(p.x - 50, p.z - 2) <= 60)).toBe(true);
    expect(plan.stats.dress_religious_dropped).toBeGreaterThan(0);
    expect(religiousOutside(plan.dress ?? [], data, [[50, 2, 60]])).toEqual([]);
  });

  it('no kind the recipes place is a religious kind today (the library holds none)', () => {
    expect(Object.entries(DATA.kinds).filter(([, k]) => k.religious)).toEqual([]);
  });
});

describe('the engine', () => {
  it('lays a grouped entry along 2 km of kerb with no row of 8 at one step (the real street, not only the fixture)', () => {
    // a long kerb in 24 m pieces, as the edges of the real street come; every place fits
    const pts: [number, number][] = [];
    for (let x = 0; x <= 2000; x += 4) pts.push([x, Math.sin(x / 90) * 3]);
    const edges: Edge[] = pieces(pts, 24).map((pc: [number, number][]) => ({ kind: 'foot:road', pts: pc, area: 'a' }));
    const e = recipeOf(DATA, 'old_city').bollards![0]!;
    expect(e.group).toBeDefined();
    const made = layEntry(e, 'bollards', edges, 2.4, DATA, () => true, 7, []);
    expect(made.length).toBeGreaterThan(600);
    const items = made.map((p, i) => ({ id: `b${i}`, x: p.x, z: p.z }));
    expect(findPatterns(items)).toEqual([]);
    // and the mean step about holds (skips and each piece's lead-in take a share; layPlans calibrates the rest)
    expect(Math.abs(made.length / (2000 / 2.4) - 1)).toBeLessThan(0.25);
  });

  it('breaks a row of one kind at one step by taking out every 7th member (the de-row pass)', () => {
    const row = Array.from({ length: 20 }, (_, i) => ({ k: 'bollard_striped', x: 10 + i * 1.5, z: 5, yaw: i, s: 1, area: 'a', cls: 'bollards' }));
    const out = derow(row, DATA, 250);
    expect(out.size).toBeGreaterThan(0);
    expect(out.size).toBeLessThanOrEqual(4);
    const left = row.filter((p) => !out.has(p)).map((p, i) => ({ id: `b${i}`, x: p.x, z: p.z }));
    expect(findPatterns(left)).toEqual([]);
  });

  it('makes up a class with its fill entries where its own kinds find no room', () => {
    const edges: Edge[] = [{ kind: 'foot:road', pts: [[0, 0], [400, 0]], area: 'a' }];
    const plan = planOf(DATA, 'a', 'default', 200, { vendors: 6 });
    const fills = plan.entries.filter((x) => x.cls === 'vendors' && x.e.fill);
    expect(fills.length).toBeGreaterThan(0);
    expect(fills.every((x) => x.per100 === 0)).toBe(true);
    // the stalls never fit (a narrow walk); carts and tea stalls along the kerb do
    const fresh = () => (t: { kind: string }) => t.kind !== 'stall_tarp';
    const out = layPlans([plan], new Map([['a', edges]]), DATA, fresh as never, 3);
    const row = metric([plan], out)[0]!;
    expect(out.some((p) => p.k === 'stall_tarp')).toBe(false);
    expect(Math.abs(row.classes.vendors!.per100 / 6 - 1)).toBeLessThan(0.1);
  });

  it('lays an entry with irregular steps and skips, and the metric counts it', () => {
    const edges: Edge[] = [{ kind: 'foot:road', pts: [[0, 0], [500, 0]], area: 'a' }];
    const out: never[] = [];
    const made = layEntry({ kind: 'traffic_cone', edges: ['foot:road'], out: [0.3, 0.5], spread: 0.6, skip: 0.1, yaw: 'any' }, 'barricades', edges, 5, DATA, () => true, 3, out);
    expect(made.length).toBeGreaterThan(70);
    expect(made.length).toBeLessThan(115);
    const rows = metric([{ area: 'a', recipe: 'x', lengthM: 500, entries: [{ cls: 'barricades', e: { kind: 'traffic_cone', edges: ['foot:road'], out: [0.3, 0.5] }, per100: 20 }] }], made);
    expect(rows[0]!.per100).toBeCloseTo((made.length * 100) / 500, 5);
    expect(rows[0]!.ok).toBe(Math.abs(rows[0]!.per100 / 20 - 1) <= 0.15);
  });
});

describe('the golden street: blueprint points and planted beds (P2-160)', () => {
  /** A fit on a 4 m walk strip (z 0 to 4) with a taken box: the ground rule of the pass, simplified. */
  const strip = (taken: [number, number, number, number][] = []): FitFn => {
    const own: Try[] = [];
    return (t: Try, take = true) => {
      for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]] as const) {
        const x = t.x + t.fx * t.hu * u - t.fz * t.hv * v;
        const z = t.z + t.fz * t.hu * u + t.fx * t.hv * v;
        if (z < 0 || z > 4) return false;
        if (taken.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1)) return false;
        if (own.some((q) => Math.abs(x - q.x) < q.hv + 0.05 && Math.abs(z - q.z) < q.hu + 0.05)) return false;
      }
      if (take) own.push(t);
      return true;
    };
  };

  it('places each point at the nearest place that fits, facing its heading, and members along its line', () => {
    const pts: PointEntry[] = [
      { id: 'booth', kind: 'police_booth', area: 'x', at: [10, 1.0], set: ['foot'], head: 0, r: 2.5 },
      { id: 'cones', kind: 'traffic_cone', area: 'x', at: [20, 2], set: ['foot'], n: 4, along: 90, step: [1.0, 1.4], r: 0.9 },
    ];
    const out = layPoints(pts, DATA, strip([[9, 0, 11, 0.5]]), 5);
    const booth = out.find((p) => p.k === 'police_booth')!;
    // pushed off the taken box and onto the strip, as near its point as it fits
    expect(booth).toBeDefined();
    expect(Math.hypot(booth.x - 10, booth.z - 1)).toBeLessThanOrEqual(2.5);
    expect(booth.z - DATA.kinds.police_booth!.half[0]).toBeGreaterThanOrEqual(0.5 - 1e-6);
    // the front faces north: yaw 0 (the kind's front is -Z)
    expect(Math.abs(booth.yaw)).toBeLessThan(1e-9);
    const cones = out.filter((p) => p.k === 'traffic_cone').sort((a, b) => a.x - b.x);
    expect(cones.length).toBe(4);
    for (let i = 1; i < cones.length; i++) expect(cones[i]!.x - cones[i - 1]!.x).toBeGreaterThan(0.3);
    expect(out.every((p) => p.area === 'x' && String(p.edge).endsWith(':point'))).toBe(true);
    expect(dirOf(90)[0]).toBeCloseTo(1, 9);
    expect(dirOf(0)[1]).toBeCloseTo(-1, 9);
  });

  it('lets only a quiet point ask for a landmark\'s quiet ground, and gives PD-02 its own ring before cc_main (P2-372)', () => {
    const asked: boolean[] = [];
    const fit: FitFn = (t: Try) => { asked.push(!!t.quiet); return true; };
    layPoints([
      { id: 'urn', kind: 'veg_planter_sapling', area: 'x', at: [0, 1], set: ['chowk'], head: 0, quiet: true },
      { id: 'bin', kind: 'dustbin_street', area: 'x', at: [5, 1], set: ['chowk'], head: 0 },
    ], DATA, fit, 3);
    expect(asked).toEqual([true, false]);
    // the first ring a place falls in wins (dress_input.mjs areaOf): the zone's ring comes first, cc_main keeps the rest
    const ids = DATA.rings.map((r) => r.id);
    expect(ids.indexOf('pd02_chowk')).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf('pd02_chowk')).toBeLessThan(ids.indexOf('cc_main'));
    const pd02 = blueprintPer100(ROOT, DATA.rings.find((r) => r.id === 'pd02_chowk')!.per100_from);
    expect(pd02.cc_jaali_screen).toBe(12);
    expect(pd02.cc_median_fence_m).toBeUndefined();
    // its kiosks and lamps stand only on the line off the walking pieces, never by a shop front (P2-370)
    const plan = planOf(DATA, 'pd02_chowk', 'ring_pd02_chowk', 490, pd02);
    for (const k of ['cc_kiosk_sandstone', 'cc_lamp_heritage']) {
      const es = plan.entries.filter((e) => e.e.kind === k);
      expect(es.length).toBeGreaterThan(0);
      expect(es.every((e) => e.e.edges.every((g: string) => g === 'chowk:other'))).toBe(true);
    }
  });

  it('lays a mixed police line in its order, each member its own footprint apart plus the gap (P2-432)', () => {
    const seq = ['barricade_water_red', 'plot_barricade', 'plot_barricade', 'barricade_water_red', 'plot_barricade'];
    // a line east along z 2, the members facing north (their length along the line)
    const pts: PointEntry[] = [{ id: 'closure', kind: 'plot_barricade', kinds: seq, area: 'x', at: [10, 2], set: ['foot'], head: 0, jitter: 0, along: 90, gap: [0.1, 0.1], r: 0.2 }];
    const out = layPoints(pts, DATA, () => true, 3).sort((a, b) => a.x - b.x);
    expect(out.map((p) => p.k)).toEqual(seq);
    const reach = (k: string) => DATA.kinds[k]!.half[1];
    for (let i = 1; i < out.length; i++) expect(out[i]!.x - out[i - 1]!.x).toBeCloseTo(reach(out[i - 1]!.k) + reach(out[i]!.k) + 0.1, 6);
    // a designed line (a heading, no jitter): formal, never derowed
    expect(out.every((p) => p.f === true)).toBe(true);
    // one kind of the line under the bar takes the whole line out
    const { data } = withoutUnaccepted({ ...DATA, points: pts }, new Set(['plot_barricade']));
    expect(data.points ?? []).toEqual([]);
  });

  it('lays the beds on the strip: a closed ring of fence bays round plants, the count asked, no two beds overlapping', () => {
    const spec: BedSpec = { fence: 'cc_median_fence', plant: 'veg_median_shrub', edges: ['foot:road'], per100: 4.5, length: [5.5, 7], width: [1.8, 2.2], margin: 0.8, bay: 1.5, per_m2: 1.4, plantInset: 0.45, plantScale: [0.8, 1.05] };
    // the strip's road edge runs east along z 4 (the walk inward is -z)
    const edges: Edge[] = [{ kind: 'foot:road', pts: [[100, 4], [0, 4]], area: 'r' }];
    const fit = strip();
    const beds = layBeds(spec, edges, 5, DATA, fit, () => 4, 2);
    expect(beds.length).toBe(5);
    for (const b of beds) {
      const fence = b.items.filter((p) => p.k === 'cc_median_fence');
      const plants = b.items.filter((p) => p.k === 'veg_median_shrub');
      // every bay about a bay long (scale near 1), the ring about 14 to 18 m round
      expect(fence.every((p) => p.s > 0.8 && p.s < 1.2)).toBe(true);
      expect(b.fenceM).toBeGreaterThan(12);
      expect(b.fenceM).toBeLessThan(19);
      expect(plants.length).toBeGreaterThan(4);
      // the plants stand inside the bed's footprint, the fence on it, all on the strip
      for (const p of [...fence, ...plants]) {
        expect(p.z).toBeGreaterThan(0.5);
        expect(p.z).toBeLessThan(3.5);
        expect(Math.abs(p.x - b.t.x)).toBeLessThanOrEqual(b.t.hv + 1e-6);
      }
    }
    for (let i = 0; i < beds.length; i++) for (let j = i + 1; j < beds.length; j++) expect(Math.abs(beds[i]!.t.x - beds[j]!.t.x)).toBeGreaterThan(beds[i]!.t.hv + beds[j]!.t.hv);
    // fence metres per 100 m of street and beds per 100 m inside the blueprint's ranges (60 to 80, 4 to 5)
    const per100 = beds.reduce((s, b) => s + b.fenceM, 0);
    expect(per100).toBeGreaterThanOrEqual(60);
    expect(per100).toBeLessThanOrEqual(90);
  });

  it('audits the final placements: a prop in a lane, on a crossing or in a doorway is counted', () => {
    const placed = [
      { k: 'traffic_cone', x: 5, z: 2, yaw: 0, s: 1, area: 'a', cls: 'c' },
      { k: 'traffic_cone', x: 5, z: 9, yaw: 0, s: 1, area: 'a', cls: 'c' },
      { k: 'plot_bench', x: 50, z: 2, yaw: 0, s: 1, area: 'b', cls: 'c' },
    ];
    const a = auditPlaced(placed, DATA, (_x, z) => z > 4, (x) => (x > 45 && x < 55 ? 3 : 0));
    expect(a.a).toEqual({ n: 2, lane: 1, crossing: 0, junction: 0, doorway: 0, view: 0, kerb: 0 });
    expect(a.b!.doorway).toBe(1);
  });
});

describe('owner 2026-11-24: shelters off the kerb, jaali beds closed all round (P2-321)', () => {
  // a footpath z 0 to 4, its kerb stone z 4 to 4.3, the road past it
  const onKerbway = (_x: number, z: number): boolean => z >= 4;
  it('counts a bus shelter whose plinth reaches the kerb or comes nearer than its kerb_m, and not one set back', () => {
    const km = DATA.kinds.bus_stop!.kerb_m!;
    expect(km).toBeGreaterThanOrEqual(0.25);
    // the front (-Z of the kind) to the road (+z): yaw pi; the plinth 1.18 m deep either side of its middle
    const at = (z: number) => ({ k: 'bus_stop', x: 10, z, yaw: Math.PI, s: 1, area: 'pd01_crossing', cls: 'c' });
    const over = kerbOverhangs([at(3.2), at(2.75), at(2.5)], DATA, onKerbway);
    expect(over.map((o) => o.z)).toEqual([3.2, 2.75]);
    expect(over[0]!.clear).toBe(0);
    expect(over[1]!.clear).toBeGreaterThan(0);
    expect(over[1]!.clear).toBeLessThan(km);
    expect(kerbClear(onKerbway, 10, 2.5, 0, 1, 1.18, 3.22, km)).toBe(true);
    expect(kerbClear(onKerbway, 10, 2.9, 0, 1, 1.18, 3.22, 0)).toBe(false);
    // the audit counts them in their area
    const a = auditPlaced([at(3.2)], DATA, () => false, () => 0, over.slice(0, 1));
    expect(a.pd01_crossing!.kerb).toBe(1);
    // a kind without kerb_m is never counted
    expect(kerbOverhangs([{ ...at(3.9), k: 'plot_bench' }], DATA, onKerbway)).toEqual([]);
  });

  /** A median strip z 0 to `wid` along x 0 to 14 (one piece), boxes taken [x0, z0, x1, z1] (a lamp pole's pad). */
  const median = (wid: number, taken: [number, number, number, number][] = []) => {
    const own: Try[] = [];
    const fit: FitFn = (t: Try, take = true) => {
      for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]] as const) {
        const x = t.x + t.fx * t.hu * u - t.fz * t.hv * v;
        const z = t.z + t.fz * t.hu * u + t.fx * t.hv * v;
        if (z < -1e-6 || z > wid + 1e-6 || x < 0 || x > 14) return false;
      }
      const fp = { x: t.x, z: t.z, fx: t.fx, fz: t.fz, hu: t.hu, hv: t.hv };
      if (taken.some(([x0, z0, x1, z1]) => footOverlap(fp, { x: (x0 + x1) / 2, z: (z0 + z1) / 2, fx: 0, fz: 1, hu: (z1 - z0) / 2, hv: (x1 - x0) / 2 }, 0))) return false;
      if (own.some((q) => footOverlap(fp, q, 0.04))) return false;
      if (take) own.push(t);
      return true;
    };
    const spec = { ...(DATA as unknown as { medians: Record<string, MedianSpec> }).medians.pd01_chowk!, pattern: ['screens'] } as MedianSpec;
    const edges: Edge[] = [{ kind: 'planter:walk', pts: [[0, 0], [14, 0]], area: 'pd01_chowk' }];
    return layMedian(spec, edges, DATA, fit, () => wid);
  };

  it('closes the jaali ring round a screened bed: two side lines and a line across each end meeting at the corners', () => {
    const laid = median(4.5);
    const screens = laid.items.filter((p) => p.k === 'cc_jaali_screen');
    expect(laid.screenRings.length).toBe(1);
    const ring = laid.screenRings[0]!;
    expect(ring.laid).toBe(ring.want);
    const m = screensAcross(4.5, 0.8, 1.32, 0.12);
    expect(m).toBe(2);
    expect(screens.length).toBe(ring.want);
    const cz = 2.25;
    // the side lines face out across the strip (yaw 0 or pi), the end lines along it (yaw +-pi/2)
    const sides = screens.filter((p) => Math.abs(Math.sin(p.yaw)) < 1e-6);
    const ends = screens.filter((p) => Math.abs(Math.abs(Math.sin(p.yaw)) - 1) < 1e-6);
    expect(sides.length).toBe(ring.want - 2 * m);
    expect(ends.length).toBe(2 * m);
    const off = Math.max(...sides.map((p) => Math.abs(p.z - cz)));
    const lineEnd = Math.max(...sides.map((p) => Math.abs(p.x - ring.x))) + 0.66;
    for (const e of ends) {
      // just past the side lines' ends, the end line's outer plinths at the side lines' outer faces: no gap
      expect(Math.abs(Math.abs(e.x - ring.x) - (lineEnd + 0.12))).toBeLessThan(1e-6);
    }
    expect(Math.max(...ends.map((p) => Math.abs(p.z - cz))) + 0.66).toBeCloseTo(off + 0.12, 6);
    // both side lines hold the same screens: a symmetric ring round the middle
    expect(sides.filter((p) => p.z > cz).length).toBe(sides.length / 2);
  });

  it('moves the middle or shortens the lines where a lamp pole by the strip would break the ring, and keeps it closed', () => {
    // a pole's pad on the strip's edge by the middle: the ring of 5 screens a side at the middle meets it
    const laid = median(4.5, [[6.8, 3.3, 7.6, 4.5]]);
    const ring = laid.screenRings[0]!;
    expect(ring.laid).toBe(ring.want);
    const clean = median(4.5).screenRings[0]!;
    expect(ring.want < clean.want || Math.abs(ring.x - clean.x) > 0.4).toBe(true);
  });
});

describe('de-twin (P2-160)', () => {
  it('turns round kinds so no two of a kind near each other share their size and turn', () => {
    const r = rng(4);
    const placed = Array.from({ length: 120 }, (_, i) => ({ k: 'bollard_striped', x: (i % 40) * 2, z: Math.floor(i / 40) * 3, yaw: Math.floor(r() * 6) * 0.5, s: 0.95 + Math.floor(r() * 2) * 0.03, area: 'a', cls: 'c' }));
    const before = cloneCheck(placed.map((p, i) => ({ id: `b${i}`, cls: 'prop', kind: p.k, mesh: 'lib:b', x: p.x, y: 0, z: p.z, yaw: p.yaw, h: 1, scale: p.s, spread: null, front: true })), { cam: [40, 40, -60], target: [40, 0, 3], d: 60 });
    expect(before.clone.ok).toBe(false);
    expect(detwin(placed, DATA, 1)).toBeGreaterThan(50);
    const after = cloneCheck(placed.map((p, i) => ({ id: `b${i}`, cls: 'prop', kind: p.k, mesh: 'lib:b', x: p.x, y: 0, z: p.z, yaw: p.yaw, h: 1, scale: p.s, spread: null, front: true })), { cam: [40, 40, -60], target: [40, 0, 3], d: 60 });
    expect(after.clone.ok).toBe(true);
    expect(placed.every((p) => p.s >= 0.84 && p.s <= 1.16)).toBe(true);
  });
});

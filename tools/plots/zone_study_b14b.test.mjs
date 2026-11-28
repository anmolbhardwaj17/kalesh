// The B14 part 2 zone sheets (P2-609) on the real files: places ss07 (Rangrez Gali) and rl03 (Nawab Market) of
// harness/data/blueprints/india_gate_kartavya_path.json (held there like part 1, P2-608: the places draw nothing), the
// completed batch delta b14_delta, their facts, fixed views, board views, target board entries and the draft plan
// harness/state/plan_B14.json of the whole batch. Pure file reads; node built-ins only. The shape follows
// zone_study_b14a.test.mjs.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { checkBoard } from '../benchmark/target.mjs';
import { zoneGround } from './zone_ground.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const readJ = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const net = readJ('harness/design/map/roads/final_network.json');
const lib = readJ('harness/data/asset_library.json');
const zvAll = readJ('harness/data/zone_views.json');
const bm = readJ('harness/data/benchmark.json').views;
const board = readJ('harness/data/target_board.json');
const bp = readJ('harness/data/blueprints/india_gate_kartavya_path.json');
const d = bp.b14_delta;
const AREA = 'india_gate_kartavya_path';
const ZONES = {
  'SS-07': { key: 'ss07', board: 'ss07_rangrez_gali', tiles: ['-2_12'], eye: 7 },
  'RL-03': { key: 'rl03', board: 'rl03_nawab_market', tiles: ['-2_5', '-1_5'], eye: 7 },
};
const ALL = ['SS-01', 'SS-02', 'SS-03', 'SS-07', 'RL-03'];
const tileOf = (k) => `${Math.floor(k[0] / 0.25)}_${-Math.ceil(k[1] / 0.25)}`;
const known = new Set(lib.kinds.map((k) => k.id));
const pd01 = lib.sets['PD-01'].kinds;
const kindsOf = (list) => (list || []).map((x) => (typeof x === 'string' ? x : x.kind));
const planned = new Set();
for (const f of fs.readdirSync(path.join(ROOT, 'harness/data/blueprints')).filter((n) => n.endsWith('.json') && !n.startsWith('_'))) {
  const b = readJ(`harness/data/blueprints/${f}`);
  for (const [k, v] of Object.entries(b)) {
    if (k === 'b14_delta' || !v || typeof v !== 'object') continue;
    const dl = k.endsWith('_delta') ? v : v.delta;
    if (dl && Array.isArray(dl.props)) for (const kind of kindsOf(dl.props)) if (typeof dl.props[0] === 'object') planned.add(kind);
  }
}

describe('B14 part 2 zone sheets SS-07, RL-03 and the batch plan (P2-609)', () => {
  it('the batch delta is complete: five zones, exactly 6 new kinds (mural_end_wall the last), no slot left, every row with a known source; the places draw nothing', () => {
    expect(d).toMatchObject({ batch: 'B14', task: 'P2-609', part: 2, slots_left: 0 });
    expect(d.zones).toEqual(ALL);
    expect(d.props.map((x) => x.kind)).toEqual(['pavement_wait_mats', 'kit_hospital_front', 'haat_stall_thatch', 'veg_tree_banyan', 'garment_rack_rail', 'mural_end_wall']);
    for (const x of d.props) expect(known.has(x.kind) || planned.has(x.kind), x.kind).toBe(false);
    for (const x of [...d.props, ...d.library, ...d.polish]) { expect(Object.keys(lib.sources), x.kind).toContain(x.source); expect(pd01, x.kind).not.toContain(x.kind); }
    for (const x of d.library) expect(x.source, x.kind).toBe(lib.kinds.find((k) => k.id === x.kind).source);
    for (const x of d.shared) expect(planned.has(x.kind), x.kind).toBe(true);
    for (const x of [...d.props, ...d.shared, ...d.library, ...d.polish]) for (const z of x.zones) expect(ALL, x.kind).toContain(z);
    expect(d.props.find((x) => x.kind === 'mural_end_wall').what).toMatch(/never a copy of a real mural/);
    for (const z of Object.values(ZONES)) for (const k of ['blocks', 'clear', 'restyle']) expect(bp[z.key][k], `${z.key} ${k}`).toBeUndefined();
    expect(bp.blocks).toEqual([]);
    expect(JSON.stringify([bp.ss07, bp.rl03, d])).not.toMatch(/owner photo/i);
  });

  for (const [zone, z] of Object.entries(ZONES)) {
    const place = bp[z.key];
    const zv = zvAll[zone];
    describe(`${zone} (${z.key})`, () => {
      it('the place names its zone and task; every section piece is in the signed network with its signed width, in the zone tiles; anchors match their world points inside box_km', () => {
        expect(place).toMatchObject({ zone, task: 'P2-609' });
        expect(zv.report.blueprint).toBe(z.key);
        expect(zv.area).toBe(AREA);
        const seen = new Set();
        for (const l of place.section.lanes) {
          for (const id of l.pieces) { expect(net.pieces.some((p) => p.id === id), id).toBe(true); expect(seen.has(id), `${id} in two lanes`).toBe(false); seen.add(id); }
          const ws = l.pieces.flatMap((id) => net.pieces.filter((p) => p.id === id).map((p) => p.widthM));
          expect([Math.min(...ws), Math.max(...ws)], l.lane).toEqual(Array.isArray(l.width_m) ? l.width_m : [l.width_m, l.width_m]);
          expect(l.in_box_m, l.lane).toBeGreaterThan(0);
          for (const t of l.tile) expect(z.tiles, `${l.lane} ${t}`).toContain(t);
          expect(l.photo, l.lane).toMatch(/\d{4}-\d{2}-\d{2}|wanted \(online search|none/);
        }
        for (const [a, v] of Object.entries(place.anchors)) if (!a.startsWith('_')) {
          expect(v.world, a).toEqual([+(v.at[0] * 1000 + 621.6).toFixed(1), +(-(v.at[1] * 1000) + 467.2).toFixed(1)]);
          const [x0, x1, y0, y1] = zv.box_km;
          expect(v.at[0] >= x0 && v.at[0] <= x1 && v.at[1] >= y0 && v.at[1] <= y1, a).toBe(true);
          expect(place.plots.map((p) => p.id), a).toContain(v.plot);
        }
      });

      it('every per100m kind outside PD-01 is on the batch delta, its own delta names only batch kinds; every trade has its card, a new one its night card on the batch list', () => {
        const listed = new Set([...d.props, ...d.library, ...d.polish, ...d.shared].map((x) => x.kind));
        const mine = new Set([...d.props, ...d.library, ...d.polish, ...d.shared].filter((x) => x.zones.includes(zone)).map((x) => x.kind));
        for (const [g, rows] of Object.entries(place.per100m.props)) {
          if (g.startsWith('_')) continue;
          const flat = g === 'once' ? Object.values(rows).flatMap((o) => Object.entries(o)) : Object.entries(rows);
          for (const [k, r] of flat) {
            if (k.startsWith('_')) continue;
            expect(r[0] <= r[1], `${g} ${k}`).toBe(true);
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b14_delta`).toBe(true);
          }
        }
        for (const k of [...place.delta.props, ...place.delta.library, ...place.delta.polish, ...place.delta.shared]) expect(mine.has(k), `${k} names ${zone} on b14_delta`).toBe(true);
        const cards = new Set(d.trades_new.map((t) => t.card));
        expect(place.trades.rows.length).toBeGreaterThan(0);
        for (const t of place.trades.rows) expect(t.card, t.trade).toMatch(/^tex_room_[a-z_]+_net$/);
        for (const t of place.trades.rows.filter((x) => x.new)) { expect(cards.has(t.card), t.trade).toBe(true); expect(t.night, t.trade).toBe(t.card.replace(/_net$/, '_night')); }
        for (const p of place.plots) for (const tr of p.trades) expect(place.trades.rows.map((r) => r.trade), `${p.id} ${tr}`).toContain(tr);
        for (const [r, v] of Object.entries(zv.rings)) if (!r.startsWith('_')) { expect(place.per100m.props[v.group], r).toBeTruthy(); expect(v.m, r).toBeGreaterThan(0); }
        expect([...zv.places].sort()).toEqual(Object.keys(place.per100m.props.once).sort());
      });

      it(`${z.eye} eye views and 1 top view inside box_km and the zone tiles, each on walkable or drivable ground; the board carries every view in three lights at 15, 19 and 22 with dated photos on disk`, () => {
        expect(zv.views.filter((v) => v[3] >= 0)).toHaveLength(z.eye);
        expect(zv.views.filter((v) => v[3] === -1)).toHaveLength(1);
        const [x0, x1, y0, y1] = zv.box_km;
        for (const v of zv.views) {
          const k = [(v[1] - 621.6) / 1000, (467.2 - v[2]) / 1000];
          expect(k[0] >= x0 && k[0] <= x1 && k[1] >= y0 && k[1] <= y1, v[0]).toBe(true);
          expect(z.tiles, v[0]).toContain(tileOf(k));
        }
        const rows = zoneGround(zv, net.pieces, { offset: [621.6, 467.2] });
        for (const r of rows) expect(r.ok, `${r.name} ${r.ground.cls}`).toBe(true);
        expect(place.views.names).toEqual(zv.views.map((v) => v[0]));
        expect(Object.keys(zv.rows.row10.views).sort()).toEqual(zv.views.filter((v) => v[3] >= 0).map((v) => v[0]).sort());
        const mine = bm.filter((v) => v.zone === zone);
        expect(mine.map((v) => v.id).sort()).toEqual(zv.views.flatMap((v) => ['day', 'dusk', 'night'].map((l) => `${v[0]}_${l}`)).sort());
        for (const v of mine) {
          expect(v.id.startsWith(`${z.key}_`)).toBe(true);
          expect(v.area).toBe(AREA);
          expect({ day: 15, dusk: 19, night: 22 }[v.id.split('_').pop()]).toBe(v.time);
          expect(v.real.length).toBeGreaterThan(0);
          for (const r of v.real) expect(fs.existsSync(path.join(ROOT, r.file)), r.file).toBe(true);
        }
      });

      it('the facts file lists the zone and carries at least 3 of its facts with check null, each naming a plan task; its board entry is its own (no areas) with photo frames in three lights, night a labelled stand-in', () => {
        const facts = readJ(`harness/design/areas/${AREA}_layout_facts.json`);
        expect(facts.zones).toContain(zone);
        const own = facts.facts.filter((x) => x.id.startsWith(`${z.key}_`));
        expect(own.length).toBeGreaterThanOrEqual(3);
        for (const x of own) { expect(x).toMatchObject({ check: null }); expect(x.needs).toMatch(new RegExp(`B14-${zone.replace('-', '')}-[FADL]`)); }
        const e = board.districts.filter((x) => (x.zones || []).includes(zone));
        expect(e.map((x) => x.id)).toEqual([z.board]);
        expect(e[0].areas).toEqual([]);
        for (const l of ['day', 'dusk', 'night']) expect(e[0].lights[l].frames.filter((f) => f.kind === 'photo').length, l).toBeGreaterThan(0);
        expect(e[0].lights.night.wanted).toMatch(/online search/);
        for (const f of e[0].lights.night.frames.filter((x) => x.kind === 'photo')) expect(f.why).toMatch(/STAND-IN/);
      });
    });
  }

  it('the owner picks are placed: Lodhi Colony street art as the woman mural at the signed spot (real district listed), Nawab Market inside the Khan Market footprint; the edge items are named', () => {
    expect(bp.ss07.anchors.woman_mural.at).toEqual([-0.385, -3.06]);
    expect(bp.ss07.landmarks.lodhi_colony_street_art).toMatch(/owner pick/);
    expect(bp.ss07.landmarks.lodhi_colony_street_art).toMatch(/node\/10823999060/);
    expect(bp.ss07.landmarks.lodhi_colony_halt).toMatch(/150 m/);
    expect(bp.ss07.landmarks.chhota_phatak).toMatch(/P11-009/);
    expect(bp.rl03.anchors.middle_lane.at).toEqual([-0.323, -1.346]);
    expect(bp.rl03.anchors.cafe_hub.at).toEqual([-0.356, -1.322]);
    expect(bp.rl03.landmarks.khan_market).toMatch(/way\/80442501/);
    expect(bp.rl03.landmarks.nawab_market_metro).toMatch(/67 m/);
    expect(bp.rl03.section.lanes.find((l) => l.lane === 'middle').access.car).toBe(false);
  });

  it('the board stays valid with the stand-in nights of SS-07 and RL-03', () => {
    expect(checkBoard(board, { exists: (f) => !f.startsWith('harness/design/target/') || fs.existsSync(path.join(ROOT, f)) })).toEqual([]);
  });

  it('plan_B14.json: props, fronts, anchor, dressing and life for each of the five zones, lights and one gate; each task with 3 to 5 acceptance lines and a fixed view named, deps inside the plan or real ids; every fact task ref exists', () => {
    const plan = readJ('harness/state/plan_B14.json');
    expect(plan).toMatchObject({ batch: 'B14', task: 'P2-609', zones: ALL });
    const refs = new Set(plan.tasks.map((t) => t.ref));
    for (const r of ['B14-PROPS', 'B14-LIGHTS', 'B14-GATE']) expect(refs.has(r), r).toBe(true);
    for (const zn of ALL) for (const s of ['F', 'A', 'D', 'L']) expect(refs.has(`B14-${zn.replace('-', '')}-${s}`), `${zn} ${s}`).toBe(true);
    expect(refs.size).toBe(plan.tasks.length);
    for (const t of plan.tasks) {
      const views = new Set((t.zone ? [t.zone] : ALL).flatMap((zn) => zvAll[zn].views.map((v) => v[0])));
      expect(t.accept.length, t.ref).toBeGreaterThanOrEqual(3);
      expect(t.accept.length, t.ref).toBeLessThanOrEqual(5);
      expect([...views].some((v) => t.accept.join(' ').includes(v)), `${t.ref} names a fixed view of its zone`).toBe(true);
      for (const dep of t.deps) expect(refs.has(dep) || /^P\d+-\d+$/.test(dep), `${t.ref} dep ${dep}`).toBe(true);
    }
    const facts = readJ(`harness/design/areas/${AREA}_layout_facts.json`).facts;
    for (const f of facts) for (const r of (f.needs || '').match(/B14-[A-Z0-9]+-[A-Z]+/g) || []) expect(refs.has(r), `${f.id} ${r}`).toBe(true);
    expect(JSON.stringify(plan)).not.toMatch(/owner photo/i);
  });
});

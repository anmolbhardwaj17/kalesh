// The B8 zone sheets (P2-607) on the real files: places rls1 (Rajdhani Gymkhana), rls2 (Rajdhani Golf Club), rls3 (the
// bungalow on Amaltas Lane) and rl04 (Lodhi Garden corner) and the batch delta b8_delta of
// harness/data/blueprints/india_gate_kartavya_path.json (held there: the one drawn Lutyens area; its clear rings and
// restyle are unchanged and the places draw nothing), their facts, fixed views, board views, target board entries and
// harness/state/plan_B8.json. Pure file reads; node built-ins only. The shape follows zone_study_b11.test.mjs (P2-606).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { checkBoard } from '../benchmark/target.mjs';
import { zoneGround, layerPieces } from './zone_ground.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const readJ = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const net = readJ('harness/design/map/roads/final_network.json');
const lib = readJ('harness/data/asset_library.json');
const zvAll = readJ('harness/data/zone_views.json');
const bm = readJ('harness/data/benchmark.json').views;
const board = readJ('harness/data/target_board.json');
const bp = readJ('harness/data/blueprints/india_gate_kartavya_path.json');
const main = readJ('harness/data/blueprints/chandni_chowk_main.json');
const ito = readJ('harness/data/blueprints/ito.json');
const d = bp.b8_delta;
const AREA = 'india_gate_kartavya_path';
const ZONES = {
  'RL-S1': { key: 'rls1', board: 'rls1_rajdhani_gymkhana', tiles: ['-10_6'], eye: 4 },
  'RL-S2': { key: 'rls2', board: 'rls2_rajdhani_golf_club', tiles: ['2_7', '3_7', '4_7'], eye: 3 },
  'RL-S3': { key: 'rls3', board: 'rls3_amaltas_lane_bungalow', tiles: ['-5_3'], eye: 4 },
  'RL-04': { key: 'rl04', board: 'rl04_lodhi_garden', tiles: ['-5_8', '-4_8'], eye: 7 },
};
const tileOf = (k) => `${Math.floor(k[0] / 0.25)}_${-Math.ceil(k[1] / 0.25)}`;
const known = new Set(lib.kinds ? (Array.isArray(lib.kinds) ? lib.kinds.map((k) => k.id || k.kind) : Object.keys(lib.kinds)) : []);
const pd01 = lib.sets['PD-01'].kinds;
const kindsOf = (list) => (list || []).map((x) => (typeof x === 'string' ? x : x.kind));
const planned = new Set([main.pd02.delta.props, ito.b6_delta.props, ito.b7_delta.props].flatMap(kindsOf));

describe('B8 zone sheets RL-S1, RL-S2, RL-S3, RL-04 (P2-607)', () => {
  it('the holding blueprint draws what it drew before (2 clear rings, 1 restyle, no blocks) and no place draws; the batch delta names at most 6 new kinds, none in the library or planned, each with a known source; shared kinds are planned elsewhere', () => {
    expect(bp.area).toBe(AREA);
    expect(bp.blocks).toEqual([]);
    expect(bp.clear).toHaveLength(2);
    expect(bp.restyle).toHaveLength(1);
    for (const z of Object.values(ZONES)) for (const k of ['blocks', 'clear', 'restyle']) expect(bp[z.key][k], `${z.key} ${k}`).toBeUndefined();
    expect(d.zone).toBeUndefined();
    expect(d.zones).toEqual(Object.keys(ZONES));
    expect(d.props.length).toBeLessThanOrEqual(6);
    for (const x of [...d.props, ...d.library, ...d.polish]) {
      expect(Object.keys(lib.sources), x.kind).toContain(x.source);
      expect(pd01, x.kind).not.toContain(x.kind);
    }
    for (const x of d.props) expect(known.has(x.kind) || planned.has(x.kind), `${x.kind} is already a library or planned kind`).toBe(false);
    for (const x of d.library) expect(known.has(x.kind), `${x.kind} is no library kind`).toBe(true);
    for (const x of d.shared) expect(planned.has(x.kind), `${x.kind} is not planned elsewhere`).toBe(true);
    expect(d.trades_new).toEqual([]);
    expect(JSON.stringify([bp.rls1, bp.rls2, bp.rls3, bp.rl04, d])).not.toMatch(/owner photo/i);
  });

  for (const [zone, z] of Object.entries(ZONES)) {
    const place = bp[z.key];
    const zv = zvAll[zone];
    describe(`${zone} (${z.key})`, () => {
      it('the place names its zone and task; every section piece is in the signed network with its signed width, in the zone tiles; anchors match their world points inside box_km', () => {
        expect(place).toMatchObject({ zone, task: 'P2-607' });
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
        }
      });
      it('every per100m kind outside PD-01 is on the batch delta, its own delta names only batch kinds; no trade, so no card is wanted', () => {
        const listed = new Set([...d.props, ...d.library, ...d.polish, ...d.shared].map((x) => x.kind));
        for (const [g, rows] of Object.entries(place.per100m.props)) {
          if (g.startsWith('_')) continue;
          const flat = g === 'once' ? Object.values(rows).flatMap((o) => Object.entries(o)) : Object.entries(rows);
          for (const [k, r] of flat) {
            if (k.startsWith('_')) continue;
            expect(r[0] <= r[1], `${g} ${k}`).toBe(true);
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b8_delta`).toBe(true);
          }
        }
        for (const k of [...place.delta.props, ...place.delta.library, ...place.delta.polish, ...place.delta.shared]) expect(listed.has(k), k).toBe(true);
        expect(place.trades.rows).toEqual([]);
        for (const p of place.plots) expect(p.trades, p.id).toEqual([]);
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
        const rows = zoneGround(zv, [...net.pieces, ...layerPieces(zv, net.footLayers)], { offset: [621.6, 467.2] });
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
      it('the facts file lists the zone and carries at least 3 of its facts with check null; its board entry is its own (no areas) with photo frames in three lights', () => {
        const facts = readJ(`harness/design/areas/${AREA}_layout_facts.json`);
        expect(facts.zones).toContain(zone);
        const own = facts.facts.filter((x) => x.id.startsWith(`${z.key}_`));
        expect(own.length).toBeGreaterThanOrEqual(3);
        for (const x of own) expect(x).toMatchObject({ check: null });
        const e = board.districts.filter((x) => (x.zones || []).includes(zone));
        expect(e.map((x) => x.id)).toEqual([z.board]);
        expect(e[0].areas).toEqual([]);
        for (const l of ['day', 'dusk', 'night']) expect(e[0].lights[l].frames.filter((f) => f.kind === 'photo').length, l).toBeGreaterThan(0);
      });
    });
  }

  it('mission sets get 3 or 4 eye views of the outside only; RL-S3 counts its set lane, RL-04 its garden walk RL-L5; the RL-S2 box is widened east to hold its gate road', () => {
    for (const zn of ['RL-S1', 'RL-S2', 'RL-S3']) { const n = zvAll[zn].views.filter((v) => v[3] >= 0).length; expect(n >= 3 && n <= 4, zn).toBe(true); }
    expect(zvAll['RL-S3'].walk_status).toEqual(['set']);
    expect(zvAll['RL-04'].walk_layers).toEqual(['RL-L5']);
    expect(net.footLayers.some((l) => l.id === 'RL-L5')).toBe(true);
    expect(zvAll['RL-S2'].box_km).toEqual([0.5, 1.1, -2, -1.75]);
    expect(zvAll['RL-S2']._note).toMatch(/widened east/);
  });

  it('the anchors sit at their OSM spots: Bara Gumbad and Shish Gumbad (owner pick) in RL-04, the fairway tomb in RL-S2; the tombs outside the box are listed', () => {
    expect(bp.rl04.anchors.big_dome).toMatchObject({ at: [-0.892, -2.199], osm: 'way/220693076', wikidata: 'Q11914956' });
    expect(bp.rl04.anchors.glazed_dome).toMatchObject({ at: [-0.907, -2.121], osm: 'way/163779658', wikidata: 'Q22077087' });
    expect(bp.rls2.anchors.fairway_tomb).toMatchObject({ at: [0.647, -1.972], osm: 'way/1394471611' });
    expect(bp.rl04.landmarks.sikandar_lodi_tomb).toMatch(/way\/359512682/);
    expect(bp.rl04.landmarks.muhammad_shah_tomb).toMatch(/way\/243175581/);
    expect(bp.rls1.landmarks.teen_murti_roundabout).toMatch(/123 m/);
    expect(bp.rls2.landmarks.oberoi_flyover).toMatch(/293 m/);
    expect(bp.rl04.landmarks.edge_items).toMatch(/Safdarjung Road roundabout/);
  });

  it('the board stays valid with the stand-in lights of RL-S1, RL-S2 and RL-S3, each labelled with a wanted line', () => {
    expect(checkBoard(board, { exists: (f) => !f.startsWith('harness/design/target/') || fs.existsSync(path.join(ROOT, f)) })).toEqual([]);
    for (const [id, lights] of [['rls1_rajdhani_gymkhana', ['dusk', 'night']], ['rls3_amaltas_lane_bungalow', ['dusk', 'night']], ['rls2_rajdhani_golf_club', ['dusk']]]) {
      const e = board.districts.find((x) => x.id === id);
      for (const l of lights) {
        expect(e.lights[l].wanted, `${id} ${l}`).toMatch(/online search/);
        for (const f of e.lights[l].frames.filter((x) => x.kind === 'photo')) expect(f.why).toMatch(/STAND-IN/);
      }
    }
  });

  it('plan_B8.json: build and gate tasks for the four zones, each with 3 to 5 acceptance lines, its fixed views named, deps inside the plan or real ids', () => {
    const plan = readJ('harness/state/plan_B8.json');
    expect(plan).toMatchObject({ batch: 'B8', task: 'P2-607' });
    const refs = new Set(plan.tasks.map((t) => t.ref));
    for (const r of ['B8-PROPS', 'B8-LIGHTS', 'B8-GATE']) expect(refs.has(r), r).toBe(true);
    const views = new Set(Object.keys(ZONES).flatMap((zn) => zvAll[zn].views.map((v) => v[0])));
    for (const t of plan.tasks) {
      expect(t.accept.length, t.ref).toBeGreaterThanOrEqual(3);
      expect(t.accept.length, t.ref).toBeLessThanOrEqual(5);
      expect([...views].some((v) => t.accept.join(' ').includes(v)), `${t.ref} names a fixed view`).toBe(true);
      for (const dep of t.deps) expect(refs.has(dep) || /^P\d+-\d+$/.test(dep), `${t.ref} dep ${dep}`).toBe(true);
    }
    for (const zn of ['RLS1', 'RLS2', 'RLS3']) for (const s of ['F', 'A', 'D']) expect(refs.has(`B8-${zn}-${s}`), `${zn} ${s}`).toBe(true);
    for (const s of ['F', 'A', 'D', 'L']) expect(refs.has(`B8-RL04-${s}`), `RL04 ${s}`).toBe(true);
    expect(JSON.stringify(plan)).not.toMatch(/owner photo/i);
  });
});

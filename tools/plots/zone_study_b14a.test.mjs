// The B14 part 1 zone sheets (P2-608) on the real files: places ss01 (AIIMS gates and the Seva hospital), ss02 (Fauji
// Market and Rajdhani Haat) and ss03 (Nalini Nagar Market) and the batch delta b14_delta of
// harness/data/blueprints/india_gate_kartavya_path.json (held there like B8: the one drawn Lutyens area; its clear rings and
// restyle are unchanged and the places draw nothing), their facts, fixed views, board views and target board entries.
// Part 2 (P2-609) adds SS-07 and RL-03 to b14_delta and writes plan_B14.json. Pure file reads; node built-ins only. The
// shape follows zone_study_b8.test.mjs (P2-607) and zone_study_b11.test.mjs (P2-606).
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
  'SS-01': { key: 'ss01', future: 'aiims_gates', board: 'ss01_aiims_gates', tiles: ['-7_16', '-7_15', '-6_16', '-6_15'], eye: 7 },
  'SS-02': { key: 'ss02', future: 'fauji_haat', board: 'ss02_fauji_haat', tiles: ['-7_13', '-6_13'], eye: 7 },
  'SS-03': { key: 'ss03', future: 'nalini_nagar_market', board: 'ss03_nalini_nagar_market', tiles: ['-11_12', '-10_12'], eye: 7 },
};
const tileOf = (k) => `${Math.floor(k[0] / 0.25)}_${-Math.ceil(k[1] / 0.25)}`;
const known = new Set(lib.kinds.map((k) => k.id));
const pd01 = lib.sets['PD-01'].kinds;
const kindsOf = (list) => (list || []).map((x) => (typeof x === 'string' ? x : x.kind));
// every kind another study planned (the deltas of all blueprints but this batch's own)
const planned = new Set();
for (const f of fs.readdirSync(path.join(ROOT, 'harness/data/blueprints')).filter((n) => n.endsWith('.json') && !n.startsWith('_'))) {
  const b = readJ(`harness/data/blueprints/${f}`);
  for (const [k, v] of Object.entries(b)) {
    if (k === 'b14_delta' || !v || typeof v !== 'object') continue;
    const dl = k.endsWith('_delta') ? v : v.delta;
    if (dl && Array.isArray(dl.props)) for (const kind of kindsOf(dl.props)) if (typeof dl.props[0] === 'object') planned.add(kind);
  }
}

describe('B14 part 1 zone sheets SS-01, SS-02, SS-03 (P2-608)', () => {
  it('the holding blueprint draws what it drew before (2 clear rings, 1 restyle, no blocks) and no place draws; the batch delta names at most 6 new kinds (5 from part 1, the last from part 2), none in the library or planned, each with a known source; shared kinds are planned elsewhere', () => {
    expect(bp.area).toBe(AREA);
    expect(bp.blocks).toEqual([]);
    expect(bp.clear).toHaveLength(2);
    expect(bp.restyle).toHaveLength(1);
    for (const z of Object.values(ZONES)) for (const k of ['blocks', 'clear', 'restyle']) expect(bp[z.key][k], `${z.key} ${k}`).toBeUndefined();
    expect(d.zone).toBeUndefined();
    expect(d).toMatchObject({ batch: 'B14' });
    expect(d.zones.slice(0, 3)).toEqual(Object.keys(ZONES)); // part 2 (P2-609) appends SS-07 and RL-03
    expect(d.props.length).toBeLessThanOrEqual(6);
    expect(d.props.length + d.slots_left).toBe(6);
    for (const x of [...d.props, ...d.library, ...d.polish]) {
      expect(Object.keys(lib.sources), x.kind).toContain(x.source);
      expect(pd01, x.kind).not.toContain(x.kind);
    }
    for (const x of d.props) expect(known.has(x.kind) || planned.has(x.kind), `${x.kind} is already a library or planned kind`).toBe(false);
    for (const x of d.library) { expect(known.has(x.kind), `${x.kind} is no library kind`).toBe(true); expect(x.source, x.kind).toBe(lib.kinds.find((k) => k.id === x.kind).source); }
    for (const x of d.shared) expect(planned.has(x.kind), `${x.kind} is not planned elsewhere`).toBe(true);
    const part1 = d.trades_new.filter((t) => ZONES[t.zones[0]]);
    for (const t of part1) { expect(t.area).toBe(ZONES[t.zones[0]].future); expect(t.card).toBe(`tex_room_${t.area}_${t.trade}_net`); expect(t.night).toBe(`tex_room_${t.area}_${t.trade}_night`); }
    expect(part1.map((t) => t.trade).sort()).toEqual(['craft', 'food_counter', 'lab', 'lodge', 'photocopy', 'provisions', 'trinkets']);
    expect(JSON.stringify([bp.ss01, bp.ss02, bp.ss03, d])).not.toMatch(/owner photo/i);
  });

  for (const [zone, z] of Object.entries(ZONES)) {
    const place = bp[z.key];
    const zv = zvAll[zone];
    describe(`${zone} (${z.key})`, () => {
      it('the place names its zone and task; every section piece is in the signed network with its signed width, in the zone tiles; anchors match their world points inside box_km', () => {
        expect(place).toMatchObject({ zone, task: 'P2-608' });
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

      it('every per100m kind outside PD-01 is on the batch delta, its own delta names only batch kinds; every trade has its card, a new one its night card on the batch list', () => {
        const listed = new Set([...d.props, ...d.library, ...d.polish, ...d.shared].map((x) => x.kind));
        for (const [g, rows] of Object.entries(place.per100m.props)) {
          if (g.startsWith('_')) continue;
          const flat = g === 'once' ? Object.values(rows).flatMap((o) => Object.entries(o)) : Object.entries(rows);
          for (const [k, r] of flat) {
            if (k.startsWith('_')) continue;
            expect(r[0] <= r[1], `${g} ${k}`).toBe(true);
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b14_delta`).toBe(true);
          }
        }
        for (const k of [...place.delta.props, ...place.delta.library, ...place.delta.polish, ...place.delta.shared]) expect(listed.has(k), k).toBe(true);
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

  it('the owner picks are placed or listed: Safdarjung Hospital gate at its OSM node in SS-01 (blocks west of the box), Fauji Market at the signed covered lanes gate, Safdarjung Tomb listed outside our streets; the edge items are named', () => {
    expect(bp.ss01.anchors.safdarjung_gate).toMatchObject({ at: [-1.718, -4.026], osm: 'node/5595955621' });
    expect(bp.ss01.landmarks.safdarjung_hospital).toMatch(/way\/454523330/);
    expect(bp.ss02.anchors.fauji_market.at).toEqual([-1.46, -3.36]);
    expect(bp.ss02.landmarks.ina_market).toMatch(/owner pick/);
    expect(bp.ss03.landmarks.safdarjung_tomb).toMatch(/outside our streets/);
    expect(bp.ss03.landmarks.safdarjung_tomb).toMatch(/559 m/);
    expect(bp.ss01.landmarks.aiims_flyover).toMatch(/edge item/);
    expect(bp.ss02.landmarks.barapullah_west_end).toMatch(/edge item/);
    expect(bp.ss03.landmarks.safdarjung_halt).toMatch(/150 m/);
    expect(bp.ss03.landmarks.nalini_nagar_halt).toMatch(/\[-2\.75, -3\.0\]/);
    expect(bp.ss01.sightlines.find((s) => s.id === 'respect').rule).toMatch(/no faces/);
  });

  it('the board stays valid with the stand-in lights of SS-01 (dusk), SS-02 (night) and SS-03 (dusk), each labelled with a wanted line', () => {
    expect(checkBoard(board, { exists: (f) => !f.startsWith('harness/design/target/') || fs.existsSync(path.join(ROOT, f)) })).toEqual([]);
    for (const [id, l] of [['ss01_aiims_gates', 'dusk'], ['ss02_fauji_haat', 'night'], ['ss03_nalini_nagar_market', 'dusk']]) {
      const e = board.districts.find((x) => x.id === id);
      expect(e.lights[l].wanted, `${id} ${l}`).toMatch(/online search/);
      for (const f of e.lights[l].frames.filter((x) => x.kind === 'photo')) expect(f.why).toMatch(/STAND-IN/);
    }
  });
});

// The B24 zone sheets (P2-604) on the real files: place st02 of harness/data/blueprints/gb_road_ajmeri_gate.json, places
// st03 and st05 and the batch delta b24_delta of the new harness/data/blueprints/paharganj_station.json (neither draws:
// no blocks, clear or restyle), their facts, fixed views, board views, target board entries and harness/state/plan_B24.json.
// Pure file reads; node built-ins only. The shape follows the B12 block of zone_study.test.mjs (P2-601).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { checkBoard } from '../benchmark/target.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const readJ = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const net = readJ('harness/design/map/roads/final_network.json');
const lib = readJ('harness/data/asset_library.json');
const zvAll = readJ('harness/data/zone_views.json');
const bm = readJ('harness/data/benchmark.json').views;
const board = readJ('harness/data/target_board.json');
const gb = readJ('harness/data/blueprints/gb_road_ajmeri_gate.json');
const ph = readJ('harness/data/blueprints/paharganj_station.json');
const main = readJ('harness/data/blueprints/chandni_chowk_main.json');
const galis = readJ('harness/data/blueprints/chandni_chowk_galis.json');
const cpi = readJ('harness/data/blueprints/cp_inner_circle.json');
const d = ph.b24_delta;
const ZONES = { 'ST-02': { key: 'st02', bp: gb, area: 'gb_road_ajmeri_gate', facts: 'gb_road_ajmeri_gate_layout_facts.json', tiles: ['-3_-16', '-4_-17', '-3_-17'] }, 'ST-03': { key: 'st03', bp: ph, area: 'paharganj_station', facts: 'paharganj_station_layout_facts.json', tiles: ['-7_-13', '-6_-13', '-5_-13'] }, 'ST-05': { key: 'st05', bp: ph, area: 'paharganj_station', facts: 'paharganj_station_layout_facts.json', tiles: ['-6_-14', '-5_-14'] } };
const tileOf = (k) => `${Math.floor(k[0] / 0.25)}_${-Math.ceil(k[1] / 0.25)}`;
const known = new Set(lib.kinds ? (Array.isArray(lib.kinds) ? lib.kinds.map((k) => k.id || k.kind) : Object.keys(lib.kinds)) : []);
const pd01 = lib.sets['PD-01'].kinds;
const planned = new Set([...main.pd02.delta.props, ...galis.pd07.delta.props, ...galis.b1_delta.props, ...galis.b2_delta.props, ...galis.b3_delta.props, ...cpi.b4_delta.props, ...gb.st01.delta.props].map((x) => (typeof x === 'string' ? x : x.kind)));

describe('B24 zone sheets ST-02, ST-03, ST-05 (P2-604)', () => {
  it('neither blueprint draws; the batch delta names at most 6 new kinds, none in the library or planned, each with a known source; shared kinds are planned elsewhere; no owner photo is wanted', () => {
    for (const b of [gb, ph]) { expect(b.blocks).toEqual([]); expect(b.restyle).toBeUndefined(); expect(b.clear).toBeUndefined(); }
    expect(ph.area).toBe('paharganj_station');
    expect(d.zone).toBeUndefined();
    expect(d.zones).toEqual(['ST-02', 'ST-03', 'ST-05']);
    expect(d.props.length).toBeLessThanOrEqual(6);
    for (const x of [...d.props, ...d.library, ...d.polish]) {
      expect(Object.keys(lib.sources), x.kind).toContain(x.source);
      expect(pd01, x.kind).not.toContain(x.kind);
    }
    for (const x of d.props) expect(known.has(x.kind) || planned.has(x.kind), `${x.kind} is already a library or planned kind`).toBe(false);
    for (const x of d.library) expect(known.has(x.kind), `${x.kind} is no library kind`).toBe(true);
    for (const x of d.shared) expect(planned.has(x.kind), `${x.kind} is not planned elsewhere`).toBe(true);
    for (const t of d.trades_new) { expect(t.card).toBe(`tex_room_${t.area}_${t.trade}_net`); expect(t.night).toBe(`tex_room_${t.area}_${t.trade}_night`); expect(t.area).toBe(ZONES[t.zone].area); }
    expect(JSON.stringify([gb.st02, ph.st03, ph.st05, d])).not.toMatch(/owner photo/i);
  });

  for (const [zone, z] of Object.entries(ZONES)) {
    const place = z.bp[z.key];
    const zv = zvAll[zone];
    describe(`${zone} (${z.key})`, () => {
      it('the place names its zone and task; every section piece is in the signed network with its signed width, in the zone tiles; anchors match their world points', () => {
        expect(place).toMatchObject({ zone, task: 'P2-604' });
        expect(zv.report.blueprint).toBe(z.key);
        expect(zv.area).toBe(z.area);
        const seen = new Set();
        for (const l of place.section.lanes) {
          for (const id of l.pieces) { expect(net.pieces.some((p) => p.id === id), id).toBe(true); expect(seen.has(id), `${id} in two lanes`).toBe(false); seen.add(id); }
          const ws = l.pieces.flatMap((id) => net.pieces.filter((p) => p.id === id).map((p) => p.widthM));
          expect([Math.min(...ws), Math.max(...ws)], l.lane).toEqual(Array.isArray(l.width_m) ? l.width_m : [l.width_m, l.width_m]);
          expect(l.in_box_m, l.lane).toBeGreaterThan(0);
          for (const t of l.tile) expect(z.tiles, `${l.lane} ${t}`).toContain(t);
          expect(l.photo, l.lane).toMatch(/\d{4}-\d{2}-\d{2}|wanted \(online search\)/);
        }
        for (const [a, v] of Object.entries(place.anchors)) if (!a.startsWith('_')) expect(v.world, a).toEqual([+(v.at[0] * 1000 + 621.6).toFixed(1), +(-(v.at[1] * 1000) + 467.2).toFixed(1)]);
      });
      it('every per100m kind outside PD-01 is on the batch delta, its own delta names only batch kinds, every trade has its card', () => {
        const listed = new Set([...d.props, ...d.library, ...d.polish, ...d.shared].map((x) => x.kind));
        for (const [g, rows] of Object.entries(place.per100m.props)) {
          if (g.startsWith('_')) continue;
          const flat = g === 'once' ? Object.values(rows).flatMap((o) => Object.entries(o)) : Object.entries(rows);
          for (const [k, r] of flat) {
            if (k.startsWith('_')) continue;
            expect(r[0] <= r[1], `${g} ${k}`).toBe(true);
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b24_delta`).toBe(true);
          }
        }
        for (const k of [...place.delta.props, ...place.delta.library, ...place.delta.polish, ...place.delta.shared]) expect(listed.has(k), k).toBe(true);
        const cards = new Set(d.trades_new.map((t) => t.card));
        for (const t of place.trades.rows) expect(t.card, t.trade).toMatch(/^tex_room_[a-z_]+_net$/);
        for (const t of place.trades.rows.filter((x) => x.new)) { expect(cards.has(t.card), t.trade).toBe(true); expect(t.night, t.trade).toBe(t.card.replace(/_net$/, '_night')); }
        for (const p of place.plots) for (const tr of p.trades) expect(place.trades.rows.map((r) => r.trade), `${p.id} ${tr}`).toContain(tr);
        for (const [r, v] of Object.entries(zv.rings)) if (!r.startsWith('_')) { expect(place.per100m.props[v.group], r).toBeTruthy(); expect(v.m, r).toBeGreaterThan(0); }
        expect([...zv.places].sort()).toEqual(Object.keys(place.per100m.props.once).sort());
      });
      it('7 eye views and 1 top view inside box_km and the zone tiles; the board carries every view in three lights at 15, 19 and 22 with dated photos on disk', () => {
        expect(zv.views.filter((v) => v[3] >= 0)).toHaveLength(7);
        expect(zv.views.filter((v) => v[3] === -1)).toHaveLength(1);
        const [x0, x1, y0, y1] = zv.box_km;
        for (const v of zv.views) {
          const k = [(v[1] - 621.6) / 1000, (467.2 - v[2]) / 1000];
          expect(k[0] >= x0 && k[0] <= x1 && k[1] >= y0 && k[1] <= y1, v[0]).toBe(true);
          expect(z.tiles, v[0]).toContain(tileOf(k));
        }
        expect(place.views.names).toEqual(zv.views.map((v) => v[0]));
        const mine = bm.filter((v) => v.zone === zone);
        expect(mine.map((v) => v.id).sort()).toEqual(zv.views.flatMap((v) => ['day', 'dusk', 'night'].map((l) => `${v[0]}_${l}`)).sort());
        for (const v of mine) {
          expect(v.id.startsWith(`${z.key}_`)).toBe(true);
          expect(v.area).toBe(z.area);
          expect({ day: 15, dusk: 19, night: 22 }[v.id.split('_').pop()]).toBe(v.time);
          expect(v.real.length).toBeGreaterThan(0);
          for (const r of v.real) expect(fs.existsSync(path.join(ROOT, r.file)), r.file).toBe(true);
        }
      });
      it('the facts file lists the zone and carries at least 3 of its facts with check null; its board entry is its own (no areas) with photo frames in three lights', () => {
        const facts = readJ(`harness/design/areas/${z.facts}`);
        expect(facts.zones).toContain(zone);
        const own = facts.facts.filter((x) => x.id.startsWith(`${z.key}_`));
        expect(own.length).toBeGreaterThanOrEqual(3);
        for (const x of own) expect(x).toMatchObject({ check: null });
        const e = board.districts.filter((x) => (x.zones || []).includes(zone));
        expect(e).toHaveLength(1);
        expect(e[0].areas).toEqual([]);
        for (const l of ['day', 'dusk', 'night']) expect(e[0].lights[l].frames.filter((f) => f.kind === 'photo').length, l).toBeGreaterThan(0);
      });
    });
  }

  it('GB Road keeps the respect rule: no view, plot or delta row names the upper floors\' life', () => {
    const text = JSON.stringify([gb.st02, zvAll['ST-02'], bm.filter((v) => v.zone === 'ST-02'), board.districts.find((x) => x.id === 'st02_gb_road')]);
    expect(text).not.toMatch(/brothel|kotha|sex|prostitut|red light/i);
    expect(gb.st02._doc).toMatch(/Respect rule/);
  });

  it('the owner picks sit at their OSM spots: Imperial Cinema 71 m west of the ST-03 box, Sheila Cinema in ST-04 north of the ST-05 box', () => {
    const imp = ph.st03.landmarks.imperial_cinema;
    expect(imp.at).toEqual([-1.821, 3.132]);
    expect(imp.source).toMatch(/node\/974361599/);
    expect(Math.round((zvAll['ST-03'].box_km[0] - imp.at[0]) * 1000)).toBe(71);
    const sh = ph.st05.landmarks.sheila_cinema;
    expect(sh.source).toMatch(/way\/351385942/);
    expect(sh.at[1]).toBeGreaterThan(zvAll['ST-05'].box_km[3]);
    expect(tileOf(sh.at)).toBe('-5_-15');
  });

  it('the board stays valid with the stand-in lights of ST-02 and ST-05, each labelled with a wanted line', () => {
    expect(checkBoard(board, { exists: (f) => !f.startsWith('harness/design/target/') || fs.existsSync(path.join(ROOT, f)) })).toEqual([]);
    for (const [id, lights] of [['st02_gb_road', ['dusk', 'night']], ['st05_gali_imli_wali', ['night']]]) {
      const e = board.districts.find((x) => x.id === id);
      for (const l of lights) {
        expect(e.lights[l].wanted, `${id} ${l}`).toMatch(/online search/);
        for (const f of e.lights[l].frames.filter((x) => x.kind === 'photo')) expect(f.why).toMatch(/STAND-IN/);
      }
    }
  });

  it('plan_B24.json: build and gate tasks for the three zones, each with 3 to 5 acceptance lines, its fixed views named, deps inside the plan or real ids', () => {
    const plan = readJ('harness/state/plan_B24.json');
    expect(plan).toMatchObject({ batch: 'B24', task: 'P2-604' });
    const refs = new Set(plan.tasks.map((t) => t.ref));
    for (const r of ['B24-PROPS', 'B24-LIGHTS', 'B24-GATE', 'B24-ST03-E']) expect(refs.has(r), r).toBe(true);
    const views = new Set(Object.keys(ZONES).flatMap((zn) => zvAll[zn].views.map((v) => v[0])));
    for (const t of plan.tasks) {
      expect(t.accept.length, t.ref).toBeGreaterThanOrEqual(3);
      expect(t.accept.length, t.ref).toBeLessThanOrEqual(5);
      expect([...views].some((v) => t.accept.join(' ').includes(v)), `${t.ref} names a fixed view`).toBe(true);
      for (const dep of t.deps) expect(refs.has(dep) || /^P\d+-\d+$/.test(dep), `${t.ref} dep ${dep}`).toBe(true);
    }
    for (const zn of ['ST02', 'ST03', 'ST05']) for (const s of ['F', 'A', 'D', 'L']) expect(refs.has(`B24-${zn}-${s}`), `${zn} ${s}`).toBe(true);
    expect(JSON.stringify(plan)).not.toMatch(/owner photo/i);
  });
});

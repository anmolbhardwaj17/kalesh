// The B11 zone sheets (P2-606) on the real files: places kg02 (Kashmere Gate and Purza Bazaar) and kg03 (Kashti Ghat)
// and the batch delta b11_delta of harness/data/blueprints/chandni_chowk_galis.json (it draws nothing: no blocks, clear or
// restyle; neither zone has a drawn area yet), their facts, fixed views, board views, target board entries and
// harness/state/plan_B11.json. Pure file reads; node built-ins only. The shape follows zone_study_b24.test.mjs (P2-604).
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
const galis = readJ('harness/data/blueprints/chandni_chowk_galis.json');
const main = readJ('harness/data/blueprints/chandni_chowk_main.json');
const ito = readJ('harness/data/blueprints/ito.json');
const d = galis.b11_delta;
const ZONES = {
  'KG-02': { key: 'kg02', area: 'kashmere_gate_purza_bazaar', board: 'kg02_purza_bazaar', tiles: ['-1_-24', '0_-24'], eye: 8 },
  'KG-03': { key: 'kg03', area: 'kashti_ghat', board: 'kg03_kashti_ghat', tiles: ['3_-23', '4_-23'], eye: 7 },
};
const tileOf = (k) => `${Math.floor(k[0] / 0.25)}_${-Math.ceil(k[1] / 0.25)}`;
const known = new Set(lib.kinds ? (Array.isArray(lib.kinds) ? lib.kinds.map((k) => k.id || k.kind) : Object.keys(lib.kinds)) : []);
const pd01 = lib.sets['PD-01'].kinds;
const kindsOf = (list) => (list || []).map((x) => (typeof x === 'string' ? x : x.kind));
const planned = new Set([main.pd02.delta.props, galis.pd07.delta.props, galis.b1_delta.props, galis.b2_delta.props, galis.b3_delta.props, ito.b6_delta.props, ito.b7_delta.props].flatMap(kindsOf));

describe('B11 zone sheets KG-02, KG-03 (P2-606)', () => {
  it('the holding blueprint still draws nothing; the batch delta names at most 6 new kinds, none in the library or planned, each with a known source; shared kinds are planned elsewhere; no owner photo is wanted', () => {
    expect(galis.area).toBe('chandni_chowk_galis');
    expect(galis.blocks).toEqual([]);
    expect(galis.restyle).toBeUndefined();
    expect(galis.clear).toBeUndefined();
    expect(d.zone).toBeUndefined();
    expect(d.zones).toEqual(['KG-02', 'KG-03']);
    expect(d.props.length).toBeLessThanOrEqual(6);
    for (const x of [...d.props, ...d.library, ...d.polish]) {
      expect(Object.keys(lib.sources), x.kind).toContain(x.source);
      expect(pd01, x.kind).not.toContain(x.kind);
    }
    for (const x of d.props) expect(known.has(x.kind) || planned.has(x.kind), `${x.kind} is already a library or planned kind`).toBe(false);
    for (const x of d.library) expect(known.has(x.kind), `${x.kind} is no library kind`).toBe(true);
    for (const x of d.shared) expect(planned.has(x.kind), `${x.kind} is not planned elsewhere`).toBe(true);
    for (const t of d.trades_new) { expect(t.card).toBe(`tex_room_${t.area}_${t.trade}_net`); expect(t.night).toBe(`tex_room_${t.area}_${t.trade}_night`); expect(t.area).toBe(ZONES[t.zones[0]].area); }
    expect(JSON.stringify([galis.kg02, galis.kg03, d])).not.toMatch(/owner photo/i);
  });

  for (const [zone, z] of Object.entries(ZONES)) {
    const place = galis[z.key];
    const zv = zvAll[zone];
    describe(`${zone} (${z.key})`, () => {
      it('the place names its zone and task; every section piece is in the signed network with its signed width, in the zone tiles; anchors match their world points', () => {
        expect(place).toMatchObject({ zone, task: 'P2-606' });
        expect(zv.report.blueprint).toBe(z.key);
        expect(zv.area).toBe('chandni_chowk_galis');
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
      it('every per100m kind outside PD-01 is on the batch delta, its own delta names only batch kinds, every trade has its card', () => {
        const listed = new Set([...d.props, ...d.library, ...d.polish, ...d.shared].map((x) => x.kind));
        for (const [g, rows] of Object.entries(place.per100m.props)) {
          if (g.startsWith('_')) continue;
          const flat = g === 'once' ? Object.values(rows).flatMap((o) => Object.entries(o)) : Object.entries(rows);
          for (const [k, r] of flat) {
            if (k.startsWith('_')) continue;
            expect(r[0] <= r[1], `${g} ${k}`).toBe(true);
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b11_delta`).toBe(true);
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
      it('6 to 8 eye views and 1 top view inside box_km and the zone tiles; the board carries every view in three lights at 15, 19 and 22 with dated photos on disk', () => {
        expect(zv.views.filter((v) => v[3] >= 0)).toHaveLength(z.eye);
        expect(zv.views.filter((v) => v[3] === -1)).toHaveLength(1);
        const [x0, x1, y0, y1] = zv.box_km;
        for (const v of zv.views) {
          const k = [(v[1] - 621.6) / 1000, (467.2 - v[2]) / 1000];
          expect(k[0] >= x0 && k[0] <= x1 && k[1] >= y0 && k[1] <= y1, v[0]).toBe(true);
          expect(z.tiles, v[0]).toContain(tileOf(k));
        }
        expect(place.views.names).toEqual(zv.views.map((v) => v[0]));
        expect(Object.keys(zv.rows.row10.views).sort()).toEqual(zv.views.filter((v) => v[3] >= 0).map((v) => v[0]).sort());
        const mine = bm.filter((v) => v.zone === zone);
        expect(mine.map((v) => v.id).sort()).toEqual(zv.views.flatMap((v) => ['day', 'dusk', 'night'].map((l) => `${v[0]}_${l}`)).sort());
        for (const v of mine) {
          expect(v.id.startsWith(`${z.key}_`)).toBe(true);
          expect(v.area).toBe('chandni_chowk_galis');
          expect({ day: 15, dusk: 19, night: 22 }[v.id.split('_').pop()]).toBe(v.time);
          expect(v.real.length).toBeGreaterThan(0);
          for (const r of v.real) expect(fs.existsSync(path.join(ROOT, r.file)), r.file).toBe(true);
        }
      });
      it('the facts file lists the zone and carries at least 3 of its facts with check null; its board entry is its own (no areas) with photo frames in three lights', () => {
        const facts = readJ('harness/design/areas/chandni_chowk_galis_layout_facts.json');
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

  it('the anchors sit at their OSM spots: the gate at way/464312292, St James inside the KG-02 box (a candidate), the ghat platform at the KG-A1 court', () => {
    expect(galis.kg02.anchors.kashmere_gate.at).toEqual([-0.041, 5.947]);
    expect(galis.kg02.anchors.kashmere_gate.note).toMatch(/way\/464312292/);
    expect(galis.kg02.landmarks.st_james_church).toMatch(/way\/87354076/);
    expect(galis.kg02.landmarks.st_james_church).toMatch(/owner picks it/);
    expect(d.polish.find((x) => x.kind === 'lm_st_james_church').for).toMatch(/owner pick/);
    const court = net.pieces.find((p) => p.id === 'KG-A1');
    expect(court.pts.at(-1)).toEqual([1.08, 5.566]);
    expect(galis.kg03.anchors.platform.at).toEqual([1.058, 5.566]);
  });

  it('the cremation ghat is quiet ground: no view of KG-03 looks into it and no once group or life row names it', () => {
    const ng = [0.731, 5.736];
    for (const v of zvAll['KG-03'].views.filter((x) => x[3] >= 0)) {
      const k = [(v[1] - 621.6) / 1000, (467.2 - v[2]) / 1000];
      const bearing = (Math.atan2(ng[0] - k[0], ng[1] - k[1]) * 180 / Math.PI + 360) % 360;
      const off = Math.abs(((v[3] - bearing + 540) % 360) - 180);
      expect(off, `${v[0]} looks ${off.toFixed(0)} degrees off the quiet ground`).toBeGreaterThan(30);
    }
    expect(JSON.stringify([galis.kg03.per100m, zvAll['KG-03'].rows])).not.toMatch(/nigambodh|cremat/i);
    expect(galis.kg03.sightlines.find((s) => s.id === 'quiet_ground').rule).toMatch(/no view frames it/);
  });

  it('the board stays valid with the stand-in lights of KG-02 and KG-03, each labelled with a wanted line', () => {
    expect(checkBoard(board, { exists: (f) => !f.startsWith('harness/design/target/') || fs.existsSync(path.join(ROOT, f)) })).toEqual([]);
    for (const [id, lights] of [['kg02_purza_bazaar', ['dusk', 'night']], ['kg03_kashti_ghat', ['night']]]) {
      const e = board.districts.find((x) => x.id === id);
      for (const l of lights) {
        expect(e.lights[l].wanted, `${id} ${l}`).toMatch(/online search/);
        for (const f of e.lights[l].frames.filter((x) => x.kind === 'photo')) expect(f.why).toMatch(/STAND-IN/);
      }
    }
  });

  it('plan_B11.json: build and gate tasks for the two zones, each with 3 to 5 acceptance lines, its fixed views named, deps inside the plan or real ids', () => {
    const plan = readJ('harness/state/plan_B11.json');
    expect(plan).toMatchObject({ batch: 'B11', task: 'P2-606' });
    const refs = new Set(plan.tasks.map((t) => t.ref));
    for (const r of ['B11-PROPS', 'B11-LIGHTS', 'B11-GATE']) expect(refs.has(r), r).toBe(true);
    const views = new Set(Object.keys(ZONES).flatMap((zn) => zvAll[zn].views.map((v) => v[0])));
    for (const t of plan.tasks) {
      expect(t.accept.length, t.ref).toBeGreaterThanOrEqual(3);
      expect(t.accept.length, t.ref).toBeLessThanOrEqual(5);
      expect([...views].some((v) => t.accept.join(' ').includes(v)), `${t.ref} names a fixed view`).toBe(true);
      for (const dep of t.deps) expect(refs.has(dep) || /^P\d+-\d+$/.test(dep), `${t.ref} dep ${dep}`).toBe(true);
    }
    for (const zn of ['KG02', 'KG03']) for (const s of ['F', 'A', 'D', 'L']) expect(refs.has(`B11-${zn}-${s}`), `${zn} ${s}`).toBe(true);
    expect(JSON.stringify(plan)).not.toMatch(/owner photo/i);
  });
});

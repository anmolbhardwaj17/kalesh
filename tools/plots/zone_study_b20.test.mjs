// The B20 zone sheets (P2-611) on the real files: places ar02 (Udaan City hotel block: 7 eye views on the one way pair
// and its gate road) and ar03 (Mehmaanpur: 8 eye views on the strip, the dhaba lane, the colony lanes, the junction
// under the Mehmaanpur flyover and its slip) and the batch delta b20_delta of
// harness/data/blueprints/india_gate_kartavya_path.json (held there like B8, B14 and B21: the one drawn area of the belt;
// its clear rings and restyle are unchanged and the places draw nothing), their facts, fixed views, board views, target
// board entries, the ground of every view and harness/state/plan_B20.json.
// Pure file reads; node built-ins only. The shape follows zone_study_b21.test.mjs (P2-610); a flyover lane names
// level [0, 1] (its ids carry the ramps at level 0 and the deck at level 1).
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
const ar = readJ('harness/design/map/roads/districts/AR.json');
const bp = readJ('harness/data/blueprints/india_gate_kartavya_path.json');
const d = bp.b20_delta;
const AREA = 'india_gate_kartavya_path';
const ZONES = {
  'AR-02': { key: 'ar02', future: 'udaan_city_hotel_block', entry: 'ar02_udaan_city_hotel_block', eye: 7, h: 1.7, tiles: ['-23_12'], stand: ['dusk'] },
  'AR-03': { key: 'ar03', future: 'mehmaanpur', entry: 'ar03_mehmaanpur', eye: 8, h: 1.7, tiles: ['-22_15', '-22_14'], stand: [] },
};
const tileOf = (k) => `${Math.floor(k[0] / 0.25)}_${-Math.ceil(k[1] / 0.25)}`;
const known = new Set(lib.kinds.map((k) => k.id));
const pd01 = lib.sets['PD-01'].kinds;
// every kind another study planned (the deltas of all blueprints but this batch's own)
const planned = new Set();
for (const f of fs.readdirSync(path.join(ROOT, 'harness/data/blueprints')).filter((n) => n.endsWith('.json') && !n.startsWith('_'))) {
  const b = readJ(`harness/data/blueprints/${f}`);
  for (const [k, v] of Object.entries(b)) {
    if (k === 'b20_delta' || ['ar02', 'ar03'].includes(k) || !v || typeof v !== 'object') continue;
    const props = k.endsWith('_delta') ? v.props : v.delta?.props;
    for (const p of props || []) if (typeof p === 'object') planned.add(p.kind);
  }
}

describe('B20 zone sheets AR-02, AR-03 (P2-611)', () => {
  it('the holding blueprint draws what it drew before and no place draws; the batch delta names at most 6 new kinds, none in the library or planned, each with a known source; shared kinds are planned elsewhere; polish rows go to P2-308', () => {
    expect(bp.area).toBe(AREA);
    expect(bp.blocks).toEqual([]);
    expect(bp.clear).toHaveLength(2);
    expect(bp.restyle).toHaveLength(1);
    for (const z of Object.values(ZONES)) for (const k of ['blocks', 'clear', 'restyle']) expect(bp[z.key][k], `${z.key} ${k}`).toBeUndefined();
    expect(d.zone).toBeUndefined();
    expect(d).toMatchObject({ batch: 'B20', task: 'P2-611', zones: Object.keys(ZONES) });
    expect(d.props.length).toBeGreaterThan(0);
    expect(d.props.length).toBeLessThanOrEqual(6);
    for (const x of [...d.props, ...d.library, ...d.polish]) {
      expect(Object.keys(lib.sources), x.kind).toContain(x.source);
      expect(pd01, x.kind).not.toContain(x.kind);
    }
    for (const x of d.props) { expect(known.has(x.kind) || planned.has(x.kind), `${x.kind} is already a library or planned kind`).toBe(false); expect(x.for, x.kind).toMatch(/^B20-/); }
    for (const x of d.library) { expect(known.has(x.kind), `${x.kind} is no library kind`).toBe(true); expect(x.source, x.kind).toBe(lib.kinds.find((k) => k.id === x.kind).source); }
    for (const x of d.shared) expect(planned.has(x.kind), `${x.kind} is not planned elsewhere`).toBe(true);
    for (const x of d.polish) { expect(known.has(x.kind) || planned.has(x.kind), x.kind).toBe(false); expect(x.row).toBe('P2-308'); }
    for (const t of d.trades_new) { expect(t.area).toBe(ZONES[t.zones[0]].future); expect(t.card).toBe(`tex_room_${t.area}_${t.trade}_net`); expect(t.night).toBe(`tex_room_${t.area}_${t.trade}_night`); }
    expect(JSON.stringify([bp.ar02, bp.ar03, d])).not.toMatch(/owner photo/i);
  });

  for (const [zone, z] of Object.entries(ZONES)) {
    const place = bp[z.key];
    const zv = zvAll[zone];
    describe(`${zone} (${z.key})`, () => {
      it('the place names its zone and task; every section piece is in the signed network at its lane level and status with its signed width, in the zone tiles; every piece in the box is in a lane; anchors match their world points', () => {
        expect(place).toMatchObject({ zone, task: 'P2-611' });
        expect(zv.report.blueprint).toBe(z.key);
        expect(zv.area).toBe(AREA);
        const seen = new Set();
        for (const l of place.section.lanes) {
          for (const id of l.pieces) {
            const ps = net.pieces.filter((p) => p.id === id);
            expect(ps.length, id).toBeGreaterThan(0);
            const levels = Array.isArray(l.level) ? l.level : [l.level];
            expect(ps.every((p) => levels.includes(p.level) && p.status === l.status), `${id} at level ${l.level}, ${l.status}`).toBe(true);
            if (Array.isArray(l.level)) expect([...new Set(ps.map((p) => p.level))].sort(), id).toEqual([...levels].sort());
            expect(seen.has(id), `${id} in two lanes`).toBe(false); seen.add(id);
          }
          const ws = l.pieces.flatMap((id) => net.pieces.filter((p) => p.id === id).map((p) => p.widthM));
          expect([Math.min(...ws), Math.max(...ws)], l.lane).toEqual(Array.isArray(l.width_m) ? l.width_m : [l.width_m, l.width_m]);
          expect(l.in_box_m, l.lane).toBeGreaterThan(0);
          for (const t of l.tile) expect(z.tiles, `${l.lane} ${t}`).toContain(t);
          expect(l.photo, l.lane).toMatch(/\d{4}-\d{2}-\d{2}|wanted \(online search|none/);
        }
        const [x0, x1, y0, y1] = zv.box_km;
        const inBox = (q) => q[0] > x0 && q[0] < x1 && q[1] > y0 && q[1] < y1;
        for (const p of net.pieces) if (p.pts.some(inBox)) expect(seen.has(p.id), `${p.id} has a point in the box and no lane`).toBe(true);
        for (const [a, v] of Object.entries(place.anchors)) if (!a.startsWith('_')) expect(v.world, a).toEqual([+(v.at[0] * 1000 + 621.6).toFixed(1), +(-(v.at[1] * 1000) + 467.2).toFixed(1)]);
      });

      it('every per100m kind outside PD-01 is on the batch delta, its own delta names only batch kinds; every trade has its card, a new one its night card on the batch list', () => {
        const listed = new Set([...d.props, ...d.library, ...d.polish, ...d.shared].map((x) => x.kind));
        for (const [g, rows] of Object.entries(place.per100m.props)) {
          if (g.startsWith('_')) continue;
          const flat = g === 'once' ? Object.values(rows).flatMap((o) => Object.entries(o)) : Object.entries(rows);
          for (const [k, r] of flat) {
            if (k.startsWith('_')) continue;
            expect(r[0] <= r[1], `${g} ${k}`).toBe(true);
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b20_delta`).toBe(true);
          }
        }
        for (const k of [...place.delta.props, ...place.delta.library, ...place.delta.polish, ...place.delta.shared]) expect(listed.has(k), k).toBe(true);
        const cards = new Set(d.trades_new.map((t) => t.card));
        for (const t of place.trades.rows) expect(t.card, t.trade).toMatch(/^tex_room_[a-z0-9_]+_net$/);
        for (const t of place.trades.rows.filter((x) => x.new)) { expect(cards.has(t.card), t.trade).toBe(true); expect(t.night, t.trade).toBe(t.card.replace(/_net$/, '_night')); }
        for (const p of place.plots) for (const tr of p.trades) expect(place.trades.rows.map((r) => r.trade), `${p.id} ${tr}`).toContain(tr);
        for (const [r, v] of Object.entries(zv.rings)) if (!r.startsWith('_')) { expect(place.per100m.props[v.group], r).toBeTruthy(); expect(v.m, r).toBeGreaterThan(0); }
        expect([...zv.places].sort()).toEqual(Object.keys(place.per100m.props.once).sort());
      });

      it(`${z.eye} views at ${z.h} m and 1 top view inside box_km and the zone tiles, on walkable ground; the board carries every view in three lights at 15, 19 and 22 with dated photos on disk`, () => {
        const eye = zv.views.filter((v) => v[3] >= 0);
        expect(eye).toHaveLength(z.eye);
        for (const v of eye) expect(v[4], v[0]).toBe(z.h);
        expect(zv.views.filter((v) => v[3] === -1)).toHaveLength(1);
        const [x0, x1, y0, y1] = zv.box_km;
        for (const v of zv.views) {
          expect(v[0].startsWith(`${z.key}_`), v[0]).toBe(true);
          const k = [(v[1] - 621.6) / 1000, (467.2 - v[2]) / 1000];
          expect(k[0] >= x0 && k[0] <= x1 && k[1] >= y0 && k[1] <= y1, v[0]).toBe(true);
          expect(z.tiles, v[0]).toContain(tileOf(k));
        }
        const rows = zoneGround(zv, net.pieces, { offset: [621.6, 467.2] });
        expect(rows.filter((r) => !r.ok).map((r) => r.name)).toEqual([]);
        expect(place.views.names).toEqual(zv.views.map((v) => v[0]));
        expect(Object.keys(zv.rows.row10.views).sort()).toEqual(eye.map((v) => v[0]).sort());
        const mine = bm.filter((v) => v.zone === zone);
        expect(mine.map((v) => v.id).sort()).toEqual(zv.views.flatMap((v) => ['day', 'dusk', 'night'].map((l) => `${v[0]}_${l}`)).sort());
        for (const v of mine) {
          expect(v.area).toBe(AREA);
          expect({ day: 15, dusk: 19, night: 22 }[v.id.split('_').pop()]).toBe(v.time);
          const zview = zv.views.find((x) => v.id.startsWith(`${x[0]}_`));
          expect([v.pose.eye, v.pose.h], v.id).toEqual([[zview[1], zview[2]], zview[4]]);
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
        expect(e.map((x) => x.id)).toEqual([z.entry]);
        expect(e[0].areas).toEqual([]);
        for (const l of ['day', 'dusk', 'night']) expect(e[0].lights[l].frames.filter((f) => f.kind === 'photo').length, l).toBeGreaterThan(0);
      });
    });
  }

  it('the anchors sit at their AR.json places and inside their zone tiles; the edge items are named with their distances; no zone is a set', () => {
    for (const z of Object.keys(ZONES)) expect(zvAll[z].walk_status, z).toBeUndefined();
    const at = (name) => ar.places.find((p) => p.name.startsWith(name)).at;
    expect(bp.ar02.anchors.porch_fountain.at).toEqual(at('The hotel porch with a fountain'));
    expect(bp.ar02.anchors.service_stairs.at).toEqual(at('Service stairs (M36)'));
    expect(bp.ar02.anchors.boom_gate.at).toEqual(ar.gates.find((g) => g.name.startsWith('Udaan City: the boom gate')).at);
    expect(bp.ar03.anchors.neon_wall.at).toEqual(at('Mehmaanpur: the wall of neon hotel names'));
    expect(bp.ar03.anchors.dhaba.at).toEqual(at('The dhaba where the delivery riders eat'));
    expect(bp.ar03.anchors.travel_agents.at).toEqual(at('Travel agents and money changers'));
    expect(bp.ar03.anchors.flyover.at).toEqual(ar.interchanges.find((x) => x.name === 'The Mehmaanpur flyover').at);
    for (const [zone, z] of Object.entries(ZONES)) for (const [a, v] of Object.entries(bp[z.key].anchors)) if (!a.startsWith('_')) expect(z.tiles, `${zone} ${a}`).toContain(tileOf(v.at));
    // edge items: the Udaan City Metro gate 155 m from the AR-02 box, the Shiv Murti 314 m from the AR-03 box
    const gap = (p, [x0, x1, y0, y1]) => Math.round(Math.hypot(Math.max(x0 - p[0], 0, p[0] - x1), Math.max(y0 - p[1], 0, p[1] - y1)) * 1000);
    const metro = ar.metroGates.find((g) => g.name === 'Udaan City').at;
    expect(metro).toEqual([-5.766, -3.404]);
    expect(Math.abs(gap(metro, zvAll['AR-02'].box_km) - 155)).toBeLessThanOrEqual(2);
    expect(bp.ar02.landmarks.udaan_city_metro_gate).toMatch(/155 m/);
    const shiv = at('Shiv Murti');
    expect(Math.abs(gap(shiv, zvAll['AR-03'].box_km) - 314)).toBeLessThanOrEqual(2);
    expect(bp.ar03.landmarks.shiv_murti).toMatch(/314 m/);
    expect(bp.ar03.section.lanes.find((l) => l.lane === 'flyover').access.foot).toBe(false);
    expect(d.props.find((p) => p.kind === 'lm_shiv_murti').for).toBe('B20-AR03-E');
  });

  it('the board stays valid with the stand-in dusk of AR-02 labelled with a wanted line and every AR-03 photo frame a stand-in', () => {
    expect(checkBoard(board, { exists: (f) => !f.startsWith('harness/design/target/') || fs.existsSync(path.join(ROOT, f)) })).toEqual([]);
    for (const z of Object.values(ZONES)) {
      const e = board.districts.find((x) => x.id === z.entry);
      for (const l of z.stand) {
        expect(e.lights[l].open, `${z.entry} ${l}`).toBeUndefined();
        expect(e.lights[l].wanted, `${z.entry} ${l}`).toMatch(/online search/);
        expect(e.lights[l].frames.filter((x) => x.kind === 'game').length, `${z.entry} ${l}`).toBeGreaterThanOrEqual(2);
        for (const f of e.lights[l].frames.filter((x) => x.kind === 'photo')) expect(f.why).toMatch(/STAND-IN/);
      }
    }
    const e3 = board.districts.find((x) => x.id === 'ar03_mehmaanpur');
    for (const l of ['day', 'dusk', 'night']) for (const f of e3.lights[l].frames.filter((x) => x.kind === 'photo')) expect(f.why, f.id).toMatch(/stand-in/i);
    for (const v of bm.filter((x) => x.zone === 'AR-03')) for (const r of v.real) expect(r.source, v.id).toMatch(/STAND-IN/);
  });

  it('plan_B20.json: build and gate tasks for the two zones, each with 3 to 5 acceptance lines, its fixed views named, deps inside the plan or real ids', () => {
    const plan = readJ('harness/state/plan_B20.json');
    expect(plan).toMatchObject({ batch: 'B20', task: 'P2-611' });
    const refs = new Set(plan.tasks.map((t) => t.ref));
    expect(refs.size).toBe(plan.tasks.length);
    for (const r of ['B20-PROPS', 'B20-LIGHTS', 'B20-GATE', 'B20-AR02-E', 'B20-AR03-E']) expect(refs.has(r), r).toBe(true);
    const views = new Set(Object.keys(ZONES).flatMap((zn) => zvAll[zn].views.map((v) => v[0])));
    for (const t of plan.tasks) {
      expect(t.accept.length, t.ref).toBeGreaterThanOrEqual(3);
      expect(t.accept.length, t.ref).toBeLessThanOrEqual(5);
      expect([...views].some((v) => t.accept.join(' ').includes(v)), `${t.ref} names a fixed view`).toBe(true);
      for (const dep of t.deps) expect(refs.has(dep) || /^P\d+-\d+$/.test(dep), `${t.ref} dep ${dep}`).toBe(true);
      if (t.zone) expect(Object.keys(ZONES), t.ref).toContain(t.zone);
    }
    for (const zn of ['AR02', 'AR03']) for (const s of ['F', 'A', 'D', 'L', 'E']) expect(refs.has(`B20-${zn}-${s}`), `${zn} ${s}`).toBe(true);
    const gate = plan.tasks.find((t) => t.ref === 'B20-GATE').accept.join(' ');
    for (const v of views) expect(gate, v).toContain(v);
    expect(JSON.stringify(plan)).not.toMatch(/owner photo/i);
  });
});

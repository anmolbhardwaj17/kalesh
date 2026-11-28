// The B16 zone sheets (P2-612) on the real files: places hm01 (Talaab Wali Gali: 8 eye views on the lane, the back
// gali, Hauz Khas road and the tank walk), hm02 (the Hauz Khas tank and madrasa ruins: 7 eye views on the terrace walk
// HM-F1 and the tank walk HM-L1, a foot layer named in walk_layers) and hm04 (Phoolwalon ki Gali: 8 eye views on the
// bazaar, the bus stand lanes, a living street and MG Road) and the batch delta b16_delta of
// harness/data/blueprints/india_gate_kartavya_path.json (held there like B8, B14, B20 and B21: the one drawn area of the
// belt; its clear rings and restyle are unchanged and the places draw nothing), their facts, fixed views, board views,
// target board entries, the ground of every view and harness/state/plan_B16.json.
// Pure file reads; node built-ins only. The shape follows zone_study_b20.test.mjs (P2-611); a lane whose split pieces
// carry two statuses (MG Road H003: open past the bazaar, drive beyond) names both, and the HM-02 anchor stands at its
// signed point 13 m outside its box (knowledge P2-608).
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
const hm = readJ('harness/design/map/roads/districts/HM.json');
const bp = readJ('harness/data/blueprints/india_gate_kartavya_path.json');
const d = bp.b16_delta;
const AREA = 'india_gate_kartavya_path';
const ZONES = {
  'HM-01': { key: 'hm01', future: 'talaab_wali_gali', entry: 'hm01_talaab_wali_gali', eye: 8, tiles: ['-10_18', '-10_17'], layers: ['HM-L1'], stand: [] },
  'HM-02': { key: 'hm02', future: 'hauz_khas_tank', entry: 'hm02_hauz_khas_tank', eye: 7, tiles: ['-11_18', '-11_17', '-11_16'], layers: ['HM-L1'], stand: ['night'] },
  'HM-04': { key: 'hm04', future: 'phoolwalon_ki_gali', entry: 'hm04_phoolwalon_ki_gali', eye: 8, tiles: ['-13_24', '-12_24'], layers: undefined, stand: ['dusk', 'night'] },
};
const KEYS = Object.values(ZONES).map((z) => z.key);
const tileOf = (k) => `${Math.floor(k[0] / 0.25)}_${-Math.ceil(k[1] / 0.25)}`;
const gap = (p, [x0, x1, y0, y1]) => Math.round(Math.hypot(Math.max(x0 - p[0], 0, p[0] - x1), Math.max(y0 - p[1], 0, p[1] - y1)) * 1000);
const list = (v) => (Array.isArray(v) ? v : [v]);
const known = new Set(lib.kinds.map((k) => k.id));
const pd01 = lib.sets['PD-01'].kinds;
// every kind another study planned (the deltas of all blueprints but this batch's own)
const planned = new Set();
for (const f of fs.readdirSync(path.join(ROOT, 'harness/data/blueprints')).filter((n) => n.endsWith('.json') && !n.startsWith('_'))) {
  const b = readJ(`harness/data/blueprints/${f}`);
  for (const [k, v] of Object.entries(b)) {
    if (k === 'b16_delta' || KEYS.includes(k) || !v || typeof v !== 'object') continue;
    const props = k.endsWith('_delta') ? v.props : v.delta?.props;
    for (const p of props || []) if (typeof p === 'object') planned.add(p.kind);
  }
}

describe('B16 zone sheets HM-01, HM-02, HM-04 (P2-612)', () => {
  it('the holding blueprint draws what it drew before and no place draws; the batch delta names at most 6 new kinds, none in the library or planned, each with a known source; shared kinds are planned elsewhere; polish rows go to P2-308', () => {
    expect(bp.area).toBe(AREA);
    expect(bp.blocks).toEqual([]);
    expect(bp.clear).toHaveLength(2);
    expect(bp.restyle).toHaveLength(1);
    for (const k of KEYS) for (const p of ['blocks', 'clear', 'restyle']) expect(bp[k][p], `${k} ${p}`).toBeUndefined();
    expect(d.zone).toBeUndefined();
    expect(d).toMatchObject({ batch: 'B16', task: 'P2-612', zones: Object.keys(ZONES) });
    expect(d.props.length).toBeGreaterThan(0);
    expect(d.props.length).toBeLessThanOrEqual(6);
    for (const x of [...d.props, ...d.library, ...d.polish]) {
      expect(Object.keys(lib.sources), x.kind).toContain(x.source);
      expect(pd01, x.kind).not.toContain(x.kind);
    }
    for (const x of d.props) { expect(known.has(x.kind) || planned.has(x.kind), `${x.kind} is already a library or planned kind`).toBe(false); expect(x.for, x.kind).toMatch(/^B16-/); }
    for (const x of d.library) { expect(known.has(x.kind), `${x.kind} is no library kind`).toBe(true); expect(x.source, x.kind).toBe(lib.kinds.find((k) => k.id === x.kind).source); }
    for (const x of d.shared) expect(planned.has(x.kind), `${x.kind} is not planned elsewhere`).toBe(true);
    for (const x of d.polish) { expect(known.has(x.kind) || planned.has(x.kind), x.kind).toBe(false); expect(x.row).toBe('P2-308'); }
    for (const t of d.trades_new) { expect(t.area).toBe(ZONES[t.zones[0]].future); expect(t.card).toBe(`tex_room_${t.area}_${t.trade}_net`); expect(t.night).toBe(`tex_room_${t.area}_${t.trade}_night`); }
    expect(JSON.stringify([...KEYS.map((k) => bp[k]), d])).not.toMatch(/owner photo/i);
  });

  for (const [zone, z] of Object.entries(ZONES)) {
    const place = bp[z.key];
    const zv = zvAll[zone];
    describe(`${zone} (${z.key})`, () => {
      it('the place names its zone and task; every section piece is in the signed network at its lane level and status with its signed width, in the zone tiles; every piece in the box is in a lane; anchors match their world points', () => {
        expect(place).toMatchObject({ zone, task: 'P2-612' });
        expect(zv.report.blueprint).toBe(z.key);
        expect(zv.area).toBe(AREA);
        expect(zv.walk_layers).toEqual(z.layers);
        const seen = new Set();
        for (const l of place.section.lanes) {
          for (const id of l.pieces) {
            const ps = net.pieces.filter((p) => p.id === id);
            expect(ps.length, id).toBeGreaterThan(0);
            expect(ps.every((p) => list(l.level).includes(p.level) && list(l.status).includes(p.status)), `${id} at level ${l.level}, ${l.status}`).toBe(true);
            expect(seen.has(id), `${id} in two lanes`).toBe(false); seen.add(id);
          }
          // a status list is only for a lane whose pieces really carry both
          if (Array.isArray(l.status)) expect([...new Set(l.pieces.flatMap((id) => net.pieces.filter((p) => p.id === id).map((p) => p.status)))].sort(), l.lane).toEqual([...l.status].sort());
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
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b16_delta`).toBe(true);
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

      it(`${z.eye} eye views at 1.7 m and 1 top view inside box_km and the zone tiles, on walkable ground; the board carries every view in three lights at 15, 19 and 22 with dated photos on disk`, () => {
        const eye = zv.views.filter((v) => v[3] >= 0);
        expect(eye).toHaveLength(z.eye);
        for (const v of eye) expect(v[4], v[0]).toBe(1.7);
        expect(zv.views.filter((v) => v[3] === -1)).toHaveLength(1);
        const [x0, x1, y0, y1] = zv.box_km;
        for (const v of zv.views) {
          expect(v[0].startsWith(`${z.key}_`), v[0]).toBe(true);
          const k = [(v[1] - 621.6) / 1000, (467.2 - v[2]) / 1000];
          expect(k[0] >= x0 && k[0] <= x1 && k[1] >= y0 && k[1] <= y1, v[0]).toBe(true);
          expect(z.tiles, v[0]).toContain(tileOf(k));
        }
        const rows = zoneGround(zv, [...net.pieces, ...layerPieces(zv, net.footLayers)], { offset: [621.6, 467.2] });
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

  it('the anchors sit at their HM.json places; each is in its zone tiles but the HM-02 tomb, at its signed point 13 m east of its box; the edge items and the owner pick are named with their distances', () => {
    const at = (name) => hm.places.find((p) => p.name.startsWith(name)).at;
    expect(bp.hm01.anchors.fairy_lane.at).toEqual(hm.places.find((p) => p.kind === 'name' && p.name === 'Talaab Wali Gali').at);
    expect(bp.hm01.anchors.bar_terrace.at).toEqual(at('The bar with a terrace'));
    expect(bp.hm01.anchors.madrasa_gate.at).toEqual(hm.gates.find((g) => g.name.startsWith('The madrasa gate')).at);
    expect(bp.hm01.anchors.chowk.at).toEqual(at('Village chowk'));
    expect(bp.hm02.anchors.tomb_dome.at).toEqual(at('The tomb dome above the water'));
    expect(bp.hm04.anchors.tomb_mound.at).toEqual(at('The tomb on the mound'));
    expect(bp.hm04.anchors.bus_stand.at).toEqual(hm.gates.find((g) => g.name === 'Mehrauli bus stand').at);
    expect(bp.hm04.anchors.map_room.at).toEqual(at('Bakshi\'s map room'));
    expect(bp.hm04.anchors.flower_sellers.at).toEqual(at('Flower sellers'));
    for (const [zone, z] of Object.entries(ZONES)) for (const [a, v] of Object.entries(bp[z.key].anchors)) {
      if (a.startsWith('_')) continue;
      if (v.outside_box_m) { expect(gap(v.at, zvAll[zone].box_km), `${zone} ${a}`).toBe(v.outside_box_m); continue; }
      expect(z.tiles, `${zone} ${a}`).toContain(tileOf(v.at));
    }
    expect(bp.hm02.anchors.tomb_dome.outside_box_m).toBe(13);
    // edge items: the Deer Park gate 13 m east of HM-01, the Hauz Khas Metro gate about 1.1 km from it, the viaduct over HM-04
    const deer = hm.gates.find((g) => g.name.startsWith('Deer Park gate')).at;
    expect(gap(deer, zvAll['HM-01'].box_km)).toBe(13);
    expect(bp.hm01.landmarks.deer_park_gate).toMatch(/13 m east/);
    const metro = hm.metroGates.find((g) => g.name === 'Hauz Khas').at;
    expect(Math.round(gap(metro, zvAll['HM-01'].box_km) / 100) / 10).toBe(1.1);
    expect(bp.hm01.landmarks.hauz_khas_metro_gate).toMatch(/1\.1 km/);
    const l6 = net.footLayers.find((f) => f.id === 'HM-L6').pts;
    const [x0, x1, y0, y1] = zvAll['HM-04'].box_km;
    expect(l6.some((q) => q[0] > x0 && q[0] < x1 && q[1] > y0 && q[1] < y1)).toBe(true);
    // the owner pick: the Deer Park is the drawn zone Z-DEER beside the tank, with its own view and edge task
    expect(hm.zones.find((x) => x.id === 'Z-DEER')).toBeTruthy();
    expect(hm.belts.some((b) => b.a === 'HM-02' && b.b === 'Z-DEER')).toBe(true);
    expect(bp.hm02.landmarks.deer_park).toMatch(/owner pick/);
    expect(zvAll['HM-02'].views.map((v) => v[0])).toContain('hm02_deer_park_edge');
    expect(d.props.find((p) => p.kind === 'animal_deer_herd').for).toBe('B16-HM02-E');
    for (const zn of Object.keys(ZONES)) expect(zvAll[zn].walk_status, zn).toBeUndefined();
  });

  it('the board stays valid; every stand-in light is labelled with a wanted line, two game frames and STAND-IN photo frames; HM-01 dusk holds its stand-in beside the old dated frame', () => {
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
    const h1 = board.districts.find((x) => x.id === 'hm01_talaab_wali_gali').lights.dusk.frames;
    expect(h1.find((f) => f.id === 'hm01_dusk_p2').why).toMatch(/STAND-IN/);
    expect(h1.find((f) => f.id === 'hm01_dusk_p1').why).not.toMatch(/STAND-IN/);
    for (const v of bm.filter((x) => ['HM-02', 'HM-04'].includes(x.zone) && x.id.endsWith('_night'))) for (const r of v.real) expect(r.source, v.id).toMatch(/STAND-IN/);
  });

  it('plan_B16.json: build and gate tasks for the three zones, each with 3 to 5 acceptance lines, its fixed views named, deps inside the plan or real ids', () => {
    const plan = readJ('harness/state/plan_B16.json');
    expect(plan).toMatchObject({ batch: 'B16', task: 'P2-612' });
    const refs = new Set(plan.tasks.map((t) => t.ref));
    expect(refs.size).toBe(plan.tasks.length);
    for (const r of ['B16-PROPS', 'B16-LIGHTS', 'B16-GATE']) expect(refs.has(r), r).toBe(true);
    const views = new Set(Object.keys(ZONES).flatMap((zn) => zvAll[zn].views.map((v) => v[0])));
    for (const t of plan.tasks) {
      expect(t.accept.length, t.ref).toBeGreaterThanOrEqual(3);
      expect(t.accept.length, t.ref).toBeLessThanOrEqual(5);
      expect([...views].some((v) => t.accept.join(' ').includes(v)), `${t.ref} names a fixed view`).toBe(true);
      for (const dep of t.deps) expect(refs.has(dep) || /^P\d+-\d+$/.test(dep), `${t.ref} dep ${dep}`).toBe(true);
      if (t.zone) expect(Object.keys(ZONES), t.ref).toContain(t.zone);
    }
    for (const zn of ['HM01', 'HM02', 'HM04']) for (const s of ['F', 'A', 'D', 'L', 'E']) expect(refs.has(`B16-${zn}-${s}`), `${zn} ${s}`).toBe(true);
    const gate = plan.tasks.find((t) => t.ref === 'B16-GATE').accept.join(' ');
    for (const v of views) expect(gate, v).toContain(v);
    expect(JSON.stringify(plan)).not.toMatch(/owner photo/i);
  });
});

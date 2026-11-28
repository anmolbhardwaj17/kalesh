// The B23 zone sheets (P2-603) on the real files: places gg04, ggh1, ggh2 and the batch delta b23_delta of
// harness/data/blueprints/jantar_mantar.json (held there like B22: no drawn area beyond the pilot outline; the blueprint
// draws nothing), their facts, fixed views (GG-H1 and GG-H2 are hero strips: 4 drive views at 1.4 m and a top view),
// board views, target board entries, the ground of every view and harness/state/plan_B23.json.
// Pure file reads; node built-ins only. The shape follows zone_study_b22.test.mjs (P2-602).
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
const jm = readJ('harness/data/blueprints/jantar_mantar.json');
const gg = readJ('harness/design/map/roads/districts/GG.json');
const bps = Object.fromEntries(fs.readdirSync(path.join(ROOT, 'harness/data/blueprints')).filter((f) => f.endsWith('.json') && f !== '_format.json').map((f) => [f, readJ(`harness/data/blueprints/${f}`)]));
const d = jm.b23_delta;
const FACTS = 'jantar_mantar_layout_facts.json';
const ZONES = {
  'GG-04': { key: 'gg04', future: 'mall_mile', entry: 'gg04_mall_mile', hero: false, tiles: ['-26_26', '-25_26'] },
  'GG-H1': { key: 'ggh1', future: 'sector_99a', entry: 'gg_h1_sector_99a', hero: true, tiles: ['-29_28', '-29_27', '-28_28', '-28_27'] },
  'GG-H2': { key: 'ggh2', future: 'border_naka', entry: 'gg_h2_border_naka', hero: true, tiles: ['-25_20'] },
};
const tileOf = (k) => `${Math.floor(k[0] / 0.25)}_${-Math.ceil(k[1] / 0.25)}`;
const known = new Set(lib.kinds.map((k) => k.id));
const pd01 = lib.sets['PD-01'].kinds;
// kinds planned by every other delta of every blueprint (zone places with a delta list of objects, and *_delta)
const planned = new Set();
for (const [f, b] of Object.entries(bps)) for (const [k, v] of Object.entries(b)) {
  if (!v || typeof v !== 'object' || (f === 'jantar_mantar.json' && k === 'b23_delta')) continue;
  const props = /delta/.test(k) ? v.props : v.delta?.props;
  for (const p of props || []) if (typeof p === 'object') planned.add(p.kind);
}

describe('B23 zone sheets GG-04, GG-H1, GG-H2 (P2-603)', () => {
  it('the holding blueprint draws nothing; the batch delta names at most 6 new kinds, none in the library or planned, each with a known source; shared kinds are planned elsewhere; no owner photo is wanted', () => {
    expect(jm.area).toBe('jantar_mantar');
    expect(jm.blocks).toEqual([]); expect(jm.restyle).toBeUndefined(); expect(jm.clear).toBeUndefined();
    expect(d.zone).toBeUndefined();
    expect(d.zones).toEqual(['GG-04', 'GG-H1', 'GG-H2']);
    expect(d.props.length).toBeLessThanOrEqual(6);
    for (const x of [...d.props, ...d.library, ...d.polish]) {
      expect(Object.keys(lib.sources), x.kind).toContain(x.source);
      expect(pd01, x.kind).not.toContain(x.kind);
    }
    for (const x of d.props) expect(known.has(x.kind) || planned.has(x.kind), `${x.kind} is already a library or planned kind`).toBe(false);
    for (const x of d.library) { expect(known.has(x.kind), `${x.kind} is no library kind`).toBe(true); expect(x.source).toBe(lib.kinds.find((k) => k.id === x.kind).source); }
    for (const x of d.shared) expect(planned.has(x.kind), `${x.kind} is not planned elsewhere`).toBe(true);
    for (const x of d.polish) { expect(known.has(x.kind) || planned.has(x.kind), x.kind).toBe(false); expect(x.row).toBe('P2-308'); }
    for (const t of d.trades_new) { expect(t.area).toBe(ZONES[t.zone].future); expect(t.card).toBe(`tex_room_${t.area}_${t.trade}_net`); expect(t.night).toBe(`tex_room_${t.area}_${t.trade}_night`); }
    expect(JSON.stringify([jm.gg04, jm.ggh1, jm.ggh2, d])).not.toMatch(/owner photo/i);
  });

  for (const [zone, z] of Object.entries(ZONES)) {
    const place = jm[z.key];
    const zv = zvAll[zone];
    describe(`${zone} (${z.key})`, () => {
      it('the place names its zone and task; every section piece is in the signed network with its signed width, in the zone tiles; anchors match their world points', () => {
        expect(place).toMatchObject({ zone, task: 'P2-603' });
        expect(zv.report.blueprint).toBe(z.key);
        expect(zv.area).toBe('jantar_mantar');
        const seen = new Set();
        for (const l of place.section.lanes) {
          for (const id of l.pieces) {
            const ps = net.pieces.filter((p) => p.id === id);
            expect(ps.length, id).toBeGreaterThan(0);
            expect(ps.every((p) => p.level === 0 && ['open', 'drive'].includes(p.status)), `${id} is level 0, open or drive`).toBe(true);
            expect(seen.has(id), `${id} in two lanes`).toBe(false); seen.add(id);
          }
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
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b23_delta`).toBe(true);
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
      it(`${z.hero ? '4 drive views at 1.4 m' : '7 eye views'} and 1 top view inside box_km and the zone tiles, on walkable or drivable ground; the board carries every view in three lights at 15, 19 and 22 with dated photos on disk`, () => {
        const eye = zv.views.filter((v) => v[3] >= 0);
        expect(eye).toHaveLength(z.hero ? 4 : 7);
        if (z.hero) for (const v of eye) expect(v[4], v[0]).toBe(1.4);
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
        const mine = bm.filter((v) => v.zone === zone);
        expect(mine.map((v) => v.id).sort()).toEqual(zv.views.flatMap((v) => ['day', 'dusk', 'night'].map((l) => `${v[0]}_${l}`)).sort());
        for (const v of mine) {
          expect(v.area).toBe('jantar_mantar');
          expect({ day: 15, dusk: 19, night: 22 }[v.id.split('_').pop()]).toBe(v.time);
          const zview = zv.views.find((x) => v.id.startsWith(`${x[0]}_`));
          expect([v.pose.eye, v.pose.h], v.id).toEqual([[zview[1], zview[2]], zview[4]]);
          expect(v.real.length).toBeGreaterThan(0);
          for (const r of v.real) expect(fs.existsSync(path.join(ROOT, r.file)), r.file).toBe(true);
        }
      });
      it('the facts file lists the zone and carries at least 3 of its facts with check null; its board entry is its own (no areas) with photo frames in three lights', () => {
        const facts = readJ(`harness/design/areas/${FACTS}`);
        expect(facts.zones).toContain(zone);
        const own = facts.facts.filter((x) => x.id.startsWith(`${z.key}_`));
        expect(own.length).toBeGreaterThanOrEqual(3);
        for (const x of own) expect(x).toMatchObject({ check: null });
        const e = board.districts.filter((x) => (x.zones || []).includes(zone));
        expect(e).toHaveLength(1);
        expect(e[0].id).toBe(z.entry);
        expect(e[0].areas).toEqual([]);
        for (const l of ['day', 'dusk', 'night']) expect(e[0].lights[l].frames.filter((f) => f.kind === 'photo').length, l).toBeGreaterThan(0);
      });
    });
  }

  it('the anchors sit at their GG.json places, gates and Metro gate and in their zone tiles', () => {
    const at = (list, name) => gg[list].find((p) => p.name.startsWith(name)).at;
    expect(jm.gg04.anchors.station_bridge.at).toEqual(at('places', 'Mall Mile: the station bridging the road'));
    expect(jm.gg04.anchors.metro_gate.at).toEqual(gg.metroGates.find((g) => g.name === 'Mall Mile').at);
    expect(jm.gg04.anchors.atrium_doors.at).toEqual(at('gates', 'Mall atrium doors'));
    expect(jm.ggh1.anchors.crane.at).toEqual(at('places', 'Sector 99A: a tower crane lit at night'));
    expect(jm.ggh1.anchors.tanker_yard_gate.at).toEqual(at('gates', 'Sector 99A: the tanker yard gate'));
    expect(jm.ggh2.anchors.toll_gantry.at).toEqual(at('gates', 'Border Naka: the toll gantry'));
    expect(jm.ggh2.anchors.police_post.at).toEqual(at('gates', 'Police post at the Naka'));
    expect(jm.ggh2.anchors.liquor_row.at).toEqual(at('places', 'Border Naka: liquor shops'));
    for (const [zone, z] of Object.entries(ZONES)) for (const [a, v] of Object.entries(jm[z.key].anchors)) if (!a.startsWith('_')) expect(z.tiles, `${zone} ${a}`).toContain(tileOf(v.at));
  });

  it('the board stays valid with the stand-in lights of GG-04, GG-H1 and GG-H2, each labelled with a wanted line', () => {
    expect(checkBoard(board, { exists: (f) => !f.startsWith('harness/design/target/') || fs.existsSync(path.join(ROOT, f)) })).toEqual([]);
    for (const [id, lights] of [['gg04_mall_mile', ['dusk']], ['gg_h1_sector_99a', ['dusk', 'night']], ['gg_h2_border_naka', ['dusk', 'night']]]) {
      const e = board.districts.find((x) => x.id === id);
      for (const l of lights) {
        expect(e.lights[l].open, `${id} ${l}`).toBeUndefined();
        expect(e.lights[l].wanted, `${id} ${l}`).toMatch(/online search/);
        expect(e.lights[l].frames.filter((x) => x.kind === 'game').length, `${id} ${l}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('plan_B23.json: build and gate tasks for the three zones, each with 3 to 5 acceptance lines, its fixed views named, deps inside the plan or real ids', () => {
    const plan = readJ('harness/state/plan_B23.json');
    expect(plan).toMatchObject({ batch: 'B23', task: 'P2-603' });
    const refs = new Set(plan.tasks.map((t) => t.ref));
    for (const r of ['B23-PROPS', 'B23-LIGHTS', 'B23-GATE', 'B23-GG04-E']) expect(refs.has(r), r).toBe(true);
    const views = new Set(Object.keys(ZONES).flatMap((zn) => zvAll[zn].views.map((v) => v[0])));
    for (const t of plan.tasks) {
      expect(t.accept.length, t.ref).toBeGreaterThanOrEqual(3);
      expect(t.accept.length, t.ref).toBeLessThanOrEqual(5);
      expect([...views].some((v) => t.accept.join(' ').includes(v)), `${t.ref} names a fixed view`).toBe(true);
      for (const dep of t.deps) expect(refs.has(dep) || /^P\d+-\d+$/.test(dep), `${t.ref} dep ${dep}`).toBe(true);
      if (t.zone) expect(Object.keys(ZONES), t.ref).toContain(t.zone);
    }
    for (const zn of ['GG04', 'GGH1', 'GGH2']) for (const s of ['F', 'A', 'D', 'L']) expect(refs.has(`B23-${zn}-${s}`), `${zn} ${s}`).toBe(true);
    expect(JSON.stringify(plan)).not.toMatch(/owner photo/i);
  });
});

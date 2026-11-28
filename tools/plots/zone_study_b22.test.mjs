// The B22 zone sheets (P2-602) on the real files: places gg01, gg02, gg03 and the batch delta b22_delta of
// harness/data/blueprints/jantar_mantar.json (held there: no drawn area beyond the pilot outline; the blueprint draws
// nothing), their facts, fixed views, board views, target board entries and harness/state/plan_B22.json.
// Pure file reads; node built-ins only. The shape follows zone_study_b24.test.mjs (P2-604).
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
const jm = readJ('harness/data/blueprints/jantar_mantar.json');
const gg = readJ('harness/design/map/roads/districts/GG.json');
const bps = Object.fromEntries(fs.readdirSync(path.join(ROOT, 'harness/data/blueprints')).filter((f) => f.endsWith('.json') && f !== '_format.json').map((f) => [f, readJ(`harness/data/blueprints/${f}`)]));
const d = jm.b22_delta;
const FACTS = 'jantar_mantar_layout_facts.json';
const ZONES = { 'GG-01': { key: 'gg01', future: 'cyber_adda', tiles: ['-28_25', '-27_25'] }, 'GG-02': { key: 'gg02', future: 'cyber_city_towers', tiles: ['-27_24', '-26_24', '-26_25', '-26_23'] }, 'GG-03': { key: 'gg03', future: 'jhatpat_gali', tiles: ['-25_24'] } };
const tileOf = (k) => `${Math.floor(k[0] / 0.25)}_${-Math.ceil(k[1] / 0.25)}`;
const known = new Set(lib.kinds.map((k) => k.id));
const pd01 = lib.sets['PD-01'].kinds;
// kinds planned by every other delta of every blueprint (zone places with a delta list of objects, and *_delta)
const planned = new Set();
for (const [f, b] of Object.entries(bps)) for (const [k, v] of Object.entries(b)) {
  if (!v || typeof v !== 'object' || (f === 'jantar_mantar.json' && k === 'b22_delta')) continue;
  const props = /delta/.test(k) ? v.props : v.delta?.props;
  for (const p of props || []) if (typeof p === 'object') planned.add(p.kind);
}

describe('B22 zone sheets GG-01, GG-02, GG-03 (P2-602)', () => {
  it('the holding blueprint draws nothing; the batch delta names at most 6 new kinds, none in the library or planned, each with a known source; shared kinds are planned elsewhere; no owner photo is wanted', () => {
    expect(jm.area).toBe('jantar_mantar');
    expect(jm.blocks).toEqual([]); expect(jm.restyle).toBeUndefined(); expect(jm.clear).toBeUndefined();
    expect(d.zone).toBeUndefined();
    expect(d.zones).toEqual(['GG-01', 'GG-02', 'GG-03']);
    expect(d.props.length).toBeLessThanOrEqual(6);
    for (const x of [...d.props, ...d.library, ...d.polish]) {
      expect(Object.keys(lib.sources), x.kind).toContain(x.source);
      expect(pd01, x.kind).not.toContain(x.kind);
    }
    for (const x of d.props) expect(known.has(x.kind) || planned.has(x.kind), `${x.kind} is already a library or planned kind`).toBe(false);
    for (const x of d.library) expect(known.has(x.kind), `${x.kind} is no library kind`).toBe(true);
    for (const x of d.shared) expect(planned.has(x.kind), `${x.kind} is not planned elsewhere`).toBe(true);
    for (const t of d.trades_new) { expect(t.area).toBe(ZONES[t.zone].future); expect(t.card).toBe(`tex_room_${t.area}_${t.trade}_net`); expect(t.night).toBe(`tex_room_${t.area}_${t.trade}_night`); }
    expect(JSON.stringify([jm.gg01, jm.gg02, jm.gg03, d])).not.toMatch(/owner photo/i);
  });

  for (const [zone, z] of Object.entries(ZONES)) {
    const place = jm[z.key];
    const zv = zvAll[zone];
    describe(`${zone} (${z.key})`, () => {
      it('the place names its zone and task; every section piece is in the signed network with its signed width, in the zone tiles; anchors match their world points', () => {
        expect(place).toMatchObject({ zone, task: 'P2-602' });
        expect(zv.report.blueprint).toBe(z.key);
        expect(zv.area).toBe('jantar_mantar');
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
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b22_delta`).toBe(true);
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
          expect(v.area).toBe('jantar_mantar');
          expect({ day: 15, dusk: 19, night: 22 }[v.id.split('_').pop()]).toBe(v.time);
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
        expect(e[0].areas).toEqual([]);
        for (const l of ['day', 'dusk', 'night']) expect(e[0].lights[l].frames.filter((f) => f.kind === 'photo').length, l).toBeGreaterThan(0);
      });
    });
  }

  it('the anchors sit at their GG.json places and in their zone tiles; the views look at them', () => {
    const at = (name) => gg.places.find((p) => p.name.startsWith(name)).at;
    expect(jm.gg01.anchors.stage.at).toEqual(at('Cyber Adda: the open-air stage'));
    expect(jm.gg01.anchors.bar_hub.at).toEqual(at('The bar with a terrace'));
    expect(jm.gg02.anchors.tower9.at).toEqual(at('Tower 9: the one with the blue crown'));
    expect(jm.gg02.anchors.rooftop_bar.at).toEqual(at('Rooftop bar and parking ramps'));
    expect(jm.gg02.anchors.metro_gate.at).toEqual(gg.metroGates.find((g) => g.name === 'Cyber City').at);
    expect(jm.gg03.anchors.bike_park.at).toEqual(at('Jhatpat Gali: the tea stall'));
    for (const [zone, z] of Object.entries(ZONES)) for (const [a, v] of Object.entries(jm[z.key].anchors)) if (!a.startsWith('_')) expect(z.tiles, `${zone} ${a}`).toContain(tileOf(v.at));
  });

  it('the board stays valid with the stand-in lights of GG-02 and GG-03, each labelled with a wanted line', () => {
    expect(checkBoard(board, { exists: (f) => !f.startsWith('harness/design/target/') || fs.existsSync(path.join(ROOT, f)) })).toEqual([]);
    for (const [id, lights] of [['gg02_cyber_city_towers', ['night']], ['gg03_jhatpat_gali', ['dusk', 'night']]]) {
      const e = board.districts.find((x) => x.id === id);
      for (const l of lights) {
        expect(e.lights[l].wanted, `${id} ${l}`).toMatch(/online search/);
        for (const f of e.lights[l].frames.filter((x) => x.kind === 'photo')) expect(f.why).toMatch(/STAND-IN/);
      }
    }
  });

  it('plan_B22.json: build and gate tasks for the three zones, each with 3 to 5 acceptance lines, its fixed views named, deps inside the plan or real ids', () => {
    const plan = readJ('harness/state/plan_B22.json');
    expect(plan).toMatchObject({ batch: 'B22', task: 'P2-602' });
    const refs = new Set(plan.tasks.map((t) => t.ref));
    for (const r of ['B22-PROPS', 'B22-LIGHTS', 'B22-GATE', 'B22-GG02-E']) expect(refs.has(r), r).toBe(true);
    const views = new Set(Object.keys(ZONES).flatMap((zn) => zvAll[zn].views.map((v) => v[0])));
    for (const t of plan.tasks) {
      expect(t.accept.length, t.ref).toBeGreaterThanOrEqual(3);
      expect(t.accept.length, t.ref).toBeLessThanOrEqual(5);
      expect([...views].some((v) => t.accept.join(' ').includes(v)), `${t.ref} names a fixed view`).toBe(true);
      for (const dep of t.deps) expect(refs.has(dep) || /^P\d+-\d+$/.test(dep), `${t.ref} dep ${dep}`).toBe(true);
    }
    for (const zn of ['GG01', 'GG02', 'GG03']) for (const s of ['F', 'A', 'D', 'L']) expect(refs.has(`B22-${zn}-${s}`), `${zn} ${s}`).toBe(true);
    expect(JSON.stringify(plan)).not.toMatch(/owner photo/i);
  });
});

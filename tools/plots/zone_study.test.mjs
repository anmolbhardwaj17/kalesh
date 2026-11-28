// The PD-07 zone study (P2-367) on the real files: the blueprint place pd07 of harness/data/blueprints/chandni_chowk_galis.json
// (a section for every lane of the M01 gali shortcut with its width, tile and photo; the delta list; the trades and their
// room net cards), its facts and its target board entry. Pure file reads; node built-ins only.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { checkBoard } from '../benchmark/target.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const readJ = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const bp = readJ('harness/data/blueprints/chandni_chowk_galis.json');
const pd07 = bp.pd07;
const net = readJ('harness/design/map/roads/final_network.json');
const pieceOf = (id) => net.pieces.find((p) => p.id === id);
const lib = readJ('harness/data/asset_library.json');

describe('PD-07 zone study (P2-367)', () => {
  it('the blueprint draws no block yet, so the bake reads nothing new; the place names its zone and task', () => {
    expect(bp.area).toBe('chandni_chowk_galis');
    expect(bp.blocks).toEqual([]);
    expect(bp.restyle).toBeUndefined();
    expect(bp.clear).toBeUndefined();
    expect(pd07).toMatchObject({ zone: 'PD-07', task: 'P2-367' });
  });

  it('a section for every lane of the M01 shortcut: the network pieces exist, the width is the signed width, a game tile and a dated photo or a wanted line', () => {
    const lanes = pd07.section.m01;
    expect(lanes.map((l) => l.lane)).toEqual(['kagazi_8m', 'hauz_qazi_chowk', 'lal_kuan_9m']);
    for (const l of lanes) {
      expect(l.pieces.length, l.lane).toBeGreaterThan(0);
      for (const id of l.pieces) {
        const p = pieceOf(id);
        expect(p, id).toBeTruthy();
        expect(p.widthM, id).toBe(l.width_m);
        expect(p.access.auto && p.access.scooter && p.access.foot, id).toBe(true);
      }
      expect(l.tile.length, l.lane).toBeGreaterThan(0);
      expect(l.photo, l.lane).toMatch(/\d{4}-\d{2}-\d{2}|wanted/);
      expect(l.photos_m.clear_way[0], l.lane).toBeGreaterThan(0);
    }
    // the auto passes everywhere: no section leaves under 4 m of clear way on an 8 m or wider lane
    for (const l of lanes.filter((x) => x.width_m >= 8)) expect(l.photos_m.clear_way[0], l.lane).toBeGreaterThanOrEqual(4);
  });

  it('the delta list names at most 6 kinds outside set PD-01, each with a known source; every trade has a card id', () => {
    const props = pd07.delta.props;
    expect(props.length).toBeLessThanOrEqual(6);
    const pd01 = lib.sets['PD-01'].kinds;
    expect(pd01).toHaveLength(30);
    for (const d of [...props, ...pd07.delta.polish]) {
      expect(Object.keys(lib.sources), d.kind).toContain(d.source);
      expect(pd01, d.kind).not.toContain(d.kind);
    }
    for (const t of pd07.trades.rows) expect(t.card, t.trade).toMatch(t.new ? new RegExp(`^tex_room_chandni_chowk_galis_${t.trade}_net$`) : /^tex_room_[a-z_]+_net$/);
  });

  it('the target board entry is valid and every PD-07 photo has its date, author and licence', () => {
    const board = readJ('harness/data/target_board.json');
    expect(checkBoard(board)).toEqual([]);
    const e = board.districts.find((d) => d.id === 'pd07_old_city_lane');
    expect(e.zones).toEqual(['PD-07', 'PD-05', 'PD-06']);
    expect(e.areas).toEqual([]);
    const photos = Object.values(e.lights).flatMap((l) => l.frames).filter((f) => f.kind === 'photo');
    expect(photos.length).toBeGreaterThanOrEqual(5);
    for (const f of photos) {
      expect(f.date, f.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(f.lic && f.author, f.id).toBeTruthy();
      expect(fs.existsSync(path.join(ROOT, f.file)), f.file).toBe(true);
    }
  });

  it('the facts file carries the pd07 facts, each listed with check null until a rebake measures it', () => {
    const f = readJ('harness/design/areas/chandni_chowk_galis_layout_facts.json');
    const pd = f.facts.filter((x) => x.id.startsWith('pd07_'));
    expect(pd.length).toBeGreaterThanOrEqual(4);
    for (const x of pd) expect(x).toMatchObject({ check: null });
    expect(f.zones).toContain('PD-07');
  });
});

// The ST-01 and CP-05 zone studies (P2-368, P2-390): blueprint places st01 of gb_road_ajmeri_gate.json and cp05 of
// janpath.json, their facts, board views and target entries.
const KITS = ['gali', 'bazaar', 'hardware', 'hotel', 'market', 'office', 'colonnade', 'lutyens'];
const segM = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)) * 1000;
};
const distToPiece = (p, id) => { const pc = pieceOf(id); let d = Infinity; for (let i = 1; i < pc.pts.length; i++) d = Math.min(d, segM(p, pc.pts[i - 1], pc.pts[i])); return d; };

for (const [zone, task, area, key, entryId, prefix] of [
  ['ST-01', 'P2-368', 'gb_road_ajmeri_gate', 'st01', 'st01_transit_forecourt', 'st01_'],
  ['CP-05', 'P2-390', 'janpath', 'cp05', 'cp05_janpath_market', 'cp05_'],
]) {
  describe(`${zone} zone study (${task})`, () => {
    const file = readJ(`harness/data/blueprints/${area}.json`);
    const place = file[key];
    const zv = readJ('harness/data/zone_views.json')[zone];

    it('the blueprint draws no block yet, so the bake reads nothing new; the place names its zone and task', () => {
      expect(file.area).toBe(area);
      expect(file.blocks).toEqual([]);
      expect(file.restyle).toBeUndefined();
      expect(file.clear).toBeUndefined();
      expect(place).toMatchObject({ zone, task });
      expect(zv.report.blueprint).toBe(key);
    });

    it('the delta list names at most 6 kinds outside set PD-01 with known sources; every per100m kind outside PD-01 is on it; every trade has a card; the shop kit is a real kit', () => {
      const pd01 = lib.sets['PD-01'].kinds;
      const props = place.delta.props;
      expect(props.length).toBeLessThanOrEqual(6);
      for (const d of [...props, ...place.delta.polish]) {
        expect(Object.keys(lib.sources), d.kind).toContain(d.source);
        expect(pd01, d.kind).not.toContain(d.kind);
      }
      const listed = new Set([...props, ...place.delta.polish].map((d) => d.kind));
      for (const [g, rows] of Object.entries(place.per100m.props)) for (const [k, r] of Object.entries(rows)) {
        if (k.startsWith('_') || !Array.isArray(r)) continue;
        expect(r[0] <= r[1], `${g} ${k}`).toBe(true);
        if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on the delta list`).toBe(true);
      }
      for (const t of place.trades.rows) expect(t.card, t.trade).toMatch(t.new ? new RegExp(`^tex_room_${area}_${t.trade}_net$`) : /^tex_room_[a-z_]+_net$/);
      for (const t of place.trades.rows.filter((x) => x.new)) expect(t.night, t.trade).toBe(`tex_room_${area}_${t.trade}_night`);
      const kits = Object.entries(place.trades.kit).filter(([k]) => k !== 'note').map(([, v]) => v);
      expect(kits.length).toBeGreaterThan(0);
      for (const k of kits) expect(KITS, k).toContain(k);
    });

    it('the target board entry is valid and its own; every photo has its date, author and licence and is on disk; board views carry every fixed view in three lights', () => {
      const board = readJ('harness/data/target_board.json');
      expect(checkBoard(board)).toEqual([]);
      const e = board.districts.find((d) => d.id === entryId);
      expect(e.zones).toEqual([zone]);
      expect(e.areas).toEqual([]);
      for (const l of ['day', 'dusk', 'night']) {
        const content = e.lights[l].frames.filter((f) => f.kind === 'photo' || f.kind === 'owner');
        expect(content.length >= 2 || (content.length === 1 && e.lights[l].wanted), `${l}`).toBeTruthy();
        expect(e.lights[l].frames.filter((f) => f.kind === 'game')).toHaveLength(2);
      }
      const photos = Object.values(e.lights).flatMap((l) => l.frames).filter((f) => f.kind === 'photo');
      expect(photos.length).toBeGreaterThanOrEqual(5);
      for (const f of photos) {
        expect(f.date, f.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(f.lic && f.author, f.id).toBeTruthy();
        expect(f.file.startsWith(`harness/design/target/${zone}/`), f.file).toBe(true);
        expect(fs.existsSync(path.join(ROOT, f.file)), f.file).toBe(true);
      }
      const bm = readJ('harness/data/benchmark.json').views.filter((v) => v.zone === zone);
      const names = zv.views.map((v) => v[0]);
      expect(bm.map((v) => v.id).sort()).toEqual(names.flatMap((n) => ['day', 'dusk', 'night'].map((l) => `${n}_${l}`)).sort());
      for (const v of bm) {
        expect(v.id.startsWith(prefix)).toBe(true);
        expect(v.area).toBe(area);
        expect({ day: 15, dusk: 19, night: 22 }[v.id.split('_').pop()]).toBe(v.time);
        for (const r of v.real) expect(fs.existsSync(path.join(ROOT, r.file)), r.file).toBe(true);
      }
    });

    it(`the facts file carries the ${key} facts, each with check null until a rebake measures it`, () => {
      const f = readJ(`harness/design/areas/${area}_layout_facts.json`);
      const own = f.facts.filter((x) => x.id.startsWith(prefix));
      expect(own.length).toBeGreaterThanOrEqual(3);
      for (const x of own) expect(x).toMatchObject({ check: null });
      expect(f.zones).toContain(zone);
    });
  });
}

describe('ST-01 positions (P2-368)', () => {
  const st01 = readJ('harness/data/blueprints/gb_road_ajmeri_gate.json').st01;
  it('Ajmeri Gate: the network gate point with its OSM, Wikidata and ASI ids, standing off the road pieces (no road moved)', () => {
    const g = net.gates.find((x) => x.district === 'ST' && x.name === 'Ajmeri Gate');
    expect(st01.anchors.ajmeri_gate.at).toEqual(g.at);
    expect(st01.anchors.ajmeri_gate.source).toMatch(/OSM way\/973086049/);
    expect(st01.anchors.ajmeri_gate.source).toMatch(/Wikidata Q12413243/);
    expect(st01.anchors.ajmeri_gate.source).toMatch(/ASI N-DL-2/);
    const fact = readJ('harness/design/areas/gb_road_ajmeri_gate_layout_facts.json').facts.find((x) => x.id === 'st01_gate_position');
    expect(fact.text).toContain('[-0.33, 3.55]');
    // 29 m from Asaf Ali Road's centre line: outside its 6.6 m half width, on the island
    expect(distToPiece(g.at, 'w28103855.1')).toBeGreaterThan(20);
  });
  it('the drop-off bay: four corners in km, 35 m long, against the west kerb of the 13.2 m one way of Bhavbhuti Marg, inside the zone box', () => {
    const c = st01.anchors.dropoff_bay.corners;
    expect(c).toHaveLength(4);
    for (const p of c) {
      expect(p[0] >= -0.75 && p[0] <= -0.25 && p[1] >= 3.25 && p[1] <= 3.75).toBe(true);
      const d = Math.min(distToPiece(p, 'w621264146.0'), distToPiece(p, 'w590609988.0'));
      expect(d, String(p)).toBeGreaterThan(6.4);
      expect(d, String(p)).toBeLessThan(12.5);
    }
    expect(Math.abs(c[0][1] - c[1][1]) * 1000).toBeCloseTo(35, 0);
    expect(pieceOf('w621264146.0').widthM).toBe(13.2);
    expect(pieceOf('w621264146.0').oneway).toBe(true);
  });
});

// The B1 zone sheets (P2-594): places pd04, pd05 and pd06 of chandni_chowk_galis.json, the batch delta list b1_delta,
// their facts, fixed views and board views.
describe('B1 zone sheets PD-04, PD-05, PD-06 (P2-594)', () => {
  const zvAll = readJ('harness/data/zone_views.json');
  const bm = readJ('harness/data/benchmark.json').views;
  const facts = readJ('harness/design/areas/chandni_chowk_galis_layout_facts.json');
  const d = bp.b1_delta;
  const known = new Set(Object.keys(lib.kinds ? (Array.isArray(lib.kinds) ? Object.fromEntries(lib.kinds.map((k) => [k.id || k.kind, 1])) : lib.kinds) : {}));

  it('the blueprint still draws nothing; the batch delta names at most 6 new kinds, none in the library, each with a known source; library rows are library kinds outside set PD-01', () => {
    expect(bp.blocks).toEqual([]);
    expect(bp.restyle).toBeUndefined();
    expect(bp.clear).toBeUndefined();
    expect(d.zone).toBeUndefined();
    expect(d.props.length).toBeLessThanOrEqual(6);
    const pd01 = lib.sets['PD-01'].kinds;
    for (const x of [...d.props, ...d.library, ...d.polish]) {
      expect(Object.keys(lib.sources), x.kind).toContain(x.source);
      expect(pd01, x.kind).not.toContain(x.kind);
    }
    for (const x of d.props) expect(known.has(x.kind), `${x.kind} is already a library kind`).toBe(false);
    for (const x of d.library) expect(known.has(x.kind), `${x.kind} is no library kind`).toBe(true);
  });

  for (const [zone, key] of [['PD-04', 'pd04'], ['PD-05', 'pd05'], ['PD-06', 'pd06']]) {
    describe(`${zone} (${key})`, () => {
      const place = bp[key];
      const zv = zvAll[zone];
      it('the place names its zone and task; every section piece is in the signed network with its signed width; tiles and a dated or wanted photo', () => {
        expect(place).toMatchObject({ zone, task: 'P2-594' });
        expect(zv.report.blueprint).toBe(key);
        for (const l of place.section.lanes) {
          for (const id of l.pieces) expect(pieceOf(id), id).toBeTruthy();
          const ws = l.pieces.map((id) => pieceOf(id).widthM);
          expect(Array.isArray(l.width_m) ? [Math.min(...ws), Math.max(...ws)] : [ws[0], ws[0]], l.lane).toEqual(Array.isArray(l.width_m) ? l.width_m : [l.width_m, l.width_m]);
          expect(l.tile.length, l.lane).toBeGreaterThan(0);
          expect(l.photo, l.lane).toMatch(/\d{4}-\d{2}-\d{2}|wanted/);
        }
      });
      it('every per100m kind outside PD-01 is on the batch delta, its own delta names only batch kinds, every trade has its card', () => {
        const pd01 = lib.sets['PD-01'].kinds;
        const listed = new Set([...d.props, ...d.library, ...d.polish].map((x) => x.kind));
        for (const [g, rows] of Object.entries(place.per100m.props)) {
          const flat = g === 'once' ? Object.values(rows).flatMap((o) => Object.entries(o)) : Object.entries(rows);
          for (const [k, r] of flat) {
            if (k.startsWith('_')) continue;
            if (Array.isArray(r)) expect(r[0] <= r[1], `${g} ${k}`).toBe(true);
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b1_delta`).toBe(true);
          }
        }
        for (const k of [...place.delta.props, ...place.delta.library, ...place.delta.polish]) expect(listed.has(k), k).toBe(true);
        for (const t of place.trades.rows) expect(t.card, t.trade).toMatch(t.new ? new RegExp(`^tex_room_chandni_chowk_galis_${t.trade}_net$`) : /^tex_room_[a-z_]+_net$/);
        for (const t of place.trades.rows.filter((x) => x.new)) expect(t.night, t.trade).toBe(`tex_room_chandni_chowk_galis_${t.trade}_night`);
        for (const p of place.plots) for (const tr of p.trades) expect(place.trades.rows.map((r) => r.trade), `${p.id} ${tr}`).toContain(tr);
      });
      it('6 to 8 eye views and 1 top view; the board carries every view in three lights at 15, 19 and 22', () => {
        const eye = zv.views.filter((v) => v[3] >= 0);
        expect(eye.length).toBeGreaterThanOrEqual(6);
        expect(eye.length).toBeLessThanOrEqual(8);
        expect(zv.views.filter((v) => v[3] === -1)).toHaveLength(1);
        const mine = bm.filter((v) => v.zone === zone);
        expect(mine.map((v) => v.id).sort()).toEqual(zv.views.flatMap((v) => ['day', 'dusk', 'night'].map((l) => `${v[0]}_${l}`)).sort());
        for (const v of mine) {
          expect(v.id.startsWith(`${key}_`)).toBe(true);
          expect(v.area).toBe('chandni_chowk_galis');
          expect({ day: 15, dusk: 19, night: 22 }[v.id.split('_').pop()]).toBe(v.time);
          for (const r of v.real) expect(fs.existsSync(path.join(ROOT, r.file)), r.file).toBe(true);
        }
      });
      it('the facts file lists the zone and carries at least 3 of its facts with check null', () => {
        expect(facts.zones).toContain(zone);
        const own = facts.facts.filter((x) => x.id.startsWith(`${key}_`));
        expect(own.length).toBeGreaterThanOrEqual(3);
        for (const x of own) expect(x).toMatchObject({ check: null });
      });
    });
  }
});

// The B5 zone sheets (P2-595): places cp04 and cp07 of janpath.json and cp06 of jantar_mantar.json, the batch delta
// b5_delta, their facts, fixed views and board views, and the draft plan harness/state/plan_B5.json.
describe('B5 zone sheets CP-04, CP-06, CP-07 (P2-595)', () => {
  const zvAll = readJ('harness/data/zone_views.json');
  const bm = readJ('harness/data/benchmark.json').views;
  const jp = readJ('harness/data/blueprints/janpath.json');
  const jm = readJ('harness/data/blueprints/jantar_mantar.json');
  const d = jp.b5_delta;
  const known = new Set(Object.keys(lib.kinds ? (Array.isArray(lib.kinds) ? Object.fromEntries(lib.kinds.map((k) => [k.id || k.kind, 1])) : lib.kinds) : {}));
  const pd01 = lib.sets['PD-01'].kinds;

  it('neither blueprint draws anything yet; the batch delta names at most 6 new kinds, none in the library, each with a known source', () => {
    for (const b of [jp, jm]) {
      expect(b.blocks).toEqual([]);
      expect(b.restyle).toBeUndefined();
      expect(b.clear).toBeUndefined();
    }
    expect(jm.area).toBe('jantar_mantar');
    expect(d.zone).toBeUndefined();
    expect(d.props.length).toBeLessThanOrEqual(6);
    for (const x of [...d.props, ...d.library, ...d.polish]) {
      expect(Object.keys(lib.sources), x.kind).toContain(x.source);
      expect(pd01, x.kind).not.toContain(x.kind);
    }
    for (const x of d.props) expect(known.has(x.kind), `${x.kind} is already a library kind`).toBe(false);
    for (const x of d.library) expect(known.has(x.kind), `${x.kind} is no library kind`).toBe(true);
    for (const t of d.trades_new) expect(t.card).toBe(`tex_room_janpath_${t.trade}_net`);
  });

  for (const [zone, key, bp, area, factsFile] of [
    ['CP-04', 'cp04', jp, 'janpath', 'janpath'],
    ['CP-06', 'cp06', jm, 'jantar_mantar', 'jantar_mantar'],
    ['CP-07', 'cp07', jp, 'janpath', 'janpath'],
  ]) {
    describe(`${zone} (${key})`, () => {
      const place = bp[key];
      const zv = zvAll[zone];
      const facts = readJ(`harness/design/areas/${factsFile}_layout_facts.json`);
      it('the place names its zone and task; every section piece is in the signed network with its signed width; tiles and a dated or wanted photo', () => {
        expect(place).toMatchObject({ zone, task: 'P2-595' });
        expect(zv.report.blueprint).toBe(key);
        expect(zv.area).toBe(area);
        for (const l of place.section.lanes) {
          for (const id of l.pieces) expect(pieceOf(id), id).toBeTruthy();
          const ws = l.pieces.map((id) => pieceOf(id).widthM);
          expect(Array.isArray(l.width_m) ? [Math.min(...ws), Math.max(...ws)] : [ws[0], ws[0]], l.lane).toEqual(Array.isArray(l.width_m) ? l.width_m : [l.width_m, l.width_m]);
          expect(l.tile.length, l.lane).toBeGreaterThan(0);
          expect(l.photo, l.lane).toMatch(/\d{4}-\d{2}-\d{2}|wanted/);
        }
      });
      it('every per100m kind outside PD-01 is on the batch delta, its own delta names only batch kinds, every trade has its card', () => {
        const listed = new Set([...d.props, ...d.library, ...d.polish].map((x) => x.kind));
        for (const [g, rows] of Object.entries(place.per100m.props)) {
          if (g.startsWith('_')) continue;
          const flat = g === 'once' ? Object.values(rows).flatMap((o) => Object.entries(o)) : Object.entries(rows);
          for (const [k, r] of flat) {
            if (k.startsWith('_')) continue;
            if (Array.isArray(r)) expect(r[0] <= r[1], `${g} ${k}`).toBe(true);
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b5_delta`).toBe(true);
          }
        }
        for (const k of [...place.delta.props, ...place.delta.library, ...place.delta.polish]) expect(listed.has(k), k).toBe(true);
        for (const t of place.trades.rows) expect(t.card, t.trade).toMatch(t.new ? new RegExp(`^tex_room_janpath_${t.trade}_net$`) : /^tex_room_[a-z_]+_net$/);
        for (const t of place.trades.rows.filter((x) => x.new)) expect(t.night, t.trade).toBe(`tex_room_janpath_${t.trade}_night`);
        for (const p of place.plots) for (const tr of p.trades) expect(place.trades.rows.map((r) => r.trade), `${p.id} ${tr}`).toContain(tr);
      });
      it('6 to 8 eye views and 1 top view inside box_km; the board carries every view in three lights at 15, 19 and 22', () => {
        const eye = zv.views.filter((v) => v[3] >= 0);
        expect(eye.length).toBeGreaterThanOrEqual(6);
        expect(eye.length).toBeLessThanOrEqual(8);
        expect(zv.views.filter((v) => v[3] === -1)).toHaveLength(1);
        const [x0, x1, y0, y1] = zv.box_km;
        for (const v of zv.views) {
          const kx = (v[1] - 621.6) / 1000, ky = (467.2 - v[2]) / 1000;
          expect(kx >= x0 && kx <= x1 && ky >= y0 && ky <= y1, v[0]).toBe(true);
        }
        const mine = bm.filter((v) => v.zone === zone);
        expect(mine.map((v) => v.id).sort()).toEqual(zv.views.flatMap((v) => ['day', 'dusk', 'night'].map((l) => `${v[0]}_${l}`)).sort());
        for (const v of mine) {
          expect(v.id.startsWith(`${key}_`)).toBe(true);
          expect(v.area).toBe(area);
          expect({ day: 15, dusk: 19, night: 22 }[v.id.split('_').pop()]).toBe(v.time);
          expect(v.real.length).toBeGreaterThan(0);
          for (const r of v.real) expect(fs.existsSync(path.join(ROOT, r.file)), r.file).toBe(true);
        }
      });
      it('the facts file lists the zone and carries at least 3 of its facts with check null', () => {
        expect(facts.zones).toContain(zone);
        const own = facts.facts.filter((x) => x.id.startsWith(`${key}_`));
        expect(own.length).toBeGreaterThanOrEqual(3);
        for (const x of own) expect(x).toMatchObject({ check: null });
      });
    });
  }

  it('plan_B5.json: build and gate tasks for the four zones, each with 3 to 5 acceptance lines, its fixed views named, deps inside the plan or real ids', () => {
    const plan = readJ('harness/state/plan_B5.json');
    expect(plan).toMatchObject({ batch: 'B5', task: 'P2-595' });
    const refs = new Set(plan.tasks.map((t) => t.ref));
    for (const r of ['B5-PROPS', 'B5-LIGHTS', 'B5-GATE']) expect(refs.has(r), r).toBe(true);
    const views = new Set(['CP-04', 'CP-05', 'CP-06', 'CP-07'].flatMap((z) => zvAll[z].views.map((v) => v[0])));
    for (const t of plan.tasks) {
      expect(t.accept.length, t.ref).toBeGreaterThanOrEqual(3);
      expect(t.accept.length, t.ref).toBeLessThanOrEqual(5);
      expect([...views].some((v) => t.accept.join(' ').includes(v)), `${t.ref} names a fixed view`).toBe(true);
      for (const dep of t.deps) expect(refs.has(dep) || /^P2-\d+$/.test(dep), `${t.ref} dep ${dep}`).toBe(true);
    }
    for (const z of ['cp04', 'cp05', 'cp06', 'cp07']) for (const s of ['F', 'A', 'D', 'L']) expect(refs.has(`B5-${z.toUpperCase()}-${s}`), `${z} ${s}`).toBe(true);
  });
});

// The B2 zone sheets (P2-596): place pd03 of chandni_chowk_main.json, places pd09 and pd10 of chandni_chowk_galis.json
// (kept there until their fronts tasks draw bazaar_dastarkhwan and sitara_itwar_bazaar), the batch delta b2_delta, their
// facts, fixed views and board views, and the draft plan harness/state/plan_B2.json.
describe('B2 zone sheets PD-03, PD-09, PD-10 (P2-596)', () => {
  const zvAll = readJ('harness/data/zone_views.json');
  const bm = readJ('harness/data/benchmark.json').views;
  const main = readJ('harness/data/blueprints/chandni_chowk_main.json');
  const galis = readJ('harness/data/blueprints/chandni_chowk_galis.json');
  const d = galis.b2_delta;
  const known = new Set(Object.keys(lib.kinds ? (Array.isArray(lib.kinds) ? Object.fromEntries(lib.kinds.map((k) => [k.id || k.kind, 1])) : lib.kinds) : {}));
  const pd01 = lib.sets['PD-01'].kinds;
  // kinds planned by an earlier delta that B2 only uses
  const planned = new Set([
    ...main.pd02.delta.props.map((x) => x.kind),
    ...galis.pd07.delta.props.map((x) => x.kind),
    ...galis.b1_delta.props.map((x) => x.kind),
  ]);

  it('galis still draws nothing and main only what it drew before; the batch delta names at most 6 new kinds, none in the library, each with a known source; shared kinds are planned elsewhere', () => {
    expect(galis.blocks).toEqual([]);
    expect(galis.restyle).toBeUndefined();
    expect(galis.clear).toBeUndefined();
    expect(main.pd03.zone).toBe('PD-03');
    expect(d.zone).toBeUndefined();
    expect(d.props.length).toBeLessThanOrEqual(6);
    for (const x of [...d.props, ...d.library, ...d.polish]) {
      expect(Object.keys(lib.sources), x.kind).toContain(x.source);
      expect(pd01, x.kind).not.toContain(x.kind);
    }
    for (const x of d.props) expect(known.has(x.kind) || planned.has(x.kind), `${x.kind} is already a library or planned kind`).toBe(false);
    for (const x of d.library) expect(known.has(x.kind), `${x.kind} is no library kind`).toBe(true);
    for (const x of d.shared) expect(planned.has(x.kind), `${x.kind} is not planned by pd02, pd07 or b1`).toBe(true);
    for (const t of d.trades_new) expect(t.card).toBe(`tex_room_${t.area}_${t.trade}_net`);
    expect(d.props.map((x) => x.kind)).not.toContain('sunehri_masjid');
  });

  for (const [zone, key, bp, area] of [
    ['PD-03', 'pd03', main, 'chandni_chowk_main'],
    ['PD-09', 'pd09', galis, 'chandni_chowk_galis'],
    ['PD-10', 'pd10', galis, 'chandni_chowk_galis'],
  ]) {
    describe(`${zone} (${key})`, () => {
      const place = bp[key];
      const zv = zvAll[zone];
      const facts = readJ(`harness/design/areas/${area}_layout_facts.json`);
      it('the place names its zone and task; every section piece is in the signed network with its signed width; tiles and a dated or wanted photo', () => {
        expect(place).toMatchObject({ zone, task: 'P2-596' });
        expect(zv.report.blueprint).toBe(key);
        expect(zv.area).toBe(area);
        for (const l of place.section.lanes) {
          for (const id of l.pieces) expect(pieceOf(id), id).toBeTruthy();
          const ws = l.pieces.map((id) => pieceOf(id).widthM);
          expect([Math.min(...ws), Math.max(...ws)], l.lane).toEqual(Array.isArray(l.width_m) ? l.width_m : [l.width_m, l.width_m]);
          expect(l.tile.length, l.lane).toBeGreaterThan(0);
          expect(l.photo, l.lane).toMatch(/\d{4}-\d{2}-\d{2}|wanted/);
        }
      });
      it('every per100m kind outside PD-01 is on the batch delta, its own delta names only batch kinds, every trade has its card', () => {
        const listed = new Set([...d.props, ...d.library, ...d.polish, ...d.shared].map((x) => x.kind));
        for (const [g, rows] of Object.entries(place.per100m.props)) {
          if (g.startsWith('_')) continue;
          const flat = g === 'once' ? Object.values(rows).flatMap((o) => Object.entries(o)) : Object.entries(rows);
          for (const [k, r] of flat) {
            if (k.startsWith('_')) continue;
            if (Array.isArray(r)) expect(r[0] <= r[1], `${g} ${k}`).toBe(true);
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b2_delta`).toBe(true);
          }
        }
        for (const k of [...place.delta.props, ...place.delta.library, ...place.delta.polish, ...place.delta.shared]) expect(listed.has(k), k).toBe(true);
        for (const t of place.trades.rows) expect(t.card, t.trade).toMatch(t.new ? new RegExp(`^tex_room_${area}_${t.trade}_net$`) : /^tex_room_[a-z_]+_net$/);
        for (const t of place.trades.rows.filter((x) => x.new)) expect(t.night, t.trade).toBe(`tex_room_${area}_${t.trade}_night`);
        for (const p of place.plots) for (const tr of p.trades) expect(place.trades.rows.map((r) => r.trade), `${p.id} ${tr}`).toContain(tr);
      });
      it('6 to 8 eye views and 1 top view inside box_km; the board carries every view in three lights at 15, 19 and 22', () => {
        const eye = zv.views.filter((v) => v[3] >= 0);
        expect(eye.length).toBeGreaterThanOrEqual(6);
        expect(eye.length).toBeLessThanOrEqual(8);
        expect(zv.views.filter((v) => v[3] === -1)).toHaveLength(1);
        const [x0, x1, y0, y1] = zv.box_km;
        for (const v of zv.views) {
          const kx = (v[1] - 621.6) / 1000, ky = (467.2 - v[2]) / 1000;
          expect(kx >= x0 && kx <= x1 && ky >= y0 && ky <= y1, v[0]).toBe(true);
        }
        const mine = bm.filter((v) => v.zone === zone);
        expect(mine.map((v) => v.id).sort()).toEqual(zv.views.flatMap((v) => ['day', 'dusk', 'night'].map((l) => `${v[0]}_${l}`)).sort());
        for (const v of mine) {
          expect(v.id.startsWith(`${key}_`)).toBe(true);
          expect(v.area).toBe(area);
          expect({ day: 15, dusk: 19, night: 22 }[v.id.split('_').pop()]).toBe(v.time);
          expect(v.real.length).toBeGreaterThan(0);
          for (const r of v.real) expect(fs.existsSync(path.join(ROOT, r.file)), r.file).toBe(true);
        }
      });
      it('the facts file lists the zone and carries at least 3 of its facts with check null', () => {
        expect(facts.zones).toContain(zone);
        const own = facts.facts.filter((x) => x.id.startsWith(`${key}_`));
        expect(own.length).toBeGreaterThanOrEqual(3);
        for (const x of own) expect(x).toMatchObject({ check: null });
      });
    });
  }

  it('the PD-10 edge item is the Sunehri Masjid by the Red Fort (Q16900896), not the Chowk one (Q16900897)', () => {
    const pin = galis.pd10.anchors.sunehri_pin;
    expect(pin.at).toEqual([0.997, 4.163]);
    expect(pin.note).toContain('Q16900896');
    const chowk = readJ('harness/data/landmarks_markers.json');
    expect(JSON.stringify(chowk)).toContain('Q16900897');
    expect(Math.hypot(pin.at[0] - 0.24, pin.at[1] - 4.784)).toBeGreaterThan(0.5);
  });

  it('plan_B2.json: build and gate tasks for the three zones, each with 3 to 5 acceptance lines, its fixed views named, deps inside the plan or real ids', () => {
    const plan = readJ('harness/state/plan_B2.json');
    expect(plan).toMatchObject({ batch: 'B2', task: 'P2-596' });
    const refs = new Set(plan.tasks.map((t) => t.ref));
    for (const r of ['B2-PROPS', 'B2-LIGHTS', 'B2-GATE']) expect(refs.has(r), r).toBe(true);
    const views = new Set(['PD-03', 'PD-09', 'PD-10'].flatMap((z) => zvAll[z].views.map((v) => v[0])));
    for (const t of plan.tasks) {
      expect(t.accept.length, t.ref).toBeGreaterThanOrEqual(3);
      expect(t.accept.length, t.ref).toBeLessThanOrEqual(5);
      expect([...views].some((v) => t.accept.join(' ').includes(v)), `${t.ref} names a fixed view`).toBe(true);
      for (const dep of t.deps) expect(refs.has(dep) || /^P2-\d+$/.test(dep), `${t.ref} dep ${dep}`).toBe(true);
    }
    for (const z of ['pd03', 'pd09', 'pd10']) for (const s of ['F', 'A', 'D', 'L']) expect(refs.has(`B2-${z.toUpperCase()}-${s}`), `${z} ${s}`).toBe(true);
  });
});

// The B4 zone sheets (P2-597): place cp01 and the batch delta b4_delta of cp_inner_circle.json, places cp02 and cp03 of
// cp_outer_circle.json, their facts, fixed views and board views, and the draft plan harness/state/plan_B4.json.
describe('B4 zone sheets CP-01, CP-02, CP-03 (P2-597)', () => {
  const zvAll = readJ('harness/data/zone_views.json');
  const bm = readJ('harness/data/benchmark.json').views;
  const ic = readJ('harness/data/blueprints/cp_inner_circle.json');
  const oc = readJ('harness/data/blueprints/cp_outer_circle.json');
  const d = ic.b4_delta;
  const known = new Set(Object.keys(lib.kinds ? (Array.isArray(lib.kinds) ? Object.fromEntries(lib.kinds.map((k) => [k.id || k.kind, 1])) : lib.kinds) : {}));
  const pd01 = lib.sets['PD-01'].kinds;

  it('neither blueprint draws anything yet; the batch delta names at most 6 new kinds, none in the library, each with a known source', () => {
    for (const [b, area] of [[ic, 'cp_inner_circle'], [oc, 'cp_outer_circle']]) {
      expect(b.area).toBe(area);
      expect(b.blocks).toEqual([]);
      expect(b.restyle).toBeUndefined();
      expect(b.clear).toBeUndefined();
    }
    expect(d.zone).toBeUndefined();
    expect(d.props.length).toBeLessThanOrEqual(6);
    for (const x of [...d.props, ...d.library, ...d.polish]) {
      expect(Object.keys(lib.sources), x.kind).toContain(x.source);
      expect(pd01, x.kind).not.toContain(x.kind);
    }
    for (const x of d.props) expect(known.has(x.kind), `${x.kind} is already a library kind`).toBe(false);
    for (const x of d.library) expect(known.has(x.kind), `${x.kind} is no library kind`).toBe(true);
    for (const t of d.trades_new) expect(t.card).toMatch(new RegExp(`^tex_room_cp_(inner|outer)_circle_${t.trade}_net$`));
  });

  for (const [zone, key, bp, area, factsFile] of [
    ['CP-01', 'cp01', ic, 'cp_inner_circle', 'cp_inner_circle'],
    ['CP-02', 'cp02', oc, 'cp_outer_circle', 'cp_outer_circle'],
    ['CP-03', 'cp03', oc, 'cp_outer_circle', 'cp_outer_circle'],
  ]) {
    describe(`${zone} (${key})`, () => {
      const place = bp[key];
      const zv = zvAll[zone];
      const facts = readJ(`harness/design/areas/${factsFile}_layout_facts.json`);
      it('the place names its zone and task; every section piece is in the signed network with its signed width; tiles and a dated or wanted photo', () => {
        expect(place).toMatchObject({ zone, task: 'P2-597' });
        expect(zv.report.blueprint).toBe(key);
        expect(zv.area).toBe(area);
        for (const l of place.section.lanes) {
          for (const id of l.pieces) expect(pieceOf(id), id).toBeTruthy();
          const ws = l.pieces.map((id) => pieceOf(id).widthM);
          expect(Array.isArray(l.width_m) ? [Math.min(...ws), Math.max(...ws)] : [ws[0], ws[0]], l.lane).toEqual(Array.isArray(l.width_m) ? l.width_m : [l.width_m, l.width_m]);
          expect(l.tile.length, l.lane).toBeGreaterThan(0);
          expect(l.photo, l.lane).toMatch(/\d{4}-\d{2}-\d{2}|wanted/);
        }
      });
      it('every per100m kind outside PD-01 is on the batch delta, its own delta names only batch kinds, every trade has its card', () => {
        const listed = new Set([...d.props, ...d.library, ...d.polish].map((x) => x.kind));
        for (const [g, rows] of Object.entries(place.per100m.props)) {
          if (g.startsWith('_')) continue;
          const flat = g === 'once' ? Object.values(rows).flatMap((o) => Object.entries(o)) : Object.entries(rows);
          for (const [k, r] of flat) {
            if (k.startsWith('_')) continue;
            if (Array.isArray(r)) expect(r[0] <= r[1], `${g} ${k}`).toBe(true);
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b4_delta`).toBe(true);
          }
        }
        for (const k of [...place.delta.props, ...place.delta.library, ...place.delta.polish]) expect(listed.has(k), k).toBe(true);
        const cards = new Set(d.trades_new.map((t) => t.card));
        for (const t of place.trades.rows) expect(t.card, t.trade).toMatch(/^tex_room_[a-z_]+_net$/);
        for (const t of place.trades.rows.filter((x) => x.new)) { expect(cards.has(t.card), t.trade).toBe(true); expect(t.night, t.trade).toBe(t.card.replace(/_net$/, '_night')); }
        for (const p of place.plots) for (const tr of p.trades) expect(place.trades.rows.map((r) => r.trade), `${p.id} ${tr}`).toContain(tr);
      });
      it('6 to 8 eye views and 1 top view inside box_km; the board carries every view in three lights at 15, 19 and 22', () => {
        const eye = zv.views.filter((v) => v[3] >= 0);
        expect(eye.length).toBeGreaterThanOrEqual(6);
        expect(eye.length).toBeLessThanOrEqual(8);
        expect(zv.views.filter((v) => v[3] === -1)).toHaveLength(1);
        const [x0, x1, y0, y1] = zv.box_km;
        for (const v of zv.views) {
          const kx = (v[1] - 621.6) / 1000, ky = (467.2 - v[2]) / 1000;
          expect(kx >= x0 && kx <= x1 && ky >= y0 && ky <= y1, v[0]).toBe(true);
        }
        const mine = bm.filter((v) => v.zone === zone);
        expect(mine.map((v) => v.id).sort()).toEqual(zv.views.flatMap((v) => ['day', 'dusk', 'night'].map((l) => `${v[0]}_${l}`)).sort());
        for (const v of mine) {
          expect(v.id.startsWith(`${key}_`)).toBe(true);
          expect(v.area).toBe(area);
          expect({ day: 15, dusk: 19, night: 22 }[v.id.split('_').pop()]).toBe(v.time);
          expect(v.real.length).toBeGreaterThan(0);
          for (const r of v.real) expect(fs.existsSync(path.join(ROOT, r.file)), r.file).toBe(true);
        }
      });
      it('the facts file lists the zone and carries at least 3 of its facts with check null', () => {
        expect(facts.zones).toContain(zone);
        const own = facts.facts.filter((x) => x.id.startsWith(`${key}_`));
        expect(own.length).toBeGreaterThanOrEqual(3);
        for (const x of own) expect(x).toMatchObject({ check: null });
      });
    });
  }

  it('the owner picks and edge items carry their real spot or say they are outside our zone boxes', () => {
    const names = [...ic.cp01.landmarks, ...oc.cp02.landmarks, ...oc.cp03.landmarks].map((l) => l.name).join(' | ');
    for (const n of ['Connaught Place circle', 'Statesman House', 'Hanuman Mandir', 'Barakhamba towers', 'Ranjit Singh flyover', 'Shivaji Bridge halt', 'Barakhamba Road (Blue Line)']) expect(names, n).toContain(n);
    expect(ic.cp01.anchors.flag).toMatchObject({ osm: 'node/3686760511', wikidata: 'Q17156018' });
    expect(oc.cp02.anchors.marquee.osm).toMatch(/^node\/7040469986/);
  });

  it('plan_B4.json: build and gate tasks for the three zones, each with 3 to 5 acceptance lines, its fixed views named, deps inside the plan or real ids', () => {
    const plan = readJ('harness/state/plan_B4.json');
    expect(plan).toMatchObject({ batch: 'B4', task: 'P2-597' });
    const refs = new Set(plan.tasks.map((t) => t.ref));
    for (const r of ['B4-PROPS', 'B4-LIGHTS', 'B4-GATE']) expect(refs.has(r), r).toBe(true);
    const views = new Set(['CP-01', 'CP-02', 'CP-03'].flatMap((z) => zvAll[z].views.map((v) => v[0])));
    for (const t of plan.tasks) {
      expect(t.accept.length, t.ref).toBeGreaterThanOrEqual(3);
      expect(t.accept.length, t.ref).toBeLessThanOrEqual(5);
      expect([...views].some((v) => t.accept.join(' ').includes(v)), `${t.ref} names a fixed view`).toBe(true);
      for (const dep of t.deps) expect(refs.has(dep) || /^P\d+-\d+$/.test(dep), `${t.ref} dep ${dep}`).toBe(true);
    }
    for (const z of ['cp01', 'cp02', 'cp03']) for (const s of ['F', 'A', 'D', 'L']) expect(refs.has(`B4-${z.toUpperCase()}-${s}`), `${z} ${s}`).toBe(true);
  });
});

describe('B6 zone sheets IT-01, IT-02, IT-S1 (P2-598)', () => {
  const zvAll = readJ('harness/data/zone_views.json');
  const bm = readJ('harness/data/benchmark.json').views;
  const bp = readJ('harness/data/blueprints/ito.json');
  const d = bp.b6_delta;
  const known = new Set(Object.keys(lib.kinds ? (Array.isArray(lib.kinds) ? Object.fromEntries(lib.kinds.map((k) => [k.id || k.kind, 1])) : lib.kinds) : {}));
  const pd01 = lib.sets['PD-01'].kinds;
  const facts = readJ('harness/design/areas/ito_layout_facts.json');
  const b4 = readJ('harness/data/blueprints/cp_inner_circle.json').b4_delta;

  it('the blueprint draws nothing yet; the batch delta names at most 6 new kinds, none in the library, each with a known source; borrowed kinds come from an earlier delta', () => {
    expect(bp.area).toBe('ito');
    expect(bp.blocks).toEqual([]);
    expect(bp.restyle).toBeUndefined();
    expect(bp.clear).toBeUndefined();
    expect(d.zone).toBeUndefined();
    expect(d.props.length).toBeLessThanOrEqual(6);
    for (const x of [...d.props, ...d.library, ...d.polish]) {
      expect(Object.keys(lib.sources), x.kind).toContain(x.source);
      expect(pd01, x.kind).not.toContain(x.kind);
    }
    for (const x of d.props) expect(known.has(x.kind), `${x.kind} is already a library kind`).toBe(false);
    for (const x of d.library) expect(known.has(x.kind), `${x.kind} is no library kind`).toBe(true);
    const b4kinds = b4.props.map((x) => x.kind);
    for (const k of ['metro_gate_kiosk', 'newspaper_stand']) expect(b4kinds, k).toContain(k);
    for (const t of d.trades_new) expect(t.card).toMatch(new RegExp(`^tex_room_ito_${t.trade}_net$`));
  });

  for (const [zone, key, minEye, maxEye] of [['IT-01', 'it01', 6, 8], ['IT-02', 'it02', 6, 8], ['IT-S1', 'its1', 3, 4]]) {
    describe(`${zone} (${key})`, () => {
      const place = bp[key];
      const zv = zvAll[zone];
      it('the place names its zone and task; every section piece is in the signed network with its signed width; tiles and a dated or wanted photo', () => {
        expect(place).toMatchObject({ zone, task: 'P2-598' });
        expect(zv.report.blueprint).toBe(key);
        expect(zv.area).toBe('ito');
        for (const l of place.section.lanes) {
          for (const id of l.pieces) expect(pieceOf(id), id).toBeTruthy();
          const ws = l.pieces.map((id) => pieceOf(id).widthM);
          expect(Array.isArray(l.width_m) ? [Math.min(...ws), Math.max(...ws)] : [ws[0], ws[0]], l.lane).toEqual(Array.isArray(l.width_m) ? l.width_m : [l.width_m, l.width_m]);
          expect(l.in_box_m, l.lane).toBeGreaterThan(0);
          expect(l.tile.length, l.lane).toBeGreaterThan(0);
          expect(l.photo, l.lane).toMatch(/\d{4}-\d{2}-\d{2}|wanted/);
        }
      });
      it('every per100m kind outside PD-01 is on the batch delta, its own delta names only batch kinds, every trade has its card', () => {
        const listed = new Set([...d.props, ...d.library, ...d.polish, ...d.from_batches].map((x) => x.kind));
        for (const [g, rows] of Object.entries(place.per100m.props)) {
          if (g.startsWith('_')) continue;
          const flat = g === 'once' ? Object.values(rows).flatMap((o) => Object.entries(o)) : Object.entries(rows);
          for (const [k, r] of flat) {
            if (k.startsWith('_')) continue;
            expect(r[0] <= r[1], `${g} ${k}`).toBe(true);
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b6_delta`).toBe(true);
          }
        }
        for (const k of [...place.delta.props, ...place.delta.library, ...place.delta.polish, ...place.delta.from_batches]) expect(listed.has(k), k).toBe(true);
        const cards = new Set(d.trades_new.map((t) => t.card));
        for (const t of place.trades.rows) expect(t.card, t.trade).toMatch(/^tex_room_[a-z_]+_net$/);
        for (const t of place.trades.rows.filter((x) => x.new)) { expect(cards.has(t.card), t.trade).toBe(true); expect(t.night, t.trade).toBe(t.card.replace(/_net$/, '_night')); }
        for (const p of place.plots) for (const tr of p.trades) expect(place.trades.rows.map((r) => r.trade), `${p.id} ${tr}`).toContain(tr);
      });
      it(`${minEye} to ${maxEye} eye views and 1 top view inside box_km; the board carries every view in three lights at 15, 19 and 22`, () => {
        const eye = zv.views.filter((v) => v[3] >= 0);
        expect(eye.length).toBeGreaterThanOrEqual(minEye);
        expect(eye.length).toBeLessThanOrEqual(maxEye);
        expect(zv.views.filter((v) => v[3] === -1)).toHaveLength(1);
        const [x0, x1, y0, y1] = zv.box_km;
        for (const v of zv.views) {
          const kx = (v[1] - 621.6) / 1000, ky = (467.2 - v[2]) / 1000;
          expect(kx >= x0 && kx <= x1 && ky >= y0 && ky <= y1, v[0]).toBe(true);
        }
        const mine = bm.filter((v) => v.zone === zone);
        expect(mine.map((v) => v.id).sort()).toEqual(zv.views.flatMap((v) => ['day', 'dusk', 'night'].map((l) => `${v[0]}_${l}`)).sort());
        for (const v of mine) {
          expect(v.id.startsWith(`${key}_`)).toBe(true);
          expect(v.area).toBe('ito');
          expect({ day: 15, dusk: 19, night: 22 }[v.id.split('_').pop()]).toBe(v.time);
          expect(v.real.length).toBeGreaterThan(0);
          for (const r of v.real) expect(fs.existsSync(path.join(ROOT, r.file)), r.file).toBe(true);
          if (zone === 'IT-S1') for (const r of v.real) expect(r.source).toMatch(/STAND-IN/);
        }
      });
      it('the facts file lists the zone and carries at least 3 of its facts with check null', () => {
        expect(facts.zones).toContain(zone);
        const own = facts.facts.filter((x) => x.id.startsWith(`${key}_`));
        expect(own.length).toBeGreaterThanOrEqual(3);
        for (const x of own) expect(x).toMatchObject({ check: null });
      });
    });
  }

  it('the anchors and edge items are pinned by OSM and Wikidata ids, the High Court stand-in stays labelled', () => {
    expect(bp.it01.anchors.skywalk.osm).toBe('way/854903774');
    expect(bp.it01.anchors.vikas_minar).toMatchObject({ osm: 'way/358590976', wikidata: 'Q112109001' });
    expect(bp.it01.anchors.metro_gate).toMatchObject({ osm: 'node/9584236508', wikidata: 'Q19580817' });
    expect(bp.it02.anchors.khooni_darwaza).toMatchObject({ osm: 'way/464253914', wikidata: 'Q3535259' });
    expect(bp.its1.anchors.court_dome).toMatchObject({ osm: 'way/138946116', wikidata: 'Q1184183' });
    expect(bp.its1._doc).toMatch(/STAND-IN/);
    const names = [...bp.it01.landmarks, ...bp.its1.landmarks].map((l) => l.name).join(' | ');
    for (const n of ['ITO and IP flyovers', 'Mandi House', 'Supreme Court', 'Indraprastha', 'Tilak Bridge halt', 'Purana Qila Road junction']) expect(names, n).toContain(n);
  });

  it('plan_B6.json: build and gate tasks for the three zones, each with 3 to 5 acceptance lines, its fixed views named, deps inside the plan or real ids', () => {
    const plan = readJ('harness/state/plan_B6.json');
    expect(plan).toMatchObject({ batch: 'B6', task: 'P2-598' });
    const refs = new Set(plan.tasks.map((t) => t.ref));
    for (const r of ['B6-PROPS', 'B6-LIGHTS', 'B6-GATE']) expect(refs.has(r), r).toBe(true);
    const views = new Set(['IT-01', 'IT-02', 'IT-S1'].flatMap((z) => zvAll[z].views.map((v) => v[0])));
    for (const t of plan.tasks) {
      expect(t.accept.length, t.ref).toBeGreaterThanOrEqual(3);
      expect(t.accept.length, t.ref).toBeLessThanOrEqual(5);
      expect([...views].some((v) => t.accept.join(' ').includes(v)), `${t.ref} names a fixed view`).toBe(true);
      for (const dep of t.deps) expect(refs.has(dep) || /^P\d+-\d+$/.test(dep), `${t.ref} dep ${dep}`).toBe(true);
    }
    for (const z of ['IT01', 'IT02']) for (const s of ['F', 'A', 'D', 'L']) expect(refs.has(`B6-${z}-${s}`), `${z} ${s}`).toBe(true);
    for (const s of ['F', 'A', 'D']) expect(refs.has(`B6-ITS1-${s}`), `ITS1 ${s}`).toBe(true);
  });
});

describe('B7 zone sheets IT-03, IT-04, IT-05 (P2-599)', () => {
  const zvAll = readJ('harness/data/zone_views.json');
  const bm = readJ('harness/data/benchmark.json').views;
  const bp = readJ('harness/data/blueprints/ito.json');
  const d = bp.b7_delta;
  const known = new Set(Object.keys(lib.kinds ? (Array.isArray(lib.kinds) ? Object.fromEntries(lib.kinds.map((k) => [k.id || k.kind, 1])) : lib.kinds) : {}));
  const pd01 = lib.sets['PD-01'].kinds;
  const facts = readJ('harness/design/areas/ito_layout_facts.json');
  const b6 = bp.b6_delta;

  it('the blueprint still draws nothing; the batch delta names at most 6 new kinds, none in the library, each with a known source; borrowed kinds come from an earlier delta', () => {
    expect(bp.area).toBe('ito');
    expect(bp.blocks).toEqual([]);
    expect(bp.restyle).toBeUndefined();
    expect(bp.clear).toBeUndefined();
    expect(d.zone).toBeUndefined();
    expect(d.zones).toEqual(['IT-03', 'IT-04', 'IT-05']);
    expect(d.props.length).toBeLessThanOrEqual(6);
    for (const x of [...d.props, ...d.library, ...d.polish]) {
      expect(Object.keys(lib.sources), x.kind).toContain(x.source);
      expect(pd01, x.kind).not.toContain(x.kind);
    }
    for (const x of d.props) expect(known.has(x.kind), `${x.kind} is already a library kind`).toBe(false);
    for (const x of d.library) expect(known.has(x.kind), `${x.kind} is no library kind`).toBe(true);
    expect(b6.props.map((x) => x.kind)).toContain('asi_board');
    for (const t of d.trades_new) { expect(t.card).toMatch(new RegExp(`^tex_room_ito_${t.trade}_net$`)); expect(t.night).toBe(t.card.replace(/_net$/, '_night')); }
  });

  for (const [zone, key] of [['IT-03', 'it03'], ['IT-04', 'it04'], ['IT-05', 'it05']]) {
    describe(`${zone} (${key})`, () => {
      const place = bp[key];
      const zv = zvAll[zone];
      it('the place names its zone and task; every section piece is in the signed network with its signed width; tiles and a dated or wanted photo', () => {
        expect(place).toMatchObject({ zone, task: 'P2-599' });
        expect(zv.report.blueprint).toBe(key);
        expect(zv.area).toBe('ito');
        for (const l of place.section.lanes) {
          for (const id of l.pieces) expect(pieceOf(id), id).toBeTruthy();
          const ws = l.pieces.map((id) => pieceOf(id).widthM);
          expect(Array.isArray(l.width_m) ? [Math.min(...ws), Math.max(...ws)] : [ws[0], ws[0]], l.lane).toEqual(Array.isArray(l.width_m) ? l.width_m : [l.width_m, l.width_m]);
          expect(l.in_box_m, l.lane).toBeGreaterThan(0);
          expect(l.tile.length, l.lane).toBeGreaterThan(0);
          expect(l.photo, l.lane).toMatch(/\d{4}-\d{2}-\d{2}|wanted/);
        }
      });
      it('every per100m kind outside PD-01 is on the batch delta, its own delta names only batch kinds, every trade has its card', () => {
        const listed = new Set([...d.props, ...d.library, ...d.polish, ...d.from_batches].map((x) => x.kind));
        for (const [g, rows] of Object.entries(place.per100m.props)) {
          if (g.startsWith('_')) continue;
          const flat = g === 'once' ? Object.values(rows).flatMap((o) => Object.entries(o)) : Object.entries(rows);
          for (const [k, r] of flat) {
            if (k.startsWith('_')) continue;
            expect(r[0] <= r[1], `${g} ${k}`).toBe(true);
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b7_delta`).toBe(true);
          }
        }
        for (const k of [...place.delta.props, ...place.delta.library, ...place.delta.polish, ...place.delta.from_batches]) expect(listed.has(k), k).toBe(true);
        const cards = new Set(d.trades_new.map((t) => t.card));
        for (const t of place.trades.rows) expect(t.card, t.trade).toMatch(/^tex_room_[a-z_]+_net$/);
        for (const t of place.trades.rows.filter((x) => x.new)) { expect(cards.has(t.card), t.trade).toBe(true); expect(t.night, t.trade).toBe(t.card.replace(/_net$/, '_night')); }
        for (const p of place.plots) for (const tr of p.trades) expect(place.trades.rows.map((r) => r.trade), `${p.id} ${tr}`).toContain(tr);
      });
      it('6 eye views and 1 top view inside box_km; the board carries every view in three lights at 15, 19 and 22 with a dated photo on disk', () => {
        const eye = zv.views.filter((v) => v[3] >= 0);
        expect(eye.length).toBe(6);
        expect(zv.views.filter((v) => v[3] === -1)).toHaveLength(1);
        const [x0, x1, y0, y1] = zv.box_km;
        for (const v of zv.views) {
          const kx = (v[1] - 621.6) / 1000, ky = (467.2 - v[2]) / 1000;
          expect(kx >= x0 && kx <= x1 && ky >= y0 && ky <= y1, v[0]).toBe(true);
        }
        const mine = bm.filter((v) => v.zone === zone);
        expect(mine.map((v) => v.id).sort()).toEqual(zv.views.flatMap((v) => ['day', 'dusk', 'night'].map((l) => `${v[0]}_${l}`)).sort());
        for (const v of mine) {
          expect(v.id.startsWith(`${key}_`)).toBe(true);
          expect(v.area).toBe('ito');
          expect({ day: 15, dusk: 19, night: 22 }[v.id.split('_').pop()]).toBe(v.time);
          expect(v.real.length).toBeGreaterThan(0);
          for (const r of v.real) expect(fs.existsSync(path.join(ROOT, r.file)), r.file).toBe(true);
          if (zone !== 'IT-04' && !v.id.endsWith('_day')) for (const r of v.real) expect(r.source).toMatch(/stands in/);
        }
      });
      it('the facts file lists the zone and carries at least 3 of its facts with check null', () => {
        expect(facts.zones).toContain(zone);
        const own = facts.facts.filter((x) => x.id.startsWith(`${key}_`));
        expect(own.length).toBeGreaterThanOrEqual(3);
        for (const x of own) expect(x).toMatchObject({ check: null });
      });
    });
  }

  it('the anchors and edge items are pinned by OSM and Wikidata ids', () => {
    expect(bp.it03.anchors.topra_pillar).toMatchObject({ osm: 'node/11684986917', wikidata: 'Q22806981' });
    expect(bp.it03.anchors.kotla_wall).toMatchObject({ osm: 'way/97230893', wikidata: 'Q1187568' });
    expect(bp.it04.anchors.bada_darwaza).toMatchObject({ osm: 'way/370944284', wikidata: 'Q1151529', asi: 'N-DL-37' });
    expect(bp.it05.anchors.platform).toMatchObject({ osm: 'way/1448399385', wikidata: 'Q1210083' });
    const names = bp.it04.landmarks.map((l) => l.name).join(' | ');
    for (const n of ['Pragati Maidan halt', 'Pragati Maidan tunnel and the Ring Road underpass']) expect(names, n).toContain(n);
    for (const [k, a] of [['it03', 'topra_pillar'], ['it04', 'bada_darwaza'], ['it05', 'platform']]) {
      const { at, world } = bp[k].anchors[a];
      expect(world).toEqual([+(at[0] * 1000 + 621.6).toFixed(1), +(-(at[1] * 1000) + 467.2).toFixed(1)]);
    }
  });

  it('plan_B7.json: build and gate tasks for the three zones, each with 3 to 5 acceptance lines, its fixed views named, deps inside the plan or real ids', () => {
    const plan = readJ('harness/state/plan_B7.json');
    expect(plan).toMatchObject({ batch: 'B7', task: 'P2-599' });
    const refs = new Set(plan.tasks.map((t) => t.ref));
    for (const r of ['B7-PROPS', 'B7-LIGHTS', 'B7-GATE']) expect(refs.has(r), r).toBe(true);
    const views = new Set(['IT-03', 'IT-04', 'IT-05'].flatMap((z) => zvAll[z].views.map((v) => v[0])));
    for (const t of plan.tasks) {
      expect(t.accept.length, t.ref).toBeGreaterThanOrEqual(3);
      expect(t.accept.length, t.ref).toBeLessThanOrEqual(5);
      expect([...views].some((v) => t.accept.join(' ').includes(v)), `${t.ref} names a fixed view`).toBe(true);
      for (const dep of t.deps) expect(refs.has(dep) || /^P\d+-\d+$/.test(dep), `${t.ref} dep ${dep}`).toBe(true);
    }
    for (const z of ['IT03', 'IT04']) for (const s of ['F', 'A', 'D', 'L']) expect(refs.has(`B7-${z}-${s}`), `${z} ${s}`).toBe(true);
    for (const s of ['F', 'A', 'D']) expect(refs.has(`B7-IT05-${s}`), `IT05 ${s}`).toBe(true);
  });
});

// The B3 zone sheets (P2-600): places pd08 and pd11 of chandni_chowk_galis.json (kept there until their fronts tasks draw
// jama_masjid_steps and daryaganj_kitab_bazaar), place pds1 of red_fort_surroundings.json (the mission set), the batch
// delta b3_delta, their facts, fixed views and board views, and the draft plan harness/state/plan_B3.json.
describe('B3 zone sheets PD-08, PD-11, PD-S1 (P2-600)', () => {
  const zvAll = readJ('harness/data/zone_views.json');
  const bm = readJ('harness/data/benchmark.json').views;
  const main = readJ('harness/data/blueprints/chandni_chowk_main.json');
  const galis = readJ('harness/data/blueprints/chandni_chowk_galis.json');
  const fort = readJ('harness/data/blueprints/red_fort_surroundings.json');
  const ito = readJ('harness/data/blueprints/ito.json');
  const d = galis.b3_delta;
  const known = new Set(Object.keys(lib.kinds ? (Array.isArray(lib.kinds) ? Object.fromEntries(lib.kinds.map((k) => [k.id || k.kind, 1])) : lib.kinds) : {}));
  const pd01 = lib.sets['PD-01'].kinds;
  // kinds planned by an earlier delta that B3 only uses
  const planned = new Set([
    ...main.pd02.delta.props.map((x) => x.kind),
    ...galis.pd07.delta.props.map((x) => x.kind),
    ...galis.b2_delta.props.map((x) => x.kind),
    ...ito.b6_delta.props.map((x) => x.kind),
  ]);

  it('galis still draws nothing and the fort blueprint only its clear ring; the batch delta names at most 6 new kinds, none in the library, each with a known source; shared kinds are planned elsewhere', () => {
    expect(galis.blocks).toEqual([]);
    expect(galis.restyle).toBeUndefined();
    expect(galis.clear).toBeUndefined();
    expect(fort.blocks).toEqual([]);
    expect(fort.clear).toHaveLength(1);
    expect(fort.restyle).toBeUndefined();
    expect(d.zone).toBeUndefined();
    expect(d.props.length).toBeLessThanOrEqual(6);
    for (const x of [...d.props, ...d.library, ...d.polish]) {
      expect(Object.keys(lib.sources), x.kind).toContain(x.source);
      expect(pd01, x.kind).not.toContain(x.kind);
    }
    for (const x of d.props) expect(known.has(x.kind) || planned.has(x.kind), `${x.kind} is already a library or planned kind`).toBe(false);
    for (const x of d.library) expect(known.has(x.kind), `${x.kind} is no library kind`).toBe(true);
    for (const x of d.shared) expect(planned.has(x.kind), `${x.kind} is not planned by pd02, pd07, b2 or b6`).toBe(true);
    for (const t of d.trades_new) expect(t.card).toBe(`tex_room_${t.area}_${t.trade}_net`);
    // owner 2026-11-28: references come from online sources only
    expect(JSON.stringify([galis.pd08, galis.pd11, fort.pds1, d])).not.toMatch(/owner photo/i);
  });

  for (const [zone, key, bp, area] of [
    ['PD-08', 'pd08', galis, 'chandni_chowk_galis'],
    ['PD-11', 'pd11', galis, 'chandni_chowk_galis'],
    ['PD-S1', 'pds1', fort, 'red_fort_surroundings'],
  ]) {
    describe(`${zone} (${key})`, () => {
      const place = bp[key];
      const zv = zvAll[zone];
      const facts = readJ(`harness/design/areas/${area}_layout_facts.json`);
      const set = zone === 'PD-S1';
      it('the place names its zone and task; every section piece is in the signed network with its signed width; tiles and a dated or wanted photo', () => {
        expect(place).toMatchObject({ zone, task: 'P2-600' });
        expect(zv.report.blueprint).toBe(key);
        expect(zv.area).toBe(area);
        for (const l of place.section.lanes) {
          for (const id of l.pieces) expect(pieceOf(id), id).toBeTruthy();
          const ws = l.pieces.flatMap((id) => net.pieces.filter((p) => p.id === id).map((p) => p.widthM));
          expect([Math.min(...ws), Math.max(...ws)], l.lane).toEqual(Array.isArray(l.width_m) ? l.width_m : [l.width_m, l.width_m]);
          expect(l.tile.length, l.lane).toBeGreaterThan(0);
          expect(l.photo, l.lane).toMatch(/\d{4}-\d{2}-\d{2}|wanted \(online search\)/);
          if (set) for (const id of l.pieces) expect(pieceOf(id).status, id).toBe('set');
        }
      });
      it('every per100m kind outside PD-01 is on the batch delta, its own delta names only batch kinds, every trade has its card', () => {
        const listed = new Set([...d.props, ...d.library, ...d.polish, ...d.shared].map((x) => x.kind));
        for (const [g, rows] of Object.entries(place.per100m.props)) {
          if (g.startsWith('_')) continue;
          const flat = g === 'once' ? Object.values(rows).flatMap((o) => Object.entries(o)) : Object.entries(rows);
          for (const [k, r] of flat) {
            if (k.startsWith('_')) continue;
            if (Array.isArray(r)) expect(r[0] <= r[1], `${g} ${k}`).toBe(true);
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b3_delta`).toBe(true);
          }
        }
        for (const k of [...place.delta.props, ...place.delta.library, ...place.delta.polish, ...place.delta.shared]) expect(listed.has(k), k).toBe(true);
        for (const t of place.trades.rows) expect(t.card, t.trade).toMatch(t.new ? new RegExp(`^tex_room_${area}_${t.trade}_net$`) : /^tex_room_[a-z_]+_net$/);
        for (const t of place.trades.rows.filter((x) => x.new)) expect(t.night, t.trade).toBe(`tex_room_${area}_${t.trade}_night`);
        for (const p of place.plots) for (const tr of p.trades) expect(place.trades.rows.map((r) => r.trade), `${p.id} ${tr}`).toContain(tr);
      });
      it(`${set ? '3 or 4' : '6 to 8'} eye views and 1 top view inside box_km; the board carries every view in three lights at 15, 19 and 22`, () => {
        const eye = zv.views.filter((v) => v[3] >= 0);
        expect(eye.length).toBeGreaterThanOrEqual(set ? 3 : 6);
        expect(eye.length).toBeLessThanOrEqual(set ? 4 : 8);
        expect(zv.views.filter((v) => v[3] === -1)).toHaveLength(1);
        const [x0, x1, y0, y1] = zv.box_km;
        for (const v of zv.views) {
          const kx = (v[1] - 621.6) / 1000, ky = (467.2 - v[2]) / 1000;
          expect(kx >= x0 && kx <= x1 && ky >= y0 && ky <= y1, v[0]).toBe(true);
        }
        const mine = bm.filter((v) => v.zone === zone);
        expect(mine.map((v) => v.id).sort()).toEqual(zv.views.flatMap((v) => ['day', 'dusk', 'night'].map((l) => `${v[0]}_${l}`)).sort());
        for (const v of mine) {
          expect(v.id.startsWith(`${key}_`)).toBe(true);
          expect(v.area).toBe(area);
          expect({ day: 15, dusk: 19, night: 22 }[v.id.split('_').pop()]).toBe(v.time);
          expect(v.real.length).toBeGreaterThan(0);
          for (const r of v.real) expect(fs.existsSync(path.join(ROOT, r.file)), r.file).toBe(true);
        }
      });
      it('the facts file lists the zone and carries at least 3 of its facts with check null', () => {
        expect(facts.zones).toContain(zone);
        const own = facts.facts.filter((x) => x.id.startsWith(`${key}_`));
        expect(own.length).toBeGreaterThanOrEqual(3);
        for (const x of own) expect(x).toMatchObject({ check: null });
      });
    });
  }

  it('the anchors stand at their OSM spots: the three Jama Masjid gates (Gate 1 south, Gate 3 north), the city Delhi Gate (Q5253759, not the fort gate Q16829292), the PD-S1 set counts its set pieces only', () => {
    const a = galis.pd08.anchors;
    expect(a.gate1.at[1]).toBeLessThan(a.gate3.at[1]);
    expect(galis.pd11.anchors.delhi_gate.at).toEqual([1.087, 3.132]);
    expect(galis.pd11.anchors.delhi_gate.note).toContain('Q16829292');
    expect(JSON.stringify(galis.pd11.landmarks)).toContain('Q5253759');
    expect(zvAll['PD-S1'].walk_status).toEqual(['set']);
    expect(zvAll['PD-08'].walk_status).toBeUndefined();
    expect(zvAll['PD-11'].walk_status).toBeUndefined();
  });

  it('plan_B3.json: build and gate tasks for the three zones, each with 3 to 5 acceptance lines, its fixed views named, deps inside the plan or real ids', () => {
    const plan = readJ('harness/state/plan_B3.json');
    expect(plan).toMatchObject({ batch: 'B3', task: 'P2-600' });
    const refs = new Set(plan.tasks.map((t) => t.ref));
    for (const r of ['B3-PROPS', 'B3-LIGHTS', 'B3-GATE']) expect(refs.has(r), r).toBe(true);
    const views = new Set(['PD-08', 'PD-11', 'PD-S1'].flatMap((z) => zvAll[z].views.map((v) => v[0])));
    for (const t of plan.tasks) {
      expect(t.accept.length, t.ref).toBeGreaterThanOrEqual(3);
      expect(t.accept.length, t.ref).toBeLessThanOrEqual(5);
      expect([...views].some((v) => t.accept.join(' ').includes(v)), `${t.ref} names a fixed view`).toBe(true);
      for (const dep of t.deps) expect(refs.has(dep) || /^P2-\d+$/.test(dep), `${t.ref} dep ${dep}`).toBe(true);
    }
    for (const z of ['pd08', 'pd11', 'pds1']) for (const s of ['F', 'A', 'D', 'L']) expect(refs.has(`B3-${z.toUpperCase()}-${s}`), `${z} ${s}`).toBe(true);
    expect(JSON.stringify(plan)).not.toMatch(/owner photo/i);
  });
});

// The B12 zone sheets (P2-601): places jp01 to jp04 of ito.json (kept there until their fronts tasks draw
// laxmi_nagar_vikas_marg, laxmi_nagar_back_lanes and topper_gali: no drawn area lies beyond the pilot outline yet and the
// east bank is warped), the batch delta b12_delta, their facts, fixed views and board views, and harness/state/plan_B12.json.
describe('B12 zone sheets JP-01, JP-02, JP-03, JP-04 (P2-601)', () => {
  const zvAll = readJ('harness/data/zone_views.json');
  const bm = readJ('harness/data/benchmark.json').views;
  const ito = readJ('harness/data/blueprints/ito.json');
  const main = readJ('harness/data/blueprints/chandni_chowk_main.json');
  const galis = readJ('harness/data/blueprints/chandni_chowk_galis.json');
  const board = readJ('harness/data/target_board.json');
  const facts = readJ('harness/design/areas/ito_layout_facts.json');
  const d = ito.b12_delta;
  const known = new Set(Object.keys(lib.kinds ? (Array.isArray(lib.kinds) ? Object.fromEntries(lib.kinds.map((k) => [k.id || k.kind, 1])) : lib.kinds) : {}));
  const pd01 = lib.sets['PD-01'].kinds;
  const planned = new Set([...main.pd02.delta.props, ...galis.pd07.delta.props, ...galis.b2_delta.props, ...galis.b3_delta.props].map((x) => x.kind));
  const future = { 'JP-01': 'laxmi_nagar_vikas_marg', 'JP-02': 'laxmi_nagar_back_lanes', 'JP-03': 'topper_gali', 'JP-04': 'laxmi_nagar_back_lanes' };

  it('ito.json still draws nothing; the batch delta names at most 6 new kinds, none in the library or planned, each with a known source; shared kinds are planned elsewhere; no owner photo is wanted', () => {
    expect(ito.blocks).toEqual([]);
    expect(ito.restyle).toBeUndefined();
    expect(ito.clear).toBeUndefined();
    expect(d.zone).toBeUndefined();
    expect(d.zones).toEqual(['JP-01', 'JP-02', 'JP-03', 'JP-04']);
    expect(d.props.length).toBeLessThanOrEqual(6);
    for (const x of [...d.props, ...d.library, ...d.polish]) {
      expect(Object.keys(lib.sources), x.kind).toContain(x.source);
      expect(pd01, x.kind).not.toContain(x.kind);
    }
    for (const x of d.props) expect(known.has(x.kind) || planned.has(x.kind), `${x.kind} is already a library or planned kind`).toBe(false);
    for (const x of d.library) expect(known.has(x.kind), `${x.kind} is no library kind`).toBe(true);
    for (const x of d.shared) expect(planned.has(x.kind), `${x.kind} is not planned by pd02, pd07, b2 or b3`).toBe(true);
    for (const t of d.trades_new) { expect(t.card).toBe(`tex_room_${t.area}_${t.trade}_net`); expect(t.night).toBe(`tex_room_${t.area}_${t.trade}_night`); expect(t.area).toBe(future[t.zone]); }
    expect(JSON.stringify([ito.jp01, ito.jp02, ito.jp03, ito.jp04, d])).not.toMatch(/owner photo/i);
  });

  for (const zone of ['JP-01', 'JP-02', 'JP-03', 'JP-04']) {
    const key = zone.replace('-', '').toLowerCase();
    describe(`${zone} (${key})`, () => {
      const place = ito[key];
      const zv = zvAll[zone];
      it('the place names its zone and task; every section piece is in the signed network with its signed width; tiles and a dated or wanted photo', () => {
        expect(place).toMatchObject({ zone, task: 'P2-601' });
        expect(zv.report.blueprint).toBe(key);
        expect(zv.area).toBe('ito');
        const seen = new Set();
        for (const l of place.section.lanes) {
          for (const id of l.pieces) { expect(pieceOf(id), id).toBeTruthy(); expect(seen.has(id), `${id} in two lanes`).toBe(false); seen.add(id); }
          const ws = l.pieces.flatMap((id) => net.pieces.filter((p) => p.id === id).map((p) => p.widthM));
          expect([Math.min(...ws), Math.max(...ws)], l.lane).toEqual(Array.isArray(l.width_m) ? l.width_m : [l.width_m, l.width_m]);
          expect(l.in_box_m, l.lane).toBeGreaterThan(0);
          expect(l.tile.length, l.lane).toBeGreaterThan(0);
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
            if (!pd01.includes(k)) expect(listed.has(k), `${g} ${k} outside PD-01 and not on b12_delta`).toBe(true);
          }
        }
        for (const k of [...place.delta.props, ...place.delta.library, ...place.delta.polish, ...place.delta.shared]) expect(listed.has(k), k).toBe(true);
        const cards = new Set(d.trades_new.map((t) => t.card));
        for (const t of place.trades.rows) expect(t.card, t.trade).toMatch(/^tex_room_[a-z_]+_net$/);
        for (const t of place.trades.rows.filter((x) => x.new)) { expect(cards.has(t.card), t.trade).toBe(true); expect(t.night, t.trade).toBe(t.card.replace(/_net$/, '_night')); }
        for (const p of place.plots) for (const tr of p.trades) expect(place.trades.rows.map((r) => r.trade), `${p.id} ${tr}`).toContain(tr);
        // rings and places of the record match the per100m groups
        for (const [r, v] of Object.entries(zv.rings)) if (!r.startsWith('_')) { expect(place.per100m.props[v.group], r).toBeTruthy(); expect(v.m, r).toBeGreaterThan(0); }
        expect(zv.places.sort()).toEqual(Object.keys(place.per100m.props.once).sort());
      });
      it('6 to 8 eye views and 1 top view inside box_km; the board carries every view in three lights at 15, 19 and 22 with dated photos on disk', () => {
        const eye = zv.views.filter((v) => v[3] >= 0);
        expect(eye.length).toBeGreaterThanOrEqual(6);
        expect(eye.length).toBeLessThanOrEqual(8);
        expect(zv.views.filter((v) => v[3] === -1)).toHaveLength(1);
        const [x0, x1, y0, y1] = zv.box_km;
        for (const v of zv.views) {
          const kx = (v[1] - 621.6) / 1000, ky = (467.2 - v[2]) / 1000;
          expect(kx >= x0 && kx <= x1 && ky >= y0 && ky <= y1, v[0]).toBe(true);
        }
        const mine = bm.filter((v) => v.zone === zone);
        expect(mine.map((v) => v.id).sort()).toEqual(zv.views.flatMap((v) => ['day', 'dusk', 'night'].map((l) => `${v[0]}_${l}`)).sort());
        for (const v of mine) {
          expect(v.id.startsWith(`${key}_`)).toBe(true);
          expect(v.area).toBe('ito');
          expect({ day: 15, dusk: 19, night: 22 }[v.id.split('_').pop()]).toBe(v.time);
          expect(v.real.length).toBeGreaterThan(0);
          for (const r of v.real) expect(fs.existsSync(path.join(ROOT, r.file)), r.file).toBe(true);
        }
      });
      it('the facts file lists the zone and carries at least 3 of its facts with check null; its board entry is its own (no areas) with frames in three lights', () => {
        expect(facts.zones).toContain(zone);
        const own = facts.facts.filter((x) => x.id.startsWith(`${key}_`));
        expect(own.length).toBeGreaterThanOrEqual(3);
        for (const x of own) expect(x).toMatchObject({ check: null });
        const e = board.districts.filter((x) => (x.zones || []).includes(zone));
        expect(e).toHaveLength(1);
        expect(e[0].areas).toEqual([]);
        for (const l of ['day', 'dusk', 'night']) expect(e[0].lights[l].frames.filter((f) => f.kind === 'photo').length, l).toBeGreaterThan(0);
      });
    });
  }

  it('the board stays valid with the stand-in lights of JP-03 and JP-04, each labelled with a wanted line', () => {
    expect(checkBoard(board, { exists: (f) => !f.startsWith('harness/design/target/') || fs.existsSync(path.join(ROOT, f)) })).toEqual([]);
    for (const [id, lights] of [['jp03_topper_gali', ['dusk']], ['jp04_gali_kabadi_wali', ['dusk', 'night']]]) {
      const e = board.districts.find((x) => x.id === id);
      for (const l of lights) {
        expect(e.lights[l].wanted, `${id} ${l}`).toMatch(/online search/);
        for (const f of e.lights[l].frames.filter((x) => x.kind === 'photo')) expect(f.why).toMatch(/STAND-IN/);
      }
    }
  });

  it('plan_B12.json: build and gate tasks for the four zones, each with 3 to 5 acceptance lines, its fixed views named, deps inside the plan or real ids', () => {
    const plan = readJ('harness/state/plan_B12.json');
    expect(plan).toMatchObject({ batch: 'B12', task: 'P2-601' });
    const refs = new Set(plan.tasks.map((t) => t.ref));
    for (const r of ['B12-PROPS', 'B12-LIGHTS', 'B12-GATE']) expect(refs.has(r), r).toBe(true);
    const views = new Set(['JP-01', 'JP-02', 'JP-03', 'JP-04'].flatMap((z) => zvAll[z].views.map((v) => v[0])));
    for (const t of plan.tasks) {
      expect(t.accept.length, t.ref).toBeGreaterThanOrEqual(3);
      expect(t.accept.length, t.ref).toBeLessThanOrEqual(5);
      expect([...views].some((v) => t.accept.join(' ').includes(v)), `${t.ref} names a fixed view`).toBe(true);
      for (const dep of t.deps) expect(refs.has(dep) || /^P\d+-\d+$/.test(dep), `${t.ref} dep ${dep}`).toBe(true);
    }
    for (const z of ['JP01', 'JP02', 'JP03', 'JP04']) for (const s of ['F', 'A', 'D', 'L']) expect(refs.has(`B12-${z}-${s}`), `${z} ${s}`).toBe(true);
    expect(JSON.stringify(plan)).not.toMatch(/owner photo/i);
  });
});

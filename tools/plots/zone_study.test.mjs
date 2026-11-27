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

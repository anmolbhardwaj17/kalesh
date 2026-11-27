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

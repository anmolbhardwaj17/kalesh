// P2-703: the dress tool's data side: wardrobe.json against the pack licences and credits.json, the flags, the outfit
// rows it writes into bodies.json, and crowd_build's handling of the dressed files (the Blender half is checked by
// running the tool: node tools/characters/mh_dress.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { dressedFiles, sourceFiles } from './crowd_build.mjs';
import { authorJob, checkHair, checkWardrobe, clothBase, garmentJob, hairJob, HAIR_TRIS, outfitRows, outfitsFor, parseArgs, upsertRows } from './mh_dress.mjs';

describe('authorJob (P2-712)', () => {
  it('puts both garments on the settings of their body, written under tools/characters/authored', () => {
    const j = authorJob(['kurta_m', 'pyjama_m'], { files: [{ name: 'male.fbx', settings: { gender: 1 } }] });
    expect(j.settings).toEqual({ gender: 1 });
    expect(j.garments.map((g) => [g.id, g.kind, g.licence])).toEqual([['kurta_m', 'kurta', 'CC0'], ['pyjama_m', 'pyjama', 'CC0']]);
    expect(j.garments[0].dir).toMatch(/tools\/characters\/authored\/clothes\/kalesh_kurta_long$/);
  });
});

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const wardrobe = read('game/data/people/wardrobe.json');
const licences = read('game/data/people/mh_licences.json');
const credits = read('game/data/credits.json');

// a CC-BY asset of the packs (with its author) to build test rows from
function ccByAsset() {
  for (const p of licences.packs) {
    const a = p.assets.find((r) => r[1] === 'CC-BY');
    if (a) return { pack: p.pack, asset: a[0], author: a[2] };
  }
  return null;
}

describe('wardrobe.json', () => {
  it('passes: every row has a licence and author that match the packs, and its slot', () => {
    expect(checkWardrobe(wardrobe, licences, credits)).toEqual([]);
    expect(wardrobe.items.length).toBeGreaterThanOrEqual(4);
    for (const r of wardrobe.items) {
      expect(r.licence).toBeTruthy();
      expect(r.author).toBeTruthy();
    }
    // P2-715: the dupatta is the first over garment
    expect(new Set(wardrobe.items.map((r) => r.slot))).toEqual(new Set(['top', 'bottom', 'feet', 'over']));
  });

  it('refuses a row with no licence or no author', () => {
    const noLicence = structuredClone(wardrobe);
    delete noLicence.items[0].licence;
    expect(checkWardrobe(noLicence, licences, credits).join('\n')).toMatch(/tee_m: no licence/);
    const noAuthor = structuredClone(wardrobe);
    noAuthor.items[1].author = '';
    expect(checkWardrobe(noAuthor, licences, credits).join('\n')).toMatch(/tee_f: no author/);
  });

  it('refuses a licence or author the packs do not say, and an asset not in the packs', () => {
    const w = structuredClone(wardrobe);
    w.items[0].licence = 'CC0';
    w.items[2].author = 'Someone Else';
    w.items[3].asset = 'no_such_shoe';
    const errs = checkWardrobe(w, licences, credits).join('\n');
    expect(errs).toMatch(/tee_m: licence CC0, the pack says CC-BY/);
    expect(errs).toMatch(/pants_wool: author Someone Else/);
    expect(errs).toMatch(/shoes01\/no_such_shoe is not in mh_licences.json/);
  });

  it('a CC-BY row passes only with its author in credits.json', () => {
    const a = ccByAsset();
    expect(a).not.toBeNull();
    const w = structuredClone(wardrobe);
    w.items.push({ id: 'ccby_row', pack: a.pack, asset: a.asset, licence: 'CC-BY', author: a.author, slot: 'top', fits: [] });
    const without = { lines: credits.lines.filter((l) => !String(l.text || '').includes(a.author) && !String(l.note || '').includes(a.author)) };
    expect(checkWardrobe(w, licences, without).join('\n')).toMatch(new RegExp(`ccby_row: CC-BY author ${a.author.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} is not in credits.json`));
    const withLine = { lines: [...without.lines, { id: 'x', text: `Clothes by ${a.author}`, licence: 'CC BY 4.0' }] };
    expect(checkWardrobe(w, licences, withLine).filter((e) => e.startsWith('ccby_row'))).toEqual([]);
  });

  it('refuses an outfit with an unknown item or two items in one slot', () => {
    const w = structuredClone(wardrobe);
    w.outfits.push({ id: 'bad', items: ['tee_m', 'tee_f', 'nope'], sex: 'm' });
    const errs = checkWardrobe(w, licences, credits).join('\n');
    expect(errs).toMatch(/outfit bad: no item nope/);
    expect(errs).toMatch(/outfit bad: two items in one slot/);
  });
});

describe('mh_dress flags', () => {
  it('knows its flags and refuses others', () => {
    expect(parseArgs([])).toEqual({ bodies: [], outfits: [], checkOnly: false, rows: true, help: false, author: [], maps: [] });
    expect(parseArgs(['--maps', 'kurta_m'])).toMatchObject({ maps: ['kurta_m'] });
    expect(parseArgs(['--maps', 'sari_f']).error).toMatch(/no authored garment sari_f/);
    // P2-712: one command authors the kurta and the pyjama; an unknown garment is refused
    expect(parseArgs(['--author', 'kurta_m,pyjama_m'])).toMatchObject({ author: ['kurta_m', 'pyjama_m'] });
    expect(parseArgs(['--author', 'sari_f']).error).toMatch(/no authored garment sari_f/);
    expect(parseArgs(['--outfits', 'o2m,o3m'])).toMatchObject({ outfits: ['o2m', 'o3m'], rows: true });
    expect(parseArgs(['--outfits']).error).toBeTruthy();
    expect(parseArgs(['--bodies', 'male,female'])).toMatchObject({ bodies: ['male', 'female'], rows: false });
    expect(parseArgs(['--check-only']).checkOnly).toBe(true);
    expect(parseArgs(['--help']).help).toBe(true);
    expect(parseArgs(['--frobnicate']).error).toMatch(/unknown or incomplete flag --frobnicate/);
    expect(parseArgs(['--bodies']).error).toBeTruthy();
  });
});

describe('outfit rows', () => {
  // the first outfits (P2-703); P2-707's families are checked below
  const FIRST = ['o1m', 'o1f'];
  const bodies = {
    bodies: [
      { id: 'mh_male', src: 'male.fbx', scene: 'res://characters/mh_src/male.fbx', sex: 'm', weight: 0, lods: [{ tris: 26756, to: 8 }, { tris: 3500, to: 40 }] },
      { id: 'mh_female', src: 'female.fbx', scene: 'res://characters/mh_src/female.fbx', sex: 'f', weight: 0, lods: [{ tris: 26756, to: 8 }] },
      { id: 'mh_mix_mf25', blend: { a: 'male.fbx', b: 'female.fbx', w: 0.25 }, sex: 'm', weight: 0 },
      { id: 'man_a', scene: 'res://characters/x.glb', sex: 'm' },
    ],
  };

  it('one row a MakeHuman body and blend, sharing the body clip file; the blend sources dressed in its outfit', () => {
    const { rows, pairs } = outfitRows(bodies, wardrobe, FIRST);
    expect(rows.map((r) => r.id)).toEqual(['mh_male_o1m', 'mh_female_o1f', 'mh_mix_mf25_o1m']);
    expect(rows[0]).toMatchObject({ body: 'mh_male', outfit: 'o1m', dressed: 'male__o1m.fbx', scene: 'res://characters/mh_src/male__o1m.fbx', weight: 0 });
    expect(rows[0].src).toBeUndefined();
    // P2-707: the first outfits carry the outfit's near ceiling (round 6: o1m's whole pack tee, wardrobe.json near
    // 20,000, decisions.md 2026-12-02 'P2-707 round 5 budgets')
    expect(rows[0].lods[0].tris).toBe(20000);
    expect(rows[1].lods[0].tris).toBe(13000);
    expect(rows[0].lods[1].tris).toBe(3500);
    expect(rows[2].blend).toEqual({ a: 'male__o1m.fbx', b: 'female__o1m.fbx', w: 0.25 });
    expect(pairs.map((p) => p.join('|')).sort()).toEqual(['female|o1f', 'female|o1m', 'male|o1m']);
  });

  it('a second run replaces the rows in place', () => {
    const { rows } = outfitRows(bodies, wardrobe, FIRST);
    const once = upsertRows(bodies, rows);
    const twice = upsertRows(once, outfitRows(once, wardrobe, FIRST).rows);
    expect(twice.bodies.length).toBe(once.bodies.length);
    expect(once.bodies.length).toBe(bodies.bodies.length + 3);
  });

  it('crowd_build copies only delivered files and leaves the dressed ones to mh_dress', () => {
    const { rows } = outfitRows(bodies, wardrobe, FIRST);
    const all = upsertRows(bodies, rows).bodies;
    expect(sourceFiles(all).sort()).toEqual(['female.fbx', 'male.fbx']);
    expect(dressedFiles(all).sort()).toEqual(['female__o1f.fbx', 'female__o1m.fbx', 'male__o1m.fbx']);
  });
});

// P2-707: outfit families fit the bodies they name (a blend only when both its sources are named), carry their family
// and near ceiling into the rows, and a tucked top sits under the bottom's waist
describe('outfit families', () => {
  const bodies = {
    bodies: [
      { id: 'mh_male', src: 'male.fbx', sex: 'm', weight: 0, lods: [{ tris: 26756, to: 8 }, { tris: 3500, to: 40 }] },
      { id: 'mh_male_heavy', src: 'male_heavy.fbx', sex: 'm', weight: 0, lods: [{ tris: 26756, to: 8 }] },
      { id: 'mh_kid_boy', src: 'kid_boy.fbx', sex: 'm', weight: 0, lods: [{ tris: 26756, to: 8 }] },
      { id: 'mh_mix_male_heavy50', blend: { a: 'male.fbx', b: 'male_heavy.fbx', w: 0.5 }, sex: 'm', weight: 0, lods: [{ tris: 26756, to: 8 }] },
      { id: 'mh_mix_mf25', blend: { a: 'male.fbx', b: 'female.fbx', w: 0.25 }, sex: 'm', weight: 0 },
    ],
  };
  const w = {
    items: [
      { id: 'shirt', slot: 'top', tucked: true }, { id: 'tee', slot: 'top' }, { id: 'pants', slot: 'bottom' }, { id: 'shoe', slot: 'feet' },
    ],
    outfits: [
      { id: 'o1m', items: ['tee', 'pants', 'shoe'], sex: 'm' },
      { id: 'oa', family: 'shirt_trousers', items: ['shirt', 'pants', 'shoe'], sex: 'm', bodies: ['male', 'male_heavy'], near: 13000 },
      { id: 'ob', family: 'tee_shorts', items: ['tee', 'pants', 'shoe'], sex: 'm', bodies: ['kid_boy', 'male'], near: 13000 },
    ],
  };
  it('an outfit with bodies fits only those, a blend only when both sources are named', () => {
    expect(outfitsFor(w, bodies.bodies[0]).map((o) => o.id)).toEqual(['o1m', 'oa', 'ob']);
    expect(outfitsFor(w, bodies.bodies[2]).map((o) => o.id)).toEqual(['o1m', 'ob']);
    expect(outfitsFor(w, bodies.bodies[3]).map((o) => o.id)).toEqual(['o1m', 'oa']);
    expect(outfitsFor(w, bodies.bodies[4]).map((o) => o.id)).toEqual(['o1m']);
    expect(outfitsFor(w, bodies.bodies[0], ['ob']).map((o) => o.id)).toEqual(['ob']);
    expect(outfitsFor({ ...w, outfits: w.outfits.map((o) => ({ ...o, blends: false })) }, bodies.bodies[3]).map((o) => o.id)).toEqual([]);
  });
  it('round 6: `except` keeps a row out of an outfit; a `blends` list lets only those blend rows wear it', () => {
    const w2 = { ...w, outfits: w.outfits.map((o) => (o.id === 'o1m' ? { ...o, except: ['mh_mix_male_heavy50'] } : o.id === 'oa' ? { ...o, blends: ['mh_mix_male_heavy50'] } : o)) };
    expect(outfitsFor(w2, bodies.bodies[3]).map((o) => o.id)).toEqual(['oa']);
    expect(outfitsFor(w2, bodies.bodies[0]).map((o) => o.id)).toEqual(['o1m', 'oa', 'ob']);
    const w3 = { ...w, outfits: w.outfits.map((o) => (o.id === 'oa' ? { ...o, blends: ['mh_other'] } : o)) };
    expect(outfitsFor(w3, bodies.bodies[3]).map((o) => o.id)).toEqual(['o1m']);
  });
  it('round 6: the old and thin blends wear no whole tee; the man wears the shirt and trousers', () => {
    const real = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/people/wardrobe.json'), 'utf8'));
    const raw = new Set(real.items.filter((r) => r.slot === 'top' && r.raw).map((r) => r.id));
    for (const [id, a, b, sex] of [['mh_mix_old_thin_m', 'male_old', 'male_thin', 'm'], ['mh_mix_old_thin_f', 'female_old', 'female_thin', 'f']]) {
      const outs = outfitsFor(real, { id, blend: { a: `${a}.fbx`, b: `${b}.fbx`, w: 0.5 }, sex });
      expect(outs.filter((o) => o.items.some((x) => raw.has(x))).map((o) => o.id)).toEqual([]);
    }
    expect(outfitsFor(real, { id: 'mh_mix_old_thin_m', blend: { a: 'male_old.fbx', b: 'male_thin.fbx', w: 0.5 }, sex: 'm' }).map((o) => o.id)).toEqual(['o3m']);
  });
  it('family rows carry the family and the near ceiling; the first outfit keeps the whole mesh', () => {
    const { rows, pairs } = outfitRows(bodies, w, ['oa', 'ob']);
    expect(rows.map((r) => r.id)).toEqual(['mh_male_oa', 'mh_male_ob', 'mh_male_heavy_oa', 'mh_kid_boy_ob', 'mh_mix_male_heavy50_oa']);
    expect(rows[0]).toMatchObject({ family: 'shirt_trousers', outfit: 'oa', dressed: 'male__oa.fbx' });
    expect(rows[0].lods[0].tris).toBe(13000);
    expect(rows[0].lods[1].tris).toBe(3500);
    expect(rows[4].blend).toEqual({ a: 'male__oa.fbx', b: 'male_heavy__oa.fbx', w: 0.5 });
    expect(pairs.map((p) => p.join('|')).sort()).toEqual(['kid_boy|ob', 'male_heavy|oa', 'male|oa', 'male|ob']);
    expect(outfitRows(bodies, w, ['o1m']).rows[0].lods[0].tris).toBe(30000);
  });
  it('a tucked top sits under the bottom (layers 0 and 1); an untucked outfit keeps the slot layers', () => {
    const g = garmentJob(w, w.outfits[1], (r) => `${r.id}.mhclo`);
    expect(g.map((x) => [x.id, x.layer])).toEqual([['shirt', 0], ['pants', 1], ['shoe', undefined]]);
    expect(garmentJob(w, w.outfits[2], (r) => `${r.id}.mhclo`).every((x) => x.layer === undefined)).toBe(true);
  });
  it('P2-785: a collar garment carries collar to the Blender job (the neck above a turned-down collar is kept); the real shirt has it', () => {
    const w2 = { ...w, items: w.items.map((r) => (r.id === 'shirt' ? { ...r, collar: true } : r)) };
    expect(garmentJob(w2, w2.outfits[1], (r) => `${r.id}.mhclo`).map((x) => [x.id, x.collar])).toEqual([['shirt', true], ['pants', undefined], ['shoe', undefined]]);
    expect(wardrobe.items.filter((r) => r.collar).map((r) => r.id)).toEqual(['shirt_untucked_m']);
  });
  it('wardrobe.json: 12 or more garments worn by the families (P2-712: the authored kurta-pyjama the fifth; P2-715: the salwar kameez the sixth)', () => {
    const worn = new Set(wardrobe.outfits.filter((o) => o.family).flatMap((o) => o.items));
    expect(worn.size).toBeGreaterThanOrEqual(12);
    expect(new Set(wardrobe.outfits.map((o) => o.family).filter(Boolean))).toEqual(new Set(['shirt_trousers', 'tee_jeans', 'polo_trousers', 'tee_shorts', 'kurta_pyjama', 'salwar_kameez']));
  });
});

// P2-706 round 2: hair.json passes its licence and credit check, no style is over HAIR_TRIS, and a kid row with `use`
// wears another style's fit (it is not fitted again)
describe('hair styles', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const read = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
  it('hair.json passes against the pack licences and the credits', () => {
    const hair = read('game/data/people/hair.json');
    expect(checkHair(hair, read('game/data/people/mh_licences.json'), read('game/data/credits.json'))).toEqual([]);
    expect(hair.styles.length).toBeGreaterThanOrEqual(8);
    for (const h of hair.styles) expect(h.tris || 0).toBeLessThanOrEqual(HAIR_TRIS);
  });
  it('a style with `use` is not fitted again', () => {
    const hair = { styles: [{ id: 'a', sex: 'm' }, { id: 'k', sex: 'm', kid: true, use: 'a' }, { id: 'f', sex: 'f' }] };
    const job = hairJob(hair, 'm', (h) => `${h.id}.mhclo`);
    expect(job.map((j) => [j.id, j.style])).toEqual([['a', 0]]);
  });

  it('(P2-712 run 3) carries an outfit past 15 cloth layers as layer less its clothBase, and refuses one spanning more', () => {
    const items = Array.from({ length: 17 }, (_, i) => ({ id: `g${i + 1}`, slot: i % 2 ? 'bottom' : 'top' }));
    const w = { items, outfits: [] };
    const o = { id: 'o', items: ['g13', 'g15', 'g16'] };
    expect(clothBase(w, o)).toBe(1);
    expect(garmentJob(w, o, (r) => `${r.id}.mhclo`).map((g) => g.tex)).toEqual([12, 14, 15]);
    expect(clothBase(w, { id: 'low', items: ['g1', 'g2'] })).toBe(0);
    expect(() => clothBase(w, { id: 'wide', items: ['g1', 'g17'] })).toThrow(/span more than 15/);
  });
});

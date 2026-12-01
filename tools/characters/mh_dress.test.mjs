// P2-703: the dress tool's data side: wardrobe.json against the pack licences and credits.json, the flags, the outfit
// rows it writes into bodies.json, and crowd_build's handling of the dressed files (the Blender half is checked by
// running the tool: node tools/characters/mh_dress.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { dressedFiles, sourceFiles } from './crowd_build.mjs';
import { checkHair, checkWardrobe, hairJob, HAIR_TRIS, outfitRows, parseArgs, upsertRows } from './mh_dress.mjs';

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
    expect(new Set(wardrobe.items.map((r) => r.slot))).toEqual(new Set(['top', 'bottom', 'feet']));
  });

  it('refuses a row with no licence or no author', () => {
    const noLicence = structuredClone(wardrobe);
    delete noLicence.items[0].licence;
    expect(checkWardrobe(noLicence, licences, credits).join('\n')).toMatch(/tee_crude_m: no licence/);
    const noAuthor = structuredClone(wardrobe);
    noAuthor.items[1].author = '';
    expect(checkWardrobe(noAuthor, licences, credits).join('\n')).toMatch(/tee_crude_f: no author/);
  });

  it('refuses a licence or author the packs do not say, and an asset not in the packs', () => {
    const w = structuredClone(wardrobe);
    w.items[0].licence = 'CC-BY';
    w.items[2].author = 'Someone Else';
    w.items[3].asset = 'no_such_shoe';
    const errs = checkWardrobe(w, licences, credits).join('\n');
    expect(errs).toMatch(/tee_crude_m: licence CC-BY, the pack says CC0/);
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
    w.outfits.push({ id: 'bad', items: ['tee_crude_m', 'tee_crude_f', 'nope'], sex: 'm' });
    const errs = checkWardrobe(w, licences, credits).join('\n');
    expect(errs).toMatch(/outfit bad: no item nope/);
    expect(errs).toMatch(/outfit bad: two items in one slot/);
  });
});

describe('mh_dress flags', () => {
  it('knows its flags and refuses others', () => {
    expect(parseArgs([])).toEqual({ bodies: [], checkOnly: false, rows: true, help: false });
    expect(parseArgs(['--bodies', 'male,female'])).toMatchObject({ bodies: ['male', 'female'], rows: false });
    expect(parseArgs(['--check-only']).checkOnly).toBe(true);
    expect(parseArgs(['--help']).help).toBe(true);
    expect(parseArgs(['--frobnicate']).error).toMatch(/unknown or incomplete flag --frobnicate/);
    expect(parseArgs(['--bodies']).error).toBeTruthy();
  });
});

describe('outfit rows', () => {
  const bodies = {
    bodies: [
      { id: 'mh_male', src: 'male.fbx', scene: 'res://characters/mh_src/male.fbx', sex: 'm', weight: 0, lods: [{ tris: 26756, to: 8 }, { tris: 3500, to: 40 }] },
      { id: 'mh_female', src: 'female.fbx', scene: 'res://characters/mh_src/female.fbx', sex: 'f', weight: 0, lods: [{ tris: 26756, to: 8 }] },
      { id: 'mh_mix_mf25', blend: { a: 'male.fbx', b: 'female.fbx', w: 0.25 }, sex: 'm', weight: 0 },
      { id: 'man_a', scene: 'res://characters/x.glb', sex: 'm' },
    ],
  };

  it('one row a MakeHuman body and blend, sharing the body clip file; the blend sources dressed in its outfit', () => {
    const { rows, pairs } = outfitRows(bodies, wardrobe);
    expect(rows.map((r) => r.id)).toEqual(['mh_male_o1m', 'mh_female_o1f', 'mh_mix_mf25_o1m']);
    expect(rows[0]).toMatchObject({ body: 'mh_male', outfit: 'o1m', dressed: 'male__o1m.fbx', scene: 'res://characters/mh_src/male__o1m.fbx', weight: 0 });
    expect(rows[0].src).toBeUndefined();
    expect(rows[0].lods[0].tris).toBe(30000);
    expect(rows[0].lods[1].tris).toBe(3500);
    expect(rows[2].blend).toEqual({ a: 'male__o1m.fbx', b: 'female__o1m.fbx', w: 0.25 });
    expect(pairs.map((p) => p.join('|')).sort()).toEqual(['female|o1f', 'female|o1m', 'male|o1m']);
  });

  it('a second run replaces the rows in place', () => {
    const { rows } = outfitRows(bodies, wardrobe);
    const once = upsertRows(bodies, rows);
    const twice = upsertRows(once, outfitRows(once, wardrobe).rows);
    expect(twice.bodies.length).toBe(once.bodies.length);
    expect(once.bodies.length).toBe(bodies.bodies.length + 3);
  });

  it('crowd_build copies only delivered files and leaves the dressed ones to mh_dress', () => {
    const { rows } = outfitRows(bodies, wardrobe);
    const all = upsertRows(bodies, rows).bodies;
    expect(sourceFiles(all).sort()).toEqual(['female.fbx', 'male.fbx']);
    expect(dressedFiles(all).sort()).toEqual(['female__o1f.fbx', 'female__o1m.fbx', 'male__o1m.fbx']);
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
});

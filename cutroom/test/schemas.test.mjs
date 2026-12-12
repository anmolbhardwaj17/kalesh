import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { KINDS, validate, validateFile, formatErrors, deriveCuts } from '../src/schemas.mjs';
import { validateSchema } from '../src/schema.mjs';

const DEMO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'demo');
const GOOD = {
  brief: path.join(DEMO, 'pieces/demo01/brief.json'),
  plan: path.join(DEMO, 'pieces/demo01/plan.json'),
  edit: path.join(DEMO, 'pieces/demo01/edit.json'),
  sound: path.join(DEMO, 'pieces/demo01/sound.json'),
  look: path.join(DEMO, 'style/looks/clean.json'),
  delivery: path.join(DEMO, 'pieces/demo01/delivery.json'),
  format: path.join(DEMO, '..', '..', 'formats', 'short_vertical.json'),
  track: path.join(DEMO, '..', '..', 'test', 'fixtures', 'track.json'),
  grade: path.join(DEMO, 'pieces/grade01/grade.json'),
  textstyles: path.join(DEMO, 'style/text.json'),
  stylepack: path.join(DEMO, '..', '..', 'test', 'fixtures', 'style_p', 'pack.json'),
};
const good = (kind) => JSON.parse(fs.readFileSync(GOOD[kind], 'utf8'));
const paths = (r) => r.errors.map((e) => e.path);

describe('the eleven schemas', () => {
  it('cover the eleven kinds and pass every demo file', () => {
    expect(KINDS).toEqual(['brief', 'plan', 'edit', 'sound', 'look', 'delivery', 'format', 'track', 'grade', 'textstyles', 'stylepack']);
    for (const k of KINDS) expect(validateFile(k, GOOD[k]), k).toEqual({ ok: true, errors: [] });
  });

  // One bad file per kind, refused with the field named.
  const BAD = {
    brief: [(d) => { d.lines[1] = ''; }, 'lines[1]'],
    plan: [(d) => { delete d.shots[1].capture; }, 'shots[1].capture'],
    edit: [(d) => { d.clips[1].cut = 'star_wipe'; }, 'clips[1].cut'],
    sound: [(d) => { d.cues[2].gain_db = 30; }, 'cues[2].gain_db'],
    look: [(d) => { d.grade.lift = [0, 0]; }, 'grade.lift'],
    delivery: [(d) => { d.masters[0].codec = 'gif'; }, 'masters[0].codec'],
    format: [(d) => { d.shapes[1].role = 'poster'; }, 'shapes[1].role'],
    track: [(d) => { delete d.licence; }, 'licence'],
    grade: [(d) => { d.trims[0].exposure = 3; }, 'trims[0].exposure'],
    textstyles: [(d) => { d.styles.line.place.vertical.anchor = 'middle'; }, 'styles.line.place.vertical.anchor'],
    stylepack: [(d) => { d.text = 'text.txt'; }, 'text'],
  };
  for (const kind of Object.keys(BAD)) {
    it(`${kind}: refuses a bad file and names ${BAD[kind][1]}`, () => {
      const d = good(kind);
      BAD[kind][0](d);
      const r = validate(kind, d);
      expect(r.ok).toBe(false);
      expect(paths(r)).toEqual([BAD[kind][1]]);
      expect(formatErrors(kind, r.errors)[0]).toMatch(new RegExp(`^${kind}: ${BAD[kind][1].replace(/[[\].]/g, '\\$&')} `));
    });
  }

  it('names required fields, unknown fields and wrong types', () => {
    const b = good('brief');
    delete b.hook.frame0;
    b.extra = 1;
    b.idea = 5;
    expect(paths(validate('brief', b)).sort()).toEqual(['extra', 'hook.frame0', 'idea']);
  });

  it('edit: refuses typed cuts and derives them from the clips', () => {
    const e = good('edit');
    expect(deriveCuts(e)).toEqual([{ at: 78, type: 'smash', frames: 0, from: 0, to: 1 }]);
    e.cuts = [{ at: 120 }];
    const r = validate('edit', e);
    expect(paths(r)).toEqual(['cuts']);
    expect(r.errors[0].message).toMatch(/derived from the clips/);
    const dip = good('edit');
    dip.clips[0].cut = 'dip_black';
    dip.clips[0].cut_frames = 6;
    expect(deriveCuts(dip).map((c) => [c.at, c.type, c.frames, c.from])).toEqual([[0, 'dip_black', 6, -1], [78, 'smash', 0, 0]]);
  });

  it('edit and plan: a seam is a join with no length that is not a cut, never on the first clip or shot', () => {
    const e = good('edit');
    e.clips[1].cut = 'seam';
    expect(validate('edit', e).ok).toBe(true);
    expect(deriveCuts(e)).toEqual([]);
    e.clips[1].cut_frames = 4;
    expect(paths(validate('edit', e))).toEqual(['clips[1].cut_frames']);
    const first = good('edit');
    first.clips[0].cut = 'seam';
    expect(paths(validate('edit', first))).toEqual(['clips[0].cut']);
    const p = good('plan');
    p.shots[1].join = 'seam';
    expect(validate('plan', p).ok).toBe(true);
    p.shots[0].join = 'seam';
    expect(paths(validate('plan', p))).toEqual(['shots[0].join']);
    p.shots[0].join = 'fade';
    expect(paths(validate('plan', p))).toEqual(['shots[0].join']);
  });

  it('applies the rules a schema cannot say', () => {
    const e = good('edit');
    e.clips[0].out = 6;
    e.text[0].out = 999;
    expect(paths(validate('edit', e))).toEqual(['clips[0].out', 'text[0].out']);
    const p = good('plan');
    p.shots[1].id = 's01';
    expect(paths(validate('plan', p))).toEqual(['shots[1].id']);
    const s = good('sound');
    s.cues[1].source = 'x';
    delete s.cues[3].source;
    expect(paths(validate('sound', s))).toEqual(['cues[1].source', 'cues[3].source']);
    const b = good('brief');
    b.structure[1].to_s = 3;
    expect(paths(validate('brief', b))).toEqual(['structure[1].to_s']);
  });

  it('keeps the adapter capture block opaque', () => {
    const p = good('plan');
    p.shots[0].capture = { anything: { the: ['adapter', 'wants'] } };
    expect(validate('plan', p).ok).toBe(true);
  });

  it('reports a file that does not parse', () => {
    expect(paths(validateFile('look', fileURLToPath(import.meta.url)))).toEqual(['(file)']);
  });
});

describe('validateSchema', () => {
  it('anyOf passes on any branch and reports the branch whose type fits', () => {
    const s = { type: 'object', properties: { r: { anyOf: [{ type: 'null' }, { type: 'object', required: ['min'], properties: { min: { type: 'number' } } }] } } };
    expect(validateSchema(s, { r: null })).toEqual([]);
    expect(validateSchema(s, { r: { min: 1 } })).toEqual([]);
    expect(validateSchema(s, { r: { min: 'x' } }).map((e) => e.path)).toEqual(['r.min']);
    expect(validateSchema(s, { r: 'x' }).length).toBe(1);
  });


  it('handles refs, integers, const and uniqueItems', () => {
    const s = { $defs: { n: { type: 'integer', minimum: 0 } }, type: 'object', properties: { a: { $ref: '#/$defs/n' }, b: { const: 'x' }, c: { type: 'array', uniqueItems: true } } };
    expect(validateSchema(s, { a: 1.5, b: 'y', c: [1, 1] }).map((e) => e.path)).toEqual(['a', 'b', 'c[1]']);
    expect(validateSchema(s, { a: 2, b: 'x', c: [1, 2] })).toEqual([]);
  });
});

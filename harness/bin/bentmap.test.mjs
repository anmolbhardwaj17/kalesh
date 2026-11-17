// The bend rule check (P2-239, harness/bin/bentmap.mjs; ROAD_RULES.md 21.28, rules.json rr_bent_map_listed).
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkBends, checkRepo, famousOutlines, parseBentMap } from './bentmap.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const head = '| Id | Date | Place | Coordinates | What moved | Why | Task | Before shot | After shot |\n|---|---|---|---|---|---|---|---|---|\n';
const row = (id, before = `[before](bent/${id}_before.jpg)`, after = `[after](bent/${id}_after.jpg)`) => `| ${id} | 2026-11-17 | a place | 1, 2 | a slip moved | why | P2-239 | ${before} | ${after} |\n`;
const fix = (id, bends, ops = [{ add: { id: 'X' } }], extra = {}) => ({ id, what: '', why: '', ops, ...(bends ? { bend: bends } : {}), ...extra });
const B = (id, at = [-5.3, -3.4], extra = {}) => ({ id, at, what: 'a slip moved', ...extra });
const plaza = [{ id: 'plaza', name: 'A famous plaza', inside: (p) => Math.hypot(p[0], p[1]) <= 0.45 }];
const all = () => true;

describe('the bend rule (P2-239)', () => {
  it('passes a bend with its row and both shots', () => {
    expect(checkBends({ fixes: [fix('T39', [B('B001')])], bentText: head + row('B001'), outlines: plaza, fileExists: all })).toEqual([]);
  });
  it('fails a bend with no BENT_MAP row', () => {
    const p = checkBends({ fixes: [fix('T39', [B('B001')])], bentText: head, outlines: plaza, fileExists: all });
    expect(p.join('\n')).toMatch(/B001 .* has no row in BENT_MAP.md/);
  });
  it('fails a row whose shot is missing or not named', () => {
    const p = checkBends({ fixes: [fix('T39', [B('B001')])], bentText: head + row('B001', '-'), outlines: plaza, fileExists: (f) => !f.includes('after') });
    expect(p).toEqual(['BENT_MAP row B001 names no before shot', 'BENT_MAP row B001: the after shot bent/B001_after.jpg is not there']);
  });
  it('fails a bend inside a famous outline unless the owner said so', () => {
    const inside = checkBends({ fixes: [fix('T39', [B('B001', [0.1, 0.2])])], bentText: head + row('B001'), outlines: plaza, fileExists: all });
    expect(inside.join('\n')).toMatch(/inside the outline of a famous place: A famous plaza/);
    const owned = checkBends({ fixes: [fix('T39', [B('B001', [0.1, 0.2], { owner: 'yes, move it' })])], bentText: head + row('B001'), outlines: plaza, fileExists: all });
    expect(owned).toEqual([]);
  });
  it('fails a row with no bend behind it, and a bend declared twice', () => {
    const p = checkBends({ fixes: [fix('T39', [B('B001'), B('B001')])], bentText: head + row('B001') + row('B009'), outlines: [], fileExists: all });
    expect(p).toEqual(['bend B001 (T39) is declared twice', 'BENT_MAP row B009 names no bend of the repair table']);
  });
  it('fails a repair from T39 on that redraws a line and declares no bend', () => {
    const ops = [{ set: { id: 'R1' }, to: { p: [[0, 0], [1, 1]] } }];
    expect(checkBends({ fixes: [fix('T41', null, ops)], bentText: head, outlines: [], fileExists: all })).toEqual(['repair T41 redraws a line but declares no bend (or notBend with its reason)']);
    expect(checkBends({ fixes: [fix('T41', null, ops, { notBend: 'a line drawn on the real one' })], bentText: head, outlines: [], fileExists: all })).toEqual([]);
    expect(checkBends({ fixes: [fix('T38', null, ops)], bentText: head, outlines: [], fileExists: all })).toEqual([]); // before the rule
    expect(checkBends({ fixes: [fix('T41', null, [{ set: { id: 'R1' }, to: { lvl: 0 } }])], bentText: head, outlines: [], fileExists: all })).toEqual([]); // a level, not a line
  });
  it('reads the shot paths from links or code spans', () => {
    expect(parseBentMap(head + row('B002', '`bent/a.jpg`', '[x](bent/b.png)'))).toMatchObject([{ id: 'B002', before: 'bent/a.jpg', after: 'bent/b.png' }]);
  });
  it('builds the famous outlines: India Gate in, the airport road out, a named flyover by its line', () => {
    const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'famous_places.json'), 'utf8'));
    const lm = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'landmarks', id + '.json'), 'utf8'));
    const pieces = [{ id: 'P1', widthM: 13.6, structure: { kind: 'flyover', name: 'A Flyover' }, pts: [[-5, -3], [-5, -3.2]] }, { id: 'P2', widthM: 13.6, structure: { kind: 'flyover', name: 'Flyover' }, pts: [[-6, -3], [-6, -3.2]] }];
    const o = famousOutlines(spec, { landmarks: [lm('india_gate'), lm('cp_circle'), lm('red_fort')], pieces });
    const hit = (p) => o.filter((q) => q.inside(p)).map((q) => q.id);
    expect(hit([0.05, -0.1])).toContain('india_gate_hexagon');
    expect(hit([-0.95, 2.2])).toContain('cp_circles');
    expect(hit([-5.004, -3.1])).toEqual(['structure:A Flyover:P1']);
    expect(hit([-5.02, -3.1])).toEqual([]);
    expect(hit([-6, -3.1])).toEqual([]); // a generic name is not a named flyover
    expect(hit([-5.44, -3.62])).toEqual([]);
  });
  it('holds on the repo: every bend of the repair table is in BENT_MAP.md with both shots, none in a famous outline', async () => {
    const r = await checkRepo(ROOT);
    expect(r.problems).toEqual([]);
    expect(r.bends).toBeGreaterThan(0);
  });
});

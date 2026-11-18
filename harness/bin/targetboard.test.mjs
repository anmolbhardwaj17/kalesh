// P2-143: the target board CLI (harness/bin/targetboard.mjs) on a scratch copy of the harness (HARNESS_ROOT,
// HARNESS_STATE=local; the real board and inbox are never touched): check, list, the orchestrator's relayed sign and
// its refusals, the owner's click (ownerSign) and the file lookup that never leaves the repo.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileOn, shaOn, ownerSign, targetData, loadBoard } from './targetboard.mjs';

const CLI = path.join(import.meta.dirname, 'targetboard.mjs');
const game = (id, shot, g) => ({ id, kind: 'game', file: `harness/design/reference/games/${shot}_street_${g}.jpg`, game: g === 'gta' ? 'GTA V' : 'Watch Dogs 2', shot, why: 'craft bar', signed: null });
const photo = (id) => ({ id, kind: 'photo', file: `harness/design/target/PD-01/${id}.jpg`, title: `${id}.jpg`, date: '2025-12-01', author: 'A', lic: 'CC0', source: 'https://example.org/x', why: 'content', signed: null });
const light = (p) => ({ frames: [game(`${p}_g1`, '01', 'gta'), game(`${p}_g2`, '02', 'wd2'), photo(`${p}_p1`), photo(`${p}_p2`)] });

describe('targetboard.mjs on a scratch root', () => {
  let root;
  const f = (...p) => path.join(root, ...p);
  const put = (rel, data) => { fs.mkdirSync(path.dirname(f(rel)), { recursive: true }); fs.writeFileSync(f(rel), typeof data === 'string' ? data : JSON.stringify(data)); };
  const run = (...a) => spawnSync(process.execPath, [CLI, ...a], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const board = () => JSON.parse(fs.readFileSync(f('harness/data/target_board.json'), 'utf8'));

  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'target-'));
    put('harness/kit.config.json', { game: 'T' });
    put('harness/data/zones.json', { zones: [{ id: 'PD-01', district: 'PD' }] });
    put('harness/data/target_board.json', { districts: [{ id: 'pd01', district: 'PD', street: 'market front', zones: ['PD-01'], areas: ['chandni_chowk_main'], lights: { day: light('d'), dusk: light('k'), night: light('n') } }] });
    for (const x of loadBoard(root).districts[0].lights.day.frames.concat(loadBoard(root).districts[0].lights.dusk.frames, loadBoard(root).districts[0].lights.night.frames)) put(x.file, `img ${x.id}`);
    put('harness/state/inbox.jsonl', `${JSON.stringify({ id: 'm1', text: 'Sign the dusk Watch Dogs one: "Yes, that is the bar."' })}\n${JSON.stringify({ id: 'm2', text: 'looks nice' })}\n`);
  });
  afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

  it('usage on --help; a wrong command, flag or a sign without words or inbox exits 2 and writes nothing', () => {
    const before = fs.readFileSync(f('harness/data/target_board.json'), 'utf8');
    expect(run('--help').status).toBe(0);
    expect(run('--help').stdout).toContain('usage: node harness/bin/targetboard.mjs');
    for (const a of [[], ['nope'], ['list', '--bogus'], ['sign'], ['sign', 'k_g2'], ['sign', 'k_g2', '--words', 'yes'], ['sign', 'k_g2', '--inbox', 'm1'], ['sign', 'k_g2', '--words', 'x', '--inbox', 'm1', '--by', 'owner'], ['check', 'extra']]) {
      const r = run(...a);
      expect(r.status, a.join(' ')).toBe(2);
      expect(r.stdout, a.join(' ')).toContain('usage: node harness/bin/targetboard.mjs');
    }
    expect(fs.readFileSync(f('harness/data/target_board.json'), 'utf8')).toBe(before);
  });

  it('check passes with every file here and names a missing one; list says default, not signed', () => {
    expect(run('check').stdout).toContain('target board ok: 1 entries, 12 frames');
    fs.renameSync(f('harness/design/reference/games/01_street_gta.jpg'), f('x.jpg'));
    const r = run('check');
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('01_street_gta.jpg is not on this machine');
    expect(run('list').stdout).toMatch(/d_g1\s+NOT ON THIS MACHINE\s+default, not signed/);
    fs.renameSync(f('x.jpg'), f('harness/design/reference/games/01_street_gta.jpg'));
    expect(run('list').stdout).toMatch(/k_g2\s+default, not signed/);
  });

  it('a relay is refused unless the inbox message holds his words; then the sign lands with the inbox id and the hash', () => {
    const before = fs.readFileSync(f('harness/data/target_board.json'), 'utf8');
    for (const [a, why] of [[['k_g2', '--words', 'Yes, that is the bar', '--inbox', 'm9'], 'no inbox message m9'], [['k_g2', '--words', 'Yes, that is the bar', '--inbox', 'm2'], 'does not hold the words'], [['zz', '--words', 'Yes', '--inbox', 'm1'], 'no frame zz']]) {
      const r = run('sign', ...a);
      expect(r.status, a.join(' ')).toBe(1);
      expect(r.stdout).toContain(why);
    }
    expect(fs.readFileSync(f('harness/data/target_board.json'), 'utf8')).toBe(before);
    const ok = run('sign', 'k_g2', '--words', 'yes that is the bar', '--inbox', 'm1');
    expect(ok.status, ok.stdout).toBe(0);
    const s = board().districts[0].lights.dusk.frames[1].signed;
    expect(s).toMatchObject({ words: 'yes that is the bar', by: 'orchestrator', inbox: 'm1', sha256: shaOn(root, 'harness/design/reference/games/02_street_wd2.jpg') });
    expect(s.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(run('list').stdout).toMatch(/k_g2\s+signed by the owner \d{4}-\d{2}-\d{2} \(his words, relayed\)/);
    expect(run('check').status).toBe(0);
  });

  it('the owner\'s click signs; a changed file shows as changed; a frame not on this machine is refused', () => {
    const r = ownerSign(root, 'n_p1', 'this is Delhi at night', '2026-11-18');
    expect(r.sign).toMatchObject({ by: 'owner', words: 'this is Delhi at night', date: '2026-11-18' });
    const t = () => targetData(root).districts[0].lights[2].frames.find((x) => x.id === 'n_p1');
    expect(t().status).toBe('signed');
    put('harness/design/target/PD-01/n_p1.jpg', 'another picture');
    expect(t()).toMatchObject({ status: 'changed', statusText: 'changed since it was signed, not signed' });
    fs.rmSync(f('harness/design/target/PD-01/n_p2.jpg'));
    expect(() => ownerSign(root, 'n_p2', 'yes', '2026-11-18')).toThrow('not on this machine');
    expect(targetData(root)).toMatchObject({ counts: { frames: 12, signed: 1, missing: 1 } });
    expect(targetData(root).problems.join()).toContain('n_p2.jpg is not on this machine');
  });

  it('a frame file is looked up in the checkout and never outside the repo; a missing board is a problem, not a crash', () => {
    expect(fileOn(root, 'harness/data/target_board.json')).toBe(f('harness/data/target_board.json'));
    for (const bad of ['../etc/passwd', '/etc/passwd', 'harness/../../x', '', null]) expect(fileOn(root, bad), String(bad)).toBeNull();
    expect(shaOn(root, 'harness/none.jpg')).toBeNull();
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'target-none-'));
    expect(targetData(empty)).toMatchObject({ districts: [], problems: ['harness/data/target_board.json is missing or not JSON'] });
    expect(() => ownerSign(empty, 'x', 'yes')).toThrow('missing or not JSON');
    fs.rmSync(empty, { recursive: true, force: true });
  });
});

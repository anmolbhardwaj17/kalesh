// P2-072: the Mixamo build names every clip by a unique slug, and the raw FBX never reach git (the Mixamo licence
// lets the game use the motion, not share the files): only converted resources are tracked.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MIN_MARK, VICTIM_DEPTH, scan, slug, writeContacts } from './mixamo_build.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');

describe('mixamo_build', () => {
  it('slugs clip names', () => {
    expect(slug('Walking (1).fbx')).toBe('walking_1');
    expect(slug('Right Turn W_ Briefcase.fbx')).toBe('right_turn_w_briefcase');
  });

  it('scans categories and keeps names unique', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mx-'));
    for (const [cat, f] of [['walk', 'Walking.fbx'], ['idle', 'Walking.fbx'], ['idle', 'Breathing Idle.fbx'], ['idle', 'notes.txt']]) {
      fs.mkdirSync(path.join(dir, cat), { recursive: true });
      fs.writeFileSync(path.join(dir, cat, f), 'x');
    }
    const clips = scan(dir);
    expect(clips.map((c) => c.name).sort()).toEqual(['breathing_idle', 'idle_walking', 'walk_walking']);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('lists every converted clip and tracks no raw FBX', () => {
    const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/mixamo_clips.json'), 'utf8'));
    expect(idx.clips.length).toBe(161);
    expect(new Set(idx.clips.map((c) => c.name)).size).toBe(161);
    const tracked = execFileSync('git', ['ls-files', 'assets_inbox', 'game/characters'], { cwd: ROOT, encoding: 'utf8' }).split('\n');
    expect(tracked.filter((f) => /\.fbx$/i.test(f) || f.includes('mixamo_src/'))).toEqual([]);
    const ignored = execFileSync('git', ['check-ignore', 'assets_inbox/mixamo_probe.fbx', 'game/characters/mixamo_src/walk/walking.fbx'], { cwd: ROOT, encoding: 'utf8' });
    expect(ignored.trim().split('\n').length).toBe(2);
  });

  // P2-1160: the combat build writes each attack's contact tick (median over the leads) and the takedown rows.
  it('writes contact ticks and takedowns into combat.json text', () => {
    const text = fs.readFileSync(path.join(ROOT, 'game/data/combat.json'), 'utf8');
    const perLead = {
      bittu: { jab: { contact: 15 }, cross: { contact: 21 }, hook: { contact: 20 }, takedown_bittu: { contact: 20, ticks: 40, reachM: 0.3 } },
      meera: { jab: { contact: 16 }, cross: { contact: 22 }, hook: { contact: 19 }, takedown_meera: { contact: 26, ticks: 79, reachM: 1.4 } },
      danny: { jab: { contact: 17 }, cross: { contact: 22 }, hook: { contact: 21 }, takedown_danny: { contact: 86, ticks: 113, reachM: 0.8 } },
    };
    const takedowns = { bittu: { style: 'brawler' }, meera: { style: 'trained' }, danny: { style: 'street' } };
    const once = writeContacts(text, perLead, takedowns);
    const d = JSON.parse(once);
    expect(d.melee.fists.combo.map((m) => m.contact)).toEqual([16, 22, 20]);
    expect(d.takedowns.bittu.markM).toBe(MIN_MARK);
    expect(d.takedowns.meera.markM).toBeCloseTo(1.4 + VICTIM_DEPTH, 5);
    expect(d.takedowns.danny).toMatchObject({ move: 'takedown_danny', victim: 'takedown_danny_victim', contact: 86, ticks: 113 });
    // a second run replaces the rows, never doubles them
    expect(writeContacts(once, perLead, takedowns)).toBe(once);
    expect(() => writeContacts(text, { bittu: perLead.bittu }, takedowns)).toThrow(/takedown_meera/);
  });
});

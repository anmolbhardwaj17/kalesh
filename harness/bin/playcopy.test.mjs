import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { taskIds, pickVerified, readCopies, playArgs, PLAY_CHOICES, choiceArgs } from './playcopy.mjs';

const c = (sha, subject) => ({ sha, subject });

describe('playcopy (P4-073)', () => {
  it('reads task ids from a commit subject', () => {
    expect(taskIds('[P4-091][P4-092] Glare targets (verifying)')).toEqual(['P4-091', 'P4-092']);
    expect(taskIds('P4-071 done; P4-091..093 added')).toEqual([]);
    expect(taskIds('[P2B-108] cpu cap')).toEqual(['P2B-108']);
  });

  it('picks the newest verified commit and the state commits after it, stopping before an unverified task commit', () => {
    const status = (id) => ({ 'T-A': 'done', 'T-B': 'doing', 'T-C': 'done', 'T-D': 'todo' })[id] || 'done';
    const log = [
      c('7', 'D verifying; next start'),
      c('6', '[T-D] new work (verifying)'),
      c('5', 'state'),
      c('4', '[T-B] failed attempt (verifying)'),
      c('3', 'C done'),
      c('2', '[T-C] work (verifying)'),
      c('1', '[T-A] old work'),
    ];
    expect(pickVerified(log, status).sha).toBe('3');
    // Everything settled: the newest commit.
    expect(pickVerified(log, () => 'done').sha).toBe('7');
    // No verified task commit at all.
    expect(pickVerified([c('2', '[T-B] x'), c('1', 'state')], status)).toBeNull();
    // A pending commit older than the newest verified one does not hold the copy back: that tree passed with it.
    expect(pickVerified([c('3', 'state'), c('2', '[T-C] y'), c('1', '[T-B] x')], status).sha).toBe('3');
  });

  it('lists only copies that still have a game/project.godot, current first', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'playcopy-'));
    try {
      expect(readCopies(root)).toEqual([]);
      for (const s of ['bbb', 'aaa']) { fs.mkdirSync(path.join(root, s, 'game'), { recursive: true }); fs.writeFileSync(path.join(root, s, 'game', 'project.godot'), ''); }
      fs.writeFileSync(path.join(root, 'current.json'), JSON.stringify({ sha: 'bbb', copies: [{ sha: 'bbb' }, { sha: 'gone' }, { sha: 'aaa' }] }));
      expect(readCopies(root).map((x) => x.sha)).toEqual(['bbb', 'aaa']);
      expect(readCopies(root)[0].project).toBe(path.join(root, 'bbb', 'game'));
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  });
});

describe('playcopy: the platform mule play option (P2-420)', () => {
  it('passes --vehicle=suv_mule to the game, after the engine args, with the owner start pin and lead', () => {
    expect(playArgs(['--vehicle=suv_mule'])).toEqual({ engine: [], game: ['--vehicle=suv_mule', '--spawn=chandni_bollards_nsm', '--lead=meera'], grey: false });
  });
  it('passes --scene=course --vehicle=suv_mule to the game', () => {
    const a = playArgs(['--scene=course', '--vehicle=suv_mule']);
    expect(a.engine).toEqual([]);
    expect(a.game.slice(0, 2)).toEqual(['--scene=course', '--vehicle=suv_mule']);
  });
  it('the dashboard buttons Test SUV and Test SUV on the course give the mule args, the plain Play none', () => {
    const buttons = PLAY_CHOICES.filter((c) => c.button).map((c) => [c.id, c.button]);
    expect(buttons).toEqual([['suv', 'Test SUV'], ['suv_course', 'Test SUV on the course'], ['scorpio_raw', 'Scorpio N full detail'], ['scorpio_raw_course', 'Scorpio N full detail on the course']]);
    expect(choiceArgs('scorpio_raw')).toEqual(['--vehicle=suv_n_raw']);
    expect(choiceArgs('scorpio_raw_course')).toEqual(['--scene=course', '--vehicle=suv_n_raw']);
    expect(choiceArgs('suv')).toEqual(['--vehicle=suv_mule']);
    expect(choiceArgs('suv_course')).toEqual(['--scene=course', '--vehicle=suv_mule']);
    expect(choiceArgs('nope')).toBe(null);
    expect(choiceArgs('')).toBe(null);
    // what playcopy --play then hands Godot: the game args after the engine's
    expect(playArgs(choiceArgs('suv')).game).toEqual(['--vehicle=suv_mule', '--spawn=chandni_bollards_nsm', '--lead=meera']);
    expect(playArgs(choiceArgs('suv_course')).game).toEqual(['--scene=course', '--vehicle=suv_mule', '--spawn=chandni_bollards_nsm', '--lead=meera']);
    expect(playArgs([]).game).toEqual(['--spawn=chandni_bollards_nsm', '--lead=meera']);
  });
  it('lists both mule commands among the play choices', () => {
    const cmds = PLAY_CHOICES.map((c) => c.command);
    expect(cmds).toContain('npm run play -- --vehicle=suv_mule');
    expect(cmds).toContain('npm run play -- --scene=course --vehicle=suv_mule');
    expect(PLAY_CHOICES[0].command).toBe('npm run play');
  });
});

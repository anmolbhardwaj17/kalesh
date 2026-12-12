// Kalesh's copy of the film crew (P2X-013): .claude/agents/cutroom-*.md are the package's agent files under the
// generated header (cutroom/bin/sync-agents.mjs), the old director.md and editor.md are gone, PROJECT_NOTES.md is a
// house rule file of the config and lists where each of their lines went.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { planSync, copyBody, splitFrontMatter } from '../../cutroom/bin/sync-agents.mjs';
import { agentOf } from '../../cutroom/src/stages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const AGENTS = path.join(ROOT, '.claude', 'agents');
const NOTES = path.join(ROOT, 'harness', 'film', 'PROJECT_NOTES.md');
const MAKERS = ['showrunner', 'dp', 'editor', 'sound', 'finisher'];

// The Kalesh lines of the old files that must live, word for word, in PROJECT_NOTES.md.
const KALESH_LINES = [
  'memorials and religious places shown calmly',
  'No real brand logos in the game footage. Real satellite and photos are allowed; list their sources for the caption credits.',
  'A flaw the owner has to point out counts as a miss of the system',
  'harness/design/REELS.md',
  'Write in plain English, no em dashes, for anything the owner reads.',
  '"the shots are fine but the editor made it look like a slideshow: one angle, another angle, someone waiting"',
];

describe('the film crew in .claude/agents', () => {
  it('cutroom-*.md equal the package files below the header; director.md and editor.md are gone', () => {
    const plan = planSync(ROOT);
    console.log(`crew sync: ${plan.filter((p) => p.state === 'ok').length} of ${plan.length} in sync (${plan.map((p) => `${p.role} ${p.state}`).join(', ')})`);
    expect(plan.map((p) => [p.role, p.state])).toEqual(MAKERS.map((r) => [r, 'ok']));
    for (const r of MAKERS) {
      const copy = fs.readFileSync(path.join(AGENTS, `cutroom-${r}.md`), 'utf8');
      expect(copyBody(copy), r).toBe(splitFrontMatter(fs.readFileSync(agentOf(r).file, 'utf8')).body);
    }
    for (const gone of ['director.md', 'editor.md']) expect(fs.existsSync(path.join(AGENTS, gone)), gone).toBe(false);
  });

  it('PROJECT_NOTES.md is a house rule file and lists each Kalesh line of the old files with its new place', () => {
    const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'film', 'cutroom.config.json'), 'utf8'));
    expect(cfg.rules).toContain('./PROJECT_NOTES.md');
    const notes = fs.readFileSync(NOTES, 'utf8');
    for (const l of KALESH_LINES) expect(notes, l).toContain(l);
    expect(notes).not.toMatch(/—/);
    const rows = (h) => notes.split(h)[1].split(/^### /m)[0].split('\n').filter((l) => /^\| (?!Old line|---)/.test(l));
    const d = rows('### director.md');
    const e = rows('### editor.md');
    console.log(`PROJECT_NOTES: ${d.length} director lines and ${e.length} editor lines placed`);
    expect(d.length).toBe(16);
    expect(e.length).toBe(13);
    for (const row of [...d, ...e]) expect(row.split('|')[2].trim().length, row).toBeGreaterThan(5);
  });
});

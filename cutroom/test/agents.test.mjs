// The crew's agent files (agents/<role>.md) and their sync into a project (bin/sync-agents.mjs). Each maker file has the
// six headings in order, a front matter that agrees with crew/roles.json (name, model, skills, never line), names the
// stages and output files src/stages.mjs gives its role, and says a maker check is never a verdict. The sync writes a
// copy whose text below the header is the package file below its front matter. `cutroom brief` names the agent file.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterAll } from 'vitest';
import { loadRoles, agentOf, STAGE_DEFS, PACKAGE_DIR } from '../src/stages.mjs';
import { loadFormats } from '../src/formats.mjs';
import { makePiece } from '../src/piece.mjs';
import { splitFrontMatter, planSync, applySync, copyBody, main as syncMain } from '../bin/sync-agents.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(HERE, '..', 'bin', 'cutroom.mjs');
const SYNC = path.join(HERE, '..', 'bin', 'sync-agents.mjs');
const DEMO = path.join(HERE, '..', 'fixtures', 'demo');
const ROLES = loadRoles();
const MAKERS = ['showrunner', 'dp', 'editor', 'sound', 'finisher'];
export const HEADINGS = ['Stage', 'Inputs', 'Output', 'Skills', 'Never', 'Self-check'];
const MAX_BYTES = 6144;

const tmps = [];
afterAll(() => { for (const d of tmps) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = (p) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), p)); tmps.push(d); return d; };

/** The front matter as { key: value }, with a YAML list (key: then "  - item" lines) as an array. */
export function frontFields(front) {
  const out = {};
  let list = null;
  for (const line of front.split('\n')) {
    const item = /^ {2}- (.+)$/.exec(line);
    if (item && list) { out[list].push(item[1].trim()); continue; }
    const m = /^([a-z]+):\s*(.*)$/.exec(line);
    if (!m) continue;
    list = m[2] === '' ? m[1] : null;
    out[m[1]] = m[2] === '' ? [] : m[2];
  }
  return out;
}

/** The text of each "## " section: { heading: text }. */
export function sections(body) {
  const out = {};
  const parts = body.split(/^## (.+)$/m);
  for (let i = 1; i < parts.length; i += 2) out[parts[i].trim()] = parts[i + 1];
  return out;
}

/** What is wrong with one maker file: plain lines, empty when it is fine. */
export function agentErrors(role, text, roles = ROLES) {
  const errs = [];
  if (Buffer.byteLength(text) >= MAX_BYTES) errs.push(`${role}: ${Buffer.byteLength(text)} bytes, the limit is under ${MAX_BYTES}`);
  if (text.includes('—')) errs.push(`${role}: has an em dash`);
  let fm;
  try { fm = splitFrontMatter(text, role); } catch (e) { return [...errs, e.message]; }
  const f = frontFields(fm.front);
  if (f.name !== role) errs.push(`${role}: front matter name is ${f.name}`);
  if (f.model !== 'opus') errs.push(`${role}: model is ${f.model}, want opus`);
  if (!f.description || f.description.length < 60) errs.push(`${role}: no description of at least 60 characters`);
  const r = roles[role];
  if (JSON.stringify(f.skills) !== JSON.stringify(r.skills)) errs.push(`${role}: front matter skills ${JSON.stringify(f.skills)} are not roles.json's ${JSON.stringify(r.skills)}`);
  const heads = [...fm.body.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
  const order = heads.filter((h) => HEADINGS.includes(h));
  if (JSON.stringify(order) !== JSON.stringify(HEADINGS)) errs.push(`${role}: headings ${JSON.stringify(order)}, want ${JSON.stringify(HEADINGS)} in that order`);
  const s = sections(fm.body);
  if (s.Never && !s.Never.includes(r.never)) errs.push(`${role}: Never does not hold the roles.json line "${r.never}"`);
  const mine = Object.entries(STAGE_DEFS).filter(([, d]) => d.who === role);
  for (const [stage, d] of mine) {
    if (s.Stage && !s.Stage.includes(`**${stage}**`)) errs.push(`${role}: Stage does not name its stage ${stage}`);
    if (s.Output && !s.Output.includes(d.file)) errs.push(`${role}: Output does not name ${d.file}`);
  }
  if (s.Skills) for (const k of r.skills) if (!s.Skills.includes(k)) errs.push(`${role}: Skills does not name ${k}`);
  if (s['Self-check'] && !/maker check is never a verdict/i.test(s['Self-check'])) errs.push(`${role}: Self-check does not say a maker check is never a verdict`);
  return errs;
}

describe('crew agent files', () => {
  it('the 5 maker files have the six headings, agree with roles.json and stages.mjs, under 6 KB', () => {
    const errs = [];
    for (const role of MAKERS) {
      const a = agentOf(role);
      expect(a, role).toBeTruthy();
      expect(fs.existsSync(a.file), a.file).toBe(true);
      const text = fs.readFileSync(a.file, 'utf8');
      const heads = HEADINGS.filter((h) => new RegExp(`^## ${h}$`, 'm').test(text)).length;
      console.log(`agent ${role}: ${Buffer.byteLength(text)} bytes, ${heads} of ${HEADINGS.length} headings`);
      errs.push(...agentErrors(role, text));
    }
    expect(errs).toEqual([]);
    // every role with an agent file is one of the five makers; the critic's comes with its packet
    expect(Object.keys(ROLES).filter((r) => agentOf(r))).toEqual(MAKERS);
    expect(fs.readdirSync(path.join(PACKAGE_DIR, 'agents')).sort()).toEqual(MAKERS.map((r) => `${r}.md`).sort());
  });

  it('names each fault of a bad maker file', () => {
    const good = fs.readFileSync(agentOf('editor').file, 'utf8');
    expect(agentErrors('editor', good)).toEqual([]);
    const bad = good.replace('model: opus', 'model: sonnet').replace('  - editing-montage\n', '').replace('## Never', '## Not')
      .replace('**animatic**', 'animatic').replace(/maker check is never a verdict/g, 'x') + '—';
    const errs = agentErrors('editor', bad);
    for (const re of [/model is sonnet/, /skills .* are not roles\.json/, /headings .* want/, /does not name its stage animatic/, /never a verdict/, /em dash/]) {
      expect(errs.some((e) => re.test(e)), String(re)).toBe(true);
    }
  });
});

describe('sync-agents', () => {
  it('writes cutroom-<role>.md copies equal to the package files below the header, then --check is clean', () => {
    const proj = tmp('cutroom-sync-');
    const before = planSync(proj);
    expect(before.map((p) => p.state)).toEqual(MAKERS.map(() => 'missing'));
    expect(syncMain(['--project', proj])).toBe(0);
    for (const role of MAKERS) {
      const copy = fs.readFileSync(path.join(proj, '.claude', 'agents', `cutroom-${role}.md`), 'utf8');
      const src = splitFrontMatter(fs.readFileSync(agentOf(role).file, 'utf8'));
      expect(copyBody(copy), role).toBe(src.body);
      const cf = frontFields(splitFrontMatter(copy).front);
      const sf = frontFields(src.front);
      expect(cf.name).toBe(`cutroom-${role}`);
      expect({ ...cf, name: role }).toEqual(sf);
    }
    expect(syncMain(['--project', proj, '--check'])).toBe(0);
    expect(planSync(proj).every((p) => p.state === 'ok')).toBe(true);
  });

  it('--check finds a hand edit, a missing copy and an orphan; a sync repairs all three', () => {
    const proj = tmp('cutroom-sync-');
    applySync(planSync(proj));
    const dir = path.join(proj, '.claude', 'agents');
    fs.appendFileSync(path.join(dir, 'cutroom-dp.md'), 'a hand edit\n');
    fs.rmSync(path.join(dir, 'cutroom-sound.md'));
    fs.writeFileSync(path.join(dir, 'cutroom-gaffer.md'), '---\nname: cutroom-gaffer\n---\n');
    fs.writeFileSync(path.join(dir, 'builder.md'), 'not ours\n');
    const states = Object.fromEntries(planSync(proj).map((p) => [p.role, p.state]));
    expect(states).toEqual({ showrunner: 'ok', dp: 'differs', editor: 'ok', sound: 'missing', finisher: 'ok', gaffer: 'orphan' });
    const r = spawnSync(process.execPath, [SYNC, '--project', proj, '--check'], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/3 of 6 in sync/);
    expect(spawnSync(process.execPath, [SYNC, '--project', proj], { encoding: 'utf8' }).status).toBe(0);
    expect(planSync(proj).map((p) => p.state)).toEqual(MAKERS.map(() => 'ok'));
    expect(fs.existsSync(path.join(dir, 'builder.md'))).toBe(true);
    expect(spawnSync(process.execPath, [SYNC, '--wrong'], { encoding: 'utf8' }).status).toBe(2);
  });
});

describe('role briefs name the agent file', () => {
  it('cutroom brief for each of the 5 makers names an agent file that exists', () => {
    const dir = tmp('cutroom-agents-');
    fs.mkdirSync(path.join(dir, 'pieces'));
    const file = path.join(dir, 'cutroom.config.json');
    fs.writeFileSync(file, JSON.stringify({
      adapter: 'footage', adapter_options: { clips: path.join(DEMO, 'clips'), sidecar: path.join(DEMO, 'footage.json') },
      style: path.join(DEMO, 'style'), pieces: './pieces', output: './out', rules: [path.join(DEMO, 'rules', 'house.md')],
    }));
    makePiece(path.join(dir, 'pieces'), 'a1', loadFormats().rows.get('short_vertical'));
    const stageOf = { showrunner: 'treatment', dp: 'plan', editor: 'edit', sound: 'sound', finisher: 'finish' };
    for (const role of MAKERS) {
      const r = spawnSync(process.execPath, [BIN, 'brief', 'a1', '--role', role, '--stage', stageOf[role], '--config', file], { encoding: 'utf8' });
      expect(r.status, r.stderr).toBe(0);
      const m = /^agent: (cutroom-[a-z]+) \(file (\S+); spawn it with this brief\)$/m.exec(r.stdout);
      expect(m, `${role}\n${r.stdout}`).toBeTruthy();
      expect(m[1]).toBe(`cutroom-${role}`);
      const f = path.resolve(m[2]);
      console.log(`brief ${role}: agent ${m[1]}, file ${path.relative(PACKAGE_DIR, f)} exists ${fs.existsSync(f)}`);
      expect(fs.existsSync(f)).toBe(true);
      expect(r.stdout).toMatch(/^cutroom commands: node \S+cutroom\.mjs <command> <args> --config \S+cutroom\.config\.json$/m);
    }
    const c = spawnSync(process.execPath, [BIN, 'brief', 'a1', '--role', 'critic', '--config', file], { encoding: 'utf8' });
    expect(c.stdout).toMatch(/^agent: none yet for critic; spawn a general agent with this brief$/m);
  });
});

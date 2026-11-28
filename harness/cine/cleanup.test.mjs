// P2-488 (reel audit R13, R15, R18, R22, D3): the reel engine has one path and none of the rejected options. Scans
// harness/bin/reel*.mjs, motion*.mjs, harness/cine and harness/motion for the deleted names. The needles are built
// from parts so this file does not match itself.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const j = (...p) => p.join('');
const NEEDLES = [
  { what: 'the paper border option', re: new RegExp(j('border', '_px')) },
  { what: 'the paper border maker', re: new RegExp(j('with', 'Border')) },
  { what: 'the text card drop shadow', re: new RegExp(j('feDrop', 'Shadow')) },
  { what: 'the default drop shadow of pieces', re: new RegExp(j('drop', '-shadow\\(')) },
  { what: 'the old title and card font', re: new RegExp(j('Helvet', 'ica'), 'i') },
  { what: 'a playback rate', re: new RegExp(j('playback', 'Rate')) },
  { what: 'a rate under 1', re: new RegExp(j('\\brate\\s*[:=]\\s*0*\\.', '\\d')) },
  { what: 'a scale creep key', re: new RegExp(j('\\bscale\\s*[:=]\\s*1\\.0*[1-9]')) },
  { what: 'the typed KALESH title default', re: new RegExp(j("\\|\\|\\s*'KAL", "ESH'")) },
  { what: 'the stop-motion boil default', re: new RegExp(j('L\\.boil\\s*\\?\\?')) },
];

function files() {
  const out = [];
  for (const f of fs.readdirSync(path.join(ROOT, 'harness', 'bin'))) if (/^(reel|motion).*\.mjs$/.test(f)) out.push(path.join('harness', 'bin', f));
  for (const d of ['harness/cine', 'harness/motion']) for (const f of fs.readdirSync(path.join(ROOT, d))) if (/\.(mjs|jsx|js)$/.test(f)) out.push(path.join(d, f));
  return out;
}

describe('reel engine cleanup', () => {
  it('scans the reel engine files', () => {
    const f = files();
    for (const want of ['harness/bin/reel.mjs', 'harness/bin/motion.mjs', 'harness/cine/plates.mjs', 'harness/cine/compose.mjs', 'harness/cine/grade.mjs', 'harness/cine/audio.mjs', 'harness/motion/Reel.jsx']) expect(f).toContain(want);
  });
  it('has 0 occurrences of the deleted options', () => {
    const hits = [];
    for (const f of files()) {
      const lines = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n');
      lines.forEach((l, i) => { for (const n of NEEDLES) if (n.re.test(l)) hits.push(`${f}:${i + 1} ${n.what}: ${l.trim().slice(0, 100)}`); });
    }
    expect(hits).toEqual([]);
  });
  it('reel.mjs --help lists only plates, scout, lint and blurcheck', () => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'harness', 'bin', 'reel.mjs'), '--help'], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    const commands = [...r.stdout.matchAll(/node harness\/bin\/reel\.mjs (\S+)/g)].map((m) => m[1]);
    expect(commands).toEqual(['plates', 'scout', 'lint', 'blurcheck']);
    const bad = spawnSync(process.execPath, [path.join(ROOT, 'harness', 'bin', 'reel.mjs'), 'assemble', 'x'], { encoding: 'utf8' });
    expect(bad.status).toBe(1);
    expect(bad.stdout).toMatch(/makes plates, scout, lint and blurcheck only/);
  });
});

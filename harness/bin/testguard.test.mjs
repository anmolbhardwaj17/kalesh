// Test guard (P2-256): fingerprints of the guarded report files, the diff after a run, and the CLI that fails a run
// that touched them. Every case runs on a scratch checkout in the temp folder, never on the real reports.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { diffPrints, fingerprint, guardReport } from './testguard.mjs';
import { scanReports } from './livelanes.mjs';

const GUARD = path.join(import.meta.dirname, 'testguard.mjs');
const dirs = [];
function scratch() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'testguard-'));
  dirs.push(d);
  return d;
}
function put(root, rel, text = 'x') {
  const f = path.join(root, 'harness', 'reports', rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
  return f;
}
afterEach(() => { for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });

describe('fingerprint', () => {
  it('holds every file under map and inspector at any depth, and every picture the live strip shows', () => {
    const root = scratch();
    put(root, 'map/health.json');
    put(root, 'map/zoning/before/a/deep.json');
    put(root, 'map/graph_pilot.png');
    put(root, 'inspector/issues.png');
    put(root, 'look/view.png');
    put(root, 'reality/obj/front.jpg');
    put(root, 'arch/roads/top.png');
    const keys = [...fingerprint(root).keys()].sort();
    expect(keys).toEqual(['arch/roads/top.png', 'inspector/issues.png', 'look/view.png', 'map/graph_pilot.png', 'map/health.json', 'map/zoning/before/a/deep.json', 'reality/obj/front.jpg']);
    // every picture scanReports can list is guarded
    for (const p of scanReports(root, Infinity)) expect(keys).toContain(p.name);
  });

  it('leaves out what the strip never shows: skipped folders, files outside map and inspector that are not pictures, top level files', () => {
    const root = scratch();
    put(root, 'history/old.png');
    put(root, 'play/copy.png');
    put(root, 'look/summary.json');
    put(root, 'latest.json');
    put(root, 'top.png');
    expect(fingerprint(root).size).toBe(0);
  });

  it('is empty for a checkout with no reports folder (refusal: nothing to guard, no throw)', () => {
    expect(fingerprint(scratch()).size).toBe(0);
    expect(fingerprint(path.join(os.tmpdir(), 'testguard-no-such-checkout')).size).toBe(0);
  });
});

describe('diffPrints and guardReport', () => {
  it('names added, changed and removed files, sorted, and nothing when the run left them alone', () => {
    const root = scratch();
    const keep = put(root, 'map/health.json', 'a');
    const gone = put(root, 'inspector/issues.png', 'a');
    const changed = put(root, 'map/junctions_pilot_ito.png', 'a');
    const before = fingerprint(root);
    expect(diffPrints(before, fingerprint(root))).toEqual([]);
    expect(guardReport([])).toBeNull();
    fs.rmSync(gone);
    fs.writeFileSync(changed, 'longer');
    put(root, 'map/graph_pilot.png');
    put(root, 'look/new.png');
    fs.utimesSync(keep, new Date(), new Date(Date.now() - 1000));
    const d = diffPrints(before, fingerprint(root));
    expect(d).toEqual([
      { file: 'inspector/issues.png', change: 'removed' },
      { file: 'look/new.png', change: 'added' },
      { file: 'map/graph_pilot.png', change: 'added' },
      { file: 'map/health.json', change: 'changed' },
      { file: 'map/junctions_pilot_ito.png', change: 'changed' },
    ]);
    const r = guardReport(d, 2);
    expect(r).toContain('FAIL: the test run touched 5 file(s)');
    expect(r).toContain('removed harness/reports/inspector/issues.png');
    expect(r).toContain('... and 3 more');
  });

  it('counts a rewrite with the same bytes as a change (the strip sorts by mtime)', () => {
    const root = scratch();
    const f = put(root, 'map/ground_pilot_cp.png', 'same');
    const before = fingerprint(root);
    fs.utimesSync(f, new Date(), new Date(Date.now() + 5000));
    expect(diffPrints(before, fingerprint(root))).toEqual([{ file: 'map/ground_pilot_cp.png', change: 'changed' }]);
  });
});

describe('testguard CLI', () => {
  // the CLI guards its own checkout: run a copy of the guard inside a scratch checkout so the real reports are never touched
  function checkout() {
    const root = scratch();
    fs.mkdirSync(path.join(root, 'harness', 'bin'), { recursive: true });
    for (const f of ['testguard.mjs', 'livelanes.mjs', 'tripwire.mjs']) fs.copyFileSync(path.join(import.meta.dirname, f), path.join(root, 'harness', 'bin', f));
    put(root, 'map/health.json');
    return { root, guard: path.join(root, 'harness', 'bin', 'testguard.mjs') };
  }
  const run = (guard, cmd, cwd) => spawnSync(process.execPath, [guard, '--', ...cmd], { cwd, encoding: 'utf8' });

  it('refuses to run without a command (exit 2)', () => {
    const r = spawnSync(process.execPath, [GUARD], { encoding: 'utf8' });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('usage');
  });

  it('passes a run that writes only into its own temp folder, and keeps the command exit code', () => {
    const { root, guard } = checkout();
    const ok = run(guard, [process.execPath, '-e', `const fs=require('fs');fs.mkdirSync('own');fs.writeFileSync('own/shot.png','x')`], root);
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain('[testguard] ok');
    const failing = run(guard, [process.execPath, '-e', 'process.exit(3)'], root);
    expect(failing.status).toBe(3);
  });

  it('fails a run that drew a picture into harness/reports/map or the strip folders, naming each file', () => {
    const { root, guard } = checkout();
    const r = run(guard, [process.execPath, '-e', `const fs=require('fs');fs.writeFileSync('harness/reports/map/graph_pilot.png','x');fs.mkdirSync('harness/reports/inspector');fs.writeFileSync('harness/reports/inspector/issues.png','x')`], root);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('added harness/reports/map/graph_pilot.png');
    expect(r.stderr).toContain('added harness/reports/inspector/issues.png');
  });
});

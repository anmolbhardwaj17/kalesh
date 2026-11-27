import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// P2-529: heavylock.mjs exclusive() must not deadlock. Real processes on a scratch lock dir (KALESH_HEAVY_LOCK_DIR), so
// the real slots in the git common dir are never touched. HEAVYLOCK_MODULE swaps in another copy of the module (the
// report ran the pre-fix copy through it to show the deadlock).

const BIN = path.dirname(fileURLToPath(import.meta.url));
const MODULE = process.env.HEAVYLOCK_MODULE || path.join(BIN, 'heavylock.mjs');
let dir;

// One worker: `plain <holdMs>` takes one slot and holds it; `excl <holdMs>` takes one slot, waits until `peers` workers
// hold theirs, then calls exclusive(), records that it held every slot, and releases; `child-excl` calls exclusive()
// without acquire() (a run started under the heavylock CLI). Each writes a JSON line per step to log.jsonl.
const WORKER = `
import fs from 'node:fs'; import path from 'node:path';
const [mode, holdMs, name, peers] = process.argv.slice(2);
const dir = process.env.SCRATCH;
const hl = await import(process.env.HEAVYLOCK_URL);
const log = (step, extra = {}) => fs.appendFileSync(path.join(dir, 'log.jsonl'), JSON.stringify({ name, step, t: Date.now(), ...extra }) + '\\n');
const slots = () => Array.from({ length: hl.SLOTS }, (_, k) => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'locks', k ? 'kalesh-heavy.lock.' + k : 'kalesh-heavy.lock', 'owner.json'), 'utf8')).pid; } catch { return null; } });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
if (mode !== 'child-excl') { await hl.acquire(name); log('acquired', { slots: slots(), pid: process.pid }); }
if (mode === 'plain') { await pause(Number(holdMs)); log('done'); process.exit(0); }
fs.writeFileSync(path.join(dir, 'ready.' + name), '');
while (fs.readdirSync(dir).filter((f) => f.startsWith('ready.')).length < Number(peers || 1)) await pause(50);
const release = await hl.exclusive(name);
log('exclusive', { slots: slots(), pid: process.pid });
await pause(Number(holdMs));
release();
log('released', { slots: slots() });
process.exit(0);
`;

function run(args, { cli = false } = {}) {
  const env = { ...process.env, SCRATCH: dir, KALESH_HEAVY_LOCK_DIR: path.join(dir, 'locks'), KALESH_PROCS_DIR: path.join(dir, 'procs'), KALESH_HEAVY_SLOTS: '2', HEAVYLOCK_URL: 'file://' + MODULE };
  for (const k of ['KALESH_HEAVY_LOCK', 'KALESH_HEAVY_SLOTS_HELD', 'KALESH_HEAVY_HOLDER', 'KALESH_HEAVY_POLL_MS']) delete env[k]; // npm test runs under the real lock
  const argv = cli ? [MODULE, '--', process.execPath, path.join(dir, 'worker.mjs'), ...args] : [path.join(dir, 'worker.mjs'), ...args];
  const child = spawn(process.execPath, argv, { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', (d) => (out += d));
  const exit = new Promise((resolve) => child.on('exit', (code) => resolve({ code, out, pid: child.pid })));
  return { child, exit };
}
/** Resolves with the exits, or rejects after ms with what the log shows (and kills what still runs). */
async function within(ms, procs) {
  let timer;
  const timeout = new Promise((_, rej) => { timer = setTimeout(() => { for (const p of procs) p.child.kill('SIGKILL'); rej(new Error(`not done in ${ms} ms; log:\n${logText()}`)); }, ms); });
  try { return await Promise.race([Promise.all(procs.map((p) => p.exit)), timeout]); } finally { clearTimeout(timer); }
}
const logText = () => { try { return fs.readFileSync(path.join(dir, 'log.jsonl'), 'utf8'); } catch { return ''; } };
const logLines = () => logText().split('\n').filter(Boolean).map((l) => JSON.parse(l));
const freeSlots = () => fs.readdirSync(path.join(dir, 'locks')).length === 0;

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'heavylock-')));
  fs.mkdirSync(path.join(dir, 'locks'));
  fs.writeFileSync(path.join(dir, 'worker.mjs'), WORKER);
});
afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

describe('heavylock exclusive (P2-529)', () => {
  it('two runs that each hold one slot and call exclusive() both finish, one after the other', async () => {
    const t0 = Date.now();
    const a = run(['excl', '1500', 'a', '2']);
    await new Promise((r) => setTimeout(r, 400)); // two verify runs started apart (P2-511): a holds slot 0, b slot 1
    const b = run(['excl', '1500', 'b', '2']);
    const exits = await within(30000, [a, b]);
    expect(exits.map((e) => e.code)).toEqual([0, 0]);
    expect(Date.now() - t0).toBeLessThan(30000);
    const L = logLines();
    const acq = L.filter((l) => l.step === 'acquired');
    expect(acq.length).toBe(2);
    for (const l of acq) expect(l.slots).toContain(l.pid); // both held one slot each before exclusive()
    const ex = L.filter((l) => l.step === 'exclusive');
    expect(ex.length).toBe(2);
    for (const e of ex) expect(e.slots).toEqual([e.pid, e.pid]); // every slot, owned by the measuring run
    const [first, second] = ex.sort((x, y) => x.t - y.t);
    const firstReleased = L.find((l) => l.step === 'released' && l.name === first.name);
    expect(second.t).toBeGreaterThanOrEqual(firstReleased.t); // one after the other, never together
    expect(firstReleased.slots.filter(Boolean).length).toBeGreaterThanOrEqual(1); // the first got its own slot back
    expect(freeSlots()).toBe(true);
  }, 40000);

  it('an exclusive waiter and a plain acquire() holder do not deadlock', async () => {
    const p = run(['plain', '2500', 'p']);
    await new Promise((r) => setTimeout(r, 400)); // the plain run holds slot 0 first
    const e = run(['excl', '300', 'e', '1']);
    const exits = await within(30000, [p, e]);
    expect(exits.map((x) => x.code)).toEqual([0, 0]);
    const L = logLines();
    const ex = L.find((l) => l.step === 'exclusive');
    expect(ex.slots).toEqual([ex.pid, ex.pid]);
    expect(ex.t).toBeGreaterThanOrEqual(L.find((l) => l.name === 'p' && l.step === 'done').t);
    expect(freeSlots()).toBe(true);
  }, 40000);

  it('a run under the heavylock CLI takes every slot and hands its parent slot back', async () => {
    const c = run(['child-excl', '300', 'c', '1'], { cli: true });
    const [exit] = await within(30000, [c]);
    expect(exit.code).toBe(0);
    const L = logLines();
    const ex = L.find((l) => l.step === 'exclusive');
    expect(ex.slots).toEqual([ex.pid, ex.pid]);
    const rel = L.find((l) => l.step === 'released');
    expect(rel.slots).toEqual([exit.pid, null]); // slot 0 is the CLI parent's again
    expect(exit.out).toContain('holds every slot (2)');
    expect(freeSlots()).toBe(true);
  }, 40000);
});

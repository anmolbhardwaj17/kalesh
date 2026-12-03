// P2-999: the shared page test plumbing. A close that hangs is bounded and its processes killed, teardown never throws,
// a dashboard that never answers fails setup (it used to skip the suite), and the timing line names setup and load.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { setupClock, startDashboard, teardown } from './pagetest.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pagetest-'));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));
const exitOf = (p) => new Promise((r) => (p.exitCode != null || p.signalCode ? r(p.signalCode ?? p.exitCode) : p.once('exit', (c, s) => r(s ?? c))));

describe('teardown', () => {
  it('a browser close that never ends is cut at closeMs and the browser processes are killed', async () => {
    const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const dir = fs.mkdtempSync(path.join(tmp, 'd-'));
    const ms = await teardown({ browser: { close: () => new Promise(() => {}) }, pids: [child.pid], dirs: [dir], closeMs: 300 });
    expect(ms).toBeLessThan(5000);
    expect(await exitOf(child)).toBe('SIGKILL');
    expect(fs.existsSync(dir)).toBe(false);
    expect(warn.mock.calls[0][0]).toMatch(/Chromium did not close in 0.3 s .*killed \d+/);
    warn.mockRestore();
  });

  it('never throws: a failing close, a hung server close and a missing process all pass through', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let cut = 0;
    const server = { server: { closeAllConnections: () => { cut++; } }, close: () => new Promise(() => {}) };
    await expect(teardown({ browser: { close: async () => { throw new Error('gone'); } }, servers: [server, null], procs: [null, { kill: () => { throw new Error('x'); } }], closeMs: 200 })).resolves.toBeTypeOf('number');
    expect(cut).toBe(1);
    expect(warn.mock.calls.some((c) => /a server did not close/.test(c[0]))).toBe(true);
    warn.mockRestore();
  });
});

describe('startDashboard', () => {
  it('a server that exits at once fails setup with the reason, never a skip', async () => {
    const script = path.join(tmp, 'exits.mjs');
    fs.writeFileSync(script, 'process.exit(3)');
    await expect(startDashboard({}, { script, deadlineMs: 20000 })).rejects.toThrow(/did not answer \/api\/ping \(it exited with 3\), load/);
  });

  it('a server that never answers fails setup at the deadline and is killed', async () => {
    const script = path.join(tmp, 'silent.mjs');
    fs.writeFileSync(script, 'setInterval(() => {}, 1000)');
    await expect(startDashboard({}, { script, deadlineMs: 600 })).rejects.toThrow(/did not answer \/api\/ping in 0.6 s/);
  });

  it('a server that answers /api/ping resolves with its url', async () => {
    const script = path.join(tmp, 'ping.mjs');
    fs.writeFileSync(script, "import http from 'node:http'; http.createServer((q, s) => { s.writeHead(q.url === '/api/ping' ? 200 : 404); s.end('ok'); }).listen(Number(process.env.HARNESS_DASHBOARD_PORT));");
    const d = await startDashboard({}, { script });
    expect(d.url).toBe(`http://localhost:${d.port}`);
    expect((await fetch(`${d.url}/api/ping`)).ok).toBe(true);
    d.proc.kill();
  });
});

describe('setupClock', () => {
  it('times setup from the first step to ready, names each part and the load', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const c = setupClock('/x/some.test.mjs');
    await c.step('browser', () => new Promise((r) => setTimeout(r, 20)));
    await c.step('server', async () => 1);
    c.ready();
    expect(c.setupMs).toBeGreaterThanOrEqual(15);
    c.report(7);
    expect(log.mock.calls[0][0]).toMatch(/^\[page test\] some\.test\.mjs: setup \d+ ms \(browser \d+, server \d+\), teardown 7 ms; load [\d.]+ on \d+ cores at start, load [\d.]+ on \d+ cores at end$/);
    const idle = setupClock('/x/skipped.test.mjs');
    idle.report(0);
    expect(log.mock.calls[1][0]).toContain('setup not run');
    log.mockRestore();
  });
});

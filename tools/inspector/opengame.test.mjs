// "Open in game" against a stand-in game (P2-560): a TCP server speaking the debug protocol (docs/GAME_HOOKS.md), no
// Godot. A game loading its world answers a new client only when its long frame ends: the stand-in says hello after
// a delay. The inspector waited 1.2 s for that hello and said "No game is running" to a game that was running.
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { freePort } from '../../harness/bin/godotclient.mjs';
import { startInspector } from './serve.mjs';

const open = [];
afterEach(async () => { for (const c of open.splice(0)) await c(); });

/** A stand-in game on a free port: hello after helloMs, then teleport and frames answer; records the teleports. */
async function fakeGame(helloMs) {
  const teleports = [];
  const sockets = new Set();
  const server = net.createServer((sock) => {
    sockets.add(sock);
    sock.on('error', () => {});
    sock.on('close', () => sockets.delete(sock));
    const t = setTimeout(() => sock.writable && sock.write(JSON.stringify({ type: 'hello', protocol: 1, ready: true }) + '\n'), helloMs);
    sock.on('close', () => clearTimeout(t));
    let buf = '';
    sock.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const msg = JSON.parse(buf.slice(0, i));
        buf = buf.slice(i + 1);
        if (msg.method === 'teleport') teleports.push(msg.args[0]);
        sock.write(JSON.stringify({ type: 'response', id: msg.id, ok: true, result: true }) + '\n');
      }
    });
  });
  const port = await freePort();
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  open.push(() => new Promise((r) => { for (const s of sockets) s.destroy(); server.close(() => r()); }));
  return { port, teleports };
}

async function inspector(gamePort) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'inspector-opengame-'));
  const s = await startInspector({ dataDir: tmp, overridesDir: path.join(tmp, 'o'), inboxFile: path.join(tmp, 'inbox.jsonl'), gamePort });
  open.push(async () => { await s.close(); fs.rmSync(tmp, { recursive: true, force: true }); });
  return (body) => fetch(`http://localhost:${s.port}/api/inspector/open-in-game`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
}

describe('Open in game (P2-560)', () => {
  it('moves a game that is still loading (its hello 3 s late) instead of saying no game runs', async () => {
    const game = await fakeGame(3000);
    const post = await inspector(game.port);
    const res = await post({ x: 12.5, z: -40 });
    expect(res.message).toMatch(/The game is now/);
    expect(res.ok).toBe(true);
    expect(game.teleports).toEqual([[12.5, 0, -40]]);
  }, 30000);

  it('says at once that no game runs when nothing listens on the port', async () => {
    const post = await inspector(await freePort());
    const t0 = Date.now();
    const res = await post({ x: 1, z: 2 });
    expect(res.ok).toBe(false);
    expect(res.message).toMatch(/No game is running/);
    expect(Date.now() - t0).toBeLessThan(3000);
  }, 30000);
});

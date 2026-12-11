// The browser: headless Chrome or Chromium, driven over the DevTools protocol on a pipe (fd 3 and 4), no dependency.
// It is the third outside tool after ffmpeg and ffprobe, and only the overlay renderer starts it.
//   findBrowser()                  the binary: CUTROOM_BROWSER, else a headless shell or Chromium in the usual places
//   openBrowser({ W, H })          a page of W x H at scale 1 with a see-through background:
//                                  { load(html), evaluate(expr), shot(clip?) -> PNG Buffer with alpha, close() }
//   browserStarted()               how many browsers this process has started
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

let STARTED = 0;
export const browserStarted = () => STARTED;

const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };

/** The newest headless shell or Chromium in a Playwright browser cache, or null. */
function fromCache(base) {
  if (!fs.existsSync(base)) return null;
  const dirs = fs.readdirSync(base).sort().reverse();
  const shells = dirs.filter((d) => d.startsWith('chromium_headless_shell-'));
  const full = dirs.filter((d) => /^chromium-\d+$/.test(d));
  for (const d of shells) {
    for (const sub of ['chrome-headless-shell-mac-arm64', 'chrome-headless-shell-mac-x64', 'chrome-headless-shell-linux64', 'chrome-linux']) {
      const p = path.join(base, d, sub, 'chrome-headless-shell');
      if (isFile(p)) return p;
    }
  }
  for (const d of full) {
    for (const rel of ['chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-mac-arm64/Chromium.app/Contents/MacOS/Chromium', 'chrome-linux/chrome']) {
      const p = path.join(base, d, rel);
      if (isFile(p)) return p;
    }
  }
  return null;
}

/** The browser binary, or null when none is found. */
export function findBrowser() {
  if (process.env.CUTROOM_BROWSER) return process.env.CUTROOM_BROWSER;
  const home = os.homedir();
  for (const base of [process.env.PLAYWRIGHT_BROWSERS_PATH, path.join(home, 'Library', 'Caches', 'ms-playwright'), path.join(home, '.cache', 'ms-playwright')]) {
    const p = base && fromCache(base);
    if (p) return p;
  }
  for (const name of ['chrome-headless-shell', 'chromium', 'chromium-browser', 'google-chrome']) {
    const r = spawnSync('which', [name], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim()) return r.stdout.trim();
  }
  for (const p of ['/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']) if (isFile(p)) return p;
  return null;
}

/** Opens a browser with one page of W x H. Every call has a time limit; a page error rejects. */
export async function openBrowser({ W, H, timeoutMs = 30000 }) {
  const bin = findBrowser();
  if (!bin) throw new Error('browser: no headless Chrome or Chromium found (set CUTROOM_BROWSER, or run npx playwright install chromium)');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-browser-'));
  const args = ['--headless', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars',
    '--mute-audio', '--disable-extensions', '--disable-background-networking', '--force-color-profile=srgb', '--font-render-hinting=none',
    `--user-data-dir=${profile}`, 'about:blank'];
  const proc = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
  STARTED++;
  let stderr = '';
  proc.stderr.on('data', (d) => { stderr = (stderr + d).slice(-2000); });
  const waiting = new Map();
  let id = 0;
  let pending = Buffer.alloc(0);
  let dead = null;
  const fail = (e) => { dead = e; for (const [, w] of waiting) w.reject(e); waiting.clear(); };
  proc.on('error', (e) => fail(e.code === 'ENOENT' ? new Error(`browser: ${bin} not found`) : e));
  proc.on('exit', (code) => fail(new Error(`browser: exited (${code}) ${stderr.trim().split('\n').slice(-1)[0] || ''}`.trim())));
  proc.stdio[4].on('data', (d) => {
    pending = Buffer.concat([pending, d]);
    let i;
    while ((i = pending.indexOf(0)) >= 0) {
      const msg = JSON.parse(pending.subarray(0, i).toString('utf8'));
      pending = pending.subarray(i + 1);
      const w = msg.id && waiting.get(msg.id);
      if (!w) continue;
      waiting.delete(msg.id);
      clearTimeout(w.timer);
      if (msg.error) w.reject(new Error(`browser: ${w.method}: ${msg.error.message}`));
      else w.resolve(msg.result);
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    if (dead) { reject(dead); return; }
    const k = ++id;
    const timer = setTimeout(() => { waiting.delete(k); reject(new Error(`browser: ${method} took over ${timeoutMs} ms`)); }, timeoutMs);
    waiting.set(k, { resolve, reject, method, timer });
    proc.stdio[3].write(`${JSON.stringify({ id: k, method, params, ...(sessionId ? { sessionId } : {}) })}\0`);
  });

  const close = async () => {
    if (!dead) await send('Browser.close').catch(() => {});
    if (proc.exitCode === null) await new Promise((r) => { proc.once('exit', r); setTimeout(() => { proc.kill('SIGKILL'); r(); }, 3000); });
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  };

  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const page = (m, p) => send(m, p, sessionId);
    await page('Page.enable');
    await page('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    await page('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    const evaluate = async (expression) => {
      const r = await page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(`browser: page error: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
      return r.result.value;
    };
    const load = async (html) => {
      const file = path.join(profile, `page_${id}.html`);
      fs.writeFileSync(file, html);
      await page('Page.navigate', { url: `file://${file}` });
      await evaluate('new Promise((r) => (document.readyState === "complete" ? r() : addEventListener("load", () => r())))');
    };
    const shot = async (clip = { x: 0, y: 0, width: W, height: H }) => {
      const r = await page('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 }, captureBeyondViewport: false });
      return Buffer.from(r.data, 'base64');
    };
    return { bin, load, evaluate, shot, close };
  } catch (e) {
    await close();
    throw e;
  }
}

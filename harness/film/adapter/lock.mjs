// The heavy lock of the film adapter (P2X-009): one slot per shot, taken before the shot's game launches and given
// back after its plate is written, so a world or gameplay check can run between two shots. Never two slots (plain
// heavylock acquire takes one), and no capture while a window run holds the lock: the hold refuses before it waits
// and again after it got its slot. Every acquire and release is a line of the lock log (JSON lines), which the
// capture's plate records also carry.
// heavylock.acquire marks the process as a holder (KALESH_HEAVY_LOCK=1) for the rest of its life, so a second acquire
// in the same process would take nothing: the release here clears that mark again, unless the process was already a
// holder before (run under heavylock.mjs or verify.mjs), when the hold uses the parent's slot and logs `inherited`.
import fs from 'node:fs';
import path from 'node:path';
import { acquire, slotOwners } from '../../bin/heavylock.mjs';

/** A slot owner label of a window run: window.mjs, perfwindow.mjs or any run that holds every slot (exclusive). */
export const WINDOW_RE = /\bwindow\b|\(exclusive\)/i;

/** The owner record of a window run among the slot owners, or null. */
export function windowHolder(owners) {
  return (owners || []).find((o) => o && o.pid !== process.pid && WINDOW_RE.test(String(o.label || ''))) || null;
}

/**
 * A per-shot hold: hold(shot, label) resolves to a release function. opts: logFile (JSON lines, appended),
 * acquireFn, owners (() => slot owner records), env (process.env).
 */
export function shotLock({ logFile = null, acquireFn = acquire, owners = slotOwners, env = process.env } = {}) {
  const events = [];
  const write = (e) => {
    events.push(e);
    if (logFile) { fs.mkdirSync(path.dirname(logFile), { recursive: true }); fs.appendFileSync(logFile, `${JSON.stringify(e)}\n`); }
  };
  const refuseWindow = () => {
    const w = windowHolder(owners());
    if (w) throw new Error(`capture refused: a window run holds the heavy lock ("${w.label}", pid ${w.pid}); no capture runs during a window run`);
  };
  async function hold(shot, label = `film ${shot}`) {
    refuseWindow();
    const inherited = env.KALESH_HEAVY_LOCK === '1';
    const release = await acquireFn(label);
    try { refuseWindow(); } catch (e) { release(); if (!inherited) { delete env.KALESH_HEAVY_LOCK; delete env.KALESH_HEAVY_HOLDER; } throw e; }
    write({ at: new Date().toISOString(), shot, event: 'acquire', pid: process.pid, label, inherited });
    let done = false;
    return () => {
      if (done) return;
      done = true;
      release();
      if (!inherited) { delete env.KALESH_HEAVY_LOCK; delete env.KALESH_HEAVY_HOLDER; }
      write({ at: new Date().toISOString(), shot, event: 'release', pid: process.pid, label, inherited });
    };
  }
  hold.events = events;
  return hold;
}

/**
 * Checks a lock log: every shot has exactly one acquire followed by one release, and no two shots overlap (one slot at
 * a time). Returns {ok, shots: {id: {acquire, release}}, errors}.
 */
export function checkLockLog(events, shotIds = null) {
  const errors = [];
  const shots = {};
  let open = null;
  for (const e of events) {
    const s = (shots[e.shot] ||= { acquire: 0, release: 0 });
    if (e.event === 'acquire') {
      if (open !== null) errors.push(`${e.shot}: acquired while ${open} still held the lock`);
      s.acquire++;
      open = e.shot;
    } else if (e.event === 'release') {
      if (open !== e.shot) errors.push(`${e.shot}: released without holding`);
      s.release++;
      open = null;
    }
  }
  if (open !== null) errors.push(`${open}: never released`);
  for (const [id, s] of Object.entries(shots)) if (s.acquire !== 1 || s.release !== 1) errors.push(`${id}: ${s.acquire} acquire and ${s.release} release, want one pair`);
  for (const id of shotIds || []) if (!shots[id]) errors.push(`${id}: no lock hold`);
  return { ok: !errors.length, shots, errors };
}

/** The events of a lock log file (JSON lines); [] when there is none. */
export function readLockLog(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
}

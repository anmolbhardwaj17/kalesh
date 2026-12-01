// The Metal fence timeout under load (P2-759). Godot 4.7.2's Metal 3 driver waits at most 1000 ms for a GPU fence
// (RenderingDeviceDriverMetal::fence_wait -> FenceEvent::wait(1000)) and, in a debug build, prints
//   ERROR: timeout waiting for fence
//      at: wait (drivers/metal/rendering_device_driver_metal3.cpp:54)
// when the GPU has not finished the frame (or a transfer worker's upload) in that second. The engine ignores the
// return value and goes on. On disk (2026-11-11 to 2026-12-01, 514 Godot reports) it shows only in runs whose machine
// load was 14 or more, with a second game on the GPU: 9 of 83 such runs, 0 of 431 quieter ones, every script ok.
// So the line is a counted load warning, matched on that exact text and source line only, and only when the run was
// loaded (1 minute load over perfWindow.quietLoad, or another Godot process running). At a quiet load it stays an
// error: a game that holds the GPU for a second on its own is a real fault. verify.mjs reruns a run that logged it
// once (a frame past a fence timeout may reuse buffers the GPU still reads, so its shots are not trusted).
import { spawnSync } from 'node:child_process';
import path from 'node:path';

export const FENCE_TEXT = 'ERROR: timeout waiting for fence';
export const FENCE_AT = 'wait (drivers/metal/rendering_device_driver_metal3.cpp:54)';
const FENCE_FILE = 'drivers/metal/rendering_device_driver_metal3.cpp';

/** The fence timeout as an engine line: this exact text and this exact source line, nothing looser. */
export function isFenceLine(text, at) {
  return String(text || '').trim() === FENCE_TEXT && String(at || '').trim() === FENCE_AT;
}

/** The same timeout as the game Logger's error event (game/debug/debug_logger.gd): message, function, file and line. */
export function isFenceEvent(e) {
  const d = e?.data ?? e ?? {};
  return String(d.message ?? '') === 'timeout waiting for fence' && d.function === 'wait' && Number(d.line) === 54
    && String(d.file || '').replace(/\\/g, '/').endsWith(FENCE_FILE);
}

/** Other Godot processes on the machine (a second game on the GPU), not counting `selfPid`. */
export function otherGodots(selfPid = null, { ps = () => spawnSync('ps', ['-axo', 'pid=,comm='], { encoding: 'utf8' }).stdout || '' } = {}) {
  let n = 0;
  for (const row of String(ps()).split('\n')) {
    const m = row.trim().match(/^(\d+)\s+(.+)$/);
    if (!m || Number(m[1]) === Number(selfPid) || Number(m[1]) === process.pid) continue;
    if (/^godot/i.test(path.basename(m[2].trim()))) n++;
  }
  return n;
}

/**
 * Judges the fence timeouts a run logged (log.loadWarnings, filled by godotdriver.mjs logLine). Loaded run: they stay
 * counted warnings. Quiet run (load at or under quietLoad and no other Godot): they go back to log.errors.
 * Returns {count, loaded, load, others, line} or null when the run logged none.
 */
export function judgeFence(log, { loads = [], others = 0, quietLoad = 6 } = {}) {
  const list = log?.loadWarnings || [];
  if (!list.length) return null;
  const nums = loads.map(Number).filter((x) => Number.isFinite(x));
  const load = nums.length ? Math.max(...nums) : null;
  const loaded = (load != null && load > quietLoad) || others > 0;
  const why = `load ${load ?? '?'}${others ? `, ${others} other Godot process${others > 1 ? 'es' : ''}` : ''}`;
  if (!loaded) {
    for (const w of list) log.errors.push({ ...w, quiet: true });
    log.loadWarnings = [];
    return { count: list.length, loaded, load, others, line: `${list.length} Metal fence timeout(s) at a quiet ${why}: counted as errors` };
  }
  return { count: list.length, loaded, load, others, line: `${list.length} Metal fence timeout(s) under ${why}: a load warning (drivers/metal/rendering_device_driver_metal3.cpp:54)` };
}

// Benchmark board reference frames (P2-084): the owner's Watch Dogs 2 and GTA V frames of the shot list
// (harness/design/reference/games/SHOT_LIST.md). Each board view names the shot list numbers it is judged against
// (`gameRef.shot`); a frame is picked up as soon as its file is in the folder, named `<number>_<what>_<game>.<ext>`
// (`05_footpath_close_gta.png`, `16b_lane_cables_wd2.jpg`, `25_bazaar_hitman2.png`). The frames are local only
// (gitignored). A missing frame is never a blocker: the sheet and the critic brief say "waiting for the owner's frame".
// Pure: no file system access here (benchmark.mjs lists the folder and reads SHOT_LIST.md).

/** Game names by file suffix; any other suffix (hitman2, uncharted, sleeping_dogs) is kept as written. */
export const GAMES = { gta: 'GTA V', gtav: 'GTA V', gta5: 'GTA V', wd2: 'Watch Dogs 2', watchdogs2: 'Watch Dogs 2' };
export const FRAME_EXT = /\.(png|jpe?g|webp)$/i;
export const WAITING = "waiting for the owner's frame";

/** The numbered rows of SHOT_LIST.md: [{num, part, what, distance, light, where}]. A row is a table line whose first
 * cell is a shot number (01, 16b, 31). `part` is the letter of the `## Part X` heading above it; Part C (films, mood
 * only) is left out. */
export function parseShotList(md) {
  const rows = [];
  let part = null;
  for (const line of String(md || '').split('\n')) {
    const h = /^##\s+Part\s+([A-Z])\b/i.exec(line);
    if (h) { part = h[1].toUpperCase(); continue; }
    if (/^##\s/.test(line)) { part = null; continue; }
    const m = /^\|\s*(\d{2}[a-z]?)\s*\|(.*)\|\s*$/.exec(line);
    // Part C is the film board: mood only, never scored, so never a reference frame
    if (!m || !part || part === 'C') continue;
    const cells = m[2].split('|').map((c) => c.trim());
    // Parts A and D: what, distance, light, where. Part B: what, where, used for.
    rows.push(part === 'B'
      ? { num: m[1], part, what: cells[0] || '', distance: '', light: '', where: cells[1] || '' }
      : { num: m[1], part, what: cells[0] || '', distance: cells[1] || '', light: cells[2] || '', where: cells[3] || '' });
  }
  return rows;
}

/** One frame file name to {num, game, file}, or null when it does not follow the naming (`<num>_<what>_<game>.<ext>`). */
export function parseFrameName(name) {
  if (!FRAME_EXT.test(name)) return null;
  const base = name.replace(FRAME_EXT, '');
  const m = /^(\d{2}[a-z]?)_(?:.*_)?([a-z0-9]+)$/i.exec(base);
  if (!m) return null;
  const suffix = m[2].toLowerCase();
  return { num: m[1].toLowerCase(), game: GAMES[suffix] || suffix, file: name };
}

/** The frames on disk by shot number: {num: [{num, game, file}]} from a folder listing (file names). */
export function framesByShot(names) {
  const out = {};
  for (const n of names || []) {
    const f = parseFrameName(n);
    if (f) (out[f.num] ||= []).push(f);
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => a.file.localeCompare(b.file));
  return out;
}

/** The shot numbers a view is judged against (gameRef.shot: a string or a list), normalised. */
export const shotsOf = (view) => [].concat(view?.gameRef?.shot ?? []).map((s) => String(s).toLowerCase());

/**
 * The reference frames of one view: {shots, frames: [{num, game, file}], waiting: [nums with no frame on disk], status}.
 * Frames of the game the view names (gameRef.game) come first. status: 'on disk' when at least one frame is there,
 * else WAITING. Never an error: a view with no frame is judged on the game shot and the real photos alone.
 */
export function resolveGameRef(view, frames) {
  const shots = shotsOf(view);
  const want = view?.gameRef?.game || null;
  const found = [];
  const waiting = [];
  for (const s of shots) {
    const list = frames[s] || [];
    if (!list.length) waiting.push(s);
    found.push(...list);
  }
  found.sort((a, b) => (a.game === want ? 0 : 1) - (b.game === want ? 0 : 1));
  return { shots, frames: found, waiting, status: found.length ? 'on disk' : WAITING };
}

/** Problems of the views' shot numbers against the shot list: a view with no number, a number not on the list. */
export function checkShots(views, rows) {
  const nums = new Set(rows.map((r) => r.num));
  const bad = [];
  for (const v of views || []) {
    const s = shotsOf(v);
    if (!s.length) bad.push(`${v.id}: gameRef.shot names no shot list number (harness/design/reference/games/SHOT_LIST.md)`);
    for (const n of s) if (!nums.has(n)) bad.push(`${v.id}: shot ${n} is not on the shot list`);
  }
  return bad;
}

/** Per shot number: its row, the views that name it and the frames on disk; plus the totals. */
export function refsReport(views, rows, frames) {
  const byShot = rows.map((r) => ({ ...r, views: (views || []).filter((v) => shotsOf(v).includes(r.num)).map((v) => v.id), frames: (frames[r.num] || []).map((f) => f.file) }));
  const viewsWaiting = (views || []).filter((v) => resolveGameRef(v, frames).status === WAITING).map((v) => v.id);
  const stray = Object.keys(frames).filter((n) => !rows.some((r) => r.num === n)).flatMap((n) => frames[n].map((f) => f.file));
  return {
    shots: byShot,
    named: byShot.filter((s) => s.views.length).length,
    onDisk: byShot.filter((s) => s.frames.length).length,
    unused: byShot.filter((s) => !s.views.length).map((s) => s.num),
    viewsWaiting,
    stray,
  };
}

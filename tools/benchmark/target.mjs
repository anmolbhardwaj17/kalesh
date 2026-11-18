// The target board (P2-143, harness/design/BENCHMARK.md "Target board"): the single picture target per district, street
// type and light (day, dusk, night) in harness/data/target_board.json. Each light holds 2 or 3 Watch Dogs 2 or GTA V
// frames (judged for craft only, local and gitignored under harness/design/reference/games/), up to 3 dated real Delhi
// photos (judged for content, committed under harness/design/target/<zone>/) and later the approved frame of our own
// street (kind `ours`). The owner's own current photos of the place (kind `owner`, P2-146) are content like the dated
// photos, local and gitignored under harness/design/reference/owner/<area>/ (listed in OWNER_PHOTOS.md) with the date he
// gave; never copied into a tracked folder (the repo is public). A light
// holds 2 or more content frames (photo or owner), or 1 with a wanted line. The owner signs frames, not text: his click on the Board page or his words relayed by the
// orchestrator with the inbox message they came in; nothing else signs. Unsigned frames are the default target.
// The board critic (benchmark.mjs critic and sheet) and the look judge (judge.mjs) read their reference frames here.
// Pure: no file system access (callers pass what is on disk).

export const LIGHTS = ['day', 'dusk', 'night'];
/** What a frame of each kind is judged for (owner 2026-11-15: game frames for craft only, content from dated Delhi photos). */
export const KINDS = { game: 'craft', photo: 'content', owner: 'content', ours: 'craft and content' };
/** How many frames of each kind a light holds once it is filled. */
export const COUNTS = { game: [2, 3], photo: [0, 3], owner: [0, 8], ours: [0, 1] };
/** Content frames (photo and owner) a filled light holds: 2 or more, or 1 with a `wanted` line naming the missing photo
 * (P2-146: the golden street's content must show its own street, and dusk has one photo of it so far). */
export const CONTENT_MIN = 2;
export const GAMES = ['GTA V', 'Watch Dogs 2'];
/** Who may sign: the owner's click on the Board page, or his words relayed by the orchestrator (with the inbox id). */
export const SIGNERS = ['owner', 'orchestrator'];
export const UNSIGNED = 'default, not signed';
export const CHANGED = 'changed since it was signed, not signed';
/** Where each kind's file may live (repo-relative). */
export const FILE_RULES = {
  game: /^harness\/design\/reference\/games\/\d{2}[a-z]?_[a-z0-9-]+(?:_[a-z0-9-]+)*_(gta|wd2)\.(png|jpe?g|webp)$/i,
  photo: /^harness\/design\/target\/[\w-]+\/[\w.-]+\.(jpe?g|png|webp)$/i,
  owner: /^harness\/design\/reference\/owner\/[\w-]+\/[\w.-]+\.(jpe?g|png|webp)$/i,
  ours: /^(harness\/look_proof\/approved\/[\w.-]+\.png|harness\/design\/target\/[\w-]+\/[\w.-]+\.(jpe?g|png|webp))$/i,
};
const ID = /^[a-z0-9][a-z0-9_-]*$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The light of a board view's time: day and afternoon are day, golden and dusk are dusk, night is night; an hour from
 * 5.5 to 17 is day, 17 to 19.5 dusk, else night (the same split as the auto checks). null for anything else. */
export function lightOf(time) {
  const t = time ?? 'day';
  if (typeof t === 'number' && Number.isFinite(t)) return t >= 5.5 && t < 17 ? 'day' : t >= 17 && t < 19.5 ? 'dusk' : 'night';
  return { day: 'day', afternoon: 'day', golden: 'dusk', dusk: 'dusk', night: 'night' }[t] || null;
}

/** Every frame of the board with where it sits: [{entry, light, frame}]. */
export function allFrames(board) {
  const out = [];
  for (const e of board?.districts || []) for (const l of LIGHTS) for (const f of e.lights?.[l]?.frames || []) out.push({ entry: e, light: l, frame: f });
  return out;
}

/** Normalised words for the relay check: lower case, quotes and punctuation dropped, spaces collapsed. */
const norm = (s) => String(s || '').toLowerCase().replace(/[‘’“”"'`.,!?;:()]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * The status of one frame: 'signed' (with the sign), 'changed' (signed, but the file on disk is no longer the one he
 * signed: its sha256 differs), or 'default' (never signed). sha: the file's sha256 now, or null when it is not on this
 * machine (a sign then stands: it cannot be checked here).
 */
export function frameStatus(frame, sha = null) {
  const s = frame?.signed;
  if (!s) return { status: 'default', text: UNSIGNED };
  if (s.sha256 && sha && s.sha256 !== sha) return { status: 'changed', text: CHANGED };
  return { status: 'signed', text: `signed by the owner ${s.date}${s.by === 'orchestrator' ? ' (his words, relayed)' : ''}` };
}

/**
 * Problems of the board, each one line. exists(file) answers whether a repo-relative file is on this machine (game frames
 * are local: pass a check that also looks in the main checkout); without it files are not checked. A light that is
 * `open` (a reason in words) may be empty; a filled light needs 2 or 3 game frames and 2 or more
 * content frames (photo or owner), or 1 with a `wanted` line.
 */
export function checkBoard(board, { exists = null, zones = null } = {}) {
  const out = [];
  if (!board || !Array.isArray(board.districts) || !board.districts.length) return ['target_board.json has no districts list'];
  const ids = new Set();
  const entryIds = new Set();
  for (const e of board.districts) {
    const at = `entry ${e?.id || '?'}`;
    if (!ID.test(String(e?.id || ''))) out.push(`${at}: id must be lower case letters, digits, _ or -`);
    else if (entryIds.has(e.id)) out.push(`${at}: listed twice`);
    entryIds.add(e?.id);
    if (!/^[A-Z]{2}$/.test(String(e?.district || ''))) out.push(`${at}: district must be the two letter district code (PD, CP, ...)`);
    if (!String(e?.street || '').trim()) out.push(`${at}: street (the street type in words) is empty`);
    if (!Array.isArray(e?.zones) || !e.zones.length) out.push(`${at}: zones lists no zone`);
    else if (zones) for (const z of e.zones) {
      const zone = zones.find((x) => x.id === z);
      if (!zone) out.push(`${at}: zone ${z} is not in harness/data/zones.json`);
      else if (zone.district !== e.district) out.push(`${at}: zone ${z} is in district ${zone.district}, not ${e.district}`);
    }
    if (e?.areas !== undefined && !Array.isArray(e.areas)) out.push(`${at}: areas must be a list of area ids`);
    for (const l of Object.keys(e?.lights || {})) if (!LIGHTS.includes(l)) out.push(`${at}: light ${l} is not one of ${LIGHTS.join(', ')}`);
    for (const l of LIGHTS) {
      const L = e?.lights?.[l];
      if (!L) { out.push(`${at}: no ${l} light`); continue; }
      const frames = Array.isArray(L.frames) ? L.frames : [];
      if (!frames.length && !String(L.open || '').trim()) { out.push(`${at} ${l}: no frames and no open reason`); continue; }
      if (!frames.length) continue;
      for (const [kind, [lo, hi]] of Object.entries(COUNTS)) {
        const n = frames.filter((f) => f.kind === kind).length;
        if (n < lo || n > hi) out.push(`${at} ${l}: ${n} ${kind} frames, wants ${lo} to ${hi}`);
      }
      const content = frames.filter((f) => f.kind === 'photo' || f.kind === 'owner').length;
      if (content < 1) out.push(`${at} ${l}: no content frame (a dated photo or an owner photo)`);
      else if (content < CONTENT_MIN && !String(L.wanted || '').trim()) out.push(`${at} ${l}: ${content} content frame; ${CONTENT_MIN} or more, or a wanted line naming the missing photo`);
      // a frame meant for one view only (view: <name>, the view down the Chowk) is one per light per view
      const views = {};
      for (const f of frames) if (f.view) views[f.view] = (views[f.view] || 0) + 1;
      for (const [v, n] of Object.entries(views)) if (n > 1) out.push(`${at} ${l}: ${n} frames for the view ${v}, at most 1`);
      for (const f of frames) out.push(...frameProblems(f, `${at} ${l}`, ids, exists));
    }
  }
  return out;
}

function frameProblems(f, at, ids, exists) {
  const out = [];
  const id = String(f?.id || '');
  const here = `${at} frame ${id || '?'}`;
  if (!ID.test(id)) out.push(`${here}: id must be lower case letters, digits, _ or -`);
  else if (ids.has(id)) out.push(`${here}: frame id used twice`);
  ids.add(id);
  if (!KINDS[f?.kind]) { out.push(`${here}: kind must be ${Object.keys(KINDS).join(', ')}`); return out; }
  if (!FILE_RULES[f.kind].test(String(f.file || ''))) out.push(`${here}: file ${JSON.stringify(f.file ?? null)} is not where a ${f.kind} frame lives`);
  else if (exists && !exists(f.file)) out.push(`${here}: ${f.file} is not on this machine`);
  if (!String(f.why || '').trim()) out.push(`${here}: the why line is empty`);
  if (f.kind === 'game') {
    if (!GAMES.includes(f.game)) out.push(`${here}: game must be ${GAMES.join(' or ')}`);
    if (!/^\d{2}[a-z]?$/.test(String(f.shot || ''))) out.push(`${here}: shot must be the shot list number (SHOT_LIST.md)`);
    else if (!String(f.file || '').split('/').pop().startsWith(`${f.shot}_`)) out.push(`${here}: file does not carry shot ${f.shot}`);
  }
  if (f.kind === 'photo') {
    if (!/^\d{4}-\d{2}(-\d{2})?$/.test(String(f.date || ''))) out.push(`${here}: a photo needs its date (YYYY-MM or YYYY-MM-DD)`);
    if (!/^https?:\/\//.test(String(f.source || ''))) out.push(`${here}: a photo needs its source page (http URL)`);
    if (!String(f.author || '').trim() || !String(f.lic || '').trim()) out.push(`${here}: a photo needs its author and licence`);
  }
  if (f.kind === 'owner') {
    if (!/^\d{4}-\d{2}(-\d{2})?$/.test(String(f.date || ''))) out.push(`${here}: an owner photo needs its date (the date he gave or the capture month: YYYY-MM or YYYY-MM-DD)`);
    if (f.by !== 'owner') out.push(`${here}: an owner photo is by: owner (his upload), not ${f.by ?? 'nobody'}`);
  }
  if (f.view != null && !ID.test(String(f.view))) out.push(`${here}: view must be a view name (lower case letters, digits, _ or -)`);
  if (f.signed != null) {
    const s = f.signed;
    if (!String(s.words || '').trim()) out.push(`${here}: a sign without the owner's words`);
    if (!DAY.test(String(s.date || ''))) out.push(`${here}: a sign needs its date (YYYY-MM-DD)`);
    if (!SIGNERS.includes(s.by)) out.push(`${here}: signed by ${s.by ?? 'nobody'}: only the owner's click or his relayed words sign`);
    if (s.by === 'orchestrator' && !String(s.inbox || '').trim()) out.push(`${here}: a relayed sign names the inbox message of his words`);
  }
  return out;
}

/**
 * Signs one frame. Returns {board, frame, sign}: a new board (the input is not changed) with the frame's `signed` set and
 * any earlier sign moved to its `history`. Throws an Error with the reason when the sign is refused:
 * an unknown frame, empty words, a signer that is not the owner's click or the orchestrator, a relay without the inbox
 * message or whose message does not hold the words, a bad date, or a frame file that is not on this machine (sha null:
 * the owner signs what he sees).
 * o: {words, by, date (YYYY-MM-DD), sha (the file's sha256 now), inbox (message id, relays), messages (the inbox lines)}.
 */
export function signFrame(board, frameId, o = {}) {
  const words = String(o.words || '').trim();
  if (!SIGNERS.includes(o.by)) throw new Error(`refused: ${o.by || 'nobody'} cannot sign; only the owner's click on the Board page or his words relayed by the orchestrator sign a frame`);
  if (!words) throw new Error('refused: a sign needs the owner\'s words');
  if (words.length > 2000) throw new Error('refused: the words are over 2000 characters');
  if (!DAY.test(String(o.date || ''))) throw new Error(`refused: date ${o.date ?? '(none)'} is not YYYY-MM-DD`);
  const next = JSON.parse(JSON.stringify(board));
  const hit = allFrames(next).find((x) => x.frame.id === frameId);
  if (!hit) throw new Error(`refused: no frame ${frameId} on the target board`);
  if (!o.sha) throw new Error(`refused: ${hit.frame.file} is not on this machine; the owner signs a frame he can see`);
  const sign = { words, date: o.date, by: o.by, sha256: o.sha };
  if (o.by === 'orchestrator') {
    const id = String(o.inbox || '').trim();
    if (!id) throw new Error('refused: a relayed sign names the inbox message his words came in (--inbox <id>)');
    const msg = (o.messages || []).find((m) => m.id === id);
    if (!msg) throw new Error(`refused: no inbox message ${id}`);
    if (!norm(msg.text).includes(norm(words))) throw new Error(`refused: inbox message ${id} does not hold the words "${words.slice(0, 80)}"; relay his words as he wrote them`);
    sign.inbox = id;
  }
  const f = hit.frame;
  if (f.signed) f.history = [...(f.history || []), f.signed];
  f.signed = sign;
  return { board: next, frame: f, entry: hit.entry.id, light: hit.light, sign };
}

/** The entries that hold a zone (by its id in `zones`). */
export const entriesOfZone = (board, zoneId) => (board?.districts || []).filter((e) => (e.zones || []).includes(zoneId));
/** The entries a board view falls in: its area in the entry's `areas`. */
export const entriesOfArea = (board, area) => (area ? (board?.districts || []).filter((e) => (e.areas || []).includes(area)) : []);

/**
 * The target of one light of some entries: {light, entries, game: [frame], photo: [frame], owner: [frame], ours: [frame]}, each frame
 * with its entry, light, status and status text. shaOf(file) gives the file's sha256 now (or null).
 */
export function targetOf(entries, light, shaOf = () => null) {
  const out = { light, entries: entries.map((e) => e.id), game: [], photo: [], owner: [], ours: [] };
  for (const e of entries) for (const f of e.lights?.[light]?.frames || []) {
    const st = frameStatus(f, shaOf(f.file));
    (out[f.kind] ||= []).push({ ...f, entry: e.id, light, judgedFor: KINDS[f.kind], status: st.status, statusText: st.text });
  }
  return out;
}

/**
 * The reference frames of one board view from the target board, in the shape of refs.mjs resolveGameRef's frames
 * ({num, game, file, path, target}), signed frames first; [] when the view's area and light have no entry.
 * exists(file) filters to frames on this machine.
 */
export function viewTargetFrames(view, board, { exists = () => true, shaOf = () => null } = {}) {
  const light = lightOf(view?.time);
  const entries = entriesOfArea(board, view?.area);
  if (!light || !entries.length) return [];
  const t = targetOf(entries, light, shaOf);
  return t.game.filter((f) => exists(f.file))
    .sort((a, b) => (a.status === 'signed' ? 0 : 1) - (b.status === 'signed' ? 0 : 1))
    .map((f) => ({ num: f.shot, game: f.game, file: f.file.split('/').pop(), path: f.file, target: { id: f.id, entry: f.entry, light, status: f.status, text: f.statusText } }));
}

/** The page data of the target board: entries with lights and frames, each frame with its status and image URL. */
export function boardPage(board, { shaOf = () => null, exists = () => true } = {}) {
  const districts = (board?.districts || []).map((e) => ({
    id: e.id, district: e.district, name: e.name || null, street: e.street, zones: e.zones || [], areas: e.areas || [], note: e.note || null,
    lights: LIGHTS.map((l) => {
      const L = e.lights?.[l] || {};
      return {
        light: l, open: L.open || null, wanted: L.wanted || null,
        frames: (L.frames || []).map((f) => {
          const st = frameStatus(f, shaOf(f.file));
          return { id: f.id, kind: f.kind, judgedFor: KINDS[f.kind], file: f.file, onDisk: exists(f.file), src: `/tfile/${encodeURIComponent(f.id)}`, game: f.game || null, shot: f.shot || null, title: f.title || null, date: f.date || null, author: f.author || null, lic: f.lic || null, source: f.source || null, view: f.view || null, why: f.why || '', status: st.status, statusText: st.text, signed: f.signed || null };
        }),
      };
    }),
  }));
  const frames = districts.flatMap((d) => d.lights.flatMap((l) => l.frames));
  return { districts, counts: { frames: frames.length, signed: frames.filter((f) => f.status === 'signed').length, missing: frames.filter((f) => !f.onDisk).length } };
}

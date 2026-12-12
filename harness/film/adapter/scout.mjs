// The reel scout with numbers (P2-489, harness/design/REELS.md step 3; P2X-009: the Kalesh adapter's scout(), CLI film.mjs scout).
// A scout stands every shot's camera at each of its keys in the running game (the reel rig's `scout`, game/debug/
// reel_scout.gd over game/cine/framing.gd), in 9:16 and 16:9, and writes a JPEG per key and shape, scout.json with the
// framing numbers (the subject's height and margins, the horizon tilt, the moving agents in view, the world edge and
// blockout zones in view) and scout_sheet.jpg with the numbers printed under each still (under 1600 px wide).
// No plates are rendered: one launch per light (shots with the same game args share it), one stage per shot.
// lintPlan (gate G1, the scout part) refuses a plan with no scout or a scout older than the plan's last camera edit:
// scout.json keeps the plan's camera hash (cameraHash: every field that moves the camera) and its time.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { launchGame } from '../../bin/godotclient.mjs';
import { shotLock } from './lock.mjs';
import { validateStoryboard, shotGameArgs, isStill } from './reel_lib.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** The two shapes of a scout: vertical 9:16 (Reels, Shorts) and landscape 16:9 (Twitter), at delivery size. */
export const SHAPES = { vertical: [1080, 1920], landscape: [1920, 1080] };
/** A time of an old edit.json layer: seconds, or "b<beat>" on its bpm grid from offset_s (kept from the retired motion engine). */
export function toSec(edit, v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    const m = v.trim().match(/^b(-?\d+(?:\.\d+)?)$/);
    if (m) return Number(edit.offset_s || 0) + Number(m[1]) * (60 / Number(edit.bpm || 120));
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  throw new Error(`not a time: ${JSON.stringify(v)} (seconds or "b<beat>")`);
}

/** The fields of a shot that move the camera or change what it films: a change to any makes the scout stale. */
const CAMERA_FIELDS = ['keys', 'ease', 'speed', 'shake', 'lens', 'dolly_zoom', 'motion', 'near', 'far', 'subject', 'ground_rel', 'stage', 'time_of_day', 'hour'];

/** The subject kinds a shot may name (`subject` {kind, id}); a place has no node, so the scout measures no box. */
export const SUBJECT_KINDS = ['landmark', 'building', 'vehicle', 'person', 'place'];

/**
 * What the cut shows of each plate (P2-682): {shot id: [{layer, in, out}]} in shot seconds, from the edit's plate layers
 * (a plate plays at 1x from its `start_s`, so it shows [start_s, start_s + to - from]). Null edit: {}.
 */
export function cutSpans(sb, edit) {
  const out = {};
  if (!edit) return out;
  for (const L of edit.layers || []) {
    if (L.type !== 'plate') continue;
    const shot = edit.plates?.[L.plate]?.shot || L.plate;
    if (!(sb?.shots || []).some((s) => s.id === shot)) continue;
    const a = Number(L.start_s || 0);
    const len = toSec(edit, L.to) - toSec(edit, L.from);
    (out[shot] ||= []).push({ layer: L.id || L.plate, in: round3(a), out: round3(a + len) });
  }
  return out;
}
const round3 = (v) => Math.round(v * 1000) / 1000;

/**
 * The keys a scout visits per game shot: [{shot, keys: [{label, t}]}] (stills have no camera): every camera key k<i>,
 * and with an edit the first and last frame the cut shows of the shot (`in`, `out`; a cut point on a key is that key).
 */
export function scoutKeys(sb, only = null, edit = null) {
  const spans = cutSpans(sb, edit);
  return (sb?.shots || []).filter((s) => !isStill(s) && (!only || only.has(s.id))).map((s) => {
    const keys = (s.keys || []).map((k, i) => ({ label: `k${i}`, t: Number(k?.t) || 0 }));
    const span = spans[s.id]?.[0];
    if (span) {
      const last = 1 / 60;
      for (const [label, t] of [['in', span.in], ['out', Math.max(span.in, span.out - last)]]) {
        if (!keys.some((k) => Math.abs(k.t - t) < 1e-3)) keys.push({ label, t: round3(t) });
      }
    }
    return { shot: s.id, keys };
  });
}

/** A stable hash of every camera field of every shot (key order and whitespace do not count). */
export function cameraHash(sb) {
  const canon = (v) => Array.isArray(v) ? v.map(canon)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v;
  const cam = (sb?.shots || []).map((s) => ({ id: s.id, ...Object.fromEntries(CAMERA_FIELDS.filter((f) => s[f] !== undefined).map((f) => [f, canon(s[f])])) }));
  return crypto.createHash('sha1').update(JSON.stringify(cam)).digest('hex').slice(0, 16);
}

/**
 * Gate G1, the scout part: the refusals of a plan against its scout (an empty list passes). `scout` is the parsed
 * scout.json or null. A plan's `camera_edited_at` (ISO time, written by whoever edits a camera) newer than the scout,
 * or a camera hash that differs from the scout's, makes the scout stale. Every game shot's keys must be in the scout
 * in both shapes.
 */
export function lintPlan(sb, scout) {
  const out = [];
  if (!scout) return ['no scout: run film.mjs scout before the plan is fixed (REELS.md step 3)'];
  const hash = cameraHash(sb);
  if (scout.cameraHash !== hash) out.push(`stale scout: the plan's cameras changed since the scout (hash ${scout.cameraHash || 'none'}, plan ${hash}); scout again`);
  const edited = sb?.camera_edited_at ? Date.parse(sb.camera_edited_at) : NaN;
  const at = Date.parse(scout.at || '');
  if (Number.isFinite(edited) && !(at >= edited)) out.push(`stale scout: scouted ${scout.at || 'at an unknown time'}, the cameras were edited ${sb.camera_edited_at}`);
  for (const s of (sb?.shots || []).filter((x) => !isStill(x))) {
    const sub = s.subject;
    if (!sub || typeof sub !== 'object' || !String(sub.id || '').trim()) out.push(`shot ${s.id} names no subject: give it subject {kind, id} (${SUBJECT_KINDS.join(', ')})`);
    else if (!SUBJECT_KINDS.includes(sub.kind || 'landmark')) out.push(`shot ${s.id}: subject kind ${sub.kind} is not one of ${SUBJECT_KINDS.join(', ')}`);
  }
  if (!out.length) {
    for (const st of scout.stills || []) {
      if (st.named && st.named.kind !== 'place' && st.named.by === 'shot' && !st.named.found) {
        out.push(`scout found no ${st.named.kind} ${st.named.id} for ${st.shot} ${st.label} ${st.shape}: check the subject id`);
      }
    }
    const have = new Set((scout.stills || []).map((s) => `${s.shot}/${s.label}/${s.shape}`));
    for (const g of scoutKeys(sb)) {
      for (const k of g.keys) {
        for (const shape of Object.keys(SHAPES)) {
          if (!have.has(`${g.shot}/${k.label}/${shape}`)) out.push(`scout misses ${g.shot} ${k.label} in ${shape}: scout every key in both shapes`);
        }
      }
    }
  }
  return out;
}

/** World tile size (game/geo/world_frame.gd TILE) and the cell the zone rings are read at. */
const TILE_M = 250;
const CELL_M = 25;

function inRings(rings, x, z) {
  let inside = false;
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, zi] = r[i];
      const [xj, zj] = r[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
  }
  return inside;
}

/**
 * The world tiles a zone covers (P2-682): {tile id: share 0..1} for rings in bake metres (origin India Gate, the frame
 * of harness/data/areas/zone_map.json) placed by the tile index `offset` [x, z] (world = bake + offset, world_frame.gd),
 * read on a CELL_M grid (even-odd, so a hole ring is a hole).
 */
export function zoneWorldTiles(rings, offset = [0, 0]) {
  const pts = rings.flat();
  if (!pts.length) return {};
  const [ox, oz] = offset;
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[1]);
  const out = {};
  const per = (TILE_M / CELL_M) ** 2;
  for (let x = Math.floor(Math.min(...xs) / CELL_M) * CELL_M + CELL_M / 2; x < Math.max(...xs); x += CELL_M) {
    for (let z = Math.floor(Math.min(...zs) / CELL_M) * CELL_M + CELL_M / 2; z < Math.max(...zs); z += CELL_M) {
      if (!inRings(rings, x, z)) continue;
      const id = `${Math.floor((x + ox) / TILE_M)}_${Math.floor((z + oz) / TILE_M)}`;
      out[id] = (out[id] || 0) + 1 / per;
    }
  }
  return out;
}

/**
 * Blockout regions for the scout (P2-682): [{zone, box [x0, z0, x1, z1], rings}] in world metres, one per block ring set
 * of the zone map whose zone is not final; the game tests each ground point of a still against them (even-odd, like
 * inRings). The zone map's rings are in bake metres (origin India Gate); world = bake + the tile index offset.
 */
export function blockoutRegions(zoneData, { zoneMap = null, offset = [0, 0] } = {}) {
  const state = new Map((zoneData?.zones || []).map((z) => [z.id, z.state]));
  const [ox, oz] = offset;
  const out = [];
  for (const z of zoneMap?.zones || []) {
    if (!z.block || state.get(z.block) === 'final' || (zoneData && !state.has(z.block))) continue;
    const rings = (z.rings || []).map((r) => r.map(([x, y]) => [Math.round((x + ox) * 10) / 10, Math.round((y + oz) * 10) / 10]));
    const pts = rings.flat();
    if (!pts.length) continue;
    const xs = pts.map((p) => p[0]);
    const zs = pts.map((p) => p[1]);
    out.push({ zone: z.block, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], rings });
  }
  return out;
}

/** The blockout zone at a world point of blockoutRegions, or null. */
export function zoneAt(regions, x, z) {
  for (const r of regions) {
    if (x < r.box[0] || x > r.box[2] || z < r.box[1] || z > r.box[3]) continue;
    if (inRings(r.rings, x, z)) return r.zone;
  }
  return null;
}

/**
 * Blockout tiles for the scout: {world tile id: zone id} for every zone still in blockout, on the world grid of the
 * game (the bent map as baked). zoneMap (harness/data/areas/zone_map.json) gives each block's rings; a tile goes to
 * the block covering most of it, when that is at least `minShare`. Without a zone map the block sheet tile ids of
 * zones.json are read (they are in the India Gate frame: placed by `offset`, every world tile a block tile overlaps).
 */
export function blockoutTiles(zoneData, { zoneMap = null, offset = [0, 0], minShare = 0.25 } = {}) {
  const out = {};
  const state = new Map((zoneData?.zones || []).map((z) => [z.id, z.state]));
  if (zoneMap?.zones?.length) {
    const byBlock = {};
    for (const z of zoneMap.zones) {
      if (!z.block || state.get(z.block) === 'final' || (zoneData && !state.has(z.block))) continue;
      for (const [t, sh] of Object.entries(zoneWorldTiles(z.rings || [], offset))) {
        (byBlock[t] ||= {})[z.block] = (byBlock[t][z.block] || 0) + sh;
      }
    }
    for (const [t, by] of Object.entries(byBlock)) {
      const [best, sh] = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
      if (sh >= minShare - 1e-9) out[t] = best;
    }
    return out;
  }
  const [ox, oz] = offset;
  for (const z of zoneData?.zones || []) {
    if (z.state === 'final') continue;
    for (const t of z.tiles || []) {
      const [tx, tz] = t.split('_').map(Number);
      if (!ox && !oz) { out[t] = z.id; continue; }
      for (let x = Math.floor((tx * TILE_M + ox) / TILE_M); x * TILE_M < (tx + 1) * TILE_M + ox; x++) {
        for (let y = Math.floor((tz * TILE_M + oz) / TILE_M); y * TILE_M < (tz + 1) * TILE_M + oz; y++) out[`${x}_${y}`] ||= z.id;
      }
    }
  }
  return out;
}

/** The lines printed under a still: subject size and margins, tilt, movers, edge. */
export function stillLines(s) {
  const sub = s.subject;
  const m = sub?.margins || {};
  const r = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? '-' : Number(v).toFixed(0));
  const nm = s.named;
  const guess = nm && nm.by !== 'shot' ? ' (guess)' : '';
  const a = sub ? (sub.inFrame ? `${sub.node.replace(/^LM_/, '')} ${Number(sub.fullHeightPct).toFixed(1)}% h${sub.cut ? ' CUT' : ''}${guess}` : `${sub.node.replace(/^LM_/, '')} out of frame`)
    : nm?.kind === 'place' ? `place ${nm.id}` : nm?.id ? `${nm.kind} ${nm.id} NOT FOUND` : 'no subject';
  const b = sub?.inFrame ? `margins L${r(m.left)} R${r(m.right)} T${r(m.top)} B${r(m.bottom)}` : '';
  const tilt = s.tiltDeg === null || s.tiltDeg === undefined ? 'top view' : `tilt ${Number(s.tiltDeg).toFixed(1)}°`;
  const mv = s.movers || {};
  const c = `${tilt}  movers ${mv.movers ?? 0} (${mv.rolling ?? 0} veh, ${mv.walking ?? 0} walk)`;
  const e = s.edge || {};
  const d = `edge ${e.worldEdge ? `YES ${e.edgeRays}/${e.groundRays}` : 'no'}  blockout ${e.blockout ? (e.blockoutZones || []).join(',') : 'no'}`;
  const st = s.settle?.diff;
  const f = st ? `settle ${s.settle.frames}f  recheck ${Number(st.changedPct).toFixed(1)}% px${Number(st.changedPct) > SETTLE_MAX_PCT ? ' MOVED' : ''}` : '';
  return [`${s.shot} ${s.label} ${s.shape === 'landscape' ? '16:9' : '9:16'}${s.t !== undefined && /^(in|out)$/.test(s.label) ? ` @${Number(s.t).toFixed(2)}s` : ''}`, a, b, c, d, f].filter(Boolean);
}

/**
 * The settle check fails when the first still of a shape and its recheck differ in more than this share of pixels
 * (box-averaged to 24 px wide, framing.gd image_diff): tree and shadow sway reads up to 2 %, a still missing its near
 * props 17 % (P2-682, pd01_market_fp_n).
 */
export const SETTLE_MAX_PCT = 5.0;

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** scout_sheet.jpg: per key a 9:16 and a 16:9 still side by side, the numbers under each; at most 1584 px wide. */
export async function scoutSheet(stills, file) {
  const cell = { vertical: [171, 304], landscape: [540, 304] };
  const textH = 132;
  const pairs = [];
  const byKey = new Map();
  for (const s of stills) {
    const k = `${s.shot}/${s.label}`;
    if (!byKey.has(k)) { byKey.set(k, {}); pairs.push(k); }
    byKey.get(k)[s.shape] = s;
  }
  const pairW = cell.vertical[0] + cell.landscape[0] + 12;
  const cols = 2;
  const rowH = cell.vertical[1] + textH + 10;
  const comp = [];
  for (const [i, k] of pairs.entries()) {
    const x0 = (i % cols) * (pairW + 12);
    const y0 = Math.floor(i / cols) * rowH;
    let x = x0;
    for (const shape of ['vertical', 'landscape']) {
      const s = byKey.get(k)[shape];
      const [w, h] = cell[shape];
      if (s?.file && fs.existsSync(s.file)) comp.push({ input: await sharp(s.file).resize(w, h).toBuffer(), left: x, top: y0 });
      // a 9:16 cell is narrow: its long lines break at their double spaces
      const lines = (s ? stillLines(s) : [`${k} ${shape}: no still`]).flatMap((l) => (shape === 'vertical' ? l.split('  ') : [l]));
      const tw = shape === 'vertical' ? Math.max(w, 171) : w;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${textH}"><rect width="100%" height="100%" fill="#16181c"/>${lines.map((l, j) => `<text x="3" y="${shape === 'vertical' ? 13 + j * 13 : 15 + j * 17}" font-family="Menlo, monospace" font-size="${shape === 'vertical' ? 10 : 13}" fill="${j === 0 ? '#ffd27a' : /YES|CUT|out of frame|MOVED|NOT FOUND|guess/.test(l) ? '#ff8a7a' : '#e8e8e8'}">${esc(l)}</text>`).join('')}</svg>`;
      comp.push({ input: Buffer.from(svg), left: x, top: y0 + h + 2 });
      x += w + 12;
    }
  }
  const rows = Math.max(1, Math.ceil(pairs.length / cols));
  const width = cols * (pairW + 12) - 12;
  await sharp({ create: { width, height: rows * rowH, channels: 3, background: '#0b0c0e' } }).composite(comp).jpeg({ quality: 86 }).toFile(file);
  return { file, width, height: rows * rowH };
}

/**
 * Scouts a storyboard: opts sb, outDir, shapes (names of SHAPES, default both), only (Set of shot ids), life
 * ('on' | 'off' | null: null leaves the game's default, traffic from the shot's own `traffic`), zones (zones.json),
 * zoneMap (harness/data/areas/zone_map.json) and offset (the tile index offset) for the blockout tiles, edit (an
 * edit.json: adds the cut's in and out frames of each shot), warmFrames (the first still's warm-up, 0 the old 4
 * frames), hold (lock.mjs shotLock), log. Writes outDir/scout.json and outDir/scout_sheet.jpg; returns {scout, file,
 * sheet, wallS}. Holds one heavy lock slot for the scout (P2X-009: lock.mjs, so the process can take it again after).
 */
export async function runScout({ sb, outDir, shapes = ['vertical', 'landscape'], only = null, life = null, zones = null, zoneMap = null, offset = [0, 0], edit = null, warmFrames = 30, hold = null, log = () => {} }) {
  const v = validateStoryboard(sb);
  if (v.errors.length) throw new Error(`storyboard:\n  ${v.errors.join('\n  ')}`);
  const groups = scoutKeys(sb, only, edit);
  if (!groups.length) throw new Error('no game shot to scout (stills have no camera keys)');
  fs.mkdirSync(outDir, { recursive: true });
  const sizes = shapes.map((s) => SHAPES[s]);
  const blockout = zoneMap ? blockoutRegions(zones, { zoneMap, offset }) : blockoutTiles(zones, { offset });
  const lifeArgs = life === 'on' ? ['--traffic=on', '--people=on'] : life === 'off' ? ['--traffic=off', '--people=off'] : [];
  // shots that launch with the same game args share one game
  const launches = new Map();
  for (const g of groups) {
    const shot = sb.shots.find((s) => s.id === g.shot);
    const args = [...shotGameArgs(shot), ...lifeArgs];
    const key = args.join(' ');
    if (!launches.has(key)) launches.set(key, { args, shots: [] });
    launches.get(key).shots.push({ shot, keys: g.keys });
  }
  const release = await (hold || shotLock())('scout', `film scout ${sb.date || path.basename(outDir)}`);
  const t0 = Date.now();
  const stills = [];
  const notes = [];
  try {
    for (const { args, shots } of launches.values()) {
      log(`launch ${args.join(' ')} for ${shots.map((s) => s.shot.id).join(', ')}`);
      const run = await launchGame({ resolution: '540x960', quitAfter: 400000, extra: args });
      const c = run.client;
      try {
        await c.waitSnapshot((sn) => sn.ready, { timeoutMs: 180000 });
        for (const { shot, keys } of shots) {
          const s = { ...shot };
          if (life === 'off') s.traffic = null;
          const st = await c.callLong(600000, 'reel', 'stage', { shot: s, size: sizes[0] });
          log(`  ${shot.id}: staged in ${st.loadMs} ms (${st.tiles ?? 0} tiles)`);
          const r = await c.callLong(600000, 'reel', 'scout', {
            keys, sizes, dir: path.resolve(outDir), blockout, warm_frames: warmFrames,
            life: life === 'on' && !notes.some((n) => n.lifeWoke) ? { wake_s: 25, fill_s: 15 } : null,
          });
          if (r.life && Object.keys(r.life).length) { notes.push({ shot: shot.id, lifeWoke: true, ...r.life }); log(`  life: ${JSON.stringify(r.life)}`); }
          for (const x of r.stills) {
            const row = { shot: shot.id, ...x, file: x.file ? path.relative(ROOT, x.file) : '' };
            stills.push(row);
            log(`    ${stillLines({ ...row }).join(' | ')}`);
          }
        }
        await c.call('quit');
      } catch (e) {
        try { run.proc.kill(); } catch { /* gone */ }
        const tail = run.log.filter((l) => l.trim()).slice(-12).join('\n    ');
        throw new Error(`${e.message}${tail ? `\n  game log (last lines):\n    ${tail}` : ''}`);
      }
      const gone = await Promise.race([run.exited.then(() => true), new Promise((r) => setTimeout(() => r(false), 20000))]);
      if (!gone) { try { run.proc.kill('SIGKILL'); } catch { /* gone */ } await run.exited; }
      const errs = run.log.filter((l) => /^\s*(ERROR|SCRIPT ERROR)/.test(l));
      if (errs.length) notes.push({ engineErrors: errs.slice(0, 5) });
    }
  } finally {
    release();
  }
  const wallS = (Date.now() - t0) / 1000;
  const moved = stills.filter((s) => Number(s.settle?.diff?.changedPct) > SETTLE_MAX_PCT).map((s) => `${s.shot} ${s.label} ${s.shape}`);
  if (moved.length) notes.push({ unsettled: moved, why: `the first still differs from its recheck in over ${SETTLE_MAX_PCT}% of pixels` });
  const cut = edit ? cutSpans(sb, edit) : null;
  const scout = { date: sb.date || null, at: new Date().toISOString(), cameraHash: cameraHash(sb), shapes, life, warmFrames, cut, blockout: Array.isArray(blockout) ? `${blockout.length} regions of the zone map` : `${Object.keys(blockout).length} tiles of zones.json`, wallS: Math.round(wallS), notes, stills };
  const file = path.join(outDir, 'scout.json');
  fs.writeFileSync(file, JSON.stringify(scout, null, 2));
  const sheet = await scoutSheet(stills.map((s) => ({ ...s, file: s.file ? path.join(ROOT, s.file) : '' })), path.join(outDir, 'scout_sheet.jpg'));
  return { scout, file, sheet: sheet.file, wallS };
}

// The reel scout with numbers (P2-489, harness/design/REELS.md step 3; CLI: reel.mjs scout and reel.mjs lint).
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
import { launchGame } from '../bin/godotclient.mjs';
import { acquire } from '../bin/heavylock.mjs';
import { validateStoryboard, shotGameArgs, isStill } from '../bin/reel_lib.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
/** The two shapes of a scout: vertical 9:16 (Reels, Shorts) and landscape 16:9 (Twitter), at delivery size. */
export const SHAPES = { vertical: [1080, 1920], landscape: [1920, 1080] };
/** The fields of a shot that move the camera or change what it films: a change to any makes the scout stale. */
const CAMERA_FIELDS = ['keys', 'ease', 'speed', 'shake', 'lens', 'dolly_zoom', 'motion', 'near', 'far', 'subject', 'ground_rel', 'stage', 'time_of_day', 'hour'];

/** The keys a scout visits per game shot: [{shot, keys: [{label: k<i>, t}]}] (stills have no camera). */
export function scoutKeys(sb, only = null) {
  return (sb?.shots || []).filter((s) => !isStill(s) && (!only || only.has(s.id)))
    .map((s) => ({ shot: s.id, keys: (s.keys || []).map((k, i) => ({ label: `k${i}`, t: Number(k?.t) || 0 })) }));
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
  if (!scout) return ['no scout: run reel.mjs scout before the plan is fixed (REELS.md step 3)'];
  const hash = cameraHash(sb);
  if (scout.cameraHash !== hash) out.push(`stale scout: the plan's cameras changed since the scout (hash ${scout.cameraHash || 'none'}, plan ${hash}); scout again`);
  const edited = sb?.camera_edited_at ? Date.parse(sb.camera_edited_at) : NaN;
  const at = Date.parse(scout.at || '');
  if (Number.isFinite(edited) && !(at >= edited)) out.push(`stale scout: scouted ${scout.at || 'at an unknown time'}, the cameras were edited ${sb.camera_edited_at}`);
  if (!out.length) {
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

/** Blockout tiles of zones.json: {tile id: zone id} for every zone still in blockout. */
export function blockoutTiles(zoneData) {
  const out = {};
  for (const z of zoneData?.zones || []) {
    if (z.state === 'final') continue;
    for (const t of z.tiles || []) out[t] = z.id;
  }
  return out;
}

/** The lines printed under a still: subject size and margins, tilt, movers, edge. */
export function stillLines(s) {
  const sub = s.subject;
  const m = sub?.margins || {};
  const r = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? '-' : Number(v).toFixed(0));
  const a = sub ? (sub.inFrame ? `${sub.node.replace(/^LM_/, '')} ${Number(sub.fullHeightPct).toFixed(1)}% h${sub.cut ? ' CUT' : ''}` : `${sub.node.replace(/^LM_/, '')} out of frame`) : 'no subject';
  const b = sub?.inFrame ? `margins L${r(m.left)} R${r(m.right)} T${r(m.top)} B${r(m.bottom)}` : '';
  const tilt = s.tiltDeg === null || s.tiltDeg === undefined ? 'top view' : `tilt ${Number(s.tiltDeg).toFixed(1)}°`;
  const mv = s.movers || {};
  const c = `${tilt}  movers ${mv.movers ?? 0} (${mv.rolling ?? 0} veh, ${mv.walking ?? 0} walk)`;
  const e = s.edge || {};
  const d = `edge ${e.worldEdge ? `YES ${e.edgeRays}/${e.groundRays}` : 'no'}  blockout ${e.blockout ? (e.blockoutZones || []).join(',') : 'no'}`;
  return [`${s.shot} ${s.label} ${s.shape === 'landscape' ? '16:9' : '9:16'}`, a, b, c, d].filter(Boolean);
}

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** scout_sheet.jpg: per key a 9:16 and a 16:9 still side by side, the numbers under each; at most 1584 px wide. */
export async function scoutSheet(stills, file) {
  const cell = { vertical: [171, 304], landscape: [540, 304] };
  const textH = 112;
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
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${textH}"><rect width="100%" height="100%" fill="#16181c"/>${lines.map((l, j) => `<text x="3" y="${shape === 'vertical' ? 13 + j * 13 : 15 + j * 17}" font-family="Menlo, monospace" font-size="${shape === 'vertical' ? 10 : 13}" fill="${j === 0 ? '#ffd27a' : /YES|CUT|out of frame/.test(l) ? '#ff8a7a' : '#e8e8e8'}">${esc(l)}</text>`).join('')}</svg>`;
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
 * log. Writes outDir/scout.json and outDir/scout_sheet.jpg; returns {scout, file, sheet, wallS}. Holds the heavy lock.
 */
export async function runScout({ sb, outDir, shapes = ['vertical', 'landscape'], only = null, life = null, zones = null, log = () => {} }) {
  const v = validateStoryboard(sb);
  if (v.errors.length) throw new Error(`storyboard:\n  ${v.errors.join('\n  ')}`);
  const groups = scoutKeys(sb, only);
  if (!groups.length) throw new Error('no game shot to scout (stills have no camera keys)');
  fs.mkdirSync(outDir, { recursive: true });
  const sizes = shapes.map((s) => SHAPES[s]);
  const blockout = blockoutTiles(zones);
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
  const release = await acquire(`scout ${sb.date || path.basename(outDir)}`);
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
            keys, sizes, dir: path.resolve(outDir), blockout,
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
  const scout = { date: sb.date || null, at: new Date().toISOString(), cameraHash: cameraHash(sb), shapes, life, wallS: Math.round(wallS), notes, stills };
  const file = path.join(outDir, 'scout.json');
  fs.writeFileSync(file, JSON.stringify(scout, null, 2));
  const sheet = await scoutSheet(stills.map((s) => ({ ...s, file: s.file ? path.join(ROOT, s.file) : '' })), path.join(outDir, 'scout_sheet.jpg'));
  return { scout, file, sheet: sheet.file, wallS };
}

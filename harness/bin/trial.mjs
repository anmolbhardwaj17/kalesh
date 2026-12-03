#!/usr/bin/env node
// P2-822: the trial area sheets (RP-168). A trial file harness/data/trial/<id>_trial.json names a box, an arc of a
// front and fixed views (world metres, see its _doc); this shoots every view at each of its hours in one game run
// (harness/verify/scripts/trial_views.js, the HUD off), keeps the frames in harness/reports/trial/<id>/runs/<label>/
// and writes harness/reports/trial/<id>/<label>.jpg: one row per view, one column per hour, and under it the target
// frames of the trial's target board entry, one band per light, each frame with its id and date. Nothing else: no
// check, no score; the sheet is read by eye beside the photos.
import { spawnSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const USAGE = `usage: node harness/bin/trial.mjs --trial <id> --label <name> [--build] [--draw] [--light-cal] [--props-baked <kind,kind|all>]
  --trial cp      the trial file harness/data/trial/<id>_trial.json
  --label before  the run's name: frames in harness/reports/trial/<id>/runs/<label>/, sheet harness/reports/trial/<id>/<label>.jpg
  --build         pass --build to the shoot (the Godot import of this checkout)
  --draw          no game: draw the sheet again from the frames already kept under that label
  --light-cal     the light calibration on (game arg --light-cal=on, P2-831; the CP trial shots run with it)
  --props-baked   these kinds' Blender-made models drawn in the street before they are approved (game arg
                  --props-baked, P2-1004; default the trial file's bakedProps)
Prints the shoot command, the console errors and the sheet's size.`;

/** World metres of a km point: x = km x * 1000 + offset x, z = -(km y * 1000) + offset z. */
export const kmToWorld = ([x, y], offset) => [Math.round((x * 1000 + offset[0]) * 10) / 10, Math.round((-y * 1000 + offset[1]) * 10) / 10];

/** (P2-1004) The query part that asks the game for Blender-made props: --props-baked, else the trial's `bakedProps`. */
export function bakedArg(args, trial) {
  const v = typeof args['props-baked'] === 'string' ? args['props-baked'] : (Array.isArray(trial?.bakedProps) ? trial.bakedProps.join(',') : '');
  return /^[a-z0-9_,]+$/.test(v) ? `&props-baked=${v}` : '';
}

/** The trial's box in world metres: {x: [min, max], z: [min, max]}. */
export function boxWorld(trial) {
  const a = kmToWorld([trial.box_km.x[0], trial.box_km.y[0]], trial.offset);
  const b = kmToWorld([trial.box_km.x[1], trial.box_km.y[1]], trial.offset);
  return { x: [Math.min(a[0], b[0]), Math.max(a[0], b[0])], z: [Math.min(a[1], b[1]), Math.max(a[1], b[1])] };
}

export const inBox = ([x, z], box) => x >= box.x[0] && x <= box.x[1] && z >= box.z[0] && z <= box.z[1];

/** A point r m out from the centre at compass bearing a (deg): east +X, north -Z, as cp_circle.gd _p. */
export function polar(centre, r, a) {
  const t = (a * Math.PI) / 180;
  return [centre[0] + r * Math.sin(t), centre[1] - r * Math.cos(t)];
}

/** Compass bearing (deg, 0 to 360) and distance of a world point from the centre. */
export function bearingOf(centre, [x, z]) {
  const dx = x - centre[0];
  const dz = z - centre[1];
  return { bearing: (((Math.atan2(dx, -dz) * 180) / Math.PI) + 360) % 360, r: Math.hypot(dx, dz) };
}

/** Length in m of the arc along its radius. */
export const arcLength = (arc) => (arc.r_m * (arc.a1 - arc.a0) * Math.PI) / 180;

/** The page script's params: the views and the hours of the trial. */
export function shootParams(trial) {
  return { views: trial.views.map(({ name, eye, h, target }) => ({ name, eye, h, target })), hours: trial.hours, settle: 2.5, lifeS: 12 };
}

/** The target frames of the trial's board entry, per light: {day: [frame], dusk: [...], night: [...]}. */
export function targetFrames(board, entryId) {
  const e = (board.districts || []).find((d) => d && d.id === entryId);
  if (!e) throw new Error(`no target entry ${entryId} in the board's districts`);
  return Object.fromEntries(Object.entries(e.lights || {}).map(([k, v]) => [k, v.frames || []]));
}

/** Pixel boxes: a header, a label band and a row of tiles per view (one per hour), then a band of target frames per light. */
export function sheetLayout(views, hours, targets, { width = 1600, gap = 2, header = 26, label = 18, perRow = 4 } = {}) {
  const colW = Math.floor(width / hours.length);
  const tileW = colW - gap;
  const tileH = Math.round((tileW * 9) / 16);
  const rowH = label + tileH + gap;
  const rows = views.map((view, r) => {
    const top = header + r * rowH;
    return { view, labelTop: top, tiles: hours.map((h, i) => ({ hour: h.label, shot: h.views.includes(view), left: i * colW + Math.floor(gap / 2), top: top + label, width: tileW, height: tileH })) };
  });
  let y = header + views.length * rowH + header;
  const tW = Math.floor(width / perRow) - gap;
  const tH = Math.round((tW * 9) / 16);
  const bands = [];
  for (const [light, frames] of Object.entries(targets)) {
    for (let k = 0; k < frames.length; k += perRow) {
      bands.push({ light, labelTop: y, tiles: frames.slice(k, k + perRow).map((f, i) => ({ frame: f, left: i * (tW + gap) + Math.floor(gap / 2), top: y + label, width: tW, height: tH })) });
      y += label + tH + gap;
    }
  }
  return { width, height: y, colW, tileW, tileH, header, label, rows, targetsTop: header + views.length * rowH, bands };
}

const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
const band = (w, h, s, size = 13, fill = '#16181c') => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect width="${w}" height="${h}" fill="${fill}"/><text x="6" y="${Math.round(h * 0.74)}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" fill="#e8e4da">${esc(s)}</text></svg>`);
const empty = (w, h, s) => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect width="${w}" height="${h}" fill="#2a2d33"/><text x="${w / 2}" y="${h / 2}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="14" fill="#9a968e">${esc(s)}</text></svg>`);

/** The roots a target frame file may sit under: this checkout, then the main checkout of a worktree (the game reference
 * frames under harness/design/reference/games/ are gitignored and kept only there). */
export function frameRoots(root) {
  const roots = [root];
  try {
    const common = execFileSync('git', ['-C', root, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }).trim();
    const main = path.dirname(common);
    if (path.resolve(main) !== path.resolve(root)) roots.push(main);
  } catch { /* not a git checkout */ }
  return roots;
}

/** Draws the sheet from <dir>/<view>_<hour label>.png and the target frame files under root. Returns {file, width, height, bytes, missing}. */
export async function drawSheet({ root, trial, dir, file, title, targets, quality = 86 }) {
  const views = trial.views.map((v) => v.name);
  const L = sheetLayout(views, trial.hours, targets);
  const parts = [];
  trial.hours.forEach((h, i) => parts.push({ input: band(L.colW, L.header, `${i === 0 ? `${title}  ` : ''}${h.label.slice(0, 2)}:${h.label.slice(2)}`, 13, '#0f1114'), left: i * L.colW, top: 0 }));
  const missing = [];
  for (const row of L.rows) {
    const what = (trial.views.find((v) => v.name === row.view) || {}).what || '';
    parts.push({ input: band(L.width, L.label, `${row.view}: ${what}`.slice(0, 190), 12), left: 0, top: row.labelTop });
    for (const t of row.tiles) {
      const f = path.join(dir, `${row.view}_${t.hour}.png`);
      if (t.shot && fs.existsSync(f)) parts.push({ input: await sharp(f).resize(t.width, t.height, { fit: 'cover' }).png().toBuffer(), left: t.left, top: t.top });
      else {
        if (t.shot) missing.push(`${row.view}_${t.hour}`);
        parts.push({ input: empty(t.width, t.height, t.shot ? 'missing frame' : 'not shot at this hour'), left: t.left, top: t.top });
      }
    }
  }
  parts.push({ input: band(L.width, L.header, `target frames: ${trial.target.board} ${trial.target.entry}`, 13, '#0f1114'), left: 0, top: L.targetsTop });
  const roots = frameRoots(root);
  for (const b of L.bands) {
    parts.push({ input: band(L.width, L.label, b.light, 12), left: 0, top: b.labelTop });
    for (const t of b.tiles) {
      const f = roots.map((r) => path.join(r, t.frame.file)).find((x) => fs.existsSync(x)) || path.join(root, t.frame.file);
      const cap = `${t.frame.id} ${t.frame.kind === 'photo' ? t.frame.date : `${t.frame.game} ${t.frame.shot}`}`;
      if (fs.existsSync(f)) parts.push({ input: await sharp(f).resize(t.width, t.height, { fit: 'cover' }).png().toBuffer(), left: t.left, top: t.top });
      else parts.push({ input: empty(t.width, t.height, 'frame file missing'), left: t.left, top: t.top });
      parts.push({ input: band(Math.min(t.width, 260), 16, cap, 11, '#0f1114'), left: t.left, top: t.top });
    }
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp({ create: { width: L.width, height: L.height, channels: 3, background: '#16181c' } }).composite(parts).jpeg({ quality, mozjpeg: true }).toFile(file);
  return { file, width: L.width, height: L.height, bytes: fs.statSync(file).size, missing };
}

async function main() {
  const ROOT = process.env.HARNESS_ROOT ? path.resolve(process.env.HARNESS_ROOT) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const { parseArgs, checkCliArgs } = await import('./lib.mjs');
  const args = parseArgs(process.argv.slice(2), { booleans: ['build', 'draw', 'help', 'light-cal'] });
  const chk = checkCliArgs(args, ['trial', 'label', 'build', 'draw', 'help', 'light-cal', 'props-baked'], USAGE);
  if (chk.exit !== null) { console.log(chk.text); process.exit(chk.exit); }
  if (typeof args.trial !== 'string' || typeof args.label !== 'string' || !/^[a-z0-9_-]+$/i.test(args.label)) { console.log(`--trial and --label are needed\n\n${USAGE}`); process.exit(2); }
  const tf = path.join(ROOT, `harness/data/trial/${args.trial}_trial.json`);
  if (!fs.existsSync(tf)) { console.log(`no trial file ${path.relative(ROOT, tf)}`); process.exit(2); }
  const trial = JSON.parse(fs.readFileSync(tf, 'utf8'));
  const OUT = path.join(ROOT, 'harness/reports/trial', trial.id);
  const dir = path.join(OUT, 'runs', args.label);
  let failed = false;
  let errors = null;
  if (!args.draw) {
    fs.mkdirSync(dir, { recursive: true });
    const t0 = Date.now();
    const cmd = ['harness/bin/shoot.mjs', ...(args.build ? ['--build'] : []), '--query', `time=${trial.hours[0].hour}${trial.query ? `&${trial.query}` : ''}${args['light-cal'] ? '&light-cal=on' : ''}${bakedArg(args, trial)}`, '--hud', 'off', '--zone', trial.zone, '--script', 'harness/verify/scripts/trial_views.js', '--params', JSON.stringify(shootParams(trial))];
    console.log(`trial: node ${cmd.map((c) => (/[\s{"&]/.test(c) ? `'${c}'` : c)).join(' ')}`);
    const r = spawnSync('node', cmd, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const out = `${r.stdout || ''}${r.stderr || ''}`;
    const m = out.match(/console errors: (\d+)/);
    errors = m ? Number(m[1]) : null;
    const scriptOk = /script \S+: ok/.test(out);
    console.log(out.split('\n').filter((l) => /^(script |console errors|  \S.*error|problems:|times:|zone:)|VIEW /.test(l)).map((l) => `  ${l.slice(0, 240)}`).join('\n'));
    if (r.status !== 0 || errors === null || !scriptOk) { failed = true; console.log(`trial: the shoot did not finish cleanly (exit ${r.status})\n${out.slice(-2000)}`); }
    let kept = 0;
    for (const h of trial.hours) {
      for (const v of h.views) {
        const src = path.join(ROOT, 'harness/reports/shots', `${v}_${h.label}.png`);
        if (fs.existsSync(src) && fs.statSync(src).mtimeMs >= t0 - 1000) { fs.copyFileSync(src, path.join(dir, `${v}_${h.label}.png`)); kept++; }
      }
    }
    fs.writeFileSync(path.join(dir, 'meta.json'), `${JSON.stringify({ trial: trial.id, label: args.label, at: new Date().toISOString(), consoleErrors: errors, frames: kept }, null, 2)}\n`);
    console.log(`trial: ${kept} frames kept in ${path.relative(ROOT, dir)}`);
  } else if (!fs.existsSync(dir)) { console.log(`trial: no frames under ${path.relative(ROOT, dir)}; run without --draw first`); process.exit(1); }
  const board = JSON.parse(fs.readFileSync(path.join(ROOT, trial.target.board), 'utf8'));
  const s = await drawSheet({ root: ROOT, trial, dir, file: path.join(OUT, `${args.label}.jpg`), title: `${trial.id} ${args.label}`, targets: targetFrames(board, trial.target.entry) });
  if (s.missing.length) console.log(`trial: missing frames (grey tiles): ${s.missing.join(', ')}`);
  console.log(`sheet: ${path.relative(ROOT, s.file)} ${s.width}x${s.height}, ${(s.bytes / 1024 / 1024).toFixed(2)} MB${s.bytes < 2 * 1024 * 1024 ? '' : ' (over 2 MB)'}`);
  if (errors !== null) console.log(`console errors: ${errors}`);
  process.exit(failed || s.missing.length ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });

#!/usr/bin/env node
// P2-831: the light calibration readout. One game run on the look-dev stage (shoot.mjs with
// harness/verify/scripts/light_cal.js) with the calibration off, then on (the day clock hook's lightCal), plus any
// --sweep gain sets; then it reads the shots: the grey ball's sunlit and shade sides, the floor in sun and in open
// shade, the chart patches; and prints them beside the targets of game/data/light_cal.json and the dated photos'
// sun to shade ratio. --help for the flags. Pure parts: light_cal_lib.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { USAGE, parseLightCalArgs, refsOf, patchCentres, project, lumaLinear, toSrgb, ratioOf, photoRatio, patchLine, PATCHES, inBand } from './light_cal_lib.mjs';

const ROOT = process.env.HARNESS_ROOT ? path.resolve(process.env.HARNESS_ROOT) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const R = (...p) => path.join(ROOT, ...p);
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

const opt = parseLightCalArgs(process.argv.slice(2));
if (opt.ok && opt.help) { console.log(USAGE); process.exit(0); }
if (!opt.ok) { console.error(`light_cal: ${opt.error}\n\n${USAGE}`); process.exit(2); }
if (opt.sweep.length > 2) { console.error('light_cal: at most 2 --sweep sets per run (the script log keeps 40 lines)'); process.exit(2); }

const LD = readJson(R('game', 'data', 'lookdev.json'));
const CAL = readJson(R('game', 'data', 'light_cal.json'));
const ASSET = CAL.stageAsset || 'bollard_striped';
const refs = refsOf(LD.stage, Number(CAL.stageAssetMinX ?? -0.2));
const sets = [{ label: 'off', cal: false }, { label: 'on', cal: true }, ...opt.sweep.map((g) => ({ label: g.label, cal: Object.fromEntries(['sun', 'fill', 'exposure', 'sky', 'sun_white', 'fill_neutral'].filter((k) => g[k] !== undefined).map((k) => [k, Number(g[k])])) }))];
const shots = R('harness', 'reports', 'shots');
const outDir = R('harness', 'reports', 'lightcal');
fs.mkdirSync(outDir, { recursive: true });
const posesFile = path.join(outDir, 'poses.json');
const t0 = Date.now();

let poses = [];
let states = [];
if (!opt.readOnly) {
  const params = { ball: refs.ball, chart: refs.chart, floor: refs.floor, sets };
  const args = ['harness/bin/shoot.mjs', '--query', `scene=lookdev&asset=${ASSET}&time=12`, '--hud', 'off', '--wait', '100',
    '--script', 'harness/verify/scripts/light_cal.js', '--scriptTimeout', '300000', '--params', JSON.stringify(params), '--out', 'lightcal_end'];
  console.log(`light_cal: one game run, sets ${sets.map((s) => s.label).join(', ')}`);
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 600000 });
  const text = `${r.stdout || ''}${r.stderr || ''}`;
  for (const line of text.split('\n')) {
    const m = line.match(/LIGHTCAL_(POSE|STATE) (\{.*\})\s*$/);
    if (m) (m[1] === 'POSE' ? poses : states).push(JSON.parse(m[2]));
  }
  console.log(text.split('\n').filter((l) => /^(script |times:|console errors|problems:)/.test(l)).join('\n'));
  if (r.status !== 0 || !poses.length) { console.error(`light_cal: the game run failed (exit ${r.status})\n${text.slice(-1500)}`); process.exit(1); }
  fs.writeFileSync(posesFile, `${JSON.stringify({ at: new Date().toISOString(), refs, poses, states }, null, 1)}\n`);
} else {
  if (!fs.existsSync(posesFile)) { console.error(`light_cal: no ${path.relative(ROOT, posesFile)} (run without --read-only first)`); process.exit(1); }
  ({ poses, states } = readJson(posesFile));
}

const { default: sharp } = await import('sharp');
// the mean sRGB of a disc of radius `rad` pixels round (x, y)
async function sample(file, x, y, rad) {
  const img = sharp(file);
  const m = await img.metadata();
  const r = Math.max(2, Math.round(rad));
  const L = Math.max(0, Math.round(x - r)); const T = Math.max(0, Math.round(y - r));
  const W = Math.min(m.width - L, 2 * r); const H = Math.min(m.height - T, 2 * r);
  const { data, info } = await sharp(file).extract({ left: L, top: T, width: W, height: H }).raw().toBuffer({ resolveWithObject: true });
  const s = [0, 0, 0]; let n = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if ((L + i + 0.5 - x) ** 2 + (T + j + 0.5 - y) ** 2 > r * r) continue;
    const o = (j * W + i) * info.channels;
    s[0] += data[o]; s[1] += data[o + 1]; s[2] += data[o + 2]; n++;
  }
  return s.map((v) => v / Math.max(1, n));
}
async function readAt(pose, world, radM) {
  const f = path.join(shots, `${pose.shot}.png`);
  const m = await sharp(f).metadata();
  const p = project(world, pose, m.width, m.height);
  return sample(f, p.x, p.y, radM * p.scale);
}
const poseOf = (set, light, view) => poses.find((p) => p.set === set && p.light === light && p.view === view);
const fmt = (c) => `(${c.map((v) => Math.round(v)).join(', ')})`;
const g = (c) => Math.round(toSrgb(lumaLinear(c)));

// the photos' ratio
const photos = [];
for (const ph of CAL.photos || []) {
  const f = R(ph.file);
  if (!fs.existsSync(f)) { photos.push({ ...ph, missing: true }); continue; }
  const m = await sharp(f).metadata();
  const box = async (b) => {
    const L = Math.round(b[0] * m.width); const T = Math.round(b[1] * m.height);
    const { data, info } = await sharp(f).extract({ left: L, top: T, width: Math.round((b[2] - b[0]) * m.width), height: Math.round((b[3] - b[1]) * m.height) }).raw().toBuffer({ resolveWithObject: true });
    let s = 0; let n = 0;
    for (let o = 0; o < data.length; o += info.channels) { s += lumaLinear([data[o], data[o + 1], data[o + 2]]); n++; }
    return s / n;
  };
  photos.push({ ...ph, sun: await box(ph.sun), shade: await box(ph.shade) });
}
const PR = photoRatio(photos.filter((p) => !p.missing));

const T = CAL.targets;
const report = { sets: {}, photos: photos.map((p) => ({ file: p.file, date: p.date, what: p.what, ratio: p.missing ? null : p.sun / p.shade })), photoRatio: PR };
console.log(`\nphotos (sun box over shade box, linear luminance): ${photos.map((p) => p.missing ? `${p.id}: missing` : `${p.id} ${p.date} ${p.what}: ${(p.sun / p.shade).toFixed(2)}`).join('; ')}`);
if (PR) console.log(`photos' sun to shade ratio: ${PR.ratio.toFixed(2)} (${PR.stops.toFixed(2)} stops; ${PR.min.toFixed(2)} to ${PR.max.toFixed(2)})`);
for (const set of sets.map((s) => s.label)) {
  const bs = poseOf(set, 'noon', 'ballsun'); const bsh = poseOf(set, 'noon', 'ballshade');
  const fs1 = poseOf(set, 'noon', 'floor'); const fs2 = poseOf(set, 'shade', 'floor');
  const ch = poseOf(set, 'shade', 'chart'); const chs = poseOf(set, 'noon', 'chart');
  if (!bs || !bsh || !fs1 || !fs2 || !ch) { console.log(`\n${set}: shots missing`); continue; }
  const st = states.find((s) => s.set === set && s.light === 'noon');
  const ballSun = await readAt(bs, refs.ball, refs.ballR * 0.25);
  const ballShade = await readAt(bsh, refs.ball, refs.ballR * 0.25);
  const ballOpen = await readAt(poseOf(set, 'shade', 'ballsun'), refs.ball, refs.ballR * 0.25);
  const floorSun = await readAt(fs1, refs.floor, 0.12);
  const floorShade = await readAt(fs2, refs.floor, 0.12);
  const ballRatio = ratioOf(lumaLinear(ballSun), lumaLinear(ballShade));
  const floorRatio = ratioOf(lumaLinear(floorSun), lumaLinear(floorShade));
  const centres = patchCentres(refs.chart);
  const lines = [];
  for (const [name, [i, pub]] of Object.entries(PATCHES)) lines.push(patchLine(name, pub, await readAt(ch, centres[i], 0.03)));
  const sunLines = [];
  if (chs) for (const name of ['neutral_5', 'light_skin']) { const [i, pub] = PATCHES[name]; sunLines.push(patchLine(name, pub, await readAt(chs, centres[i], 0.03))); }
  const okBall = inBand(g(ballSun), T.ballSunSrgb);
  console.log(`\n== ${set}  (${st ? `lightCal ${JSON.stringify(st.lightCal)}` : ''})`);
  console.log(`grey ball (18 percent, sRGB ${LD.stage.floorSrgb}) 12:00 sunlit side: ${fmt(ballSun)} grey ${g(ballSun)}  target ${T.ballSunSrgb[0]} to ${T.ballSunSrgb[1]}  ${okBall ? 'IN' : 'OUT'}`);
  console.log(`grey ball 12:00 shade side: ${fmt(ballShade)} grey ${g(ballShade)}; in open shade (sun side): ${fmt(ballOpen)} grey ${g(ballOpen)}`);
  console.log(`grey floor 12:00 sun: ${fmt(floorSun)} grey ${g(floorSun)}; open shade: ${fmt(floorShade)} grey ${g(floorShade)}`);
  console.log(`sun to shade ratio (linear): ball sun side / shade side ${ballRatio.ratio.toFixed(2)} (${ballRatio.stops.toFixed(2)} stops); floor sun / open shade ${floorRatio.ratio.toFixed(2)} (${floorRatio.stops.toFixed(2)} stops)  beside the photos' ${PR ? PR.ratio.toFixed(2) : '?'} (${PR ? `${PR.min.toFixed(2)} to ${PR.max.toFixed(2)}` : 'no photos'})`);
  console.log('chart in open shade 12:00, measured beside published sRGB (offset = measured - published; scale = linear gain the light, exposure and tonemap give the patch):');
  for (const l of lines) console.log(`  ${l.name.padEnd(11)} published ${fmt(l.published).padEnd(16)} measured ${fmt(l.measured).padEnd(16)} offset ${fmt(l.offset).padEnd(16)} mean ${String(l.meanOffset).padStart(4)}  scale ${l.scale.toFixed(2)}`);
  const neutral = lines.filter((l) => l.name.startsWith('neutral'));
  const off = Math.round(neutral.reduce((s, l) => s + l.meanOffset, 0) / neutral.length);
  const sc = 2 ** (neutral.reduce((s, l) => s + Math.log2(l.scale), 0) / neutral.length);
  console.log(`  tonemap offset in open shade (the four mid neutrals): mean ${off} sRGB, linear gain ${sc.toFixed(2)}`);
  if (sunLines.length) console.log(`chart in the 12:00 sun: ${sunLines.map((l) => `${l.name} ${fmt(l.measured)} (published ${fmt(l.published)}, offset ${l.meanOffset})`).join('; ')}`);
  report.sets[set] = { lightCal: st?.lightCal, ballSun, ballShade, ballOpen, floorSun, floorShade, ballRatio, floorRatio, chartShade: lines, chartSun: sunLines, openShadeOffset: off, openShadeGain: sc, ballSunIn: okBall };
}
const file = path.join(outDir, 'readout.json');
fs.writeFileSync(file, `${JSON.stringify(report, null, 1)}\n`);
console.log(`\nlight_cal: ${path.relative(ROOT, file)}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);

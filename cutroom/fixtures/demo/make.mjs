// Makes the demo project's media from ffmpeg test sources, so no clip or sound is committed:
//   clips/   six 3 s clips with clear motion and distinct colours, three tall (540x960) and three wide (960x540)
//   audio/   a click track at 96 BPM (accent every 4 beats), three cues (hit, whoosh, riser) and a steady bed
//   stills/  four 1600x1200 cards, each its own colour with a grid of darker squares, for stills with a move, and a
//            1920x1080 grey ramp (a smooth ramp over five flat patches of 40, 80, 120, 160 and 200) for the grade
// Idempotent: a stamp (media.json) holds the recipe's hash; files are remade only when one is missing or the recipe
// changed. Each file is written to a temp name and renamed, so two runs at once do no harm.
// Run: node fixtures/demo/make.mjs   (or node bin/cutroom.mjs demo)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from '../../src/media.mjs';

export const DEMO_DIR = path.dirname(fileURLToPath(import.meta.url));
export const BPM = 96;
const D = 3;

// Each clip: a colour field, still boxes [x, y, w, h, colour, enable?] drawn on it, and moving boxes
// [w, h, colour, x expr, y expr] laid over it per frame (overlay with eval=frame; drawbox does not move).
export const CLIPS = {
  roof_dusk: { size: [540, 960], fps: 30, bg: '0xd9822b',
    still: [[0, 720, 540, 240, '0x3a2a20'], [60, 640, 120, 80, '0x4a3626'], [320, 600, 160, 120, '0x4a3626']],
    moving: [[60, 60, '0x1a1a40', '80+t*90', '320-t*50'], [4, 160, '0x1a1a40', '108+t*90', '380-t*50']] },
  street_day: { size: [960, 540], fps: 30, bg: '0x7d93a8',
    still: [[0, 360, 960, 180, '0x404448'], [0, 440, 960, 6, '0xe0e0e0']],
    moving: [[150, 60, '0xc0392b', 'mod(t*620\\,1160)-200', '370'], [130, 60, '0xf1c40f', 'mod(t*480+500\\,1160)-200', '460'],
      [110, 50, '0x1e6fd9', '1000-mod(t*700+300\\,1160)', '400']] },
  market_noon: { size: [540, 960], fps: 25, bg: '0xe8c547',
    still: [[0, 860, 540, 100, '0x8a5a2b']],
    moving: [[120, 120, '0x2e7d32', '210', '40+t*t*80']] },
  chase_night: { size: [960, 540], fps: 30, bg: '0x101a3a',
    still: [[0, 380, 960, 160, '0x1c1c24'], [860, 40, 60, 60, '0xe02020', 'lt(mod(t\\,0.5)\\,0.25)']],
    moving: [[200, 90, '0xf5f5f5', '-200+t*420', '320']] },
  temple_still: { size: [540, 960], fps: 24, bg: '0x1f8a80',
    still: [[120, 300, 300, 520, '0xe8e0d0'], [220, 180, 100, 120, '0xe8e0d0'], [230, 600, 80, 220, '0x3a2a20'],
      [260, 540, 20, 20, '0xffd040', 'lt(mod(t\\,1)\\,0.5)']],
    moving: [] },
  crowd_rain: { size: [960, 540], fps: 30, bg: '0x8e3b8e',
    still: [],
    moving: [
      [90, 260, '0x2a1030', '200+60*sin(t*6)', '280'], [90, 280, '0x2a1030', '440+50*sin(t*5+1)', '260'], [90, 240, '0x2a1030', '680+70*sin(t*7+2)', '300'],
      [4, 50, '0xd8d0f0', '60', 'mod(t*900+0\\,600)-60'],
      [4, 50, '0xd8d0f0', '170', 'mod(t*900+150\\,600)-60'],
      [4, 50, '0xd8d0f0', '300', 'mod(t*900+60\\,600)-60'],
      [4, 50, '0xd8d0f0', '390', 'mod(t*900+260\\,600)-60'],
      [4, 50, '0xd8d0f0', '520', 'mod(t*900+120\\,600)-60'],
      [4, 50, '0xd8d0f0', '610', 'mod(t*900+330\\,600)-60'],
      [4, 50, '0xd8d0f0', '730', 'mod(t*900+30\\,600)-60'],
      [4, 50, '0xd8d0f0', '850', 'mod(t*900+200\\,600)-60'],
      [4, 50, '0xd8d0f0', '930', 'mod(t*900+90\\,600)-60'],
    ] },
};

/** ffmpeg input and filter args for a clip: the colour field, one colour input per moving box, a filter_complex. */
export function clipArgs({ size: [w, h], fps, bg, still, moving }) {
  const src = (c, sw, sh) => ['-f', 'lavfi', '-i', `color=c=${c}:s=${sw}x${sh}:r=${fps}:d=${D}`];
  const args = [...src(bg, w, h)];
  for (const [mw, mh, c] of moving) args.push(...src(c, mw, mh));
  const boxes = still.map(([x, y, bw, bh, c, en]) => `drawbox=x=${x}:y=${y}:w=${bw}:h=${bh}:color=${c}:t=fill${en ? `:enable='${en}'` : ''}`);
  const chain = [`[0:v]${boxes.length ? boxes.join(',') : 'null'}[b0]`];
  moving.forEach(([, , , x, y], i) => chain.push(`[b${i}][${i + 1}:v]overlay=x='${x}':y='${y}':eval=frame:shortest=1[b${i + 1}]`));
  return { inputs: args, filter: chain.join(';'), out: `[b${moving.length}]` };
}

// Stills: a colour field with a grid of squares a shade darker, so a move shows. id: [colour, square colour]
export const STILLS = {
  card_green: ['0x2f9e44', '0x1f6e2f'],
  card_pink: ['0xe86fb0', '0xb04a82'],
  card_brick: ['0xa8321e', '0x701f12'],
  card_olive: ['0x6b6b1a', '0x45450f'],
};
const STILL_SIZE = [1600, 1200];
// An overlay card with alpha: a see-through field, a white bar at 85 percent and a solid dark stripe in it.
export const OVERLAY_CARD = ['-f', 'lavfi', '-i', 'color=c=white:s=800x240:d=1,drawbox=x=60:y=100:w=680:h=40:color=0x202020:t=fill,format=rgba,geq=r=\'r(X,Y)\':g=\'g(X,Y)\':b=\'b(X,Y)\':a=\'if(between(X,20,779)*between(Y,20,219),if(between(X,60,739)*between(Y,100,139),255,217),0)\'', '-frames:v', '1'];

// The grey ramp: the top half a smooth ramp 0 to 255 left to right, the bottom half five flat patches 384 px wide.
export const RAMP_PATCHES = [40, 80, 120, 160, 200];
export const GREY_RAMP = ['-f', 'lavfi', '-i', `color=c=black:s=1920x1080:d=1,format=gray,geq=lum='if(lt(Y\\,540)\\,X*255/1919\\,${RAMP_PATCHES[0]}+${RAMP_PATCHES[1] - RAMP_PATCHES[0]}*floor(X/384))',format=rgb24`, '-frames:v', '1'];

/** ffmpeg args for a still: the colour field and a 8 x 6 grid of squares. */
export function stillArgs([bg, sq]) {
  const [w, h] = STILL_SIZE;
  const boxes = [];
  for (let gy = 0; gy < 6; gy++) for (let gx = 0; gx < 8; gx++) if ((gx + gy) % 2 === 0) boxes.push(`drawbox=x=${gx * 200 + 50}:y=${gy * 200 + 50}:w=100:h=100:color=${sq}:t=fill`);
  return ['-f', 'lavfi', '-i', `color=c=${bg}:s=${w}x${h}:d=1`, '-vf', boxes.join(','), '-frames:v', '1'];
}

const SR = 44100;
const LEN = 18; // the click track spans the six clips end to end
const beat = 60 / BPM;
// id: [lavfi source, seconds]
export const SOUNDS = {
  [`click_${BPM}bpm`]: [`aevalsrc=exprs='0.8*sin(2*PI*1500*t)*exp(-60*mod(t\\,${beat}))*if(lt(mod(t\\,${beat * 4})\\,${beat})\\,1\\,0.45)':s=${SR}:d=${LEN}`, LEN],
  cue_hit: [`aevalsrc=exprs='0.9*sin(2*PI*(55+90*exp(-18*t))*t)*exp(-5*t)':s=${SR}:d=1`, 1],
  cue_whoosh: [`anoisesrc=d=1.2:c=pink:a=0.6:r=${SR},highpass=f=400,lowpass=f=5000,afade=t=in:d=0.7,afade=t=out:st=0.7:d=0.5`, 1.2],
  cue_riser: [`aevalsrc=exprs='0.5*sin(2*PI*(180*t+140*t*t))*(t/3)':s=${SR}:d=3`, 3],
  bed_street: [`anoisesrc=d=8:c=pink:a=0.4:r=${SR}:seed=7,lowpass=f=1500`, 8],
};

const recipeHash = () => crypto.createHash('sha1').update(JSON.stringify({ CLIPS, SOUNDS, STILLS, OVERLAY_CARD, GREY_RAMP, D, v: 5 })).digest('hex').slice(0, 12);

/** The files the demo needs: [{ kind, id, file, args }]. */
export function plan(dir = DEMO_DIR) {
  const out = [];
  for (const [id, clip] of Object.entries(CLIPS)) {
    const file = path.join(dir, 'clips', `${id}.mp4`);
    const { inputs, filter, out: vout } = clipArgs(clip);
    const audio = id === 'street_day'; // one clip carries sound, so the probe meets both kinds
    const args = [...inputs];
    if (audio) args.push('-f', 'lavfi', '-i', `anoisesrc=d=${D}:c=brown:a=0.2:r=${SR}`);
    args.push('-filter_complex', filter, '-map', vout);
    if (audio) args.push('-map', `${clip.moving.length + 1}:a`, '-c:a', 'aac', '-b:a', '96k');
    args.push('-t', String(D), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-g', String(clip.fps), '-pix_fmt', 'yuv420p', '-movflags', '+faststart');
    out.push({ kind: 'clip', id, file, args });
  }
  for (const [id, colours] of Object.entries(STILLS)) {
    out.push({ kind: 'still', id, file: path.join(dir, 'stills', `${id}.png`), args: stillArgs(colours) });
  }
  out.push({ kind: 'still', id: 'title_card', file: path.join(dir, 'stills', 'title_card.png'), args: OVERLAY_CARD });
  out.push({ kind: 'still', id: 'grey_ramp', file: path.join(dir, 'stills', 'grey_ramp.png'), args: GREY_RAMP });
  for (const [id, [src]] of Object.entries(SOUNDS)) {
    out.push({ kind: 'sound', id, file: path.join(dir, 'audio', `${id}.wav`), args: ['-f', 'lavfi', '-i', src, '-ac', '1', '-c:a', 'pcm_s16le'] });
  }
  return out;
}

/** Makes what is missing or stale; returns { made: [ids], kept: [ids], dir }. force remakes everything. */
export function makeDemo({ dir = DEMO_DIR, force = false } = {}) {
  const stampFile = path.join(dir, 'clips', 'media.json');
  const hash = recipeHash();
  let stamp = null;
  try { stamp = JSON.parse(fs.readFileSync(stampFile, 'utf8')); } catch { /* first run */ }
  const stale = force || !stamp || stamp.hash !== hash;
  const made = [];
  const kept = [];
  for (const item of plan(dir)) {
    if (!stale && fs.existsSync(item.file)) { kept.push(item.id); continue; }
    fs.mkdirSync(path.dirname(item.file), { recursive: true });
    const tmp = `${item.file}.${process.pid}.tmp${path.extname(item.file)}`;
    run('ffmpeg', ['-v', 'error', '-nostdin', '-y', ...item.args, tmp]);
    fs.renameSync(tmp, item.file);
    made.push(item.id);
  }
  if (made.length) {
    const tmp = `${stampFile}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify({ hash, bpm: BPM, clips: Object.keys(CLIPS), stills: Object.keys(STILLS), sounds: Object.keys(SOUNDS) }, null, 2)}\n`);
    fs.renameSync(tmp, stampFile);
  }
  return { made, kept, dir };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = makeDemo({ force: process.argv.includes('--force') });
  console.log(`demo media: ${r.made.length} made, ${r.kept.length} kept, in ${r.dir}`);
}

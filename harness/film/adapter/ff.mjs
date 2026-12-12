// ffmpeg helpers of the offline production library (P2-488; the Kalesh film adapter since P2X-009): the binaries, one call with its error, one
// frame of a movie as raw pixels, and one tiny average colour per frame (the marker search of the plate render).
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

export const FFMPEG = fs.existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
export const FFPROBE = fs.existsSync('/opt/homebrew/bin/ffprobe') ? '/opt/homebrew/bin/ffprobe' : 'ffprobe';

/** Runs ffmpeg (quiet, overwrite); throws with the tail of its error output and `label`. */
export function ff(args, label) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`ffmpeg ${label} failed: ${(r.stderr || '').slice(-1500)}`);
  return r;
}

/** One frame of a movie at tS seconds as raw RGB (or grey) pixels at w x h. */
export function grabFrame(file, tS, w, h, grey = false) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-ss', tS.toFixed(4), '-i', file, '-frames:v', '1', '-vf', `scale=${w}:${h}`,
    '-f', 'rawvideo', '-pix_fmt', grey ? 'gray' : 'rgb24', '-'], { maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0 || !r.stdout.length) throw new Error(`could not read a frame of ${file} at ${tS} s`);
  return r.stdout;
}

/** One tiny average colour per frame of a movie file (8x8 RGB, averaged): [[r, g, b], ...]. */
export function frameColours(file) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', file, '-vf', 'scale=8:8:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    { maxBuffer: 1024 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`ffmpeg could not read ${file}: ${String(r.stderr).slice(-500)}`);
  const buf = r.stdout;
  const per = 8 * 8 * 3;
  const out = [];
  for (let o = 0; o + per <= buf.length; o += per) {
    let R = 0; let G = 0; let B = 0;
    for (let p = o; p < o + per; p += 3) { R += buf[p]; G += buf[p + 1]; B += buf[p + 2]; }
    out.push([R / 64, G / 64, B / 64]);
  }
  return out;
}

/** Frame count of a movie's first video stream (ffprobe counts the packets). */
export function frameCount(file) {
  const r = spawnSync(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  return Number(String(r.stdout).trim().replace(/,$/, '')) || 0;
}

/** The first audio stream of a media file: {sampleRate, channels, seconds} or null (P2-490: the Movie Maker sound). */
export function probeAudio(file) {
  const r = spawnSync(FFPROBE, ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate,channels,duration', '-of', 'json', file], { encoding: 'utf8' });
  try {
    const s = JSON.parse(r.stdout).streams?.[0];
    return s ? { sampleRate: Number(s.sample_rate), channels: Number(s.channels), seconds: Number(s.duration) } : null;
  } catch { return null; }
}

/** Seconds of a movie's first video stream (frame count over its rate, from ffprobe). */
export function videoSeconds(file) {
  const r = spawnSync(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets,r_frame_rate', '-of', 'json', file], { encoding: 'utf8' });
  const s = JSON.parse(r.stdout).streams[0];
  const [a, b] = String(s.r_frame_rate).split('/').map(Number);
  return { frames: Number(s.nb_read_packets), fps: a / (b || 1), seconds: Number(s.nb_read_packets) / (a / (b || 1)) };
}

/** Every frame of a movie as grey pixels at w x h (raw, one Uint8Array a frame). */
export function greyFrames(file, w, h) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', file, '-vf', `scale=${w}:${h}:flags=area`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'],
    { maxBuffer: 1024 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`ffmpeg could not read ${file}: ${String(r.stderr).slice(-500)}`);
  const out = [];
  for (let o = 0; o + w * h <= r.stdout.length; o += w * h) out.push(new Uint8Array(r.stdout.subarray(o, o + w * h)));
  return out;
}

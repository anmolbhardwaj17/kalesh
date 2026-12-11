// The music folder: tracks by mood, each with a sidecar. <music>/<mood>/<name>.<mp3|wav|...> plus <name>.json beside it
// (schema schemas/track.schema.json, kind track). The folder is the project's (the config's `music`, or <style>/music);
// its media is never committed, only its README.
//   scanLibrary(dir)                 the moods and tracks on disk, with folder-level refusals (loose files, orphans, repeats)
//   measureTrack(track)              length and loudness by ffprobe and ffmpeg's EBU R128 scanner
//   checkTrack(track, { min_s })     the refusals of one track: no sidecar, a sidecar that fails its schema, the wrong
//                                    mood, too short, silent
//   readLibrary(dir, opts)           all three: { dir, moods, tracks, errors, ok }
//   postingOf(track)                 whether a piece cut to the track may be posted, and why
//   piecePosting(brief, library)     the same for a piece, from its brief's track
// A track's id is its file name, lower case, with anything but a-z, 0-9, _ and - as _. Ids are unique across moods.
import fs from 'node:fs';
import path from 'node:path';
import { validateFile } from './schemas.mjs';
import { probeAudio, loudness } from './media.mjs';

export const AUDIO_EXT = ['.mp3', '.wav', '.ogg', '.flac', '.m4a', '.aac', '.opus'];
export const MIN_TRACK_S = 30;
/** The beat map cutroom listen writes beside a track: <name>.beats.json. */
export const BEATS_EXT = '.beats.json';
/** Integrated loudness at or under this is silence (the scanner's floor is -70 LUFS). */
export const SILENT_LUFS = -60;
const MOOD = /^[a-z0-9][a-z0-9_-]*$/;

const isAudio = (f) => AUDIO_EXT.includes(path.extname(f).toLowerCase());

/** The id of a track file: its name without the extension, lower case, other characters as _. */
export function trackId(file) {
  return path.basename(file, path.extname(file)).toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
}

/**
 * The moods and tracks on disk. A track: { id, mood, file, sidecar_file, sidecar (parsed or null), errors: [] }.
 * Folder-level errors: no folder, an audio file outside a mood folder, a mood folder name that is not an id, a sidecar
 * with no audio file, two tracks with one id.
 */
export function scanLibrary(dir) {
  const lib = { dir, moods: [], tracks: [], errors: [] };
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch {
    lib.errors.push(`music: no folder at ${dir}`);
    return lib;
  }
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!e.isDirectory()) {
      if (isAudio(e.name)) lib.errors.push(`music: ${e.name} sits outside a mood folder (put it in <mood>/${e.name})`);
      continue;
    }
    if (!MOOD.test(e.name)) { lib.errors.push(`music: mood folder ${e.name} must be lower case a-z, 0-9, _ or -`); continue; }
    const moodDir = path.join(dir, e.name);
    const files = fs.readdirSync(moodDir).sort();
    const audio = files.filter(isAudio);
    const stems = new Set(audio.map((f) => path.basename(f, path.extname(f))));
    for (const f of files) {
      if (f.endsWith(BEATS_EXT)) continue; // a beat map (cutroom listen) sits beside its track, not a sidecar
      if (path.extname(f).toLowerCase() === '.json' && !stems.has(path.basename(f, '.json'))) lib.errors.push(`music: ${e.name}/${f} is a sidecar with no track beside it`);
    }
    const tracks = audio.map((f) => {
      const stem = path.basename(f, path.extname(f));
      const sidecar_file = path.join(moodDir, `${stem}.json`);
      let sidecar = null;
      if (fs.existsSync(sidecar_file)) { try { sidecar = JSON.parse(fs.readFileSync(sidecar_file, 'utf8')); } catch { sidecar = null; } }
      return { id: trackId(f), mood: e.name, file: path.join(moodDir, f), sidecar_file, sidecar, errors: [] };
    });
    lib.moods.push({ mood: e.name, tracks: tracks.map((t) => t.id) });
    lib.tracks.push(...tracks);
  }
  const seen = new Map();
  for (const t of lib.tracks) {
    if (!t.id) { t.errors.push('its file name makes no id'); continue; }
    if (seen.has(t.id)) lib.errors.push(`music: two tracks have the id ${t.id} (${path.relative(dir, seen.get(t.id))} and ${path.relative(dir, t.file)})`);
    else seen.set(t.id, t.file);
  }
  return lib;
}

/** Length and loudness of a track into track.measure; a file the tools cannot read becomes an error on the track. */
export function measureTrack(track) {
  try {
    const a = probeAudio(track.file);
    const l = loudness(track.file);
    track.measure = { duration_s: a.duration_s, codec: a.codec, sample_rate: a.sample_rate, channels: a.channels, lufs: l.lufs, lra: l.lra, true_peak_db: l.true_peak_db };
  } catch (e) {
    track.errors.push(`cannot be measured: ${e.message}`);
  }
  return track;
}

/** The refusals of one track, added to track.errors. min_s applies only to a measured track. */
export function checkTrack(track, { min_s = MIN_TRACK_S } = {}) {
  const rel = `${track.mood}/${path.basename(track.sidecar_file)}`;
  if (!fs.existsSync(track.sidecar_file)) {
    track.errors.push(`has no sidecar: write ${rel} (title, source_url, licence, credit, posting_allowed, stand_in)`);
  } else {
    const r = validateFile('track', track.sidecar_file);
    if (!r.ok) for (const e of r.errors) track.errors.push(`sidecar ${rel}: ${e.path} ${e.message}`);
    else if (track.sidecar.mood !== undefined && track.sidecar.mood !== track.mood) track.errors.push(`sidecar ${rel}: mood ${track.sidecar.mood} but the track sits in ${track.mood}/`);
  }
  if (track.measure) {
    if (track.measure.duration_s < min_s) track.errors.push(`is ${track.measure.duration_s.toFixed(1)} s, under the ${min_s} s a piece needs`);
    if (track.measure.lufs <= SILENT_LUFS) track.errors.push(`is silent (${track.measure.lufs} LUFS)`);
  }
  return track;
}

/** Scan, measure (unless measure is false) and check: { dir, moods, tracks, errors, ok }. mood keeps one mood. */
export function readLibrary(dir, { measure = true, min_s = MIN_TRACK_S, mood } = {}) {
  const lib = scanLibrary(dir);
  if (mood !== undefined) {
    if (!lib.moods.some((m) => m.mood === mood)) lib.errors.push(`music: no mood folder ${mood} (moods: ${lib.moods.map((m) => m.mood).join(', ') || 'none'})`);
    lib.moods = lib.moods.filter((m) => m.mood === mood);
    lib.tracks = lib.tracks.filter((t) => t.mood === mood);
  }
  for (const t of lib.tracks) {
    if (measure) measureTrack(t);
    checkTrack(t, { min_s });
  }
  lib.ok = !lib.errors.length && lib.tracks.every((t) => !t.errors.length);
  return lib;
}

/**
 * Whether a piece cut to this track may be posted: { postable, why }. A refused track never; an owner's track when its
 * sidecar allows posting; a stand-in only when its sidecar allows posting and the owner said yes (owner_ok).
 */
export function postingOf(track) {
  if (!track) return { postable: false, why: 'no track' };
  if (track.errors && track.errors.length) return { postable: false, why: 'the track is refused' };
  const s = track.sidecar;
  if (!s) return { postable: false, why: 'the track has no sidecar' };
  if (s.posting_allowed !== 'yes') return { postable: false, why: `its licence (${s.licence}) does not allow posting` };
  if (s.stand_in && s.owner_ok !== true) return { postable: false, why: 'a stand-in: the owner has not said yes' };
  return { postable: true, why: s.stand_in ? 'a stand-in the owner allowed' : 'the owner\'s track, posting allowed' };
}

/** Whether a piece may be posted, from its brief's track: { postable, why, track }. */
export function piecePosting(brief, library) {
  const ref = brief && brief.track;
  if (!ref) return { postable: true, why: 'the piece has no music', track: null };
  const t = (library.tracks || []).find((x) => x.id === ref.id) || null;
  if (!t) return { postable: false, why: `track ${ref.id} is not in the music folder`, track: null };
  const p = postingOf(t);
  // a brief that marks its track as a stand-in holds that mark, whatever the sidecar says
  if (ref.standin === true && !t.sidecar?.stand_in) return { postable: false, why: 'the brief marks its track as a stand-in', track: t };
  return { ...p, track: t };
}

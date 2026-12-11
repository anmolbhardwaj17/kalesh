// The sound mix logic on hand-made cue sheets and arrays: placement, J and L leads, the music edit on the grid, ducks,
// the silence, fades, the render and the onset finder, and every refusal. No media, no processes.
import { describe, it, expect } from 'vitest';
import { planMix, musicSegments, envelope, renderTrack, mixDown, findOnset, rmsDb, decimate, timelineBeats, trap, dbToLin, RATE, DUCK_ATTACK_F, XFADE_S } from '../src/sound.mjs';
import { masterArgs, readSoundMap, resolveSource } from '../src/mix.mjs';
import { validate } from '../src/schemas.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const FPS = 30;
const SPF = RATE / FPS; // 1600 samples per frame
// a two clip edit: 78 frames then 60, the cut at 78
const edit = { piece: 't', fps: FPS, shape: '1080x1920', clips: [{ source: 's01', in: 6, out: 84, cut: 'cut' }, { source: 's02', in: 15, out: 75, cut: 'smash' }] };
const sheet = (cues, extra = {}) => ({ piece: 't', fps: FPS, loudness_lufs: -14, cues, ...extra });
const files = (ids) => new Map(ids.map((id) => [id, `/x/${id}.wav`]));
const map = { tempo: { bpm: 120 }, beats: Array.from({ length: 40 }, (_, i) => i * 0.5), downbeats: Array.from({ length: 10 }, (_, i) => i * 2), drop: { t: 8 } };

describe('planMix', () => {
  it('a J cut starts the audio and the source lead_frames before the picture cut; an L cut carries it on', () => {
    const p = planMix(sheet([
      { id: 'st', kind: 'stem', source: 's02', at: 78, frames: 60, lead: 'J', lead_frames: 15 },
      { id: 'tail', kind: 'sfx', source: 'a', at: 40, frames: 38, lead: 'L', lead_frames: 10 },
    ]), { edit, files: files(['st', 'tail']) });
    expect(p.errors).toEqual([]);
    const [st, tail] = p.tracks;
    expect(st.start).toBe(63 * SPF);
    expect((78 * SPF - st.start) / RATE).toBeCloseTo(0.5, 9);
    // the stem's source_in defaults to its edit clip's in (15): the J lead starts it at source frame 0
    expect(st.segments).toEqual([{ at: 63 * SPF, src: 0, n: 75 * SPF }]);
    expect(tail.end).toBe(88 * SPF);
    expect(p.warnings).toEqual([]);
  });

  it('warns when a lead is not on a cut, and lists a cue with no file without refusing', () => {
    const p = planMix(sheet([{ id: 'x', kind: 'hit', source: 'nope', at: 50, frames: 10, lead: 'J', lead_frames: 5 }, { id: 'y', kind: 'hit', source: 'h', at: 78, frames: 10 }]), { edit, files: files(['y']) });
    expect(p.errors).toEqual([]);
    expect(p.missing).toEqual([{ id: 'x', kind: 'hit', source: 'nope' }]);
    expect(p.warnings[0]).toMatch(/J lead at frame 50, which is not a cut \(cuts: 78\)/);
  });

  it('refuses a J lead before frame 0, a cue past the end, an L tail past the end and a stem with too little handle', () => {
    const p = planMix(sheet([
      { id: 'a', kind: 'hit', source: 'a', at: 5, frames: 10, lead: 'J', lead_frames: 10 },
      { id: 'b', kind: 'hit', source: 'b', at: 130, frames: 20 },
      { id: 'c', kind: 'hit', source: 'c', at: 120, frames: 18, lead: 'L', lead_frames: 4 },
      { id: 'd', kind: 'stem', source: 'd', source_in: 5, at: 78, frames: 30, lead: 'J', lead_frames: 15 },
    ]), { edit, files: files(['a', 'b', 'c', 'd']) });
    expect(p.errors.map((e) => e.split(':')[0])).toEqual(['cues[0] a', 'cues[1] b', 'cues[2] c', 'cues[3] d']);
    expect(p.errors[0]).toMatch(/before frame 0/);
    expect(p.errors[1]).toMatch(/after the cut's last frame 138/);
    expect(p.errors[2]).toMatch(/L lead of 4 frames runs to frame 142/);
    expect(p.errors[3]).toMatch(/needs 10.0 more frames of source/);
  });

  it('refuses a sheet at another frame rate than the edit', () => {
    expect(planMix(sheet([{ id: 'a', kind: 'hit', source: 'a', at: 0, frames: 10 }], { fps: 25 }), { edit }).errors[0]).toMatch(/at 25 fps and the edit at 30/);
  });

  it('starts the music at a beat or so the drop lands on a frame, and refuses either with no beat map', () => {
    const at = planMix(sheet([{ id: 'm', kind: 'music', source: 'm', at: 0, frames: 138, from_beat: 4 }]), { edit, files: files(['m']), beats: new Map([['m', map]]) });
    expect(at.tracks[0].segments[0].src).toBe(2);
    const drop = planMix(sheet([{ id: 'm', kind: 'music', source: 'm', at: 0, frames: 138, drop_at: 78 }]), { edit, files: files(['m']), beats: new Map([['m', map]]) });
    expect(drop.tracks[0].segments[0].src).toBeCloseTo(8 - 78 / 30, 9);
    const none = planMix(sheet([{ id: 'm', kind: 'music', source: 'm', at: 0, frames: 138, from_beat: 4 }]), { edit, files: files(['m']), beats: new Map([['m', { tempo: null, beats: [] }]]) });
    expect(none.errors[0]).toMatch(/need the track's beat map/);
    const past = planMix(sheet([{ id: 'm', kind: 'music', source: 'm', at: 0, frames: 138, from_beat: 99 }]), { edit, files: files(['m']), beats: new Map([['m', map]]) });
    expect(past.errors[0]).toMatch(/from_beat 99 is past the beat map/);
    const early = planMix(sheet([{ id: 'm', kind: 'music', source: 'm', at: 0, frames: 138, drop_at: 300 }]), { edit, files: files(['m']), beats: new Map([['m', map]]) });
    expect(early.errors[0]).toMatch(/needs .* more frames of source/);
  });

  it('lays ducks on the bed and the music, and the silence on music, bed and stems only', () => {
    const p = planMix(sheet([
      { id: 'm', kind: 'music', source: 'm', at: 0, frames: 138 },
      { id: 'gap', kind: 'silence', at: 56, frames: 6 },
      { id: 'b', kind: 'bed', source: 'b', at: 0, frames: 138 },
      { id: 'h', kind: 'hit', source: 'h', at: 78, frames: 24, duck: { bed_db: -10, music_db: -6 } },
      { id: 'w', kind: 'whoosh', source: 'w', at: 50, frames: 20 },
    ]), { edit, files: files(['m', 'b', 'h', 'w']) });
    const by = Object.fromEntries(p.tracks.map((t) => [t.id, t]));
    expect(by.m.ducks).toEqual([{ by: 'h', db: -6, s0: 78 * SPF, s1: 102 * SPF, attack: DUCK_ATTACK_F * SPF, release: 6 * SPF }]);
    expect(by.b.ducks[0].db).toBe(-10);
    expect(by.h.ducks).toEqual([]);
    expect(by.m.mutes).toEqual([{ by: 'gap', s0: 56 * SPF, s1: 62 * SPF }]);
    expect(by.w.mutes).toEqual([]);
    expect(by.b.loop).toBe(true);
  });
});

describe('musicSegments', () => {
  it('jumps at each edit on the grid and refuses edits out of play order or past the map', () => {
    const s = musicSegments({ start: 0, end: 4 * RATE, src0: 0, edits: [{ at_beat: 2, to_beat: 8 }], beats: map.beats });
    expect(s.segments).toEqual([{ at: 0, src: 0, n: RATE }, { at: RATE, src: 4, n: 3 * RATE }]);
    const bad = musicSegments({ start: 0, end: 4 * RATE, src0: 3, edits: [{ at_beat: 2, to_beat: 8 }, { at_beat: 50, to_beat: 0 }], beats: map.beats });
    expect(bad.errors[0]).toMatch(/not after the playhead/);
    expect(bad.errors[1]).toMatch(/past the beat map/);
    const late = musicSegments({ start: 0, end: RATE, src0: 0, edits: [{ at_beat: 6, to_beat: 0 }], beats: map.beats });
    expect(late.unreached[0]).toMatch(/never reached/);
    expect(late.segments).toEqual([{ at: 0, src: 0, n: RATE }]);
  });

  it('puts the music beats on the timeline through the edit', () => {
    const t = { segments: [{ at: 0, src: 0, n: RATE }, { at: RATE, src: 4, n: RATE }] };
    expect(timelineBeats(t, map).map((b) => b.t)).toEqual([0, 0.5, 1, 1.5]);
    expect(timelineBeats(t, map).map((b) => b.down)).toEqual([true, false, true, false]);
  });
});

describe('envelope and render', () => {
  const track = (extra) => ({ start: 0, end: RATE, gain_db: -6, fade_in: 0, fade_out: 0, ducks: [], mutes: [], segments: [{ at: 0, src: 0, n: RATE }], loop: false, ...extra });
  it('holds the set gain, ramps fades and de-clicks the ends', () => {
    const e = envelope(track({ fade_in: 4800 }));
    expect(e[0]).toBe(0);
    expect(e[2400]).toBeCloseTo(dbToLin(-6) / 2, 6);
    expect(e[24000]).toBeCloseTo(dbToLin(-6), 6);
    expect(e[RATE - 1]).toBeLessThan(0.01);
  });
  it('ducks by the set depth through the hold and lets go after the release; the silence is silent', () => {
    const e = envelope(track({ ducks: [{ db: -10, s0: 20000, s1: 30000, attack: 3200, release: 9600 }], mutes: [{ s0: 40000, s1: 44000 }] }));
    expect(e[25000] / e[10000]).toBeCloseTo(dbToLin(-10), 6);
    expect(e[18400] / e[10000]).toBeCloseTo(1 - (1 - dbToLin(-10)) * 0.5, 4);
    expect(e[39700]).toBeCloseTo(e[10000], 6);
    for (const k of [40000, 42000, 44000]) expect(e[k]).toBe(0);
    expect(trap(5, 0, 10, 20, 30)).toBe(0.5);
  });
  it('renders a source at its place, loops a bed and crossfades a music edit', () => {
    const src = { L: new Float32Array(RATE).fill(0.5), R: new Float32Array(RATE).fill(0.5), from_s: 0 };
    const t = track({ start: 1000, end: 3000, gain_db: 0, segments: [{ at: 1000, src: 0, n: 2000 }] });
    const r = renderTrack(t, src);
    expect(r.raw[1000]).toBeCloseTo(0.5, 6);
    const m = mixDown([{ track: t, ...r }], 4000);
    expect(m.L[999]).toBe(0);
    expect(m.L[2000]).toBeCloseTo(0.5, 6);
    const bed = renderTrack(track({ end: 2 * RATE, gain_db: 0, loop: true, segments: [{ at: 0, src: 0, n: 2 * RATE }] }), src);
    expect(bed.raw[RATE + 100]).toBeCloseTo(0.5, 6);
    const ramp = { L: Float32Array.from({ length: RATE }, (_, k) => k / RATE), R: Float32Array.from({ length: RATE }, (_, k) => k / RATE), from_s: 0 };
    const xf = Math.round(XFADE_S * RATE);
    const ed = renderTrack(track({ end: 20000, gain_db: 0, segments: [{ at: 0, src: 0, n: 10000 }, { at: 10000, src: 0.5, n: 10000 }] }), ramp);
    expect(ed.raw[10000 + xf + 10]).toBeCloseTo((24000 + xf + 10) / RATE, 4);
    expect(ed.raw[10000 + xf / 2]).toBeCloseTo(0.5 * ((10000 + xf / 2) / RATE) + 0.5 * ((24000 + xf / 2) / RATE), 3);
  });
});

describe('measures', () => {
  it('finds a source in a mix to the sample under noise, and gives null for silence', () => {
    let seed = 1;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
    const tpl = Float32Array.from({ length: 2000 }, () => rnd());
    const mix = Float32Array.from({ length: 16000 }, () => rnd() * 0.5);
    for (let k = 0; k < tpl.length; k++) mix[5123 + k] += tpl[k];
    expect(findOnset(mix, tpl, { from: 4000, to: 7000 }).at).toBe(5123);
    expect(findOnset(mix, new Float32Array(100))).toBe(null);
  });
  it('rms and decimation', () => {
    expect(rmsDb(new Float32Array(100).fill(0.5))).toBeCloseTo(-6.02, 2);
    expect(rmsDb(new Float32Array(0))).toBe(-Infinity);
    expect([...decimate(Float32Array.from([1, 3, 5, 7, 9, 11]), 2)]).toEqual([2, 6, 10]);
  });
  it('the master pass limits at 4x the rate with its delay compensated and the auto level off', () => {
    const a = masterArgs('/p.wav', '/o.wav', 7.5, -1.5).join(' ');
    expect(a).toMatch(/volume=7\.500dB,aresample=192000,alimiter=limit=0\.84139\d:level=false:latency=true/);
    expect(a).toMatch(/pcm_s24le \/o\.wav$/);
  });
});

describe('sources and the schema rules', () => {
  it('resolves a path, a sound map id, a music track id and a plate shot id; null when none', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-sound-'));
    try {
      for (const f of ['style/hit.wav', 'piece/local.wav', 'music/build/song.mp3', 'out/plates/clip.mp4']) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), ''); }
      fs.writeFileSync(path.join(dir, 'style/sounds.json'), JSON.stringify({ sounds: { hit_low: 'hit.wav', gone: 'nothing.wav' } }));
      const sm = readSoundMap(path.join(dir, 'style'));
      expect(sm.errors).toEqual([]);
      const ctx = { pieceDir: path.join(dir, 'piece'), soundMap: sm.map, music: () => ({ tracks: [{ id: 'song', file: path.join(dir, 'music/build/song.mp3') }] }), plates: () => ({ plates: [{ shot: 's02', file: 'clip.mp4' }] }), platesFile: path.join(dir, 'out/plates/m.json') };
      expect(resolveSource({ kind: 'sfx', source: 'local.wav' }, ctx)).toBe(path.join(dir, 'piece/local.wav'));
      expect(resolveSource({ kind: 'hit', source: 'hit_low' }, ctx)).toBe(path.join(dir, 'style/hit.wav'));
      expect(resolveSource({ kind: 'hit', source: 'gone' }, ctx)).toBe(null);
      expect(resolveSource({ kind: 'music', source: 'song' }, ctx)).toBe(path.join(dir, 'music/build/song.mp3'));
      expect(resolveSource({ kind: 'stem', source: 's02' }, ctx)).toBe(path.join(dir, 'out/plates/clip.mp4'));
      expect(resolveSource({ kind: 'hit', source: 's02' }, ctx)).toBe(null);
      fs.writeFileSync(path.join(dir, 'style/sounds.json'), JSON.stringify({ sounds: ['x'] }));
      expect(readSoundMap(path.join(dir, 'style')).errors[0]).toMatch(/must be an object/);
      expect(readSoundMap(path.join(dir, 'none')).map).toEqual({});
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
  it('refuses music fields on other kinds, both start points, and a duck on a bed', () => {
    const s = sheet([
      { id: 'm', kind: 'music', source: 'm', at: 0, frames: 10, from_beat: 0, drop_at: 5 },
      { id: 'h', kind: 'hit', source: 'h', at: 0, frames: 10, edits: [{ at_beat: 1, to_beat: 0 }] },
      { id: 'b', kind: 'bed', source: 'b', at: 0, frames: 10, duck: { bed_db: -6 } },
    ]);
    expect(validate('sound', s).errors.map((e) => e.path)).toEqual(['cues[0].drop_at', 'cues[1].edits', 'cues[2].duck']);
  });
});

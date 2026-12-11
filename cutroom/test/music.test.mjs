// The music folder: track sidecars, the folder scan, length and loudness, the refusals and the posting mark.
// Every library is a scratch folder of generated tones (ffmpeg test sources); nothing here reads a project folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { validate, FREE_LICENCES } from '../src/schemas.mjs';
import { parseLoudness, parseAudioProbe } from '../src/media.mjs';
import { trackId, scanLibrary, readLibrary, postingOf, piecePosting, MIN_TRACK_S } from '../src/music.mjs';
import { readConfig } from '../src/config.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(HERE, '..', 'bin', 'cutroom.mjs');
const run = (...args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8' });

const SIDECAR = {
  title: 'Tone',
  artist: 'Test source',
  source_url: 'https://example.org/tone.wav',
  licence: 'CC-BY-4.0',
  credit: '"Tone" by Test source, CC BY 4.0',
  posting_allowed: 'yes',
  owner_ok: false,
  stand_in: true,
};
const sidecar = (over = {}) => ({ ...SIDECAR, ...over });

const scratch = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-music-')); scratch.push(d); return d; };
afterAll(() => { for (const d of scratch) fs.rmSync(d, { recursive: true, force: true }); });

/** A generated wav: a tone of `secs` seconds at `vol`, or silence when vol is 0. */
function tone(file, secs, vol = 0.5) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const src = vol > 0 ? `sine=frequency=440:duration=${secs}:sample_rate=8000` : `anullsrc=r=8000:cl=mono:d=${secs}`;
  const args = ['-v', 'error', '-nostdin', '-y', '-f', 'lavfi', '-i', src];
  if (vol > 0) args.push('-af', `volume=${vol}`);
  const r = spawnSync('ffmpeg', [...args, '-ac', '1', file]);
  if (r.status !== 0) throw new Error(String(r.stderr));
}
const put = (file, doc) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(doc, null, 2)}\n`); };

describe('track sidecar schema', () => {
  it('passes a full stand-in sidecar and an owner track', () => {
    expect(validate('track', sidecar())).toEqual({ ok: true, errors: [] });
    expect(validate('track', sidecar({ licence: 'owner', source_url: 'the owner, 2026-12', stand_in: false, credit: '', posting_allowed: 'no' })).ok).toBe(true);
    for (const l of FREE_LICENCES) expect(validate('track', sidecar({ licence: l })).ok, l).toBe(true);
  });

  const BAD = [
    ['no licence line', (d) => { delete d.licence; }, 'licence', /required/],
    ['a blank licence', (d) => { d.licence = '   '; }, 'licence', /blank/],
    ['an empty licence', (d) => { d.licence = ''; }, 'licence', /at least 1/],
    ['a non-free licence on a stand-in', (d) => { d.licence = 'CC-BY-NC-4.0'; }, 'licence', /a stand-in must carry/],
    ['the owner licence on a stand-in', (d) => { d.licence = 'owner'; }, 'licence', /a stand-in must carry/],
    ['a CC-BY track with no credit', (d) => { d.credit = ' '; }, 'credit', /required for CC-BY-4.0/],
    ['a stand-in with no web source', (d) => { d.source_url = 'my drive'; }, 'source_url', /web address/],
    ['posting allowed as maybe', (d) => { d.posting_allowed = 'maybe'; }, 'posting_allowed', /one of/],
    ['the owner allowing what the licence does not', (d) => { d.posting_allowed = 'no'; d.owner_ok = true; }, 'owner_ok', /cannot allow/],
    ['no stand_in mark', (d) => { delete d.stand_in; }, 'stand_in', /required/],
    ['an unknown field', (d) => { d.rights = 'all'; }, 'rights', /not a known field/],
  ];
  for (const [what, edit, field, msg] of BAD) {
    it(`refuses ${what} and names ${field}`, () => {
      const d = sidecar();
      edit(d);
      const r = validate('track', d);
      expect(r.ok).toBe(false);
      const e = r.errors.find((x) => x.path === field);
      expect(e, JSON.stringify(r.errors)).toBeTruthy();
      expect(e.message).toMatch(msg);
    });
  }
});

describe('media: audio probe and loudness parsing', () => {
  it('reads the audio stream and skips cover art', () => {
    const json = { streams: [{ codec_type: 'video', codec_name: 'mjpeg' }, { codec_type: 'audio', codec_name: 'mp3', sample_rate: '44100', channels: 2, duration: '200.829' }], format: { duration: '200.83' } };
    expect(parseAudioProbe(json)).toEqual({ duration_s: 200.829, codec: 'mp3', sample_rate: 44100, channels: 2 });
    expect(parseAudioProbe({ streams: [{ codec_type: 'audio', codec_name: 'pcm_s16le' }], format: { duration: '31.5' } }).duration_s).toBe(31.5);
    expect(() => parseAudioProbe({ streams: [{ codec_type: 'video' }] })).toThrow(/no audio stream/);
  });

  it('reads the ebur128 summary, not the frame lines', () => {
    const text = [
      '[Parsed_ebur128_0 @ 0x1] t: 0.4 TARGET:-23 LUFS M: -10.0 S:-120.7 I: -99.0 LUFS LRA: 0.0 LU',
      '[Parsed_ebur128_0 @ 0x1] Summary:', '', '  Integrated loudness:', '    I:         -12.6 LUFS', '    Threshold: -23.3 LUFS', '',
      '  Loudness range:', '    LRA:        13.1 LU', '    Threshold: -33.3 LUFS', '', '  True peak:', '    Peak:        0.7 dBFS',
    ].join('\n');
    expect(parseLoudness(text)).toEqual({ lufs: -12.6, lra: 13.1, true_peak_db: 0.7 });
    expect(parseLoudness('Summary:\n I: -70.0 LUFS\n')).toEqual({ lufs: -70, lra: null, true_peak_db: null });
    expect(() => parseLoudness('nothing here')).toThrow(/no integrated loudness/);
    expect(() => parseLoudness('')).toThrow(/no integrated loudness/);
  });
});

describe('music folder scan', () => {
  it('makes ids from file names', () => {
    expect(trackId('/x/Dark Fog.MP3')).toBe('dark_fog');
    expect(trackId('chillin-hard.wav')).toBe('chillin-hard');
    expect(trackId('  Ünïcode (Mix) .mp3')).toBe('n_code_mix');
    expect(trackId('___.mp3')).toBe('');
  });

  it('refuses a missing folder, loose files, bad mood names, orphan sidecars and repeated ids', () => {
    expect(scanLibrary(path.join(tmp(), 'none')).errors[0]).toMatch(/no folder at/);
    const dir = tmp();
    for (const f of ['loose.wav', 'thriller/a.wav', 'calm/A.wav', 'Bad Mood/x.wav']) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), ''); }
    fs.writeFileSync(path.join(dir, 'README.md'), '# notes');
    fs.writeFileSync(path.join(dir, 'calm', '.DS_Store'), '');
    put(path.join(dir, 'calm', 'gone.json'), sidecar());
    const lib = scanLibrary(dir);
    expect(lib.moods.map((m) => m.mood)).toEqual(['calm', 'thriller']);
    expect(lib.tracks.map((t) => `${t.mood}/${t.id}`)).toEqual(['calm/a', 'thriller/a']);
    const all = lib.errors.join('\n');
    expect(all).toMatch(/loose\.wav sits outside a mood folder/);
    expect(all).toMatch(/mood folder Bad Mood must be lower case/);
    expect(all).toMatch(/calm\/gone\.json is a sidecar with no track beside it/);
    expect(all).toMatch(/two tracks have the id a/);
    expect(lib.errors).toHaveLength(4);
  });
});

describe('music folder: length, loudness and refusals (generated tones)', () => {
  let dir;
  beforeAll(() => {
    dir = tmp();
    tone(path.join(dir, 'thriller', 'long_tone.wav'), 31);
    put(path.join(dir, 'thriller', 'long_tone.json'), sidecar({ mood: 'thriller' }));
    tone(path.join(dir, 'calm', 'short_tone.wav'), 4);
    put(path.join(dir, 'calm', 'short_tone.json'), sidecar());
    tone(path.join(dir, 'calm', 'quiet.wav'), 31, 0);
    put(path.join(dir, 'calm', 'quiet.json'), sidecar());
    tone(path.join(dir, 'hiphop', 'no_sidecar.wav'), 31);
    tone(path.join(dir, 'hiphop', 'no_licence.wav'), 31);
    const nl = sidecar();
    delete nl.licence;
    put(path.join(dir, 'hiphop', 'no_licence.json'), nl);
    tone(path.join(dir, 'hiphop', 'wrong_mood.wav'), 31);
    put(path.join(dir, 'hiphop', 'wrong_mood.json'), sidecar({ mood: 'calm' }));
    fs.mkdirSync(path.join(dir, 'bollywood'));
  });
  const byId = (lib, id) => lib.tracks.find((t) => t.id === id);

  it('measures length and integrated loudness of each track', () => {
    const lib = readLibrary(dir);
    const t = byId(lib, 'long_tone');
    expect(t.errors).toEqual([]);
    expect(t.measure.duration_s).toBeCloseTo(31, 1);
    // ffmpeg's sine source peaks at 1/8 of full scale (-18 dBFS); at volume 0.5 that is -24 dBFS, about -27.6 LUFS
    expect(t.measure.lufs).toBeGreaterThan(-30);
    expect(t.measure.lufs).toBeLessThan(-25);
    expect(t.measure.true_peak_db).toBeGreaterThan(-26);
    expect(t.measure.true_peak_db).toBeLessThan(-22);
    expect(byId(lib, 'short_tone').measure.duration_s).toBeCloseTo(4, 1);
  });

  it('refuses a short, silent, sidecar-less, licence-less or misfiled track and keeps the rest', () => {
    const lib = readLibrary(dir);
    expect(lib.ok).toBe(false);
    expect(byId(lib, 'short_tone').errors.join()).toMatch(new RegExp(`4\\.0 s, under the ${MIN_TRACK_S} s`));
    expect(byId(lib, 'quiet').errors.join()).toMatch(/is silent \(-70/);
    expect(byId(lib, 'no_sidecar').errors.join()).toMatch(/has no sidecar: write hiphop\/no_sidecar\.json/);
    expect(byId(lib, 'no_licence').errors.join()).toMatch(/sidecar hiphop\/no_licence\.json: licence is required/);
    expect(byId(lib, 'wrong_mood').errors.join()).toMatch(/mood calm but the track sits in hiphop\//);
    expect(lib.moods.find((m) => m.mood === 'bollywood').tracks).toEqual([]);
  });

  it('min_s and one mood narrow the check; an unknown mood is refused', () => {
    const calm = readLibrary(dir, { mood: 'calm', min_s: 3 });
    expect(calm.tracks.map((t) => t.id).sort()).toEqual(['quiet', 'short_tone']);
    expect(byId(calm, 'short_tone').errors).toEqual([]);
    expect(readLibrary(dir, { mood: 'qawwali', measure: false }).errors.join()).toMatch(/no mood folder qawwali/);
  });

  it('the music command prints length and loudness per track and exits 1 on a refusal', () => {
    const r = run('music', '--dir', dir);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/^ {4}ok {4}long_tone +31\.0 s +-\d+\.\d LUFS +TP -\d+\.\d dBFS +CC-BY-4\.0 +stand-in +posting no \(a stand-in: the owner has not said yes\)$/m);
    expect(r.stdout).toMatch(/^ {4}FAIL {2}no_licence /m);
    expect(r.stdout).toMatch(/bollywood \(0\) {2}empty/);
    expect(r.stdout).toMatch(/cutroom music: 5 problems/);
    const ok = run('music', '--dir', dir, '--mood', 'thriller');
    expect(ok.status).toBe(0);
    expect(ok.stdout).toMatch(/all tracks ok/);
  });
});

describe('the posting mark', () => {
  const t = (over = {}, errors = []) => ({ id: 'x', sidecar: sidecar(over), errors });
  it('a stand-in is not for posting until the licence allows it and the owner says so', () => {
    expect(postingOf(t())).toEqual({ postable: false, why: 'a stand-in: the owner has not said yes' });
    expect(postingOf(t({ owner_ok: true })).postable).toBe(true);
    expect(postingOf(t({ posting_allowed: 'no', owner_ok: false })).why).toMatch(/does not allow posting/);
    expect(postingOf(t({ stand_in: false, licence: 'owner' })).postable).toBe(true);
    expect(postingOf(t({ owner_ok: true }, ['is silent'])).why).toBe('the track is refused');
    expect(postingOf({ id: 'x', sidecar: null, errors: [] }).postable).toBe(false);
    expect(postingOf(null).postable).toBe(false);
  });

  it('a piece follows its brief track', () => {
    const lib = { tracks: [{ ...t(), id: 'hit' }, { ...t({ stand_in: false, licence: 'owner' }), id: 'mine' }] };
    expect(piecePosting({ track: { id: 'hit', standin: true } }, lib).postable).toBe(false);
    expect(piecePosting({ track: { id: 'mine' } }, lib).postable).toBe(true);
    expect(piecePosting({ track: { id: 'mine', standin: true } }, lib).why).toMatch(/brief marks its track as a stand-in/);
    expect(piecePosting({ track: { id: 'gone' } }, lib).why).toMatch(/not in the music folder/);
    expect(piecePosting({}, lib)).toEqual({ postable: true, why: 'the piece has no music', track: null });
  });
});

describe('music command flags and config', () => {
  it('a wrong flag or a bad combination prints the usage and exits 2', () => {
    for (const args of [['music', '--wrong', 'x'], ['music', '--dir'], ['music', '--dir', 'a', '--config', 'b'], ['music', '--piece', 'p'], ['music', '--min-s', 'abc'], ['music', 'extra']]) {
      const r = run(...args);
      expect(r.status, args.join(' ')).toBe(2);
      expect(r.stderr).toMatch(/cutroom music \[--config <file> \| --dir <folder>\]/);
    }
  });

  it('the config names the music folder, or it defaults to the style pack', () => {
    const dir = tmp();
    put(path.join(dir, 'a.json'), { adapter: 'footage', style: './style', pieces: './p', output: './o' });
    put(path.join(dir, 'b.json'), { adapter: 'footage', style: './style', pieces: './p', output: './o', music: './tracks' });
    put(path.join(dir, 'c.json'), { adapter: 'footage', style: './style', pieces: './p', output: './o', music: 3 });
    expect(readConfig(path.join(dir, 'a.json')).paths.music).toBe(path.join(dir, 'style', 'music'));
    expect(readConfig(path.join(dir, 'b.json')).paths.music).toBe(path.join(dir, 'tracks'));
    expect(readConfig(path.join(dir, 'c.json')).errors).toContain('config: music must be a path');
  });

  it('--piece marks a piece cut to a stand-in as not for posting', () => {
    const dir = tmp();
    put(path.join(dir, 'cutroom.config.json'), { adapter: 'footage', style: './style', pieces: './pieces', output: './out', music: './music' });
    tone(path.join(dir, 'music', 'calm', 'bed.wav'), 2);
    put(path.join(dir, 'music', 'calm', 'bed.json'), sidecar());
    put(path.join(dir, 'pieces', 'p1', 'brief.json'), { track: { id: 'bed', mood: 'calm', standin: true } });
    const r = run('music', '--config', path.join(dir, 'cutroom.config.json'), '--min-s', '1', '--piece', 'p1');
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/piece p1: NOT FOR POSTING \(a stand-in: the owner has not said yes\)/);
    const gone = run('music', '--config', path.join(dir, 'cutroom.config.json'), '--min-s', '1', '--piece', 'p9');
    expect(gone.status).toBe(1);
    expect(gone.stdout).toMatch(/piece p9: no brief/);
  });
});

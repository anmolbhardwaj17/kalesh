import { describe, it, expect } from 'vitest';
import {
  validateStoryboard, planTimeline, shotGameArgs, findMarkers, contactTimes, pacing, textOf, textWindow, fitTextSize, soundPlan, audioGraph,
  videoGraph, resolveAudio, captionText,
} from './reel_lib.mjs';

const key = (t) => ({ t, pos: [0, 10, 0], look: [0, 0, -50] });
const sb = (shots, extra = {}) => ({ date: '2026-11-15', shots, ...extra });

describe('validateStoryboard', () => {
  it('accepts game and still shots', () => {
    const v = validateStoryboard(sb([{ id: 'a', duration_s: 2, keys: [key(0), key(2)] }, { id: 'b', duration_s: 1.5, kind: 'draw', image: 'x.png' }]));
    expect(v.errors).toEqual([]);
  });
  it('names missing keys, bad cuts, duplicate ids and long shots', () => {
    const v = validateStoryboard(sb([{ id: 'a', duration_s: 5, keys: [] }, { id: 'a', duration_s: 1, cut_in: 'spin', keys: [key(0)] }]));
    expect(v.errors.join('|')).toMatch(/needs camera keys/);
    expect(v.warnings.join('|')).toMatch(/cut_in spin.*hard/);
    expect(v.errors.join('|')).toMatch(/used twice/);
    expect(v.warnings.join('|')).toMatch(/over the 4 s/);
  });
});

describe('planTimeline', () => {
  it('lays hard cuts end to end and adds the title after a breath', () => {
    const p = planTimeline(sb([{ id: 'a', duration_s: 1, keys: [key(0)] }, { id: 'b', duration_s: 2, keys: [key(0)] }]));
    expect(p.shots.map((s) => [s.start, s.frames])).toEqual([[0, 60], [60, 120]]);
    expect(p.title.start).toBe(180);
    expect(p.title.showAt).toBe(195);
    expect(p.total).toBe(180 + p.title.frames);
  });
  it('overlaps whip and wipe transitions with the outgoing shot', () => {
    const p = planTimeline(sb([{ id: 'a', duration_s: 1, keys: [key(0)] }, { id: 'b', duration_s: 1, cut_in: 'wipe', keys: [key(0)] }]), { title: false });
    expect(p.shots[1].overlap).toBe(24);
    expect(p.shots[1].start).toBe(36);
    expect(p.total).toBe(96);
  });
  it('snaps every cut to the beat grid', () => {
    const p = planTimeline(sb([{ id: 'a', duration_s: 1.1, keys: [key(0)] }, { id: 'b', duration_s: 0.9, cut_in: 'whip', keys: [key(0)] }, { id: 'c', duration_s: 1, keys: [key(0)] }], { bpm: 120 }));
    const beat = 30; // 120 bpm at 60 fps
    expect(p.beatFrames).toBe(beat);
    for (const [i, s] of p.shots.entries()) if (i > 0) expect((s.start + s.overlap / 2) % beat).toBe(0);
    expect(p.title.showAt % beat).toBe(0);
    expect(p.title.showAt - p.title.start).toBeGreaterThanOrEqual(6);
  });
});

describe('shotGameArgs', () => {
  it('maps presets and hours and puts stills in the scaffold', () => {
    expect(shotGameArgs({ time_of_day: 'golden', keys: [] })).toContain('--light=golden');
    expect(shotGameArgs({ time_of_day: 18.2, keys: [] })).toContain('--time=18.2');
    expect(shotGameArgs({ keys: [{ t: 0, pos: [0, 0, 0], hour: 17 }] })).toContain('--time=17');
    expect(shotGameArgs({ kind: 'draw', image: 'a.png' })).toContain('--scene=scaffold');
  });
});

describe('findMarkers', () => {
  it('keeps the frames between the last two magenta runs', () => {
    const g = [40, 50, 60];
    const m = [255, 0, 255];
    const f = [g, g, m, g, g, g, m, g];
    expect(findMarkers(f)).toMatchObject({ first: 3, last: 5, count: 3 });
    expect(findMarkers([g, m, g]).error).toMatch(/1 marker/);
  });
});

describe('contactTimes and pacing', () => {
  it('lists a frame every half second plus each shot edge, once each', () => {
    const p = planTimeline(sb([{ id: 'a', duration_s: 1, keys: [key(0)] }, { id: 'b', duration_s: 1, keys: [key(0)] }]), { title: false });
    const t = contactTimes(p);
    const frames = t.map((x) => x.frame);
    expect(frames).toEqual([...new Set(frames)].sort((x, y) => x - y));
    expect(frames).toEqual(expect.arrayContaining([0, 30, 59, 60, 90, 119]));
    expect(t.find((x) => x.frame === 60).label).toMatch(/b first/);
  });
  it('passes even 60 fps steps and fails a dropped frame', () => {
    const even = Array.from({ length: 120 }, (_, i) => i / 60);
    expect(pacing(even, 60, 120).ok).toBe(true);
    const dropped = even.filter((_, i) => i !== 50);
    expect(pacing(dropped, 60, 119).even).toBe(false);
    expect(pacing(even, 60, 121).countOk).toBe(false);
  });
});

describe('text and sound', () => {
  it('shows a string line for the whole shot', () => {
    expect(textOf({ text: 'Middle Circle' }, 120)).toMatchObject({ text: 'Middle Circle', at_s: 0.12, pos: 'lower' });
    expect(textOf({}, 120)).toBe(null);
  });
  it('places ambience, spot effects, whooshes and the title impact, and skips missing files', () => {
    const board = sb([{ id: 'a', duration_s: 1, keys: [key(0)], sfx: [{ id: 'sfx_reel_horn_burst', at_s: 0.4 }] },
      { id: 'b', duration_s: 1, cut_in: 'whip', keys: [key(0)] }], { ambience: 'sfx_reel_city_ambience' });
    const plan = planTimeline(board);
    const have = new Set(['sfx_reel_city_ambience', 'sfx_reel_impact']);
    const sp = soundPlan(board, plan, (id) => (have.has(id) ? `/a/${id}.wav` : null));
    expect(sp.items.map((x) => x.kind)).toEqual(['ambience', 'impact']);
    expect(sp.missing).toEqual(['sfx_reel_horn_burst', 'sfx_reel_whoosh']);
    expect(sp.ducks).toEqual([plan.title.showAt / 60]);
    const ag = audioGraph(sp, 5);
    expect(ag.graph).toMatch(/anullsrc/);
    expect(ag.graph).toMatch(/\[5:a\]/);
    // the looped ambience takes 4 argument words but is one input: the impact is input 6, not 9
    expect(ag.graph).toMatch(/\[6:a\]/);
    expect(ag.graph).not.toMatch(/\[9:a\]/);
    expect(ag.inputs).toContain('-stream_loop');
    // with no files at all the layer is still there (silence)
    const none = audioGraph(soundPlan(board, plan, () => null), 3);
    expect(none.inputs).toEqual([]);
    expect(none.graph).toMatch(/amix=inputs=1/);
  });
  it('resolves audio from the manifest or the audio folder', () => {
    const exists = (p) => p === '/r/public/assets/audio/sfx_x.wav' || p === '/r/public/assets/audio/sfx_y.ogg';
    expect(resolveAudio('sfx_x', { root: '/r', manifest: { audio: { sfx_x: { path: 'assets/audio/sfx_x.wav' } } }, exists })).toBe('/r/public/assets/audio/sfx_x.wav');
    expect(resolveAudio('sfx_y', { root: '/r', manifest: {}, exists })).toBe('/r/public/assets/audio/sfx_y.ogg');
    expect(resolveAudio('sfx_z', { root: '/r', manifest: {}, exists })).toBe(null);
  });
  it('writes the caption with credits', () => {
    expect(captionText({ caption: 'CP, real and game.', credits: ['Satellite: Esri World Imagery'] })).toBe('CP, real and game.\n\nCredits:\n- Satellite: Esri World Imagery\n');
  });
});

describe('videoGraph', () => {
  it('chains concat, xfade, flash, title and text overlays', () => {
    const board = sb([{ id: 'a', duration_s: 1, keys: [key(0)] }, { id: 'b', duration_s: 1, cut_in: 'whip', keys: [key(0)] },
      { id: 'c', duration_s: 1, cut_in: 'flash', keys: [key(0)] }, { id: 'd', duration_s: 1, cut_in: 'wipe', keys: [key(0)] }]);
    const plan = planTimeline(board);
    const g = videoGraph(plan, { w: 1080, h: 1920, titleInput: 4, overlays: [{ input: 5, at_s: 0.1, dur_s: 0.8 }] });
    expect(g.graph).toMatch(/xfade=transition=slideleft/);
    expect(g.graph).toMatch(/xfade=transition=wipeleft/);
    expect(g.graph).toMatch(/dblur/);
    expect(g.graph).toMatch(/color=c=white/);
    expect(g.graph).toMatch(/\[4:v\]trim/);
    expect(g.graph).toMatch(/\[5:v\]format=rgba/);
    expect(g.graph).toMatch(new RegExp(`trim=end_frame=${plan.total}\\[vout\\]$`));
  });
});

describe('text placement', () => {
  it('keeps lines clear of wipes and whips so two never stack', () => {
    const plan = planTimeline(sb([
      { id: 'a', duration_s: 1.6, keys: [key(0)], text: 'first' },
      { id: 'b', duration_s: 1.6, cut_in: 'wipe', keys: [key(0)], text: 'second' },
    ]), { title: false });
    const a = textWindow(plan, 0, textOf({ text: 'first' }, plan.shots[0].frames));
    const b = textWindow(plan, 1, textOf({ text: 'second' }, plan.shots[1].frames));
    expect(a.at_s + a.dur_s).toBeLessThanOrEqual(plan.shots[1].start / 60);
    expect(b.at_s).toBeGreaterThanOrEqual((plan.shots[1].start + plan.shots[1].overlap) / 60);
  });
  it('shrinks a long line to fit the frame width', () => {
    expect(fitTextSize('Short', 64, 1080)).toBe(64);
    const s = fitTextSize('Every road measured from satellite', 64, 1080);
    expect(s).toBeLessThan(64);
    expect(34 * s * 0.58).toBeLessThanOrEqual(1080 * 0.86 + 1e-6);
  });
});

describe('editing vocabulary', () => {
  const shots = (cuts) => cuts.map((c, i) => ({ id: `s${i}`, duration_s: 1, keys: [key(0)], cut_in: c }));
  it('plays an unknown cut as hard, with a warning', () => {
    const board = sb(shots(['hard', 'zoomy']));
    const v = validateStoryboard(board);
    expect(v.errors).toEqual([]);
    expect(v.warnings.join(' ')).toMatch(/zoomy.*hard/);
    expect(planTimeline(board).shots[1].cut).toBe('hard');
  });
  it('builds punch, invisible, impact and hold into the video graph', () => {
    const board = sb(shots(['hard', 'punch', 'invisible', 'impact', 'hold']));
    board.shots[3].impact = 'title';
    board.shots[4].hold_s = 0.25;
    const plan = planTimeline(board);
    expect(plan.shots[2].overlap).toBe(6);
    expect(plan.shots[3].impact).toEqual({ frames: 2, kind: 'title' });
    expect(plan.shots[4].hold).toBe(15);
    const g = videoGraph(plan, { w: 108, h: 192, titleInput: 5, titleStillInput: 6 }).graph;
    expect(g).toMatch(/\[0:v\][^;]*zoompan=z='if\(gte\(in,50\)/); // punch-in on the last 10 frames of shot 0
    expect(g).toMatch(/\[1:v\][^;]*zoompan=z='if\(lt\(in,14\)/); // pull-out at the start of shot 1
    expect(g).toMatch(/xfade=transition=hblur/);
    expect(g).toMatch(/\[6:v\][^;]*trim=end_frame=2/);
    expect(g).toMatch(/\[4:v\][^;]*loop=loop=14:size=1:start=0/);
  });
  it('J cut leads a shot\'s first sounds before its picture, L cut carries them after', () => {
    const board = sb([
      { id: 'a', duration_s: 1, keys: [key(0)] },
      { id: 'b', duration_s: 1, keys: [key(0)], audio_lead_s: 0.4, audio_tail_s: 0.5, sfx: [{ id: 'x', at_s: 0 }, { id: 'y', at_s: 0.5 }] },
      { id: 'c', duration_s: 1, keys: [key(0)], sfx: [{ id: 'x', at_s: 0.2 }] },
    ], { title: false });
    const plan = planTimeline(board);
    const sp = soundPlan(board, plan, (id) => `/a/${id}.wav`);
    const [x, y, z] = sp.items.filter((i) => i.kind === 'spot');
    expect(x.at_s).toBeCloseTo(0.6, 5); // 0.4 s before b's picture at 1.0 s
    expect(y.at_s).toBeCloseTo(1.5, 5); // a mid-shot sound stays on its picture
    expect(x.at_s + x.dur_s).toBeCloseTo(2.5, 5); // L cut: 0.5 s past b's last frame
    expect(z.at_s + z.dur_s).toBeCloseTo(3 + 0.12, 5); // no L cut: a short release
    expect(audioGraph(sp, 3).graph).toMatch(/afade=t=in/);
  });
  it('adds an impact sound on an impact cut', () => {
    const board = sb(shots(['hard', 'impact']), { title: false });
    const sp = soundPlan(board, planTimeline(board), (id) => `/a/${id}.wav`);
    expect(sp.items.find((i) => i.kind === 'impact').at_s).toBeCloseTo(1, 5);
  });
});

// The sound plan moved untouched from reel_lib.mjs (P2-488); these are its old tests on a hand-made timeline.
import { describe, it, expect } from 'vitest';
import { soundPlan, audioGraph, resolveAudio } from './audio.mjs';

const key = { t: 0, pos: [0, 10, 0] };
const sb = (shots, extra = {}) => ({ date: '2026-11-15', shots, ...extra });
/** Shots of 1 s end to end with hard cuts (or the cut each names), plus a title 0.25 s after the last. */
function plan(board, { title = true, overlap = {} } = {}) {
  const shots = board.shots.map((s, i) => ({ id: s.id, start: i * 60 - (overlap[s.cut_in] || 0) * (i > 0 ? 1 : 0), frames: 60, cut: s.cut_in || 'hard', overlap: i > 0 ? overlap[s.cut_in] || 0 : 0 }));
  const end = shots.length * 60;
  return { shots, total: title ? end + 90 : end, title: title ? { start: end, frames: 90, showAt: end + 15 } : null };
}

describe('soundPlan', () => {
  it('places ambience, spot effects, whooshes and the title impact, and skips missing files', () => {
    const board = sb([{ id: 'a', duration_s: 1, keys: [key], sfx: [{ id: 'sfx_reel_horn_burst', at_s: 0.4 }] },
      { id: 'b', duration_s: 1, cut_in: 'whip', keys: [key] }], { ambience: 'sfx_reel_city_ambience' });
    const p = plan(board, { overlap: { whip: 8 } });
    const have = new Set(['sfx_reel_city_ambience', 'sfx_reel_impact']);
    const sp = soundPlan(board, p, (id) => (have.has(id) ? `/a/${id}.wav` : null));
    expect(sp.items.map((x) => x.kind)).toEqual(['ambience', 'impact']);
    expect(sp.missing).toEqual(['sfx_reel_horn_burst', 'sfx_reel_whoosh']);
    expect(sp.ducks).toEqual([p.title.showAt / 60]);
    const ag = audioGraph(sp, 5);
    expect(ag.graph).toMatch(/anullsrc/);
    expect(ag.graph).toMatch(/\[5:a\]/);
    // the looped ambience takes 4 argument words but is one input: the impact is input 6, not 9
    expect(ag.graph).toMatch(/\[6:a\]/);
    expect(ag.graph).not.toMatch(/\[9:a\]/);
    expect(ag.inputs).toContain('-stream_loop');
    const none = audioGraph(soundPlan(board, p, () => null), 3);
    expect(none.inputs).toEqual([]);
    expect(none.graph).toMatch(/amix=inputs=1/);
  });
  it('J cut leads a shot\'s first sounds before its picture, L cut carries them after', () => {
    const board = sb([
      { id: 'a', duration_s: 1, keys: [key] },
      { id: 'b', duration_s: 1, keys: [key], audio_lead_s: 0.4, audio_tail_s: 0.5, sfx: [{ id: 'x', at_s: 0 }, { id: 'y', at_s: 0.5 }] },
      { id: 'c', duration_s: 1, keys: [key], sfx: [{ id: 'x', at_s: 0.2 }] },
    ]);
    const sp = soundPlan(board, plan(board, { title: false }), (id) => `/a/${id}.wav`);
    const [x, y, z] = sp.items.filter((i) => i.kind === 'spot');
    expect(x.at_s).toBeCloseTo(0.6, 5);
    expect(y.at_s).toBeCloseTo(1.5, 5);
    expect(x.at_s + x.dur_s).toBeCloseTo(2.5, 5);
    expect(z.at_s + z.dur_s).toBeCloseTo(3 + 0.12, 5);
    expect(audioGraph(sp, 3).graph).toMatch(/afade=t=in/);
  });
  it('adds an impact sound on an impact cut', () => {
    const board = sb([{ id: 'a', duration_s: 1, keys: [key] }, { id: 'b', duration_s: 1, keys: [key], cut_in: 'impact' }]);
    const sp = soundPlan(board, plan(board, { title: false }), (id) => `/a/${id}.wav`);
    expect(sp.items.find((i) => i.kind === 'impact').at_s).toBeCloseTo(1, 5);
  });
  it('resolves audio from the manifest or the audio folder', () => {
    const exists = (p) => p === '/r/public/assets/audio/sfx_x.wav' || p === '/r/public/assets/audio/sfx_y.ogg';
    expect(resolveAudio('sfx_x', { root: '/r', manifest: { audio: { sfx_x: { path: 'assets/audio/sfx_x.wav' } } }, exists })).toBe('/r/public/assets/audio/sfx_x.wav');
    expect(resolveAudio('sfx_y', { root: '/r', manifest: {}, exists })).toBe('/r/public/assets/audio/sfx_y.ogg');
    expect(resolveAudio('sfx_z', { root: '/r', manifest: {}, exists })).toBe(null);
  });
});

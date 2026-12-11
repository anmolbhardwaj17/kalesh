// Pure logic of the footage adapter and its sheets: clip ids, the sidecar, in and out points, handles, fit, shots.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { clipId, listClips, checkSidecar, resolveRange, plateRange, fitFor, shotClips } from '../adapters/footage/index.mjs';
import { thumbFrames, fitThumb, tcLabel, thumbSizeFor, MAX_W } from '../adapters/footage/shotlog.mjs';
import { textWidth } from '../src/raster.mjs';

const IDS = ['roof_dusk', 'street_day'];
const P30 = { frames: 90, fps: 30 };
const WHERE = { sidecar: 'sidecar: clips.x', shot: 'shots[0].capture' };

describe('clip ids and the clips folder', () => {
  it('makes an id from a file name', () => {
    expect(clipId('Roof Dusk.MP4')).toBe('roof_dusk');
    expect(clipId('take-02 (best).mov')).toBe('take-02_best');
    expect(clipId('/a/b/__x__.mp4')).toBe('x');
    expect(clipId('!!!.mp4')).toBe('');
  });

  it('lists only video files, sorted by id, and refuses an empty id', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-list-'));
    try {
      for (const f of ['b.mp4', 'A.mov', 'notes.txt', 'c.wav', 'd.MKV']) fs.writeFileSync(path.join(dir, f), '');
      fs.mkdirSync(path.join(dir, 'e.mp4'));
      expect(listClips(dir).map((c) => [c.id, c.name])).toEqual([['a', 'A.mov'], ['b', 'b.mp4'], ['d', 'd.MKV']]);
      fs.writeFileSync(path.join(dir, '!!.mp4'), '');
      expect(() => listClips(dir)).toThrow('footage: !!.mp4 gives an empty clip id');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the sidecar', () => {
  it('passes a good sidecar and keeps the banned reasons', () => {
    const s = checkSidecar({ about: 'x', handles: 6, clips: { roof_dusk: { what: 'roofs', tags: ['dusk'], in: 3, out: '00:00:02:00' } }, banned: [{ id: 'street_day', why: 'a face' }] }, IDS);
    expect(s.errors).toEqual([]);
    expect(s.handles).toBe(6);
    expect([...s.banned]).toEqual([['street_day', 'a face']]);
    expect(checkSidecar({ banned: ['street_day'] }, IDS).banned.get('street_day')).toBe('');
  });

  it('names every bad field', () => {
    const s = checkSidecar({ colour: 1, handles: 1.5, clips: { nope: {}, roof_dusk: { what: 3, tags: 'x', in: 'soon', speed: 2 } }, banned: [{ id: 'gone' }, {}] }, IDS);
    expect(s.errors).toEqual([
      'sidecar: colour is not a known field (fields: about, handles, clips, banned)',
      'sidecar: handles must be a whole number of frames, 0 to 240',
      'sidecar: clips.nope names no clip (clips: roof_dusk, street_day)',
      'sidecar: clips.roof_dusk.speed is not a known field (fields: what, tags, in, out)',
      'sidecar: clips.roof_dusk.what must be a string',
      'sidecar: clips.roof_dusk.tags must be a list of strings',
      'sidecar: clips.roof_dusk.in must be a frame number or a timecode HH:MM:SS:FF',
      'sidecar: banned[0].id gone names no clip (clips: roof_dusk, street_day)',
      'sidecar: banned[1] needs an id',
    ]);
    expect(checkSidecar([], IDS).errors).toEqual(['sidecar: (root) must be a JSON object']);
    expect(checkSidecar({ clips: [] }, IDS).errors[0]).toMatch(/clips must be an object/);
    expect(checkSidecar({ banned: {} }, IDS).errors[0]).toMatch(/banned must be a list/);
  });
});

describe('in, out and handles', () => {
  it('takes the shot first, then the sidecar, then the whole clip', () => {
    expect(resolveRange(undefined, undefined, P30, WHERE)).toEqual({ in: 0, out: 90 });
    expect(resolveRange({ in: 6, out: 84 }, undefined, P30, WHERE)).toEqual({ in: 6, out: 84 });
    expect(resolveRange({ in: 6, out: 84 }, { clip: 'x', in: '00:00:01:00' }, P30, WHERE)).toEqual({ in: 30, out: 84 });
  });

  it('refuses out past the clip, in at the end, out before in, and a bad timecode, naming the field', () => {
    expect(() => resolveRange({ out: 91 }, null, P30, WHERE)).toThrow("sidecar: clips.x.out 91 is past the clip's 90 frames");
    expect(() => resolveRange(null, { in: 90 }, P30, WHERE)).toThrow("shots[0].capture.in 90 is past the clip's 90 frames");
    expect(() => resolveRange({ in: 40 }, { out: 40 }, P30, WHERE)).toThrow('shots[0].capture.out 40 must be after in 40');
    expect(() => resolveRange(null, { in: '00:00:00:45' }, P30, WHERE)).toThrow('shots[0].capture.in "00:00:00:45" is not a frame number or a timecode');
  });

  it('widens the plate by the handles, clamped to the clip', () => {
    expect(plateRange(30, 60, 90, 12)).toEqual({ plate_in: 18, plate_out: 72, head: 12, tail: 12 });
    expect(plateRange(5, 88, 90, 12)).toEqual({ plate_in: 0, plate_out: 90, head: 5, tail: 2 });
    expect(plateRange(0, 90, 90, 0)).toEqual({ plate_in: 0, plate_out: 90, head: 0, tail: 0 });
  });

  it('says native when the clip fits the shape and reframe when it does not', () => {
    expect(fitFor(540, 960, '1080x1920')).toBe('native');
    expect(fitFor(960, 540, '1080x1920')).toBe('reframe');
    expect(fitFor(1920, 1080, '1920x1080')).toBe('native');
    expect(fitFor(1440, 1080, '1920x1080')).toBe('reframe');
  });
});

describe('plan shots', () => {
  const clips = new Map(IDS.map((id) => [id, { id }]));
  it('returns the clip of each shot', () => {
    expect(shotClips({ shots: [{ id: 'a', capture: { clip: 'roof_dusk' } }, { capture: { clip: 'street_day', in: 3 } }] }, clips, new Map()))
      .toEqual([{ shot: 'a', index: 0, clip: 'roof_dusk', capture: { clip: 'roof_dusk' } }, { shot: 'shot2', index: 1, clip: 'street_day', capture: { clip: 'street_day', in: 3 } }]);
  });

  it('refuses every bad shot in one message', () => {
    const plan = { shots: [{ id: 'a' }, { id: 'b', capture: { clip: 'street_day' } }, { id: 'c', capture: { clip: 'x' } }] };
    expect(() => shotClips(plan, clips, new Map([['street_day', '']]))).toThrow('footage: shots[0].capture.clip is required: the clip this shot uses; shots[1].capture.clip street_day is banned; shots[2].capture.clip x names no clip (clips: roof_dusk, street_day)');
    expect(() => shotClips(null, clips, new Map())).toThrow('footage: the plan has no shots');
  });
});

describe('sheet layout', () => {
  it('spreads thumbs from the first frame to the last', () => {
    expect(thumbFrames(90, 6)).toEqual([0, 18, 36, 53, 71, 89]);
    expect(thumbFrames(3, 6)).toEqual([0, 1, 2]);
    expect(thumbFrames(1, 6)).toEqual([0]);
    expect(thumbFrames(0, 6)).toEqual([]);
  });

  it('keeps thumbs in shape and every sheet under the width cap', () => {
    expect(fitThumb(960, 540, 200, 150)).toEqual({ w: 200, h: 112 });
    expect(fitThumb(540, 960, 200, 150)).toEqual({ w: 84, h: 150 });
    for (const [w, h] of [[960, 540], [540, 960], [3840, 2160], [1080, 1920], [100, 100]]) {
      const t = thumbSizeFor({ width: w, height: h });
      const cols = w >= h ? 3 : 6;
      expect(32 + cols * t.w + (cols - 1) * 12, `${w}x${h}`).toBeLessThanOrEqual(MAX_W);
    }
  });

  it('shortens a timecode label until it fits the thumb', () => {
    expect(tcLabel('00:00:01:15', 200)).toEqual(['00:00:01:15', 2]);
    expect(tcLabel('00:00:01:15', 100)).toEqual(['00:01:15', 2]);
    expect(tcLabel('00:00:01:15', 84)).toEqual(['01:15', 2]);
    const [l, sc] = tcLabel('00:00:01:15', 60);
    expect(textWidth(l, sc)).toBeLessThanOrEqual(60);
  });
});

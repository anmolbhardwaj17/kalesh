// Pure logic of the media, motion and raster helpers: no ffmpeg run, hand-made probe data and frames.
import zlib from 'node:zlib';
import { describe, it, expect } from 'vitest';
import { parseRate, parseProbe, timecode, parseFrameRef } from '../src/media.mjs';
import { frameDiff, motionPerSecond, mean } from '../src/motion.mjs';
import { Raster, glyph, textWidth, encodePng, pngSize, crc32, resize, GLYPH_W, GLYPH_H } from '../src/raster.mjs';

const video = (o = {}) => ({ codec_type: 'video', codec_name: 'h264', width: 960, height: 540, r_frame_rate: '30/1', avg_frame_rate: '30/1', nb_frames: '90', duration: '3.000000', ...o });

describe('media: rates, probe data and timecodes', () => {
  it('parses frame rates', () => {
    expect(parseRate('30/1')).toBe(30);
    expect(parseRate('30000/1001')).toBeCloseTo(29.97, 2);
    expect(parseRate('25')).toBe(25);
    expect(parseRate(24)).toBe(24);
    expect(parseRate('0/0')).toBe(0);
    expect(parseRate('abc')).toBe(0);
    expect(parseRate(undefined)).toBe(0);
  });

  it('reads the first video stream: size, fps, frames, length, audio', () => {
    expect(parseProbe({ streams: [video(), { codec_type: 'audio' }] })).toEqual({ width: 960, height: 540, fps: 30, fps_text: '30/1', frames: 90, duration_s: 3, codec: 'h264', has_audio: true, rotation: 0 });
  });

  it('swaps width and height for a clip shot turned 90 degrees (phone footage)', () => {
    const p = parseProbe({ streams: [video({ side_data_list: [{ rotation: -90 }] })] });
    expect([p.width, p.height, p.rotation]).toEqual([540, 960, 270]);
    expect(parseProbe({ streams: [video({ tags: { rotate: '180' } })] })).toMatchObject({ width: 960, rotation: 180 });
  });

  it('counts frames from packets, then from the length, when the container has no count', () => {
    expect(parseProbe({ streams: [video({ nb_frames: undefined, nb_read_packets: '75' })] }).frames).toBe(75);
    expect(parseProbe({ streams: [video({ nb_frames: undefined, duration: undefined })], format: { duration: '2.0' } }).frames).toBe(60);
  });

  it('prefers the mean rate when the stream rate is a tick rate', () => {
    expect(parseProbe({ streams: [video({ r_frame_rate: '90000/1', avg_frame_rate: '24/1' })] }).fps).toBe(24);
  });

  it('refuses a file with no video stream, or only cover art', () => {
    expect(() => parseProbe({ streams: [{ codec_type: 'audio' }] })).toThrow('media: no video stream');
    expect(() => parseProbe({ streams: [video({ disposition: { attached_pic: 1 } })] })).toThrow('media: no video stream');
    expect(() => parseProbe({ streams: [video({ r_frame_rate: '0/0', avg_frame_rate: '0/0' })] })).toThrow('no frame rate');
  });

  it('writes and reads timecodes at the nominal rate', () => {
    expect(timecode(0, 30)).toBe('00:00:00:00');
    expect(timecode(45, 30)).toBe('00:00:01:15');
    expect(timecode(90 * 60 * 25 + 3, 25)).toBe('01:30:00:03');
    expect(timecode(30, 29.97)).toBe('00:00:01:00');
    expect(parseFrameRef('00:00:01:15', 30)).toBe(45);
    expect(parseFrameRef('01:15', 30)).toBe(45);
    expect(parseFrameRef('1:00:15', 24)).toBe(1455);
    expect(parseFrameRef(12, 30)).toBe(12);
  });

  it('refuses a bad frame reference', () => {
    for (const v of [-1, 1.5, '00:00:00:30', '00:61:00:00', 'abc', '10', '1:2:3:4:5', null]) expect(parseFrameRef(v, 30), String(v)).toBe(null);
  });
});

describe('motion energy', () => {
  it('measures the mean absolute difference as a share of full range', () => {
    expect(frameDiff(Buffer.from([0, 0, 0, 0]), Buffer.from([0, 0, 0, 0]))).toBe(0);
    expect(frameDiff(Buffer.from([0, 0, 0, 0]), Buffer.from([255, 255, 255, 255]))).toBe(1);
    expect(frameDiff(Buffer.from([0, 0]), Buffer.from([255, 0]))).toBe(0.5);
    expect(() => frameDiff(Buffer.from([0]), Buffer.from([0, 0]))).toThrow('frames differ in size');
  });

  it('groups frame differences by whole second, the first frame having none', () => {
    const diffs = [0, ...new Array(29).fill(0.1), ...new Array(30).fill(0.3), ...new Array(15).fill(0.2)];
    expect(motionPerSecond(diffs, 30)).toEqual([0.1, 0.3, 0.2]);
    expect(motionPerSecond([0], 30)).toEqual([0]);
    expect(motionPerSecond(new Array(48).fill(0.5).map((v, i) => (i ? v : 0)), 24, 72)).toEqual([0.5, 0.5, 0]);
    expect(mean([0.1, 0.3, 0.2])).toBe(0.2);
    expect(mean([])).toBe(0);
  });
});

describe('raster: font, resize and PNG', () => {
  it('has a 5x7 glyph for every character it draws and a box for the rest', () => {
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 :.,-_/()%+=#><|?!\'') expect(glyph(ch).length, ch).toBe(GLYPH_W * GLYPH_H);
    expect(glyph('a')).toEqual(glyph('A'));
    expect(glyph('~').filter(Boolean).length).toBe(20);
    expect(textWidth('ab', 2)).toBe(22);
    expect(textWidth('', 3)).toBe(0);
  });

  it('draws text and boxes, clipped to the raster', () => {
    const r = new Raster(20, 10, [0, 0, 0]);
    r.rect(-5, -5, 10, 10, [255, 0, 0]);
    expect(r.at(0, 0)).toEqual([255, 0, 0]);
    expect(r.at(5, 5)).toEqual([0, 0, 0]);
    r.text(10, 2, 'I', 1, [0, 255, 0]);
    expect(r.at(12, 3)).toEqual([0, 255, 0]); // the stem of I
    expect(() => new Raster(0, 5)).toThrow('size must be positive');
  });

  it('box-filters a frame down', () => {
    const src = Buffer.from([0, 0, 0, 255, 255, 255, 255, 255, 255, 0, 0, 0]); // 2x2: black, white / white, black
    expect([...resize(src, 2, 2, 1, 1)]).toEqual([127, 127, 127]);
  });

  it('writes a PNG whose header, checksum and pixels read back', () => {
    expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
    const r = new Raster(3, 2, [10, 20, 30]);
    r.rect(1, 1, 1, 1, [200, 100, 50]);
    const png = r.png();
    expect(pngSize(png)).toEqual({ w: 3, h: 2 });
    const idatAt = png.indexOf(Buffer.from('IDAT'));
    const len = png.readUInt32BE(idatAt - 4);
    expect(png.readUInt32BE(idatAt + 4 + len)).toBe(crc32(png.subarray(idatAt, idatAt + 4 + len)));
    const raw = zlib.inflateSync(png.subarray(idatAt + 4, idatAt + 4 + len));
    expect(raw.length).toBe((3 * 3 + 1) * 2);
    expect([...raw.subarray(10 + 1 + 3, 10 + 1 + 6)]).toEqual([200, 100, 50]);
    expect(() => encodePng(2, 2, Buffer.alloc(5))).toThrow('png: data is 5 bytes');
    expect(pngSize(Buffer.from('not a png at all, really not'))).toBe(null);
  });
});

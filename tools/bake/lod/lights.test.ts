// The band's night lights (P2-1023, tools/bake/lod/lights.ts): lamps only past the edge in the band, on the median
// side of a one-way carriageway, cars on straight chunks with a loop that matches far_lights.gdshader, the runway
// approach lights out from the threshold, and the KLT1 file. When npm run farlod:city has run, the baked file: moving
// lights on the highway past the Gurugram toll (exit_x1) and lamps at each of the six edge places (printed).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALS_M, CAR_SIZE_M, FLOATS, LAMP_SIZE_M, along, buildLights, carAt, chunks, encodeKLT1, lightAt } from './lights.ts';
import type { LightRoadIn, LightsCtx } from './lights.ts';

type P2 = [number, number];
const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');

// the map: a square 2 km a side round the origin (game km); the band is everything outside it up to 3 km out
const SQUARE: P2[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const ctx = (over: Partial<LightsCtx> = {}): LightsCtx => ({
  frame: { ox: 0, oz: 0 }, polygon: SQUARE, inBand: (x, z) => Math.max(Math.abs(x), Math.abs(z)) < 4000, groundY: () => 200,
  overWater: () => false, deckM: 10, ...over,
});
const road = (line: P2[], cls: string, oneway: boolean, lanes = 2): LightRoadIn => ({ line, cls, oneway, lanes, bridge: false, seed: 3 });
const inst = (buf: Float32Array, i: number): Float32Array => buf.subarray(i * FLOATS, (i + 1) * FLOATS);

describe('band lights', () => {
  it('walks a line at a fixed gap', () => {
    const pts: number[][] = [];
    along([[0, 0], [100, 0], [100, 50]], 40, 10, (x, z, dx, dz) => pts.push([x, z, dx, dz]));
    expect(pts.map((p) => [p[0], p[1]])).toEqual([[10, 0], [50, 0], [90, 0], [100, 30]]);
    expect(pts[3]?.slice(2)).toEqual([0, 1]);
  });

  it('cuts a bent line into straight chunks', () => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 10; i++) pts.push([i * 20, 0, 0]);
    for (let i = 1; i <= 10; i++) pts.push([200, 0, i * 20]);
    const c = chunks(pts);
    expect(c.length).toBe(2);
    expect(c[0]).toEqual([0, 10]);
    expect(c[1]).toEqual([10, 20]);
  });

  it('puts lamps only past the edge, on the median side of a one-way road, and cars on the highway', () => {
    // a one-way motorway north (world -Z) from inside the map out to 3 km
    const r = road([[0, 0], [0, -3000]], 'motorway', true, 3);
    const out = buildLights(ctx(), [r], []);
    expect(out.lamps).toBeGreaterThan(40);
    expect(out.cars).toBeGreaterThan(20);
    for (let i = 0; i < out.count; i++) {
      const v = inst(out.buf, i);
      const x = v[3] as number, z = v[11] as number;
      expect(lightAt(ctx(), x, z)).toBe(true);
      if (Math.abs((v[0] as number) - LAMP_SIZE_M) < 1e-4) {
        // north is -Z; the right of north is east (+X): the median of a carriageway in a keep-left country
        expect(x).toBeGreaterThan(0);
        expect(v[7]).toBe(212);
      } else {
        expect(v[0]).toBeCloseTo(CAR_SIZE_M, 4);
        expect(Math.hypot(v[16] as number, v[18] as number)).toBeGreaterThan(19);
      }
    }
  });

  it('runs a car along its chunk as the shader does, and loops', () => {
    const out = buildLights(ctx(), [road([[0, -1100], [0, -1500]], 'motorway', true, 1)], []);
    const i = Array.from({ length: out.count }, (_, k) => k).find((k) => Math.abs((inst(out.buf, k)[0] as number) - CAR_SIZE_M) < 1e-4) as number;
    const v = inst(out.buf, i);
    const a = carAt(v, 0), b = carAt(v, 1);
    const speed = Math.floor(v[19] as number);
    expect(Math.hypot(b[0] - a[0], b[2] - a[2])).toBeCloseTo(speed, 3);
    const len = Math.hypot(v[16] as number, v[18] as number);
    const c = carAt(v, len / speed);
    expect(Math.hypot(c[0] - a[0], c[2] - a[2])).toBeLessThan(0.01);
  });

  it('lays the approach lights out from the threshold, away from the runway', () => {
    // a runway inside the map whose west end sits on the edge: the lights go west into the band
    const out = buildLights(ctx(), [], [{ a: [-1000, 0], b: [500, 0] }]);
    expect(out.runway).toBeGreaterThan(30);
    for (let i = 0; i < out.count; i++) {
      const x = inst(out.buf, i)[3] as number;
      expect(x).toBeLessThan(-1000);
      expect(x).toBeGreaterThanOrEqual(-1000 - ALS_M - 1);
    }
  });

  it('writes a KLT1 file', () => {
    const out = buildLights(ctx(), [road([[0, -1100], [0, -1500]], 'primary', false)], []);
    const bytes = encodeKLT1(out.buf);
    const dv = new DataView(bytes.buffer);
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('KLT1');
    expect(dv.getUint32(8, true)).toBe(out.count);
    expect(dv.getUint32(12, true)).toBe(FLOATS);
    expect(bytes.length).toBe(16 + out.count * FLOATS * 4);
  });

  const lod = path.join(ROOT, 'game', 'world', 'tiles_city', 'lod');
  it.skipIf(!fs.existsSync(path.join(lod, 'lights.klt')))('the baked lights reach the six edge places and run past the toll', () => {
    const idx = JSON.parse(fs.readFileSync(path.join(lod, 'index.json'), 'utf8')) as { lights?: { count: number } };
    const b = fs.readFileSync(path.join(lod, 'lights.klt'));
    const n = b.readUInt32LE(8);
    expect(idx.lights?.count).toBe(n);
    const f = new Float32Array(b.buffer.slice(b.byteOffset + 16, b.byteOffset + b.length));
    const places = (JSON.parse(fs.readFileSync(path.join(ROOT, 'game', 'data', 'grey_fly_places.json'), 'utf8')) as { places: { id: string; x: number; z: number }[] }).places;
    const rows: string[] = [];
    for (const id of ['exit_x1', 'exit_x3', 'exit_x4', 'edge_civil_lines', 'edge_east_bund', 'edge_ring_rail']) {
      const p = places.find((q) => q.id === id) as { x: number; z: number };
      let lamps = 0, cars = 0;
      for (let i = 0; i < n; i++) {
        const v = f.subarray(i * FLOATS, (i + 1) * FLOATS);
        if (Math.hypot((v[3] as number) - p.x, (v[11] as number) - p.z) > 3000) continue;
        if (Math.hypot(v[16] as number, v[18] as number) > 0.01) cars++;
        else lamps++;
      }
      rows.push(`${id}: ${lamps} lamps, ${cars} moving within 3 km`);
      expect(lamps).toBeGreaterThan(0);
      if (id === 'exit_x1') expect(cars).toBeGreaterThan(50);
    }
    console.log(`band lights: ${n} sprites; ${rows.join('; ')}`);
  });
});

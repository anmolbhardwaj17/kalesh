// The committed frame marks (P2-476, P2-1043, game/data/frame_marks.json) against their sources and the layout warp.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { loadWarp } from '../frame/warp.ts';
import type { WarpFile } from '../frame/warp.ts';
import { geoToWorld } from '../../geo/projection.ts';
import { ringArea } from '../landmarks/framemarks.ts';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..');

type P2 = [number, number];
interface OutRow { id: string; pos: number[]; heightM: number; radiusM: number; realKm: number[]; towers: { osm: string; ring: P2[]; heightM: number }[]; clear: P2[] | null; sight?: { id: string; eye: number[]; aim: number[]; halfM: number }[] }
interface SrcRow { id: string; height_m?: number; position: { lat: number; lon: number }; footprint: { radius_m?: number }; storey_m?: number; towers?: { osm: string; height_m?: number; levels?: number; area_m2: number }[]; clear?: { ring: P2[] } }

const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/frame_marks.json'), 'utf8')) as { marks: OutRow[] };
const src = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/data/frame_marks.json'), 'utf8')) as { marks: SrcRow[]; left_out: { id: string; why: string }[] };
const warp = loadWarp(JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/design/map/roads/warp.json'), 'utf8')) as WarpFile);
// the composite index's offset (gitignored; the design origin's offset when it is not on disk)
const cityFile = path.join(ROOT, 'game/world/tiles_city/index.json');
const off = (fs.existsSync(cityFile) ? JSON.parse(fs.readFileSync(cityFile, 'utf8')).offset : [621.6, 467.2]) as [number, number];
const worldOf = (lat: number, lon: number): P2 => {
  const w = geoToWorld(lat, lon);
  const g = warp.realToGame([w.x / 1000, -w.z / 1000])!;
  return [g[0] * 1000 + off[0], -g[1] * 1000 + off[1]];
};

describe('frame marks on disk (P2-476, P2-1043)', () => {
  it('every source row is written, and every left-out landmark carries its search record', () => {
    expect(doc.marks.map((m) => m.id).sort()).toEqual(src.marks.map((m) => m.id).sort());
    for (const l of src.left_out) expect(l.why.length).toBeGreaterThan(40);
  });
  it('a single mark stands at its registry place through the warp within 1 m (north -z), with its registry height and footprint', () => {
    for (const s of src.marks.filter((r) => !r.towers?.length)) {
      const m = doc.marks.find((k) => k.id === s.id)!;
      const w = worldOf(s.position.lat, s.position.lon);
      expect(Math.hypot(m.pos[0]! - w[0], m.pos[2]! - w[1])).toBeLessThan(1);
      expect(m.heightM).toBe(s.height_m);
      expect(m.radiusM).toBeCloseTo(s.footprint.radius_m!, 2);
    }
  });
  it('a tower group keeps each OSM footprint within 1 percent of its area and its cited heights', () => {
    for (const s of src.marks.filter((r) => r.towers?.length)) {
      const m = doc.marks.find((k) => k.id === s.id)!;
      const heights = s.towers!.map((t) => t.height_m ?? (t.levels ?? 0) * (s.storey_m ?? 3.75));
      expect(m.heightM).toBe(Math.max(...heights));
      for (const t of s.towers!) {
        const o = m.towers.find((k) => k.osm === t.osm)!;
        expect(Math.abs(ringArea(o.ring) - t.area_m2) / t.area_m2).toBeLessThan(0.01);
      }
    }
  });
  it('a clear ring goes through the warp vertex by vertex, round the mark (north is -z)', () => {
    for (const s of src.marks.filter((r) => r.clear)) {
      const m = doc.marks.find((k) => k.id === s.id)!;
      expect(m.clear!.length).toBe(s.clear!.ring.length);
      s.clear!.ring.forEach(([lat, lon], i) => {
        const w = worldOf(lat, lon);
        expect(Math.hypot(m.pos[0]! + m.clear![i]![0] - w[0], m.pos[2]! + m.clear![i]![1] - w[1])).toBeLessThan(1);
      });
      // the most northern point of the ring has the least z
      const north = s.clear!.ring.reduce((a, p, i) => (p[0] > s.clear!.ring[a]![0] ? i : a), 0);
      expect(Math.min(...m.clear!.map((p) => p[1]))).toBeCloseTo(m.clear![north]![1], 3);
    }
  });
  it('every road view of the frame_marks scenario has a sight corridor from its road point to its mark (P2-1044)', () => {
    type View = { id: string; x: number; z: number; look: string; onRoad?: boolean };
    const sc = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/verify/scenarios.json'), 'utf8')) as { scenarios: { name: string; steps: { params?: { views?: View[] } }[] }[] };
    const views = sc.scenarios.find((q) => q.name === 'frame_marks')!.steps[0]!.params!.views!.filter((v) => v.onRoad);
    expect(views.length).toBeGreaterThan(0);
    for (const v of views) {
      const m = doc.marks.find((k) => k.id === v.look)!;
      const lines = (m.sight ?? []).filter((l) => Math.hypot(l.eye[0]! - v.x, l.eye[2]! - v.z) < 1);
      expect(lines.length, `${v.id}: no corridor from ${v.x}, ${v.z}`).toBeGreaterThan(0);
      // each line ends on the mark: its foot, or one of its towers' middles; it aims up the mark, never under its foot
      for (const l of lines) {
        const ends = m.towers.length ? m.towers.map((t) => [m.pos[0]! + t.ring.reduce((a, p) => a + p[0], 0) / t.ring.length, m.pos[2]! + t.ring.reduce((a, p) => a + p[1], 0) / t.ring.length]) : [[m.pos[0]!, m.pos[2]!]];
        expect(Math.min(...ends.map((e) => Math.hypot(e[0]! - l.aim[0]!, e[1]! - l.aim[2]!)))).toBeLessThan(1);
        expect(l.aim[1]!).toBeGreaterThan(m.pos[1]!);
      }
    }
  });
});

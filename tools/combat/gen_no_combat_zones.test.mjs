// The no-combat zones build (P2-1145): the file on disk is the registry build, every outline comes from a registry
// footprint (never guessed), and the named places are zones or named as missing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildZones, readInputs, render, hull, inside, area, NAMED, OUT } from './gen_no_combat_zones.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { geoToWorld } = await import('../geo/projection.ts');

describe('no-combat zones', () => {
  const { entries, pilotRing } = readInputs(ROOT);
  const built = buildZones(entries, pilotRing);

  it('the file on disk is the registry build', () => {
    expect(fs.readFileSync(path.join(ROOT, OUT), 'utf8')).toBe(render(built));
  });

  it('every named place is a zone or named as missing, never both', () => {
    for (const n of NAMED) {
      const id = n.registry ?? n.id;
      const z = built.zones.some((q) => q.id === id);
      const m = built.missing.some((q) => q.id === id);
      expect(z !== m, id).toBe(true);
    }
    expect(built.missing.map((m) => m.id).sort()).toEqual(['national_war_memorial', 'sunehri_masjid_q16900896']);
  });

  it('each outline is its registry ring projected (Jama Masjid: the hull with its steps)', () => {
    const byId = new Map(entries.map((e) => [e.id, e]));
    for (const z of built.zones) {
      const e = byId.get(z.id);
      expect(e?.footprint?.ring?.length, z.id).toBeGreaterThanOrEqual(3);
      const ring = e.footprint.ring.map(([lat, lon]) => geoToWorld(lat, lon));
      if (z.id === 'jama_masjid') {
        // every ring point is inside or on the hull, and the hull is bigger than the ring by the steps
        for (const p of ring) {
          const onOrIn = inside(z.outline, p.x, p.z) || z.outline.some((q) => Math.hypot(q[0] - p.x, q[1] - p.z) < 0.2);
          if (!onOrIn) expect(Math.min(...z.outline.map((q) => Math.hypot(q[0] - p.x, q[1] - p.z)))).toBeLessThan(2);
        }
        expect(z.areaM2).toBeGreaterThan(e.footprint.area_m2);
      } else {
        expect(z.outline.length).toBe(ring.length - (ring.length > 3 && ring[0].x === ring.at(-1).x ? 1 : 0));
        for (let i = 0; i < z.outline.length; i++) {
          expect(Math.abs(z.outline[i][0] - ring[i].x)).toBeLessThan(0.06);
          expect(Math.abs(z.outline[i][1] - ring[i].z)).toBeLessThan(0.06);
        }
        expect(Math.abs(z.areaM2 - e.footprint.area_m2) / e.footprint.area_m2).toBeLessThan(0.02);
      }
    }
  });

  it('hull, inside and area', () => {
    const sq = hull([[0, 0], [10, 0], [10, 10], [0, 10], [5, 5], [5, 0]]);
    expect(sq.length).toBe(4);
    expect(area(sq)).toBe(100);
    expect(inside(sq, 5, 5)).toBe(true);
    expect(inside(sq, 11, 5)).toBe(false);
  });
});

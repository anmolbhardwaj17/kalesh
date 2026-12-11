// P2-1077: the M02 route fixture (tools/fixtures/gen_m02_routes.mjs -> harness/data/fixtures/route_m02.json) that the
// M02 play script and the route_m02_main and route_m02_service_lane scenarios drive.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const R = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/data/fixtures/route_m02.json'), 'utf8'));
const d2 = (p, x, z) => Math.hypot(p[0] - x, p[2] - z);
const nearest = (pts, x, z) => Math.min(...pts.map((p) => d2(p, x, z)));

describe('route_m02.json', () => {
  for (const k of ['main', 'service']) {
    it(`${k}: starts at the CP auto stand and ends in the hide-out lane`, () => {
      const pts = R[k].points;
      const [sx, sz] = R.places.stand.at;
      expect(d2(pts[0], sx, sz)).toBeLessThan(6);
      const h = R.places.hideout;
      expect(d2(pts[pts.length - 1], h.x, h.z)).toBeLessThan(2);
      expect(R[k].lengthM).toBeGreaterThan(1500);
      expect(R[k].lengthM).toBeLessThan(3200);
      for (let i = 1; i < pts.length; i++) expect(d2(pts[i], pts[i - 1][0], pts[i - 1][2])).toBeLessThan(60);
    });
  }
  it('the two lines take different ways: the service line uses the service lane, the main line does not', () => {
    expect(R.service.classes.service || 0).toBeGreaterThan(300);
    expect(R.main.classes.service || 0).toBe(0);
    expect(nearest(R.main.points, R.places.mainVia.x, R.places.mainVia.z)).toBeLessThan(40);
    expect(nearest(R.service.points, R.places.serviceVia.x, R.places.serviceVia.z)).toBeLessThan(40);
    expect(nearest(R.main.points, R.places.serviceVia.x, R.places.serviceVia.z)).toBeGreaterThan(40);
  });
});

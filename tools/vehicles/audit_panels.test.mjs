// The panel audit's pass and fail lines (P2-332, tools/vehicles/audit_panels.mjs) on a made-up dump: the triangle
// bands plus 15 percent, gaps, borders, flanges, CUSTOM0, the arch lip, hinged edges and the swing.
import { describe, it, expect } from 'vitest';
import { auditPanels, PANEL_TARGETS } from './audit_panels.mjs';

// a 1 m square of two triangles (smooth skin), one border triangle beside it
const level = (name, tris) => ({ name, verts: [0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 2, 0], idx: [0, 1, 2, 0, 2, 3, 3, 2, 4], strip: [0, 0, 2],
  tris: 3, skinTris: tris, parts: {}, faults: 0, faultSample: [] });

function dump(over = {}) {
  const gap = { n: 10, minMm: 3.6, maxMm: 4.1, minDepthMm: 7.5 };
  return {
    levels: [level('player', 20000), level('traffic', 4500), level('l1', 1500), level('l2', 500)],
    check: {
      gaps: { panel: gap, bumper: { ...gap, minMm: 5.6, maxMm: 6.1 }, unpaired: 0, ...(over.gaps || {}) },
      rolled: { chains: 100, rows: 2, notRolled: 0 },
      custom: { badPartId: 0, glassDent: 0, hingeDent: 0, borderNotOne: 0, farNotZero: 0, ...(over.custom || {}) },
      lip: { chains: 4, proudMinMm: 18, proudMaxMm: 18, ...(over.lip || {}) },
      edges: { door_fl: 7.5 },
      swing: { door_fl: [{ deg: 13, maxCrossMm: over.cross ?? 0, at: [] }] },
    },
    parts: { door_fl: { loose: over.loose ?? 0 } },
    grids: [], buildMs: 300, errors: [],
  };
}

describe('panel audit', () => {
  it('passes a dump inside every line', () => {
    const r = auditPanels(dump());
    expect(r.fails).toEqual([]);
    expect(r.ok).toBe(true);
  });
  it('the bands are the loft task bands plus 15 percent', () => {
    expect(PANEL_TARGETS.tris.player).toEqual([14000, 20700]);
    expect(PANEL_TARGETS.tris.l2).toEqual([400, 690]);
  });
  it('fails wide gaps, open edges, CUSTOM0 faults, a low lip and a crossing swing', () => {
    expect(auditPanels(dump({ gaps: { panel: { n: 5, minMm: 3.5, maxMm: 5.4, minDepthMm: 7.5 } } })).fails.join()).toMatch(/panel gaps/);
    expect(auditPanels(dump({ loose: 3 })).fails.join()).toMatch(/without a flange/);
    expect(auditPanels(dump({ custom: { hingeDent: 2 } })).fails.join()).toMatch(/hingeDent/);
    expect(auditPanels(dump({ lip: { proudMinMm: 8, proudMaxMm: 8 } })).fails.join()).toMatch(/arch lip/);
    expect(auditPanels(dump({ cross: 4.2 })).fails.join()).toMatch(/crosses the body/);
  });
  it('border triangles are left out of the skin sliver rules', () => {
    const r = auditPanels(dump());
    expect(r.levels[0].skinShortEdges).toBe(0);
  });
});

// The Zoning page (P2-121): zoningData on a scratch root and on the real files, and the handler's three routes.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { zoningData, zoningHandler } from './zoningapi.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const put = (root, rel, v) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === 'string' || Buffer.isBuffer(v) ? v : JSON.stringify(v)); };

function scratch() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zoning-'));
  put(root, 'harness/data/districts.json', { bible: {
    pilot: ['AA'], min_zone_ha: 4,
    sets: [{ id: 'lanes', name: 'Old lanes (fixture)', archetype: 'old', kits: ['gali'], match: ['^old'], plot_pattern: 'narrow', planting: { species: ['neem'], note: 'few' }, props: { never: ['bench'], note: 'none' }, colour: '#b5651d' }],
    districts: { AA: { name: 'Alpha', building_set: ['lanes'], plot_pattern: 'narrow plots', street_section: 'lanes', planting: 'few trees', prop_recipe: 'handcarts', target_frames: ['AA.day.01'] } },
    zone_overrides: {}, markets: { 'AA-01': { trade: 'spices', prop: 'sacks', activity: 'debt' } }, areas: {},
  } });
  put(root, 'harness/data/areas/zone_map.json', { zones: [{ id: 'AA/Z-1', district: 'AA', local: 'Z-1', block: null, name: 'The lanes', type: 'old lanes', set: 'lanes', archetype: 'old', rings: [] }], belts: [{ a: 'AA/Z-1', b: 'AA/Z-2', widthM: 100, why: 'two types' }, { a: 'AA/Z-1', b: 'AA/Z-3', widthM: 0, why: 'seam: a wall' }], districtBelts: [], sets: {} });
  put(root, 'harness/design/map/block_sheet.json', { blocks: [{ id: 'AA-01', district: 'AA', name: 'Gali One', type: 'old lanes', anchor: 'a tree', reach: 'A' }] });
  put(root, 'harness/dashboard/zoning.html', '<!doctype html><title>Zoning</title>');
  put(root, 'harness/design/map/zoning/heatmap_pilot.png', Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  return root;
}

describe('zoningData', () => {
  it('reads the bible, the zones and the belts; reports are null until they exist', () => {
    const root = scratch();
    const d = zoningData(root);
    expect(d.ok).toBe(true);
    expect(d.districts).toEqual([expect.objectContaining({ id: 'AA', pilot: true, name: 'Alpha', building_set: ['lanes'], target_frames: ['AA.day.01'] })]);
    expect(d.sets[0]).toMatchObject({ id: 'lanes', kits: ['gali'], colour: '#b5651d', strays: null });
    expect(d.zones).toEqual([{ id: 'AA/Z-1', district: 'AA', block: null, name: 'The lanes', type: 'old lanes', set: 'lanes', archetype: 'old', ha: null }]);
    expect(d.belts).toMatchObject({ inside: 2, withWidth: 1, seams: 1, widths: [0, 100] });
    expect(d.check).toBeNull();
    expect(d.fit).toEqual({ buildings: null, props: null, plants: null });
    expect(d.pictures).toEqual(['heatmap_pilot.png']);
    expect(d.markets['AA-01'].trade).toBe('spices');
  });

  it('carries the zone map check and the zone-fit records once they are written', () => {
    const root = scratch();
    put(root, 'harness/reports/map/zoning/summary.json', { ok: true, speckle: { minHa: 4, patches: [] }, diff: { cells: 10, toleranceM: 25, offCells: 0, offHa: 0, byReason: { sliver: 0, gap: 0 }, belts: { design: 1, same: 1, differ: [] } }, merges: [], filled: { cells: 0, maxM: 0 }, problems: [], zoneRows: [{ id: 'AA/Z-1', ha: 12.5 }] });
    put(root, 'harness/reports/map/zoning/fit_buildings.json', { part: 'buildings', stage: 'pilot', checked: 9, noZone: 0, failures: 1, bySet: { lanes: 9 }, facts: { files: 0, facts: 0, checked: 0, unchecked: [], failures: 0 }, list: [{ kind: 'building', id: 'way/1', x: 1, z: 2, zone: 'AA/Z-1', set: 'lanes', what: 'an office_slab (kit office) in The lanes' }] });
    put(root, 'harness/reports/map/zoning/p2121_site_sheet.jpg', Buffer.from([0xff, 0xd8]));
    const d = zoningData(root);
    expect(d.check).toMatchObject({ ok: true, speckle: { patches: [] } });
    expect(d.zones[0].ha).toBe(12.5);
    expect(d.fit.buildings).toMatchObject({ checked: 9, failures: 1, list: [expect.objectContaining({ id: 'way/1' })] });
    expect(d.sheets).toEqual(['p2121_site_sheet.jpg']);
  });

  it('an empty root answers without throwing', () => {
    const d = zoningData(fs.mkdtempSync(path.join(os.tmpdir(), 'zoning-empty-')));
    expect(d).toMatchObject({ ok: false, districts: [], sets: [], zones: [], belts: null, check: null });
  });

  it('the real files: twelve districts, the pilot six, the Lutyens sets, every zone with a set the bible has', () => {
    const d = zoningData(ROOT);
    expect(d.ok).toBe(true);
    expect(d.districts).toHaveLength(12);
    expect(d.districts.filter((x) => x.pilot).map((x) => x.id).sort()).toEqual(['CP', 'IT', 'KG', 'PD', 'RL', 'ST']);
    const sets = new Set(d.sets.map((s) => s.id));
    for (const s of ['lutyens_bungalow', 'lutyens_government', 'princely_houses', 'central_vista_offices']) expect(sets.has(s), s).toBe(true);
    expect(d.zones.length).toBeGreaterThan(150);
    for (const z of d.zones) expect(sets.has(z.set), `${z.id} set ${z.set}`).toBe(true);
    expect(d.pictures).toEqual(['heatmap_pilot.png', 'heatmap_india_gate.png', 'heatmap_all.png']);
  });
});

describe('the handler', () => {
  it('serves the page, the data and a picture, and nothing outside its folders', async () => {
    const root = scratch();
    const handler = zoningHandler(root, path.join(root, 'harness', 'dashboard'));
    const server = http.createServer(async (req, res) => { if (!(await handler(req, res, new URL(req.url, 'http://x')))) { res.writeHead(404); res.end('no'); } });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      expect(await (await fetch(`${base}/zoning`)).text()).toContain('<title>Zoning</title>');
      const d = await (await fetch(`${base}/api/zoning`)).json();
      expect(d.zones).toHaveLength(1);
      const img = await fetch(`${base}/zoning/img/heatmap_pilot.png`);
      expect(img.status).toBe(200);
      expect(img.headers.get('content-type')).toBe('image/png');
      expect((await fetch(`${base}/zoning/img/..%2F..%2F..%2Fdata%2Fdistricts.json`)).status).toBe(404);
      expect((await fetch(`${base}/zoning/img/nope.png`)).status).toBe(404);
      expect((await fetch(`${base}/other`)).status).toBe(404);
      expect((await fetch(`${base}/api/zoning`, { method: 'POST' })).status).toBe(404);
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});

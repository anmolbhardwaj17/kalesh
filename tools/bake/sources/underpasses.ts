// The underpasses the map design keeps under railway bridges (P2-192): harness/data/designed_underpasses.json, read
// for one block. The rule is elevation/railbridge.ts; the pilot bake, the frame bake and the track builder pass the
// same list. Files side.
import fs from 'node:fs';
import path from 'node:path';
import type { DesignedUnderpass } from '../elevation/railbridge.ts';

interface UnderpassFile {
  underpasses: { id: string; name: string; block: string; at: [number, number]; radiusM: number; depthM: number }[];
  /** Double-deck railway bridges (P2-231): the rail on the upper deck, `upperDeckM` over the ground at the place. */
  upperDecks?: { id: string; name: string; block: string; at: [number, number]; radiusM: number; upperDeckM: number }[];
}

/** The designed underpasses of `block`, in block metres (the file holds km from the block origin, x east, y north). */
export function readDesignedUnderpasses(root: string, block: string): DesignedUnderpass[] {
  const file = path.join(root, 'harness', 'data', 'designed_underpasses.json');
  if (!fs.existsSync(file)) return [];
  const j = JSON.parse(fs.readFileSync(file, 'utf8')) as UnderpassFile;
  return [
    ...j.underpasses.filter((u) => u.block === block).map((u) => ({ id: u.id, name: u.name, x: u.at[0] * 1000, z: -u.at[1] * 1000, radiusM: u.radiusM, depthM: u.depthM })),
    ...(j.upperDecks ?? []).filter((u) => u.block === block).map((u) => ({ id: u.id, name: u.name, x: u.at[0] * 1000, z: -u.at[1] * 1000, radiusM: u.radiusM, depthM: 0, upperDeckM: u.upperDeckM })),
  ];
}

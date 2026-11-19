// Reads harness/data/median_walls.json and the signed map and resolves every wall (P2-159, tools/bake/mesh/medianwalls.ts).
import fs from 'node:fs';
import path from 'node:path';
import { checkRule, resolveWall } from '../mesh/medianwalls.ts';
import type { ResolvedWall, WallNetwork } from '../mesh/medianwalls.ts';

/** Every wall of harness/data/median_walls.json resolved on the signed map; [] without the file. */
export function readWalls(root: string): ResolvedWall[] {
  const file = path.join(root, 'harness', 'data', 'median_walls.json');
  if (!fs.existsSync(file)) return [];
  const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as { walls?: unknown[] };
  const rules = (raw.walls ?? []).map(checkRule);
  if (!rules.length) return [];
  const net = JSON.parse(fs.readFileSync(path.join(root, 'harness', 'design', 'map', 'roads', 'final_network.json'), 'utf8')) as WallNetwork;
  return rules.map((r) => resolveWall(r, net));
}

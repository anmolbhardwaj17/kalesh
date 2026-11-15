// The vehicle model list (tools/vehicles/models.json) and where the build puts its files (P2-054).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
export const RAW_DIR = path.join(ROOT, 'assets_inbox/vehicles_raw');
/** Game-ready files before ingest (gitignored, under assets_inbox). */
export const BUILT_DIR = path.join(ROOT, 'assets_inbox/vehicles_built');
export const MODELS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/vehicles/models.json'), 'utf8')).models;

/** The game-ready .glb of a model id: the fresh build when there is one, else the ingested file. */
export function gameFile(id) {
  const m = MODELS.find((x) => x.id === id);
  const built = path.join(BUILT_DIR, `${m.card}.glb`);
  return fs.existsSync(built) ? built : path.join(ROOT, 'public/assets/models', `${m.card}.glb`);
}

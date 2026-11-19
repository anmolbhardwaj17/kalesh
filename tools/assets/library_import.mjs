// The import settings of the library models in the game project (P2-155): game/assets/library/<kind>/<kind>.glb is
// imported by Godot as a scene; the game wants its own levels and no light baking.
import fs from 'node:fs';
import path from 'node:path';

/** The import settings the game wants for a library model (P2-155): no automatic LODs (the model carries its own
 * levels, prop_library.gd draws them by distance) and no light baking. Returns the text of `<model>.import`: the given
 * one with those two lines set, or a minimal one that Godot completes on its next import. Pure. */
export function importSettings(text) {
  const want = { 'meshes/generate_lods': 'false', 'meshes/light_baking': '0' };
  if (!text) return `[remap]\n\nimporter="scene"\nimporter_version=1\ntype="PackedScene"\n\n[params]\n\n${Object.entries(want).map(([k, v]) => `${k}=${v}`).join('\n')}\n`;
  let out = text;
  for (const [k, v] of Object.entries(want)) {
    const re = new RegExp(`^${k.replace('/', '\\/')}=.*$`, 'm');
    out = re.test(out) ? out.replace(re, `${k}=${v}`) : out.replace(/\[params\]\n\n?/, (m) => `${m}${k}=${v}\n`);
  }
  return out;
}

/** Writes the import settings next to a library model. */
export function writeImportSettings(glb) {
  const f = `${glb}.import`;
  const old = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  const next = importSettings(old);
  if (next !== old) fs.writeFileSync(f, next);
}


/** A kind's baked maps and cut map (P2-264: <kind>_lod<n>_n.png, _m.png, <kind>_cut.png, and their .import): the
 * build writes them after the intake, so a clean keeps them (and their import uids). Pure. */
export function isBakedMap(f, id) {
  return new RegExp(`^${id}_(lod\\d+_[nm]|cut)\\.png(\\.import)?$`).test(f);
}


/** After a passed intake (P2-155): takes the images Godot extracted from the kind's last model out of its library
 * folder (<kind>_<slot>_albedo.png and their .import files would stay behind as stale copies; the next import
 * extracts the new model's). Keeps the model, its .import (uid and settings) and asset.json. */
export function cleanKindDir(dir, id) {
  if (!fs.existsSync(dir)) return [];
  const gone = [];
  for (const f of fs.readdirSync(dir)) {
    if ([`${id}.glb`, `${id}.glb.import`, 'asset.json'].includes(f) || isBakedMap(f, id)) continue;
    fs.rmSync(path.join(dir, f), { recursive: true, force: true });
    gone.push(f);
  }
  // and the import cache of the model, so the next import extracts its images again even when the model's bytes did
  // not change (Godot reimports on a changed source only)
  const cache = path.join(dir, '..', '..', '..', '.godot', 'imported');
  if (fs.existsSync(cache)) for (const f of fs.readdirSync(cache)) if (f.startsWith(`${id}.glb-`)) fs.rmSync(path.join(cache, f), { force: true });
  return gone;
}

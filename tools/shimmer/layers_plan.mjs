// The incremental placement pass (P2-511, docs/ARCHITECTURE.md "Incremental bake passes"): which tiles of a layers
// folder the resolver must run again. Pure; harness/bin/shimmer.mjs layers does the files and the engine.
//
// A tile's layers file (game/data/layers/<folder>/<id>.json) depends on: the tile's bytes (its `hash` in the tile
// folder's index.json), the pass's global key (its code, the building type names, the folder's back faces) and the key
// of every kit its placements draw from (that kit's meshes and its kits.json row). The engine prints the global and kit
// keys (`placement_pass.gd --plan`, game/world/kits/tools/layers_inputs.gd) and, per tile it runs, the kits it placed
// (`layers-kits` lines). The manifest inputs.json in the layers folder keeps, per tile, the keys its file was made with.
// A tile whose keys all match keeps its file; only its `bakeHash` and `lib` stamps are brought to the current bake and
// library, so the folder is the same, byte for byte, as a full run's.

/** The manifest's file name in a layers folder (not a tile's layers file). */
export const MANIFEST = 'inputs.json';
/** The kit of a module the library has no mesh for (layers_inputs.gd UNKNOWN). */
export const UNKNOWN = '?';
/** The files of a layers folder that are not tile files. */
export const NOT_TILES = new Set(['index.json', MANIFEST]);

/** The plan line of `placement_pass.gd --plan` ({global, kits, lib, bakeHash}) in the engine's output, or null. */
export function planOf(text) {
  for (const l of String(text).split('\n')) {
    const m = /^layers-plan (\{.*\})\s*$/.exec(l);
    if (!m) continue;
    const p = JSON.parse(m[1]);
    if (typeof p.global !== 'string' || !p.kits || typeof p.kits !== 'object' || typeof p.lib !== 'string') throw new Error(`layers-plan line without global, kits or lib: ${l.slice(0, 200)}`);
    return p;
  }
  return null;
}

/** One `layers-kits <id> <kit,kit>` line: {id, kits} (kits sorted, maybe empty), or null. */
export function kitsLine(line) {
  const m = /^layers-kits (\S+) ?(\S*)\s*$/.exec(String(line));
  if (!m) return null;
  return { id: m[1], kits: m[2] ? m[2].split(',').sort() : [] };
}

/** The manifest entry of a tile made now: its bytes' hash, the global key and the key of each kit it placed.
 *  Refuses a kit the plan has no key for (the engine and the plan disagree: never record a guess). */
export function entryOf(plan, tileHash, kits) {
  const keys = {};
  for (const k of kits) {
    if (plan.kits[k] === undefined) throw new Error(`layers: the tile places kit ${k}, which the plan has no key for`);
    keys[k] = plan.kits[k];
  }
  return { tile: tileHash, global: plan.global, kits: keys };
}

/**
 * Which tiles run again. `tiles` [{id, hash}] from the tile folder's index.json, `manifest` the inputs.json read
 * (null for none), `have` the ids with a layers file, `force` ids to run whatever their keys (--tiles), `full` all.
 * Returns {stale: [{id, why, kits?}], keep: [ids], gone: [ids with a file or entry but no tile], why: {reason: n},
 * byKit: {kit: n}} where why is one of full, forced, new (no entry), file (no layers file), tile (the tile's bytes),
 * global (the pass's code or inputs), kit (a kit it places changed; `kits` names them).
 */
export function staleTiles({ plan, tiles, manifest, have, force = [], full = false }) {
  if (!plan || typeof plan.global !== 'string') throw new Error('layers: no plan (placement_pass.gd --plan printed none)');
  const ids = new Set();
  for (const t of tiles) {
    if (!t || typeof t.id !== 'string' || typeof t.hash !== 'string' || !t.hash) throw new Error(`layers: tile record without id or hash (${JSON.stringify(t)?.slice(0, 120)}): rebake the tile folder`);
    if (ids.has(t.id)) throw new Error(`layers: tile ${t.id} is listed twice in the tile index`);
    ids.add(t.id);
  }
  const entries = manifest?.tiles ?? {};
  const forced = new Set(force);
  for (const id of forced) if (!ids.has(id)) throw new Error(`layers: no tile ${id} in the tile folder`);
  const stale = [];
  const keep = [];
  const why = {};
  const byKit = {};
  const add = (id, w, kits) => { stale.push(kits ? { id, why: w, kits } : { id, why: w }); why[w] = (why[w] ?? 0) + 1; };
  for (const t of [...tiles].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const e = entries[t.id];
    if (full) add(t.id, 'full');
    else if (forced.has(t.id)) add(t.id, 'forced');
    else if (!e) add(t.id, 'new');
    else if (!have.has(t.id)) add(t.id, 'file');
    else if (e.tile !== t.hash) add(t.id, 'tile');
    else if (e.global !== plan.global) add(t.id, 'global');
    else {
      const changed = Object.keys(e.kits ?? {}).filter((k) => plan.kits[k] !== e.kits[k]).sort();
      if (changed.length) {
        add(t.id, 'kit', changed);
        for (const k of changed) byKit[k] = (byKit[k] ?? 0) + 1;
      } else keep.push(t.id);
    }
  }
  const gone = [...new Set([...Object.keys(entries), ...have])].filter((id) => !ids.has(id)).sort();
  return { stale, keep, gone, why, byKit };
}

/** A kept tile's layers file text with its `bakeHash` and `lib` stamps set to the current ones (the rest untouched, so
 *  it reads as the engine wrote it). Refuses a file without both stamps. */
export function restamp(text, { bakeHash, lib }) {
  let n = 0;
  const out = String(text)
    .replace(/"bakeHash":"[^"]*"/, () => { n++; return `"bakeHash":${JSON.stringify(bakeHash)}`; })
    .replace(/"lib":"[^"]*"/, () => { n++; return `"lib":${JSON.stringify(lib)}`; });
  if (n !== 2) throw new Error('layers file without a bakeHash or lib stamp: run the pass over it (--tiles)');
  return out;
}

/** The manifest written after a run. */
export function manifestOf(plan, entries) {
  const tiles = {};
  for (const id of Object.keys(entries).sort()) tiles[id] = entries[id];
  return {
    _doc: 'P2-511 incremental placement pass (node harness/bin/shimmer.mjs layers, tools/shimmer/layers_plan.mjs): per tile the keys its layers file was made with (the tile bytes hash, the pass global key, the key of each kit it places). A tile whose keys match is not run again.',
    version: 1, bakeHash: plan.bakeHash ?? null, lib: plan.lib, global: plan.global, tiles,
  };
}

/** True when a layers folder made before the manifest existed may be adopted as it is: its index is for this bake and
 *  this library and nothing is left fighting. The keys then come from a kits-only run (no resolve). */
export function adoptable(layersIndex, plan) {
  if (!layersIndex) return { ok: false, reason: 'no index.json in the layers folder' };
  if (layersIndex.bakeHash !== plan.bakeHash) return { ok: false, reason: `index.json is for bake ${layersIndex.bakeHash}, the tiles are ${plan.bakeHash}` };
  if (layersIndex.lib !== plan.lib) return { ok: false, reason: `index.json is for library ${layersIndex.lib}, it is now ${plan.lib}` };
  return { ok: true, reason: `index.json is for bake ${plan.bakeHash} and library ${plan.lib}` };
}

/** The ids split over `jobs` shards, round robin over the sorted list (each shard gets the same share of slow tiles). */
export function shards(ids, jobs) {
  const n = Math.max(1, Math.min(jobs, ids.length || 1));
  const out = Array.from({ length: n }, () => []);
  [...ids].sort().forEach((id, i) => out[i % n].push(id));
  return out.filter((s) => s.length);
}

/** A summary line of a plan: "12 of 389 stale (kit 12: bazaar 12), 377 kept". */
export function planLine(r, total) {
  const why = Object.entries(r.why).map(([k, v]) => `${k} ${v}`).join(', ');
  const kits = Object.entries(r.byKit).map(([k, v]) => `${k} ${v}`).join(', ');
  return `${r.stale.length} of ${total} tiles stale${why ? ` (${why}${kits ? `; by kit: ${kits}` : ''})` : ''}, ${r.keep.length} kept${r.gone.length ? `, ${r.gone.length} gone` : ''}`;
}

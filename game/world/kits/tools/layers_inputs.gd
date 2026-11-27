## The inputs of the placement pass (P2-511, incremental bake passes): what a tile's layers file depends on, as hashes,
## so `node harness/bin/shimmer.mjs layers` reruns the resolver only on tiles whose inputs changed:
##   - the global key: the pass's own code (the script closure of placement_pass.gd without the kit geometry code,
##     plus the resolver files named in OWN), the building type names and the folder's back faces (plots.json);
##   - one key per kit: every module and piece mesh of the kit (its id, each surface's vertices and indices) and the
##     kit's row in kits.json, so a change to one kit's meshes changes that kit's key only;
##   - per tile (from placement_pass.gd): the kits its placements draw from, "?" for a module the library lacks.
## The tile's own bytes are keyed by the bake (game/world/<folder>/index.json tile `hash`).
extends RefCounted

const Baked := preload("res://world/baked/baked_libs.gd")
const Library := preload("res://world/kits/module_library.gd")
## the pass's entry
const PASS := "res://world/kits/tools/placement_pass.gd"
## files whose change reruns every tile even when they also build the kits' meshes (the resolver and the placement read)
const OWN := ["res://world/kits/tools/placement_pass.gd", "res://world/kits/tools/layers_inputs.gd",
	"res://world/kits/placement_layers.gd", "res://world/kits/placement_audit.gd", "res://world/kits/layers.gd",
	"res://world/kits/mesh_finish.gd", "res://world/systems/buildings.gd", "res://world/streaming/tile_reader.gd",
	"res://world/streaming/tile_index.gd", "res://world/systems/tile_mesh.gd"]
## the kit placed by a module the library has no mesh for
const UNKNOWN := "?"


## The files of the global code key: the pass's closure without the kit geometry closure (module_library.gd and the
## kit code: their effect is in the kit keys), plus OWN. Sorted.
static func code_files() -> PackedStringArray:
	var kit := {}
	for p: String in Baked.closure(Library.KIT_CODE + ["res://world/kits/module_library.gd"], Baked._text):
		kit[p] = true
	var out := {}
	for p: String in Baked.closure([PASS], Baked._text):
		if not kit.has(p):
			out[p] = true
	for p: String in OWN:
		out[p] = true
	var l := PackedStringArray(out.keys())
	l.sort()
	return l


## The global key of a tile folder's pass: code, building type names, back faces.
static func global_key(index: RefCounted, lib: Library) -> String:
	var parts := PackedStringArray()
	for p: String in code_files():
		parts.append("%s=%s" % [p, FileAccess.get_md5(p) if FileAccess.file_exists(p) else ""])
	var types: Array = lib.data.get("types", {}).keys()
	types.sort()
	var back: Array = index.plots.get("back_faces", []) if not index.plots.is_empty() else []
	parts.append(JSON.stringify(types))
	parts.append(JSON.stringify(back, "", true, true))
	return "\n".join(parts).md5_text()


## kit -> md5 of its meshes (sorted ids, each surface's vertex and index arrays) and its kits.json row, and UNKNOWN ->
## the md5 of every library id (a tile with a module the library lacks reruns when the library gains or loses one).
static func kit_keys(lib: Library) -> Dictionary:
	var ids: Array = lib.meshes.keys()
	ids.sort()
	var ctx := {}
	for id: String in ids:
		var kit := kit_of(lib, id)
		if not ctx.has(kit):
			var c := HashingContext.new()
			c.start(HashingContext.HASH_MD5)
			c.update(JSON.stringify(lib.data.get("kits", {}).get(kit, {}), "", true, true).to_utf8_buffer())
			ctx[kit] = c
		var h: HashingContext = ctx[kit]
		h.update(id.to_utf8_buffer())
		var m: Mesh = lib.meshes[id]
		for s in m.get_surface_count():
			var a := m.surface_get_arrays(s)
			h.update((a[Mesh.ARRAY_VERTEX] as PackedVector3Array).to_byte_array())
			if a[Mesh.ARRAY_INDEX] != null:
				h.update((a[Mesh.ARRAY_INDEX] as PackedInt32Array).to_byte_array())
	var out := {}
	for kit: String in ctx:
		out[kit] = (ctx[kit] as HashingContext).finish().hex_encode()
	out[UNKNOWN] = "\n".join(PackedStringArray(ids)).md5_text()
	return out


## The kit of a library id (a piece `<kit>.<piece>` the library does not map: its prefix).
static func kit_of(lib: Library, id: String) -> String:
	return str(lib.kit_of.get(id, id.get_slice(".", 0)))


## The kits a tile's placements draw from (the cells_of groups and the tile's module records), sorted.
static func tile_kits(tile: Dictionary, lib: Library, cells: Dictionary) -> PackedStringArray:
	var seen := {}
	for g: Dictionary in cells.groups:
		seen[kit_of(lib, str(g.id))] = true
	for p: Dictionary in tile.header.get("placements", []):
		var mid := str(p.module)
		seen[UNKNOWN if lib.mesh_of(mid) == null else kit_of(lib, mid)] = true
	var l := PackedStringArray(seen.keys())
	l.sort()
	return l

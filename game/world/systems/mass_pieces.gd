## Streamed system: the kit pieces on the frame masses (P2-959, W2): every bay of every edge of a frame tile's masses
## (masses.gd) gets the piece its zone family's recipe picks (game/world/kits/kit_recipe.gd, rows
## game/data/kit_families.json). A blockout family lays the stand-in code kits' modules (module_library.gd, the kit
## shader, wall colour and wear in the MultiMesh custom data as buildings.gd); a made family lays its Blender pieces from
## the prop library (prop_library.gd kind, own baked material, the wear state in the custom data). MultiMesh instances
## per source per 125 m cell, drawn to RANGE_M from the cell's middle, no sun shadow (the mass keeps the building's).
## The kit textures of the stand-in kits come through the kit residency (kit_residency.gd) under the key pieces_<x>_<z>.
## Off with `--style-off=pieces` (or masses). `--kit-families=<res path>` reads another rows file (a fixture: the K2
## swap shot of P2-959).
extends RefCounted

const Recipe := preload("res://world/kits/kit_recipe.gd")
const Buildings := preload("res://world/systems/buildings.gd")
const Library := preload("res://world/kits/module_library.gd")
const PropLib := preload("res://world/props/prop_library.gd")
const Kinds := preload("res://world/props/prop_kinds.gd")
const Masses := preload("res://world/systems/masses.gd")
const CELL_M := 125.0
## visibility range end from a cell's middle (a 125 m cell reaches about 88 m from it): pieces within about 110 to 200 m
const RANGE_M := 200.0
## MultiMesh nodes added or freed per attach or dispose step (P2-959 stream_far_200: 40 a step was a 3 to 11 ms step)
const STEP_NODES := 10
## the x and z basis column entries of a MultiMesh row-major transform (rows [X.c, Y.c, Z.c, origin.c])
const PIECE_FLIP := [0, 2, 4, 6, 8, 10]

var id := "mass_pieces"
var lane := "mesh"
var exclusive := true
var per_frame := 0
var budget_ms := 0.4
var root: Node3D
var masses: RefCounted
var lib: Library
var rows := {}
var rows_path := Recipe.ROWS_PATH
var types := {}
## piece id -> Mesh (level 0 of its Blender model) for the pieces of made families
var piece_meshes := {}
var made := {}
var live := 0
var instances := 0
var multimeshes := 0
## family -> masses laid on the live tiles; family -> live tiles it lays on; source kind (module, piece) -> bays
var by_family := {}
var tiles_by_family := {}
var by_kind := {}
var _prep_ms := 0.0
var _prep_n := 0
var _prep_max := 0.0


func _init(parent: Node3D, masses_system: RefCounted) -> void:
	root = parent
	masses = masses_system
	for a: String in OS.get_cmdline_user_args():
		if a.begins_with("--kit-families="):
			rows_path = a.get_slice("=", 1)
			if not rows_path.begins_with("res://"):
				rows_path = "res://" + rows_path
	rows = Recipe.load_rows(rows_path)
	types = Recipe.kit_types()
	lib = Buildings.library()
	# a made family's pieces: the Blender model of each slot's piece, when the intake has it (main thread: materials)
	for fam: String in rows:
		var row: Dictionary = rows[fam]
		if str(row.get("state", "")) != "made":
			continue
		for slot: String in row.get("pieces", {}):
			var pid := str(row.pieces[slot])
			if piece_meshes.has(pid) or not ResourceLoader.exists(Kinds.baked_path(pid)):
				continue
			var k := PropLib.kind(pid, true)
			if not k.is_empty() and not (k.lods as Array).is_empty():
				piece_meshes[pid] = k.lods[0]
				made[pid] = true


func usable() -> bool:
	return not rows.is_empty() and not types.is_empty()


func prepare(tile: Dictionary) -> Variant:
	var t0 := Time.get_ticks_usec()
	var part := {"groups": [], "nodes": [], "at": 0, "kits": [], "stats": {}, "n": 0}
	var tid := "%d_%d" % [tile.key.x, tile.key.y]
	if not masses.frame_keys.has(tile.key) or not masses.tiles.has(tid):
		return part
	var path := Masses.DIR + "%s.json" % tid
	if not FileAccess.file_exists(path):
		return part
	var rec: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if typeof(rec) != TYPE_DICTIONARY:
		return part
	var laid := Recipe.lay(rec.get("m", []), masses.families, rows, types, made, tile.key.x * 92821 + tile.key.y)
	part.stats = laid.stats
	part.groups = build(laid.groups, lib, piece_meshes)
	var kits := {}
	for g: Dictionary in part.groups:
		part.n = int(part.n) + int(g.count)
		if str(g.src).begins_with("module:"):
			kits[str(lib.kit_of.get(str(g.src).substr(7), ""))] = true
	kits.erase("")
	part.kits = kits.keys()
	if lib.residency != null:
		lib.residency.want("pieces_" + tid, part.kits)
	var ms := float(Time.get_ticks_usec() - t0) / 1000.0
	_prep_ms += ms
	_prep_n += 1
	_prep_max = maxf(_prep_max, ms)
	return part


## The MultiMeshes of a tile's laid groups ({source: [[16 floats]]}), one per source per 125 m cell: [{src, cell, mm,
## count}]. A module source draws the library mesh, a piece source the Blender model; a source with no mesh is left out.
static func build(groups: Dictionary, library: Library, pieces: Dictionary) -> Array:
	var out := []
	for src: String in groups:
		var mesh: Mesh = null
		var is_piece := src.begins_with("piece:")
		if is_piece:
			mesh = pieces.get(src.substr(6))
		elif library != null:
			mesh = library.mesh_of(src.substr(7))
		if mesh == null:
			continue
		var cells := {}
		for v: Array in groups[src]:
			var key := Vector2i(floori(float(v[3]) / CELL_M), floori(float(v[11]) / CELL_M))
			if not cells.has(key):
				cells[key] = []
			(cells[key] as Array).append(v)
		for key: Vector2i in cells:
			var list: Array = cells[key]
			var buf := PackedFloat32Array()
			buf.resize(list.size() * 16)
			var o := 0
			for v: Array in list:
				for j in 12:
					buf[o + j] = float(v[j])
				if is_piece:
					# a Blender piece's front is Blender +Y, glTF and Godot -Z (k2_window_bay.py): turned half round
					# about up, its x and z columns point the other way (still right handed, never mirrored)
					for j: int in PIECE_FLIP:
						buf[o + j] = -buf[o + j]
					# (prop_library.gd wear_custom) a used wear state on the Blender piece's own maps
					var wc := PropLib.wear_custom(1)
					buf[o + 12] = wc.r
					buf[o + 13] = wc.g
					buf[o + 14] = wc.b
					buf[o + 15] = wc.a
				else:
					for j in 4:
						buf[o + 12 + j] = float(v[12 + j])
				o += 16
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.use_custom_data = true
			mm.mesh = mesh
			mm.instance_count = list.size()
			mm.buffer = buf
			out.append({"src": src, "cell": key, "mm": mm, "count": list.size()})
	return out


func attach(tile: Dictionary, part: Variant) -> bool:
	var groups: Array = part.groups
	if int(part.at) == 0 and lib.residency != null and not groups.is_empty():
		lib.residency.ensure(part.kits)
		lib.residency.attached("pieces_%d_%d" % [tile.key.x, tile.key.y])
	var end := mini(int(part.at) + STEP_NODES, groups.size())
	for gi in range(int(part.at), end):
		var g: Dictionary = groups[gi]
		var mmi := MultiMeshInstance3D.new()
		mmi.name = "Pieces_%d_%d_%d" % [tile.key.x, tile.key.y, gi]
		mmi.multimesh = g.mm
		mmi.set_meta("module", str(g.src))
		mmi.position = tile.origin
		mmi.visibility_range_end = RANGE_M
		mmi.visibility_range_end_margin = 20.0
		mmi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF
		mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(mmi)
		(part.nodes as Array).append(mmi)
	part.at = end
	if end < groups.size():
		return false
	if not groups.is_empty():
		part["on"] = true
		_count(part, 1)
	return true


func dispose(tile: Dictionary, part: Variant) -> bool:
	if part.get("on", false):
		part["on"] = false
		_count(part, -1)
		if lib.residency != null:
			lib.residency.drop("pieces_%d_%d" % [tile.key.x, tile.key.y])
	# the nodes leave in steps of STEP_NODES, the last ones first
	var nodes: Array = part.get("nodes", [])
	var n := 0
	while not nodes.is_empty() and n < STEP_NODES:
		var node: Variant = nodes.pop_back()
		n += 1
		if is_instance_valid(node):
			if (node as Node).is_inside_tree():
				(node as Node).free()
			else:
				(node as Node).queue_free()
	if not nodes.is_empty():
		return false
	if lib.residency != null:
		lib.residency.drop("pieces_%d_%d" % [tile.key.x, tile.key.y])
	part.groups = []
	part.at = 0
	return true


func _count(part: Dictionary, s: int) -> void:
	live += s
	instances += s * int(part.n)
	multimeshes += s * (part.groups as Array).size()
	var st: Dictionary = part.stats
	for fam: String in st.get("byFamily", {}):
		by_family[fam] = int(by_family.get(fam, 0)) + s * int(st.byFamily[fam])
		tiles_by_family[fam] = int(tiles_by_family.get(fam, 0)) + s
	for src: String in st.get("bySource", {}):
		var k := src.get_slice(":", 0)
		by_kind[k] = int(by_kind.get(k, 0)) + s * int(st.bySource[src])


## state().world.city.pieces: {tiles, instances, multimeshes, byFamily (masses laid on live tiles), tilesByFamily (live
## tiles each family lays on), byKind (bays laid by module or piece), made (piece ids drawn from a made kit), rows,
## states (family -> kit state), prepareMs {mean, max, n}}.
func info() -> Dictionary:
	var states := {}
	for fam: String in rows:
		states[fam] = str((rows[fam] as Dictionary).get("state", ""))
	return {"tiles": live, "instances": instances, "multimeshes": multimeshes, "byFamily": by_family.duplicate(),
		"tilesByFamily": tiles_by_family.duplicate(), "byKind": by_kind.duplicate(), "made": made.keys(), "rows": rows_path,
		"states": states, "prepareMs": {"mean": snappedf(_prep_ms / maxf(1.0, float(_prep_n)), 0.01), "max": snappedf(_prep_max, 0.01), "n": _prep_n}}

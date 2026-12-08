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
## the share of budget_ms an attach or dispose step spends before it yields (the rest is the last node's own cost)
const SLICE := 0.5
## (P2-959 round 2) one MultiMesh node per attach or dispose step: the attach queue (attach_queue.gd) runs steps until
## its frame cap by each system's mean step cost, so small steps cost nothing in throughput, and a step goes over the
## 0.4 ms budget only when one node alone does (time slicing of several nodes went over 18 percent of dispose steps on
## the node cost's spikes). Over 1, the step packs nodes while the usual node cost still fits.
const NODES_PER_STEP := 1
## the x and z basis column entries of a MultiMesh row-major transform (rows [X.c, Y.c, Z.c, origin.c])
const PIECE_FLIP := [0, 2, 4, 6, 8, 10]

var id := "mass_pieces"
## (P2-959 round 2) a lane of its own and at most PER_FRAME attach steps (one MultiMesh node each) a frame: a node is
## cheap to add, but its buffer goes to the GPU at its first draw, so many new nodes in one frame were long draw frames
## (stream_far_200 at load 2.2: 299 frames over 33 ms with no cap, their draw 37 to 65 ms)
var lane := "pieces"
var exclusive := false
var per_frame := 4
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
## bays the clearance test left out on the live tiles (standing in another mass)
var blocked := 0
## step costs: [steps, over budget, over with one node only, worst ms] for attach and dispose
var steps := {"attach": [0, 0, 0, 0.0], "dispose": [0, 0, 0, 0.0]}
var instances := 0
var multimeshes := 0
## family -> masses laid on the live tiles; family -> live tiles it lays on; source kind (module, piece) -> bays
var by_family := {}
var tiles_by_family := {}
var by_kind := {}
var _prep_ms := 0.0
var _prep_n := 0
var _prep_max := 0.0
## (P2-959 round 2) tile id -> the rings (8 floats, its own tile metres) of its masses within BORDER_M of its edges: what
## the clearance test of the tiles beside it reads (kit_recipe.gd blocks). Filled as tiles are read (any worker).
static var _border := {}
static var _border_mutex := Mutex.new()
const BORDER_M := 3.0
const TILE_M := 250.0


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
	var list: Array = rec.get("m", [])
	_border_put(tid, list)
	var laid := Recipe.lay(list, masses.families, rows, types, made, tile.key.x * 92821 + tile.key.y, neighbours(tile.key, masses.tiles))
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


## The rings of the eight tiles round `key` that come within BORDER_M of its square, moved into its tile metres (a
## tile not read yet is read for its border once). Any thread.
static func neighbours(key: Vector2i, index_tiles: Dictionary) -> Array:
	var out := []
	for dx in [-1, 0, 1]:
		for dz in [-1, 0, 1]:
			if dx == 0 and dz == 0:
				continue
			var nid := "%d_%d" % [key.x + dx, key.y + dz]
			if not index_tiles.has(nid):
				continue
			var off := Vector2(float(dx) * TILE_M, float(dz) * TILE_M)
			for r: Array in _border_get(nid):
				var moved := []
				for k in 4:
					moved.append(float(r[2 * k]) + off.x)
					moved.append(float(r[2 * k + 1]) + off.y)
				out.append(moved)
	return out


## The border rings of one tile's record list (the masses with a corner within BORDER_M of the tile's edges).
static func border_rings(list: Array) -> Array:
	var out := []
	for m: Array in list:
		if m.size() < Recipe.AT_XZ + 8:
			continue
		var r: Array = m.slice(Recipe.AT_XZ, Recipe.AT_XZ + 8)
		for k in 4:
			var x := float(r[2 * k])
			var z := float(r[2 * k + 1])
			if x < BORDER_M or z < BORDER_M or x > TILE_M - BORDER_M or z > TILE_M - BORDER_M:
				out.append(r)
				break
	return out


static func _border_put(tid: String, list: Array) -> void:
	_border_mutex.lock()
	var has := _border.has(tid)
	_border_mutex.unlock()
	if has:
		return
	var b := border_rings(list)
	_border_mutex.lock()
	_border[tid] = b
	_border_mutex.unlock()


static func _border_get(tid: String) -> Array:
	_border_mutex.lock()
	var b: Variant = _border.get(tid)
	_border_mutex.unlock()
	if b != null:
		return b
	var path := Masses.DIR + "%s.json" % tid
	var rec: Variant = JSON.parse_string(FileAccess.get_file_as_string(path)) if FileAccess.file_exists(path) else null
	var list: Array = (rec as Dictionary).get("m", []) if rec is Dictionary else []
	_border_put(tid, list)
	_border_mutex.lock()
	b = _border.get(tid, [])
	_border_mutex.unlock()
	return b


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


## A step adds MultiMesh nodes (NODES_PER_STEP, or while SLICE of the system's budget lasts); the kit residency's
## ensure (a kit load at once in the rare case) is a step of its own. (P2-959 round 2: 10 nodes a step went over the
## 0.4 ms budget 46 times in stream_far_200, the dispose 341 times.)
func attach(tile: Dictionary, part: Variant) -> bool:
	var groups: Array = part.groups
	if groups.is_empty():
		return true
	if not part.get("ensured", false):
		part["ensured"] = true
		if lib.residency != null:
			lib.residency.ensure(part.kits)
			lib.residency.attached("pieces_%d_%d" % [tile.key.x, tile.key.y])
			return false
	var t0 := Time.get_ticks_usec()
	var limit := int(budget_ms * SLICE * 1000.0)
	var limit_full := int(budget_ms * 900.0)
	var gi := int(part.at)
	while gi < groups.size():
		# stop before a node whose usual cost would take the step over its budget (one node at least)
		if gi > int(part.at) and (NODES_PER_STEP <= 1 or Time.get_ticks_usec() - t0 + int(_node_us.attach) > limit_full):
			break
		var tn := Time.get_ticks_usec()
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
		_learn("attach", Time.get_ticks_usec() - tn)
		gi += 1
		if Time.get_ticks_usec() - t0 > limit:
			break
	_step("attach", t0, gi - int(part.at))
	part.at = gi
	if gi < groups.size():
		return false
	part["on"] = true
	_count(part, 1)
	return true


## A step frees nodes (and drops their MultiMeshes) the same way, the last ones first; groups
## never attached are dropped the same way. The residency want goes with the first step.
func dispose(tile: Dictionary, part: Variant) -> bool:
	if part.get("on", false):
		part["on"] = false
		_count(part, -1)
	if not part.get("dropped", false):
		part["dropped"] = true
		if lib.residency != null:
			lib.residency.drop("pieces_%d_%d" % [tile.key.x, tile.key.y])
	var t0 := Time.get_ticks_usec()
	var limit := int(budget_ms * SLICE * 1000.0)
	var nodes: Array = part.get("nodes", [])
	var groups: Array = part.get("groups", [])
	var n_done := 0
	var limit_full := int(budget_ms * 900.0)
	while not groups.is_empty() or not nodes.is_empty():
		if n_done > 0 and (NODES_PER_STEP <= 1 or Time.get_ticks_usec() - t0 + int(_node_us.dispose) > limit_full):
			break
		var tn := Time.get_ticks_usec()
		if groups.size() > nodes.size():
			groups.pop_back()
		else:
			var node: Variant = nodes.pop_back()
			if not groups.is_empty():
				groups.pop_back()
			if is_instance_valid(node):
				if (node as Node).is_inside_tree():
					(node as Node).free()
				else:
					(node as Node).queue_free()
		_learn("dispose", Time.get_ticks_usec() - tn)
		n_done += 1
		if Time.get_ticks_usec() - t0 > limit:
			break
	_step("dispose", t0, n_done)
	if not groups.is_empty() or not nodes.is_empty():
		return false
	part.at = 0
	return true


## The usual cost of one node (microseconds) by op: the larger of the last cost and a slow decaying mean, so one
## costly node makes the next steps careful.
var _node_us := {"attach": 0.0, "dispose": 0.0}


func _learn(op: String, us: int) -> void:
	_node_us[op] = maxf(float(us), float(_node_us[op]) * 0.9 + float(us) * 0.1)


func _step(op: String, t0: int, n: int) -> void:
	var ms := float(Time.get_ticks_usec() - t0) / 1000.0
	var r: Array = steps[op]
	r[0] = int(r[0]) + 1
	if ms > budget_ms:
		r[1] = int(r[1]) + 1
		if n <= 1:
			r[2] = int(r[2]) + 1
	r[3] = maxf(float(r[3]), snappedf(ms, 0.001))


func _count(part: Dictionary, s: int) -> void:
	live += s
	instances += s * int(part.n)
	multimeshes += s * (part.groups as Array).size()
	var st: Dictionary = part.stats
	for fam: String in st.get("byFamily", {}):
		by_family[fam] = int(by_family.get(fam, 0)) + s * int(st.byFamily[fam])
		tiles_by_family[fam] = int(tiles_by_family.get(fam, 0)) + s
	blocked += s * int(st.get("blocked", 0))
	for src: String in st.get("bySource", {}):
		var k := src.get_slice(":", 0)
		by_kind[k] = int(by_kind.get(k, 0)) + s * int(st.bySource[src])


## state().world.city.pieces: {tiles, instances, multimeshes, byFamily (masses laid on live tiles), tilesByFamily (live
## tiles each family lays on), byKind (bays laid by module or piece), blocked (bays left out: in another mass), made (piece ids drawn from a made kit), rows,
## states (family -> kit state), prepareMs {mean, max, n}, steps {attach, dispose: [steps, over budget_ms, over with one
## node, worst ms]}}.
func info() -> Dictionary:
	var states := {}
	for fam: String in rows:
		states[fam] = str((rows[fam] as Dictionary).get("state", ""))
	return {"tiles": live, "instances": instances, "blocked": blocked, "steps": steps.duplicate(true), "multimeshes": multimeshes, "byFamily": by_family.duplicate(),
		"tilesByFamily": tiles_by_family.duplicate(), "byKind": by_kind.duplicate(), "made": made.keys(), "rows": rows_path,
		"states": states, "prepareMs": {"mean": snappedf(_prep_ms / maxf(1.0, float(_prep_n)), 0.01), "max": snappedf(_prep_max, 0.01), "n": _prep_n}}

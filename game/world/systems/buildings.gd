## Streamed system: the buildings of a tile (P2-010, TECH.md "Rendering of the city"). The unique shells the bake wrote
## stay one merged mesh per tile (material `building`), drawn with the kit shell material: wall colour and wear from
## the shell's UV2, windows and shop openings from its facade UV where no module stands (the far look). The facade
## modules of the area generator's placements are MultiMesh instances per module mesh per 125 m cell (a quarter of the
## tile), wall colour and wear in the MultiMesh custom data (game/render/shaders/kit_b.gdshader reads them; a per-instance
## uniform has room for about 4,096 instances only). Each kit adds its own pieces (sign boards, outside stairs, roof
## tanks and railings, AC units, awnings) to some bays, decided by a hash of the bay's place, so a rebake that keeps a
## building keeps its pieces; a shop bay takes at most one front sign board (P2-048: one hash, the shares back to back). Modules draw to MODULE_RANGE_M (visibility range from the cell's middle), small pieces to
## PIECE_RANGE_M; no module casts a shadow (measured: 5.3 M triangles with shadow passes in the busiest view). Built on a worker thread; attached in steps of STEP_NODES nodes.
## Budget: GPU 2.0 ms for generated buildings (perf_budgets.json world.gpuMs.generatedBuildings).
extends RefCounted

const TileMesh := preload("res://world/systems/tile_mesh.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const Library := preload("res://world/kits/module_library.gd")
const Modules := preload("res://world/kits/kit_modules.gd")
const Rooms := preload("res://world/kits/interior_rooms.gd")
const Layers := preload("res://world/kits/placement_layers.gd")
const Folded := preload("res://world/kits/folded_rooms.gd")
const ShellCut := preload("res://world/kits/shell_cut.gd")
const Facade := preload("res://world/kits/facade_logic.gd")
const ONLY := ["building"]
const CELL_M := 125.0
## (P2-434) how far under the open ground a plain bay under a yard wall's stair starts
const UNDER_SINK_M := 0.3
## visibility range ends, measured from a cell's middle (a 125 m cell reaches about 88 m from it)
const MODULE_RANGE_M := 200.0
const PIECE_RANGE_M := 120.0
const SMALL := ["board", "ac", "rail", "vsign", "tank", "board_tilt", "board_lamp", "flex", "glow", "vboard", "band", "stack", "enamel", "small", "notice", "wallsign", "upflex", "upboards", "blade", "shutpaint", "cables", "wallboards", "overboard", "goods_drums", "goods_pipes", "goods_cartons", "goods_sacks", "goods_rack", "grille_fold", "grille_door"]
const STEP_NODES := 40
## What a colonnade bay becomes on a back face, by share: plain rear wall 40%, service door 25%, small back shop 35%.
const BACK_PARTS := ["gf_plain", "gf_door", "gf_shop"]

## one library for every streamed city (built on the main thread the first time a system is made)
static var _lib: Library = null
## Tile key -> the tile's main kit (P2-054: the traffic picks its vehicle mix by area). Written from prepare (workers).
static var _tile_kits := {}
static var _tile_kits_mutex := Mutex.new()

var id := "buildings"
var lane := "mesh"
var exclusive := true
var per_frame := 0
var budget_ms := 0.3
var root: Node3D
var materials: Dictionary
var lib: Library
var live := 0
var triangles := 0
var instances := 0
var multimeshes := 0
var unknown := 0
## Rings whose faces are backs (plots.json back_faces, P2-038), set by world_stream.gd; empty: colonnades everywhere.
var back_faces: Array = []
## The placement layers folder of this tile folder (placement_layers.gd source, set by world_stream.gd; "" none): the
## steps that keep two placements out of one plane, written by the placement pass.
var layers_dir := ""
## (P2-350) the folded kits' shops as real rooms (folded_rooms.gd); `--style-off=folded` keeps them shader rooms (the A/B)
var folded_on := true
## (P2-434) the facade logic (facade_logic.gd); `--style-off=facade` draws the pieces and boards as before it (the A/B)
var facade_on := true
## the folded rooms of the live tiles: shops, shops whose wall the shell did not reach (left as shader rooms), shops
## whose opening the shell had only in part, and the opening area asked and cut (m2)
var fold_stats := {"shops": 0, "unfolded": 0, "partial": 0, "holeM2": 0.0, "cutM2": 0.0}


func _init(parent: Node3D, stand_ins: Dictionary) -> void:
	root = parent
	lib = library()
	materials = stand_ins.duplicate()
	materials["building"] = lib.shell_material
	if lib.rooms != null:
		lib.rooms.start()
	if lib.surfaces != null:
		lib.surfaces.start()
	folded_on = not "folded" in _style_off()
	facade_on = not "facade" in _style_off()
	if not facade_on:
		# the far shells' boards as before P2-434 too: on every floor, turned as the facade UV runs
		for sm: ShaderMaterial in lib.shell_materials.values():
			sm.set_shader_parameter("shell_sign_floors", 99)
			sm.set_shader_parameter("shell_sign_flip", false)
	# (P2-355) the folded rooms' nets start once the city is ready (start_nets): they cost the boot about 1 s


## (P2-355) Starts the folded rooms' net loads (room_nets.gd), off the boot path: world_stream.gd calls it once the city
## is ready. Until they arrive the rooms draw from the old room photos (room_b.gdshader).
func start_nets() -> void:
	if folded_on and lib != null and lib.nets != null:
		lib.nets.start()


## The main kit of a loaded tile ("" when unknown).
static func kit_of_tile(key: Variant) -> String:
	_tile_kits_mutex.lock()
	var k := str(_tile_kits.get(key, ""))
	_tile_kits_mutex.unlock()
	return k


static func library() -> Library:
	if _lib == null:
		_lib = Library.new()
	return _lib


func prepare(tile: Dictionary) -> Variant:
	var cells := cells_of(tile, lib, back_faces, Layers.read(layers_dir, str(tile.get("path", "")).get_file().get_basename()), folded_on, facade_on)
	# the shells take the same photo wall colours as their modules (a far building keeps its colour as it nears)
	var tints: Dictionary = cells.tints
	var kit: String = cells.kit
	_tile_kits_mutex.lock()
	_tile_kits[tile.key] = kit
	_tile_kits_mutex.unlock()
	# the shell takes the sign atlas of the tile's main kit (P2-048 fix round 3: boards on walls that carry no modules)
	var mats := materials
	if lib.shell_materials.has(kit):
		mats = materials.duplicate()
		mats["building"] = lib.shell_materials[kit]
	# (P2-350) the folded shops' openings cut out of the shell, so their rooms show through
	var folds: Array = cells.folds
	var holes := Folded.holes(folds)
	var cut := []
	cut.resize(holes.size())
	cut.fill(0.0)
	var cut_fn := Callable()
	if not holes.is_empty():
		cut_fn = func(arr: Array) -> Array:
			var r := ShellCut.cut(arr, holes)
			for i in holes.size():
				cut[i] = float(cut[i]) + float(r.areas[i])
			return r.arrays
	var shell := TileMesh.build(tile, mats, ONLY, [], func(uv2: PackedVector2Array) -> PackedVector2Array: return shell_tints(uv2, tints, kit, lib), cut_fn)
	if shell.has("error"):
		return shell
	var rooms := fold_rooms(cells, holes, cut)
	var groups := []
	for g: Dictionary in cells.groups:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_custom_data = true
		mm.mesh = g.mesh
		mm.instance_count = int(g.count)
		mm.buffer = g.buffer
		groups.append({"mm": mm, "cell": g.cell, "small": g.small, "count": g.count, "id": g.id})
	var rmesh: ArrayMesh = Folded.mesh(rooms.ok, lib.room_material) if not (rooms.ok as Array).is_empty() else null
	return {"mesh": shell.mesh, "triangles": int(shell.triangles) + (rmesh.surface_get_array_index_len(0) / 3 if rmesh != null else 0),
		"node": null, "groups": groups, "instances": cells.instances, "unknown": cells.unknown, "nodes": [], "at": 0, "rooms": rmesh,
		"fold": rooms.stats}


## (P2-350) The folds whose opening the shell had (`cut` against each hole's area): those get rooms; a fold whose wall the
## shell did not reach at all keeps the shader room (its FOLD taken off its custom data again). Answers {ok, stats}.
static func fold_rooms(cells: Dictionary, holes: Array, cut: Array) -> Dictionary:
	var ok := []
	var st := {"shops": 0, "unfolded": 0, "partial": 0, "holeM2": 0.0, "cutM2": 0.0}
	var folds: Array = cells.get("folds", [])
	for i in folds.size():
		var f: Dictionary = folds[i]
		var area := float(holes[i].area)
		var got := float(cut[i])
		st.holeM2 = float(st.holeM2) + area
		st.cutM2 = float(st.cutM2) + got
		if got >= 0.05 * area:
			ok.append(f)
			st.shops = int(st.shops) + 1
			if got < 0.9 * area:
				st.partial = int(st.partial) + 1
		else:
			var g: Dictionary = cells.groups[int(f.g)]
			var buf: PackedFloat32Array = g.buffer
			buf[int(f.o) + 15] -= 2.0 * Rooms.FOLD
			g.buffer = buf
			st.unfolded = int(st.unfolded) + 1
	return {"ok": ok, "stats": st}


## The module instances of a tile grouped by mesh and 125 m cell: {groups: [{id, mesh, cell, small, count, buffer
## (16 floats an instance: 12 of transform, then colour r, g, b and wear)}], instances, unknown}. Pure: reads the
## placements and the library only (the tests call it on the test tiles).
## (P2-350) `fold`: a folded kit's shop (interior_rooms.gd FOLDED) whose trade has a room net carries FOLD on its room code
## and is listed in `folds` ({xf (its 12 floats, as drawn), room, w (the opening's half width), g, o (its group and place
## in the group's buffer)}) for the shell cut and the room boxes.
static func cells_of(tile: Dictionary, library: Library, back_faces: Array = [], layers: Dictionary = {}, fold := false, facade := true) -> Dictionary:
	var lists := {}
	var meta := {}
	var xfs := []
	var datas := []
	var unknown_n := 0
	var total := 0
	# baked tint -> photo wall colour (P2-010 fix round, module_library.gd wall_tint), and how many instances each kit has
	var tints := {}
	var kit_n := {}
	var placements: Array = tile.header.get("placements", [])
	# the room each shop opening and upper window shows (P2-056), and so the goods its shop puts out
	var rooms := room_codes(tile, library)
	# (P2-434) the facade logic: the pieces a bay may not carry for what stands round it (a stair over a door, a board
	# on the ninth floor) and the board each sign shows (no text twice in a row); may change a shop's trade in `rooms`
	var back := Callable()
	if not back_faces.is_empty():
		# a colonnade bay on a back face is drawn as a plain wall, a service door or a small shop (below): so the plan sees it
		back = func(ox: float, oz: float) -> String:
			if not on_back_face(tile.origin.x + ox, tile.origin.z + oz, back_faces):
				return ""
			var bh := bay_hash(ox, oz, 0, 7919)
			return BACK_PARTS[0 if bh < 0.4 else (1 if bh < 0.65 else 2)]
	var plan := Facade.plan(tile, library, rooms, back, layers.get("drops", {})) if facade else {"drop": {}, "pick": {}}
	var drops_of: Dictionary = plan.drop
	var picks_of: Dictionary = plan.pick
	# (round 2) pieces the plan adds (moved stairs, an AC or cables where a board went), first flights down to the ground
	var adds_of: Dictionary = plan.get("add", {})
	var stretch_of: Dictionary = plan.get("stretch", {})
	var swaps_of: Dictionary = plan.get("swap", {})
	var front_of: Dictionary = plan.get("front", {})
	var gone_keys: Dictionary = plan.get("gone", {})
	var folds := []
	var net_codes := {}
	for r: String in Rooms.net_rooms():
		net_codes[Rooms.index_of(r)] = true
	for pi in placements.size():
		var p: Dictionary = placements[pi]
		var mid := str(p.module)
		var cnt := int(p.count)
		var mesh: Mesh = library.mesh_of(mid)
		if mesh == null or cnt <= 0:
			unknown_n += maxi(cnt, 0)
			xfs.append(PackedFloat32Array())
			datas.append(PackedInt32Array())
			continue
		var xf := TileReader.floats(tile, int(p.xforms), cnt * 12)
		var data := TileReader.ints(tile, int(p.data), cnt)
		var kit: String = library.kit_of[mid]
		kit_n[kit] = int(kit_n.get(kit, 0)) + cnt
		var last := -1
		var last_out := 0
		for i in cnt:
			var d: int = data[i]
			var rgb := (d >> 8) & 0xffffff
			if rgb != last:
				last = rgb
				var key := "%s:%d" % [kit, rgb]
				if not tints.has(key):
					tints[key] = library.wall_tint(kit, rgb)
					if not tints.has(rgb):
						tints[rgb] = tints[key]
				last_out = tints[key]
			data[i] = (last_out << 8) | (d & 255)
		xfs.append(xf)
		datas.append(data)
		var part := mid.get_slice(".", 1)
		var outs := [_lists(lists, meta, mesh, mid, false)]
		# a back face (P2-038, owner 2026-11-15: the Middle Circle faces of the CP blocks are their backs): no colonnade
		# or arcade there, but the type's plain wall, service doors and small back shops, picked per bay
		var back_alt := []
		if not back_faces.is_empty() and (part == "gf_colonnade" or part == "gf_arcade"):
			var typ := mid.get_slice(".", 0)
			for ap: String in BACK_PARTS:
				var am: Mesh = library.mesh_of("%s.%s" % [typ, ap])
				back_alt.append(_lists(lists, meta, am, "%s.%s" % [typ, ap], false) if am != null else null)
		# (P2-434) a first floor window bay a stair moved to: drawn as the type's blank bay with the stair, no window pieces
		var swap_to := []
		if not swaps_of.is_empty() and part in Facade.Stairs.SWAP_PARTS:
			var bm: Mesh = library.mesh_of("%s.up_blank" % mid.get_slice(".", 0))
			var sm: Mesh = library.mesh_of("%s.stair_foot" % kit)
			if bm != null and sm != null:
				swap_to = [_lists(lists, meta, bm, "%s.up_blank" % mid.get_slice(".", 0), false), _lists(lists, meta, sm, "%s.stair_foot" % kit, false)]
		var pieces := []
		# the pieces this part of the kit carries (facade_logic.gd specs: pieces of one slot, the front sign board P2-048,
		# share the slot's hash and take back to back ranges of it; wall paint and posters only on solid wall, P2-076)
		var spill_all := 0.0
		var spill_kinds := []
		for spec: Dictionary in Facade.specs(library, kit, part):
			var pid := "%s.%s" % [kit, spec.piece]
			# (P2-434 round 2) a stair's first flight is the foot piece, run on down to the street
			var foot_m: Mesh = library.mesh_of("%s.stair_foot" % kit) if spec.piece == "stair" else null
			pieces.append([float(spec.hi), bool(spec.column), _lists(lists, meta, library.mesh_of(pid), pid, spec.piece in SMALL), int(spec.salt), float(spec.lo), str(spec.spill), drops_of.get(pid, {}),
				str(spec.piece) if spec.piece in Facade.FRONT else "", adds_of.get(pid, {}),
				_lists(lists, meta, foot_m, "%s.stair_foot" % kit, false) if foot_m != null else null])
			# goods out front by the shop's trade (P2-056): the spill slot's whole share decides whether a shop puts goods
			# out, its room which kind (interior_rooms.gd SPILL), from the kinds this kit has
			if spec.spill != "":
				spill_all = maxf(spill_all, float(spec.hi))
				spill_kinds.append(spec.spill)
		for i in cnt:
			var b := i * 12
			var ox := xf[b + 3]
			var oz := xf[b + 11]
			var cell := (1 if ox >= CELL_M else 0) + (2 if oz >= CELL_M else 0)
			var key := (pi << 20) | i
			if not back_alt.is_empty() and on_back_face(tile.origin.x + ox, tile.origin.z + oz, back_faces):
				var bh := bay_hash(ox, oz, 0, 7919)
				var which := 0 if bh < 0.4 else (1 if bh < 0.65 else 2)
				if back_alt[which] != null:
					(back_alt[which][cell] as Array).append(key)
					total += 1
					continue
			if not swap_to.is_empty() and swaps_of.has(key):
				(swap_to[0][cell] as Array).append(key)
				(swap_to[1][cell] as Array).append(key)
				total += 2
				continue
			(outs[0][cell] as Array).append(key)
			total += 1
			for pc: Array in pieces:
				var hy := 0 if pc[1] else roundi(xf[b + 7] * 2.0)
				var h := bay_hash(ox, oz, hy, pc[3])
				var on := h < float(pc[0]) and h >= float(pc[4])
				if pc[5] != "":
					on = h < spill_all and Rooms.spill(int(rooms.get(key, -1)), spill_kinds, h / spill_all) == pc[5]
				if not on and (pc[8] as Dictionary).has(key):
					on = true
				if on and ((pc[6] as Dictionary).has(key) or gone_keys.has(key)):
					on = false
				if pc[7] != "" and front_of.has(key):
					# (P2-434) the plan hung another front board here (a painted board for a flex sheet whose cells ran out)
					on = pc[7] == front_of[key]
				if on:
					((pc[9] if pc[9] != null and stretch_of.has(key) else pc[2])[cell] as Array).append(key)
					total += 1
	# (P2-434) a yard wall's stair gets the type's gf_plain under it (the shell paints shutters on a ground floor with no
	# module), from the open ground (sunk UNDER_SINK_M) to the first floor: a placement of its own after the tile's
	var unders: Dictionary = plan.get("under", {})
	var under_n := 0
	if not unders.is_empty():
		var upi := xfs.size()
		var uxf := PackedFloat32Array()
		var udata := PackedInt32Array()
		var j := 0
		for key: int in unders:
			var pxf: PackedFloat32Array = xfs[key >> 20]
			var typ := str(placements[key >> 20].module).get_slice(".", 0)
			var um: Mesh = library.mesh_of("%s.gf_plain" % typ)
			if um == null or pxf.is_empty():
				continue
			var b := (key & 0xfffff) * 12
			var u := pxf.slice(b, b + 12)
			var y0 := float(unders[key]) - UNDER_SINK_M
			var ys := (u[7] - y0) / Vector3(u[1], u[5], u[9]).length() / 3.2
			for c3 in [1, 5, 9]:
				u[c3] *= ys
			u[7] = y0
			uxf.append_array(u)
			udata.append((datas[key >> 20] as PackedInt32Array)[key & 0xfffff])
			var cell := (1 if u[3] >= CELL_M else 0) + (2 if u[11] >= CELL_M else 0)
			(_lists(lists, meta, um, "%s.gf_plain" % typ, false)[cell] as Array).append((upi << 20) | j)
			total += 1
			j += 1
		under_n = j
		xfs.append(uxf)
		datas.append(udata)
	# the placement layers of the tile (placement_layers.gd, written by the placement pass): a placement that lies in
	# one plane with another is stepped off it by the layer table, or left out
	var moves_all: Dictionary = layers.get("moves", {})
	var drops_all: Dictionary = layers.get("drops", {})
	var groups := []
	for k: int in lists:
		var m: Dictionary = meta[k]
		var moves: Dictionary = moves_all.get(m.id, {})
		var drops: Dictionary = drops_all.get(m.id, {})
		var picks: Dictionary = picks_of.get(m.id, {})
		var stretch: Dictionary = stretch_of if str(m.id).ends_with(".stair_foot") else {}
		var mk: String = library.kit_of.get(m.id, "")
		var fold_w := -1.0
		if fold and Rooms.folds(mk, str(m.id).get_slice(".", 1)):
			fold_w = Folded.half_width(mk, str(m.id).get_slice(".", 1))
		for cell in 4:
			var list: Array = lists[k][cell]
			if not drops.is_empty():
				var kept := []
				for key: int in list:
					if not drops.has(key):
						kept.append(key)
				total -= list.size() - kept.size()
				list = kept
			if list.is_empty():
				continue
			var buf := PackedFloat32Array()
			buf.resize(list.size() * 16)
			var keys := PackedInt32Array()
			keys.resize(list.size())
			var o := 0
			for key: int in list:
				var pi := key >> 20
				var i := key & 0xfffff
				var xf: PackedFloat32Array = xfs[pi]
				var b := i * 12
				for j in 12:
					buf[o + j] = xf[b + j]
				if stretch.has(key):
					# (P2-434) a stair's first flight down to the ground: its y axis scaled to the ground floor's height
					var ys := float(stretch[key]) / Vector3(buf[o + 1], buf[o + 5], buf[o + 9]).length()
					buf[o + 1] *= ys
					buf[o + 5] *= ys
					buf[o + 9] *= ys
				if not moves.is_empty() and moves.has(key):
					var mv: Vector3 = moves[key]
					buf[o + 3] += mv.x
					buf[o + 7] += mv.y
					buf[o + 11] += mv.z
				keys[o / 16] = key
				var d: int = (datas[pi] as PackedInt32Array)[i]
				buf[o + 12] = float((d >> 24) & 255) / 255.0
				buf[o + 13] = float((d >> 16) & 255) / 255.0
				buf[o + 14] = float((d >> 8) & 255) / 255.0
				# the wear, and the room of a shop or window bay with it (interior_rooms.gd encode); a folded shop's with FOLD
				var code := int(rooms.get(key, -1))
				if fold_w > 0.0 and net_codes.has(code):
					folds.append({"xf": buf.slice(o, o + 12), "room": code, "w": fold_w, "g": groups.size(), "o": o})
					code += Rooms.FOLD
				if picks.has(key):
					code = Rooms.with_pick(code, int(picks[key]))
				buf[o + 15] = Rooms.encode(float(d & 255) / 255.0, code)
				o += 16
			groups.append({"id": m.id, "mesh": m.mesh, "cell": cell, "small": m.small, "count": list.size(), "buffer": buf, "keys": keys})
	var top := ""
	for k: String in kit_n:
		if top == "" or int(kit_n[k]) > int(kit_n[top]):
			top = k
	return {"groups": groups, "instances": total, "unknown": unknown_n, "tints": tints, "kit": top if top != "" else Library.SHELL_KIT, "folds": folds,
		"under": under_n}


## The shell UV2 with every wall tint repainted: the colour its modules took (same building, same baked tint), else the
## photo colour of the tile's main kit. UV2.x is the tint as a whole number (0 = no tint), y the wear.
static func shell_tints(uv2: PackedVector2Array, tints: Dictionary, kit: String, library: Library) -> PackedVector2Array:
	var last := -1.0
	var last_out := 0.0
	for i in uv2.size():
		var t := uv2[i].x
		if t < 0.5:
			continue
		if t != last:
			last = t
			var rgb := roundi(t)
			last_out = float(tints[rgb] if tints.has(rgb) else library.wall_tint(kit, rgb))
		uv2[i].x = last_out
	return uv2


## Is a world point on a back face ring ({x, z, r0, r1} of the folder's plots.json `back_faces`)?
static func on_back_face(x: float, z: float, back_faces: Array) -> bool:
	for b: Dictionary in back_faces:
		var d := Vector2(x - float(b.x), z - float(b.z)).length()
		if d >= float(b.r0) and d <= float(b.r1):
			return true
	return false


static func _lists(lists: Dictionary, meta: Dictionary, mesh: Mesh, mid: String, small: bool) -> Array:
	var k := mesh.get_instance_id()
	if not lists.has(k):
		lists[k] = [[], [], [], []]
		meta[k] = {"id": mid, "mesh": mesh, "small": small}
	return lists[k]


## A number in [0, 1) from a bay's place (x, z in tile metres, a height step) and a salt: the same bay always draws the
## same, whatever else changes in the tile.
## The room codes of a tile's shop and window bays (P2-056, interior_rooms.gd assign): instance key ((placement << 20)
## | instance) -> room code, for every bay whose module draws a room. Pure.
static func room_codes(tile: Dictionary, library: Library) -> Dictionary:
	var items := []
	var keys := []
	var placements: Array = tile.header.get("placements", [])
	for pi in placements.size():
		var p: Dictionary = placements[pi]
		var mid := str(p.module)
		var cnt := int(p.count)
		if not library.kit_of.has(mid) or cnt <= 0:
			continue
		var kit: String = library.kit_of[mid]
		var cls := Rooms.class_of(kit, mid.get_slice(".", 1))
		if cls < 0:
			continue
		var xf := TileReader.floats(tile, int(p.xforms), cnt * 12)
		for i in cnt:
			var b := i * 12
			# the bay's x axis (along the wall, its length the bay's scale) and z axis (out of the wall)
			var ax := Vector3(xf[b], xf[b + 4], xf[b + 8])
			var az := Vector2(xf[b + 2], xf[b + 10]).normalized()
			items.append({"x": xf[b + 3], "y": xf[b + 7], "z": xf[b + 11], "nx": az.x, "nz": az.y, "w": ax.length() * 3.0, "kit": kit, "cls": cls})
			keys.append((pi << 20) | i)
	# (P2-362) a shop takes only a trade its kit has front boards for, so its board names its room's trade
	var codes := Rooms.assign(items, library.boards.allowed if library.boards != null else {})
	var out := {}
	for k in keys.size():
		out[keys[k]] = codes[k]
	return out


## Main thread, every frame (world_stream.gd): hands the room images to the kit materials once they are loaded.
func tick() -> void:
	if lib != null and lib.poll_rooms():
		if "rooms" in _style_off():
			lib.set_rooms(false)
	if lib != null:
		lib.poll_nets()
	if lib != null and lib.poll_surfaces():
		if "surfaces" in _style_off():
			lib.set_surfaces(false)


static func _style_off() -> PackedStringArray:
	var ml := Engine.get_main_loop()
	var args: Node = (ml as SceneTree).root.get_node_or_null("GameArgs") if ml is SceneTree else null
	return str(args.get("style_off")).split(",") if args != null else PackedStringArray()


## True while the room and surface images load (the city waits for them before it reports ready, so shots show the
## rooms); `nets` true also while the folded rooms' nets load (they start after the city is ready: the reel rig waits).
func rooms_pending(nets := false) -> bool:
	return lib != null and ((lib.rooms != null and lib.rooms.pending()) or (lib.surfaces != null and lib.surfaces.pending())
		or (nets and lib.nets != null and lib.nets.pending()))


static func bay_hash(x: float, z: float, hy: int, salt: int) -> float:
	var h := hash(Vector4i(roundi(x * 4.0), roundi(z * 4.0), hy, salt))
	return float(h & 0xffff) / 65536.0


func attach(tile: Dictionary, part: Variant) -> bool:
	if int(part.at) == 0:
		TileMesh.attach(root, id, tile, part)
		if part.node != null:
			part.nodes.append(part.node)
		if part.get("rooms") != null:
			# (P2-350) the folded shop rooms behind the shell's cut openings: drawn as far as the shell, no shadow of
			# their own (the shell round the opening shades them)
			var ri := MeshInstance3D.new()
			ri.name = "%s_%s_rooms" % [id, tile.id]
			ri.mesh = part.rooms
			ri.position = tile.origin
			ri.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			root.add_child(ri)
			part.nodes.append(ri)
	var groups: Array = part.groups
	var end := mini(int(part.at) + STEP_NODES, groups.size())
	for gi in range(int(part.at), end):
		var g: Dictionary = groups[gi]
		var mmi := MultiMeshInstance3D.new()
		var small: bool = g.small
		# modules buildings_<tile>_m<n>, small pieces buildings_<tile>_p<n> (stream layers can hide either alone)
		mmi.name = "%s_%s_%s%d" % [id, tile.id, "p" if small else "m", gi]
		mmi.multimesh = g.mm
		# (which module or piece it draws, for the harness checks: city('shimmer') and city('tris') name it)
		mmi.set_meta("module", str(g.id))
		mmi.position = tile.origin
		mmi.visibility_range_end = PIECE_RANGE_M if small else MODULE_RANGE_M
		mmi.visibility_range_end_margin = 20.0
		mmi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF
		# no module casts a sun shadow: a MultiMesh is culled as one box, so every instance of a cell would draw in
		# every shadow split it touches (the shells keep the buildings' shadows; SSAO shades the reliefs)
		mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(mmi)
		part.nodes.append(mmi)
	part.at = end
	if end < groups.size():
		return false
	part["on"] = true
	_fold_add(part.get("fold", {}), 1)
	live += 1
	triangles += int(part.triangles)
	instances += int(part.instances)
	multimeshes += groups.size()
	unknown += int(part.unknown)
	return true


func dispose(_tile: Dictionary, part: Variant) -> bool:
	if part.get("on", false):
		part["on"] = false
		_fold_add(part.get("fold", {}), -1)
		live -= 1
		triangles -= int(part.triangles)
		instances -= int(part.instances)
		multimeshes -= (part.groups as Array).size()
		unknown -= int(part.unknown)
	for n: Node in part.get("nodes", []):
		if is_instance_valid(n):
			if n.is_inside_tree():
				n.free()
			else:
				n.queue_free()
	part.nodes = []
	part.node = null
	part.mesh = null
	part.groups = []
	part.rooms = null
	return true


func _fold_add(st: Dictionary, k: int) -> void:
	for key: String in st:
		fold_stats[key] = fold_stats[key] + st[key] * k


func info() -> Dictionary:
	return {"tiles": live, "triangles": triangles, "instances": instances, "multimeshes": multimeshes, "unknownModules": unknown, "rooms": lib.rooms_info(), "surfaces": lib.surfaces_info(),
		"folded": fold_stats.merged({"on": folded_on, "nets": lib.nets_info()})}

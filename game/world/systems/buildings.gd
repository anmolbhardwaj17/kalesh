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
const Sets := preload("res://render/materials/surface_sets.gd")
const Tracer := preload("res://world/kits/tracer_front.gd")
const Wear := preload("res://world/kits/wear_decals.gd")
const DoorGoods := preload("res://world/kits/door_goods.gd")
const ONLY := ["building"]
const CELL_M := 125.0
## visibility range ends, measured from a cell's middle (a 125 m cell reaches about 88 m from it)
const MODULE_RANGE_M := 200.0
const PIECE_RANGE_M := 120.0
const SMALL := ["board", "ac", "rail", "vsign", "tank", "board_tilt", "board_lamp", "board_goose", "flex", "glow", "vboard", "band", "stack", "enamel", "small", "notice", "wallsign", "upflex", "upboards", "blade", "shutpaint", "cables", "wallboards", "overboard", "goods_drums", "goods_pipes", "goods_cartons", "goods_sacks", "goods_rack", "grille_fold", "grille_door"]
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
## the folded rooms of the live tiles: shops, shops whose wall the shell did not reach (left as shader rooms), shops
## whose opening the shell had only in part, and the opening area asked and cut (m2)
## (P2-747) the tile that holds the tracer front's pieces ("" none)
var tracer_at := ""
var fold_stats := {"shops": 0, "unfolded": 0, "partial": 0, "holeM2": 0.0, "cutM2": 0.0}
var _wear_wait := []  # (P2-754) attached tiles whose wear marks wait for their ground (wear_decals.gd)


func _init(parent: Node3D, stand_ins: Dictionary) -> void:
	root = parent
	# (P2-510) the streamed city loads the kit textures by district (kit_residency.gd), unless --style-off=residency
	if _lib == null:
		Library.lazy = not "residency" in _style_off()
	lib = library()
	Library.lazy = false
	if lib.residency != null and parent != null:
		parent.tree_exiting.connect(lib.residency.finish)
		# (P2-687) the district kits go with the city (the library outlives it); its tiles went when its core left
		parent.tree_exiting.connect(lib.residency.release)
	materials = stand_ins.duplicate()
	materials["building"] = lib.shell_material
	if lib.rooms != null:
		lib.rooms.start()
	if lib.surfaces != null:
		lib.surfaces.start()
	# (P2-744) the scanned wall sets (only with --surfaces=sets)
	Sets.start()
	# (P2-819) the sets' pool task is static: one the city's poll never collected (a city gone before its loads were made
	# into arrays, the test run's quit) was "Pages in use ... WorkerThreadPool::Group" at exit; a next city starts it again
	if parent != null and not parent.tree_exiting.is_connected(Sets.finish):
		parent.tree_exiting.connect(Sets.finish)
	folded_on = not "folded" in _style_off()
	Wear.setup(parent, _style_off())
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
	var cells := cells_of(tile, lib, back_faces, Layers.read(layers_dir, str(tile.get("path", "")).get_file().get_basename()), folded_on)
	# the shells take the same photo wall colours as their modules (a far building keeps its colour as it nears)
	var tints: Dictionary = cells.tints
	var kit: String = cells.kit
	_tile_kits_mutex.lock()
	_tile_kits[tile.key] = kit
	_tile_kits_mutex.unlock()
	if lib.residency != null:
		lib.residency.want(tile.key, cells.kits)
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
	return {"kits": cells.kits, "mesh": shell.mesh, "triangles": int(shell.triangles) + (rmesh.surface_get_array_index_len(0) / 3 if rmesh != null else 0),
		"node": null, "groups": groups, "instances": cells.instances, "unknown": cells.unknown, "nodes": [], "at": 0, "rooms": rmesh,
		"fold": rooms.stats, "tracer": cells.tracer, "wear": cells.wear, "door": cells.door}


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
static func cells_of(tile: Dictionary, library: Library, back_faces: Array = [], layers: Dictionary = {}, fold := false) -> Dictionary:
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
	var folds := []
	var net_codes := {}
	var trace := Tracer.on()
	var tracer := []
	var wear := []
	var door := []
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
		var pieces := []
		# pieces of one slot (the front sign board, P2-048) share the slot's hash and take back to back ranges of it
		var slot_at := {}
		for piece: String in Modules.PIECES:
			var spec: Dictionary = Modules.PIECES[piece]
			if not part in spec.from:
				continue
			# wall paint and posters only on solid wall (P2-076): not on a bay whose window or door they would cover
			var rec: Array = Modules.RECIPES.get(kit, {}).get(part, Modules.DEFAULT.get(part, ["", {}]))
			if not Modules.clears(piece, str(rec[0]), rec[1]):
				continue
			var s := library.share(kit, piece)
			var pid := "%s.%s" % [kit, piece]
			var pm: Mesh = library.mesh_of(pid)
			if s <= 0.0 or pm == null:
				continue
			var slot: String = spec.get("slot", "")
			var lo := 0.0
			var salt := piece.hash()
			if slot != "":
				lo = float(slot_at.get(slot, 0.0))
				slot_at[slot] = lo + s
				salt = slot.hash()
			pieces.append([lo + s, bool(spec.column), _lists(lists, meta, pm, pid, piece in SMALL), salt, lo, piece.trim_prefix("goods_") if slot == "spill" else ""])
		# goods out front by the shop's trade (P2-056): the spill slot's whole share decides whether a shop puts goods out,
		# its room which kind (interior_rooms.gd SPILL), from the kinds this kit has
		var spill_all := float(slot_at.get("spill", 0.0))
		var spill_kinds := []
		for pc: Array in pieces:
			if pc[5] != "":
				spill_kinds.append(pc[5])
		for i in cnt:
			var b := i * 12
			var ox := xf[b + 3]
			var oz := xf[b + 11]
			var cell := (1 if ox >= CELL_M else 0) + (2 if oz >= CELL_M else 0)
			var key := (pi << 20) | i
			if Wear.on and Wear.in_corridor(tile.origin.x + ox, tile.origin.z + oz, Wear.off):  # (P2-754) its wear marks
				wear.append(Wear.bay(part, Tracer.xf_of(xf, b), tile.origin))
			if not back_alt.is_empty() and on_back_face(tile.origin.x + ox, tile.origin.z + oz, back_faces):
				var bh := bay_hash(ox, oz, 0, 7919)
				var which := 0 if bh < 0.4 else (1 if bh < 0.65 else 2)
				if back_alt[which] != null:
					(back_alt[which][cell] as Array).append(key)
					total += 1
					continue
			# (P2-747) the tracer front, switch on: its upper bays and parapet go to library pieces, its shops keep the module
			# (a swapped bay keeps the kit's pieces on it: blade boards, AC units, grilles; the shop under the library sign
			# frame keeps none, so its kit board does not stand in the frame's place)
			var tf := Tracer.front_of(tile.origin.x + ox, tile.origin.z + oz, xf, b) if trace else -1
			var swapped := false
			if tf >= 0:
				tracer.append({"part": part, "xf": Tracer.xf_of(xf, b), "front": tf})
				if part == "gf_shop":
					(outs[0][cell] as Array).append(key)
					total += 1
					continue
				swapped = Tracer.swap_of(part, false) != "keep"
			if not swapped:
				(outs[0][cell] as Array).append(key)
				total += 1
			# (P2-767) the golden corridor: every shop with a trade puts its trade's goods out (door_goods.gd)
			var cor := part == "gf_shop" and DoorGoods.in_corridor(tile.origin.x + ox, tile.origin.z + oz)
			var code := int(rooms.get(key, -1))
			if cor:
				var dg := DoorGoods.item(Tracer.xf_of(xf, b), code, kit, spill_kinds)
				if not dg.is_empty():
					door.append(dg)
			for pc: Array in pieces:
				var hy := 0 if pc[1] else roundi(xf[b + 7] * 2.0)
				var h := bay_hash(ox, oz, hy, pc[3])
				var on := h < float(pc[0]) and h >= float(pc[4])
				if pc[5] != "" and cor:
					on = code >= 0 and code < Rooms.ROOMS.size() and DoorGoods.pick(Rooms.ROOMS[code], spill_kinds + DoorGoods.laid(), bay_hash(ox, oz, 0, 3301)) == pc[5]
				elif pc[5] != "":
					on = h < spill_all and Rooms.spill(code, spill_kinds, h / spill_all) == pc[5]
				if on:
					(pc[2][cell] as Array).append(key)
					total += 1
	# the placement layers of the tile (placement_layers.gd, written by the placement pass): a placement that lies in
	# one plane with another is stepped off it by the layer table, or left out
	var moves_all: Dictionary = layers.get("moves", {})
	var drops_all: Dictionary = layers.get("drops", {})
	var groups := []
	for k: int in lists:
		var m: Dictionary = meta[k]
		var moves: Dictionary = moves_all.get(m.id, {})
		var drops: Dictionary = drops_all.get(m.id, {})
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
				buf[o + 15] = Rooms.encode(float(d & 255) / 255.0, code)
				o += 16
			groups.append({"id": m.id, "mesh": m.mesh, "cell": cell, "small": m.small, "count": list.size(), "buffer": buf, "keys": keys})
	var top := ""
	for k: String in kit_n:
		if top == "" or int(kit_n[k]) > int(kit_n[top]):
			top = k
	var main := top if top != "" else Library.SHELL_KIT
	# (P2-510) every kit the tile draws: its modules' and its shells' sign kit (kit_residency.gd)
	var kits := kit_n.keys()
	if not kits.has(main):
		kits.append(main)
	return {"groups": groups, "instances": total, "unknown": unknown_n, "tints": tints, "kit": main, "folds": folds, "kits": kits,
		"tracer": tracer, "wear": wear, "door": door}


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
	if lib != null and lib.residency != null:
		# (P2-510) the district map of the kits, read once; the margin ring round the streamed city's focus
		var core: Variant = root.get("core")
		if core != null and root.get("booted") == true:
			# (after the boot: the scan's workers would slow the first ring)
			lib.residency.scan(root.get("index"), lib.kit_of)
			var tgt: Variant = core.get("target")
			# (P2-541) validity first: vehicle('use') frees the focus node and the city sets the new one after this tick
			if is_instance_valid(tgt) and tgt is Node3D:
				lib.residency.near((tgt as Node3D).global_position)
		lib.residency.tick()
	if lib != null and lib.poll_rooms():
		if "rooms" in _style_off():
			lib.set_rooms(false)
	if lib != null:
		lib.poll_nets()
	Sets.poll()
	Wear.tick(root, _wear_wait)
	DoorGoods.tick()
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
		# (P2-510) the tile's kits are bound before it draws (loaded ahead by tick in the common case)
		if lib.residency != null:
			lib.residency.ensure(part.get("kits", []))
			lib.residency.attached(tile.key)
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
		if not (part.get("tracer", []) as Array).is_empty():  # (P2-747) the tracer front's library pieces
			var tn: Node3D = Tracer.place(root, str(tile.id), tile.origin, part.tracer)
			if tn != null:
				part.nodes.append(tn)
				tracer_at = tile.id
		if not (part.get("door", []) as Array).is_empty():  # (P2-767) the library goods at the shop doors
			var dn: Node3D = DoorGoods.place(root, str(tile.id), tile.origin, part.door)
			if dn != null:
				part.nodes.append(dn)
		if not (part.get("wear", []) as Array).is_empty() or Wear.touches(tile.origin):  # (P2-754) placed in tick
			_wear_wait.append({"tile": tile, "part": part, "tries": 0})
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


func dispose(tile: Dictionary, part: Variant) -> bool:
	if lib.residency != null:
		lib.residency.drop(tile.key)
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
			if n.name.begins_with("door_goods_"):  # (P2-767) the census keys of its shops
				DoorGoods.forget(n as Node3D)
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


## (P2-510) The kit residency set: {on, resident, loading, common, tiles, loads, frees, syncLoads, worstBindMs, ...}.
func residency() -> Dictionary:
	if lib == null or lib.residency == null:
		return {"on": false, "resident": lib.data.kits.keys() if lib != null else []}
	return lib.residency.info()


func info() -> Dictionary:
	return {"residency": residency(), "tiles": live, "triangles": triangles, "instances": instances, "multimeshes": multimeshes, "unknownModules": unknown, "rooms": lib.rooms_info(), "surfaces": lib.surfaces_info(),
		"surfaceSets": Sets.info(), "tracer": {"on": Tracer.on(), "tile": tracer_at, "seen": Tracer.seen, "decals": Tracer.decals},
		"wear": Wear.stats.merged({"on": Wear.on, "waiting": _wear_wait.size()}),
		"folded": fold_stats.merged({"on": folded_on, "nets": lib.nets_info()})}

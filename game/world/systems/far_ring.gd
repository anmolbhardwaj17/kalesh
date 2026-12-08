## The two far rings of the streaming core (P2-012, TECH.md "Streaming (ST1)", "Rendering of the city (LD1)"):
##   shells   ring 1: one baked mesh per 250 m tile (its buildings as height field blocks on its ground, made of
##            125 m raster cells merged per tile so a shell is one draw), loaded as the tile comes within about
##            900 m and shown while the tile's full detail is not live;
##   skyline  ring 2: one baked mesh per 1 km cell of the map, loaded within SKY_M of the focus (P2-554; all at the
##            start before), drawn past `edge_m`; with it the ground skirt past the map's edge (P2-554, its own
##            cells, drawn at every distance) and the horizon floor (far_floor.gdshader: the land on into the haze).
##            P2-1019: on the composite city the skirt cells are the backdrop band (edge.json ring, its ground class map).
##            P2-1020: the band's blocks: shells per 250 m tile (lod/band/) and massing per 1 km cell (lod/mass/), held
##            with their skirt cell (no step of their own: the skyline ring's enter and exit carry them), and one mesh
##            of impostor cards for the whole band (lod/band_cards.kfl, far_lod.gdshader `card`), read once at attach.
##            P2-1021: the skyline rim past the band (lod/rim.kfl, one mesh: towers, chimneys, the ridge, the river and
##            the skyline marks), read once at attach and drawn at every distance in the far shader with the engine's
##            fog, like the band in front of it (closed by the haze by day, its windows lit at night);
##            `--style-off=rim` leaves it out.
## The meshes are written by tools/bake/lod/build.ts into <tile folder>/lod/ (KFL1 files). The core says which cells
## come and go (register_ring, ring_enter, ring_exit); this file reads a file on a worker, makes its mesh there (headless
## on the main thread, P2-698) and adds the node on the main thread, at most ATTACH_PER_FRAME a frame. The hand-over between the rings and the
## fade of a shell under its full tile are in game/world/lod/far_lod.gdshader. It draws the map, never moves it.
## `--style-off=far` leaves it out (the cost A/B).
extends Node3D

const RingPlan := preload("res://world/streaming/ring_plan.gd")
const WorldFrame := preload("res://geo/world_frame.gd")
const SHADER := preload("res://world/lod/far_lod.gdshader")
const FLOOR_SHADER := preload("res://world/lod/far_floor.gdshader")
const GroundClass := preload("res://world/plots/ground_class.gd")
const BootPreload := preload("res://core/boot_preload.gd")
const FarLights := preload("res://world/lod/far_lights.gd")
## (P2-554) The composite city's far meshes (npm run farlod:city), keyed by its compositeHash.
const CITY_DIR := "res://world/tiles_city/"
## (P2-554) The skyline and the skirt load within this many metres of the focus (and EDGE_PAST_SKY_M past the edge).
const SKY_M := 4000.0
const SKY_PAST_EDGE_M := 3000.0
## The skirt's pseudo ring in the load queue.
const RING_SKIRT := 3
## (P2-1020) the band's shells, massing and cards in the load queue
const RING_BAND := 4
const RING_MASS := 5
const RING_CARDS := 6
## (P2-1021) the rim in the load queue
const RING_RIM := 7
## the cards turn to the camera: their drawn corners reach this far past the mesh's own box (half the widest card)
const CARD_CULL_M := 200.0
## The horizon floor's disc radius, metres (to well past where the earth would hide it).
const FLOOR_M := 1.0e6
## Where the shells hand over to the skyline, metres from the camera over the ground, at the default full ring.
const EDGE_M := 850.0
## The edge stays this far past the full ring when the full ring grows (fly mode, RingPlan.fly_reach).
const EDGE_PAST_FULL_M := 475.0
## A shell fades out over this many seconds once its tile's full detail is live.
const FADE_S := 0.5
const ATTACH_PER_FRAME := 2
## far_lod.gdshader's band_m: a skyline cell wholly nearer than EDGE less this, or a shell wholly past the edge, has
## every fragment discarded, so it is hidden instead (P2-531: no vertex, raster or discard cost for it). MARGIN_M keeps
## the test safe against the camera moving after it.
const BAND_M := 80.0
const MARGIN_M := 20.0

var dir := ""
var core: Node = null
var shells_mat: ShaderMaterial = null
var sky_mat: ShaderMaterial = null
## tile key -> {node: MeshInstance3D or null, vis: float, tris: int, bytes: int}
var shells := {}
## cell key -> MeshInstance3D
var sky := {}
## (P2-554) cell key -> MeshInstance3D: the ground skirt past the map's edge
var skirt := {}
var skirt_mat: ShaderMaterial = null
## (P2-1020) tile key -> MeshInstance3D (null while read): the band's shells; cell key -> the band's massing
var band := {}
var mass := {}
var cards: MeshInstance3D = null
## (P2-1021) the skyline rim (one mesh)
var rim: MeshInstance3D = null
## (P2-1023) the band's night lights (far_lights.gd, one MultiMesh)
var lights: MultiMeshInstance3D = null
var card_mat: ShaderMaterial = null
## 1 km cell key -> its band shell tiles
var _band_by_cell := {}
var floor_node: MeshInstance3D = null
var legacy := false
## the most file bytes held at once (shells, sky and skirt) since the start
var bytes_peak := 0
## node -> its ground square (Rect2 in world x, z) for the edge test
var _rect := {}
var meta := {}
var edge_m := EDGE_M
var _jobs := {}
## (P2-698) False in a headless run (BootPreload.threads_make_resources): the dummy renderer's mesh RID owner is not
## thread safe, and a far mesh made on a worker while another thread made one came back broken ('Attempting to
## initialize the wrong RID', 'Parameter "m" is null' in mesh_add_surface; auto_top and scooter_top about 1 parallel
## quick in 10). Then the worker reads the file and its arrays and `_collect` makes the mesh on the main thread.
var worker_meshes := BootPreload.threads_make_resources()
var _ready_list: Array = []
var _mutex := Mutex.new()
var _tris := {"shells": 0, "sky": 0, "skirt": 0, "band": 0, "mass": 0, "cards": 0, "rim": 0}
var _bytes := {"shells": 0, "sky": 0, "skirt": 0, "band": 0, "mass": 0, "cards": 0, "rim": 0}
## running counts: shell tiles entered and left, shells hidden under a full tile and shown again
var _count := {"entered": 0, "left": 0, "hid": 0, "showed": 0}


## Adds the far rings to a streamed world (game/world/world_stream.gd) when its folder has them. Null otherwise, with
## the reason printed (a folder baked before the far rings, or one whose far meshes belong to another bake).
## `legacy` keeps the P2-012 ring (every skyline cell at the start, no skirt or floor; `--style-off=farcity`).
## `no_band` (P2-1019, `--style-off=band`) leaves the skirt cells out: the backdrop band's ground A/B.
## `no_blocks` (P2-1020, `--style-off=bandblocks`) leaves the band's shells, massing and cards out: their A/B.
## `no_rim` (P2-1021, `--style-off=rim`) leaves the skyline rim out: its A/B. `no_lights` (P2-1023, `farlights`) the lights.
static func attach(world: Node3D, folder: String, bake_hash: String, stream: Node, legacy := false, no_band := false, no_blocks := false, no_rim := false, no_lights := false) -> Node3D:
	var f := folder + "lod/index.json"
	if not FileAccess.file_exists(f):
		print("far ring: %s has no far meshes (node tools/bake/lod/build.ts)" % folder)
		return null
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(f))
	if typeof(parsed) != TYPE_DICTIONARY:
		push_warning("far ring: %s is not a far mesh index" % f)
		return null
	if str(parsed.get("bakeHash", "")) != bake_hash:
		print("far ring: the far meshes are of bake %s, the tiles of %s: run node tools/bake/lod/build.ts" % [parsed.get("bakeHash", ""), bake_hash])
		return null
	var out: Node3D = (load("res://world/systems/far_ring.gd") as GDScript).new()
	out.name = "FarRing"
	out.dir = folder
	out.meta = parsed
	out.core = stream
	world.add_child(out)
	stream.plan.radius[RingPlan.RING_SHELLS] = EDGE_M + 50.0
	stream.register_ring(RingPlan.RING_SHELLS, out)
	out.legacy = legacy
	if legacy:
		stream.register_ring(RingPlan.RING_SKYLINE, out)
		return out
	stream.plan.radius[RingPlan.RING_SKYLINE] = SKY_M
	var extra: Array = []
	if no_band:
		out.meta = parsed.duplicate()
		out.meta["skirt"] = {}
		print("far ring: the band's ground is off (--style-off=band)")
	if no_blocks:
		out.meta = out.meta.duplicate()
		out.meta["bandShells"] = {}
		out.meta["bandMass"] = {}
		out.meta["bandCards"] = null
		print("far ring: the band's blocks are off (--style-off=bandblocks)")
	var bs: Variant = out.meta.get("bandShells", {})
	if bs is Dictionary:
		for id: String in bs:
			var c := str((bs[id] as Dictionary).get("cell", ""))
			if not out._band_by_cell.has(c):
				out._band_by_cell[c] = []
			(out._band_by_cell[c] as Array).append(id)
	for id: String in (out.meta.get("skirt", {}) as Dictionary):
		var p := id.split("_")
		extra.append(Vector2i(int(p[0]), int(p[1])))
	stream.add_sky_cells(extra)
	stream.register_ring(RingPlan.RING_SKYLINE, out)
	out._make_floor()
	if out.meta.get("bandCards") is Dictionary:
		out._load(RING_CARDS, Vector2i.ZERO, folder + "lod/band_cards.kfl")
	if out.meta.get("rim") is Dictionary and not no_rim:
		out._load(RING_RIM, Vector2i.ZERO, folder + "lod/rim.kfl")
	elif no_rim:
		print("far ring: the skyline rim is off (--style-off=rim)")
	if out.meta.get("lights") is Dictionary and not no_lights and not no_blocks:
		out.lights = FarLights.attach(out, folder + "lod/lights.klt")
	return out


func _init() -> void:
	shells_mat = ShaderMaterial.new()
	shells_mat.shader = SHADER
	sky_mat = ShaderMaterial.new()
	sky_mat.shader = SHADER
	sky_mat.set_shader_parameter("sky", true)
	# the skirt never hands over: drawn at every distance (it stands where no tile is)
	skirt_mat = ShaderMaterial.new()
	skirt_mat.shader = SHADER
	skirt_mat.set_shader_parameter("edge_m", 1.0e9)
	# (P2-1033) the band's ground: the feather from the map's tone in its colour alpha, fields and roofs by class
	skirt_mat.set_shader_parameter("ground_band", true)
	# (P2-471) the bare ground takes the ground class of its district zone, the same tone the near ground has
	# (P2-1020) the band's impostor cards: the far shader's card mode, never handed over
	card_mat = ShaderMaterial.new()
	card_mat.shader = SHADER
	card_mat.set_shader_parameter("edge_m", 1.0e9)
	card_mat.set_shader_parameter("card", true)
	for m: ShaderMaterial in [shells_mat, sky_mat, skirt_mat, card_mat]:
		GroundClass.apply(m)


## (P2-554) The horizon floor: one disc under the camera, drawn behind everything (far_floor.gdshader). Its height is
## the map's lowest far ground less 20 m (the skirt cells' and skyline cells' lowest origin).
func _make_floor() -> void:
	var low := INF
	for part: String in ["sky", "skirt"]:
		var cells: Dictionary = meta.get(part, {})
		for id: String in cells:
			var o: Array = (cells[id] as Dictionary).get("origin", [])
			if o.size() == 3:
				low = minf(low, float(o[1]))
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	var v := PackedVector3Array([Vector3.ZERO])
	var idx := PackedInt32Array()
	const SEG := 48
	for i in SEG:
		var a := TAU * i / SEG
		v.append(Vector3(cos(a) * FLOOR_M, 0.0, sin(a) * FLOOR_M))
	for i in SEG:
		idx.append_array([0, 1 + i, 1 + (i + 1) % SEG])
	arrays[Mesh.ARRAY_VERTEX] = v
	arrays[Mesh.ARRAY_INDEX] = idx
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	var mat := ShaderMaterial.new()
	mat.shader = FLOOR_SHADER
	mat.set_shader_parameter("floor_y", (low if is_finite(low) else 200.0) - 20.0)
	floor_node = MeshInstance3D.new()
	floor_node.name = "far_floor"
	floor_node.mesh = mesh
	floor_node.material_override = mat
	floor_node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	floor_node.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	floor_node.custom_aabb = AABB(Vector3(-1.0e7, -1.0e5, -1.0e7), Vector3(2.0e7, 2.0e5, 2.0e7))
	add_child(floor_node)


func ring_enter(ring: int, cell: Vector2i) -> void:
	var id := "%d_%d" % [cell.x, cell.y]
	if ring == RingPlan.RING_SHELLS:
		if shells.has(cell) or not (meta.get("shells", {}) as Dictionary).has(id):
			return
		shells[cell] = {"node": null, "vis": 0.0 if core.is_live(cell) else 1.0, "tris": 0, "bytes": 0}
		_count.entered += 1
		_load(ring, cell, dir + "lod/shells/%s.kfl" % id)
	elif ring == RingPlan.RING_SKYLINE:
		var has_sky := (meta.get("sky", {}) as Dictionary).has(id)
		var has_skirt := (meta.get("skirt", {}) as Dictionary).has(id)
		if has_sky and not sky.has(cell):
			sky[cell] = null
			_load(ring, cell, dir + "lod/sky/%s.kfl" % id)
		if has_skirt and not skirt.has(cell):
			skirt[cell] = null
			_load(RING_SKIRT, cell, dir + "lod/skirt/%s.kfl" % id)
		# (P2-1020) the band's blocks of the cell come with it
		if (meta.get("bandMass", {}) as Dictionary).has(id) and not mass.has(cell):
			mass[cell] = null
			_load(RING_MASS, cell, dir + "lod/mass/%s.kfl" % id)
		for tid: String in _band_by_cell.get(id, []):
			var p := tid.split("_")
			var t := Vector2i(int(p[0]), int(p[1]))
			if not band.has(t):
				band[t] = null
				_load(RING_BAND, t, dir + "lod/band/%s.kfl" % tid)


func ring_exit(ring: int, cell: Vector2i) -> void:
	if ring == RingPlan.RING_SHELLS and shells.has(cell):
		var e: Dictionary = shells[cell]
		_count.left += 1
		if e.node != null:
			_tris.shells -= int(e.tris)
			_bytes.shells -= int(e.bytes)
			_rect.erase(e.node)
			(e.node as Node).queue_free()
		shells.erase(cell)
	elif ring == RingPlan.RING_SKYLINE:
		# (P2-554) the skyline and the skirt of a cell past SKY_M go
		var drop: Array = [[sky, "sky", cell], [skirt, "skirt", cell], [mass, "mass", cell]]
		for tid: String in _band_by_cell.get("%d_%d" % [cell.x, cell.y], []):
			var p := tid.split("_")
			drop.append([band, "band", Vector2i(int(p[0]), int(p[1]))])
		for part: Array in drop:
			var d: Dictionary = part[0]
			var c: Vector2i = part[2]
			if not d.has(c):
				continue
			var mi: Variant = d[c]
			if mi != null:
				_tris[part[1]] -= int((mi as Node).get_meta("tris", 0))
				_bytes[part[1]] -= int((mi as Node).get_meta("bytes", 0))
				_rect.erase(mi)
				(mi as Node).queue_free()
			d.erase(c)


func _load(ring: int, cell: Vector2i, path: String) -> void:
	var key := [ring, cell]
	if _jobs.has(key):
		return
	_jobs[key] = WorkerThreadPool.add_task(_read.bind(ring, cell, path))


## Worker: reads a KFL1 file and makes its mesh (headless only its arrays: `worker_meshes`).
func _read(ring: int, cell: Vector2i, path: String) -> void:
	var out := {"ring": ring, "cell": cell, "mesh": null, "error": ""}
	var bytes := FileAccess.get_file_as_bytes(path)
	var m := read_kfl1(bytes, worker_meshes, ring == RING_CARDS)
	if m.has("error"):
		out.error = "%s: %s" % [path, m.error]
	else:
		out.mesh = m.mesh
		out.arrays = m.get("arrays", [])
		out.origin = m.origin
		out.tris = m.tris
		out.bytes = bytes.size()
	_mutex.lock()
	_ready_list.append(out)
	_mutex.unlock()


## A KFL1 far mesh (tools/bake/lod/farlod.ts encodeKFL1) as {mesh: ArrayMesh, origin: Vector3, tris} or {error}.
## `make_mesh` false leaves `mesh` null and gives the surface's `arrays` instead (mesh_of makes it, main thread).
## `card_width` (the band's impostor cards, P2-1021 round 2): the bake's NORMAL.x is a card's signed half width, but the
## engine stores normals as unit vectors (octahedral), so every card came out 2 m wide (the owner's thin pale pillars);
## it rides in UV.x instead, which far_lod.gdshader's `card` mode reads.
static func read_kfl1(bytes: PackedByteArray, make_mesh := true, card_width := false) -> Dictionary:
	if bytes.size() < 28 or bytes.slice(0, 4).get_string_from_ascii() != "KFL1":
		return {"error": "not a KFL1 far mesh"}
	if bytes.decode_u32(4) != 1:
		return {"error": "KFL1 version %d" % bytes.decode_u32(4)}
	var v := bytes.decode_u32(8)
	var t := bytes.decode_u32(12)
	var origin := Vector3(bytes.decode_float(16), bytes.decode_float(20), bytes.decode_float(24))
	var o := 28
	if bytes.size() != o + v * 28 + t * 12:
		return {"error": "KFL1 size %d, expected %d" % [bytes.size(), o + v * 28 + t * 12]}
	if v == 0 or t == 0:
		return {"mesh": null, "origin": origin, "tris": 0}
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = bytes.slice(o, o + v * 12).to_vector3_array()
	o += v * 12
	var nrm := bytes.slice(o, o + v * 12).to_vector3_array()
	arrays[Mesh.ARRAY_NORMAL] = nrm
	if card_width:
		var uv := PackedVector2Array()
		uv.resize(v)
		for i in v:
			uv[i] = Vector2(nrm[i].x, 0.0)
		arrays[Mesh.ARRAY_TEX_UV] = uv
	o += v * 12
	arrays[Mesh.ARRAY_CUSTOM0] = bytes.slice(o, o + v * 4)
	o += v * 4
	arrays[Mesh.ARRAY_INDEX] = bytes.slice(o, o + t * 12).to_int32_array()
	if not make_mesh:
		return {"mesh": null, "arrays": arrays, "origin": origin, "tris": t}
	return {"mesh": mesh_of(arrays), "origin": origin, "tris": t}


## The far mesh of a KFL1 surface's arrays (read_kfl1): its colour rides in CUSTOM0 as RGBA8 bytes.
static func mesh_of(arrays: Array) -> ArrayMesh:
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], {}, Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	return mesh



func _process(delta: float) -> void:
	_collect()
	# the edge follows the full ring when it grows (fly mode)
	var full: float = core.plan.radius[RingPlan.RING_FULL]
	var e := maxf(EDGE_M, full + EDGE_PAST_FULL_M)
	if e != edge_m:
		edge_m = e
		shells_mat.set_shader_parameter("edge_m", e)
		sky_mat.set_shader_parameter("edge_m", e)
		core.plan.radius[RingPlan.RING_SHELLS] = e + 50.0
		if not legacy:
			core.plan.radius[RingPlan.RING_SKYLINE] = maxf(SKY_M, e + SKY_PAST_EDGE_M)
	# a shell shows while its tile's full detail is not live, and fades out under it
	var step := delta / FADE_S
	var cam := get_viewport().get_camera_3d()
	var eye := Vector2(cam.global_position.x, cam.global_position.z) if cam != null else Vector2(INF, INF)
	for cell: Vector2i in shells:
		var s: Dictionary = shells[cell]
		var want := 0.0 if core.is_live(cell) else 1.0
		var changed: bool = want != float(s.vis)
		if want > s.vis:
			s.vis = 1.0  # the full tile is going: the shell is back at once
			_count.showed += 1
		elif want < s.vis:
			if s.vis >= 1.0:
				_count.hid += 1
			s.vis = maxf(0.0, s.vis - step)
		if s.node != null:
			var mi: MeshInstance3D = s.node
			if changed:
				mi.set_instance_shader_parameter("vis", s.vis)
			mi.visible = s.vis > 0.0 and not _past_edge(mi, eye)
	for cell: Vector2i in sky:
		var mi: MeshInstance3D = sky[cell]
		if mi != null:
			mi.visible = not _inside_edge(mi, eye)


## True when the whole ground square of a shell is past the edge (all its fragments discarded).
func _past_edge(mi: MeshInstance3D, eye: Vector2) -> bool:
	var r: Rect2 = _rect.get(mi, Rect2())
	if r.size == Vector2.ZERO or not is_finite(eye.x):
		return false
	var q := Vector2(clampf(eye.x, r.position.x, r.end.x), clampf(eye.y, r.position.y, r.end.y))
	return eye.distance_to(q) > edge_m + MARGIN_M


## True when the whole ground square of a skyline cell is nearer than the edge's band (all its fragments discarded).
func _inside_edge(mi: MeshInstance3D, eye: Vector2) -> bool:
	var r: Rect2 = _rect.get(mi, Rect2())
	if r.size == Vector2.ZERO or not is_finite(eye.x):
		return false
	var far := Vector2(maxf(absf(eye.x - r.position.x), absf(eye.x - r.end.x)), maxf(absf(eye.y - r.position.y), absf(eye.y - r.end.y)))
	return far.length() < edge_m - BAND_M - MARGIN_M


func _collect() -> void:
	_mutex.lock()
	var take := _ready_list.slice(0, ATTACH_PER_FRAME)
	_ready_list = _ready_list.slice(ATTACH_PER_FRAME)
	_mutex.unlock()
	for r: Dictionary in take:
		var key := [r.ring, r.cell]
		if _jobs.has(key):
			WorkerThreadPool.wait_for_task_completion(_jobs[key])
			_jobs.erase(key)
		if r.error != "":
			push_warning("far ring: %s" % r.error)
			continue
		var is_sky: bool = r.ring == RingPlan.RING_SKYLINE
		var is_skirt: bool = int(r.ring) == RING_SKIRT
		# (P2-1020) the band's blocks: their own dictionaries, the skirt's material (cards: the card material)
		var held: Variant = {RING_BAND: band, RING_MASS: mass}.get(int(r.ring))
		var is_cards: bool = int(r.ring) == RING_CARDS or int(r.ring) == RING_RIM
		if held != null or is_cards:
			if (held != null and not (held as Dictionary).has(r.cell)) or (r.mesh == null and (r.arrays as Array).is_empty()):
				continue
			_attach_band(r, int(r.ring))
			continue
		if (is_sky and not sky.has(r.cell)) or (is_skirt and not skirt.has(r.cell)) or (not is_sky and not is_skirt and not shells.has(r.cell)):
			continue  # the cell left while it was read
		if r.mesh == null and not (r.arrays as Array).is_empty():
			r.mesh = mesh_of(r.arrays)  # (P2-698) headless: made here, on the main thread
		if r.mesh == null:
			continue
		var mi := MeshInstance3D.new()
		mi.mesh = r.mesh
		mi.material_override = sky_mat if is_sky else (skirt_mat if is_skirt else shells_mat)
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
		mi.position = r.origin
		mi.name = "far_%s_%d_%d" % ["sky" if is_sky else ("skirt" if is_skirt else "shell"), r.cell.x, r.cell.y]
		mi.set_meta("tris", int(r.tris))
		mi.set_meta("bytes", int(r.bytes))
		add_child(mi)
		var box: AABB = (r.mesh as ArrayMesh).get_aabb()
		_rect[mi] = Rect2(r.origin.x + box.position.x, r.origin.z + box.position.z, box.size.x, box.size.z)
		if is_skirt:
			skirt[r.cell] = mi
			_tris.skirt += int(r.tris)
			_bytes.skirt += int(r.bytes)
		elif is_sky:
			sky[r.cell] = mi
			_tris.sky += int(r.tris)
			_bytes.sky += int(r.bytes)
		else:
			var s: Dictionary = shells[r.cell]
			s.node = mi
			s.tris = r.tris
			s.bytes = r.bytes
			mi.set_instance_shader_parameter("vis", s.vis)
			mi.visible = s.vis > 0.0
			_tris.shells += int(r.tris)
			_bytes.shells += int(r.bytes)
		bytes_peak = maxi(bytes_peak, _held_bytes())


## (P2-1020) Adds a band shell, massing cell or the cards (a read result of _read) on the main thread.
func _attach_band(r: Dictionary, ring: int) -> void:
	var is_cards := ring == RING_CARDS
	if r.mesh == null:
		r.mesh = mesh_of(r.arrays)
	var mi := MeshInstance3D.new()
	mi.mesh = r.mesh
	# (P2-1021) the rim takes the skirt's material (never handed over)
	mi.material_override = card_mat if is_cards else skirt_mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	mi.position = r.origin
	var part := "cards" if is_cards else ("rim" if ring == RING_RIM else ("band" if ring == RING_BAND else "mass"))
	mi.name = "far_%s_%d_%d" % [part, r.cell.x, r.cell.y]
	mi.set_meta("tris", int(r.tris))
	mi.set_meta("bytes", int(r.bytes))
	if is_cards:
		mi.extra_cull_margin = CARD_CULL_M
		cards = mi
	elif ring == RING_RIM:
		rim = mi
	else:
		(band if ring == RING_BAND else mass)[r.cell] = mi
	add_child(mi)
	_tris[part] += int(r.tris)
	_bytes[part] += int(r.bytes)
	bytes_peak = maxi(bytes_peak, _held_bytes())


func _held_bytes() -> int:
	var n := 0
	for k: String in _bytes:
		n += int(_bytes[k])
	return n


## (P2-1020) The band blocks' triangles in the camera's view (shells, massing, cards: their boxes against the frustum).
func band_in_view() -> Dictionary:
	var cam := get_viewport().get_camera_3d()
	var out := {"band": 0, "mass": 0, "cards": 0, "rim": 0, "draws": 0, "rimDraws": 0, "calls": {"band": 0, "mass": 0, "cards": 0, "rim": 0}}
	if cam == null:
		return out
	var planes := cam.get_frustum()
	var list: Array = []
	for t: Vector2i in band:
		list.append(["band", band[t]])
	for c: Vector2i in mass:
		list.append(["mass", mass[c]])
	list.append(["cards", cards])
	list.append(["rim", rim])
	for e: Array in list:
		var mi: MeshInstance3D = e[1]
		if mi == null or not mi.is_visible_in_tree():
			continue
		var box := mi.global_transform * mi.get_aabb().grow(mi.extra_cull_margin)
		var inside := true
		for pl: Plane in planes:
			var c := box.get_center()
			var h := box.size * 0.5
			var rr := absf(pl.normal.x) * h.x + absf(pl.normal.y) * h.y + absf(pl.normal.z) * h.z
			if pl.distance_to(c) > rr:
				inside = false
				break
		if inside:
			out[e[0]] += int(mi.get_meta("tris", 0))
			out.calls[e[0]] += 1
			if e[0] == "rim":
				out.rimDraws += 1
			else:
				out.draws += 1
	out["tris"] = int(out.band) + int(out.mass) + int(out.cards)
	out["lightDraws"] = int((lights.call("info") as Dictionary).draws) if lights != null else 0
	return out


func _exit_tree() -> void:
	for k: Variant in _jobs:
		WorkerThreadPool.wait_for_task_completion(_jobs[k])
	_jobs.clear()


## What the debug state reports (state().world.farRing): cells held and shown, triangles and file bytes held, the edge.
func info() -> Dictionary:
	var shown := 0
	var pending := 0
	for cell: Vector2i in shells:
		var s: Dictionary = shells[cell]
		if s.node == null:
			pending += 1
		elif (s.node as MeshInstance3D).visible:
			shown += 1
	var sky_loaded := 0
	for cell: Vector2i in sky:
		if sky[cell] != null:
			sky_loaded += 1
	var skirt_loaded := 0
	for cell: Vector2i in skirt:
		if skirt[cell] != null:
			skirt_loaded += 1
	return {"edgeM": edge_m, "shells": {"held": shells.size(), "shown": shown, "pending": pending, "tris": _tris.shells, "bytes": _bytes.shells},
		"sky": {"cells": sky.size(), "loaded": sky_loaded, "tris": _tris.sky, "bytes": _bytes.sky},
		"skirt": {"cells": skirt.size(), "loaded": skirt_loaded, "tris": _tris.skirt, "bytes": _bytes.skirt},
		"band": {"tiles": band.size(), "loaded": _loaded(band), "tris": _tris.band, "bytes": _bytes.band},
		"mass": {"cells": mass.size(), "loaded": _loaded(mass), "tris": _tris.mass, "bytes": _bytes.mass},
		"cards": {"loaded": cards != null, "tris": _tris.cards, "bytes": _bytes.cards},
		"rim": {"loaded": rim != null, "tris": _tris.rim, "bytes": _bytes.rim, "surfaces": rim.mesh.get_surface_count() if rim != null else 0},
		"lights": lights.call("info") if lights != null else {},
		"bandBlocksBytes": int(_bytes.band) + int(_bytes.mass) + int(_bytes.cards),
		"bytes": _held_bytes(), "bytesPeak": bytes_peak, "skyM": core.plan.radius[RingPlan.RING_SKYLINE],
		"folder": dir, "composite": bool(meta.get("composite", false)), "floor": floor_node != null and floor_node.visible, "bakeHash": meta.get("bakeHash", ""),
		"counts": _count.duplicate()}


static func _loaded(d: Dictionary) -> int:
	var n := 0
	for k: Variant in d:
		if d[k] != null:
			n += 1
	return n

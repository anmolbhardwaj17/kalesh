## The two far rings of the streaming core (P2-012, TECH.md "Streaming (ST1)", "Rendering of the city (LD1)"):
##   shells   ring 1: one baked mesh per 250 m tile (its buildings as height field blocks on its ground, made of
##            125 m raster cells merged per tile so a shell is one draw), loaded as the tile comes within about
##            900 m and shown while the tile's full detail is not live;
##   skyline  ring 2: one baked mesh per 1 km cell of the map, all loaded at the start, drawn past `edge_m`.
## The meshes are written by tools/bake/lod/build.ts into <tile folder>/lod/ (KFL1 files). The core says which cells
## come and go (register_ring, ring_enter, ring_exit); this file reads a file on a worker, makes its mesh there and
## adds the node on the main thread, at most ATTACH_PER_FRAME a frame. The hand-over between the rings and the
## fade of a shell under its full tile are in game/world/lod/far_lod.gdshader. It draws the map, never moves it.
## `--style-off=far` leaves it out (the cost A/B).
extends Node3D

const RingPlan := preload("res://world/streaming/ring_plan.gd")
const WorldFrame := preload("res://geo/world_frame.gd")
const SHADER := preload("res://world/lod/far_lod.gdshader")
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
## node -> its ground square (Rect2 in world x, z) for the edge test
var _rect := {}
var meta := {}
var edge_m := EDGE_M
var _jobs := {}
var _ready_list: Array = []
var _mutex := Mutex.new()
var _tris := {"shells": 0, "sky": 0}
var _bytes := {"shells": 0, "sky": 0}
## running counts: shell tiles entered and left, shells hidden under a full tile and shown again
var _count := {"entered": 0, "left": 0, "hid": 0, "showed": 0}


## Adds the far rings to a streamed world (game/world/world_stream.gd) when its folder has them. Null otherwise, with
## the reason printed (a folder baked before the far rings, or one whose far meshes belong to another bake).
static func attach(world: Node3D, folder: String, bake_hash: String, stream: Node) -> Node3D:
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
	stream.register_ring(RingPlan.RING_SKYLINE, out)
	return out


func _init() -> void:
	shells_mat = ShaderMaterial.new()
	shells_mat.shader = SHADER
	sky_mat = ShaderMaterial.new()
	sky_mat.shader = SHADER
	sky_mat.set_shader_parameter("sky", true)


func ring_enter(ring: int, cell: Vector2i) -> void:
	var id := "%d_%d" % [cell.x, cell.y]
	if ring == RingPlan.RING_SHELLS:
		if shells.has(cell) or not (meta.get("shells", {}) as Dictionary).has(id):
			return
		shells[cell] = {"node": null, "vis": 0.0 if core.is_live(cell) else 1.0, "tris": 0, "bytes": 0}
		_count.entered += 1
		_load(ring, cell, dir + "lod/shells/%s.kfl" % id)
	elif ring == RingPlan.RING_SKYLINE:
		if sky.has(cell) or not (meta.get("sky", {}) as Dictionary).has(id):
			return
		sky[cell] = null
		_load(ring, cell, dir + "lod/sky/%s.kfl" % id)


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


func _load(ring: int, cell: Vector2i, path: String) -> void:
	var key := [ring, cell]
	if _jobs.has(key):
		return
	_jobs[key] = WorkerThreadPool.add_task(_read.bind(ring, cell, path))


## Worker: reads a KFL1 file and makes its mesh.
func _read(ring: int, cell: Vector2i, path: String) -> void:
	var out := {"ring": ring, "cell": cell, "mesh": null, "error": ""}
	var bytes := FileAccess.get_file_as_bytes(path)
	var m := read_kfl1(bytes)
	if m.has("error"):
		out.error = "%s: %s" % [path, m.error]
	else:
		out.mesh = m.mesh
		out.origin = m.origin
		out.tris = m.tris
		out.bytes = bytes.size()
	_mutex.lock()
	_ready_list.append(out)
	_mutex.unlock()


## A KFL1 far mesh (tools/bake/lod/farlod.ts encodeKFL1) as {mesh: ArrayMesh, origin: Vector3, tris} or {error}.
static func read_kfl1(bytes: PackedByteArray) -> Dictionary:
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
	arrays[Mesh.ARRAY_NORMAL] = bytes.slice(o, o + v * 12).to_vector3_array()
	o += v * 12
	arrays[Mesh.ARRAY_CUSTOM0] = bytes.slice(o, o + v * 4)
	o += v * 4
	arrays[Mesh.ARRAY_INDEX] = bytes.slice(o, o + t * 12).to_int32_array()
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], {}, Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	return {"mesh": mesh, "origin": origin, "tris": t}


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
		if (is_sky and not sky.has(r.cell)) or (not is_sky and not shells.has(r.cell)) or r.mesh == null:
			continue  # the cell left while it was read
		var mi := MeshInstance3D.new()
		mi.mesh = r.mesh
		mi.material_override = sky_mat if is_sky else shells_mat
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
		mi.position = r.origin
		mi.name = "far_%s_%d_%d" % ["sky" if is_sky else "shell", r.cell.x, r.cell.y]
		add_child(mi)
		var box: AABB = (r.mesh as ArrayMesh).get_aabb()
		_rect[mi] = Rect2(r.origin.x + box.position.x, r.origin.z + box.position.z, box.size.x, box.size.z)
		if is_sky:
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
	return {"edgeM": edge_m, "shells": {"held": shells.size(), "shown": shown, "pending": pending, "tris": _tris.shells, "bytes": _bytes.shells},
		"sky": {"cells": sky.size(), "loaded": sky_loaded, "tris": _tris.sky, "bytes": _bytes.sky}, "bakeHash": meta.get("bakeHash", ""),
		"counts": _count.duplicate()}

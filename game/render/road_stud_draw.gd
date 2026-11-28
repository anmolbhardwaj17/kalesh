## The road studs' draw (P2-640): every live stud within DRAW_M of the eye in one MultiMesh on road_stud.gdshader (one
## draw call, no shadow pass), rebuilt from the tiles' 50 m chunks when the eye has moved REBUILD_M or a tile came or
## went. Each frame it hands the shader the headlamps near the eye (the player's vehicle and the moving traffic, at
## most LAMPS) so a passive stud lights only in a beam, and the blink clock for the solar kind.
## The stud: a cast aluminium body 10 cm square at the foot, 2 cm high, a rounded trapezoid with two sloped faces
## along the road that carry the prismatic reflectors (vertex COLOR.r 1 on those faces, UV across them), its foot
## 4 mm into the asphalt (no face in the road's plane). Built once, through mesh_finish.gd.
extends Node3D

const SHADER := preload("res://render/shaders/road_stud.gdshader")
const Finish := preload("res://world/kits/mesh_finish.gd")
const Place := preload("res://world/systems/road_stud_place.gd")
const Glint := preload("res://render/road_stud_glint.gd")

const DRAW_M := 230.0
const REBUILD_M := 30.0
const LAMPS := 16
const LAMP_M := 160.0
## the body (m): foot half length along the road and half width across, top half length and half width, height,
## corner radius at the foot, sink below the road
const FOOT_X := 0.05
const FOOT_Z := 0.05
const TOP_X := 0.022
const TOP_Z := 0.042
const HEIGHT := 0.02
const CORNER := 0.012
const SINK := 0.004

var mm: MultiMesh
var inst: MultiMeshInstance3D
var mat: ShaderMaterial
## the night points of light (road_stud_glint.gd): what shows of a stud past a few metres
var glint: Node3D
## tile key -> placement result (chunks, counts, by_class, skipped)
var tiles := {}
var _dirty := true
var _centre := Vector3(INF, 0, INF)
var _shown := 0
var _lamps_used := 0
## the debug override of the blink: -1 the clock, 0 every solar stud off, 1 on
var blink_force := -1


func _ready() -> void:
	name = "RoadStuds"
	mat = ShaderMaterial.new()
	mat.shader = SHADER
	mat.resource_name = "road_stud"
	mm = MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	mm.mesh = stud_mesh()
	inst = MultiMeshInstance3D.new()
	inst.name = "Studs"
	inst.multimesh = mm
	inst.material_override = mat
	inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	inst.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	add_child(inst)
	glint = Glint.new()
	add_child(glint)


func add_tile(key: Vector2i, part: Dictionary) -> void:
	tiles[key] = part
	_dirty = true


## The last tile gone (dispose, unload_all) empties the draw at once: no camera may come to rebuild it (P2-656).
func drop_tile(key: Vector2i) -> void:
	if not tiles.erase(key):
		return
	_dirty = true
	if tiles.is_empty() and mm != null:
		_shown = 0
		mm.instance_count = 0
		glint.clear()


func _process(_delta: float) -> void:
	var cam := get_viewport().get_camera_3d()
	if cam == null:
		return
	var eye := cam.global_position
	if _dirty or Vector2(eye.x - _centre.x, eye.z - _centre.z).length() > REBUILD_M:
		_rebuild(eye)
	_lamps(eye)
	var t := float(SimClock.t)
	mat.set_shader_parameter("blink_t", t)
	mat.set_shader_parameter("blink_force", blink_force)
	glint.night = _night()
	glint.blink_t = t
	glint.blink_force = blink_force
	glint.step(cam)


## Every stud in the chunks within DRAW_M of the eye (a chunk's middle within DRAW_M plus its half diagonal).
func _rebuild(eye: Vector3) -> void:
	_dirty = false
	_centre = eye
	var buf := PackedFloat32Array()
	var reach := DRAW_M + Place.CHUNK * 0.75
	for key: Vector2i in tiles:
		var chunks: Dictionary = tiles[key].chunks
		for ck: Vector2i in chunks:
			var cx := (ck.x + 0.5) * Place.CHUNK
			var cz := (ck.y + 0.5) * Place.CHUNK
			if Vector2(cx - eye.x, cz - eye.z).length() < reach:
				buf.append_array(chunks[ck])
	_shown = buf.size() / Place.FLOATS
	mm.instance_count = 0
	mm.instance_count = _shown
	if _shown > 0:
		mm.buffer = buf
	glint.set_studs(buf, Place.FLOATS, eye, Glint.GLINT_M + REBUILD_M + 5.0)
	# one box over every stud (the instances are in world metres)
	inst.custom_aabb = AABB(eye - Vector3(reach, 400.0, reach), Vector3(reach * 2.0, 800.0, reach * 2.0))


## The headlamps near the eye: the player's vehicle and the visible moving traffic, nearest first.
func _lamps(eye: Vector3) -> void:
	var cands := []
	var p := get_tree().get_first_node_in_group("player") as Node3D
	if p != null and p.has_method("foot_position"):
		var f := -p.global_transform.basis.z
		f = Vector3(f.x, 0.0, f.z).normalized()
		cands.append([0.0, p.global_position + f * 2.1 + Vector3(0, 0.7, 0), f])
	var tr: Node = get_parent().get("traffic") if get_parent() != null else null
	if tr != null and tr.get("agents") != null:
		for a: Dictionary in tr.agents:
			if not bool(a.get("vis", false)) or not is_instance_valid(a.get("node")):
				continue
			var at: Vector3 = a.p
			var d := at.distance_to(eye)
			if d > LAMP_M:
				continue
			var fa: Vector3 = a.f
			cands.append([d, at + fa * float(a.hl) + Vector3(0, 0.7, 0), fa])
	cands.sort_custom(func(x: Array, y: Array) -> bool: return float(x[0]) < float(y[0]))
	# vec4 arrays go to the shader as colours (raw floats: the uniforms are not source_color)
	var pos := PackedColorArray()
	var dirs := PackedColorArray()
	pos.resize(LAMPS)
	dirs.resize(LAMPS)
	_lamps_used = mini(cands.size(), LAMPS)
	for i in _lamps_used:
		var c: Array = cands[i]
		var lp: Vector3 = c[1]
		var ld: Vector3 = c[2]
		pos[i] = Color(lp.x, lp.y, lp.z, 1.0)
		dirs[i] = Color(ld.x, ld.y, ld.z, 0.0)
	mat.set_shader_parameter("lamp_pos", pos)
	mat.set_shader_parameter("lamp_dir", dirs)
	mat.set_shader_parameter("lamp_count", _lamps_used)
	var gl := []
	for i in _lamps_used:
		gl.append([cands[i][1], cands[i][2]])
	glint.lamps = gl


## The look's night share (the style runner's light, the value it sets as the kit_night global; a global's value is
## not read back at run time, assembler.gd reads it the same way), 0 with no style.
func _night() -> float:
	var ga := get_node_or_null("/root/GameArgs")
	if ga == null:
		return 0.0
	var sr: Variant = ga.get("_style_runner")
	if not (sr is Object) or (sr as Object).get("style") == null:
		return 0.0
	var l: Variant = (sr.style as Object).get("light")
	if l is Dictionary:
		return clampf(float((l as Dictionary).get("night", 0.0)), 0.0, 1.0)
	if l is Object:
		return clampf(float((l as Object).get("night")), 0.0, 1.0)
	return 0.0


## What the debug state reports (state().world.studs): the live studs by area grade and class, what the placement
## left out and why, how many are drawn now and the lamps the shader got.
func info() -> Dictionary:
	var grades := {}
	var classes := {}
	var skipped := {}
	var total := 0
	for key: Vector2i in tiles:
		var t: Dictionary = tiles[key]
		total += int(t.count)
		for g: String in t.counts:
			if not grades.has(g):
				grades[g] = {}
			for k: String in t.counts[g]:
				grades[g][k] = int(grades[g].get(k, 0)) + int(t.counts[g][k])
		for k: String in t.skipped:
			skipped[k] = int(skipped.get(k, 0)) + int(t.skipped[k])
	return {"tiles": tiles.size(), "placed": total, "grades": grades, "skipped": skipped, "drawn": _shown, "lamps": _lamps_used,
		"glints": glint.lit, "glintUs": glint.step_us, "glintUsMax": glint.step_us_max, "glintStuds": glint.studs.size() / Glint.STRIDE, "night": glint.night, "glintForce": glint.force,
		"drawM": DRAW_M, "blinkForce": blink_force, "centre": [snappedf(_centre.x, 0.1), snappedf(_centre.z, 0.1)],
		"processing": is_processing() and can_process()}


## The stud for a debug view (city('studs', ...)): the placed studs within `r` metres of (x, z), as
## [x, y, z, colour, state, active].
func near(x: float, z: float, r: float) -> Array:
	var out := []
	for key: Vector2i in tiles:
		var chunks: Dictionary = tiles[key].chunks
		for ck: Vector2i in chunks:
			if Vector2((ck.x + 0.5) * Place.CHUNK - x, (ck.y + 0.5) * Place.CHUNK - z).length() > r + Place.CHUNK:
				continue
			var b: PackedFloat32Array = chunks[ck]
			for o in range(0, b.size(), Place.FLOATS):
				if Vector2(b[o + 3] - x, b[o + 11] - z).length() <= r:
					out.append([b[o + 3], b[o + 7], b[o + 11], int(b[o + 12]), int(b[o + 13]), int(b[o + 14])])
	return out


## The stud mesh: a ring at the foot (a rounded rectangle, SINK under the road) and one at the top, the walls between
## and the top cap. Flat faces; the two end walls (facing +x and -x, along the road) are the reflectors.
static func stud_mesh() -> ArrayMesh:
	var foot := _ring(FOOT_X, FOOT_Z, CORNER, -SINK)
	var top := _ring(TOP_X, TOP_Z, CORNER * 0.6, HEIGHT)
	var pos := PackedVector3Array()
	var nrm := PackedVector3Array()
	var col := PackedColorArray()
	var uv := PackedVector2Array()
	# the part flags again in UV2 (x reflector): the shader reads these (a MultiMesh's COLOR is not the mesh's)
	var uv2 := PackedVector2Array()
	var n := foot.size()
	for i in n:
		var j := (i + 1) % n
		var a := foot[i]
		var b := foot[j]
		var c := top[j]
		var d := top[i]
		var fn := (c - a).cross(b - a).normalized()
		if fn.y < 0.0:
			fn = -fn
		fn = -fn if fn.dot(Vector3((a.x + b.x) * 0.5, 0.0, (a.z + b.z) * 0.5)) < 0.0 else fn
		# a reflector face: the straight end walls facing along the road (+x from foot[11] to foot[0], -x from foot[5]
		# to foot[6])
		var refl := i == 5 or i == 11
		var cc := Color(1.0 if refl else 0.0, 0.0, 0.0, 1.0)
		var quad := [a, b, c, d]
		var quv := [Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)]
		if refl:
			# across the face: z from -1 to 1, up from 0 to 1
			for k in 4:
				var q: Vector3 = quad[k]
				quv[k] = Vector2(q.z / FOOT_Z, clampf((q.y + SINK) / (HEIGHT + SINK), 0.0, 1.0))
		for k: int in [0, 1, 2, 0, 2, 3]:  # clockwise seen from outside: Godot's front face
			pos.append(quad[k])
			nrm.append(fn)
			col.append(cc)
			uv2.append(Vector2(cc.r, 0.0))
			uv.append(quv[k])
	# the top cap, a fan from its middle
	var mid := Vector3(0.0, HEIGHT, 0.0)
	for i in n:
		var j := (i + 1) % n
		for q: Vector3 in [mid, top[i], top[j]]:
			pos.append(q)
			nrm.append(Vector3.UP)
			col.append(Color(0, 0, 0, 1))
			uv2.append(Vector2.ZERO)
			uv.append(Vector2(q.x / TOP_X, q.z / TOP_Z) * 0.5 + Vector2(0.5, 0.5))
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = pos
	arrays[Mesh.ARRAY_NORMAL] = nrm
	arrays[Mesh.ARRAY_COLOR] = col
	arrays[Mesh.ARRAY_TEX_UV] = uv
	arrays[Mesh.ARRAY_TEX_UV2] = uv2
	var fin := Finish.finish(arrays, PackedInt32Array(), {"lod": false})
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, fin.arrays)
	mesh.surface_set_name(0, "road_stud")
	return mesh


## A rounded rectangle of half sides hx, hz and corner radius r at height y, counter-clockwise seen from above, the
## straight sides as single edges (so each end wall is one flat face): 4 corners of 3 points.
static func _ring(hx: float, hz: float, r: float, y: float) -> PackedVector3Array:
	var out := PackedVector3Array()
	var centres := [Vector2(hx - r, hz - r), Vector2(-(hx - r), hz - r), Vector2(-(hx - r), -(hz - r)), Vector2(hx - r, -(hz - r))]
	for k in 4:
		var c: Vector2 = centres[k]
		for s in 3:
			var ang := (float(k) + float(s) / 2.0) * PI * 0.5
			out.append(Vector3(c.x + cos(ang) * r, y, c.y + sin(ang) * r))
	return out

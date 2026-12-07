## The backdrop band's night lights (P2-1023, tools/bake/lod/lights.ts, far_lights.gdshader): the road lamps of the
## band's main roads, the moving head and tail lights of its highways (past the Gurugram toll and the other exits) and
## the runway approach lights of the climb-out wedges, as one MultiMesh (one draw call) that far_ring.gd reads once at
## attach (lod/lights.klt) and shows only at night (the night share over NIGHT_ON). `--style-off=farlights` leaves it out.
## The moving lights run on this node's own clock (`t`, its process time, so sim time scale and holds count), which
## `place_of` uses to say where a moving light is drawn (city('lod', {lights})). The file is read on a worker.
extends MultiMeshInstance3D

const SHADER := preload("res://world/lod/far_lights.gdshader")
const FLOATS := 20
const NIGHT_ON := 0.08

var t := 0.0
var floats := PackedFloat32Array()
var count := 0
var moving_count := 0
var bytes := 0
var night_now := 0.0
var _job := -1
var _read_out := {}
var _mat: ShaderMaterial = null


## Adds the lights to the far ring and starts the read of `path` on a worker.
static func attach(parent: Node3D, path: String) -> MultiMeshInstance3D:
	var out: MultiMeshInstance3D = (load("res://world/lod/far_lights.gd") as GDScript).new()
	out.name = "far_lights"
	out.visible = false
	out.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	out.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	parent.add_child(out)
	out._job = WorkerThreadPool.add_task(out._read.bind(path))
	return out


func _read(path: String) -> void:
	var b := FileAccess.get_file_as_bytes(path)
	var r := read_klt1(b)
	r["bytes"] = b.size()
	_read_out = r


func _process(delta: float) -> void:
	if _job >= 0:
		if not WorkerThreadPool.is_task_completed(_job):
			return
		WorkerThreadPool.wait_for_task_completion(_job)
		_job = -1
		if _read_out.has("error"):
			push_warning("far lights: %s" % _read_out.error)
			return
		floats = _read_out.floats
		count = int(_read_out.count)
		bytes = int(_read_out.bytes)
		_read_out = {}
		for i in count:
			moving_count += 1 if moving(floats, i) else 0
		_build()
	if _mat == null:
		return
	t += delta
	night_now = night(get_tree())
	visible = night_now > NIGHT_ON
	if visible:
		_mat.set_shader_parameter("lt", t)


func _exit_tree() -> void:
	if _job >= 0:
		WorkerThreadPool.wait_for_task_completion(_job)
		_job = -1


## What the far ring's info reports (state().world.farRing.lights).
func info() -> Dictionary:
	return {"loaded": _mat != null, "count": count, "moving": moving_count, "bytes": bytes, "shown": visible, "night": night_now, "t": t,
		"draws": 1 if visible and count > 0 else 0, "tris": count * 2}


## city('lod', {lights: {near: [x, z], r, n}}): the first `n` moving lights within `r` metres of `near` (all with no
## near) as [index, x, y, z] where they are drawn now.
func sample(near: Variant, r: float, n: int) -> Array:
	var out: Array = []
	for i in count:
		if not moving(floats, i):
			continue
		var p := place_of(floats, i, t)
		if near is Array and Vector2(p.x - float(near[0]), p.z - float(near[1])).length() > r:
			continue
		out.append([i, snappedf(p.x, 0.01), snappedf(p.y, 0.01), snappedf(p.z, 0.01)])
		if out.size() >= n:
			break
	return out


## A KLT1 file (tools/bake/lod/lights.ts encodeKLT1) as {floats: PackedFloat32Array, count} or {error}.
static func read_klt1(bytes: PackedByteArray) -> Dictionary:
	if bytes.size() < 16 or bytes.slice(0, 4).get_string_from_ascii() != "KLT1":
		return {"error": "not a KLT1 lights file"}
	if bytes.decode_u32(4) != 1 or bytes.decode_u32(12) != FLOATS:
		return {"error": "KLT1 version %d, %d floats an instance" % [bytes.decode_u32(4), bytes.decode_u32(12)]}
	var n := bytes.decode_u32(8)
	if bytes.size() != 16 + n * FLOATS * 4:
		return {"error": "KLT1 size %d, expected %d" % [bytes.size(), 16 + n * FLOATS * 4]}
	return {"floats": bytes.slice(16).to_float32_array(), "count": n}


## Makes the MultiMesh of the buffer read (main thread).
func _build() -> void:
	var quad := QuadMesh.new()
	quad.size = Vector2.ONE
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.use_custom_data = true
	mm.mesh = quad
	mm.instance_count = count
	mm.buffer = floats
	var lo := Vector3(INF, INF, INF)
	var hi := -lo
	for i in count:
		var o := i * FLOATS
		var p := Vector3(floats[o + 3], floats[o + 7], floats[o + 11])
		var q := p + Vector3(floats[o + 16], floats[o + 17], floats[o + 18])
		lo = lo.min(p).min(q)
		hi = hi.max(p).max(q)
	# the heads grow to a few pixels far away: a little room round the box
	mm.custom_aabb = AABB(lo - Vector3.ONE * 50.0, hi - lo + Vector3.ONE * 100.0)
	multimesh = mm
	_mat = ShaderMaterial.new()
	_mat.shader = SHADER
	material_override = _mat


## Where instance `i` is drawn at clock `t` (the shader's own sum): a still lamp at its place, a moving light along its
## chunk.
static func place_of(floats: PackedFloat32Array, i: int, t: float) -> Vector3:
	var o := i * FLOATS
	var p := Vector3(floats[o + 3], floats[o + 7], floats[o + 11])
	var mv := Vector3(floats[o + 16], floats[o + 17], floats[o + 18])
	var l := mv.length()
	if l < 0.01:
		return p
	var w := floats[o + 19]
	var v := floorf(w)
	return p + mv * fposmod(t * v / l + (w - v), 1.0)


## True for a moving light.
static func moving(floats: PackedFloat32Array, i: int) -> bool:
	var o := i * FLOATS
	return Vector3(floats[o + 16], floats[o + 17], floats[o + 18]).length() > 0.01


## The look's night share (the style runner's light, as road_stud_draw.gd reads it), 0 with no style.
static func night(tree: SceneTree) -> float:
	var ga := tree.root.get_node_or_null("GameArgs")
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

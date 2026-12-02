## The drawn bodies of the crowd (P2-162, the seed of the P3 crowd; docs/ARCHITECTURE.md "People (P2-162)"). Every
## person is one instance of a MultiMesh of its body (game/data/people/bodies.json, built into rig/crowd/<id>.res by
## tools/characters/crowd_build.mjs) at one of three detail levels by camera distance, skinned in crowd_body.gdshader
## from the body's texture of bone matrices: no Skeleton3D and no AnimationTree per person, a handful of draw calls for
## the whole street, and the same pose at every level, so a level change does not pop. A person is a row here:
##   add(body, look texels) -> id     place(id, pos, heading, height, build)     play(id, clip, rate)     remove(id)
## The owner of the people (game/ai/people.gd; P3: the pedestrian task) decides who stands where and plays what; this
## node only draws. A new character model is a row of bodies.json and a run of the build: nothing here changes.
## Cost: a walker's transform is written once a tick, a standing person's never; the animation runs on the GPU.
extends Node3D

const Looks := preload("res://characters/crowd/crowd_looks.gd")
const Life := preload("res://ai/people_life.gd")
const Files := preload("res://characters/crowd/crowd_files.gd")
const CrowdSkin := preload("res://characters/crowd/crowd_skin.gd")
const SHADER := preload("res://characters/crowd/crowd_body.gdshader")
## P2-706: the hair cards' surface (a MakeHuman body's second surface at the near and mid levels) and their textures
const HAIR_SHADER := preload("res://characters/crowd/crowd_hair.gdshader")
const HAIR_TEX := "res://characters/crowd/skin/hair_array.png"
const DATA := "res://data/people/bodies.json"
## Metres of hysteresis at a detail level's line, and how many people are checked for their level each tick.
const HYST_M := 1.5
const LEVEL_CHECKS := 48
## People outside the camera's view are not drawn: the view is a cone this much wider than the frame (radians), and
## anyone within NEAR_ALWAYS_M of the camera is drawn whatever the view (their shadows fall into the frame).
const CONE_MARGIN := 0.26
const NEAR_ALWAYS_M := 9.0
## Detail levels that cast sun shadows: not the far one (past 40 m a person's shadow is a few pixels, and every
## shadow cascade skins the body again: the far level's shadows were over a third of the people's GPU time).
const SHADOW := [true, true, false]
## people_t wraps here so its float keeps sub-millisecond steps; every phase offset is moved with it.
const WRAP_S := 2048.0
const MAX_CLIPS := 48
## The fade of a clip change when the caller gives none (s).
const BLEND_S := 0.35

## Body id -> {id, sex, paint, stand_in, rest_height, clips: {clip id: {index, row, frames, len, kind, tags, ground,
## speed, seat}}, clip_ids: [id by index], material, levels: [{mm: MultiMesh, node, people: PackedInt32Array, to}]}.
var bodies := {}
var body_ids: Array[String] = []
var capacity := 0
var count := 0
var error := ""
## (P2-701) Load every body of bodies.json, also weight 0 ones the street never draws (the people sheet and the lineup
## set it); (P2-737) an outfit row only when `wanted` names it (23 rows doubled each sheet's load: a call passed 60 s).
var all_bodies := false
var wanted: Array = []
## (P2-308, traffic_riders.gd) `only` these rows; `own_files`: each from a fresh copy of its file (a body with hair sets
## its materials on its meshes, so a second crowd on the cached meshes drew the first's looks); add_ms_max: slowest add.
var only: Array = []
var own_files := false
var add_ms_max := 0.0
var time := 0.0
## (P2-730) clips_of leaves out clips of another library than Mixamo (owner 2026-11-29); the sheet plays by id.
var mixamo_only := true

var _look_img: Image
var _look_tex: ImageTexture
var _look_dirty := false
## (P2-730) The head layer, gaze_tex of the shader: per person (yaw before, yaw to, the turn's start, its seconds).
var _gaze_img: Image
var _gaze_tex: ImageTexture
var _gaze_dirty := false
## Body id -> {clip id: true} for the clips of another library than Mixamo (bodies.json src).
var _foreign := {}
var _free: Array[int] = []
# per person
var _body: Array[String] = []
var _level := PackedInt32Array()
var _slot := PackedInt32Array()
var _xf: Array[Transform3D] = []
var _now: Array[Color] = []
var _prev: Array[Color] = []
var _alive := PackedByteArray()
## The MultiMesh a person is drawn in now (its RenderingServer id; invalid while hidden): a walker's tick writes there.
var _rid: Array[RID] = []
var _next_check := 0
var _pending: Array[String] = []
var _bounds := AABB()
var _cone_dir := Vector3.FORWARD
var _cone_cos := -2.0


## (P2-517, P2-701, P2-702) The files of the built bodies: crowd_files.gd.
static func prefetch() -> void:
	Files.prefetch()


static func on_street(row: Dictionary) -> bool:
	return Files.on_street(row)


static func drop_prefetch() -> void:
	Files.drop_prefetch()


static func with_clips(built: Dictionary) -> Dictionary:
	return Files.with_clips(built)


## Loads every built body. False (and `error`) when the data or a built file is missing: the caller draws nobody.
func setup(max_people: int, bounds: AABB) -> bool:
	if not setup_begin(max_people, bounds):
		return false
	while not _pending.is_empty():
		if not add_next():
			return false
	return not bodies.is_empty()


## (P2-540) The first half of setup(): the data read, the rows of every person made, no body yet. add_next() then adds
## one body a call (its bone texture made and its levels' nodes entering the tree, the first making the shader's
## pipelines: 16 ms in one tick for both as a car came into PD-01). False (and `error`) when the data is missing.
func setup_begin(max_people: int, bounds: AABB) -> bool:
	capacity = max_people
	_bounds = bounds
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA)) if FileAccess.file_exists(DATA) else null
	if not (data is Dictionary):
		error = "%s is missing or does not parse" % DATA
		return false
	_look_img = Image.create(Looks.ROW_W, capacity, false, Image.FORMAT_RGBAF)
	_look_tex = ImageTexture.create_from_image(_look_img)
	_gaze_img = Image.create(capacity, 1, false, Image.FORMAT_RGBAF)
	_gaze_tex = ImageTexture.create_from_image(_gaze_img)
	_foreign = Life.foreign_clips(data)
	_pending.clear()
	for b: Dictionary in data.get("bodies", []):
		if (not only.is_empty() and not only.has(str(b.id))) or not on_street(b) and (not all_bodies or (b.has("outfit") and not wanted.has(str(b.id)))):
			continue
		_pending.append(str(data.get("out", "res://characters/rig/crowd/")) + str(b.id) + ".res")
	for i in capacity:
		_body.append("")
		_xf.append(Transform3D.IDENTITY)
		_now.append(Color(0, 0, 0, 0))
		_prev.append(Color(0, 0, 0, -1000.0))
		_rid.append(RID())
		_free.append(capacity - 1 - i)
	_level.resize(capacity)
	_level.fill(-1)
	_slot.resize(capacity)
	_alive.resize(capacity)
	return true


## (P2-540) Adds the next body of setup_begin(). False (and `error`) when its built file is missing or empty; `pending()`
## is 0 when every body is in.
func add_next() -> bool:
	if _pending.is_empty():
		return true
	var path: String = _pending.pop_front()
	if not ResourceLoader.exists(path):
		error = "body %s is not built (%s): run node tools/characters/crowd_build.mjs" % [path.get_file().get_basename(), path]
		return false
	var t0 := Time.get_ticks_usec()
	var res: Resource = ResourceLoader.load(path, "", ResourceLoader.CACHE_MODE_IGNORE) if own_files else Files.built(path)
	var built: Dictionary = with_clips(res.get_meta("crowd", {}) if res != null else {})
	if built.is_empty() or not built.has("bones"):
		error = "%s has no crowd data (or its clip file %s is missing)" % [path, str(built.get("clips_file", ""))]
		return false
	_add_body(built, _bounds)
	add_ms_max = maxf(add_ms_max, float(Time.get_ticks_usec() - t0) / 1000.0)
	return true


func pending() -> int:
	return _pending.size()


## (P2-540) True when the next body's file is in memory (prefetched, or never asked): add_next() will not wait for it.
func next_ready() -> bool:
	return _pending.is_empty() or own_files or ResourceLoader.load_threaded_get_status(_pending[0]) != ResourceLoader.THREAD_LOAD_IN_PROGRESS


## (P2-540) Every level's node drawn inside `bounds` (bodies made before their zone woke take the zone's box).
func set_bounds(bounds: AABB) -> void:
	_bounds = bounds
	for id in body_ids:
		for l: Dictionary in bodies[id].levels:
			(l.node as GeometryInstance3D).custom_aabb = bounds


func _add_body(built: Dictionary, bounds: AABB) -> void:
	var id := str(built.id)
	var img: Image = built.bones
	var mat := ShaderMaterial.new()
	mat.shader = SHADER
	mat.set_shader_parameter("bone_tex", ImageTexture.create_from_image(img))
	mat.set_shader_parameter("bone_size", Vector2(img.get_width(), img.get_height()))
	# P2-702: a MakeHuman body's poses are quaternions and translations (2 texels a bind)
	mat.set_shader_parameter("bone_quat", 1.0 if int(built.get("bone_texels", 3)) == 2 else 0.0)
	mat.set_shader_parameter("look_tex", _look_tex)
	mat.set_shader_parameter("gaze_tex", _gaze_tex)
	# (P2-730) the head turns above the neck: from about the neck's base to the chin, shares of the rest height
	var rh := float(built.get("rest_height", 1.75))
	mat.set_shader_parameter("head_band", Vector2(rh * 0.815, rh * 0.86))
	mat.set_shader_parameter("paint_albedo", 1.0 if str(built.get("paint", "look")) == "albedo" else 0.0)
	# P2-706 round 2: a MakeHuman head paints its scalp in the hair colour from its own top (crowd_bake.gd _head_top)
	mat.set_shader_parameter("head_top", float(built.get("head_top", 0.0)))
	var tl: Dictionary = built.get("tailor", {})
	if not tl.is_empty():
		var cloth: Array = tl.get("cloth", [0.0, 0.0])
		mat.set_shader_parameter("tailor_a", Vector4(float(tl.get("arm", 1.0)), float(tl.get("chestDepth", 1.0)), float(tl.get("waist", 1.0)), float(tl.get("leg", 1.0))))
		mat.set_shader_parameter("tailor_b", Vector3(float(cloth[0]), float(cloth[1]), 0.0))
		var ax: Array = built.get("axes", [1.441, -0.066, 0.089, -0.02])
		mat.set_shader_parameter("rest_axes", Vector4(float(ax[0]), float(ax[1]), float(ax[2]), float(ax[3])))
	# P2-704: the skin layers (crowd_skin.gd)
	CrowdSkin.setup(mat, built, id, rh)
	var albedo := str(built.get("albedo", ""))
	if albedo != "" and ResourceLoader.exists(albedo):
		mat.set_shader_parameter("albedo_tex", load(albedo))
	var rows := PackedVector2Array()
	rows.resize(MAX_CLIPS)
	var clips := {}
	var clip_ids: Array[String] = []
	for c: String in built.clips:
		var k: Dictionary = (built.clips[c] as Dictionary).duplicate()
		k["index"] = clip_ids.size()
		rows[clip_ids.size()] = Vector2(float(k.row), float(k.frames))
		clip_ids.append(c)
		clips[c] = k
	mat.set_shader_parameter("clip_rows", rows)
	# P2-706: a body whose levels carry a hair surface draws it with a copy of its material on the hair shader
	var meshes: Array = built.meshes
	var hair_mat: ShaderMaterial = null
	for m: Mesh in meshes:
		if m.get_surface_count() > 1 and hair_mat == null:
			hair_mat = ShaderMaterial.new()
			hair_mat.shader = HAIR_SHADER
			for u: Dictionary in SHADER.get_shader_uniform_list():
				var v: Variant = mat.get_shader_parameter(u.name)
				if v != null:
					hair_mat.set_shader_parameter(u.name, v)
			if ResourceLoader.exists(HAIR_TEX):
				hair_mat.set_shader_parameter("hair_tex", load(HAIR_TEX))
			hair_mat.set_shader_parameter("hair_fx", Looks.hair_fx(Looks.hair_data()))
	var levels := []
	for l in meshes.size():
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = true
		mm.use_custom_data = true
		mm.mesh = meshes[l]
		mm.instance_count = capacity
		mm.visible_instance_count = 0
		var node := MultiMeshInstance3D.new()
		node.name = "people_%s_lod%d" % [id, l]
		node.multimesh = mm
		if hair_mat != null and (meshes[l] as Mesh).get_surface_count() > 1:
			(meshes[l] as ArrayMesh).surface_set_material(0, mat)
			(meshes[l] as ArrayMesh).surface_set_material(1, hair_mat)
		else:
			node.material_override = mat
		node.custom_aabb = bounds
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if SHADOW[mini(l, SHADOW.size() - 1)] else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(node)
		levels.append({"mm": mm, "node": node, "people": PackedInt32Array(), "to": float((built.lod_to as PackedFloat32Array)[l])})
	bodies[id] = {"id": id, "sex": str(built.get("sex", "m")), "paint": str(built.get("paint", "look")), "stand_in": bool(built.get("stand_in", false)),
		"rest_height": float(built.rest_height), "clips": clips, "clip_ids": clip_ids, "material": mat, "hair_material": hair_mat, "levels": levels,
		"lod_tris": built.lod_tris, "skin_age": CrowdSkin.skin_age(id)}
	body_ids.append(id)


## The body ids a person of `sex` may have.
func bodies_of(sex: String) -> Array[String]:
	var out: Array[String] = []
	for id in body_ids:
		if str(bodies[id].sex) == sex:
			out.append(id)
	return out


func clip(body: String, id: String) -> Dictionary:
	return (bodies[body].clips as Dictionary).get(id, {})


## Clip ids of a body with a kind (walk, stand, sit, squat) and, when given, any of `tags`.
func clips_of(body: String, kind: String, tags: Array = []) -> Array[String]:
	var out: Array[String] = []
	var clips: Dictionary = bodies[body].clips
	for c: String in clips:
		var k: Dictionary = clips[c]
		if str(k.kind) != kind:
			continue
		if mixamo_only and (_foreign.get(body, {}) as Dictionary).has(c):
			continue
		if tags.is_empty():
			out.append(c)
			continue
		for t: Variant in tags:
			if (k.tags as Array).has(t):
				out.append(c)
				break
	return out


## A new person (hidden until placed): its id, or -1 when the crowd is full.
func add(body: String, texels: PackedColorArray) -> int:
	if _free.is_empty() or not bodies.has(body):
		return -1
	var id: int = _free.pop_back()
	_body[id] = body
	# 2: fresh, its first clip starts with no fade from another
	_alive[id] = 2
	_level[id] = -1
	_now[id] = Color(0, 0, 0, float(id))
	_prev[id] = Color(0, 0, 0, -1000.0)
	_gaze_img.set_pixel(id, 0, Color(0, 0, -1000.0, 0.3))
	_gaze_dirty = true
	for k in mini(texels.size(), Looks.ROW_W):
		var t := texels[k]
		# P2-704: a skin age of -1 is the body's own (skin_age)
		if k == 10 and t.g < 0.0:
			t.g = float(bodies[body].get("skin_age", 0.0))
		# P2-706: a kid body wears its sex's kid hair style; round 2: and a kid's own colour (a look drawn for an elder
		# put grey or henna on a kid body; Looks.kid_hair keeps a young band colour, else black)
		if k == 1 and str(body).contains("kid"):
			var kc := Looks.kid_hair(Looks.data(), t)
			t = Color(kc.r, kc.g, kc.b, t.a)
		if k == 12 and str(body).contains("kid"):
			var ks := Looks.kid_style(Looks.hair_data(), str(bodies[body].sex))
			if ks >= 0:
				t = Color(float(ks), 0.0, t.b, t.a)
			var kc := Looks.kid_hair(Looks.data(), texels[1])
			t.b = kc.get_luminance()
			t.a = 1.0
		_look_img.set_pixel(k, id, t)
	_look_dirty = true
	count += 1
	return id


func remove(id: int) -> void:
	if id < 0 or id >= capacity or _alive[id] == 0:
		return
	_set_level(id, -1)
	_alive[id] = 0
	_free.append(id)
	count -= 1


## Where the person stands: feet (or, with `lift`, whatever the clip rests on) at `pos`, facing the compass heading
## (radians, 0 north, clockwise), scaled to `height` metres tall and `build` wide. `clip_id` gives the ground offset.
func place(id: int, pos: Vector3, heading: float, height: float, build: float, clip_id := "", lift := 0.0) -> void:
	var b: Dictionary = bodies[_body[id]]
	var s := height / float(b.rest_height)
	var ground := float((b.clips as Dictionary).get(clip_id, {}).get("ground", 0.0))
	# the models face +Z: half a turn less the heading puts +Z on the compass direction
	var basis := Basis(Vector3.UP, PI - heading).scaled_local(Vector3(s * build, s, s * build))
	_xf[id] = Transform3D(basis, pos - Vector3(0.0, (ground + lift) * s, 0.0))
	if _level[id] >= 0:
		(b.levels[_level[id]].mm as MultiMesh).set_instance_transform(_slot[id], _xf[id])


## Moves a placed person without changing its facing or size (a walker's tick).
func move(id: int, pos: Vector3, basis: Basis) -> void:
	var xf := Transform3D(basis, pos)
	_xf[id] = xf
	if _level[id] >= 0:
		RenderingServer.multimesh_instance_set_transform(_rid[id], _slot[id], xf)


## The basis of a person of this body facing `heading` (see place()), for move().
func basis_of(body: String, heading: float, height: float, build: float) -> Basis:
	var s := height / float(bodies[body].rest_height)
	return Basis(Vector3.UP, PI - heading).scaled_local(Vector3(s * build, s, s * build))


## Plays `clip_id` at `rate` (1: the clip's own speed), fading from what played over `blend` s (smoothstep, the curve
## of rig/xfade_ease.tres; P2-730: the clip before's index carries a quarter of it in its fraction). `phase` (0..1)
## starts it there; NAN keeps a random phase per person the first time and carries nothing over.
func play(id: int, clip_id: String, rate := 1.0, phase := NAN, blend := BLEND_S) -> void:
	var b: Dictionary = bodies[_body[id]]
	var k: Dictionary = (b.clips as Dictionary).get(clip_id, {})
	if k.is_empty():
		return
	var first := _alive[id] == 2
	_alive[id] = 1
	var cps := rate / float(k.len)
	var ph := fposmod(float(id) * 0.6180339, 1.0) if is_nan(phase) else phase
	var now := Color(float(k.index), fposmod(ph - time * cps, 1.0), cps, float(id))
	if not first:
		_prev[id] = Color(floorf(_now[id].r + 0.001) + clampf(blend, 0.05, 3.9) * 0.25, _now[id].g, _now[id].b, time)
	_now[id] = now
	_write(id)


## Changes the rate of the clip that plays and keeps its phase (a walker that slows down).
func set_rate(id: int, rate: float) -> void:
	var b: Dictionary = bodies[_body[id]]
	var c := _now[id]
	var k: Dictionary = b.clips[(b.clip_ids as Array)[int(c.r)]]
	var cps := rate / float(k.len)
	if is_equal_approx(cps, c.b):
		return
	var ph := fposmod(c.g + time * c.b, 1.0)
	_now[id] = Color(c.r, fposmod(ph - time * cps, 1.0), cps, c.a)
	_write(id)


## (P2-730) Turns the head of `id` from where it is to `yaw` (radians about its up, + to its left; 0 ahead) eased.
func gaze(id: int, yaw: float, seconds: float) -> void:
	if id < 0 or id >= capacity:
		return
	var now := head_yaw(id)
	_gaze_img.set_pixel(id, 0, Color(now, yaw, time, maxf(seconds, 0.05)))
	_gaze_dirty = true


## The head's turn of `id` now (radians), as the shader draws it.
func head_yaw(id: int) -> float:
	var g := _gaze_img.get_pixel(id, 0)
	var k := clampf((time - g.b) / maxf(g.a, 0.01), 0.0, 1.0)
	return lerpf(g.r, g.g, k * k * (3.0 - 2.0 * k))


func clip_of(id: int) -> String:
	return str((bodies[_body[id]].clip_ids as Array)[int(_now[id].r)])


func _write(id: int) -> void:
	if _level[id] < 0:
		return
	var mm: MultiMesh = bodies[_body[id]].levels[_level[id]].mm
	mm.set_instance_custom_data(_slot[id], _now[id])
	mm.set_instance_color(_slot[id], _prev[id])


## Each sim tick: the clock of the shader and the detail level of a few people by their distance to `cam`.
## (P2-701) Draws every person of `body` in one plain mid grey (the colour of the raw MakeHuman lineup), not painted
## from looks: the MakeHuman lineup shows the body and its poses before its clothes exist (plan P2-697 step 4).
func plain_grey(body: String) -> void:
	if not bodies.has(body):
		return
	var img := Image.create(4, 4, false, Image.FORMAT_RGBA8)
	img.fill(Color(0.5, 0.5, 0.52))
	var mat: ShaderMaterial = bodies[body].material
	mat.set_shader_parameter("albedo_tex", ImageTexture.create_from_image(img))
	mat.set_shader_parameter("paint_albedo", 1.0)


## (P2-701) Sends the looks of people added since the last tick to the GPU now (a sheet made while the sim is held:
## no tick runs, and the look texture stayed empty, so every person drew black).
func flush_looks() -> void:
	if _look_dirty:
		_look_tex.update(_look_img)
		_look_dirty = false
	if _gaze_dirty:
		_gaze_tex.update(_gaze_img)
		_gaze_dirty = false


func tick(dt: float, cam: Vector3, camera: Camera3D = null) -> void:
	_view(camera)
	time += dt
	if time >= WRAP_S:
		_wrap()
	if _look_dirty:
		_look_tex.update(_look_img)
		_look_dirty = false
	for id in body_ids:
		set_param(id, "people_t", time)
	for n in mini(LEVEL_CHECKS, capacity):
		_next_check = (_next_check + 1) % capacity
		if _alive[_next_check] != 0:
			_set_level(_next_check, _level_for(_next_check, cam))


## The light of the hour on the bodies: `night` 0 (day) to 1. At night cloth takes less of the sky's light and the
## rim that reads a silhouette by day is turned down, or a white shirt glows in a dark street.
func set_night(night: float) -> void:
	for id in body_ids:
		set_param(id, "rim_gain", lerpf(0.25, 0.06, night))
		set_param(id, "cloth_gain", lerpf(0.8, 0.5, night))


## A shader parameter of `body`'s material and (P2-706) of its hair material when it has one.
func set_param(body: String, param: String, v: Variant) -> void:
	(bodies[body].material as ShaderMaterial).set_shader_parameter(param, v)
	var h: Variant = bodies[body].get("hair_material")
	if h != null:
		(h as ShaderMaterial).set_shader_parameter(param, v)


## Every person's detail level at once (a camera cut: a teleport, a shot).
func relevel(cam: Vector3, camera: Camera3D = null) -> void:
	_view(camera)
	for id in capacity:
		if _alive[id] != 0:
			_set_level(id, _level_for(id, cam))


## The camera's view as a cone for the level check: its forward and the cosine of its half angle (the frame's corner
## plus CONE_MARGIN, so a person just outside the frame, whose shadow may reach in, is still drawn).
func _view(camera: Camera3D) -> void:
	if camera == null:
		_cone_cos = -2.0
		return
	_cone_dir = -camera.global_basis.z
	var size := camera.get_viewport().get_visible_rect().size if camera.is_inside_tree() else Vector2(16, 9)
	var half_v := deg_to_rad(camera.fov) * 0.5
	var half_h := atan(tan(half_v) * size.x / maxf(size.y, 1.0))
	_cone_cos = cos(minf(PI, sqrt(half_v * half_v + half_h * half_h) + CONE_MARGIN))


func _level_for(id: int, cam: Vector3) -> int:
	var at := _xf[id].origin
	var d := at.distance_to(cam)
	# outside the view and not right beside the camera: not drawn at all
	if d > NEAR_ALWAYS_M and _cone_cos > -1.5:
		var to := Vector3(at.x - cam.x, at.y + 1.0 - cam.y, at.z - cam.z) / d
		if to.dot(_cone_dir) < _cone_cos:
			return -1
	var levels: Array = bodies[_body[id]].levels
	var cur := _level[id]
	for l in levels.size():
		var edge := float(levels[l].to)
		# a person stays in its level until it is HYST_M past the line, and comes back HYST_M inside it
		if cur >= 0:
			edge += HYST_M if cur <= l else -HYST_M
		if d < edge:
			return l
	return -1


func _set_level(id: int, level: int) -> void:
	var cur := _level[id]
	if cur == level:
		return
	var levels: Array = bodies[_body[id]].levels
	if cur >= 0:
		# the last person of the level takes the freed slot
		var from: Dictionary = levels[cur]
		var people: PackedInt32Array = from.people
		var last := people[people.size() - 1]
		var slot := _slot[id]
		people[slot] = last
		people.resize(people.size() - 1)
		from.people = people
		var mm: MultiMesh = from.mm
		if last != id:
			_slot[last] = slot
			mm.set_instance_transform(slot, _xf[last])
			mm.set_instance_custom_data(slot, _now[last])
			mm.set_instance_color(slot, _prev[last])
		mm.visible_instance_count = people.size()
	_level[id] = level
	_rid[id] = (levels[level].mm as MultiMesh).get_rid() if level >= 0 else RID()
	if level >= 0:
		var to: Dictionary = levels[level]
		var people: PackedInt32Array = to.people
		_slot[id] = people.size()
		people.append(id)
		to.people = people
		var mm: MultiMesh = to.mm
		mm.set_instance_transform(_slot[id], _xf[id])
		mm.set_instance_custom_data(_slot[id], _now[id])
		mm.set_instance_color(_slot[id], _prev[id])
		mm.visible_instance_count = people.size()


func _wrap() -> void:
	time -= WRAP_S
	for id in capacity:
		if _alive[id] == 0:
			continue
		var c := _now[id]
		_now[id] = Color(c.r, fposmod(c.g + WRAP_S * c.b, 1.0), c.b, c.a)
		var p := _prev[id]
		_prev[id] = Color(p.r, fposmod(p.g + WRAP_S * p.b, 1.0), p.b, p.a - WRAP_S if p.a > -999.0 else p.a)
		var g := _gaze_img.get_pixel(id, 0)
		_gaze_img.set_pixel(id, 0, Color(g.r, g.g, g.b - WRAP_S, g.a))
		_gaze_dirty = true
		_write(id)


func transform_of(id: int) -> Transform3D:
	return _xf[id]


func level_of(id: int) -> int:
	return _level[id]


func info() -> Dictionary:
	var per := {}
	var draws := 0
	var tris := 0
	for id in body_ids:
		var b: Dictionary = bodies[id]
		var counts := []
		for l in (b.levels as Array).size():
			var n := (b.levels[l].people as PackedInt32Array).size()
			counts.append(n)
			if n > 0:
				draws += 1
				tris += n * int((b.lod_tris as PackedInt32Array)[l])
		per[id] = {"levels": counts, "standIn": b.stand_in, "paint": b.paint, "clips": (b.clip_ids as Array).size(),
			"lodTris": Array(b.lod_tris as PackedInt32Array), "restHeight": float(b.rest_height), "lodTo": (b.levels as Array).map(func(l: Dictionary) -> float: return float(l.to))}
	return {"people": count, "capacity": capacity, "bodies": per, "draws": draws, "triangles": tris, "error": error}

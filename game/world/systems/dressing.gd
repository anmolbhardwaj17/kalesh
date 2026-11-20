## Streamed system: the street dressing of a tile (P2-013), library props placed by recipe from dress/<id>.json of the
## tile folder (tools/plots/place_recipes.ts, dress_write.mjs; recipes in harness/data/dressing.json): bollards, bins,
## benches, barricades, cones, signs, electric boxes, stalls, carts, the Chowk's planters, jaali screens, heritage
## lamps and kiosks. Each kind is the asset library's model (prop_library.gd: its levels, materials and collision
## shape), drawn as one MultiMesh per kind and level a tile (nodes Dress_<kind>_lod<n>_<x>_<y>, so the stream layers
## hook can hide `Dress*` for the cost A/B), each level shown from the end of the one before to its own end. Small
## dressing casts no sun shadow (DELHI_WORLD.md 5): only the kinds in SHADOW_KINDS cast, and only their nearest level.
## The props are solid: one static body a tile, the kind's shape per instance (layer 1, the world). At night the lamp
## lenses glow (prop_library.gd set_night) and the nearest lamp and stall heads get a real light (LIGHTS of the kind,
## at most MAX_LIGHTS within LIGHT_M of the camera): every glow has its pool. The life points of the file are data for
## the crowd system of P3 (counted, never drawn). Built on a worker thread, attached a few nodes a step.
extends RefCounted

const PropLib := preload("res://world/props/prop_library.gd")
const Kinds := preload("res://world/props/prop_kinds.gd")
## Kinds big enough that their shadow reads (a kiosk, a stall roof, a shelter): the nearest level casts.
const SHADOW_KINDS := ["cc_kiosk_sandstone", "stall_tarp", "tea_stall", "bus_stop", "police_booth", "cc_lamp_heritage"]
const NODES_PER_STEP := 4
## Real lights at night: at most MAX_LIGHTS heads within LIGHT_M of the camera, chosen again every RELIGHT_S seconds.
const MAX_LIGHTS := 6
const LIGHT_M := 45.0
const RELIGHT_S := 0.5
const WARM := Color(1.0, 0.82, 0.62)

var id := "dressing"
var lane := "mesh"
var exclusive := true
var per_frame := 0
var budget_ms := 0.3
var root: Node3D
var folder := ""
## The folder's dress.json `tiles`: id -> [props, life points].
var tiles := {}
var bake_hash := ""
## kind -> prop_library kind() result (loaded on the main thread at setup).
var kinds := {}
## kind -> its LIGHTS (local head points) and LIGHT spec from the kind script.
var lights_of := {}
var live := 0
var props := 0
var life := 0
var nodes := 0
var bodies := 0
var _heads := {}  # tile key -> [[world head position, range, energy]]
var _pool: Array[OmniLight3D] = []
var _night := -1.0
var _next_light := 0.0
var _life_kinds := {}
var _bodies: Array[RID] = []


func _init(parent: Node3D, dir: String, data: Dictionary) -> void:
	root = parent
	folder = dir
	tiles = data.get("tiles", {})
	bake_hash = str(data.get("bakeHash", ""))
	# the models and their materials load here on the main thread, never first on a tile worker
	for k: String in (data.get("kinds", {}) as Dictionary):
		var kd := PropLib.kind(k)
		if kd.is_empty():
			continue
		kinds[k] = kd
		var s := Kinds.script_of(k)
		var c := s.get_script_constant_map() if s != null else {}
		if c.has("LIGHTS"):
			lights_of[k] = {"at": c.LIGHTS, "spec": c.get("LIGHT", {"energy": 2.0, "range": 9.0})}


## The folder's dress.json, or {} when it has none (a bake without the recipe pass).
static func load_index(dir: String) -> Dictionary:
	var f := dir + "dress.json"
	if not FileAccess.file_exists(f):
		return {}
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(f))
	return d if typeof(d) == TYPE_DICTIONARY else {}


func prepare(tile: Dictionary) -> Variant:
	var tid := "%d_%d" % [tile.key.x, tile.key.y]
	var part := {"groups": [], "props": 0, "life": 0, "nodes": [], "next": 0, "shapes": [], "heads": [], "lifeKinds": {}}
	if not tiles.has(tid):
		return part
	var path := folder + "dress/%s.json" % tid
	if not FileAccess.file_exists(path):
		return part
	var rec: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if typeof(rec) != TYPE_DICTIONARY:
		return part
	var by := {}
	for d: Array in rec.get("d", []):
		var k := str(d[0])
		if not kinds.has(k):
			continue
		var s := float(d[5])
		var xf := Transform3D(Basis(Vector3.UP, float(d[4])).scaled(Vector3(s, s, s)), Vector3(float(d[1]), float(d[2]), float(d[3])))
		if not by.has(k):
			by[k] = []
		(by[k] as Array).append(xf)
		var kd: Dictionary = kinds[k]
		if kd.get("shape") != null:
			part.shapes.append([kd.shape, xf * (kd.shape_xf as Transform3D)])
		if lights_of.has(k):
			var spec: Dictionary = lights_of[k].spec
			for local: Vector3 in lights_of[k].at:
				part.heads.append([tile.origin + xf * (local + Vector3(0, -0.12, 0)), float(spec.get("range", 9.0)), float(spec.get("energy", 2.0))])
		part.props += 1
	for k: String in by:
		var kd: Dictionary = kinds[k]
		var xfs: Array = by[k]
		var buf := PackedFloat32Array()
		buf.resize(xfs.size() * 12)
		for i in xfs.size():
			var xf: Transform3D = xfs[i]
			var b := xf.basis
			var o := i * 12
			buf[o] = b.x.x; buf[o + 1] = b.y.x; buf[o + 2] = b.z.x; buf[o + 3] = xf.origin.x
			buf[o + 4] = b.x.y; buf[o + 5] = b.y.y; buf[o + 6] = b.z.y; buf[o + 7] = xf.origin.y
			buf[o + 8] = b.x.z; buf[o + 9] = b.y.z; buf[o + 10] = b.z.z; buf[o + 11] = xf.origin.z
		for lod in (kd.lods as Array).size():
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.mesh = kd.lods[lod]
			mm.instance_count = xfs.size()
			mm.buffer = buf
			part.groups.append({"mm": mm, "kind": k, "lod": lod})
	for l: Array in rec.get("life", []):
		part.life += 1
		var lk := str(l[0])
		part.lifeKinds[lk] = int(part.lifeKinds.get(lk, 0)) + 1
	return part


## A few MultiMesh nodes a step, then the tile's static body.
func attach(tile: Dictionary, part: Variant) -> bool:
	var at := int(part.get("next", 0))
	var end := mini(at + NODES_PER_STEP, part.groups.size())
	for i in range(at, end):
		var g: Dictionary = part.groups[i]
		var kd: Dictionary = kinds[g.kind]
		var lod := int(g.lod)
		var ends: Array = kd.lod_m
		var mi := MultiMeshInstance3D.new()
		mi.name = "Dress_%s_lod%d_%d_%d" % [g.kind, lod, tile.key.x, tile.key.y]
		mi.multimesh = g.mm
		mi.position = tile.origin
		mi.visibility_range_begin = 0.0 if lod == 0 else float(ends[lod - 1])
		mi.visibility_range_end = float(ends[lod])
		mi.visibility_range_begin_margin = 0.0 if lod == 0 else 2.0
		mi.visibility_range_end_margin = 2.0
		mi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED
		var cast := lod == 0 and str(g.kind) in SHADOW_KINDS
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if cast else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.set_meta("prop_kind", g.kind)
		root.add_child(mi)
		part.nodes.append(mi)
	part["next"] = end
	if end < part.groups.size():
		return false
	part["body"] = _body(part.shapes, tile.origin)
	_heads[tile.key] = part.heads
	live += 1
	props += int(part.props)
	life += int(part.life)
	nodes += part.nodes.size()
	bodies += 1 if not (part.body as Dictionary).is_empty() else 0
	for k: String in part.lifeKinds:
		_life_kinds[k] = int(_life_kinds.get(k, 0)) + int(part.lifeKinds[k])
	part["on"] = true
	return true


## One static body for the tile's props: every instance adds its kind's shape (shared, never freed here).
func _body(shapes: Array, origin: Vector3) -> Dictionary:
	if shapes.is_empty() or not root.is_inside_tree():
		return {}
	var body := PhysicsServer3D.body_create()
	PhysicsServer3D.body_set_mode(body, PhysicsServer3D.BODY_MODE_STATIC)
	PhysicsServer3D.body_set_collision_layer(body, 1)
	PhysicsServer3D.body_set_collision_mask(body, 0)
	PhysicsServer3D.body_set_state(body, PhysicsServer3D.BODY_STATE_TRANSFORM, Transform3D(Basis.IDENTITY, origin))
	for s: Array in shapes:
		PhysicsServer3D.body_add_shape(body, (s[0] as Shape3D).get_rid(), s[1])
	PhysicsServer3D.body_set_space(body, root.get_world_3d().space)
	_bodies.append(body)
	return {"body": body, "n": shapes.size()}


func dispose(tile: Dictionary, part: Variant) -> bool:
	if part.get("on", false):
		part["on"] = false
		live -= 1
		props -= int(part.props)
		life -= int(part.life)
		nodes -= part.nodes.size()
		for k: String in part.lifeKinds:
			_life_kinds[k] = int(_life_kinds.get(k, 0)) - int(part.lifeKinds[k])
		if not (part.get("body", {}) as Dictionary).is_empty():
			bodies -= 1
	for n: Node in part.nodes:
		if is_instance_valid(n):
			if n.is_inside_tree():
				n.free()
			else:
				n.queue_free()
	part.nodes.clear()
	var b: Dictionary = part.get("body", {})
	if not b.is_empty():
		_bodies.erase(b.body)
		PhysicsServer3D.free_rid(b.body)
		b.clear()
	part.groups = []
	part.shapes = []
	_heads.erase(tile.key)
	return true


## Night: the lenses glow with the day clock and the nearest heads get a real light. Called every frame by the stream.
func tick() -> void:
	var now := Time.get_ticks_msec() / 1000.0
	if now < _next_light:
		return
	_next_light = now + RELIGHT_S
	var clock := root.get_node_or_null("/root/DayClock")
	var h: float = float(clock.get("hour")) if clock != null else 15.0
	var night := clampf(maxf(inverse_lerp(18.4, 19.8, h), inverse_lerp(6.2, 4.8, h)), 0.0, 1.0)
	if absf(night - _night) > 0.01:
		_night = night
		PropLib.set_night(night)
	_place_lights(night)


func _place_lights(night: float) -> void:
	if _pool.is_empty() and night > 0.05 and root.is_inside_tree():
		for i in MAX_LIGHTS:
			var l := OmniLight3D.new()
			l.name = "DressLight_%d" % i
			l.light_color = WARM
			l.omni_attenuation = 1.2
			l.shadow_enabled = false
			l.visible = false
			root.add_child(l)
			_pool.append(l)
	if _pool.is_empty():
		return
	var cam := root.get_viewport().get_camera_3d() if root.is_inside_tree() else null
	var heads := []
	if night > 0.05 and cam != null:
		var c := cam.global_position
		for key: Vector2i in _heads:
			for hd: Array in _heads[key]:
				var d := (hd[0] as Vector3).distance_to(c)
				if d <= LIGHT_M:
					heads.append([d, hd])
		heads.sort_custom(func(a: Array, b: Array) -> bool: return float(a[0]) < float(b[0]))
	for i in _pool.size():
		var l := _pool[i]
		if i < heads.size():
			var hd: Array = heads[i][1]
			l.global_position = hd[0]
			l.omni_range = float(hd[1])
			l.light_energy = float(hd[2]) * night
			l.visible = true
		else:
			l.visible = false


## The static bodies of the live tiles (the street props' colliders): a probe of the tiles' own colliders leaves them out
## (world_stream.gd ground_at tiles_only).
func body_rids() -> Array[RID]:
	return _bodies.duplicate()


func info() -> Dictionary:
	var lit := 0
	for l in _pool:
		if l.visible:
			lit += 1
	return {"tiles": live, "props": props, "life": life, "lifeKinds": _life_kinds, "nodes": nodes, "bodies": bodies, "kinds": kinds.size(), "lights": lit, "bakeHash": bake_hash}

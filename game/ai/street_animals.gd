## The small animals of a people zone (P2-162, GOLDEN_STREET.md section 6 row 12): pigeons on the forecourt by day,
## a dog or two asleep by the market at night. A child of game/ai/people.gd. Zones name them in zones.json `animals`:
## {id, kind (pigeon, dog), ring_km (pigeons: where the flocks peck) or points_km (dogs: where one may lie),
## n: {day, dusk, night}}. Every bird and dog is put down where people_scan.gd says a body may be (ground, no thing, no
## live lane) and comes or goes only out of sight, like the people.
## Stand-ins: both are built here from a few rounded shapes (a pigeon about 330 triangles, a lying dog about 700) and
## animated in animal.gdshader (a pigeon pecks and shifts about, a sleeping dog breathes); the request cards
## model_animal_pigeon and model_animal_street_dog ask for the real models. Pigeons do not fly up yet (P3).
extends Node3D

const Geo := preload("res://scenes/standin/prims.gd")
const Spots := preload("res://ai/people_spots.gd")
const SHADER := preload("res://ai/animal.gdshader")
const UNSEEN_M := 60.0
const KINDS := ["pigeon", "dog"]
const CAP := {"pigeon": 64, "dog": 6}

var people: Node3D = null
## Per group: {def, kind, places: [{pos: Vector3, heading}], shown}.
var groups: Array[Dictionary] = []
var time := 0.0
var _mm := {}
var _mat := {}
var _rng := RandomNumberGenerator.new()


func setup(owner_node: Node3D, bounds: AABB) -> void:
	while not setup_next(owner_node, bounds):
		pass


## (P2-540) One kind of setup() a call (its mesh built and its node entering the tree, the first making the shader's
## pipelines: both at once took 12 ms in one tick of a zone waking at speed). True when every kind is in.
func setup_next(owner_node: Node3D, bounds: AABB) -> bool:
	people = owner_node
	for kind: String in KINDS:
		if _mm.has(kind):
			continue
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_custom_data = true
		mm.mesh = pigeon_mesh() if kind == "pigeon" else dog_mesh()
		mm.instance_count = int(CAP[kind])
		mm.visible_instance_count = 0
		var mat := ShaderMaterial.new()
		mat.shader = SHADER
		mat.set_shader_parameter("kind", 0.0 if kind == "pigeon" else 1.0)
		var node := MultiMeshInstance3D.new()
		node.name = "animals_%s" % kind
		node.multimesh = mm
		node.material_override = mat
		node.custom_aabb = bounds
		# no visibility range: it is measured to the middle of the zone wide box, not to the animals (a few thousand
		# triangles in all); small things do not cast the sun's shadow from far
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		add_child(node)
		_mm[kind] = mm
		_mat[kind] = mat
		return _mm.size() == KINDS.size()
	return true


## (P2-540) Every kind's node drawn inside `bounds` (made before their zone woke, they take the zone's box).
func set_bounds(bounds: AABB) -> void:
	for n in get_children():
		if n is GeometryInstance3D:
			(n as GeometryInstance3D).custom_aabb = bounds


## Lays out every group of the zone (the places a bird or a dog may be); nothing is shown until tick().
func wake(zone: Dictionary) -> void:
	groups.clear()
	_rng.seed = hash("animals") + int(zone.get("seed", 1))
	var space := get_world_3d().direct_space_state
	for def: Dictionary in zone.get("animals", []):
		var kind := str(def.get("kind", ""))
		if not kind in KINDS:
			continue
		var most := 0
		for l: String in Spots.LIGHTS:
			most = maxi(most, int((def.get("n", {}) as Dictionary).get(l, 0)))
		var places := []
		if kind == "pigeon":
			var ring := PackedVector2Array()
			for q: Variant in def.get("ring_km", []):
				ring.append(people.km(q))
			# a few loose flocks: birds within a couple of metres of a flock's middle
			var flocks: Array[Vector2] = []
			for f in maxi(1, int(def.get("flocks", 3))):
				for attempt in 30:
					var c := _in_ring(ring)
					if _ok(space, c).ok:
						flocks.append(c)
						break
			var tries := 0
			while places.size() < most and tries < most * 12 and not flocks.is_empty():
				tries += 1
				var c: Vector2 = flocks[_rng.randi() % flocks.size()]
				var a := _rng.randf() * TAU
				var p := c + Vector2(cos(a), sin(a)) * sqrt(_rng.randf()) * float(def.get("spread_m", 2.6))
				var pr := _ok(space, p)
				if not pr.ok:
					continue
				var near := false
				for o: Dictionary in places:
					if Vector2(o.pos.x, o.pos.z).distance_to(p) < 0.28:
						near = true
				if not near:
					places.append({"pos": Vector3(p.x, float(pr.y), p.y), "heading": _rng.randf() * TAU})
		else:
			for q: Variant in def.get("points_km", []):
				var p: Vector2 = people.km(q)
				var pr := _ok(space, p)
				if pr.ok:
					places.append({"pos": Vector3(p.x, float(pr.y), p.y), "heading": _rng.randf() * TAU})
		groups.append({"def": def, "kind": kind, "places": places, "shown": 0})


func _in_ring(ring: PackedVector2Array) -> Vector2:
	var lo := ring[0]
	var hi := ring[0]
	for p in ring:
		lo = lo.min(p)
		hi = hi.max(p)
	for attempt in 40:
		var c := Vector2(_rng.randf_range(lo.x, hi.x), _rng.randf_range(lo.y, hi.y))
		if Geometry2D.is_point_in_polygon(c, ring):
			return c
	return (lo + hi) * 0.5


func _ok(space: PhysicsDirectSpaceState3D, p: Vector2) -> Dictionary:
	return people.scan.probe(space, people.city.lanes, p.x, p.y, people._ground_hint(p.x, p.y), 0.5)


func sleep() -> void:
	groups.clear()
	for kind: String in _mm:
		(_mm[kind] as MultiMesh).visible_instance_count = 0


## Each sim tick: the shader's clock; a few times a second, how many of each group the hour wants (changed only
## when the group is out of sight, or `now`: the zone just woke).
func tick(dt: float, hour: float, focus: Vector3, now := false) -> void:
	time = fposmod(time + dt, 4096.0)
	var w := Spots.light_weights(hour)
	for kind: String in _mat:
		(_mat[kind] as ShaderMaterial).set_shader_parameter("animal_t", time)
		(_mat[kind] as ShaderMaterial).set_shader_parameter("night", float(w.night))
	if not now and Engine.get_physics_frames() % 30 != 0:
		return
	var changed := false
	var cam := get_viewport().get_camera_3d()
	for g: Dictionary in groups:
		var n: Dictionary = g.def.get("n", {})
		var want := mini(roundi(float(n.get("day", 0)) * float(w.day) + float(n.get("dusk", 0)) * float(w.dusk) + float(n.get("night", 0)) * float(w.night)), (g.places as Array).size())
		if want == int(g.shown):
			continue
		var seen := false
		if not now and cam != null and not (g.places as Array).is_empty():
			var at: Vector3 = g.places[0].pos
			seen = at.distance_to(focus) < UNSEEN_M and cam.is_position_in_frustum(at)
		if not seen:
			g.shown = want
			changed = true
	if changed:
		_write()


func _write() -> void:
	var slot := {"pigeon": 0, "dog": 0}
	for g: Dictionary in groups:
		var kind := str(g.kind)
		var mm: MultiMesh = _mm[kind]
		for i in int(g.shown):
			if int(slot[kind]) >= int(CAP[kind]):
				break
			var pl: Dictionary = g.places[i]
			var size := 1.0 + 0.12 * sin(float(i) * 12.9898 + pl.pos.x)
			mm.set_instance_transform(int(slot[kind]), Transform3D(Basis(Vector3.UP, PI - float(pl.heading)).scaled(Vector3.ONE * size), pl.pos))
			# phase, a tint draw, a draw for the pecking rate
			mm.set_instance_custom_data(int(slot[kind]), Color(fposmod(float(i) * 0.618 + pl.pos.z, 1.0), fposmod(float(i) * 0.37 + pl.pos.x, 1.0), fposmod(float(i) * 0.71, 1.0), 0.0))
			slot[kind] = int(slot[kind]) + 1
	for kind: String in _mm:
		(_mm[kind] as MultiMesh).visible_instance_count = int(slot[kind])


func info() -> Dictionary:
	var out := {"pigeon": 0, "dog": 0, "places": {}, "at": {}, "standIns": true}
	for g: Dictionary in groups:
		out[str(g.kind)] = int(out[str(g.kind)]) + int(g.shown)
		out.places[str(g.def.id)] = (g.places as Array).size()
		# where the group's first animal is (a close shot aims there)
		if int(g.shown) > 0:
			var at: Vector3 = g.places[0].pos
			out.at[str(g.def.id)] = [snappedf(at.x, 0.01), snappedf(at.y, 0.01), snappedf(at.z, 0.01)]
	return out


# ------------------------------------------------------------------ the stand-in meshes


class Shape:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var i := PackedInt32Array()

	func add(arrays: Array, xf: Transform3D, col: Color) -> void:
		var base := v.size()
		var nb := xf.basis.inverse().transposed()
		# the colours are written as they should look (sRGB); the shader works in linear light
		var lin := col.srgb_to_linear()
		lin.a = col.a
		for p: Vector3 in arrays[Mesh.ARRAY_VERTEX]:
			v.append(xf * p)
			c.append(lin)
		for q: Vector3 in arrays[Mesh.ARRAY_NORMAL]:
			n.append((nb * q).normalized())
		for k: int in arrays[Mesh.ARRAY_INDEX]:
			i.append(k + base)

	## An ellipsoid: `at` its middle, `rad` its radii; the colour's alpha says how much the part moves with the
	## animation (1: all of it; the shader reads it).
	func blob(at: Vector3, rad: Vector3, col: Color, seg := 8, turn := Basis.IDENTITY) -> void:
		add(Geo.unit_sphere(seg), Transform3D(turn * Basis.from_scale(rad), at), col)

	func rod(a: Vector3, b: Vector3, r: float, col: Color, taper := 1.0) -> void:
		add(Geo.unit_cyl(6, taper), Geo.rod_xf(a, b, r), col)

	func mesh() -> ArrayMesh:
		var arr := []
		arr.resize(Mesh.ARRAY_MAX)
		arr[Mesh.ARRAY_VERTEX] = v
		arr[Mesh.ARRAY_NORMAL] = n
		arr[Mesh.ARRAY_COLOR] = c
		arr[Mesh.ARRAY_INDEX] = i
		var m := ArrayMesh.new()
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		return m


## A rock pigeon, 32 cm from beak to tail, standing: feet at the origin, facing -Z. The colour's alpha is how much a
## part pecks (the head and neck all the way, the body a little, the legs not at all).
static func pigeon_mesh() -> ArrayMesh:
	var s := Shape.new()
	var body := Color(0.5, 0.53, 0.58, 0.35)
	var wing := Color(0.4, 0.43, 0.49, 0.35)
	var neck := Color(0.22, 0.36, 0.33, 0.8)
	var head := Color(0.3, 0.33, 0.39, 1.0)
	s.blob(Vector3(0, 0.088, 0.005), Vector3(0.052, 0.05, 0.098), body, 10, Basis(Vector3.RIGHT, 0.22))
	s.blob(Vector3(0.036, 0.095, 0.03), Vector3(0.022, 0.036, 0.085), wing, 8, Basis(Vector3.RIGHT, 0.3))
	s.blob(Vector3(-0.036, 0.095, 0.03), Vector3(0.022, 0.036, 0.085), wing, 8, Basis(Vector3.RIGHT, 0.3))
	s.blob(Vector3(0, 0.07, 0.135), Vector3(0.03, 0.012, 0.062), Color(0.2, 0.21, 0.25, 0.3), 8, Basis(Vector3.RIGHT, 0.25))
	# the two dark bars across each folded wing
	for x: float in [0.043, -0.043]:
		for z: float in [0.045, 0.085]:
			s.blob(Vector3(x, 0.088, z), Vector3(0.012, 0.026, 0.012), Color(0.14, 0.15, 0.18, 0.35), 6, Basis(Vector3.RIGHT, 0.3))
	s.blob(Vector3(0, 0.128, -0.062), Vector3(0.027, 0.04, 0.03), neck, 8, Basis(Vector3.RIGHT, -0.5))
	s.blob(Vector3(0, 0.158, -0.084), Vector3(0.024, 0.023, 0.028), head, 8)
	s.blob(Vector3(0, 0.154, -0.115), Vector3(0.006, 0.006, 0.014), Color(0.16, 0.15, 0.15, 1.0), 6)
	for x: float in [0.018, -0.018]:
		s.rod(Vector3(x, 0.05, 0.01), Vector3(x, 0.004, 0.0), 0.0045, Color(0.72, 0.38, 0.38, 0.0))
		s.blob(Vector3(x, 0.004, -0.012), Vector3(0.012, 0.004, 0.02), Color(0.72, 0.38, 0.38, 0.0), 6)
	return s.mesh()


## An Indian street dog asleep on its chest, head on its forelegs, tail round its flank: about 95 cm long, lying at
## the origin, nose toward -Z. The colour's alpha is how much a part rises with its breath.
static func dog_mesh() -> ArrayMesh:
	var s := Shape.new()
	var coat := Color(0.62, 0.47, 0.31, 1.0)
	var back := Color(0.5, 0.37, 0.24, 1.0)
	var pale := Color(0.74, 0.62, 0.46, 0.5)
	var still := Color(0.62, 0.47, 0.31, 0.0)
	s.blob(Vector3(0, 0.13, 0.0), Vector3(0.135, 0.125, 0.3), coat, 12)
	s.blob(Vector3(0, 0.175, 0.02), Vector3(0.1, 0.085, 0.26), back, 10)
	s.blob(Vector3(0, 0.12, -0.2), Vector3(0.125, 0.115, 0.14), coat, 10)
	for x: float in [1.0, -1.0]:
		# haunch, hind foot, foreleg, ear
		s.blob(Vector3(x * 0.115, 0.1, 0.2), Vector3(0.07, 0.095, 0.14), coat, 8)
		s.blob(Vector3(x * 0.15, 0.03, 0.08), Vector3(0.03, 0.028, 0.07), still, 6)
		s.rod(Vector3(x * 0.075, 0.05, -0.24), Vector3(x * 0.06, 0.03, -0.5), 0.03, still, 0.8)
		s.blob(Vector3(x * 0.06, 0.028, -0.52), Vector3(0.03, 0.024, 0.04), Color(pale.r, pale.g, pale.b, 0.0), 6)
		s.blob(Vector3(x * 0.052, 0.155, -0.4), Vector3(0.018, 0.034, 0.03), back, 6, Basis(Vector3.FORWARD, x * 0.5))
	s.blob(Vector3(0, 0.1, -0.43), Vector3(0.066, 0.06, 0.085), Color(coat.r, coat.g, coat.b, 0.25), 10)
	s.blob(Vector3(0, 0.075, -0.52), Vector3(0.036, 0.03, 0.06), Color(pale.r, pale.g, pale.b, 0.15), 8)
	s.blob(Vector3(0, 0.08, -0.575), Vector3(0.014, 0.012, 0.012), Color(0.12, 0.1, 0.1, 0.15), 6)
	# the tail, round the right flank
	var tail := [Vector3(0.03, 0.1, 0.3), Vector3(0.13, 0.07, 0.32), Vector3(0.2, 0.05, 0.24), Vector3(0.22, 0.04, 0.13)]
	for k in tail.size() - 1:
		s.rod(tail[k], tail[k + 1], 0.024 - 0.004 * float(k), still, 0.85)
	return s.mesh()

## Loose pieces of broken cars in the world (P2-337, harness/design/VEHICLE_PLATFORM.md section 11 "Hanging and falling
## parts"): a part that falls off is a rigid piece (this RigidBody3D) with a box collider round its meshes, the part's
## own meshes under it (a copy of the car's material with no part mask, so its dents and lamp state stay drawn). It
## meets the world only (mask 1, layer 0: no car or person is pushed by it). After LIFE_S of sim time it fades over
## FADE_S and is freed; at most MAX in the world (a new one removes the oldest). Shattered glass is one burst of at most
## SHARD_MAX shards (Shards): small glinting chips that fall, skip and lie on the ground, gone after SHARD_LIFE_S.
## Both step on the sim clock (SimClock sim_tick; tick(dt) in tests).
## No class_name: loaded by path.
extends RigidBody3D

const MAX := 12
const LIFE_S := 30.0
const FADE_S := 1.0
const SHARD_MAX := 24
const SHARD_LIFE_S := 8.0

## The loose pieces, oldest first.
static var live: Array[RigidBody3D] = []
## Pieces spawned and removed for the cap (the probes).
static var spawned := 0
static var capped := 0

var part := ""
var age := 0.0
var _meshes: Array[GeometryInstance3D] = []
var _connected := false


## A falling piece: `meshes` (taken from their parent) placed by `xf` (world), its box (in the piece's frame) the
## collider, `mass` kg, the start velocity v and spin w (world).
static func spawn(parent: Node, part_id: String, meshes: Array, xf: Transform3D, box: AABB, mass: float, v: Vector3, w: Vector3) -> RigidBody3D:
	_trim()
	while live.size() >= MAX:
		var old: RigidBody3D = live.pop_front()
		capped += 1
		if is_instance_valid(old):
			old.queue_free()
	var d: RigidBody3D = (load("res://vehicles/platform/damage/debris.gd") as GDScript).new()
	d.name = "Debris_%s_%d" % [part_id, spawned]
	d.set("part", part_id)
	d.collision_layer = 0
	d.collision_mask = 1
	d.mass = maxf(0.2, mass)
	d.continuous_cd = true
	var pm := PhysicsMaterial.new()
	pm.friction = 0.8
	pm.bounce = 0.15
	d.physics_material_override = pm
	var cs := CollisionShape3D.new()
	var sh := BoxShape3D.new()
	sh.size = box.size.max(Vector3(0.03, 0.03, 0.03))
	cs.shape = sh
	cs.position = box.get_center()
	d.add_child(cs)
	for m: Node in meshes:
		if m.get_parent() != null:
			m.get_parent().remove_child(m)
		d.add_child(m)
		if m is GeometryInstance3D:
			(d.get("_meshes") as Array).append(m)
	parent.add_child(d)
	d.global_transform = xf
	d.linear_velocity = v
	d.angular_velocity = w
	d.add_to_group("car_debris")
	live.append(d)
	spawned += 1
	return d


static func _trim() -> void:
	var keep: Array[RigidBody3D] = []
	for d in live:
		if is_instance_valid(d) and not d.is_queued_for_deletion():
			keep.append(d)
	live = keep


## Every loose piece now: [{part, age, pos (world)}].
static func report() -> Array:
	_trim()
	var out := []
	for d in live:
		var p := d.global_position if d.is_inside_tree() else Vector3.ZERO
		out.append({"part": d.part, "ageS": snappedf(d.age, 0.01), "pos": [snappedf(p.x, 0.01), snappedf(p.y, 0.01), snappedf(p.z, 0.01)],
			"sleeping": d.sleeping, "speed": snappedf(d.linear_velocity.length(), 0.01)})
	return out


## Removes every loose piece and shard burst (a scene reload frees them too).
static func clear_all(tree: SceneTree) -> void:
	for d in live:
		if is_instance_valid(d):
			d.queue_free()
	live.clear()
	if tree != null:
		for n in tree.get_nodes_in_group("car_shards"):
			n.queue_free()


func _enter_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and not _connected:
		clock.sim_tick.connect(tick)
		_connected = true


func _exit_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and _connected:
		clock.sim_tick.disconnect(tick)
		_connected = false


## One sim tick: the age; the fade over the last FADE_S; freed at LIFE_S.
func tick(dt: float) -> void:
	age += dt
	if age >= LIFE_S - FADE_S:
		var a := clampf((age - (LIFE_S - FADE_S)) / FADE_S, 0.0, 1.0)
		for m in _meshes:
			if is_instance_valid(m):
				m.transparency = a
	if age >= LIFE_S and not is_queued_for_deletion():
		live.erase(self)
		queue_free()


## A burst of shattered glass: n chips (at most SHARD_MAX) from the pane's box (world points `pts` round it), thrown
## out along `out` (world, unit) with the car's velocity v, falling to the ground at ground_y.
static func burst(parent: Node, centre: Vector3, half: Vector3, out: Vector3, v: Vector3, ground_y: float, n: int) -> Node3D:
	var s := Shards.new()
	s.name = "Shards"
	parent.add_child(s)
	s.setup(centre, half, out, v, ground_y, mini(n, SHARD_MAX))
	return s


class Shards extends Node3D:
	var pos := PackedVector3Array()
	var vel := PackedVector3Array()
	var spin := PackedVector3Array()
	var ang := PackedVector3Array()
	var size := PackedFloat32Array()
	var ground := 0.0
	var age := 0.0
	var mm: MultiMeshInstance3D
	var _connected := false

	func setup(c: Vector3, half: Vector3, out: Vector3, v: Vector3, ground_y: float, n: int) -> void:
		add_to_group("car_shards")
		ground = ground_y
		var rng := RandomNumberGenerator.new()
		rng.seed = hash(c.snapped(Vector3.ONE * 0.01))
		for i in n:
			pos.append(c + Vector3(rng.randf_range(-1, 1) * half.x, rng.randf_range(-1, 1) * half.y, rng.randf_range(-1, 1) * half.z))
			vel.append(v + out * rng.randf_range(0.6, 2.4) + Vector3(rng.randf_range(-0.8, 0.8), rng.randf_range(0.2, 1.4), rng.randf_range(-0.8, 0.8)))
			spin.append(Vector3(rng.randf_range(-14, 14), rng.randf_range(-14, 14), rng.randf_range(-14, 14)))
			ang.append(Vector3(rng.randf() * TAU, rng.randf() * TAU, rng.randf() * TAU))
			size.append(rng.randf_range(0.7, 1.6))
		var tri := ArrayMesh.new()
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		# a chip of toughened glass: about a centimetre
		a[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(-0.007, 0, -0.004), Vector3(0.006, 0, -0.005), Vector3(0.001, 0, 0.008)])
		a[Mesh.ARRAY_NORMAL] = PackedVector3Array([Vector3.UP, Vector3.UP, Vector3.UP])
		tri.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
		var mat := StandardMaterial3D.new()
		mat.albedo_color = Color(0.5, 0.57, 0.6, 0.55)
		mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		mat.cull_mode = BaseMaterial3D.CULL_DISABLED
		mat.roughness = 0.05
		mat.metallic = 0.3
		mat.specular_mode = BaseMaterial3D.SPECULAR_SCHLICK_GGX
		tri.surface_set_material(0, mat)
		var m := MultiMesh.new()
		m.transform_format = MultiMesh.TRANSFORM_3D
		m.mesh = tri
		m.instance_count = n
		mm = MultiMeshInstance3D.new()
		mm.multimesh = m
		mm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mm)
		_draw()

	func _enter_tree() -> void:
		var clock := get_node_or_null("/root/SimClock")
		if clock != null and not _connected:
			clock.sim_tick.connect(tick)
			_connected = true

	func _exit_tree() -> void:
		var clock := get_node_or_null("/root/SimClock")
		if clock != null and _connected:
			clock.sim_tick.disconnect(tick)
			_connected = false

	func count() -> int:
		return pos.size()

	func tick(dt: float) -> void:
		age += dt
		for i in pos.size():
			var p := pos[i]
			var vv := vel[i]
			if p.y > ground + 0.002 or vv.y > 0.0:
				vv.y -= 9.8 * dt
				p += vv * dt
				ang[i] += spin[i] * dt
				if p.y <= ground + 0.002:
					p.y = ground + 0.002
					vv = Vector3(vv.x * 0.35, -vv.y * 0.2 if vv.y < -1.0 else 0.0, vv.z * 0.35)
					spin[i] *= 0.3
					# a chip lies flat
					ang[i] = Vector3(0.0, ang[i].y, 0.0)
			pos[i] = p
			vel[i] = vv
		_draw()
		if age >= SHARD_LIFE_S and not is_queued_for_deletion():
			queue_free()

	func _draw() -> void:
		var fade := clampf((SHARD_LIFE_S - age) / 0.6, 0.0, 1.0)
		var inv := global_transform.affine_inverse() if is_inside_tree() else Transform3D.IDENTITY
		for i in pos.size():
			var b := Basis.from_euler(ang[i]).scaled(Vector3.ONE * size[i] * fade)
			mm.multimesh.set_instance_transform(i, inv * Transform3D(b, pos[i]))

## Solid traffic (P2-292, game/ai/traffic_solid.gd): a vehicle's box stands inside its drawn footprint and lifted off
## the ground, its height comes from its model, else its kind, else its mode; a traffic body's kinematic box follows its
## node, is on the vehicles layer only (the world rays and the chase camera never see it), leaves the space when the
## body is shelved and is freed with the node; a tile's parked vehicles are one static body with a box each. The drive
## into a queue and the walk into a parked auto on the real street are the scenario golden_pd01_solid. The headlamp pool
## of a moving vehicle (headlight_pool.gd) is here too.
extends RefCounted

const Solid := preload("res://ai/traffic_solid.gd")
const Pool := preload("res://vehicles/headlight_pool.gd")
const VehicleSet := preload("res://vehicles/vehicle_set.gd")

var t: RefCounted
var tree: SceneTree


func test_a_box_stands_inside_its_footprint_off_the_ground() -> void:
	var h := Solid.half_extents(1.95, 0.87, 1.5)
	t.near(h.x, 0.87 - Solid.INSET_M, 1e-5, "half width inside the footprint")
	t.near(h.z, 1.95 - Solid.INSET_M, 1e-5, "half length inside the footprint")
	t.near(h.y, (1.5 - Solid.LIFT_M) * 0.5, 1e-5, "half height above the lift")
	var tiny := Solid.half_extents(0.1, 0.05, 0.1)
	t.ok(tiny.x >= 0.1 and tiny.y >= 0.2 and tiny.z >= 0.2, "a degenerate body still gets a box a person hits")
	var xf := Transform3D(Basis(Vector3.UP, 0.7), Vector3(10, 2, -5))
	var b := Solid.box_xf(xf, 1.5)
	t.near(b.origin.y, 2.0 + Solid.LIFT_M + (1.5 - Solid.LIFT_M) * 0.5, 1e-5, "the box's middle is half its height over the lift")
	t.ok(b.basis.is_equal_approx(xf.basis), "the box turns with its body")
	t.near(b.origin.x, 10.0, 1e-5, "and stands over the body's ground point")


func test_a_body_height_comes_from_its_model_then_kind_then_mode() -> void:
	t.near(Solid.height_of({"hh": 3.2, "k": {"height": 1.0}, "mode": "car"}), 3.2, 1e-6, "the model's own height first")
	t.near(Solid.height_of({"k": {"height": 1.9}, "mode": "car"}), 1.9, 1e-6, "then the kind's")
	t.near(Solid.height_of({"k": {}, "mode": "two_wheeler"}), Solid.HEIGHT_BY_MODE.two_wheeler, 1e-6, "then the mode's")
	var fp := {"hl": 1.3, "hw": 0.6}
	var xf := Transform3D.IDENTITY
	_eq(Solid.parked_box(xf, fp, [1.4, 1.8, 2.7], "auto")[3], 1.8, "a parked model's box is as tall as the model")
	_eq(Solid.parked_box(xf, fp, [], "scooter")[3], Solid.STANDIN_H.scooter, "a stand-in's by its plot kind")
	_eq(Solid.parked_box(xf, fp, [], "scooter")[1], 1.3, "with the footprint's half length")


func test_a_traffic_box_follows_its_body_on_the_vehicles_layer_only() -> void:
	var root := Node3D.new()
	tree.root.add_child(root)
	var node := Node3D.new()
	root.add_child(node)
	Solid.attach(node, 1.95, 0.87, 1.5)
	var c: Dictionary = node.get_meta("solid")
	t.ok(not bool(c.in), "a new body's box is out of the space until it is put down")
	node.global_transform = Transform3D(Basis(Vector3.UP, 0.4), Vector3(3000, 50, -3000))
	Solid.put(node)
	await tree.physics_frame
	await tree.physics_frame
	var space := root.get_world_3d().direct_space_state
	_eq(_hits(space, Vector3(3000, 51, -3000), Solid.LAYER), 1, "the box is where its body stands, on the vehicles layer")
	_eq(_hits(space, Vector3(3000, 51, -3000), 1), 0, "the world rays (layer 1) never meet it")
	_eq(_hits(space, Vector3(3000, 51, -2996), Solid.LAYER), 0, "and nothing 4 m off its middle")
	var near := Solid.near(space, Vector3(3000, 51, -3000), 5.0, [])
	_eq(near.size(), 1, "the probe finds the one box")
	if near.size() == 1:
		t.ok(bool(near[0].moving), "as a moving (kinematic) body")
		t.near(float(near[0].half[2]), 1.95 - Solid.INSET_M, 1e-3, "with its half length")
	node.global_transform = Transform3D(Basis.IDENTITY, Vector3(3020, 50, -3000))
	Solid.put(node)
	await tree.physics_frame
	await tree.physics_frame
	_eq(_hits(space, Vector3(3020, 51, -3000), Solid.LAYER), 1, "it follows its body")
	Solid.put(node, true)
	await tree.physics_frame
	_eq(_hits(space, Vector3(3020, 51, -3000), Solid.LAYER), 0, "a body far from the player has no collider")
	Solid.put(node)
	await tree.physics_frame
	await tree.physics_frame
	_eq(_hits(space, Vector3(3020, 51, -3000), Solid.LAYER), 1, "and has it again when it comes near")
	Solid.off(node)
	await tree.physics_frame
	_eq(_hits(space, Vector3(3020, 51, -3000), Solid.LAYER), 0, "a shelved body leaves the space")
	node.free()
	t.ok(not (c.body as RID).is_valid(), "the box is freed with its node")
	root.free()


func test_a_tiles_parked_vehicles_are_one_body_with_a_box_each() -> void:
	var root := Node3D.new()
	tree.root.add_child(root)
	var space_rid := root.get_world_3d().space
	var boxes := [Solid.parked_box(Transform3D(Basis.IDENTITY, Vector3(1, 0, 1)), {"hl": 2.1, "hw": 0.8}, [1.7, 1.5, 4.2], "hatch"),
		Solid.parked_box(Transform3D(Basis(Vector3.UP, PI * 0.5), Vector3(1, 0, 8)), {"hl": 0.75, "hw": 0.22}, [], "scooter")]
	var s := Solid.parked_body(space_rid, boxes, Vector3(4000, 20, -4000))
	_eq(int(s.n), 2, "two boxes in one body")
	await tree.physics_frame
	await tree.physics_frame
	var space := root.get_world_3d().direct_space_state
	_eq(_hits(space, Vector3(4001, 21, -3999), Solid.LAYER), 1, "the car's box stands at the tile origin plus its spot")
	_eq(_hits(space, Vector3(4001, 20.6, -3992), Solid.LAYER), 1, "and the scooter's")
	_eq(_hits(space, Vector3(4001, 21, -3995.5), Solid.LAYER), 0, "with the gap between them clear")
	var near := Solid.near(space, Vector3(4001, 21, -3995), 8.0, [])
	_eq(near.size(), 2, "the probe finds both")
	for b: Dictionary in near:
		t.ok(not bool(b.moving), "parked boxes are static")
	Solid.free_parked(s)
	t.ok(s.is_empty(), "freed with the tile")
	_eq(Solid.parked_body(space_rid, [], Vector3.ZERO).size(), 0, "a tile with no parked vehicle makes no body")
	root.free()


## Bodies a 0.3 m sphere at `at` touches on `mask`.
static func _hits(space: PhysicsDirectSpaceState3D, at: Vector3, mask: int) -> int:
	var q := PhysicsShapeQueryParameters3D.new()
	var sp := SphereShape3D.new()
	sp.radius = 0.3
	q.shape = sp
	q.transform = Transform3D(Basis.IDENTITY, at)
	q.collision_mask = mask
	return space.intersect_shape(q, 8).size()


func _eq(got: Variant, want: Variant, msg: String) -> void:
	t.ok(got == want, "%s (got %s, want %s)" % [msg, str(got), str(want)])


## The headlamp pool of a moving vehicle (headlight_pool.gd): one more surface on the pool shader ahead of the front
## bumper, on the ground, narrower for a two-wheeler; cached per mesh.
func test_a_moving_vehicle_carries_its_headlamp_pool() -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 5
	var pk := VehicleSet.pick_model("proc_veh_dtc_bus", r)
	t.ok(not pk.is_empty(), "the procedural bus is a model")
	if pk.is_empty():
		return
	var base := VehicleSet.mesh(pk, "traffic")
	var lit := Pool.with_pool(base, 6.0, false)
	_eq(lit.get_surface_count(), base.get_surface_count() + 1, "one more surface than the body")
	var last := lit.get_surface_count() - 1
	_eq((lit.surface_get_material(last) as ShaderMaterial).shader, Pool.SHADER, "on the pool shader")
	var verts: PackedVector3Array = lit.surface_get_arrays(last)[Mesh.ARRAY_VERTEX]
	var zmax := -INF
	var zmin := INF
	var xmax := 0.0
	for v in verts:
		zmax = maxf(zmax, v.z)
		zmin = minf(zmin, v.z)
		xmax = maxf(xmax, absf(v.x))
		t.near(v.y, Pool.LIFT_M, 1e-5, "the pool lies on the ground")
	t.ok(zmax < -5.5 and zmax > -6.0, "it starts at the front bumper (-Z, %.2f)" % zmax)
	t.near(zmax - zmin, Pool.BEAM_M, 1e-4, "and reaches BEAM_M ahead")
	# (P2-164) the quad is a little wider than a lane: its soft skirt fades to nothing at the edge, the lit core is
	# about 0.6 of it
	t.ok(xmax <= 2.15, "a car's pool is about a lane wide (%.2f)" % xmax)
	var narrow := Pool.with_pool(base, 1.0, true)
	var nv: PackedVector3Array = narrow.surface_get_arrays(narrow.get_surface_count() - 1)[Mesh.ARRAY_VERTEX]
	var nx := 0.0
	for v in nv:
		nx = maxf(nx, absf(v.x))
	t.ok(nx < xmax, "a two-wheeler's is narrower")
	t.ok(Pool.with_pool(base, 6.0, false) == lit, "cached per mesh")
	_eq(VehicleSet.mesh(pk, "traffic").get_surface_count(), base.get_surface_count(), "the shared painted mesh is left as it was")

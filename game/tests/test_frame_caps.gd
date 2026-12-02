## Work that must fit a frame while driving (P2-531): the street lamps placed in slices give the same lamps as placed at
## once (game/render/street_lamp_place.gd begin, advance, finish; a rebuild at once cost 18 to 33 ms at 140 km/h), and
## the streaming step gives its attach queue only what the reads and the plan left of its frame budget
## (game/world/streaming/stream_core.gd FRAME_MS).
extends RefCounted

const Place := preload("res://render/street_lamp_place.gd")
const WorldStream := preload("res://world/world_stream.gd")
const StreamCore := preload("res://world/streaming/stream_core.gd")
const TEST_TILES := "res://world/test_tiles/"
## The corner the four ITO tiles of the test block share (test_streaming.gd).
const ITO := Vector3(2250.0, 206.0, -1250.0)

var t
var tree: SceneTree


func _city() -> Node3D:
	var city: Node3D = WorldStream.new()
	if not city.setup(TEST_TILES, false):
		city.free()
		return null
	city.core.threaded = false
	city.core.set_process(false)
	tree.root.add_child(city)
	return city


func _until_ready(core: Node) -> void:
	for i in 4000:
		core.step()
		if core.ring_ready() and core.queue.pending() == 0 and core.info().queue.reading == 0 and core.info().queue.waiting == 0:
			return


func test_lamps_placed_in_slices_match_lamps_placed_at_once() -> void:
	var city := _city()
	t.ok(city != null, "the test block opens")
	if city == null:
		return
	var core: Node = city.core
	core.warp(ITO)
	_until_ready(core)
	await tree.physics_frame
	await tree.physics_frame
	var space := tree.root.get_world_3d().direct_space_state
	var boxes := Place.old_boxes(city)
	var at_once := Place.place(city, space, ITO, boxes, {})
	var job := Place.begin(city, ITO, boxes, {})
	var slices := 1
	while not Place.advance(job, space, 1):
		slices += 1
	var sliced := Place.finish(job, space)
	t.ok((at_once.feet as Array).size() > 10, "the ITO block has street lamps to place (%d)" % (at_once.feet as Array).size())
	t.ok(slices > 5, "a 1 usec budget takes many slices (%d)" % slices)
	t.ok(str(sliced.feet) == str(at_once.feet) and str(sliced.walls) == str(at_once.walls) and int(sliced.fixedFrom) == int(at_once.fixedFrom), "the same lamps in slices as at once (%d poles, %d wall lamps)" % [(sliced.feet as Array).size(), (sliced.walls as Array).size()])
	# the streaming step: a busy queue gets what is left of FRAME_MS, never under QUEUE_MIN_MS
	core.step()
	var b: float = core.queue.budget_ms
	t.ok(b <= StreamCore.FRAME_MS and b >= StreamCore.QUEUE_MIN_MS, "the attach queue's cap is inside the step's frame budget (%.3f ms)" % b)
	core.unload_all()
	city.free()


## P2-517: the lamp rig names its zone's heads again on every placement; the trees are trimmed again only in the cells
## whose heads within reach changed (game/world/systems/vegetation.gd _trim_part, reach_of). Trimming every tree of
## every tile against every head cost 32 to 49 ms in one frame at PD-01. The result is the same as trimming all.
func test_tree_trim_only_where_the_heads_changed() -> void:
	var Veg: GDScript = load("res://world/systems/vegetation.gd")
	var PlantMeshes: GDScript = load("res://world/vegetation/plant_meshes.gd")
	var holder := Node3D.new()
	var veg: RefCounted = Veg.new(holder)
	var ext: Vector3 = Veg.crown_extent(PlantMeshes.tree(ShaderMaterial.new()))
	veg.crowns = [ext] as Array[Vector3]
	# two cells of trees 200 m apart, each a row of 12 trees 12 m tall along x, 4 m apart
	var parts: Array = []
	for cell in 2:
		var buf := PackedFloat32Array()
		for i in 12:
			var o := Vector3(cell * 200.0 + i * 4.0, 0.0, 0.0)
			buf.append_array(PackedFloat32Array([1, 0, 0, o.x, 0, 1, 0, o.y, 0, 0, 1, o.z, 0.3, 0.4, 0.2, 0.5, 1.0, 0.95, 0.5, 0.0]))
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = true
		mm.use_custom_data = true
		mm.instance_count = 12
		mm.buffer = buf
		parts.append({"origin": Vector3.ZERO, "groups": [{"mm": mm, "slot": 0, "cell": cell, "build": 0, "orig": buf}]})
	veg._parts = parts
	var r: Rect2 = Veg.reach_of(parts[0].groups[0].orig)
	t.ok(r.has_point(Vector2(-15.0, 0.0)) and not r.has_point(Vector2(-17.0, 0.0)), "a cell's reach is its trees' box grown by CLEAR_NEAR_M (%s)" % [r])
	# heads 9.5 m up among the first cell's trees
	var a := PackedVector3Array([Vector3(10.0, 9.5, 1.0), Vector3(30.0, 9.5, -1.0)])
	veg.set_clear(a)
	var g0: Dictionary = parts[0].groups[0]
	var g1: Dictionary = parts[1].groups[0]
	t.ok((g0.near as PackedVector3Array).size() == 2 and (g1.near as PackedVector3Array).is_empty(), "each cell keeps only the heads in its reach (%d, %d)" % [(g0.near as PackedVector3Array).size(), (g1.near as PackedVector3Array).size()])
	var buf0: PackedFloat32Array = (g0.mm as MultiMesh).buffer
	t.ok(buf0 == (Veg.trim_buffer(g0.orig, a, ext).buf as PackedFloat32Array) and buf0 != (g0.orig as PackedFloat32Array), "the first cell is trimmed as trim_buffer trims it with every head")
	var cut := int(veg.trimmed)
	# a head added by the second cell: the first cell's heads in reach did not change, it is passed by
	var b := PackedVector3Array([a[0], a[1], Vector3(208.0, 9.5, 0.5)])
	g0.mm = MultiMesh.new()
	veg.set_clear(b)
	t.ok((g0.mm as MultiMesh).buffer.is_empty(), "the first cell is not trimmed again when its heads did not change")
	t.ok((g1.mm as MultiMesh).buffer == (Veg.trim_buffer(g1.orig, b, ext).buf as PackedFloat32Array), "the second cell is trimmed for its new head")
	t.ok(int(veg.trimmed) > cut, "the count of trimmed trees keeps the skipped cell's (%d, was %d)" % [veg.trimmed, cut])
	holder.free()


## P2-540: a traffic body of a delivered model shares the model's mesh (no copy read back from the GPU) with its paint
## as surface overrides and the headlamp pool as a child; the kinds whose first body costs a frame (stand-in shapes,
## procedural models) are named, and warming one puts its body on the shelf without using up an agent id.
func test_traffic_bodies_share_meshes_and_warm_costly_kinds() -> void:
	var Bodies: GDScript = load("res://ai/traffic_bodies.gd")
	var Pool: GDScript = load("res://vehicles/headlight_pool.gd")
	t.ok(Bodies.costly("cycle_rick") and Bodies.costly("erick") and Bodies.costly("bus"), "stand-in shapes and the procedural bus are costly")
	t.ok(not Bodies.costly("auto") and not Bodies.costly("car"), "delivered model kinds are not")
	var a := {"id": 3, "k": Bodies.kind("bus"), "hl": 6.0, "hw": 1.3}
	var mesh: Mesh = Bodies.mesh_for(a, 7, "", false, {})
	t.ok(mesh != null and a.get("mats") is Array and (a.mats as Array).size() == mesh.get_surface_count(), "one paint material a surface (%d)" % mesh.get_surface_count())
	var b := {"id": 4, "k": Bodies.kind("bus"), "hl": 6.0, "hw": 1.3}
	t.ok(Bodies.mesh_for(b, 7, "", false, {}) == mesh, "every body of the model shares its mesh")
	var m := MeshInstance3D.new()
	m.mesh = mesh
	Bodies.dress(m, a)
	var pool := m.get_node_or_null("pool") as MeshInstance3D
	t.ok(pool != null and (pool.mesh as ArrayMesh).surface_get_material(0).shader == Pool.SHADER, "the pool is a child on the pool shader")
	t.ok(pool != null and pool.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_OFF and not m.visible, "it casts no shadow; the body starts hidden")
	t.ok(m.get_surface_override_material(0) != null, "the paint is set on the node")
	t.ok(not a.has("mats") and not a.has("pool"), "the agent keeps no dressing")
	t.ok(Pool.quad(6.0, false) == Pool.quad(6.0, false), "the pool quad is cached per size")
	m.free()
	var fake := _ShelfStub.new()
	var warmed: Variant = Bodies.get("_early")
	if warmed is Dictionary:
		(warmed as Dictionary).erase("cycle_rick")
	t.ok(Bodies.warm(fake, "cycle_rick") and fake.spared == ["cycle_rick"] and fake._next_id == 10, "a costly kind's first body goes on the shelf, the agent id given back")
	t.ok(not Bodies.warm(fake, "cycle_rick") and not Bodies.warm(fake, "auto"), "once a game, and never for a cheap kind")
	fake.free()


class _ShelfStub extends Node:
	var _next_id := 10
	var spared: Array[String] = []

	func spare(id: String) -> void:
		spared.append(id)
		_next_id += 1


## P2-540: the crowd's bodies made one a call (setup_begin, add_next) are the bodies setup() makes at once, and the
## animals' kinds one a call likewise.
func test_crowd_bodies_and_animals_made_a_part_a_call() -> void:
	var Crowd: GDScript = load("res://characters/crowd/crowd_bodies.gd")
	var Animals: GDScript = load("res://ai/street_animals.gd")
	var box := AABB(Vector3(-50, -10, -50), Vector3(100, 40, 100))
	var all: Node3D = Crowd.new()
	tree.root.add_child(all)
	t.ok(all.setup(16, box), "setup makes every body")
	var parts: Node3D = Crowd.new()
	tree.root.add_child(parts)
	t.ok(parts.setup_begin(16, box) and parts.pending() == (all.body_ids as Array).size() and (parts.body_ids as Array).is_empty(), "begin makes no body yet (%d pending)" % parts.pending())
	var calls := 0
	# (P2-777) a guard, not a count: the street loads 45 rows since the swap and the women's kurta rows
	while parts.pending() > 0 and calls < 200:
		t.ok(parts.next_ready() and parts.add_next(), "a body a call")
		calls += 1
	t.ok(parts.body_ids == all.body_ids and parts.capacity == 16, "the same bodies (%s)" % [parts.body_ids])
	var other := AABB(Vector3(1000, 0, 1000), Vector3(10, 10, 10))
	parts.set_bounds(other)
	t.ok((parts.get_child(0) as GeometryInstance3D).custom_aabb == other, "a zone's box is set on every level")
	var an: Node3D = Animals.new()
	tree.root.add_child(an)
	var n := 0
	while not an.setup_next(null, box) and n < 10:
		n += 1
	t.ok(an.get_child_count() == Animals.KINDS.size() and n == Animals.KINDS.size() - 1, "one animal kind a call (%d nodes)" % an.get_child_count())
	an.set_bounds(other)
	t.ok((an.get_child(0) as GeometryInstance3D).custom_aabb == other, "the animals take the zone's box too")
	for x: Node in [all, parts, an]:
		x.free()

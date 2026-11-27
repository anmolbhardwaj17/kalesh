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

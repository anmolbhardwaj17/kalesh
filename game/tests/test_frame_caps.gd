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

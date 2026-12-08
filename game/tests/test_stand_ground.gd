## Rule stand_ground (P2-1035, game/world/systems/stand_ground.gd): a staged vehicle stands on the ground or a deck,
## never on a toll booth or a roof. The top surface under the sky (the old teleport) is the booth's roof; the rule moves
## the vehicle to the nearest clear column on the ground, keeps a kerb and a deck as asked, and keeps the top when
## nothing within the rings is clear. The game check is scenario stand_ground (the six edge places of the map).
extends RefCounted

const Stand := preload("res://world/systems/stand_ground.gd")

var t: RefCounted
var tree: SceneTree


func _box(root: Node3D, size: Vector3, centre: Vector3) -> void:
	var body := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = size
	shape.shape = box
	body.add_child(shape)
	body.position = centre
	root.add_child(body)


## A world at x 5000 (out of every other test's way): ground with its top at y 100 and the given boxes on it.
func _world(boxes: Array) -> Node3D:
	var root := Node3D.new()
	tree.root.add_child(root)
	_box(root, Vector3(200, 2, 200), Vector3(5000, 99, 0))
	for b: Array in boxes:
		_box(root, b[0], Vector3(5000, 100, 0) + (b[1] as Vector3))
	return root


func _settle() -> void:
	await tree.physics_frame
	await tree.physics_frame


func test_a_vehicle_asked_onto_a_toll_booth_stands_on_the_ground_beside_it() -> void:
	# a booth row: booths 2 m wide and 3 m tall every 6 m across the road (along x), the lanes between them
	var boxes := []
	for i in range(-3, 4):
		boxes.append([Vector3(2, 3, 2), Vector3(6.0 * i, 1.5, 0)])
	var root := _world(boxes)
	await _settle()
	var space := root.get_world_3d().direct_space_state
	var top := Stand.column(space, 5000, 0, 200, 50, Callable())
	t.near(float(top.y), 103.0, 0.01, "the top surface under the sky is the booth's roof (where the old teleport stood the auto)")
	t.ok(not bool(top.stand) and float(top.under) > 2.9, "and it is raised: the ground is %.2f m under it" % float(top.under))
	var st := Stand.find(space, 5000, 0, 200, 50, Callable(), 0.0)
	t.ok(st.hit and bool(st.raised), "the asked point was raised")
	t.near(float(st.y), 100.0, 0.01, "the vehicle stands on the ground")
	t.ok(float(st.moved) > 0.0 and float(st.moved) <= 6.0, "beside the booth, %.1f m off the asked point" % float(st.moved))
	t.ok(Stand.clear(space, Vector3(float(st.x), float(st.y), float(st.z)), 0.0), "and its box meets no booth")
	t.ok(absf(float(st.x) - 5000.0) >= 1.0 + Stand.VEHICLE_HALF.x - 0.01 or absf(float(st.z)) >= 1.0 + Stand.VEHICLE_HALF.z - 0.01,
		"its box is out of the booth's footprint (%.2f, %.2f)" % [float(st.x) - 5000.0, float(st.z)])
	root.queue_free()


func test_a_vehicle_asked_onto_a_roof_stands_on_the_road_by_the_house() -> void:
	var root := _world([[Vector3(10, 6, 10), Vector3(0, 3, 0)]])
	await _settle()
	var space := root.get_world_3d().direct_space_state
	var st := Stand.find(space, 5000, 0, 200, 50, Callable(), 0.0)
	t.near(float(st.y), 100.0, 0.01, "off the 6 m roof onto the ground")
	t.ok(float(st.moved) >= 5.0 and float(st.moved) <= 8.0, "on the nearest ring past the house (%.1f m)" % float(st.moved))
	root.queue_free()


func test_a_kerb_and_a_deck_stay_as_asked() -> void:
	# a kerb 0.15 m high, and a deck 6 m up (a flyover slab) whose lane the callable knows
	var root := _world([[Vector3(4, 0.15, 4), Vector3(-30, 0.075, 0)], [Vector3(20, 0.5, 8), Vector3(30, 5.75, 0)]])
	await _settle()
	var space := root.get_world_3d().direct_space_state
	var kerb := Stand.find(space, 4970, 0, 200, 50, Callable(), 0.0)
	t.ok(float(kerb.moved) == 0.0 and absf(float(kerb.y) - 100.15) < 0.01 and not bool(kerb.raised), "a kerb is ground: kept as asked (%s)" % [kerb])
	var lane := func(_x: float, y: float, _z: float) -> bool: return absf(y - 106.0) < Stand.DECK_DY_M
	var deck := Stand.find(space, 5030, 0, 200, 50, lane, 0.0)
	t.ok(float(deck.moved) == 0.0 and absf(float(deck.y) - 106.0) < 0.01 and bool(deck.deck), "a deck with a lane on it is kept as asked (%s)" % [deck])
	var bare := Stand.find(space, 5030, 0, 200, 50, Callable(), 0.0)
	t.ok(absf(float(bare.y) - 100.0) < 0.01 and float(bare.moved) > 0.0, "the same slab with no lane is a roof: off it (%s)" % [bare])
	root.queue_free()


func test_a_roof_with_nothing_clear_in_reach_keeps_its_top() -> void:
	var root := _world([[Vector3(90, 4, 90), Vector3(0, 2, 0)]])
	await _settle()
	var space := root.get_world_3d().direct_space_state
	var st := Stand.find(space, 5000, 0, 200, 50, Callable(), 0.0)
	t.ok(bool(st.raised) and float(st.moved) == 0.0 and absf(float(st.y) - 104.0) < 0.01, "no clear column within %d m: the top as before (%s)" % [int(Stand.RINGS[-1]), st])
	var none := Stand.find(space, 9000, 0, 200, 50, Callable(), 0.0)
	t.ok(not bool(none.hit), "nothing under the point: no hit")
	root.queue_free()

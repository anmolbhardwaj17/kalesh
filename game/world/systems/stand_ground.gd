## Rule stand_ground (P2-1035): a staged vehicle stands on the ground or a deck, never on a toll booth, a roof, a wall
## or a prop top. The debug teleport (world_stream.gd teleport, also fly_drop's) took the top surface under the sky as
## the ground, so at the toll plazas the player's auto stood on a booth roof (exit_x1, exit_x3) and at edge_east_bund
## on a building roof.
## A column (x, z) is standable when its top surface (the first world collider, layer 1, under `top`) has no other
## surface within STEP_M under it (the ground, a road, a kerb), or is a deck: a lane piece within DECK_REACH_M in plan
## and DECK_DY_M of its height (a flyover, a raised carriageway). Any other top is raised (a booth or a roof). A raised
## asked point moves to the nearest standable column on the rings round it whose vehicle box (VEHICLE_HALF, lifted
## LIFT_M off the ground, turned to the heading) meets no world collider: the next toll lane, the road by the house.
## A standable asked point is kept as asked (no clearance test: staging stays where the script put it). Pure physics
## queries; no node.
extends RefCounted

## A top more than this over the surface under it is raised (kerbs and steps are under it, a booth or a wall top over).
const STEP_M := 0.4
## A raised top is a deck when a lane piece passes this near in plan within DECK_DY_M of its height.
const DECK_REACH_M := 8.0
const DECK_DY_M := 0.6
## The half box a vehicle needs (a car's 1.8 by 4.5 m with a margin), lifted off the ground over kerbs and slopes.
const VEHICLE_HALF := Vector3(1.0, 0.75, 2.35)
const LIFT_M := 0.35
## The rings searched round a raised asked point (metres) and the directions on each.
const RINGS: Array[float] = [3.0, 4.5, 6.0, 8.0, 10.0, 13.0, 16.0, 20.0, 25.0, 30.0]
const DIRS := 16
const WORLD_MASK := 1


## The rule in the streamed city (world_stream.gd teleport): the ray's span of ground_at (from `from_y`, NAN: from
## over everything) and the decks of its lane graph.
static func at(stream: Node, x: float, z: float, from_y: float, heading: float) -> Dictionary:
	var key: Vector2i = stream.tile_key(x, z)
	var base: float = stream.index.tiles[key].origin.y if stream.index.has(key) else 0.0
	var top := base + float(stream.RAY_UP) if is_nan(from_y) else from_y
	var lanes: Variant = stream.lanes
	var deck := func(px: float, py: float, pz: float) -> bool:
		return lanes != null and not (lanes.closest(px, py, pz, DECK_REACH_M, Callable(), DECK_DY_M) as Dictionary).is_empty()
	var out := find((stream as Node3D).get_world_3d().direct_space_state, x, z, top, base - float(stream.RAY_DOWN), deck, 0.0 if is_nan(heading) else heading)
	if bool(out.get("raised", false)) and lanes != null:
		# what the check saw: the nearest lane piece to the asked top in plan, at any height ([d, dy, layer] or [])
		var c: Dictionary = lanes.closest(x, float(out.top), z, 30.0)
		out["lane"] = [] if c.is_empty() else [snappedf(float(c.d), 0.1), snappedf(float((c.pos as Vector3).y) - float(out.top), 0.01), int((lanes.piece(str(c.id)) as Dictionary).get("layer", -1))]
	return out


## Where a vehicle stands for an asked (x, z): {hit, x, z, y, moved (metres from the asked point), raised (the asked
## top was raised), deck}. `top`/`bottom`: the ray's span. `is_deck(x, y, z) -> bool` says a lane piece carries that
## height there (an invalid Callable: no decks). `heading`: compass radians (0 north) of the vehicle box. hit false when
## nothing is under the asked point; a raised point with no clear column within the rings keeps its top (moved 0).
static func find(space: PhysicsDirectSpaceState3D, x: float, z: float, top: float, bottom: float, is_deck: Callable, heading := 0.0) -> Dictionary:
	var c := column(space, x, z, top, bottom, is_deck)
	if not c.hit:
		return {"hit": false, "x": x, "z": z, "y": 0.0, "moved": 0.0, "raised": false, "deck": false}
	if c.stand:
		return {"hit": true, "x": x, "z": z, "y": c.y, "moved": 0.0, "raised": false, "deck": c.deck, "top": c.y}
	for r: float in RINGS:
		for i in DIRS:
			var a := TAU * float(i) / float(DIRS)
			var px := x + sin(a) * r
			var pz := z - cos(a) * r
			var q := column(space, px, pz, top, bottom, is_deck)
			if q.hit and q.stand and clear(space, Vector3(px, q.y, pz), heading):
				return {"hit": true, "x": px, "z": pz, "y": q.y, "moved": r, "raised": true, "deck": q.deck, "top": c.y, "under": c.under}
	return {"hit": true, "x": x, "z": z, "y": c.y, "moved": 0.0, "raised": true, "deck": false, "top": c.y, "under": c.under}


## One column: {hit, y (its top), stand (ground or deck), deck, under (metres to the next surface under the top, -1:
## none)}.
static func column(space: PhysicsDirectSpaceState3D, x: float, z: float, top: float, bottom: float, is_deck: Callable) -> Dictionary:
	var h1 := _down(space, x, z, top, bottom)
	if h1.is_empty():
		return {"hit": false, "y": 0.0, "stand": false, "deck": false, "under": -1.0}
	var y1: float = (h1.position as Vector3).y
	var h2 := _down(space, x, z, y1 - 0.05, bottom)
	var under := -1.0 if h2.is_empty() else y1 - float((h2.position as Vector3).y)
	if under < 0.0 or under <= STEP_M:
		return {"hit": true, "y": y1, "stand": true, "deck": false, "under": under}
	var deck := is_deck.is_valid() and bool(is_deck.call(x, y1, z))
	return {"hit": true, "y": y1, "stand": deck, "deck": deck, "under": under}


## True when the vehicle box standing at `foot` (lifted LIFT_M, turned to `heading`) meets no world collider.
static func clear(space: PhysicsDirectSpaceState3D, foot: Vector3, heading: float) -> bool:
	var box := BoxShape3D.new()
	box.size = VEHICLE_HALF * 2.0
	var q := PhysicsShapeQueryParameters3D.new()
	q.shape = box
	q.collision_mask = WORLD_MASK
	q.transform = Transform3D(Basis(Vector3.UP, -heading), foot + Vector3(0.0, LIFT_M + VEHICLE_HALF.y, 0.0))
	return space.intersect_shape(q, 1).is_empty()


static func _down(space: PhysicsDirectSpaceState3D, x: float, z: float, top: float, bottom: float) -> Dictionary:
	if top <= bottom:
		return {}
	return space.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(x, top, z), Vector3(x, bottom, z), WORLD_MASK))

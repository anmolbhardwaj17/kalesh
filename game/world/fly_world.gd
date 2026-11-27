## The streamed city's side of fly mode that needs no streaming (P2-183, P2-200; split out of world_stream.gd by
## P2-627 to keep it under the module limit): the place list (the grey test's own list, else fly_places.json plus the
## spawn pins inside the tile folder), the place name for the corner readout and the lane a drop lands on.
## world_stream.gd keeps the duck typed `fly_*` interface fly mode calls and asks this for these parts.
extends RefCounted

const WorldFrame := preload("res://geo/world_frame.gd")
const FlyPlaces := preload("res://world/fly_places.gd")
const LaneRouter := preload("res://ai/lane_router.gd")
const Lanes := preload("res://world/systems/lanes.gd")
const GREY_PLACES := "res://data/grey_fly_places.json"

var _places := {}
var _landmarks := []


## {places: [{id, name, kind, x, z, heading, height}], outside: [names]}, made once and kept.
func places(index: RefCounted, frame: RefCounted, grey: bool) -> Dictionary:
	if _places.is_empty() and grey:
		# P2-200: the grey test's own list (x z world points from the final road map), no spawn pins
		var inside_grey := func(x: float, z: float) -> bool: return index.has(WorldFrame.tile_of(x, z))
		_places = FlyPlaces.resolve(FlyPlaces.load_file(GREY_PLACES), {}, Callable(), inside_grey)
	if _places.is_empty():
		var to_world := func(lat: float, lon: float) -> Dictionary: return frame.geo_to_world(lat, lon)
		var inside := func(x: float, z: float) -> bool: return index.has(WorldFrame.tile_of(x, z))
		_places = FlyPlaces.for_frame(to_world, inside)
	return _places


func name_at(index: RefCounted, frame: RefCounted, grey: bool, x: float, z: float) -> String:
	if _landmarks.is_empty():
		for lm: Dictionary in index.landmarks:
			var pos: Variant = lm.get("pos")
			if pos is Array and (pos as Array).size() == 3:
				_landmarks.append({"name": str(lm.get("name", lm.get("id", ""))), "x": float(pos[0]), "z": float(pos[2])})
	return FlyPlaces.name_at(x, z, places(index, frame, grey).places, _landmarks)


## The drop's lane: a lane at grade the player's mode may use (an auto is not dropped on a car-free street), else any
## lane at grade, within 60, 150 or 400 m of (x, z). `lanes.closest`'s result, or {} when none is that near.
static func drop_lane(lanes: RefCounted, player: Node3D, x: float, z: float) -> Dictionary:
	var mode := LaneRouter.mode_of_player(player)
	var at_grade := func(p: Dictionary) -> bool: return int(p.layer) == 0 and str(p.kind) == "lane" and (p.pts as PackedVector3Array).size() >= 2
	var allowed := func(p: Dictionary) -> bool:
		return at_grade.call(p) and (LaneRouter.walkable(p) if mode == "foot" else mode in (p.get("modes", Lanes.ALL_MODES) as Array))
	for accept: Callable in [allowed, at_grade]:
		for reach: float in [60.0, 150.0, 400.0]:
			var c: Dictionary = lanes.closest(x, 0.0, z, reach, accept)
			if not c.is_empty():
				return c
	return {}

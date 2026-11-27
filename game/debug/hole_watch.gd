## The hole watch of the streamed world (P2-200, stream('holes') in docs/GAME_HOOKS.md): every drawn frame, a ray
## straight down at the point the streaming follows (the player's vehicle, or fly mode's focus) and, while flying, at
## the fly camera, checks that the tile under each point is live (drawn) and that the ray meets a collider. A point
## outside the tile set is counted apart (nothing is ever drawn there). It reads the game and moves nothing.
extends Node

const WorldFrame := preload("res://geo/world_frame.gd")
## Misses kept with their place and time.
const KEEP := 30

var on := false
var samples := 0
var undrawn := 0
var no_collider := 0
var outside := 0
## Points outside `inside` (a polygon of world x z, the map edge; empty: no polygon): the ground ends past the edge, so
## a ray there may meet nothing. Counted apart, never a hole.
var outside_edge := 0
var inside := PackedVector2Array()
## Frames where a tile of the 3 x 3 block round a point is in the set but not live (a hole the camera may see).
var ring_gaps := 0
var misses: Array[Dictionary] = []
var _t0 := 0.0


func start(edge := PackedVector2Array()) -> void:
	inside = edge
	outside_edge = 0
	samples = 0
	undrawn = 0
	no_collider = 0
	outside = 0
	ring_gaps = 0
	misses.clear()
	_t0 = get_node("/root/SimClock").t
	on = true


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	RenderingServer.frame_post_draw.connect(_after_draw)


func _exit_tree() -> void:
	if RenderingServer.frame_post_draw.is_connected(_after_draw):
		RenderingServer.frame_post_draw.disconnect(_after_draw)


func _after_draw() -> void:
	if not on:
		return
	var city := get_tree().get_first_node_in_group("world_stream")
	if city == null or not city.booted:
		return
	var pts: Array[Dictionary] = []
	var target: Variant = city.core.target
	if is_instance_valid(target) and target is Node3D:
		pts.append({"what": "follow", "at": (target as Node3D).global_position})
	var fly := get_node_or_null("/root/FlyMode")
	if fly != null and bool(fly.on) and fly.camera != null and is_instance_valid(fly.camera):
		pts.append({"what": "camera", "at": fly.camera.global_position})
	var gap := false
	for p: Dictionary in pts:
		var at: Vector3 = p.at
		samples += 1
		var key: Vector2i = WorldFrame.tile_of(at.x, at.z)
		if not city.index.has(key):
			outside += 1
			continue
		if inside.size() >= 3 and not Geometry2D.is_point_in_polygon(Vector2(at.x, at.z), inside):
			outside_edge += 1
			continue
		var drawn: bool = city.core.is_live(key)
		var hit: bool = city.ground_at(at.x, at.z, NAN, true).hit
		if not drawn:
			undrawn += 1
		if not hit:
			no_collider += 1
		if (not drawn or not hit) and misses.size() < KEEP:
			misses.append({"t": snappedf(get_node("/root/SimClock").t - _t0, 0.01), "what": p.what, "x": snappedf(at.x, 0.1),
				"z": snappedf(at.z, 0.1), "tile": WorldFrame.tile_id(key), "drawn": drawn, "collider": hit})
		for dz in range(-1, 2):
			for dx in range(-1, 2):
				var n := key + Vector2i(dx, dz)
				if city.index.has(n) and not city.core.is_live(n):
					gap = true
	if gap:
		ring_gaps += 1


func stats() -> Dictionary:
	return {"on": on, "samples": samples, "undrawn": undrawn, "noCollider": no_collider, "outside": outside, "outsideEdge": outside_edge,
		"ringGapFrames": ring_gaps, "holes": undrawn + no_collider, "misses": misses}

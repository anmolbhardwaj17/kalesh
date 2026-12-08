## The mission core's view of the play scene (P2-1065 minimum; GP-3 grows it: mission vehicles at pins, actors, areas).
## Read only on the world: the player node (group "player": the vehicle driven or the character on foot), PlayerMode
## (group "player_mode") for the mode and the vehicle, and the world frame (group "world_stream") for block metres:
## world = block metres + frame.offsets[block] (TECH.md "World layout"); block "" is plain world metres (the course).
## The adapter interface is in mission_core.gd. restore() puts the player's vehicle back at its snapshot pose with its
## health: the game's own retry, not a script write.
extends RefCounted

var tree: SceneTree


func _init(t: SceneTree) -> void:
	tree = t


func player() -> Node3D:
	return tree.get_first_node_in_group("player") as Node3D


func player_pos() -> Vector3:
	var p := player()
	if p == null:
		return Vector3(INF, 0.0, INF)
	return p.foot_position() if p.has_method("foot_position") else p.global_position


## A place {block, x, z} in world metres; null when the block is not in the loaded frame.
func to_world(place: Dictionary) -> Variant:
	var b := str(place.get("block", ""))
	var x := float(place.get("x", 0.0))
	var z := float(place.get("z", 0.0))
	if b == "":
		return Vector2(x, z)
	var world := tree.get_first_node_in_group("world_stream")
	var frame: RefCounted = world.get("frame") if world != null else null
	if frame == null or not (frame.offsets as Dictionary).has(b):
		return null
	var o: Array = frame.offsets[b]
	return Vector2(x + float(o[0]), z + float(o[1]))


func distance_to(place: Dictionary) -> float:
	var w: Variant = to_world(place)
	if w == null:
		return INF
	var p := player_pos()
	return Vector2(p.x, p.z).distance_to(w)


func speed() -> float:
	var p := player()
	if p == null:
		return 0.0
	if "speed" in p:
		return absf(float(p.speed))
	if p is CharacterBody3D:
		return (p as CharacterBody3D).velocity.length()
	return 0.0


func mode() -> String:
	var pm := tree.get_first_node_in_group("player_mode")
	if pm != null:
		return str(pm.get("mode"))
	return "vehicle" if player() != null and player().has_method("foot_position") else "foot"


func vehicle() -> Node3D:
	var pm := tree.get_first_node_in_group("player_mode")
	var v: Node = pm.get("vehicle") if pm != null else null
	if v == null and player() != null and player().has_method("foot_position"):
		v = player()
	return v as Node3D


func vehicle_health() -> float:
	var v := vehicle()
	if v == null or not ("health" in v):
		return -1.0
	return maxf(0.0, float(v.get("health")))


## Actor objectives (board, drop_off, escape, lose, talk) come with their actors in GP-3 and later: not done yet.
func check(_kind: String, _o: Dictionary) -> bool:
	return false


## Fail conditions beyond the timer and a wreck (left_area, ...) come with GP-3: none holds yet.
func failing(_when: String, _o: Dictionary) -> bool:
	return false


func snapshot() -> Dictionary:
	var v := vehicle()
	var s := {"health": vehicle_health()}
	if v != null:
		s["xform"] = v.global_transform
	return s


func restore(s: Dictionary) -> void:
	var v := vehicle()
	if v == null:
		return
	if s.has("xform"):
		v.global_transform = s.xform
		if v is RigidBody3D:
			(v as RigidBody3D).linear_velocity = Vector3.ZERO
			(v as RigidBody3D).angular_velocity = Vector3.ZERO
	if float(s.get("health", -1.0)) >= 0.0 and "health" in v:
		v.set("health", float(s.health))

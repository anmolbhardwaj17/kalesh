## The mission core's view of the play scene (P2-1065 minimum, P2-1066 GP-3). Read only on the world: the player node
## (group "player": the vehicle driven or the character on foot), PlayerMode (group "player_mode") for the mode, the
## character and the vehicle, and the world frame (group "world_stream", game/geo/world_frame.gd) for block metres:
## world = block metres + frame.offsets[block] (TECH.md "World layout"); block "" is plain world metres (the course).
## The adapter interface is in mission_core.gd.
##
## Mission actors (P2-1066): the vehicles a mission names in `actors` are spawned at their places when it starts
## (spawn_actors), kept in the snapshot of each checkpoint and removed when it ends (clear_actors). P2-1077: an actor
## with `from` spawns when that objective begins (begin_objective), and a retry to a checkpoint from before it takes it
## away again; an actor `at` {rel: player, back, side, h} stands that far behind and to the right of the player as it
## spawns, facing the player's heading plus h. Every node the
## mission makes joins the group "mission_owned", so a retry can be shown to leave the node count equal.
##
## snapshot() and restore() are the game's own retry, not a script write: restore() puts the player back as the
## checkpoint had them (seated in their vehicle or on foot at their spot), the player's vehicle at its pose with its
## health, and every actor at its pose with its health (respawned when it was destroyed), without touching the tiles.
## P2-1169: fighter actors ({kind: fighter, fighter: thug | officer | suspect}), the fight objectives (fight, catch,
## arrest, lose_wanted) and fails (player_down, busted, civilian_killed, actor_away_on_foot) go to the fight part
## (missions/actors/fight_actors.gd, rules in missions/fight_kinds.gd); its snapshot rides in each checkpoint (the
## player's health, the fighters, the wanted level).
extends RefCounted

const Vehicle := preload("res://vehicles/vehicle.gd")
const SpawnPins := preload("res://world/spawn_pins.gd")
const PassengerModel := preload("res://missions/actors/passenger_model.gd")
## The passenger group node loads with the first group (it preloads the crowd body code: kept off the boot).
const PASSENGER := "res://missions/actors/passenger.gd"
const PASSENGER_DATA := "res://data/passengers.json"
## The chaser node loads with the first chaser (P2-1075).
const CHASER := "res://missions/actors/chaser.gd"
## P2-1143: a tail is done with the player within this of the fleeing car at its place; no rolling checkpoint is taken
## while the car is more than TAIL_SAFE_M ahead.
const TAIL_DONE_M := 60.0
const TAIL_SAFE_M := 150.0
const OWNED := "mission_owned"
const FightActors := preload("res://missions/actors/fight_actors.gd")
const FightKinds := preload("res://missions/fight_kinds.gd")

var tree: SceneTree
## Actor id -> vehicle node (the live ones; a freed one is respawned by restore()).
var actors: Dictionary = {}
## Actor id -> its data entry.
var _actor_data: Dictionary = {}


var fight: FightActors
## The fails the core checks this tick (step_fails).
var _fails: Array = []


func _init(t: SceneTree) -> void:
	tree = t
	fight = FightActors.new(t)


## P2-1169: one step of the fight part before the core checks the fails (the core calls it each running tick).
func step_fails(dt: float, _o: Dictionary, fails: Array) -> void:
	fight.step(dt, fails, player_pos(), mode())
	_fails = fails


func player() -> Node3D:
	return tree.get_first_node_in_group("player") as Node3D


func player_mode() -> Node:
	return tree.get_first_node_in_group("player_mode")


func player_pos() -> Vector3:
	var p := player()
	if p == null:
		return Vector3(INF, 0.0, INF)
	return p.foot_position() if p.has_method("foot_position") else p.global_position


## The loaded world frame (game/geo/world_frame.gd), or null outside the streamed city.
func frame() -> RefCounted:
	var world := tree.get_first_node_in_group("world_stream")
	return world.get("frame") if world != null and "frame" in world else null


## A place {block, x, z} in world metres; null when the block is not in the loaded frame.
func to_world(place: Dictionary) -> Variant:
	return place_to_world(place, frame())


## The pure part of to_world: block "" is plain world metres; any other block goes through the frame.
static func place_to_world(place: Dictionary, fr: RefCounted) -> Variant:
	var b := str(place.get("block", ""))
	var x := float(place.get("x", 0.0))
	var z := float(place.get("z", 0.0))
	if b == "":
		return Vector2(x, z)
	if fr == null or not fr.has_block(b):
		return null
	var w: Dictionary = fr.block_to_world(b, x, z)
	return Vector2(float(w.x), float(w.z))


## A place as a world point at the player's height (the GPS target), or null.
func to_world3(place: Dictionary) -> Variant:
	var w: Variant = to_world(place)
	if w == null:
		return null
	var y := player_pos().y
	return Vector3(w.x, y if is_finite(y) else 0.0, w.y)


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
	var pm := player_mode()
	if pm != null:
		var m := str(pm.get("mode"))
		# a switch in progress counts as the mode it leaves
		return "foot" if m == "entering" else ("vehicle" if m == "exiting" else m)
	return "vehicle" if player() != null and player().has_method("foot_position") else "foot"


func vehicle() -> Node3D:
	var pm := player_mode()
	var v: Variant = pm.get("vehicle") if pm != null else null
	if not (v is Node3D) or not is_instance_valid(v):
		v = null
	if v == null and player() != null and player().has_method("foot_position"):
		v = player()
	return v as Node3D


func vehicle_health() -> float:
	var v := vehicle()
	if v == null or not ("health" in v):
		return -1.0
	return maxf(0.0, float(v.get("health")))


## A rolling checkpoint (P2-1076, mission_core.gd checkpoint_every_s) may be taken now: the player drives, the
## vehicle stands on its wheels (up within about 25 degrees of the world's) and is not wrecked.
func safe_checkpoint() -> bool:
	var v := vehicle()
	if mode() != "vehicle" or v == null:
		return false
	# P2-1143: never while a fleeing car is far ahead (a retry there would start half lost)
	if _of_group({}, "mission_chasers").any(func(c: Node) -> bool: return c.model.state == "flee" and c.model.dist > TAIL_SAFE_M):
		return false
	return v.global_basis.y.normalized().dot(Vector3.UP) > 0.9 and vehicle_health() != 0.0


## Actor objectives (P2-1074): board is done when every person of the objective's passengers (`actor`, else every
## group) sits in the auto; drop_off (the core asks only once the auto stopped in its marker) tells the group it is at
## the drop and is done once all of them are out of the auto (they walk away by themselves). escape, lose and talk
## come with their actors in later tasks: not done yet. P2-1075: lose and escape are done once every chaser the
## objective names (`actor`, else all of the mission's) is lost, or has turned off and gone (a cameo).
func check(kind: String, o: Dictionary) -> bool:
	if kind in FightKinds.KINDS:
		return FightKinds.done(kind, o, fight.facts())
	# P2-1143: a tail is done once the fleeing car is at its place and the player is up with it (within TAIL_DONE_M)
	if kind == "tail":
		var ts := _of_group(o, "mission_chasers")
		return not ts.is_empty() and ts.all(func(c: Node) -> bool: return c.model.state == "arrived" and c.model.dist <= TAIL_DONE_M)
	if kind in ["lose", "escape"]:
		var cs := _of_group(o, "mission_chasers")
		return not cs.is_empty() and cs.all(func(c: Node) -> bool: return c.model.state in ["lost", "off"])
	var gs := _groups_of(o)
	if gs.is_empty():
		return false
	match kind:
		"board":
			return gs.all(func(g: Node) -> bool: return g.model.all_seated())
		"drop_off":
			for g: Node in gs:
				g.model.at_drop = true
			return gs.all(func(g: Node) -> bool: return g.model.all_off())
	return false


## Fail conditions beyond the core's own (timer, vehicle_wrecked, left_area): passenger_thrown (P2-1074, M01's 'the
## family is thrown out') holds once a passenger group of the mission was thrown out of the auto.
func failing(when: String, _o: Dictionary) -> bool:
	if when in FightKinds.FAILS:
		return fight.kinds.any_failing(when, _fails, fight.facts())
	if when == "passenger_thrown":
		for id: String in actors:
			var n: Variant = actors[id]
			if n is Node and is_instance_valid(n) and (n as Node).is_in_group("mission_passengers") and n.model.state == "thrown":
				return true
	# P2-1075: chaser_caught (M02's 'They got you') holds once a chaser of the mission caught the player
	if when == "chaser_caught":
		return _of_group({}, "mission_chasers").any(func(c: Node) -> bool: return c.model.state == "caught")
	# P2-1077: police_pin (M02's 'The police stopped you') once the cameo jeep pinned the player (chaser_model.gd pin_s)
	if when == "police_pin":
		return _of_group({}, "mission_chasers").any(func(c: Node) -> bool: return c.model.state == "pinned")
	# P2-1143: chaser_away (M03's 'He got away') once the player was over 300 m behind a fleeing car for 10 s
	if when == "chaser_away":
		return _of_group({}, "mission_chasers").any(func(c: Node) -> bool: return c.model.state == "away")
	return false


## The passenger groups an objective names (`actor`), else all of the mission's.
func _groups_of(o: Dictionary) -> Array:
	return _of_group(o, "mission_passengers")


## The mission's actors in `group` that the objective names (`actor`), else all of them.
func _of_group(o: Dictionary, group: String) -> Array:
	var out := []
	var want := str(o.get("actor", ""))
	for id: String in actors:
		var n: Variant = actors[id]
		if n is Node and is_instance_valid(n) and (n as Node).is_in_group(group) and (want == "" or want == id):
			out.append(n)
	return out


## The body of a mission actor (P2-1159, the follow marker): a chaser's car, else the actor's own node; null when it
## does not stand.
func actor_body(id: String) -> Node3D:
	if fight.data.has(id):
		return fight.body(id)
	var n: Variant = actors.get(id)
	if not (n is Node3D) or not is_instance_valid(n) or (n as Node).is_queued_for_deletion():
		return null
	var v: Variant = n.get("vehicle") if (n as Node).is_in_group("mission_chasers") else null
	if v is Node3D and is_instance_valid(v):
		return v
	return n


## The chasers of the running mission, info() each (state().mission.chasers, P2-1075).
func chaser_info() -> Array:
	return _of_group({}, "mission_chasers").map(func(c: Node) -> Dictionary: return c.info())


## The passenger groups of the running mission, info() each (state().mission.passengers).
func passenger_info() -> Array:
	var out := []
	for id: String in actors:
		var n: Variant = actors[id]
		if n is Node and is_instance_valid(n) and (n as Node).is_in_group("mission_passengers"):
			out.append(n.info())
	return out


## game/data/passengers.json groups ({} when missing).
static func passenger_groups() -> Dictionary:
	var j := JSON.new()
	if not FileAccess.file_exists(PASSENGER_DATA) or j.parse(FileAccess.get_file_as_string(PASSENGER_DATA)) != OK or not (j.data is Dictionary):
		return {}
	return (j.data as Dictionary).get("groups", {})


# ---------------------------------------------------------------- actors


## Spawns the mission's actors (mission vehicles at their places). Returns how many stand.
func spawn_actors(list: Array, seed_v: int = -1) -> int:
	clear_actors()
	fight.begin(seed_v)
	for a: Variant in list:
		if a is Dictionary and str(a.get("kind", "")) in ["vehicle", "passengers", "chaser", "fighter"]:
			_actor_data[str(a.id)] = a
			if str(a.get("from", "")) == "":
				_spawn_actor(a)
	return actors.size()


## P2-1077: an objective begins: the actors that join at it (`from` its id) spawn now, unless they stand already.
func begin_objective(o: Dictionary) -> void:
	for id: String in _actor_data:
		var a: Dictionary = _actor_data[id]
		var n: Variant = actors.get(id)
		if str(a.get("from", "")) == str(o.get("id", "")) and str(o.get("id", "")) != "" \
				and not (n is Node and is_instance_valid(n) and not (n as Node).is_queued_for_deletion()) \
				and not fight.live.has(id):
			_spawn_actor(a)


## The world point and compass heading (radians) of an actor's place: a block place, or one relative to the player
## ({rel: player, back, side, h}: metres behind and to the right, a heading in degrees added to the player's). Null when
## the place is not in the loaded frame (or there is no player).
func actor_place(at: Dictionary) -> Variant:
	var h := deg_to_rad(float(at.get("h", 0.0)))
	if str(at.get("rel", "")) != "player":
		var w: Variant = to_world(at)
		return null if w == null else {"pos": w, "heading": h}
	var p := player()
	if p == null:
		return null
	var pp := player_pos()
	var ph := float(p.get("heading")) if "heading" in p else -p.global_rotation.y
	return rel_place(Vector2(pp.x, pp.z), ph, float(at.get("back", 0.0)), float(at.get("side", 0.0)), h)


## The pure part of actor_place for a relative place: heading in compass radians (0 north, east PI/2).
static func rel_place(pp: Vector2, heading: float, back: float, side: float, dh: float) -> Dictionary:
	var fwd := Vector2(sin(heading), -cos(heading))
	var right := Vector2(cos(heading), sin(heading))
	return {"pos": pp - fwd * back + right * side, "heading": wrapf(heading + dh, -PI, PI)}


func clear_actors() -> void:
	for id: String in actors:
		var n: Variant = actors[id]
		if n is Node and is_instance_valid(n):
			# passengers walking away from the drop finish their walk and go by themselves
			if (n as Node).has_method("release"):
				n.release()
			else:
				(n as Node).queue_free()
	actors.clear()
	_actor_data.clear()
	fight.clear()


## The count of live nodes the mission made (actors, the marker): the group "mission_owned".
func owned_nodes() -> int:
	var n := 0
	for x in tree.get_nodes_in_group(OWNED):
		if is_instance_valid(x) and not x.is_queued_for_deletion():
			n += 1
	return n


func _spawn_actor(a: Dictionary) -> Node3D:
	if str(a.get("kind", "")) == "fighter":
		var fp: Variant = actor_place(a.at)
		if fp != null:
			fight.spawn(a, fp.pos, float(fp.heading))
		return null
	if str(a.get("kind", "")) == "passengers":
		return _spawn_passengers(a)
	if str(a.get("kind", "")) == "chaser":
		return _spawn_chaser(a)
	var scene := tree.current_scene
	var at: Dictionary = a.at
	var ap: Variant = actor_place(at)
	if ap == null or scene == null:
		return null
	var w: Vector2 = ap.pos
	var tune := str(SpawnPins.VEHICLES.get(str(a.vehicle), ""))
	if tune == "":
		return null
	var v := Vehicle.new()
	v.name = "MissionActor_%s" % a.id
	v.tune_path = tune
	v.is_player = false
	var h := float(ap.heading)
	var gy := player_pos().y
	v.position = Vector3(w.x, gy if is_finite(gy) else 0.0, w.y)
	v.rotation.y = -h
	v.add_to_group(OWNED)
	var parent: Node = scene.get_node_or_null("World")
	(parent if parent != null else scene).add_child(v)
	actors[str(a.id)] = v
	return v


## A passenger group (passenger.gd) at its hail place, bound for its drop.
func _spawn_passengers(a: Dictionary) -> Node3D:
	var scene := tree.current_scene
	var g: Variant = passenger_groups().get(str(a.get("group", "")))
	var w: Variant = to_world(a.at)
	var dw: Variant = to_world(a.drop) if a.get("drop") is Dictionary else null
	if scene == null or not (g is Dictionary) or w == null:
		return null
	var y := player_pos().y
	y = y if is_finite(y) else 0.0
	var n: Node3D = (load(PASSENGER) as GDScript).new()
	n.setup(str(a.id), str(a.group), g, Vector3(w.x, y, w.y), deg_to_rad(float(a.at.get("h", 0.0))),
		Vector3(dw.x, y, dw.y) if dw != null else Vector3(w.x, y, w.y))
	scene.add_child(n)
	actors[str(a.id)] = n
	return n


## A chaser (chaser.gd) with its car on the lane nearest its place (P2-1075).
func _spawn_chaser(a: Dictionary) -> Node3D:
	var scene := tree.current_scene
	var ap: Variant = actor_place(a.at)
	if scene == null or ap == null:
		return null
	var w: Vector2 = ap.pos
	var y := player_pos().y
	var n: Node3D = (load(CHASER) as GDScript).new()
	# P2-1143: a fleeing car's place (`to`), in world metres
	var to := Vector3.INF
	var tw: Variant = to_world(a.to) if a.get("to") is Dictionary else null
	if tw is Vector2:
		to = Vector3((tw as Vector2).x, y if is_finite(y) else 0.0, (tw as Vector2).y)
	n.setup(str(a.id), a, Vector3(w.x, y if is_finite(y) else 0.0, w.y), float(ap.heading), to)
	scene.add_child(n)
	actors[str(a.id)] = n
	return n


# ---------------------------------------------------------------- checkpoints


static func _pose(n: Node3D) -> Dictionary:
	var at: Vector3 = n.foot_position() if n.has_method("foot_position") else n.global_position
	var h: float = float(n.get("heading")) if "heading" in n else -n.global_rotation.y
	var s := {"x": at.x, "y": at.y, "z": at.z, "h": h}
	if "health" in n:
		s["health"] = float(n.get("health"))
	return s


func snapshot() -> Dictionary:
	var s := {"mode": mode(), "health": vehicle_health()}
	var v := vehicle()
	if v != null:
		s["vehicle"] = _pose(v)
		s["vehicleId"] = v.get_instance_id()
	var pm := player_mode()
	var who: Variant = pm.get("character") if pm != null else null
	if who is Node3D and is_instance_valid(who) and s.mode == "foot":
		s["foot"] = _pose(who)
	var acts := {}
	for id: String in actors:
		var n: Variant = actors[id]
		if n is Node3D and is_instance_valid(n):
			acts[id] = n.snapshot() if _own_state(n) else _pose(n)
	s["actors"] = acts
	s["fight"] = fight.snapshot()
	return s


func restore(s: Dictionary) -> void:
	var v := vehicle()
	if v != null and s.get("vehicle") is Dictionary and int(s.get("vehicleId", 0)) == v.get_instance_id():
		_put_back(v, s.vehicle)
	var pm := player_mode()
	if pm != null and pm.get("character") != null:
		if str(s.get("mode", "")) == "vehicle" and v != null and mode() != "vehicle":
			_seat_in(pm, v)
		elif str(s.get("mode", "")) == "foot" and s.get("foot") is Dictionary:
			var f: Dictionary = s.foot
			if mode() == "vehicle":
				pm.put_on_foot(float(f.x), float(f.z), float(f.h))
			else:
				pm.character.place(float(f.x), float(f.z), float(f.h), float(f.y) + 1.0)
	elif v != null and float(s.get("health", -1.0)) >= 0.0 and "health" in v:
		v.set("health", float(s.health))
	fight.restore(s.get("fight", {}))
	var acts: Dictionary = s.get("actors", {})
	# P2-1077: an actor that joined after this checkpoint (`from` a later objective) goes again
	for id: String in actors.keys():
		var n: Variant = actors[id]
		if not acts.has(id) and str((_actor_data.get(id, {}) as Dictionary).get("from", "")) != "":
			if n is Node and is_instance_valid(n):
				(n as Node).queue_free()
			actors.erase(id)
	for id: String in acts:
		var n: Variant = actors.get(id)
		if not (n is Node3D) or not is_instance_valid(n) or (n as Node).is_queued_for_deletion():
			if not _actor_data.has(id):
				continue
			n = _spawn_actor(_actor_data[id])
			if n == null:
				continue
		if _own_state(n):
			n.restore(acts[id])
		else:
			_put_back(n, acts[id])


## An actor that keeps its own checkpoint state (passengers, chasers) rather than a vehicle pose.
static func _own_state(n: Node) -> bool:
	return n.is_in_group("mission_passengers") or n.is_in_group("mission_chasers")


## A vehicle back at a pose, stopped, with its health (vehicle_core place(): the game's own staging).
static func _put_back(n: Node3D, p: Dictionary) -> void:
	if n.has_method("place"):
		n.place(float(p.x), float(p.z), float(p.h), float(p.y))
	else:
		n.global_position = Vector3(float(p.x), float(p.y), float(p.z))
	if p.has("health") and "health" in n:
		n.set("health", float(p.health))


## The character back in the seat of `v` at once (the end of PlayerMode's get in, without the walk).
static func _seat_in(pm: Node, v: Node3D) -> void:
	var c: Node3D = pm.character
	for p in pm.get_tree().get_nodes_in_group("player"):
		p.remove_from_group("player")
	c.seat(true)
	c.is_player = true
	v.add_to_group("player")
	v.set("is_player", true)
	pm.vehicle = v
	pm.mode = "vehicle"
	var chase: Camera3D = pm.chase_camera
	if chase != null:
		if "target_path" in chase:
			chase.target_path = chase.get_path_to(v)
		chase.make_current()
		if chase.has_method("snap"):
			chase.snap()

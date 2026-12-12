## Autoload Missions (P2-1065, P2-1066 GAMEPLAY_TRACK.md GP-3): runs one mission core (mission_core.gd) on the sim
## clock against the play scene (world_adapter.gd). Its events go to GameEvents; the reward and the best time go to the
## SaveGame autoload's save, and the pass autosaves through SaveGame (the Saved note shows). At the start it spawns the
## mission's actors (mission vehicles at their places); each objective puts a grey column on its marker and sets the
## GPS target (game/ui/gps.gd, the route ribbon of the streamed city) to it; a pass or a quit clears the marker, the
## GPS and the actors. A retry restores the checkpoint at once (no tile reload) and the next tick shows the goal again.
## state().mission is info(): the core's info plus `route` (the GPS: {on, ok, lengthM, points}) and `nodes` (the
## live nodes the mission made). The debug hook mission() (game/debug/mission_routes.gd) starts one and picks the fail
## card's choices.
## P2-1069: the cards (autoload Cards, game/ui/hud/cards.gd) follow its events; every choice (the fail card, the pause
## panel, the hook) first gives back the clock a card slowed or held, and state().mission.card is the card on screen.
## A quit puts the save's checkpoint back as it was at the start, so a quit mission leaves the save unchanged.
## P2-1071: an objective's `say` lines play through the autoload Lines at mission priority; a fail, retry, skip or
## quit stops them.
## P2-1074: passenger actors (actors/passenger.gd) board and drop through the adapter's check; info().passengers.
## P2-1076: an objective's `routes` ([{key (text key), via: {block, x, z}}], advice only: M01's Kagazi Bazaar gali and
## main road) are route hints the minimap marks while it runs (route_hints(); info().routeHints).
## P2-1149 (R-047): the marker is mission_marker.gd (a marigold ground ring, a fading wall of light and a floating
## diamond) on the city's ground, no longer the grey column; info().markerLook reads it.
## P2-1152: a `say` with `on: <event type>` waits for that event from the objective's actor (M02: SI Meera Rana's lines
## as her jeep is released from its side road, chaser:release), at most SAY_ON_MAX_S of the objective, then plays.
## P2-1159 (R-230): an objective that targets an actor (Marker.ACTOR_KINDS: COP1's tail of the stolen car) and has no
## marker place puts a follow marker on the actor's body (the diamond over the car); marker_at() follows it, so the
## compass and the world pin carry it, and actor_target_at() gives the minimap its blip (no GPS route to a moving car).
## P2-1169: info().fight is the fight part's read (fight_actors.gd info(): the facts, the away seconds, the fighters).
extends Node

const Core := preload("res://missions/mission_core.gd")
const Schema := preload("res://missions/mission_schema.gd")
const WorldAdapter := preload("res://missions/world_adapter.gd")
const Marker := preload("res://missions/mission_marker.gd")

var core: Core = null
var _marker: Marker = null
var _connected := false
## The save's checkpoint before the start (a quit puts it back).
var _cp_before: Variant = null
## P2-1152: the objective whose `say` waits for its event (-1: none), the events seen up to, the seconds waited.
const SAY_ON_MAX_S := 45.0
var _say_wait := -1
var _say_seq := 0
var _say_t := 0.0


func _ready() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null:
		clock.sim_tick.connect(_tick)
		_connected = true


func _exit_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and _connected:
		clock.sim_tick.disconnect(_tick)
		_connected = false


## Starts game/data/missions/<id>.json. {ok, error, errors}.
func start(id: String) -> Dictionary:
	if core != null and core.state in ["starting", "running", "failed", "retrying"]:
		return {"ok": false, "error": "mission %s is running (quit it first)" % core.id}
	var d: Variant = Schema.read(id)
	if d == null:
		return {"ok": false, "error": "no mission data game/data/missions/%s.json" % id}
	var sg := get_node_or_null("/root/SaveGame")
	var c := Core.new(d, WorldAdapter.new(get_tree()), sg.save if sg != null else null)
	if not c.ok():
		return {"ok": false, "error": "mission %s is refused by the schema" % id, "errors": c.errors}
	if sg != null:
		c.autosave_fn = Callable(sg, "autosave")
	c.sink = _on_event
	core = c
	_cp_before = null
	if sg != null and sg.save != null:
		var cp: Variant = sg.save.data.shared.get("checkpoint")
		_cp_before = cp.duplicate(true) if cp is Dictionary else null
	(c.adapter as WorldAdapter).spawn_actors(d.get("actors", []), int(d.get("seed", -1)))
	core.start()
	return {"ok": true, "mission": core.info()}


func info() -> Variant:
	if core == null:
		return null
	var out: Dictionary = core.info()
	out["route"] = _route_info()
	var mk: Variant = marker_at()
	out["marker"] = [snappedf(mk.x, 0.01), snappedf(mk.z, 0.01)] if mk is Vector3 else null
	out["markerLook"] = _marker.info() if _marker != null and is_instance_valid(_marker) else null
	out["nodes"] = (core.adapter as WorldAdapter).owned_nodes()
	out["passengers"] = (core.adapter as WorldAdapter).passenger_info()
	out["chasers"] = (core.adapter as WorldAdapter).chaser_info()
	out["fight"] = (core.adapter as WorldAdapter).fight.info()
	out["routeHints"] = route_hints().map(func(h: Dictionary) -> Dictionary:
		return {"key": h.key, "at": [snappedf((h.at as Vector2).x, 0.1), snappedf((h.at as Vector2).y, 0.1)]})
	out["snapshot"] = _snapshot_info()
	var cards := get_node_or_null("/root/Cards")
	out["card"] = cards.info() if cards != null else null
	return out


## The snapshot of the current checkpoint as a retry will restore it: {timer, mode, vehicle: {x, z, h, health}}.
func _snapshot_info() -> Variant:
	var s: Dictionary = core._snaps.get(core.checkpoint, {})
	if s.is_empty():
		return null
	var w: Dictionary = s.get("world", {})
	var v: Variant = w.get("vehicle")
	return {"timer": snappedf(float(s.timer), 0.01) if float(s.timer) >= 0.0 else null, "mode": str(w.get("mode", "")),
		"vehicle": {"x": snappedf(float(v.x), 0.01), "z": snappedf(float(v.z), 0.01), "h": snappedf(float(v.h), 0.001),
			"health": float(v.get("health", -1.0))} if v is Dictionary else null}


func retry() -> bool:
	_release_cards()
	return core != null and core.retry()


func restart() -> bool:
	_release_cards()
	return core != null and core.restart()


func skip() -> bool:
	_release_cards()
	return core != null and core.skip()


func quit() -> bool:
	if core == null:
		return false
	_release_cards()
	var live: bool = core.state != "idle" and core.state != "completed"
	core.quit()
	var sg := get_node_or_null("/root/SaveGame")
	if live and sg != null and sg.save != null:
		sg.save.set_checkpoint(_cp_before)
	_end()
	return true


## A card that slowed or held the sim gives it back before a choice acts (a retry restores on a running server).
func _release_cards() -> void:
	var cards := get_node_or_null("/root/Cards")
	if cards != null:
		cards.release()


func _tick(dt: float) -> void:
	if core == null or not (core.state in ["starting", "running", "retrying"]):
		return
	if get_tree().current_scene == null:
		return
	core.tick(dt)
	if _say_wait >= 0:
		_say_on(dt)


## P2-1152: plays the waiting objective's lines once its event came from its actor (or SAY_ON_MAX_S passed); dropped
## when the objective is no longer the running one.
func _say_on(dt: float) -> void:
	var objs: Array = core.data.get("objectives", [])
	if core.state != "running" or core.index != _say_wait or _say_wait >= objs.size():
		_say_wait = -1
		return
	var o: Dictionary = objs[_say_wait]
	var s: Dictionary = o.say
	_say_t += dt
	var hit := _say_t >= SAY_ON_MAX_S
	var ev := get_node_or_null("/root/GameEvents")
	if ev != null and not hit:
		for e: Dictionary in ev.since(_say_seq):
			_say_seq = int(e.seq)
			var d: Variant = e.get("data")
			if str(e.type) == str(s.on) and (str(o.get("actor", "")) == "" or (d is Dictionary and str(d.get("actor", "")) == str(o.actor))):
				hit = true
				break
	if hit:
		_say_wait = -1
		var lines := get_node_or_null("/root/Lines")
		if lines != null:
			lines.say(str(s.get("set", "")), s.get("ids", []), lines.Model.MISSION)


func _on_event(type: String, d: Dictionary) -> void:
	var ev := get_node_or_null("/root/GameEvents")
	if ev != null:
		ev.emit_event(type, d)
	if type == "mission:objective":
		_place_marker(d.get("marker"), _target_actor(int(d.get("objective", -1))))
		_set_gps(d.get("marker"))
		_say(int(d.get("objective", -1)))
	elif type in ["mission:fail", "mission:retry", "mission:skip"]:
		_hush()
	if type == "mission:done" or type == "mission:quit":
		if type == "mission:quit":
			_hush()
		_end()


## An objective's lines (its `say`: {set, ids}) play at mission priority when it starts (P2-1071, the line player).
func _say(i: int) -> void:
	var lines := get_node_or_null("/root/Lines")
	var objs: Array = core.data.get("objectives", []) if core != null else []
	if lines == null or i < 0 or i >= objs.size():
		return
	var s: Variant = (objs[i] as Dictionary).get("say")
	if s is Dictionary and str(s.get("on", "")) != "":
		var ev := get_node_or_null("/root/GameEvents")
		_say_wait = i
		_say_seq = int(ev.seq) if ev != null else 0
		_say_t = 0.0
		return
	if s is Dictionary:
		lines.say(str(s.get("set", "")), s.get("ids", []), lines.Model.MISSION)


## A fail, retry, skip or quit stops the mission's talk.
func _hush() -> void:
	_say_wait = -1
	var lines := get_node_or_null("/root/Lines")
	if lines != null:
		lines.stop(lines.Model.MISSION)


func _end() -> void:
	_clear_marker()
	var g := _gps()
	if g != null:
		g.clear()
	if core != null:
		(core.adapter as WorldAdapter).clear_actors()


## The route line of the streamed city (world_stream.gd gps), or null (the course has none).
func _gps() -> Node:
	var world := get_tree().get_first_node_in_group("world_stream")
	var g: Variant = world.get("gps") if world != null and "gps" in world else null
	return g if g is Node and is_instance_valid(g) else null


## Each objective with a marker sets the GPS target to it; one without clears it.
func _set_gps(m: Variant) -> void:
	var g := _gps()
	if g == null or core == null:
		return
	var to: Variant = core.adapter.to_world3(m) if m is Dictionary else null
	if to == null:
		g.clear()
	else:
		g.set_target(to)


func _route_info() -> Variant:
	var g := _gps()
	if g == null:
		return null
	var i: Dictionary = g.info()
	var r: Variant = i.get("route")
	if not (r is Dictionary):
		return {"on": bool(i.on), "ok": false, "lengthM": 0.0, "points": 0}
	return {"on": bool(i.on), "ok": bool(r.ok), "lengthM": snappedf(float(r.lengthM), 0.1), "points": (r.points as Array).size(),
		"chevrons": _chevrons(g)}


## The chevrons the route ribbon draws now (gps.gd draws 12 vertices a chevron), 0 when hidden.
static func _chevrons(g: Node) -> int:
	var rib := g.get_node_or_null("RouteRibbon") as MeshInstance3D
	if rib == null or rib.mesh == null or not rib.is_visible_in_tree() or rib.mesh.get_surface_count() == 0:
		return 0
	return int((rib.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX] as PackedVector3Array).size() / 12)


func _place_marker(m: Variant, actor := "") -> void:
	_clear_marker()
	if core == null:
		return
	if not (m is Dictionary):
		if actor != "":
			_follow_marker(actor)
		return
	var w: Variant = core.adapter.to_world(m)
	var scene := get_tree().current_scene
	if w == null or not (scene is Node3D):
		return
	var mk := Marker.new()
	mk.name = "MissionMarker"
	mk.add_to_group(WorldAdapter.OWNED)
	mk.setup(float(m.get("r", 3.0)))
	scene.add_child(mk)
	# at the player's height until the city's ground query grounds it (mission_marker.gd)
	var py: float = core.adapter.player_pos().y
	mk.global_position = Vector3(w.x, py if is_finite(py) else 0.0, w.y)
	_marker = mk


## P2-1159 (R-230): the actor an objective targets (its `actor`, when its kind is one of Marker.ACTOR_KINDS and it has
## no marker place), else "".
func _target_actor(i: int) -> String:
	var objs: Array = core.data.get("objectives", []) if core != null else []
	if i < 0 or i >= objs.size():
		return ""
	var o: Dictionary = objs[i]
	if o.get("marker") is Dictionary or not (str(o.get("kind", "")) in Marker.ACTOR_KINDS):
		return ""
	return str(o.get("actor", ""))


## The marker on a target actor (mission_marker.gd follow_body): it carries the diamond, and marker_at() follows it.
func _follow_marker(actor: String) -> void:
	var scene := get_tree().current_scene
	if not (scene is Node3D):
		return
	var mk := Marker.new()
	mk.name = "MissionMarker"
	mk.add_to_group(WorldAdapter.OWNED)
	mk.follow_body(_actor_body.bind(actor))
	scene.add_child(mk)
	_marker = mk


func _actor_body(actor: String) -> Variant:
	return (core.adapter as WorldAdapter).actor_body(actor) if core != null and core.adapter is WorldAdapter else null


## The running objective's target actor's place while the marker follows one (the minimap's blip when no GPS target
## is set, P2-1159), else null.
func actor_target_at() -> Variant:
	if _marker == null or not is_instance_valid(_marker) or not _marker.follow.is_valid():
		return null
	return _marker.at()


## The route hints of the running objective (its `routes`): [{key, at: Vector2 world x, z}], empty when none.
func route_hints() -> Array:
	var out := []
	if core == null or not (core.state in ["running", "retrying"]) or core.index < 0 or core.index >= core._objs.size():
		return out
	var rs: Variant = (core._objs[core.index] as Dictionary).get("routes")
	for r: Variant in (rs if rs is Array else []):
		if not (r is Dictionary) or not (r.get("via") is Dictionary):
			continue
		var w: Variant = core.adapter.to_world(r.via)
		if w is Vector2:
			out.append({"key": str(r.get("key", "")), "at": w})
	return out


## The current objective's marker in world metres, or null (the compass strip reads it, P2-1101).
func marker_at() -> Variant:
	return _marker.at() if _marker != null and is_instance_valid(_marker) else null


func _clear_marker() -> void:
	if _marker != null and is_instance_valid(_marker):
		_marker.queue_free()
	_marker = null

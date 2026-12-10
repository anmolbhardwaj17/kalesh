## Autoload Givers: who offers the next mission (P2-1073, GAMEPLAY_TRACK.md GP-10, sections 5.1 and 5.3). For the
## lead the save plays, every offered mission (givers_model.gd offers: its lead, not passed, its giver.after passed,
## no mission running) has its giver from the mission data's giver block (mission_schema.gd):
##   talk   {kind: talk, who, place: {block, x, z}, heading (compass degrees), lines: {set, ids}}: a person in a
##          marigold ground ring at the place (giver_body.gd), a marker on the minimap and the map screen (markers()).
##          Walk into the ring, or stop the vehicle in it, and the prompt "E Talk" shows; E (`interact`) plays the
##          giver's lines through the autoload Lines at talk priority, and the mission starts on the tick the last
##          line ends (its start card follows from mission:start).
##   phone  {kind: phone, who, after: <mission id>, texts: {set, ids}}: once offered (after the mission named by
##          `after` passed) and the sim is free (no mission card, no mission, no talk), its texts come as cards top
##          right (phone_card.gd), 6 s each, a queue of 3; the reply key (`phone_reply`, Y) on a shown text starts it.
## Events on GameEvents: giver:talk {mission, who}, giver:start {mission, via, ok}, phone:text {mission, id},
## phone:reply {mission}. Debug: hud('givers') (game/debug/mission_routes.gd, docs/GAME_HOOKS.md "HUD").
## The bodies, rings, talk and texts run in play, and under --verify only with --givers=on (a harness shot of the
## golden street stays as approved); the markers (minimap, map screen) are data and always follow the offers.
extends Node

const Model := preload("res://missions/givers_model.gd")
## The giver body script loads at the first giver (it preloads the crowd body code and shaders: kept off the boot).
const BODY := "res://missions/giver_body.gd"
const WorldAdapter := preload("res://missions/world_adapter.gd")
const Save := preload("res://core/save.gd")
const PhoneCard := preload("res://ui/hud/phone_card.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const DIR := "res://data/missions/"
const RUNNING := ["starting", "running", "failed", "retrying"]

var model := Model.new()
## [{id, lead, giver}] of every mission file.
var missions: Array = []
var active := false
var lead := "driver"
## The offered missions this tick.
var offered: Array = []
## Mission id -> giver_body node.
var bodies: Dictionary = {}
var last_start: Dictionary = {}
var card: CanvasLayer
var _connected := false
var _down: Dictionary = {}
var _adapter: WorldAdapter
var _texted_seen := 0


static func wanted(args: PackedStringArray) -> bool:
	return "--givers=on" in args or (not "--givers=off" in args and not "--verify" in args)


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	active = wanted(OS.get_cmdline_user_args())
	missions = read_missions(DIR)
	_adapter = WorldAdapter.new(get_tree())
	card = PhoneCard.new()
	card.name = "PhoneCard"
	add_child(card)
	var clock := get_node_or_null("/root/SimClock")
	if clock != null:
		clock.sim_tick.connect(_tick)
		_connected = true


func _exit_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and _connected:
		clock.sim_tick.disconnect(_tick)
		_connected = false


static func read_missions(dir: String) -> Array:
	var out := []
	for f in DirAccess.get_files_at(dir):
		if not f.ends_with(".json"):
			continue
		var j := JSON.new()
		if j.parse(FileAccess.get_file_as_string(dir + f)) == OK and j.data is Dictionary and (j.data as Dictionary).has("id"):
			var m: Dictionary = j.data
			out.append({"id": str(m.id), "lead": str(m.get("lead", "")), "giver": m.get("giver", {}), "start": m.get("start", {})})
	return out


func _tick(dt: float) -> void:
	if get_tree().current_scene == null or _adapter.player() == null:
		_clear_bodies()
		return
	var sg := get_node_or_null("/root/SaveGame")
	var save: RefCounted = sg.save if sg != null else null
	var has_save: bool = save != null and not (save.data as Dictionary).is_empty()
	lead = playing_lead(str(save.data.get("lead", "driver")) if has_save else "driver")
	var passed: Dictionary = save.data.shared.missions if has_save else {}
	offered = Model.offers(missions, lead, passed, _running())
	if not active:
		return
	_sync_bodies()
	var go := model.talk_step(dt, _talk_busy())
	if go != "":
		_set_talking(false)
		_start(go, "talk")
	var phones := []
	for m: Dictionary in offered:
		if Model.kind_of(m) == "phone":
			phones.append({"id": m.id, "lines": _lines_of(m.giver.get("texts", {}))})
	model.phone_offers(phones)
	model.phone_step(dt, _cards_up() or _running() or not model.talk.is_empty())
	_texted()


func _process(_delta: float) -> void:
	var hud := get_node_or_null("/root/Hud")
	var hidden: bool = hud != null and str(hud.get("hidden")) != ""
	if not active:
		card.show_text({}, hidden)
		return
	var blocked := _cards_up() or _running()
	var s: Dictionary = model.showing
	card.show_text(s.get("line", {}) if not s.is_empty() and not blocked else {}, hidden)
	if hidden:
		_edge("interact")
		_edge("phone_reply")
		return
	if _edge("interact"):
		try_talk()
	if _edge("phone_reply"):
		var id := model.reply(blocked)
		if id != "":
			_emit("phone:reply", {"mission": id})
			_start(id, "phone")


## The rising edge of an action this frame (keys and the debug input alike, as hud.gd reads minimap_peek).
func _edge(action: String) -> bool:
	var held := InputMap.has_action(action) and Input.is_action_pressed(action)
	var edge := held and not bool(_down.get(action, false))
	_down[action] = held
	return edge


## E in a giver's ring: its lines play and the talk begins. False when no giver's ring holds the player.
func try_talk() -> bool:
	if not model.talk.is_empty() or _running() or _cards_up():
		return false
	var b := ring_giver()
	if b == null:
		return false
	var m := _mission(str(b.mission))
	var ls: Dictionary = m.giver.get("lines", {}) if m.get("giver") is Dictionary and m.giver.get("lines") is Dictionary else {}
	var lines := get_node_or_null("/root/Lines")
	if lines != null and not ls.is_empty():
		lines.say(str(ls.get("set", "")), ls.get("ids", []), lines.Model.TALK)
	model.talk_begin(str(b.mission), ls.get("ids", []))
	b.talking = true
	_emit("giver:talk", {"mission": b.mission, "who": b.who})
	return true


## The talk giver whose ring holds the player now, or null.
func ring_giver() -> Node3D:
	var at := _adapter.player_pos()
	var mode := _adapter.mode()
	var speed := _adapter.speed()
	for id: String in bodies:
		var b: Node3D = bodies[id]
		if is_instance_valid(b) and Model.in_ring(Vector2(b.global_position.x - at.x, b.global_position.z - at.z).length(), mode, speed):
			return b
	return null


func _start(id: String, via: String) -> void:
	var runner := get_node_or_null("/root/Missions")
	var r: Dictionary = runner.start(id) if runner != null else {"ok": false, "error": "no Missions autoload"}
	var clock := get_node_or_null("/root/SimClock")
	last_start = {"mission": id, "via": via, "ok": bool(r.get("ok", false)), "error": str(r.get("error", "")),
		"simT": float(clock.t) if clock != null else 0.0}
	if not bool(r.get("ok", false)):
		push_warning("givers: %s could not start %s: %s" % [via, id, r.get("error", "")])
	_emit("giver:start", {"mission": id, "via": via, "ok": last_start.ok})


## The lead the player plays now: the look of the character in the scene (as save_service.gd _capture reads it, so
## a --lead=meera run is the cop before the first autosave), else `fallback` (the save's lead).
func playing_lead(fallback: String) -> String:
	var pm := get_tree().get_first_node_in_group("player_mode")
	var who: Variant = pm.get("character") if pm != null else null
	if who is Object and is_instance_valid(who) and "look" in (who as Object):
		var l := Save.lead_id(str((who as Object).get("look")))
		if l != "":
			return l
	return fallback


## Talk givers of offered missions stand in the scene; the others go.
func _sync_bodies() -> void:
	var want := {}
	var fr := _adapter.frame()
	for m: Dictionary in offered:
		if Model.kind_of(m) != "talk" or not (m.giver.get("place") is Dictionary):
			continue
		want[str(m.id)] = true
		if bodies.has(str(m.id)) and is_instance_valid(bodies[str(m.id)]):
			continue
		var at: Variant = WorldAdapter.place_to_world(m.giver.place, fr)
		var scene := get_tree().current_scene
		if not (at is Vector2) or not (scene is Node3D):
			continue
		var b: Node3D = (load(BODY) as GDScript).new()
		b.setup(str(m.id), str(m.giver.who), Words.word("who_" + str(m.giver.who)), at, _adapter.player_pos().y,
			float(m.giver.get("heading", 0.0)))
		scene.add_child(b)
		bodies[str(m.id)] = b
	for id: String in bodies.keys():
		if not want.has(id) or not is_instance_valid(bodies[id]):
			if is_instance_valid(bodies[id]) and not (bodies[id] as Node3D).get("talking"):
				(bodies[id] as Node).queue_free()
				bodies.erase(id)
			elif not is_instance_valid(bodies[id]):
				bodies.erase(id)


func _clear_bodies() -> void:
	for id: String in bodies:
		if is_instance_valid(bodies[id]):
			(bodies[id] as Node).queue_free()
	bodies.clear()
	model.talk_cancel()


func _set_talking(on: bool) -> void:
	for id: String in bodies:
		if is_instance_valid(bodies[id]):
			bodies[id].talking = on


## True while one of the talk's lines plays or waits in the line player.
func _talk_busy() -> bool:
	var lines := get_node_or_null("/root/Lines")
	if lines == null or model.talk.is_empty():
		return false
	var ids: Array = model.talk.ids
	var cur: Dictionary = lines.model.current
	if not cur.is_empty() and ids.has(str(cur.get("id", ""))):
		return true
	for q: Dictionary in lines.model.queue:
		if ids.has(str(q.get("id", ""))):
			return true
	return false


func _lines_of(ref: Variant) -> Array:
	var out := []
	var lines := get_node_or_null("/root/Lines")
	if not (ref is Dictionary) or lines == null:
		return out
	var set_lines: Dictionary = lines.set_lines(str(ref.get("set", "")))
	for id: Variant in ref.get("ids", []):
		var l: Variant = set_lines.get(str(id))
		if l is Dictionary:
			out.append(l)
	return out


func _texted() -> void:
	if model.shown_count != _texted_seen:
		_texted_seen = model.shown_count
		var s: Dictionary = model.showing
		if not s.is_empty():
			_emit("phone:text", {"mission": s.mission, "id": str((s.line as Dictionary).get("id", ""))})


func _mission(id: String) -> Dictionary:
	for m: Dictionary in missions:
		if str(m.id) == id:
			return m
	return {}


func _running() -> bool:
	var runner := get_node_or_null("/root/Missions")
	return runner != null and runner.core != null and str(runner.core.state) in RUNNING


func _cards_up() -> bool:
	var cards := get_node_or_null("/root/Cards")
	return cards != null and cards.model.visible()


func _emit(type: String, d: Dictionary) -> void:
	var ev := get_node_or_null("/root/GameEvents")
	if ev != null:
		ev.emit_event(type, d)


## The giver markers of `lead` (the save's lead when ""): offered talk givers with a place, [{id, lead, who, at:
## Vector2 world x, z}]. The minimap and the map screen draw these.
func markers(for_lead := "") -> Array:
	var out := []
	var fr := _adapter.frame() if _adapter != null else null
	var l := lead if for_lead == "" else for_lead
	for m: Dictionary in offered:
		if str(m.lead) != l or Model.kind_of(m) != "talk" or not (m.giver.get("place") is Dictionary):
			continue
		var at: Variant = WorldAdapter.place_to_world(m.giver.place, fr)
		if at is Vector2:
			out.append({"id": str(m.id), "lead": str(m.lead), "who": str(m.giver.who), "at": at})
	return out


## hud('givers'): the lead, the offers, the givers in the scene, the talk, the phone queue and the card on screen.
func info() -> Dictionary:
	var gs := []
	for id: String in bodies:
		if is_instance_valid(bodies[id]):
			gs.append((bodies[id] as Node).call("info"))
	var rg := ring_giver() if active and _adapter.player() != null else null
	var hud := get_node_or_null("/root/Hud")
	var mm: Variant = hud.minimap.get("giver_px") if hud != null and hud.get("minimap") != null else null
	return {"active": active, "lead": lead, "offers": offered.map(func(m: Dictionary) -> Dictionary: return {"id": m.id, "kind": Model.kind_of(m),
		"who": str(m.giver.get("who", ""))}), "markers": markers().map(func(g: Dictionary) -> Dictionary: return {"id": g.id, "who": g.who,
		"world": [snappedf(g.at.x, 0.01), snappedf(g.at.y, 0.01)]}),
		"givers": gs, "inRing": str(rg.mission) if rg != null else "", "model": model.info(), "card": card.info(), "lastStart": last_start,
		"minimapGivers": (mm as Array).size() if mm is Array else 0}

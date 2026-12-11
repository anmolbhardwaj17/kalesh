## The HUD's goal texts and text boxes through the real M01 objective flow (P2-1159, refine rows R-139, R-236, R-141,
## R-218). The mission core (mission_core.gd) runs M01's five objectives on a fake world (each objective done after 6 s
## of sim) with its events on GameEvents, as the runner sends them; the autoload Hud, Cards (the start card), Lines and
## Subtitles (the objective lines' captions) react as in play, at 1920x1080 with a fake player in a vehicle.
##   test_goal_follows_objective  one tick after each mission:objective event every goal text drawn (the tracker's goal
##                                line, the banner) reads the new goal, and the timer is drawn only while the current
##                                objective has one, with its seconds (R-139: never the last objective's frozen value;
##                                R-236: never the last goal one beat after the change)
##   test_no_text_over_text       over every tick of the same flow, hud('layout').textOverlaps is empty: no word line of
##                                the HUD, the caption or the start card is drawn over another (R-141, R-218)
##   test_follow_marker           a target actor carries the mission marker (R-230): the follow marker is the diamond
##                                only, stands on the body and moves with it, and its place is null until it has one
extends RefCounted

const Core := preload("res://missions/mission_core.gd")
const Schema := preload("res://missions/mission_schema.gd")
const Model := preload("res://ui/hud/hud_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const Info := preload("res://ui/hud/hud_info.gd")
const Marker := preload("res://missions/mission_marker.gd")
const DT := 1.0 / 60.0
## Sim seconds each objective runs before it is done (longer than the goal banner and the tracker's entry).
const HOLD_S := 6.0

var t
var tree: SceneTree


## The world as the core sees it: the player always at the marker and stopped; `checks` says which kinds are done.
class FakeWorld extends RefCounted:
	var checks := {}

	func distance_to(_p: Dictionary) -> float:
		return 0.0

	func speed() -> float:
		return 0.0

	func mode() -> String:
		return "vehicle"

	func vehicle_health() -> float:
		return 1000.0

	func check(kind: String, _o: Dictionary) -> bool:
		return bool(checks.get(kind, false))

	func failing(_when: String, _o: Dictionary) -> bool:
		return false

	func snapshot() -> Dictionary:
		return {}

	func restore(_s: Dictionary) -> void:
		pass

	# no world frame: no place lands in the world (the minimap's route hints read none)
	func to_world(_p: Dictionary) -> Variant:
		return null

	func to_world3(_p: Dictionary) -> Variant:
		return null


## A drawn control: visible in the tree and drawn with some alpha along its parents.
static func _drawn(c: CanvasItem) -> bool:
	if c == null or not c.is_visible_in_tree():
		return false
	var a := c.self_modulate.a
	var n: Node = c
	while n is CanvasItem:
		a *= (n as CanvasItem).modulate.a
		n = n.get_parent()
	return a > 0.01


## Runs M01 on the fake world through the autoloads. Each process frame calls on_frame(hud, core, event) where event
## is the goal key of a mission:objective event sent in the previous frame ("" when none).
func _run_m01(on_frame: Callable) -> void:
	var root := tree.root
	var old_size := root.size
	root.size = Vector2i(1920, 1080)
	var sc := GDScript.new()
	sc.source_code = "extends Node3D\nvar speed := 0.0\nfunc foot_position() -> Vector3:\n\treturn global_position\n"
	sc.reload()
	var player := Node3D.new()
	player.set_script(sc)
	player.add_to_group("player")
	root.add_child(player)
	var hud: CanvasLayer = root.get_node("Hud")
	var ev: Node = root.get_node("GameEvents")
	var lines: Node = root.get_node("Lines")
	var ms: Node = root.get_node("Missions")
	var data: Variant = Schema.read("M01")
	if not (data is Dictionary) or ms.get("core") != null:
		t.ok(false, "M01 reads and no mission runs (%s)" % [ms.get("core")])
		player.queue_free()
		root.size = old_size
		return
	hud.model.clear_objective()
	var world := FakeWorld.new()
	var core := Core.new(data, world, null)
	t.ok(core.ok(), "M01 passes the schema (%s)" % [core.errors])
	var objs: Array = data.objectives
	core.sink = func(type: String, d: Dictionary) -> void:
		ev.emit_event(type, d)
		# the runner plays an objective's lines as it starts (mission_runner.gd _say)
		if type == "mission:objective":
			var s: Variant = (objs[int(d.objective)] as Dictionary).get("say")
			if s is Dictionary:
				lines.say(str(s.set), s.ids, lines.Model.MISSION)
	ms.set("core", core)
	core.start()
	var held := 0.0
	var last := -1
	var event := ""
	var kinds := {"board": "board", "drop_off": "drop_off"}
	for i in int(ceil((HOLD_S * objs.size() - 2.0) / DT)):
		core.tick(DT)
		hud._tick(DT)
		lines.model.step(DT)
		var now := core.index
		var fresh := ""
		if now != last:
			last = now
			held = 0.0
			world.checks.clear()
			fresh = str((objs[now] as Dictionary).goal)
		held += DT
		if held >= HOLD_S and kinds.has(str((objs[now] as Dictionary).kind)):
			world.checks[kinds[str((objs[now] as Dictionary).kind)]] = true
		await tree.process_frame
		on_frame.call(hud, core, event)
		event = fresh
		if core.state != "running":
			break
	core.quit()
	ms.set("core", null)
	lines.stop()
	await tree.process_frame
	hud.model.clear_objective()
	for n in 20:
		hud._tick(DT)
	await tree.process_frame
	player.queue_free()
	root.size = old_size
	await tree.process_frame


func test_goal_follows_objective() -> void:
	var seen := {"events": 0, "tracker": 0, "banner": 0, "timer": 0, "untimed": 0}
	var bad: Array[String] = []
	await _run_m01(func(hud: CanvasLayer, core: Core, event: String) -> void:
		if event == "":
			return
		seen.events += 1
		var want := Words.word(event)
		if str(hud.model.goal) != want:
			bad.append("%s: the model holds '%s'" % [event, hud.model.goal])
		var tracker: Label = hud._tracker_goal
		if _drawn(tracker):
			seen.tracker += 1
			if tracker.text != want:
				bad.append("%s: the tracker's goal line is drawn with '%s'" % [event, tracker.text])
		var banner: Label = hud._banner_goal
		if _drawn(banner):
			seen.banner += 1
			if banner.text != want:
				bad.append("%s: the banner is drawn with '%s'" % [event, banner.text])
		var timer: Label = hud._timer_label
		var left: float = core.timer_left
		if left < 0.0:
			seen.untimed += 1
		if _drawn(timer):
			seen.timer += 1
			if left < 0.0:
				bad.append("%s has no timer but the timer is drawn with %s" % [event, timer.text])
			elif timer.text != Model.fmt_timer(left):
				bad.append("%s: the timer is drawn with %s, its objective has %s" % [event, timer.text, Model.fmt_timer(left)])
	)
	t.ok(int(seen.events) == 5, "five objectives came, one goal each (%d)" % seen.events)
	t.ok(int(seen.tracker) >= 3, "the tracker was still drawn one tick after at least 3 of the goal changes (%s)" % [seen])
	t.ok(int(seen.untimed) >= 2, "a goal without a timer followed a timed one (%s)" % [seen])
	t.ok(bad.is_empty(), "one tick after every new objective each goal text drawn reads it, the timer only its own (%s)" % [bad])


func test_no_text_over_text() -> void:
	var frames := {"n": 0, "texts": 0, "start": 0, "subs": 0, "startAndSubs": 0, "timerAndGoal": 0}
	var bad: Array = []
	await _run_m01(func(hud: CanvasLayer, _core: Core, _event: String) -> void:
		var lay: Dictionary = Info.layout(hud)
		frames.n += 1
		var texts: Variant = lay.get("texts")
		if not (texts is Dictionary):
			if bad.is_empty():
				bad.append("hud('layout') has no texts read")
			return
		frames.texts = maxi(int(frames.texts), (texts as Dictionary).size())
		frames.start += 1 if (texts as Dictionary).has("startCard") else 0
		frames.subs += 1 if (texts as Dictionary).has("subtitles") else 0
		frames.startAndSubs += 1 if (texts as Dictionary).has("subtitles") and (texts as Dictionary).has("startCard") else 0
		frames.timerAndGoal += 1 if (texts as Dictionary).has("timer") and (texts as Dictionary).has("trackerGoal") else 0
		for o: Dictionary in lay.get("textOverlaps", []):
			if bad.size() < 6:
				bad.append({"frame": frames.n, "a": o.a, "b": o.b, "px": o.px, "ra": texts.get(o.a), "rb": texts.get(o.b)})
	)
	t.ok(int(frames.n) > 1000, "every tick of the M01 entry motions read (%d frames)" % frames.n)
	t.ok(int(frames.startAndSubs) > 0 and int(frames.timerAndGoal) > 0,
		"the start card with a caption, and the timer with the tracker's goal, were drawn together at some ticks (%s)" % [frames])
	t.ok(bad.is_empty(), "0 text boxes drawn over another over every tick (%s)" % [bad])


func test_follow_marker() -> void:
	t.ok(Marker.ACTOR_KINDS.has("tail"), "a tail targets its actor (%s)" % [Marker.ACTOR_KINDS])
	var holder := {"body": null}
	var mk := Marker.new()
	mk.follow_body(func() -> Variant: return holder.body)
	tree.root.add_child(mk)
	await tree.process_frame
	var names: Array = mk.get_children().map(func(c: Node) -> String: return str(c.name))
	t.ok(names == ["Diamond"], "the follow marker draws the diamond only, no ground ring or wall (%s)" % [names])
	t.ok(mk.at() == null, "no place while the actor has no body (%s)" % [mk.at()])
	var car := Node3D.new()
	tree.root.add_child(car)
	car.global_position = Vector3(120.0, 0.4, -310.0)
	holder.body = car
	await tree.process_frame
	t.ok(mk.at() is Vector3 and (mk.at() as Vector3).distance_to(car.global_position) < 0.001, "it stands on the body (%s)" % [mk.at()])
	car.global_position += Vector3(14.0, 0.0, -6.0)
	await tree.process_frame
	t.ok((mk.at() as Vector3).distance_to(car.global_position) < 0.001, "and moves with it the next frame (%s)" % [mk.at()])
	t.ok(bool(mk.info().follow) and bool(mk.info().attached), "info() says follow and attached (%s)" % [mk.info()])
	# a retry respawns the actor: the marker finds the new body
	car.queue_free()
	var car2 := Node3D.new()
	tree.root.add_child(car2)
	car2.global_position = Vector3(-40.0, 0.0, 25.0)
	holder.body = car2
	await tree.process_frame
	await tree.process_frame
	t.ok((mk.at() as Vector3).distance_to(car2.global_position) < 0.001, "after the body is freed it follows the new one (%s)" % [mk.at()])
	mk.queue_free()
	car2.queue_free()
	await tree.process_frame

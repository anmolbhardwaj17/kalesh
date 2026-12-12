## The foot police (P2-1168): routes on the footpath graph (police/foot_route.gd over a game/ai/people_paths.gd graph),
## the busted count as the runtime feeds it (3.0 s held, within one tick; moving off at 2.5 s escapes), the brain's
## open arrest ended by a bust (R-248), a cop of a wanted level 1 run with no pistol shot, and the data rows.
extends RefCounted

const Check := preload("res://tests/check.gd")
const Route := preload("res://police/foot_route.gd")
const Paths := preload("res://ai/people_paths.gd")
const Wanted := preload("res://police/wanted_core.gd")
const Core := preload("res://combat/combat_core.gd")
const Brain := preload("res://combat/fighter_brain.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree


## An L of two walks (west to east 100 m, then north 60 m) and a side walk that meets the first one's line at x 40.
func _graph() -> Paths:
	var g := Paths.new()
	g.add_path("east", PackedVector3Array([Vector3(0, 0, 0), Vector3(100, 0, 0)]), 1.0)
	g.add_path("north", PackedVector3Array([Vector3(100, 0, 0), Vector3(100, 0, -60)]), 1.0)
	g.add_path("side", PackedVector3Array([Vector3(40, 0, 1.5), Vector3(40, 0, 40)]), 1.0)
	g.link(1.5)
	return g


func test_route_follows_the_paths() -> void:
	var r := Route.new()
	r.build(_graph())
	t.ok(r.nodes.size() == 7, "nodes: the six path ends and the side walk's join on the east walk (got %d)" % r.nodes.size())
	var w := r.route(Vector2(10, 0), Vector2(100, -50))
	t.ok(bool(w.ok), "a way from the east walk to the north walk")
	t.near(float(w.len), 140.0, 0.5, "it runs along the walks: 90 m east and 50 m north")
	t.ok(w.paths == [0, 1], "east then north")
	var pts: PackedVector2Array = w.pts
	t.near(pts[pts.size() - 1].distance_to(Vector2(100, -50)), 0.0, 0.01, "it ends at the target's place on its walk")
	var s := r.route(Vector2(5, 0), Vector2(40, 30))
	t.near(float(s.len), 35.0 + 1.5 + 28.5, 0.1, "onto the side walk through its join: 35 m east, the 1.5 m join and 28.5 m south")
	t.ok(not bool(r.route(Vector2(500, 500), Vector2(10, 0)).ok), "a start 500 m off the graph has no way")
	var mid := Route.along(pts, 120.0)
	t.near(mid.distance_to(Vector2(100, -30)), 0.0, 0.05, "120 m along: on the north walk 30 m up")
	t.near(Route.left_from(pts, 0), 140.0, 0.5, "the metres left from the start")
	var i := Route.follow(pts, Vector2(50.3, 0.4), 18)
	t.near(pts[i].x, 50.0, 1.01, "follow: the nearest route point to a body at x 50")
	var dir := Route.carrot(pts, Vector2(50, 0), i, 3.0)
	t.ok(dir.x > 0.99, "the carrot steers on along the walk (east)")


func test_busted_three_seconds_within_a_tick() -> void:
	var w := Wanted.new()
	w.report_crime({"kind": "shot_public", "heard": true, "place": {"block": "", "x": 0.0, "z": 0.0}, "witnesses": []})
	var near := {"player": {"block": "", "x": 0.0, "z": 0.0}, "seen_by": ["o"], "officer_m": 1.5, "stopped": true}
	var n := 0
	while w.outcome().is_empty() and n < 400:
		w.tick(DT, near)
		n += 1
	t.ok(w.outcome().get("kind", "") == "busted", "an officer 1.5 m off a stopped player busts him")
	t.ok(n == 180, "after 3.0 s held: tick %d (want 180 at 60 Hz)" % n)
	t.near(w.hold(), 3.0, DT, "the count held 3.0 s within one tick")
	# moving off at 2.5 s: the count goes back to 0 and no bust
	w = Wanted.new()
	w.report_crime({"kind": "shot_public", "heard": true, "place": {"block": "", "x": 0.0, "z": 0.0}, "witnesses": []})
	for k in 150:
		w.tick(DT, near)
	t.near(w.hold(), 2.5, 1e-4, "2.5 s held")
	var moving := near.duplicate()
	moving.stopped = false
	for k in 120:
		w.tick(DT, moving)
	t.ok(w.outcome().is_empty() and w.hold() == 0.0, "moving off at 2.5 s escapes it")
	var far := near.duplicate()
	far.officer_m = 2.1
	w = Wanted.new()
	w.report_crime({"kind": "shot_public", "heard": true, "place": {"block": "", "x": 0.0, "z": 0.0}, "witnesses": []})
	for k in 300:
		w.tick(DT, far)
	t.ok(w.outcome().is_empty(), "an officer 2.1 m off never busts")


func test_bust_ends_the_open_arrest() -> void:
	var c := Core.new(Core.load_rules(), 3)
	c.add_fighter("player", "player")
	var b := Brain.new(c, 3)
	b.place("player", 0.0, 0.0)
	b.add("c", "foot_cop")
	b.place("c", 6.0, 0.0)
	b.set_wanted(1)
	var arrested := false
	var shots := 0
	for i in 20 * 60:
		c.tick()
		b.tick()
		var st := b.steer("c")
		b.place("c", b.pos["c"].x + st.x * DT, b.pos["c"].y + st.y * DT)
		arrested = arrested or b.mind("c").arresting
		if arrested:
			break
	for ev: Dictionary in c.events:
		if ev.type == "combat:shot" and String(ev.data.id) == "c":
			shots += 1
	t.ok(b.mind("c").hostile and b.mind("c").target == "player", "at wanted 1 the cop is hostile to the player (R-356)")
	t.ok(c.fighter("c").weapon == "lathi" and shots == 0, "the lathi at level 1, no pistol shot")
	t.ok(arrested, "a calm player is arrested, not hit")
	b.end_arrests()
	t.ok(not b.mind("c").arresting, "a bust ends the open arrest (R-248)")
	var last: Dictionary = b.events[b.events.size() - 1]
	t.ok(last.type == "brain:arrest" and not bool(last.data.hold) and bool(last.data.get("ended", false)),
		"brain:arrest {hold false, ended true}")


func test_foot_rows() -> void:
	var d := Wanted.load_rules()
	var f: Dictionary = d.get("foot", {})
	t.ok(Wanted.validate(d).is_empty(), "wanted.json validates")
	for k: String in ["spawnPathM", "minAwayM", "jogMS", "runMS", "runLastM", "searchMS", "reachM", "respawnS"]:
		t.ok(float(f.get(k, 0.0)) > 0.0, "foot.%s is a positive number" % k)
	t.ok(float(f.spawnPathM) > float(f.minAwayM), "they start further along the paths than the minimum gap")
	t.ok(float(f.jogMS) < float(f.runMS), "they jog the paths and run the last metres")
	# 120 m in under 60 s: the jog for all but the last metres, the run for those
	var secs := (float(f.spawnPathM) - float(f.runLastM)) / float(f.jogMS) + float(f.runLastM) / float(f.runMS)
	t.ok(secs < 50.0, "120 m along the paths takes %.1f s (under 50 s, room for the corners)" % secs)
	var lines: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://data/lines/barks.json"))
	var ids := {}
	for l: Dictionary in lines.lines:
		if str(l.kind) == "officer":
			ids[str(l.id)] = true
	for kind: String in f.barks:
		for id: String in f.barks[kind]:
			t.ok(ids.has(id), "bark %s (%s) is an officer line of barks.json" % [id, kind])

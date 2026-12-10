## The HUD motion module and corner layout (P2-1099; harness/design/HUD_GTA6_REFERENCE.md sections 2 and 6): the pure
## logic of game/ui/hud/hud_motion.gd (enter 200 ms ease out with a slide, exit 160 ms ease in, the wake fade of 120 ms
## on a hit, one move per corner with a 400 ms longest wait, reduced motion fades only, no pop, modes Off, Dynamic,
## On, the calm timer, hud.json validation), the frame maths of hud_model.gd (3 and 5 percent margins, the centre
## third, the screen region of a rect), and the HUD view at 1920x1080 stepped by hand: every group in its corner of
## the reference table, none in the centre third.
extends RefCounted

const Motion := preload("res://ui/hud/hud_motion.gd")
const Model := preload("res://ui/hud/hud_model.gd")
const Hud := preload("res://ui/hud/hud.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree


## Steps until the group's alpha reaches `to` (at most `limit` s); answers the sim seconds it took, or -1.
static func _time_to(m: Motion, n: String, to: float, limit := 2.0) -> float:
	var s := 0.0
	while s < limit:
		m.step(DT)
		s += DT
		if absf(m.alpha(n) - to) < 1e-6:
			return s
	return -1.0


func test_hit_wakes_vitals_fast() -> void:
	var m := Motion.new()
	m.step(DT)
	t.ok(m.alpha("vitals") == 0.0 and m.calm("vitals"), "full and calm at the start: the vitals are out")
	# a hit in frame 0: the view calls want with wake; the sim tick of the next frame steps it
	m.want("vitals", true, true, true)
	t.ok(m.group("vitals").phase == "wake", "a hit starts the wake fade at once (%s)" % m.group("vitals").phase)
	m.step(DT)
	t.ok(m.alpha("vitals") > 0.0, "the fade has started by the next frame (alpha %.3f after 1 step)" % m.alpha("vitals"))
	var full := DT + _time_to(m, "vitals", 1.0)
	t.ok(full > DT and full <= 0.15 + 1e-6, "fully in within 150 ms of sim (%.0f ms)" % (full * 1000.0))
	t.ok(m.offset("vitals") == Vector2.ZERO, "a wake is a fade, no slide")
	t.ok(not m.calm("vitals"), "the hit reset the calm timer")


func test_enter_and_exit_timing() -> void:
	var m := Motion.new()
	m.want("money", true)
	m.step(DT)
	var first := m.offset("money")
	var enter := DT + _time_to(m, "money", 1.0)
	t.ok(absf(enter - 0.2) <= DT + 1e-6, "enter takes 200 ms within one frame (%.1f ms)" % (enter * 1000.0))
	t.ok(first.x > 10.0 and first.x <= 14.0 and first.y == 0.0, "it slides in from its own edge, the right (%s px)" % first)
	m.want("money", false)
	var exit := _time_to(m, "money", 0.0)
	t.ok(absf(exit - 0.16) <= DT + 1e-6, "exit takes 160 ms within one frame (%.1f ms)" % (exit * 1000.0))
	t.ok(m.group("money").phase == "hidden" and m.offset("money") == Vector2.ZERO, "hidden at the end")
	t.ok(m.pops == 0 and m.max_step <= 0.5, "no pop: the largest alpha step is %.3f" % m.max_step)


func test_edges_ease_and_no_pop() -> void:
	var m := Motion.new()
	for n: String in ["objective", "vitals", "banner", "money", "minimap", "subtitles", "speed", "notifications"]:
		m.want(n, true)
	m.step(DT)
	t.ok(m.offset("objective").x < 0.0 and m.offset("minimap").x < 0.0, "the left groups slide from the left")
	t.ok(m.offset("banner").y < 0.0 and m.offset("subtitles").y > 0.0, "top centre slides from the top, bottom centre from the bottom (%s, %s)"
		% [m.offset("banner"), m.offset("subtitles")])
	m.want("prompts", true)
	for i in 60:
		m.step(DT)
	for n: String in ["objective", "banner", "money", "minimap", "prompts", "speed"]:
		t.ok(m.alpha(n) == 1.0, "%s is in after 1 s" % n)
	# ease out: past half way at 40 percent of the time; ease in: under half way at 60 percent of the exit
	var e := Motion.new()
	e.want("speed", true)
	for i in 5:
		e.step(DT)
	t.ok(e.alpha("speed") > 0.6, "enter eases out (%.2f at 83 ms)" % e.alpha("speed"))
	for i in 20:
		e.step(DT)
	e.want("speed", false)
	for i in 6:
		e.step(DT)
	t.ok(e.alpha("speed") > 0.6, "exit eases in (%.2f at 100 ms)" % e.alpha("speed"))
	t.ok(m.pops == 0 and e.pops == 0, "no pop anywhere")


func test_reduced_motion_fades_only() -> void:
	var m := Motion.new()
	var errs := m.load_config({"motion": {"reduced": true}})
	t.ok(errs.is_empty() and m.reduced, "reduced motion from hud.json")
	var most := 0.0
	for n: String in Motion.GROUPS:
		m.want(n, true)
	for i in 30:
		m.step(DT)
		for n: String in Motion.GROUPS:
			most = maxf(most, m.offset(n).length())
	for n: String in Motion.GROUPS:
		m.want(n, false)
	for i in 30:
		m.step(DT)
		for n: String in Motion.GROUPS:
			most = maxf(most, m.offset(n).length())
	t.ok(most == 0.0, "every change is a fade: 0 px slide (largest %.2f px)" % most)
	t.ok(m.alpha("money") == 0.0 and m.group("money").moves == 2, "still a fade in and a fade out (%d moves)" % m.group("money").moves)


func test_one_move_per_corner() -> void:
	var m := Motion.new()
	m.want("objective", true)
	m.step(DT)
	m.want("vitals", true)
	m.step(DT)
	t.ok(m.group("vitals").phase == "hidden" and m.group("objective").phase == "enter", "the vitals wait while the tracker slides in")
	var waited := DT + _time_to(m, "vitals", 1.0)
	t.ok(m.alpha("objective") == 1.0 and waited > 0.2, "then they come in (%.0f ms)" % (waited * 1000.0))
	# a slow move: the queue never waits more than 400 ms
	var s := Motion.new()
	s.load_config({"motion": {"enterMs": 2000}})
	s.want("money", true)
	s.step(DT)
	s.want("notifications", true)
	var start := -1.0
	var tt := 0.0
	for i in 60:
		s.step(DT)
		tt += DT
		if start < 0.0 and s.group("notifications").phase == "enter":
			start = tt
	t.ok(start > 0.3 and start <= 0.4 + 2.0 * DT, "the longest wait in one corner is 400 ms (%.0f ms)" % (start * 1000.0))
	# other corners do not wait
	var o := Motion.new()
	o.want("money", true)
	o.want("minimap", true)
	o.want("speed", true)
	o.step(DT)
	t.ok(o.group("minimap").phase == "enter" and o.group("money").phase == "enter", "groups of other corners move together")


func test_modes_and_calm() -> void:
	t.ok(not Motion.resolve("off", true, true) and Motion.resolve("on", false, true) and not Motion.resolve("on", false, false),
		"off never, on whenever there is something to show")
	t.ok(Motion.resolve("dynamic", true, true) and not Motion.resolve("dynamic", false, true), "dynamic follows its rule")
	var m := Motion.new()
	m.load_config({"groups": {"money": {"mode": "off"}, "objective": {"mode": "on"}}})
	m.want("money", true)
	m.want("objective", false, true)
	m.want("banner", false, true)
	for i in 20:
		m.step(DT)
	t.ok(m.alpha("money") == 0.0 and m.alpha("objective") == 1.0, "off stays out, on shows")
	t.ok(m.mode_of("banner") == "on" and m.alpha("banner") == 1.0, "the goal banner takes the objective's mode")
	var c := Motion.new()
	c.poke("vitals")
	for i in int(7.9 / DT):
		c.step(DT)
	t.ok(not c.calm("vitals"), "not calm at 7.9 s")
	for i in 12:
		c.step(DT)
	t.ok(c.calm("vitals") and c.calm("weapon") and not c.calm("money"), "vitals and weapon calm after 8 s; money has no calm rule")


func test_config_validation() -> void:
	var bad := Motion.validate({"motion": {"enterMs": 0, "slidePx": -1}, "groups": {"radar": {}, "money": {"mode": "always"}}})
	t.ok(bad.size() == 4, "a zero time, a negative slide, an unknown group and a bad mode are caught (%s)" % [bad])
	var j := JSON.new()
	t.ok(j.parse(FileAccess.get_file_as_string("res://data/hud.json")) == OK and j.data is Dictionary, "hud.json parses")
	var cfg: Dictionary = j.data
	t.ok(Motion.validate(cfg).is_empty(), "hud.json is valid (%s)" % [Motion.validate(cfg)])
	var names: Array = (cfg.get("groups", {}) as Dictionary).keys()
	for n: String in ["objective", "vitals", "wanted", "weapon", "notifications", "money", "minimap", "compass", "prompts", "subtitles", "hints", "speed"]:
		t.ok(n in names and str(cfg.groups[n].mode) == "dynamic", "hud.json has the group %s, Dynamic by default" % n)
	var m := Motion.new()
	m.load_config(cfg)
	t.ok(is_equal_approx(m.enter_s, 0.2) and is_equal_approx(m.exit_s, 0.16) and is_equal_approx(m.wake_s, 0.12)
		and m.slide_px >= 12.0 and m.slide_px <= 16.0 and is_equal_approx(m.queue_s, 0.4), "hud.json timings are 200, 160, 120 ms, a 12 to 16 px slide, 400 ms")


func test_frame_maths() -> void:
	var s := Vector2(1920, 1080)
	t.ok(Model.margin(s).is_equal_approx(Vector2(57.6, 54.0)), "margins are 3 and 5 percent (%s)" % Model.margin(s))
	t.ok(Model.centre_third(s) == Rect2(640, 360, 640, 360), "the centre third")
	t.ok(Model.region_of(Rect2(60, 60, 200, 50), s) == "top_left" and Model.region_of(Rect2(1600, 60, 200, 50), s) == "top_right"
		and Model.region_of(Rect2(860, 100, 200, 50), s) == "top_centre" and Model.region_of(Rect2(860, 900, 200, 50), s) == "bottom_centre"
		and Model.region_of(Rect2(60, 850, 268, 180), s) == "bottom_left" and Model.region_of(Rect2(1700, 960, 160, 60), s) == "bottom_right"
		and Model.region_of(Rect2(900, 500, 100, 50), s) == "centre", "the screen regions")


## The view at 1920x1080 with a fake player on foot: a goal, money, a hit; the motion stepped by hand.
func test_view_corners_1080() -> void:
	var root := tree.root
	var old_size := root.size
	root.size = Vector2i(1920, 1080)
	var player := Node3D.new()
	player.add_to_group("player")
	root.add_child(player)
	var hud: CanvasLayer = Hud.new()
	root.add_child(hud)
	await tree.process_frame
	hud.demo({"title": "mission_drv0", "goal": "goal_drv0_leave", "money": 150, "health": 0.6, "healthS": 30.0})
	for i in 30:
		await tree.process_frame
		hud.model.step(DT)
		hud.motion.step(DT)
	var g: Dictionary = hud.groups_info()
	var want := {"banner": "top_centre", "vitals": "top_left", "money": "top_right", "minimap": "bottom_left",
		"compass": "top_centre", "wanted": "top_right", "weapon": "top_right", "hints": "bottom_right"}
	for n: String in want:
		t.ok(str(g[n].at) == want[n], "%s sits %s (%s, %s)" % [n, want[n], g[n].at, g[n].rect])
	t.ok(bool(g.banner.visible) and bool(g.vitals.visible) and bool(g.money.visible), "the banner, the vitals and the money show")
	# past the banner's 4 s: the tracker top left, the vitals under it
	for i in int(4.2 / DT):
		hud.model.step(DT)
		hud.motion.step(DT)
		if i % 10 == 0:
			await tree.process_frame
	for i in 20:
		await tree.process_frame
		hud.model.step(DT)
		hud.motion.step(DT)
	g = hud.groups_info()
	t.ok(str(g.objective.at) == "top_left" and bool(g.objective.visible), "the tracker is top left (%s)" % [g.objective.rect])
	t.ok(float(g.vitals.rect[1]) > float(g.objective.rect[1]) + float(g.objective.rect[3]) - 1.0, "the vitals sit under the tracker (%s)" % [g.vitals.rect])
	var i: Dictionary = hud.info()
	t.ok((i.inCentreThird as Array).is_empty(), "no group in the centre third (%s)" % [i.inCentreThird])
	t.ok(int(i.motion.pops) == 0, "no pop (%d)" % i.motion.pops)
	hud.queue_free()
	player.queue_free()
	root.size = old_size
	await tree.process_frame

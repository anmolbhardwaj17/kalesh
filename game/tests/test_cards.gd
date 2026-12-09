## The mission cards (P2-1069, GAMEPLAY_TRACK.md GP-6): the pure logic of game/ui/hud/cards_model.gd (the start card's
## 2 s and skip, the pass card's slow to 0.3x over 0.4 s then the hold, its beats, the money count up, skip after 1 s
## and the close at 10 s, the fail card's choices with Skip only when the core offers it, the keys to choices, the
## clock text and the pass lines), the pause panel's entries (mission_panel.gd) and the card words in ui.csv.
extends RefCounted

const Model := preload("res://ui/hud/cards_model.gd")
const MPanel := preload("res://ui/hud/mission_panel.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const Core := preload("res://missions/mission_core.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree


static func _run(m: Model, seconds: float) -> void:
	for i in int(round(seconds / DT)):
		m.step(DT)


func test_start_card() -> void:
	var m := Model.new()
	t.ok(not m.visible() and m.press(Model.OK) == "", "nothing shown, a key does nothing")
	m.show_start("Golden street run", "Bittu, auto driver")
	t.ok(m.visible() and m.kind == "start" and not m.covers_hud(), "the start card shows and leaves the HUD")
	t.ok(m.skippable() and m.scale_now(1.0) == 1.0 and not m.wants_hold(), "skippable at once; the sim runs at its scale")
	_run(m, 1.9)
	t.ok(m.kind == "start", "still shown at 1.9 s")
	_run(m, 0.2)
	t.ok(not m.visible(), "gone after 2 s")
	m.show_start("x", "y")
	t.ok(m.press(Model.RESTART) == "" and m.press(Model.OK) == "close", "Enter skips it, other keys do not")


func test_pass_card_freeze_and_beats() -> void:
	var m := Model.new()
	m.show_pass({"name": "mission_drv0", "timeS": 34.27, "bestS": 31.5, "best": false, "medal": "gold", "paid": 150,
		"hook": "hook_drv0"})
	t.ok(m.covers_hud() and m.phase() == "slow", "the pass card covers the HUD and starts slowing")
	t.near(m.scale_now(1.0), 1.0, 1e-6, "scale 1 at the start of the slow")
	_run(m, 0.2)
	t.near(m.scale_now(1.0), 0.65, 0.02, "half way through the 0.4 s slow the scale is half way to 0.3")
	t.ok(not m.wants_hold(), "no hold during the slow")
	_run(m, 0.25)
	t.near(m.scale_now(1.0), 0.3, 1e-6, "0.3x at 0.4 s")
	t.ok(m.wants_hold() and m.phase() == "title", "then the hold (the freeze frame) with the title")
	t.ok(not m.skippable() and m.press(Model.OK) == "", "not skippable before 1 s")
	t.ok(m.money_shown() == 0, "no money before the stats")
	_run(m, 0.6)
	t.ok(m.phase() == "stats" and m.skippable(), "the stats at 1 s, skippable from 1 s")
	var mid := m.money_shown()
	_run(m, 0.6)
	var later := m.money_shown()
	t.ok(later > mid and later < 150, "the money counts up (%d then %d)" % [mid, later])
	_run(m, 0.7)
	t.ok(m.money_shown() == 150, "the count ends on the paid sum")
	_run(m, 0.3)
	t.ok(m.phase() == "hook", "the hook line last")
	var l := m.pass_lines(func(k: String) -> String: return k)
	t.ok(str(l.time).ends_with("0:34.3") and str(l.best).contains("0:31.5") and str(l.medal).ends_with("medal_gold")
		and str(l.money).ends_with("150") and str(l.hook) == "hook_drv0", "the lines: time, best, medal, money, hook (%s)" % l)
	t.ok(m.press(Model.OK) == "close", "Enter skips it")
	_run(m, 10.0)
	t.ok(not m.visible(), "it closes itself by 10 s")
	m.show_pass({"timeS": 40.0, "bestS": 40.0, "best": true, "medal": "", "paid": 0})
	l = m.pass_lines(func(k: String) -> String: return k)
	t.ok(str(l.best).contains("card_new_best") and str(l.medal).ends_with("medal_none") and str(l.hook) == "",
		"a new best is called out; no medal and no hook read plainly (%s)" % l)
	t.near(m.scale_now(0.5), 0.5, 1e-6, "a slower base scale is the start of the slow")
	_run(m, 0.5)
	t.near(m.scale_now(0.25), 0.25, 1e-6, "a base scale under 0.3 is kept, never sped up")


func test_fail_card_choices() -> void:
	var m := Model.new()
	m.show_fail({"name": "mission_drv0", "reason": "fail_drv0_late", "fails": 1, "skip": false})
	t.ok(m.covers_hud() and not m.skippable(), "the fail card covers the HUD and is not skipped away")
	var ch := m.choices().map(func(c: Dictionary) -> String: return str(c.choice))
	t.ok(ch == ["retry", "restart", "quit"], "before 3 fails: Retry, Restart, Quit (%s)" % [ch])
	t.ok(m.choices()[0].default and m.choices()[0].action == Model.OK, "Retry checkpoint is the default key (Enter)")
	t.ok(m.press(Model.SKIP) == "", "the skip key does nothing without the offer")
	t.ok(m.press(Model.OK) == "retry" and m.press(Model.RESTART) == "restart" and m.press(Model.QUIT) == "quit",
		"each key makes its choice")
	_run(m, 30.0)
	t.ok(m.kind == "fail" and m.wants_hold(), "it waits for a choice, the sim held")
	m.show_fail({"reason": "fail_drv0_late", "fails": 3, "skip": true})
	ch = m.choices().map(func(c: Dictionary) -> String: return str(c.choice))
	t.ok(ch == ["retry", "restart", "skip", "quit"] and m.press(Model.SKIP) == "skip", "after 3 fails Skip shows (%s)" % [ch])


## The core offers skip only after the 3rd fail at one checkpoint: the card shows what the fail event says.
func test_skip_follows_the_core() -> void:
	var fake := FakeWorld.new()
	var mission := {"id": "T", "lead": "driver", "name": "n", "giver": {"kind": "phone", "who": "test"},
		"rewards": {"money": {"driver": 10}}, "score": {"kind": "time", "medals": {"gold": 10, "silver": 20, "bronze": 30}},
		"start": {"pin": "p", "vehicle": "auto"},
		"objectives": [{"id": "a", "kind": "ride_to", "goal": "g", "marker": {"block": "b", "x": 0, "z": 0, "r": 5}, "expected_s": 10},
			{"id": "b", "kind": "ride_to", "goal": "g2", "marker": {"block": "b", "x": 100, "z": 0, "r": 5}, "timer": 5, "expected_s": 10,
				"fails": [{"when": "timer", "reason": "late"}]},
			{"id": "c", "kind": "ride_to", "goal": "g3", "marker": {"block": "b", "x": 100, "z": 0, "r": 5}, "expected_s": 10}],
		"checkpoints": [{"id": "cp", "at": "b"}]}
	var c := Core.new(mission, fake, null)
	t.ok(c.ok(), "the fixture passes the schema (%s)" % [c.errors])
	var m := Model.new()
	c.sink = func(type: String, d: Dictionary) -> void:
		if type == "mission:fail":
			m.show_fail(d)
	c.start()
	c.tick(DT)
	c.tick(DT) # objective a is done at once (its marker is in reach), b (100 m off) runs its 5 s timer
	var offers: Array[bool] = []
	for i in 3:
		for j in 400:
			c.tick(DT)
			if c.state == "failed":
				break
		offers.append(m.choices().any(func(x: Dictionary) -> bool: return x.choice == "skip"))
		if i < 2:
			c.retry()
			c.tick(DT)
	t.ok(offers == [false, false, true], "Skip shows only on the 3rd fail at one checkpoint (%s)" % [offers])


func test_clock_text() -> void:
	t.ok(Model.clock_text(34.27) == "0:34.3" and Model.clock_text(75.0) == "1:15.0" and Model.clock_text(0) == "0:00.0",
		"m:ss.t (%s %s)" % [Model.clock_text(34.27), Model.clock_text(75.0)])
	t.ok(Model.clock_text(null) == "--" and Model.clock_text(-1.0) == "--", "none reads --")


func test_panel_entries_and_words() -> void:
	var e := MPanel.entry_texts()
	t.ok(e.size() == 3 and e[0].ends_with("Retry checkpoint") and e[1].ends_with("Restart mission")
		and e[2].ends_with("Quit mission"), "the pause panel has 3 entries (%s)" % [e])
	t.ok(e[0].begins_with("Enter") and e[1].begins_with("R") and e[2].begins_with("Backspace"), "with their keys (%s)" % [e])
	t.ok(not MPanel.live(null), "no runner: no panel")
	var missing: Array[String] = []
	for k in ["card_mission_passed", "card_mission_failed", "card_retry", "card_restart", "card_skip", "card_quit",
			"card_quit_mission", "card_time", "card_best", "card_new_best", "card_medal", "card_skip_hint", "medal_gold",
			"medal_silver", "medal_bronze", "medal_none", "lead_driver", "lead_cop", "lead_fixer", "card_mission"]:
		if Words.word(k) == k:
			missing.append(k)
	t.ok(missing.is_empty(), "every card word is in ui.csv (missing %s)" % [missing])


class FakeWorld extends RefCounted:
	func distance_to(p: Dictionary) -> float:
		return absf(float(p.get("x", 0.0)))

	func speed() -> float:
		return 5.0

	func mode() -> String:
		return "vehicle"

	func vehicle_health() -> float:
		return 1000.0

	func check(_k: String, _o: Dictionary) -> bool:
		return false

	func failing(_w: String, _o: Dictionary) -> bool:
		return false

	func snapshot() -> Dictionary:
		return {}

	func restore(_s: Dictionary) -> void:
		pass

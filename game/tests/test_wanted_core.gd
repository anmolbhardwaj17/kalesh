## The wanted rules core (P2-1147, game/police/wanted_core.gd, game/data/wanted.json): the raise table of 9 crime cases
## and the 5 s witness call that a witness past 60 m drops; the escape (levels 1 to 3 clear after 15, 30 and 45 s unseen
## outside 150, 250 and 400 m, a sighting recentres the circle and restarts the count, inside the circle the count does
## not run); busted (3 s held on foot, 3 s boxed in a stopped vehicle) and wasted (health 0), the nearest station or
## hospital of the data list, 10 percent through the save ledger and the guns when busted; the data check.
extends RefCounted

const Check := preload("res://tests/check.gd")
const Wanted := preload("res://police/wanted_core.gd")
const Save := preload("res://core/save.gd")
const Geo := preload("res://geo/projection.gd")

var t
var tree: SceneTree

const HZ := 60
const DT := 1.0 / 60.0
const P0 := {"block": "centre", "x": 0.0, "z": 0.0}


func _at(x: float, z: float) -> Dictionary:
	return {"block": "centre", "x": x, "z": z}


func _crime(kind: String, seen: bool, witnesses: Array = [], place: Dictionary = P0, near_police := false) -> Dictionary:
	return {"kind": kind, "place": place, "seen_by_police": seen, "witnesses": witnesses, "near_police": near_police,
		"by": "player", "victim": "v1"}


## n ticks with the same sightings; returns the tick (1-based) the level first changed from `from`, or -1.
func _run(w: Wanted, n: int, s: Dictionary) -> int:
	var from := w.level()
	for i in n:
		w.tick(DT, s)
		if w.level() != from:
			return i + 1
	return -1


## n ticks with the same sightings; returns the tick (1-based) an outcome first showed, or -1.
func _run_end(w: Wanted, n: int, s: Dictionary) -> int:
	for i in n:
		w.tick(DT, s)
		if not w.outcome().is_empty():
			return i + 1
	return -1


func _count(w: Wanted, type: String) -> int:
	return w.events.filter(func(ev: Dictionary) -> bool: return ev.type == type).size()


# ---- raise rules -------------------------------------------------------------------------------------------------

func test_raise_table() -> void:
	# [name, start level, crime, want level after]
	var rows: Array = [
		["assault seen", 0, _crime("assault", true), 1],
		["civilian hurt +1", 1, _crime("civilian_hurt", true), 2],
		["civilian killed at least 2", 0, _crime("civilian_killed", true), 2],
		["shot in public +1", 0, _crime("shot_public", true), 1],
		["shot near police +2", 0, _crime("shot_public", true, [], P0, true), 2],
		["police hurt at least 3", 0, _crime("police_hurt", true), 3],
		["red light unseen 0", 0, _crime("red_light", false, ["w1", "w2"]), 0],
		["red light seen +1", 0, _crime("red_light", true), 1],
		["wrong side seen +1", 1, _crime("wrong_side", true), 2],
	]
	t.ok(rows.size() == 9, "the raise table has 9 cases")
	for r: Array in rows:
		var w := Wanted.new()
		w.restore(int(r[1]), P0)
		w.report_crime(r[2])
		t.ok(w.level() == int(r[3]), "%s: level %d -> %d (got %d)" % [r[0], r[1], r[3], w.level()])
	# The unseen red light with witnesses makes no call: still 0 after 6 s.
	var rl := Wanted.new()
	rl.report_crime(_crime("red_light", false, ["w1"]))
	t.ok(rl.pending_calls().is_empty(), "an unseen red light makes no witness call")
	_run(rl, 6 * HZ, {"player": P0})
	t.ok(rl.level() == 0, "an unseen red light stays at 0 after 6 s")
	var ws := Wanted.new()
	ws.report_crime(_crime("wrong_side", false, ["w1"]))
	_run(ws, 6 * HZ, {"player": P0})
	t.ok(ws.level() == 0, "unseen wrong side riding stays at 0")
	# at least, not plus: a kill at level 1 is 2, at level 3 it stays 3; police hurt at 2 is 3; the cap is 3.
	var c := Wanted.new()
	c.restore(1, P0)
	c.report_crime(_crime("civilian_killed", true))
	t.ok(c.level() == 2, "a kill at level 1 sets 2 (got %d)" % c.level())
	c.restore(3, P0)
	c.report_crime(_crime("civilian_killed", true))
	t.ok(c.level() == 3, "a kill at level 3 keeps 3")
	c.restore(2, P0)
	c.report_crime(_crime("police_hurt", true))
	t.ok(c.level() == 3, "police hurt at 2 sets 3")
	c.report_crime(_crime("shot_public", true, [], P0, true))
	t.ok(c.level() == 3 and c.max_level == 3, "the level stops at max_level 3 (rows 4 and 5 wait)")
	# A seen crime centres the circle on its place and the state is SEEN.
	var s := Wanted.new()
	s.report_crime(_crime("assault", true, [], _at(40.0, -12.0)))
	t.ok(s.state() == Wanted.SEEN and s.circle().centre == _at(40.0, -12.0), "a seen crime: SEEN, circle on its place")
	t.ok(_count(s, "wanted:raised") == 1, "one wanted:raised event")


func test_witness_call_after_5_s() -> void:
	var w := Wanted.new()
	var place := _at(100.0, 50.0)
	w.report_crime(_crime("civilian_hurt", false, ["w1"], place))
	t.ok(w.level() == 0 and w.pending_calls().size() == 1, "an unseen crime with a witness is a pending call")
	var near := {"player": _at(110.0, 50.0), "witnesses": {"w1": _at(120.0, 50.0)}}
	_run(w, 60, near)
	var call: Dictionary = w.pending_calls()[0]
	t.ok(call.witness == "w1", "pending_calls names the caller (got %s)" % call.witness)
	t.near(float(call.left), 4.0, 1e-6, "seconds left after 1 s")
	var at := _run(w, 5 * HZ, near)
	t.ok(at == 4 * HZ, "the call raises at 5.0 s: tick %d of the run after 1 s (got %d)" % [4 * HZ, at])
	t.ok(w.level() == 1 and w.pending_calls().is_empty(), "the call raised the level to 1")
	t.ok(w.state() == Wanted.SEARCHING and w.circle().centre == place, "a phoned-in crime: SEARCHING round the crime place")
	# Past 60 m before the call ends: dropped.
	var d := Wanted.new()
	d.report_crime(_crime("assault", false, ["w1"], P0))
	_run(d, 2 * HZ, {"player": _at(0.0, 0.0), "witnesses": {"w1": _at(30.0, 0.0)}})
	var dropped := _run(d, 6 * HZ, {"player": _at(0.0, 0.0), "witnesses": {"w1": _at(60.5, 0.0)}})
	t.ok(dropped == -1 and d.level() == 0, "a witness 60.5 m away drops the call (level %d)" % d.level())
	t.ok(d.pending_calls().is_empty() and _count(d, "wanted:call_dropped") == 1, "the dropped call is gone")
	# At exactly 60 m the call holds; with two witnesses the one in range calls.
	var e := Wanted.new()
	e.report_crime(_crime("assault", false, ["w1"], P0))
	t.ok(_run(e, 5 * HZ, {"player": P0, "witnesses": {"w1": _at(0.0, 60.0)}}) == 5 * HZ, "a witness at 60 m calls at tick 300")
	var two := Wanted.new()
	two.report_crime(_crime("assault", false, ["w1", "w2"], P0))
	var s2 := {"player": P0, "witnesses": {"w1": _at(200.0, 0.0), "w2": _at(5.0, 0.0)}}
	two.tick(DT, s2)
	t.ok(two.pending_calls()[0].witness == "w2", "the witness in range is the caller")
	t.ok(_run(two, 5 * HZ, s2) == 5 * HZ - 1, "two witnesses, one in range: the call still lands at 5 s")
	# A crime the police saw makes no call.
	var p := Wanted.new()
	p.report_crime(_crime("assault", true, ["w1"]))
	t.ok(p.pending_calls().is_empty() and p.level() == 1, "a crime police saw raises at once, no call")


# ---- escape ------------------------------------------------------------------------------------------------------

func test_escape_by_level() -> void:
	var radius := {1: 150.0, 2: 250.0, 3: 400.0}
	var clear := {1: 15, 2: 30, 3: 45}
	for lv: int in [1, 2, 3]:
		var w := Wanted.new()
		w.restore(lv, P0)
		w.tick(DT, {"player": P0, "seen_by": ["u1"]})
		t.ok(w.state() == Wanted.SEEN, "level %d: SEEN while a unit has line of sight" % lv)
		t.near(float(w.circle().radius), radius[lv], 1e-9, "level %d circle radius" % lv)
		var out := {"player": _at(radius[lv] + 1.0, 0.0)}
		var at := _run(w, (clear[lv] + 1) * HZ, out)
		t.ok(w.state() == Wanted.CLEAR and w.level() == 0, "level %d clears" % lv)
		t.ok(at == clear[lv] * HZ, "level %d clears at %d s unseen outside: tick %d (got %d)" % [lv, clear[lv], clear[lv] * HZ, at])
		# Inside the circle the count does not run.
		var i := Wanted.new()
		i.restore(lv, P0)
		var inside := {"player": _at(radius[lv] - 1.0, 0.0)}
		_run(i, (clear[lv] + 10) * HZ, inside)
		t.ok(i.level() == lv and i.state() == Wanted.SEARCHING, "level %d holds inside the circle" % lv)
		t.near(float(i.circle().unseen), 0.0, 1e-9, "level %d: the count does not run inside" % lv)


func test_sighting_restarts_the_count() -> void:
	var w := Wanted.new()
	w.report_crime(_crime("assault", true, [], P0))
	var out := {"player": _at(200.0, 0.0)}
	t.ok(_run(w, 14 * HZ, out) == -1, "level 1 still on after 14 s outside")
	t.near(float(w.circle().unseen), 14.0, 1e-6, "14 s counted")
	var q := _at(500.0, 300.0)
	w.tick(DT, {"player": q, "seen_by": ["u7"]})
	t.ok(w.state() == Wanted.SEEN and w.circle().centre == q, "a sighting at second 14 recentres the circle on the player")
	t.near(float(w.circle().unseen), 0.0, 1e-9, "and restarts the count")
	# The old place is now outside the new circle (583 m): the full 15 s runs again from here.
	var away := {"player": P0}
	var at := _run(w, 16 * HZ, away)
	t.ok(w.state() == Wanted.CLEAR and at == 15 * HZ, "15 s from the sighting, not 1 s (cleared at tick %d)" % at)
	t.ok(_count(w, "wanted:lost") >= 1 and _count(w, "wanted:cleared") == 1, "lost and cleared events")
	# The count holds while back inside, and runs again outside.
	var h := Wanted.new()
	h.restore(1, P0)
	_run(h, 10 * HZ, out)
	_run(h, 20 * HZ, {"player": _at(20.0, 0.0)})
	t.near(float(h.circle().unseen), 10.0, 1e-6, "inside the circle the count holds at 10 s")
	t.ok(_run(h, 6 * HZ, out) == 5 * HZ, "then 5 s more outside clears it")
	# A new crime while searching recentres too.
	var n := Wanted.new()
	n.restore(1, P0)
	_run(n, 10 * HZ, out)
	n.report_crime(_crime("assault", true, [], _at(900.0, 0.0)))
	t.ok(n.level() == 2 and n.circle().centre == _at(900.0, 0.0) and float(n.circle().unseen) == 0.0,
		"a new seen crime raises, recentres and restarts")


# ---- busted and wasted -------------------------------------------------------------------------------------------

func test_busted_on_foot() -> void:
	var held := {"player": P0, "officer_m": 1.5, "stopped": true}
	var w := Wanted.new()
	w.restore(1, P0)
	t.ok(_run_end(w, 4 * HZ, held) == 3 * HZ, "held 3 s on foot (officer 1.5 m, stopped): busted at tick 180")
	t.ok(w.outcome().kind == "busted", "the outcome is busted")
	var down := Wanted.new()
	down.restore(2, P0)
	t.ok(_run_end(down, 4 * HZ, {"player": P0, "officer_m": 2.0, "down": true}) == 3 * HZ, "down with an officer at 2 m: busted")
	for case: Array in [["officer at 2.5 m", {"player": P0, "officer_m": 2.5, "stopped": true}],
			["moving", {"player": P0, "officer_m": 1.0, "stopped": false}],
			["no officer", {"player": P0, "stopped": true}]]:
		var n := Wanted.new()
		n.restore(1, P0)
		t.ok(_run_end(n, 6 * HZ, case[1]) == -1, "%s: never busted" % case[0])
	var z := Wanted.new()
	t.ok(_run_end(z, 6 * HZ, held) == -1, "at level 0 nobody busts the player")
	# A break in the hold restarts it.
	var b := Wanted.new()
	b.restore(1, P0)
	_run_end(b, 2 * HZ, held)
	b.tick(DT, {"player": P0, "officer_m": 1.5, "stopped": false})
	t.ok(_run_end(b, 3 * HZ, held) == 3 * HZ, "a hold broken at 2 s needs 3 s again")


func test_busted_boxed_in_a_vehicle() -> void:
	var boxed := {"player": P0, "in_vehicle": true, "boxed": true, "stopped": true}
	var w := Wanted.new()
	w.restore(2, P0)
	t.ok(_run_end(w, 4 * HZ, boxed) == 3 * HZ, "boxed in a stopped vehicle for 3 s: busted at tick 180")
	var m := Wanted.new()
	m.restore(2, P0)
	t.ok(_run_end(m, 6 * HZ, {"player": P0, "in_vehicle": true, "boxed": true, "stopped": false}) == -1,
		"boxed but still moving: never busted")
	var o := Wanted.new()
	o.restore(2, P0)
	t.ok(_run_end(o, 6 * HZ, {"player": P0, "in_vehicle": true, "officer_m": 1.0, "stopped": true}) == -1,
		"in a stopped vehicle, not boxed, an officer near: not the foot rule")


func test_outcome_wake_and_save_ledger() -> void:
	var w := Wanted.new()
	t.ok(w.wakes.size() == 8, "4 stations and 4 hospitals in the data list (got %d)" % w.wakes.size())
	# Busted 30 m from Thana Qila Road (its pin snapped onto a lane, P2-1170): that station.
	var q := _wake(w, "thana_qila_road")
	t.ok(not is_nan(float(q.h)) and not is_nan(float(q.y)), "a snapped pin carries its lane height and heading")
	var by_qila := _at(float(q.x) + 30.0, float(q.z))
	w.restore(1, P0)
	_run_end(w, 4 * HZ, {"player": by_qila, "officer_m": 1.0, "stopped": true})
	var o := w.outcome()
	t.ok(o.wake.id == "thana_qila_road" and o.wake.kind == "station", "busted: the nearest station (got %s)" % o.wake.id)
	t.near(float(o.wake.distance), 30.0, 1e-3, "the wake is 30 m away")
	# Every place of a grid: the pick is the true nearest of its kind.
	var bad := 0
	for gx in range(-6000, 6001, 1500):
		for gz in range(-8000, 6001, 1500):
			var p := _at(float(gx), float(gz))
			for kind: String in ["station", "hospital"]:
				var got := w.nearest(kind, p)
				for r: Dictionary in w.wakes:
					if r.kind == kind and Vector2(r.x - gx, r.z - gz).length() < float(got.distance) - 1e-6:
						bad += 1
	t.ok(bad == 0, "nearest() picks the true nearest on a grid (%d misses)" % bad)
	# Settle the bust through the save: 10 percent and the guns.
	var save := Save.new(Check.tmp_dir("wanted_settle"))
	save.new_game()
	save.apply_lead("driver", {"weapons": ["pistol", "lathi", {"id": "revolver"}], "wanted": 1})
	var r := w.settle(save, "driver")
	t.ok(save.money("driver") == 270 and int(r.lost) == 30, "busted takes 10 percent: 300 -> %d" % save.money("driver"))
	var last: Dictionary = save.state_of("driver").ledger[-1]
	t.ok(int(last.d) == -30 and last.why == "busted", "through the ledger (%s)" % [last])
	t.ok(save.state_of("driver").weapons == ["lathi"] and r.guns == ["pistol", "revolver"], "the guns are taken, the lathi kept (%s)" % [save.state_of("driver").weapons])
	t.ok(int(save.state_of("driver").wanted) == 0 and w.level() == 0 and w.outcome().is_empty(), "wanted 0 after the wake")
	# Wasted at level 0 by the Shanti Seva hospital: the hospital, 10 percent, guns kept.
	save.apply_lead("driver", {"weapons": ["pistol"]})
	var h := _wake(w, "shanti_seva")
	t.ok(_run_end(w, 2, {"player": _at(float(h.x), float(h.z) - 20.0), "health": 0.0}) == 1, "health 0: wasted at once")
	t.ok(w.outcome().kind == "wasted" and w.outcome().wake.id == "shanti_seva", "wasted: the nearest hospital (%s)" % w.outcome().wake.id)
	var r2 := w.settle(save, "driver")
	t.ok(save.money("driver") == 243 and int(r2.lost) == 27, "wasted takes 10 percent: 270 -> %d" % save.money("driver"))
	t.ok(save.state_of("driver").weapons == ["pistol"] and (r2.guns as Array).is_empty(), "wasted keeps the guns")
	t.ok(_count(w, "wanted:busted") == 1 and _count(w, "wanted:wasted") == 1 and _count(w, "wanted:settled") == 2, "events")
	# A purse under 10 rupees loses nothing and the ledger is not asked for 0.
	var poor := Save.new(Check.tmp_dir("wanted_poor"))
	poor.new_game()
	poor.ledger("driver", -295, "test_spend")
	w.restore(1, P0)
	_run_end(w, 4 * HZ, {"player": P0, "officer_m": 1.0, "stopped": true})
	var r3 := w.settle(poor, "driver")
	t.ok(int(r3.lost) == 0 and poor.money("driver") == 5 and poor.last_error == "", "Rs 5: nothing lost, no ledger error")


func _wake(w: Wanted, id: String) -> Dictionary:
	for r: Dictionary in w.wakes:
		if r.id == id:
			return r
	return {"x": 0.0, "z": 0.0, "y": NAN, "h": NAN}


# ---- data --------------------------------------------------------------------------------------------------------

func test_data_rows_and_check() -> void:
	var d := Wanted.load_rules()
	var errs := Wanted.validate(d)
	t.ok(errs.is_empty(), "wanted.json is valid (%s)" % " | ".join(PackedStringArray(errs)))
	var w := Wanted.new()
	t.ok(w.errors.is_empty() and w.max_level == 3 and (d.levels as Array).size() == 5, "rows 1 to 5, max_level 3")
	for name: String in d.crimes:
		t.ok(name in ["assault", "civilian_hurt", "civilian_killed", "shot_public", "shot_near_police", "police_hurt",
			"red_light", "wrong_side"], "crime row %s is a known kind" % name)
	# Respect rule: an invented force, no real unit names.
	for r: Dictionary in w.wakes:
		var n := String(r.name).to_lower()
		for real: String in ["delhi police", "pcr", "crime branch", "special cell", "aiims", "safdarjung", "lnjp", "kotwali"]:
			t.ok(not n.contains(real), "%s carries no real name (%s)" % [r.id, real])
	var bad := d.duplicate(true)
	bad.levels[1].radiusM = 0
	bad.levels[2].level = 7
	bad.maxLevel = 9
	bad.crimes["assault"] = {}
	bad.witness.callS = -1
	bad.outcome.moneyShare = 2.0
	bad.stations = []
	bad.hospitals[0].erase("lat")
	bad.hospitals[1].erase("h")
	var got := " | ".join(PackedStringArray(Wanted.validate(bad)))
	for want: String in ["levels[1].radiusM", "levels[2]: level must be 3", "maxLevel", "crimes.assault", "witness.callS",
			"outcome.moneyShare: at most 1", "stations: at least one", "hospitals[0]",
			"hospitals[1]: a snapped row needs x, z and h"]:
		t.ok(got.contains(want), "validate names %s (%s)" % [want, got])
	# The response rows the pursuit task reads.
	w.restore(1, P0)
	t.ok(int(w.response().cars) == 1 and int(w.response().foot) > 0, "level 1: foot police and 1 car")
	w.restore(2, P0)
	t.ok(bool(w.response().barricade) and int(w.response().cars) == 2 and int(w.response().carsMax) == 3, "level 2: 2 or 3 cars and a barricade")
	w.restore(3, P0)
	t.ok(int(w.response().cars) == 4 and bool(w.response().armed), "level 3: 4 cars, armed")
	w.reset()
	t.ok(w.response().is_empty() and w.circle().is_empty(), "level 0: no response, no circle")

## Wanted in play (P2-1166, game/police/wanted_runtime.gd): the pure parts. Sight: 40 m and a 120 degree cone round
## the unit's facing (compass heading: 0 north -Z, east +X). The crime a player's hit sends: police_hurt on an officer,
## assault on a fighter that did not attack first or in police sight, nothing on one that attacked first unseen, and
## civilians left to the combat core. The wanted corner's state. The core's heard crime (a shot): raises at once and
## stays SEARCHING; seen it is SEEN; near police it is +2.
extends RefCounted

const Check := preload("res://tests/check.gd")
const Runtime := preload("res://police/wanted_runtime.gd")
const Wanted := preload("res://police/wanted_core.gd")

var t
var tree: SceneTree

const P0 := {"block": "", "x": 0.0, "z": 0.0}


func test_sight_cone_and_range() -> void:
	var eye := Vector3(0, 1.6, 0)
	var north := Runtime.facing(0.0)
	t.near(north.z, -1.0, 1e-6, "heading 0 faces north (-Z)")
	t.near(Runtime.facing(PI / 2).x, 1.0, 1e-6, "heading 90 degrees faces east (+X)")
	t.ok(Runtime.in_view(eye, north, Vector3(0, 1.6, -39.9)), "39.9 m straight ahead is seen")
	t.ok(not Runtime.in_view(eye, north, Vector3(0, 1.6, -40.1)), "40.1 m straight ahead is out of range")
	# 59 degrees off the facing is inside the 120 degree cone, 61 is not
	var r := 20.0
	var a59 := deg_to_rad(59.0)
	var a61 := deg_to_rad(61.0)
	t.ok(Runtime.in_view(eye, north, Vector3(sin(a59) * r, 1.6, -cos(a59) * r)), "59 degrees off is inside the cone")
	t.ok(not Runtime.in_view(eye, north, Vector3(sin(a61) * r, 1.6, -cos(a61) * r)), "61 degrees off is outside")
	t.ok(not Runtime.in_view(eye, north, Vector3(0, 1.6, 5)), "right behind is not seen")
	t.ok(Runtime.in_view(eye, Vector3(1, 0, 0), Vector3(30, 1.6, 0)), "a unit facing east sees east")


func test_hit_crime() -> void:
	t.ok(Runtime.hit_crime("officer", false, false) == "police_hurt", "a hit on an officer is police_hurt")
	t.ok(Runtime.hit_crime("officer", true, false) == "police_hurt", "even when the officer attacked first")
	t.ok(Runtime.hit_crime("basic", false, false) == "assault", "a thug that did not attack first: assault")
	t.ok(Runtime.hit_crime("basic", true, false) == "", "a thug that attacked first, unseen: self defence")
	t.ok(Runtime.hit_crime("basic", true, true) == "assault", "any fight police see is assault")
	t.ok(Runtime.hit_crime("civilian", false, true) == "", "civilians are the combat core's crime:report")
	t.ok(Runtime.hit_crime("child", false, true) == "", "children too")
	# P2-1169: one assault per incident whoever the victims; police_hurt one per officer
	t.ok(Runtime.incident_key("assault", "thug_a") == Runtime.incident_key("assault", "thug_b"),
		"three thugs in one brawl are one assault incident (+1, not +3)")
	t.ok(Runtime.incident_key("police_hurt", "o1") != Runtime.incident_key("police_hurt", "o2"), "each officer hit is his own incident")


func test_hud_state() -> void:
	var s := Runtime.hud_state(0, Wanted.CLEAR, {"face": true})
	t.ok(s.level == 0 and not s.searching and (s.known as Array).is_empty(), "level 0: no stars, no chips")
	s = Runtime.hud_state(1, Wanted.SEEN, {"face": true, "clothes": true})
	t.ok(s.level == 1 and not s.searching and s.known == ["clothes", "face"], "seen: solid stars, the chips in order")
	s = Runtime.hud_state(2, Wanted.SEARCHING, {"vehicle": true, "face": true})
	t.ok(s.level == 2 and s.searching and s.known == ["face", "vehicle"], "searching: the stars blink")


func test_heard_shot() -> void:
	var w := Wanted.new()
	var up := w.report_crime({"kind": "shot_public", "heard": true, "place": P0, "near_police": false, "witnesses": []})
	t.ok(up == 1 and w.level() == 1 and w.state() == Wanted.SEARCHING, "a heard shot with no police near: +1, searching")
	w = Wanted.new()
	w.report_crime({"kind": "shot_public", "heard": true, "place": P0, "near_police": true, "witnesses": []})
	t.ok(w.level() == 2 and w.state() == Wanted.SEARCHING, "near police (40 m): +2")
	w = Wanted.new()
	w.report_crime({"kind": "shot_public", "heard": true, "seen_by_police": true, "place": P0, "near_police": true})
	t.ok(w.level() == 2 and w.state() == Wanted.SEEN, "seen: +2 and SEEN")
	w = Wanted.new()
	w.report_crime({"kind": "red_light", "heard": true, "place": P0})
	t.ok(w.level() == 0, "a police only crime is never raised by heard")
	w = Wanted.new()
	w.report_crime({"kind": "shot_public", "place": P0, "witnesses": []})
	t.ok(w.level() == 0, "without heard an unseen crime with no witness stays 0")


func test_heard_escape_counts() -> void:
	# the escape after a heard shot: the circle is round the shot; outside it unseen, level 1 clears on tick 900
	var w := Wanted.new()
	w.report_crime({"kind": "shot_public", "heard": true, "place": P0, "near_police": false})
	var out := {"player": {"block": "", "x": 200.0, "z": 0.0}, "seen_by": []}
	var n := 0
	while w.level() > 0 and n < 2000:
		w.tick(1.0 / 60.0, out)
		n += 1
	t.ok(n == 900, "cleared after %d ticks outside 150 m (want 900, 15 s)" % n)


## P2-1170: the wake's pure parts. Outside a mission an outcome fades (1 s to black), moves on the black and rises in
## 0.6 s; inside a mission (starting, running, failed, retrying) it is the mission's fail; the card's title is in at 0.25 s.
func test_wake_phases_and_black() -> void:
	const Wake := preload("res://police/wanted_wake.gd")
	const Card := preload("res://ui/hud/wake_card.gd")
	t.ok(Wake.phase_of("", "") == "", "no outcome: nothing")
	t.ok(Wake.phase_of("busted", "") == "fade" and Wake.phase_of("wasted", "completed") == "fade"
		and Wake.phase_of("busted", "idle") == "fade", "outside a mission: the wake")
	for st: String in ["starting", "running", "failed", "retrying"]:
		t.ok(Wake.phase_of("busted", st) == "mission" and Wake.phase_of("wasted", st) == "mission", "mission %s: its fail" % st)
	t.near(Wake.black_at("fade", 0.0), 0.0, 1e-6, "the fade starts clear")
	t.near(Wake.black_at("fade", 0.5), 0.5, 1e-6, "half black at 0.5 s")
	t.near(Wake.black_at("fade", 1.2), 1.0, 1e-6, "black at 1 s and after")
	t.near(Wake.black_at("move", 0.0), 1.0, 1e-6, "black while the player is moved")
	t.near(Wake.black_at("rise", 0.3), 0.5, 1e-6, "the black lifts over 0.6 s")
	t.near(Wake.black_at("rise", 0.7), 0.0, 1e-6, "clear after the rise")
	t.near(Wake.black_at("", 0.0), 0.0, 1e-6, "clear with no phase")
	t.near(Card.title_alpha(0.0), 0.0, 1e-6, "the title starts hidden")
	t.near(Card.title_alpha(0.125), 0.5, 1e-6, "half in at 0.125 s")
	t.near(Card.title_alpha(1.0), 1.0, 1e-6, "in by 0.25 s")


## The card in the tree: the words from ui.csv, in the hud_cover group while shown, out of it once hidden.
func test_wake_card_words() -> void:
	const Card := preload("res://ui/hud/wake_card.gd")
	var c := Card.new()
	tree.root.add_child(c)
	c.show_card("busted")
	var i: Dictionary = c.info()
	t.ok(i.visible and i.title == "Busted" and String(i.sub).contains("station") and c.is_in_group("hud_cover"),
		"busted: 'Busted' and its line, covering the HUD (%s)" % [i])
	c.step(0.5, 0.5)
	t.near(float(c.info().black), 0.5, 1e-6, "the black follows the step")
	c.show_card("wasted")
	t.ok(c.info().title == "Wasted" and String(c.info().sub).contains("hospital"), "wasted: 'Wasted' and its line")
	c.hide_card()
	t.ok(not c.visible and not c.is_in_group("hud_cover"), "hidden: off the HUD cover")
	c.free()

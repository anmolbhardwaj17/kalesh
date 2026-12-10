## The mission givers (P2-1073, GAMEPLAY_TRACK.md GP-10): the pure logic of game/missions/givers_model.gd (who is
## offered for which lead, the ring, the talk that starts its mission on the tick its last line ends, the phone queue:
## the delay, 6 s a text, a queue of 3, held under a card, the reply) and the giver data of the mission files (the
## schema's giver block, the lines named exist in their set).
extends RefCounted

const Model := preload("res://missions/givers_model.gd")
const Schema := preload("res://missions/mission_schema.gd")
const LinesModel := preload("res://missions/lines_model.gd")
const Givers := preload("res://missions/givers.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree


static func _m(id: String, lead: String, giver: Dictionary) -> Dictionary:
	return {"id": id, "lead": lead, "giver": giver}


static func _sample() -> Array:
	return [
		_m("DRV0", "driver", {"kind": "talk", "who": "elder", "place": {"block": "", "x": 0, "z": 0}}),
		_m("DRV1", "driver", {"kind": "phone", "who": "elder", "after": "DRV0"}),
		_m("DRV0T", "driver", {"kind": "phone", "who": "test"}),
		_m("COP0", "cop", {"kind": "talk", "who": "duty_officer", "place": {"block": "", "x": 5, "z": 0}}),
	]


func test_offers_follow_the_lead_and_the_order() -> void:
	var ids := func(a: Array) -> Array: return a.map(func(m: Dictionary) -> String: return str(m.id))
	t.ok(ids.call(Model.offers(_sample(), "driver", {}, false)) == ["DRV0"], "a new driver is offered DRV0 only (no test stub, DRV1 waits for DRV0)")
	t.ok(ids.call(Model.offers(_sample(), "cop", {}, false)) == ["COP0"], "the cop is offered only the cop's giver")
	t.ok(ids.call(Model.offers(_sample(), "fixer", {}, false)) == [], "a lead with no giver is offered nothing")
	var passed := {"DRV0": {"passes": 1}}
	t.ok(ids.call(Model.offers(_sample(), "driver", passed, false)) == ["DRV1"], "after DRV0 the phone mission DRV1 is offered, DRV0 no more")
	t.ok(Model.offers(_sample(), "driver", {}, true).is_empty(), "nothing is offered while a mission runs")
	t.ok(ids.call(Model.offers(_sample(), "driver", {"DRV0": {"passes": 0}}, false)) == ["DRV0"], "a record with 0 passes is not passed")


func test_ring() -> void:
	t.ok(Model.in_ring(2.9, "foot", 1.4), "on foot within 3 m is in the ring, walking")
	t.ok(not Model.in_ring(3.1, "foot", 0.0), "on foot past 3 m is out")
	t.ok(Model.in_ring(4.2, "vehicle", 0.2), "a stopped vehicle within 4.5 m is in the ring")
	t.ok(not Model.in_ring(4.2, "vehicle", 3.0), "a moving vehicle is not")
	t.ok(not Model.in_ring(4.7, "vehicle", 0.0), "a vehicle past 4.5 m is not")
	t.ok(absf(Model.prompt_dist(4.0, "vehicle") - 2.5) < 1e-6 and Model.prompt_dist(2.0, "foot") == 2.0, "the prompt distance takes the slack off in a vehicle only")


## Lines through the real line model: the mission starts on the step the last line ends (within 1 tick).
func test_talk_starts_the_mission_when_the_last_line_ends() -> void:
	var lm := LinesModel.new()
	var ends: Array = []
	var clock := [0.0]
	lm.sink = func(type: String, d: Dictionary) -> void:
		if type == "dialogue:end":
			ends.append(clock[0])
	var ids := ["a", "b", "c"]
	for i in ids.size():
		lm.play({"id": ids[i], "speaker": "Chacha", "hi": "x", "romanized": "x", "en": "x", "voice": "v", "sec": 1.5 + i}, LinesModel.TALK)
	var g := Model.new()
	t.ok(g.talk_begin("DRV0", ids), "the talk begins")
	t.ok(not g.talk_begin("DRV0", ids), "a second E during the talk does nothing")
	var started := -1.0
	for i in int(10.0 / DT):
		clock[0] += DT
		lm.step(DT)
		var busy := not lm.current.is_empty() and ids.has(str(lm.current.id))
		if g.talk_step(DT, busy) == "DRV0":
			started = clock[0]
			break
	t.ok(ends.size() == 1 and started >= 0.0, "the talk ended and the mission started (end %s, start %.3f)" % [ends, started])
	t.ok(started >= 0.0 and absf(started - float(ends[0])) <= DT + 1e-6, "the start is within one tick of the last line (%.3f vs %s)" % [started, ends])
	t.ok(absf(started - 7.5) < 0.05, "three lines of 1.5, 2.5 and 3.5 s: the start at 7.5 s (%.3f)" % started)
	t.ok(g.talk.is_empty() and g.talks == 1, "the talk is over")


func test_a_talk_with_no_lines_still_starts() -> void:
	var g := Model.new()
	g.talk_begin("COP0", [])
	var got := ""
	var steps := 0
	while got == "" and steps < 200:
		got = g.talk_step(DT, false)
		steps += 1
	t.ok(got == "COP0" and steps * DT <= 0.55, "no line played: the mission starts after 0.5 s (%d steps)" % steps)


func test_phone_text_times_and_queue() -> void:
	var g := Model.new()
	var l1 := {"id": "t1", "speaker": "Chacha"}
	var l2 := {"id": "t2", "speaker": "Unknown"}
	g.phone_offers([{"id": "DRV1", "lines": [l1, l2]}])
	var first := -1.0
	var s := 0.0
	while s < 10.0:
		s += DT
		g.phone_step(DT, false)
		if first < 0.0 and not g.showing.is_empty():
			first = s
	t.ok(absf(first - Model.TEXT_DELAY_S) < 2.0 * DT, "the first text shows after the 2 s delay (%.3f)" % first)
	# the first shows 6 s, then the second
	var g2 := Model.new()
	g2.phone_offers([{"id": "DRV1", "lines": [l1, l2]}])
	var shown_t := {}
	s = 0.0
	while s < 20.0:
		s += DT
		g2.phone_step(DT, false)
		if not g2.showing.is_empty():
			var id := str(g2.showing.line.id)
			shown_t[id] = float(shown_t.get(id, 0.0)) + DT
	t.ok(absf(float(shown_t.get("t1", 0.0)) - Model.TEXT_S) < 2.0 * DT, "the first text stays 6 s (%.3f)" % float(shown_t.get("t1", 0.0)))
	t.ok(absf(float(shown_t.get("t2", 0.0)) - Model.TEXT_S) < 2.0 * DT, "the second text follows and stays 6 s (%.3f)" % float(shown_t.get("t2", 0.0)))
	t.ok(g2.showing.is_empty() and g2.queue.is_empty(), "unanswered, both are gone after 14 s")


func test_phone_is_held_under_a_card_and_the_reply_starts() -> void:
	var g := Model.new()
	g.phone_offers([{"id": "DRV1", "lines": [{"id": "t1"}, {"id": "t2"}]}])
	for i in int(5.0 / DT):
		g.phone_step(DT, true)
	t.ok(g.showing.is_empty() and g.queue.is_empty(), "under a card for 5 s no text comes")
	for i in int(2.5 / DT):
		g.phone_step(DT, false)
	t.ok(not g.showing.is_empty(), "the card gone, the text comes after the delay")
	var at := float(g.showing.shown)
	for i in int(3.0 / DT):
		g.phone_step(DT, true)
	t.ok(absf(float(g.showing.shown) - at) < 1e-6, "a card on screen does not age the text")
	t.ok(g.reply(true) == "", "the reply does nothing while blocked")
	t.ok(g.reply(false) == "DRV1", "the reply key starts the text's mission")
	t.ok(g.showing.is_empty() and g.queue.is_empty(), "the reply drops the mission's other texts")
	t.ok(g.reply(false) == "", "no text, no reply")


func test_queue_of_three() -> void:
	var g := Model.new()
	for i in 5:
		g.push_text("M%d" % i, {"id": "x%d" % i})
	t.ok(g.queue.size() == Model.TEXT_QUEUE and g.dropped == 2, "at most 3 wait; the oldest two dropped (%d, %d)" % [g.queue.size(), g.dropped])
	t.ok(str(g.queue[0].mission) == "M2", "the newest three stay")


func test_phone_offer_gone_drops_its_texts_and_retexts_later() -> void:
	var g := Model.new()
	g.phone_offers([{"id": "DRV1", "lines": [{"id": "t1"}]}])
	for i in int(3.0 / DT):
		g.phone_step(DT, false)
	t.ok(not g.showing.is_empty(), "the text shows")
	g.phone_offers([])
	t.ok(g.showing.is_empty() and g.phone.is_empty(), "an offer that went (started elsewhere) takes its text")
	var g2 := Model.new()
	g2.phone_offers([{"id": "DRV1", "lines": [{"id": "t1"}]}])
	var count := 0
	var was := false
	for i in int((Model.RETEXT_S + 10.0) / 0.1):
		g2.phone_step(0.1, false)
		var on := not g2.showing.is_empty()
		if on and not was:
			count += 1
		was = on
	t.ok(count == 2, "an unanswered offer texts again after %d s (%d texts)" % [int(Model.RETEXT_S), count])


## The giver data of the mission files: the schema takes it, the lines it names are in their set, and every talk
## giver has a place; DRV0 is the stand elder's talk, DRV1 Chacha's texts after DRV0.
func test_giver_data() -> void:
	var missions := Givers.read_missions("res://data/missions/")
	var by := {}
	for m: Dictionary in missions:
		by[str(m.id)] = m
	t.ok(by.has("M01") and by.has("DRV0") and by.has("DRV1") and by.has("COP0"), "M01, DRV0, DRV1 and COP0 are read")
	var j := JSON.new()
	j.parse(FileAccess.get_file_as_string("res://data/lines/givers.json"))
	var lines := LinesModel.index(j.data)
	for id in ["M01", "DRV0", "DRV1", "COP0"]:
		var d: Variant = Schema.read(id)
		t.ok(d is Dictionary and Schema.check(d).is_empty(), "%s passes the schema (%s)" % [id, Schema.check(d) if d is Dictionary else "no file"])
		var g: Dictionary = by.get(id, {}).get("giver", {})
		for k in ["lines", "texts"]:
			if g.has(k):
				for lid: Variant in g[k].ids:
					t.ok(lines.has(str(lid)), "%s giver %s line %s is in the givers set" % [id, k, lid])
	# P2-1076: the elder gives M01 (DRV0 stood in for it until M01 had its data)
	t.ok(str(by.M01.giver.kind) == "talk" and str(by.M01.giver.who) == "elder" and (by.M01.giver.lines.ids as Array).size() == 5,
		"M01 is given by the elder's 5 talk lines")
	t.ok(str(by.DRV1.giver.kind) == "phone" and str(by.DRV1.giver.after) == "DRV0" and (by.DRV1.giver.texts.ids as Array).size() == 2,
		"DRV1 comes by 2 phone texts after DRV0")
	var bad := (Schema.read("DRV0") as Dictionary).duplicate(true)
	bad.giver = {"kind": "talk", "who": "elder", "place": {"block": "centre", "x": 1, "z": 2}, "texts": {"set": "givers", "ids": []}}
	t.ok(Schema.check(bad).any(func(r: Dictionary) -> bool: return r.rule == "giver"), "a talk giver with texts is refused")
	bad.giver = {"kind": "phone", "who": "elder", "texts": {"set": ""}}
	t.ok(Schema.check(bad).any(func(r: Dictionary) -> bool: return r.rule == "giver"), "texts without a set and ids are refused")
	bad.giver = {"kind": "talk", "who": "elder", "place": {"block": "centre", "x": 1, "z": 2}, "heading": 400}
	t.ok(Schema.check(bad).any(func(r: Dictionary) -> bool: return r.rule == "giver"), "a heading past 360 is refused")


func test_wanted() -> void:
	t.ok(Givers.wanted(PackedStringArray([])), "on in play")
	t.ok(not Givers.wanted(PackedStringArray(["--verify"])), "off under --verify")
	t.ok(Givers.wanted(PackedStringArray(["--verify", "--givers=on"])), "on under --verify with --givers=on")
	t.ok(not Givers.wanted(PackedStringArray(["--givers=off"])), "off with --givers=off")

## The world button prompt like GTA VI (P2-1118; harness/design/HUD_GTA6_REFERENCE.md "Owner direction 2026-12-10",
## caption_and_prompt.png "OPEN FOR LUCIA"): the ring glyph comes from the InputMap so a remap shows on the next frame,
## a pad in use shows the pad ring, the words come from the ui.csv prompt_* rows with the name filled in, in capitals with
## no panel, at most 2 verb rows, the placement beside the target, a person's chest target and a busy person's dot.
extends RefCounted

const Prompt := preload("res://ui/hud/hud_prompt.gd")
const Model := preload("res://ui/hud/hud_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const Style := preload("res://ui/hud/hud_style.gd")

var t
var tree: SceneTree


func _rows() -> VBoxContainer:
	var v := VBoxContainer.new()
	tree.root.add_child(v)
	return v


static func _key_of(rows: VBoxContainer, i: int) -> String:
	return ((rows.get_child(i).get_child(0) as Control).get_child(0) as Label).text


static func _ring_of(rows: VBoxContainer, i: int) -> String:
	return str((rows.get_child(i).get_child(0) as Control).get_meta("ring", ""))


func test_words_from_prompt_rows() -> void:
	t.ok(Words.word("prompt_talk_to") == "Talk to %s", "ui.csv has the row prompt_talk_to (%s)" % Words.word("prompt_talk_to"))
	t.ok(Prompt.words({"action": "interact", "verb": "verb_talk"}, "Chacha") == "Talk to Chacha", "talk fills the name (%s)"
		% Prompt.words({"action": "interact", "verb": "verb_talk"}, "Chacha"))
	t.ok(Prompt.words({"action": "enter_exit", "verb": "verb_get_in"}, Prompt.thing("auto_rickshaw")) == "Get in Auto",
		"get in fills the vehicle (%s)" % Prompt.words({"action": "enter_exit", "verb": "verb_get_in"}, Prompt.thing("auto_rickshaw")))
	t.ok(Prompt.words({"verb": "verb_talk", "prompt": "prompt_open"}, "the gate") == "Open the gate", "a row's own prompt key wins")
	t.ok(Prompt.words({"verb": "verb_use"}, "Box") == Words.word("verb_use"), "a verb with no prompt row shows its verb word")
	t.ok(Prompt.words({"verb": "verb_talk"}, "") == "Talk to", "no name leaves no stray marker")


func test_remap_changes_the_ring_next_frame() -> void:
	var rows := _rows()
	var verbs := [{"action": "interact", "verb": "verb_talk"}]
	var saved := InputMap.action_get_events("interact")
	Prompt.fill_rows(rows, verbs, "Chacha", 1.0)
	t.ok(_key_of(rows, 0) == "E" and _ring_of(rows, 0) == "key_ring", "interact shows E in a key ring (%s, %s)" % [_key_of(rows, 0), _ring_of(rows, 0)])
	# the player remaps interact to G: the next frame's fill shows G
	InputMap.action_erase_events("interact")
	var g := InputEventKey.new()
	g.physical_keycode = KEY_G
	InputMap.action_add_event("interact", g)
	Prompt.fill_rows(rows, verbs, "Chacha", 1.0)
	t.ok(_key_of(rows, 0) == "G", "after the remap the ring shows G the next frame (%s)" % _key_of(rows, 0))
	InputMap.action_erase_events("interact")
	for e in saved:
		InputMap.action_add_event("interact", e)
	Prompt.fill_rows(rows, verbs, "Chacha", 1.0)
	t.ok(_key_of(rows, 0) == "E", "the map restored shows E again")
	var vl := rows.get_child(0).get_child(1) as Label
	t.ok(vl.text == "Talk to Chacha" and vl.uppercase, "the words read TALK TO CHACHA in capitals (%s)" % vl.text)
	var vf := vl.label_settings.font as FontVariation
	t.ok(vf != null and vf.base_font == Style.font("prompt", int(Style.style("prompt").weight)), "the words use the prompt style's font (Oswald 700)")
	t.ok(vl.label_settings.font_size == int(Prompt.WORDS_PX), "the words are %d px at 1080p (%d)" % [Prompt.WORDS_PX, vl.label_settings.font_size])
	t.ok(vl.label_settings.outline_size >= 1 and vl.label_settings.outline_color == Color.WHITE, "the words carry the thin white outline for weight")
	t.ok(Style.font("prompt", Prompt.WORDS_WEIGHT) != null and Prompt.WORDS_WEIGHT >= 700, "the words use Oswald's heaviest weight (700)")
	t.ok(Style.drawn_layers(vl.label_settings).size() > 0, "the words carry the soft shadow")
	t.ok(not vl.has_theme_stylebox_override("normal"), "no panel behind the words")
	var ring := rows.get_child(0).get_child(0) as Control
	t.ok(ring.get("ring") == "key_ring" and ring.custom_minimum_size.x == Prompt.RING_PX, "the ring is drawn in code at %d px" % Prompt.RING_PX)
	rows.free()


func test_pad_shows_the_pad_ring() -> void:
	var r := Prompt.ring_of("enter_exit", true)
	t.ok(r.ring == "pad_north" and r.key == "" and r.pad, "a pad in use: enter_exit shows the north pad ring (%s)" % [r])
	var kb := Prompt.ring_of("enter_exit", false)
	t.ok(kb.ring == "key_ring" and kb.key == "F" and not kb.pad, "on the keyboard: F in a key ring (%s)" % [kb])
	InputMap.add_action("p2_1118_probe")
	var b := InputEventJoypadButton.new()
	b.button_index = JOY_BUTTON_A
	InputMap.action_add_event("p2_1118_probe", b)
	var k := InputEventKey.new()
	k.physical_keycode = KEY_Q
	InputMap.action_add_event("p2_1118_probe", k)
	t.ok(Prompt.ring_of("p2_1118_probe", true).ring == "pad_south", "button A shows the south ring")
	t.ok(Prompt.ring_of("p2_1118_probe", false).key == "Q", "the same action on keys shows Q")
	InputMap.erase_action("p2_1118_probe")
	var none := Prompt.ring_of("interact", true)
	t.ok(none.ring == "key_ring" and none.key == "E", "an action with no pad button keeps its key ring under a pad (%s)" % [none])
	var rows := _rows()
	Prompt.fill_rows(rows, [{"action": "enter_exit", "verb": "verb_get_in"}], "Auto", 1.0, true)
	t.ok(_ring_of(rows, 0) == "pad_north" and not ((rows.get_child(0).get_child(0) as Control).get_child(0) as Label).visible,
		"the drawn row shows the pad ring with no letter")
	Prompt.fill_rows(rows, [{"action": "enter_exit", "verb": "verb_get_in"}], "Auto", 1.0, false)
	t.ok(_ring_of(rows, 0) == "key_ring" and _key_of(rows, 0) == "F", "a key press after it shows the key ring again")
	rows.free()


func test_at_most_two_verbs() -> void:
	var rows := _rows()
	var three := [{"action": "interact", "verb": "verb_talk"}, {"action": "enter_exit", "verb": "verb_get_in"},
		{"action": "interact", "verb": "verb_use"}]
	Prompt.fill_rows(rows, three, "Chacha", 1.0)
	var shown := rows.get_children().filter(func(c: Node) -> bool: return (c as Control).visible).size()
	t.ok(shown == Model.MAX_VERBS and Model.MAX_VERBS == 2, "3 verbs draw %d rows (at most 2)" % shown)
	var picked := Model.pick_usables([{"id": "x", "dist": 1.0, "verbs": three}])
	t.ok((picked.prompt.verbs as Array).size() == 2, "the picker keeps 2 verbs")
	Prompt.demo_verbs = three
	var demo := Prompt.with_demo(picked)
	t.ok((demo.prompt.verbs as Array).size() == 2, "the demo verb rows are cut to 2 too")
	t.ok(Prompt.with_demo({"dots": [], "prompt": {}}).prompt.is_empty(), "the demo rows never make a prompt on their own")
	Prompt.demo_verbs = []
	t.ok(Prompt.with_demo(picked) == picked, "an empty demo list leaves the prompt as it is")
	var ws := Prompt.words_settings(1.0, Prompt.WORDS_PX)
	var wplan := Style.edge_plan(Style.edge(), 1.0, ws.outline_size)
	t.ok(Style.drawn_layers(ws).size() == wplan.outlines.size() + wplan.shadows.size() and wplan.outlines.size() + wplan.shadows.size() > 0, "the words take the kit's one edge (%d layers drawn)" % Style.drawn_layers(ws).size())
	Prompt.fill_rows(rows, [three[0]], "Chacha", 1.0)
	shown = rows.get_children().filter(func(c: Node) -> bool: return (c as Control).visible).size()
	t.ok(shown == 1, "one verb draws one row")
	rows.free()


func test_place_beside_the_target() -> void:
	var screen := Vector2(1920, 1080)
	var mg := Vector2(57.6, 54.0)
	var size := Vector2(180, 30)
	var a := Prompt.place(Vector2(900, 500), 40.0, size, 30.0, screen, mg)
	t.ok(a.side == "right" and (a.pos as Vector2).is_equal_approx(Vector2(940, 485)), "the ring sits 40 px right of the target, centred on it (%s)" % [a])
	var b := Prompt.place(Vector2(1800, 500), 40.0, size, 30.0, screen, mg)
	t.ok(b.side == "left" and (b.pos as Vector2).x + size.x <= 1800.0 - 40.0 + 0.01, "near the right edge it flips to the left (%s)" % [b])
	var c := Prompt.place(Vector2(900, 10), 40.0, size, 30.0, screen, mg)
	t.ok((c.pos as Vector2).y >= mg.y, "it stays in the safe area (%s)" % [c])
	var d := Prompt.place(Vector2(900, 500), -15.0, size, 30.0, screen, mg)
	t.ok(is_equal_approx((d.pos as Vector2).x + 15.0, 900.0), "a thing's ring is centred on its target")
	# the player's body on the right side of the target: the prompt mirrors to the left, its words ending before it
	var e := Prompt.place(Vector2(900, 500), 40.0, size, 30.0, screen, mg, Rect2(950, 400, 80, 300))
	t.ok(e.side == "left" and is_equal_approx((e.pos as Vector2).x + size.x, 860.0), "it keeps off the player's body (%s)" % [e])
	var f := Prompt.place(Vector2(900, 500), 40.0, size, 30.0, screen, mg, Rect2(700, 400, 80, 300))
	t.ok(f.side == "right", "a body on the left leaves it on the right")
	t.ok(Prompt.overlap_px(Rect2(0, 0, 10, 10), Rect2(5, 5, 10, 10)) == 25.0 and Prompt.overlap_px(Rect2(0, 0, 10, 10), Rect2(10, 0, 5, 5)) == 0.0,
		"rect overlap in px squared")
	t.ok(Prompt.gap_px(Vector2(0, 0), Rect2(3, 4, 5, 5)) == 5.0 and Prompt.gap_px(Vector2(4, 5), Rect2(3, 4, 5, 5)) == 0.0, "point to rect gap")


func test_person_target_and_busy_dot() -> void:
	var n := Node.new()
	n.name = "Giver_X"
	var it: Dictionary = Prompt._usable_item(n, {"name": "Chacha", "verbs": [], "anchor": Vector3(1, 2.1, 3), "kind": "person",
		"feet": Vector3(1, 0, 3), "height": 1.64, "busy": true}, Vector3(1, 2.1, 3), 1.0)
	t.ok((it.target as Vector3).is_equal_approx(Vector3(1, 1.64 * Prompt.CHEST, 3)), "a person's prompt target is the chest (%s)" % [it.target])
	t.ok(it.kind == "person" and it.busy, "a person talking is busy")
	var thing: Dictionary = Prompt._usable_item(n, {"name": "Box", "verbs": []}, Vector3(5, 1, 5), 2.0)
	t.ok((thing.target as Vector3).is_equal_approx(Vector3(5, 1, 5)) and not thing.busy, "a thing's target is its anchor")
	var dots := Prompt.dot_items([it, thing])
	t.ok(dots.size() == 1 and dots[0].name == "Box", "the busy person's dot hides, the thing's stays (closes R-085)")
	t.ok(Prompt.CHEST < Prompt.HEAD_FROM, "the chest is under the head box")
	var dt := Prompt.door_target(Vector3(0, 0.9, 3), Vector3(2, 0.1, 3), 0.8)
	t.ok(dt.is_equal_approx(Vector3(2.0 - 2.0 * Prompt.DOOR_IN, 0.1 + 1.6 * Prompt.DOOR_UP, 3)),
		"a vehicle's prompt is on its side at the door, part way up the body (%s)" % [dt])
	n.free()


## P2-1125: a prompt on its object moves the least way off the drawn HUD groups (the M01 run had the auto's prompt over
## the minimap as the driver walked off), stays in the safe area, and stays put when it covers nothing.
func test_keep_out_of_groups() -> void:
	var screen := Vector2(1920, 1080)
	var mg := Vector2(57.6, 54.0)
	var minimap := Rect2(57.6, 853.0, 292.0, 172.0)
	var size := Vector2(176, 40)
	var free := Vector2(800, 600)
	t.ok(Prompt.keep_out(free, size, [minimap], screen, mg) == free, "a prompt clear of the groups stays put")
	var on := Vector2(70, 975)
	var q := Prompt.keep_out(on, size, [minimap], screen, mg)
	var r := Rect2(q, size)
	t.ok(not r.intersects(minimap), "a prompt over the minimap moves off it (%s)" % [r])
	t.ok(r.position.x >= mg.x - 0.01 and r.end.x <= screen.x - mg.x + 0.01 and r.position.y >= mg.y - 0.01
		and r.end.y <= screen.y - mg.y + 0.01, "it stays in the safe area (%s)" % [r])
	t.ok(q.distance_to(on) < 300.0, "it moves the short way (%.0f px)" % q.distance_to(on))
	var speed := Rect2(1640, 960, 222, 66)
	var hints := Rect2(1600, 860, 262, 90)
	var q2 := Prompt.keep_out(Vector2(1660, 940), size, [speed, hints], screen, mg)
	var r2 := Rect2(q2, size)
	t.ok(not r2.intersects(speed) and not r2.intersects(hints), "between two stacked groups it finds a clear place (%s)" % [r2])

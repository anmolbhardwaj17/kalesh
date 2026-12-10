## The HUD's text groups in the look kit (P2-1124, owner direction 2026-12-10): the pure parts of hud_text.gd (the
## money words, panels and kit families), phone_card.gd (the sender named once, R-084; one dark glass day and night) and hud_hints.gd (a hint's ring from the InputMap, the pill for a long key), and the HUD view at 1920x1080 in a
## vehicle: 0 panels on the tracker, timer, money, speed and hints, every text group in a kit font, and a remapped
## action's hint ring shows the new key the next frame.
extends RefCounted

const Hud := preload("res://ui/hud/hud.gd")
const Text := preload("res://ui/hud/hud_text.gd")
const Phone := preload("res://ui/hud/phone_card.gd")
const Hints := preload("res://ui/hud/hud_hints.gd")
const Style := preload("res://ui/hud/hud_style.gd")
const Minimap := preload("res://ui/hud/minimap.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree


func test_money_words() -> void:
	t.ok(Text.money_text("Rs", 407, 120, true) == "Rs 407  +120", "the balance and the change (%s)" % Text.money_text("Rs", 407, 120, true))
	t.ok(Text.money_text("Rs", 124500, -1200, true) == "Rs 1,24,500  -1,200", "Indian grouping and a loss")
	t.ok(Text.money_text("Rs", 950, 50, false) == "Rs 950", "no change once it has gone")


func test_sender_named_once() -> void:
	t.ok(Phone.sender_of("Chacha (message)") == "Chacha", "R-084: the speaker's (message) note is dropped (%s)" % Phone.sender_of("Chacha (message)"))
	t.ok(Phone.sender_of("Chacha") == "Chacha" and Phone.sender_of("  Pinky ") == "Pinky", "a plain name stays")
	t.ok(Phone.sender_of("") == "", "no speaker, no name")


func test_card_glass_pair() -> void:
	var day := Phone.glass_of(1.0)
	var night := Phone.glass_of(0.0)
	t.ok((day.tint as Color).is_equal_approx(Phone.CARD_DAY), "by day the dark navy grey glass (%s)" % day.tint)
	t.ok((night.tint as Color).is_equal_approx(Minimap.GLASS_NIGHT), "by night the minimap's soft navy (%s)" % night.tint)
	t.ok(Style.luminance(day.tint) < 0.25 and Style.luminance(night.tint) < 0.25, "one dark glass style day and night, white text reads on both (%.2f, %.2f)" % [Style.luminance(day.tint), Style.luminance(night.tint)])
	t.ok(float(day.worldGain) < 1.0, "the world behind is dimmed by day (%.2f)" % day.worldGain)


func test_panels_and_families() -> void:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", StyleBoxEmpty.new())
	t.ok(Text.panels_of(p) == 0, "an empty style is no panel")
	var st := StyleBoxFlat.new()
	st.bg_color = Color(0.1, 0.11, 0.12, 0.74)
	p.add_theme_stylebox_override("panel", st)
	t.ok(Text.panels_of(p) == 1, "the old grey panel counts")
	p.free()
	var l := Label.new()
	t.ok(Text.family_of(l) == "default" and not Text.is_kit("default"), "a label with no settings is the default font")
	for s: String in ["title", "goal", "readout", "timer", "money", "speed", "banner", "hint", "hint_dim", "label"]:
		Style.apply(l, s)
		t.ok(Text.is_kit(Text.family_of(l)), "style %s is a kit font (%s)" % [s, Text.family_of(l)])
	l.free()
	# the reader's rows: the tracker at about the caption size with its halo, no dim grey hint word
	t.ok(Style.px("goal") >= 22 and Style.layers_of("goal") == Style.halo_at(Style.day_now), "the tracker goal is caption sized with the caption halo")
	t.ok(Style.px("title") >= 18 and Style.layers_of("title") == Style.halo_at(Style.day_now) and Style.layers_of("timer") == Style.halo_at(Style.day_now), "the titles and the timer carry the halo")
	t.ok(Style.colour_of("hint_dim").is_equal_approx(Style.TEXT), "the Hindi hint word is white, not dim grey")


func test_hint_rings() -> void:
	var r := Hints.ring_of({"action": "enter_exit"}, false)
	t.ok(r.ring == "key_ring" and r.key == "F", "a key line is the key in a ring (%s)" % r)
	r = Hints.ring_of({"mouse": "left", "key": "hint_map_place_marker"}, false)
	t.ok(r.ring == "key_ring" and r.key != "", "a mouse line is its word in a ring (%s)" % r)
	var a := Hints.sig_of("vehicle", [{"action": "enter_exit"}], 1.0, false)
	t.ok(a != Hints.sig_of("vehicle", [{"action": "enter_exit"}], 1.0, true), "a pad in use changes what the stack shows")


## The view in a vehicle: the look read, the pill, and a remap followed the next frame.
func test_view_vehicle_look_and_remap() -> void:
	var root := tree.root
	var old_size := root.size
	root.size = Vector2i(1920, 1080)
	var sc := GDScript.new()
	sc.source_code = "extends Node3D\nvar speed := 6.0\nfunc foot_position() -> Vector3:\n\treturn global_position\n"
	sc.reload()
	var player := Node3D.new()
	player.set_script(sc)
	player.add_to_group("player")
	root.add_child(player)
	var hud: CanvasLayer = Hud.new()
	root.add_child(hud)
	await tree.process_frame
	hud.hints.model.set_bottom_right("on")
	hud.demo({"title": "mission_drv0", "goal": "goal_drv0_leave", "timer": 60.0, "money": 150})
	for i in 300:
		hud.model.step(DT)
		hud.motion.step(DT)
		hud.hints.tick(DT)
		if i % 20 == 0:
			await tree.process_frame
	hud.demo({"money": 40})
	for i in 30:
		hud.model.step(DT)
		hud.motion.step(DT)
		hud.hints.tick(DT)
	await tree.process_frame
	await tree.process_frame
	var info: Dictionary = hud.info()
	var lk: Dictionary = info.look
	var e: Dictionary = info.elements
	t.ok(str(hud.mode) == "vehicle" and e.tracker.visible and e.timer.visible and e.money.visible and e.speed.visible,
		"tracker, timer, money and speed show (%s %s %s %s %s)" % [hud.mode, e.tracker.visible, e.timer.visible, e.money.visible, e.speed.visible])
	t.ok(int(lk.greyPanels) == 0, "0 panels on the tracker, timer, money, speed and hints (%s)" % [lk.groups])
	t.ok((lk.offKit as Array).is_empty(), "every text group in a kit font (off: %s)" % [lk.offKit])
	t.ok(str(lk.groups.money.fonts) == str(["Russo One"]) and str(lk.groups.timer.fonts) == str(["Russo One"]),
		"the money and the timer in the kit's numerals (%s, %s)" % [lk.groups.money.fonts, lk.groups.timer.fonts])
	var hi: Dictionary = hud.hints.info()
	t.ok(bool(hi.visible) and int(hi.value.panels) == 0 and (hi.value.rings as Array).size() == 3, "3 hint lines with rings, no panel (%s)" % [hi.value.get("rings")])
	var rings: Array = hi.value.rings
	var space: Dictionary = rings[0]
	t.ok(str(space.key) == "Space" and float(space.rect[2]) > float(space.rect[3]) + 4.0, "the long key is a pill wider than tall (%s)" % [space])
	# remap the get out action to G: the ring shows G the next frame
	var old_events := InputMap.action_get_events("enter_exit")
	InputMap.action_erase_events("enter_exit")
	var ev := InputEventKey.new()
	ev.physical_keycode = KEY_G
	InputMap.action_add_event("enter_exit", ev)
	await tree.process_frame
	hi = hud.hints.info()
	var keys: Array = (hi.value.rings as Array).map(func(r: Dictionary) -> String: return str(r.key))
	t.ok(keys.has("G") and not keys.has("F"), "a remap shows in the ring the next frame (%s)" % [keys])
	InputMap.action_erase_events("enter_exit")
	for o: InputEvent in old_events:
		InputMap.action_add_event("enter_exit", o)
	hud.queue_free()
	player.queue_free()
	await tree.process_frame
	root.size = old_size

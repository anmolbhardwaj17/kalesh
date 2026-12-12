## Builds the HUD's nodes for the autoload Hud `h` (hud.gd; split from it in P2-1099): the root, the usable dots, the
## minimap slot, the banner, tracker, timer, money, prompt, vitals and speed groups, all hidden until the motion module
## draws them. P2-1124: no group has a panel (StyleBoxEmpty); hud_text.gd styles the words with the look kit.
extends RefCounted

const Minimap := preload("res://ui/hud/minimap.gd")
const WorldPin := preload("res://ui/hud/world_pin.gd")
const LockBrackets := preload("res://ui/hud/lock_brackets.gd")
const Text := preload("res://ui/hud/hud_text.gd")
const INK := Color(0.95, 0.95, 0.92)
const DIM := Color(0.78, 0.78, 0.75)
const BAR := Color(0.86, 0.86, 0.82)
const BAR_BG := Color(0.3, 0.3, 0.3, 0.8)


## Draws the usable dots (screen points).
class DotLayer extends Control:
	var pts := PackedVector2Array()
	var r := 5.0
	var colour := Color(0.96, 0.96, 0.92, 0.95)

	func _draw() -> void:
		# a dark outline, so the dot reads against the sky as well as on dark walls (closes R-052)
		for p in pts:
			draw_circle(p, r + maxf(2.0, r * 0.45), Color(0.04, 0.04, 0.05, 0.9))
			draw_circle(p, r, colour)


static func build(h: CanvasLayer) -> void:
	h._root = Control.new()
	h._root.name = "HudRoot"
	h._root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h._root.set_anchors_preset(Control.PRESET_FULL_RECT)
	h.add_child(h._root)
	h._dots = DotLayer.new()
	h._dots.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h._dots.set_anchors_preset(Control.PRESET_FULL_RECT)
	h._root.add_child(h._dots)
	# the world objective pin over the mission marker, under every text group (P2-1149, world_pin.gd)
	h.pin = WorldPin.new()
	h.pin.name = "WorldPin"
	h.pin.hud = h
	h._root.add_child(h.pin)
	# the soft lock brackets on the locked enemy (P2-1164, lock_brackets.gd)
	h.lock_marks = LockBrackets.new()
	h.lock_marks.name = "LockBrackets"
	h.lock_marks.hud = h
	h._root.add_child(h.lock_marks)
	h._map_slot = Control.new()
	h._map_slot.name = "MinimapSlot"
	h._map_slot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h._root.add_child(h._map_slot)
	h.minimap = Minimap.new()
	h._map_slot.add_child(h.minimap)
	h._banner = _panel(h, "Banner")
	var bb := _vbox(h._banner)
	h._banner_title = _label(bb, DIM, HORIZONTAL_ALIGNMENT_CENTER)
	h._banner_goal = _label(bb, INK, HORIZONTAL_ALIGNMENT_CENTER)
	h._tracker = _panel(h, "Tracker")
	var tb := _vbox(h._tracker)
	h._tracker_title = _label(tb, DIM)
	h._tracker_goal = _label(tb, INK)
	h._tracker_goal.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	h._timer = _panel(h, "Timer")
	h._timer_label = _label(h._timer, INK)
	h._money = _panel(h, "Money")
	h._money_label = _label(h._money, INK)
	h._prompt = _panel(h, "Prompt")
	var pb := _vbox(h._prompt)
	h._prompt_rows = VBoxContainer.new()
	h._prompt_rows.mouse_filter = Control.MOUSE_FILTER_IGNORE
	pb.add_child(h._prompt_rows)
	h._prompt_name = _label(pb, DIM)
	h._prompt_name.visible = false
	h._vitals = Control.new()
	h._vitals.name = "Vitals"
	h._vitals.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h._root.add_child(h._vitals)
	h._vitals_panel = ColorRect.new()
	# no panel behind the vitals since P2-1124 (kept hidden, so hud('info').look counts 0)
	h._vitals_panel.color = Color(0, 0, 0, 0)
	h._vitals_panel.visible = false
	h._vitals_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h._vitals.add_child(h._vitals_panel)
	h._vitals_label = _label(h._vitals, DIM)
	h._vitals_bg = ColorRect.new()
	h._vitals_bg.color = BAR_BG
	h._vitals.add_child(h._vitals_bg)
	h._vitals_fill = ColorRect.new()
	h._vitals_fill.color = BAR
	h._vitals.add_child(h._vitals_fill)
	h._speed = _panel(h, "Speed")
	var sb := HBoxContainer.new()
	sb.add_theme_constant_override("separation", 8)
	sb.alignment = BoxContainer.ALIGNMENT_END
	h._speed.add_child(sb)
	h._speed_num = _label(sb, INK)
	h._speed_unit = _label(sb, DIM)
	h._speed_unit.size_flags_vertical = Control.SIZE_SHRINK_END
	for c: Control in [h._banner, h._tracker, h._timer, h._money, h._prompt, h._vitals, h._speed]:
		c.visible = false
	var names := {"BannerTitle": h._banner_title, "BannerGoal": h._banner_goal, "TrackerTitle": h._tracker_title,
		"TrackerGoal": h._tracker_goal, "TimerLabel": h._timer_label, "MoneyLabel": h._money_label, "VitalsLabel": h._vitals_label,
		"SpeedNum": h._speed_num, "SpeedUnit": h._speed_unit, "PromptName": h._prompt_name}
	for n: String in names:
		(names[n] as Label).name = n
	# every text group in its kit style from the start (hud_text.gd restyles on a scale change)
	var styles := {"BannerTitle": "title", "BannerGoal": "banner", "TrackerTitle": "title", "TrackerGoal": "goal",
		"TimerLabel": "timer", "MoneyLabel": "money", "VitalsLabel": "title", "SpeedNum": "speed", "SpeedUnit": "title"}
	for n: String in styles:
		Text.use(names[n] as Label, str(styles[n]), 1.0)


static func _panel(h: CanvasLayer, n: String) -> PanelContainer:
	var p := PanelContainer.new()
	p.name = n
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	# no panel (P2-1124, the owner's GTA VI images): the words sit on the world with the kit's soft shadow
	p.add_theme_stylebox_override("panel", StyleBoxEmpty.new())
	h._root.add_child(p)
	return p


static func _vbox(parent: Control) -> VBoxContainer:
	var b := VBoxContainer.new()
	b.add_theme_constant_override("separation", 2)
	b.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(b)
	return b


static func _label(parent: Control, colour: Color, align := HORIZONTAL_ALIGNMENT_LEFT) -> Label:
	var l := Label.new()
	l.add_theme_color_override("font_color", colour)
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.5))
	l.add_theme_constant_override("shadow_offset_x", 1)
	l.add_theme_constant_override("shadow_offset_y", 1)
	l.horizontal_alignment = align
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(l)
	return l

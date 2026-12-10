## Autoload Hud: the grey HUD frame (P2-1067, GAMEPLAY_TRACK.md GP-4; HUD.md "Layouts", "Component list"; the
## owner's HUD answers of 2026-11-11). One CanvasLayer in the group "hud" (the debug hook hud(false) hides it), grey on
## purpose: plain dark panels and light text; fonts, colours and motion are the refine look pass.
## Elements (layout at 1080p, scaled with the window height; safe margins 64 px left and right, 56 px top and bottom):
##   banner   a new goal top centre, large, for 4 s (then the tracker)       mission:objective, or hud('demo')
##   tracker  top left: the mission name and the goal
##   timer    under the tracker while a mission timer (or the demo's) runs
##   money    on a balance change, counting up, for 4 s: top right in a vehicle, bottom right on foot
##   prompt   on a usable thing within its reach (a vehicle: the door reach F works at): key glyph, verb, name, at
##            most 2 verbs; bottom centre when its anchor is off screen
##   dots     a small dot on each usable thing within 6 m
##   health   under the minimap slot; hides when full and calm for 8 s (the driven vehicle's health in a vehicle)
##   speed    bottom right in a vehicle, km/h
##   minimap  bottom left: the grey minimap (minimap.gd, P2-1068) in its slot; the minimap_peek key calls it up
## Hidden as a whole on pause, under a node of the group "hud_cover" (the map screen, cards), in fly mode and with no
## player. Words from game/data/translations/ui.csv (hud_words.gd). The logic is hud_model.gd, stepped on SimClock.
## Debug: hud('info') and hud('demo', opts) through game/debug/mission_routes.gd (docs/GAME_HOOKS.md "HUD").
extends CanvasLayer

const Model := preload("res://ui/hud/hud_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const Prompt := preload("res://ui/hud/hud_prompt.gd")
const Minimap := preload("res://ui/hud/minimap.gd")

const BG := Color(0.1, 0.11, 0.12, 0.74)
const INK := Color(0.95, 0.95, 0.92)
const DIM := Color(0.78, 0.78, 0.75)
const BAR := Color(0.86, 0.86, 0.82)
const BAR_BG := Color(0.3, 0.3, 0.3, 0.8)
## Sizes at 1080p (px): minimap slot driving and on foot (HUD.md 312 and 268; a rounded rectangle, GTA VI note 5.2).
const MAP_DRIVE := Vector2(312, 208)
const MAP_FOOT := Vector2(268, 180)
const VITALS_H := 36.0
const BANNER_TOP := 96.0

var model := Model.new()
var k := 1.0
var screen := Vector2(1920, 1080)
var mode := "none"
var hidden := ""
var kmh_now := 0
var usables: Dictionary = {"dots": [], "prompt": {}}
## The prompt's screen place: "object" (on its anchor) or "fallback" (bottom centre).
var prompt_at := ""
var _seq := 0
var _connected := false
var _health_source := ""
## minimap_peek held last frame: the peek fires on the rising edge (a debug Input.action_press made after this
## node's _process misses is_action_just_pressed, P2-1068)
var _peek_held := false

var _root: Control
var _banner: PanelContainer
var _banner_title: Label
var _banner_goal: Label
var _tracker: PanelContainer
var _tracker_title: Label
var _tracker_goal: Label
var _timer: PanelContainer
var _timer_label: Label
var _money: PanelContainer
var _money_label: Label
var _prompt: PanelContainer
var _prompt_rows: VBoxContainer
var _prompt_name: Label
var _dots: DotLayer
var _vitals: Control
var _vitals_label: Label
var _vitals_panel: ColorRect
var _vitals_bg: ColorRect
var _vitals_fill: ColorRect
var _speed: PanelContainer
var _speed_num: Label
var _speed_unit: Label
var _map_slot: Control
var minimap: Control


## Draws the usable dots (screen points).
class DotLayer extends Control:
	var pts := PackedVector2Array()
	var r := 5.0
	var colour := Color(0.96, 0.96, 0.92, 0.95)

	func _draw() -> void:
		for p in pts:
			draw_circle(p, r + 1.5, Color(0, 0, 0, 0.45))
			draw_circle(p, r, colour)


func _ready() -> void:
	layer = 80
	process_mode = Node.PROCESS_MODE_ALWAYS
	add_to_group("hud")
	_build()
	var clock := get_node_or_null("/root/SimClock")
	if clock != null:
		clock.sim_tick.connect(_tick)
		_connected = true
	var ev := get_node_or_null("/root/GameEvents")
	if ev != null:
		_seq = int(ev.seq)


func _exit_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and _connected:
		clock.sim_tick.disconnect(_tick)
		_connected = false


func _tick(dt: float) -> void:
	model.step(dt)
	minimap.step(dt)


func _process(_delta: float) -> void:
	_read_events()
	var player := get_tree().get_first_node_in_group("player") as Node3D
	var pm := get_tree().get_first_node_in_group("player_mode")
	var pause := get_node_or_null("/root/PauseMenu")
	var fly := get_node_or_null("/root/FlyMode")
	hidden = Model.hidden_reason(pause != null and bool(pause.get("is_open")), _covered(),
		fly != null and bool(fly.get("on")), player != null)
	_root.visible = hidden == ""
	var peek_held := InputMap.has_action("minimap_peek") and Input.is_action_pressed("minimap_peek")
	var peek_now := peek_held and not _peek_held
	_peek_held = peek_held
	if hidden != "":
		return
	if peek_now:
		minimap.model.peek()
	mode = _mode(pm, player)
	_read_money()
	_read_health(pm, player)
	kmh_now = Model.kmh(float(player.get("speed"))) if mode == "vehicle" and "speed" in player else 0
	usables = Model.pick_usables(Prompt.items(get_tree(), player) if mode == "foot" else Prompt.ride_items(get_tree(), player, kmh_now, 3.6))
	_show()


## --- readings ---------------------------------------------------------------------------------------------------

func _read_events() -> void:
	var ev := get_node_or_null("/root/GameEvents")
	if ev == null:
		return
	for e: Dictionary in ev.since(_seq):
		_seq = int(e.seq)
		var d: Dictionary = e.get("data", {}) if e.get("data") is Dictionary else {}
		match str(e.type):
			"mission:start":
				model.title = Words.word(str(d.get("name", "")))
			"mission:objective":
				_new_goal(model.title, Words.word(str(d.get("goal", ""))))
			"mission:done", "mission:quit":
				model.clear_objective()


func _new_goal(title: String, goal: String) -> void:
	model.objective(title, goal)
	var ev := get_node_or_null("/root/GameEvents")
	if ev != null:
		ev.emit_event("hud_objective", {"text": goal, "title": title})


func _read_money() -> void:
	var sg := get_node_or_null("/root/SaveGame")
	if sg == null or sg.get("save") == null or not bool(sg.get("started")):
		return
	var s: Object = sg.save
	model.money_seen(int(s.money(str(s.data.get("lead", "driver")))))


func _read_health(pm: Node, player: Node3D) -> void:
	var ch: Variant = pm.get("character") if pm != null else null
	if mode == "vehicle" and player != null and "health" in player:
		var full := float(player.tune.health) if "tune" in player and player.tune != null else 1000.0
		_health_source = "vehicle"
		model.health_seen(float(player.health) / maxf(1.0, full))
	elif ch is Node and "health" in ch:
		_health_source = "player"
		var full := float(ch.get("health_max")) if "health_max" in ch else 100.0
		model.health_seen(float(ch.get("health")) / maxf(1.0, full))
	else:
		_health_source = "player"
		model.health_seen(1.0)


func _mode(pm: Node, player: Node3D) -> String:
	if pm != null:
		var m := str(pm.get("mode"))
		return "foot" if m == "entering" else ("vehicle" if m == "exiting" else m)
	return "vehicle" if player != null and player.has_method("foot_position") else "foot"


func _covered() -> bool:
	for n in get_tree().get_nodes_in_group("hud_cover"):
		if n is CanvasItem and (n as CanvasItem).is_visible_in_tree():
			return true
		if n is CanvasLayer and (n as CanvasLayer).visible:
			return true
	return false


## --- the debug hook -----------------------------------------------------------------------------------------------

## hud('demo', opts): feeds the HUD as mission events and a balance change would, display only (no ledger, flag or
## mission write). opts: {title, goal (a new goal), clear (true clears it), timer (seconds; null or below 0 clears),
## money (a change in rupees from the shown balance), health (0..1 shown for healthS, default 2 s)}.
func demo(opts: Dictionary) -> Dictionary:
	if bool(opts.get("clear", false)):
		model.clear_objective()
	if opts.has("goal"):
		_new_goal(Words.word(str(opts.get("title", ""))), Words.word(str(opts.goal)))
	if opts.has("timer"):
		model.demo_timer = float(opts.timer) if opts.timer != null else -1.0
	if opts.has("money"):
		var from := model.money_value() if model.money_known else 0
		model.money_change(from, from + int(opts.money))
	if opts.has("health"):
		model.demo_health = clampf(float(opts.health), 0.0, 1.0)
		model.demo_health_left = float(opts.get("healthS", 2.0))
	return info()


## Every element: {visible, text, value, rect: [x, y, w, h]} plus the frame numbers of the checkable rules.
func info() -> Dictionary:
	var shown := visible and _root.visible
	var els := {
		"banner": _el(_banner, _banner_title.text + " | " + _banner_goal.text, {"title": model.title, "goal": model.goal,
			"leftS": snappedf(model.banner_left, 0.01)}),
		"tracker": _el(_tracker, _tracker_title.text + " | " + _tracker_goal.text, {"title": model.title, "goal": model.goal}),
		"timer": _el(_timer, _timer_label.text, snappedf(model.timer_shown(_mission_timer()), 0.01)),
		"money": _el(_money, _money_label.text, {"shown": model.money_value(), "to": model.money_to, "from": model.money_from,
			"leftS": snappedf(model.money_left, 0.01)}),
		"prompt": _el(_prompt, _prompt_text(), {"target": str(usables.prompt.get("name", "")), "id": str(usables.prompt.get("id", "")),
			"distM": usables.prompt.get("dist"), "verbs": (usables.prompt.get("verbs", []) as Array).map(func(v: Dictionary) -> String: return str(v.verb)),
			"at": prompt_at}),
		"dots": {"visible": _dots.is_visible_in_tree() and _dots.pts.size() > 0, "text": "", "value": _dots.pts.size(),
			"items": (usables.dots as Array).map(func(i: Dictionary) -> Dictionary: return {"id": i.id, "name": i.name, "distM": i.dist})},
		"health": _el(_vitals, _vitals_label.text, {"ratio": snappedf(model.health, 0.001), "calmS": snappedf(model.calm_t, 0.01),
			"source": _health_source}),
		"speed": _el(_speed, _speed_num.text, kmh_now),
		"minimap": minimap.info(_font_px),
	}
	var panels: Array = []
	var texts: Array = []
	for key in ["banner", "tracker", "timer", "money", "health", "speed"]:
		if els[key].visible:
			panels.append(_rect_of(els[key].rect))
	var with_slot := panels.duplicate()
	with_slot.append(_map_slot.get_global_rect())
	for l in _labels():
		if l.is_visible_in_tree():
			texts.append({"text": l.text, "px": _font_px(l)})
	var min_px := INF
	for t: Dictionary in texts:
		min_px = minf(min_px, float(t.px))
	var m := Model.margins(with_slot, screen)
	return {
		"visible": shown, "hidden": hidden, "layer": visible, "mode": mode, "screen": [screen.x, screen.y], "scale": snappedf(k, 0.001),
		"elements": els, "goals": model.goals,
		"frame": {"coverage": snappedf(Model.coverage(panels, screen), 0.0001), "coverageWithSlot": snappedf(Model.coverage(with_slot, screen), 0.0001),
			"centreClear": Model.centre_clear(panels, screen), "margins": {"left": m.left, "right": m.right, "top": m.top, "bottom": m.bottom},
			"minTextPx": min_px if min_px < INF else null, "texts": texts.size()},
		"words": Words.count(),
	}


## The prompt's screen rect while it shows, else null (the subtitle keeps off it, P2-1071).
func prompt_rect() -> Variant:
	return _prompt.get_global_rect() if _prompt != null and _prompt.is_visible_in_tree() else null


func _el(c: Control, text: String, value: Variant) -> Dictionary:
	var r := c.get_global_rect()
	return {"visible": c.is_visible_in_tree(), "text": text, "value": value,
		"rect": [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)]}


static func _rect_of(a: Array) -> Rect2:
	return Rect2(float(a[0]), float(a[1]), float(a[2]), float(a[3]))


func _labels() -> Array[Label]:
	var out: Array[Label] = [_banner_title, _banner_goal, _tracker_title, _tracker_goal, _timer_label, _money_label,
		_prompt_name, _vitals_label, _speed_num, _speed_unit]
	for row in _prompt_rows.get_children():
		for c in row.get_children():
			if c is Label:
				out.append(c)
			elif c is PanelContainer:
				for cc in c.get_children():
					if cc is Label:
						out.append(cc)
	return out


static func _font_px(l: Label) -> int:
	return l.get_theme_font_size("font_size")


func _prompt_text() -> String:
	var parts: Array[String] = []
	for v: Dictionary in usables.prompt.get("verbs", []):
		parts.append("%s %s" % [Prompt.glyph(str(v.action)), Words.word(str(v.verb))])
	return " / ".join(parts)


func _on_mission() -> bool:
	var ms := get_node_or_null("/root/Missions")
	var core: Variant = ms.get("core") if ms != null else null
	return core != null and str(core.state) in ["starting", "running", "retrying", "failed"]


func player_node() -> Node3D:
	return get_tree().get_first_node_in_group("player") as Node3D


func _mission_timer() -> float:
	var ms := get_node_or_null("/root/Missions")
	var core: Variant = ms.get("core") if ms != null else null
	if core == null or not (str(core.state) in ["starting", "running", "retrying", "failed"]):
		return -1.0
	return float(core.timer_left)


## --- the view ------------------------------------------------------------------------------------------------------

func _build() -> void:
	_root = Control.new()
	_root.name = "HudRoot"
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(_root)
	_dots = DotLayer.new()
	_dots.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_dots.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.add_child(_dots)
	_map_slot = Control.new()
	_map_slot.name = "MinimapSlot"
	_map_slot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_map_slot)
	minimap = Minimap.new()
	_map_slot.add_child(minimap)
	_banner = _panel("Banner")
	var bb := _vbox(_banner)
	_banner_title = _label(bb, DIM, HORIZONTAL_ALIGNMENT_CENTER)
	_banner_goal = _label(bb, INK, HORIZONTAL_ALIGNMENT_CENTER)
	_tracker = _panel("Tracker")
	var tb := _vbox(_tracker)
	_tracker_title = _label(tb, DIM)
	_tracker_goal = _label(tb, INK)
	_tracker_goal.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_timer = _panel("Timer")
	_timer_label = _label(_timer, INK)
	_money = _panel("Money")
	_money_label = _label(_money, INK)
	_prompt = _panel("Prompt")
	var pb := _vbox(_prompt)
	_prompt_rows = VBoxContainer.new()
	_prompt_rows.add_theme_constant_override("separation", 4)
	pb.add_child(_prompt_rows)
	_prompt_name = _label(pb, DIM)
	_vitals = Control.new()
	_vitals.name = "Vitals"
	_vitals.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_vitals)
	_vitals_panel = ColorRect.new()
	_vitals_panel.color = BG
	_vitals_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_vitals.add_child(_vitals_panel)
	_vitals_label = _label(_vitals, DIM)
	_vitals_bg = ColorRect.new()
	_vitals_bg.color = BAR_BG
	_vitals.add_child(_vitals_bg)
	_vitals_fill = ColorRect.new()
	_vitals_fill.color = BAR
	_vitals.add_child(_vitals_fill)
	_speed = _panel("Speed")
	var sb := HBoxContainer.new()
	sb.add_theme_constant_override("separation", 8)
	sb.alignment = BoxContainer.ALIGNMENT_END
	_speed.add_child(sb)
	_speed_num = _label(sb, INK)
	_speed_unit = _label(sb, DIM)
	_speed_unit.size_flags_vertical = Control.SIZE_SHRINK_END
	for c: Control in [_banner, _tracker, _timer, _money, _prompt, _vitals, _speed]:
		c.visible = false


func _panel(n: String) -> PanelContainer:
	var p := PanelContainer.new()
	p.name = n
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var st := StyleBoxFlat.new()
	st.bg_color = BG
	st.set_corner_radius_all(8)
	p.add_theme_stylebox_override("panel", st)
	_root.add_child(p)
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


func _size(l: Label, px: float) -> void:
	l.add_theme_font_size_override("font_size", int(round(px * k)))


func _pad(p: PanelContainer, x: float, y: float) -> void:
	var st := p.get_theme_stylebox("panel") as StyleBoxFlat
	st.content_margin_left = x * k
	st.content_margin_right = x * k
	st.content_margin_top = y * k
	st.content_margin_bottom = y * k


## Puts a panel at a corner point: its size from its content.
func _place(c: Control, pos: Vector2) -> void:
	c.size = c.get_combined_minimum_size()
	c.position = pos


func _show() -> void:
	screen = get_viewport().get_visible_rect().size
	k = maxf(0.5, screen.y / 1080.0)
	var mx := Model.MARGIN_X * k
	var my := Model.MARGIN_Y * k
	var driving := mode == "vehicle"
	# minimap slot and vitals bottom left
	var ms := (MAP_DRIVE if driving else MAP_FOOT) * k
	var vit_h := VITALS_H * k
	_map_slot.position = Vector2(mx, screen.y - my - vit_h - ms.y)
	_map_slot.size = ms
	minimap.size = ms
	minimap.refresh(player_node(), mode, _on_mission(), model.calm_t < 1.0, k)
	_vitals.visible = model.health_visible()
	if _vitals.visible:
		_size(_vitals_label, 16)
		_vitals_label.text = Words.word("hud_vehicle_health" if _health_source == "vehicle" else "hud_health")
		_vitals.position = Vector2(mx, screen.y - my - vit_h)
		_vitals.size = Vector2(ms.x, vit_h)
		_vitals_panel.position = Vector2.ZERO
		_vitals_panel.size = _vitals.size
		_vitals_label.position = Vector2(10 * k, 2 * k)
		_vitals_label.size = Vector2(ms.x - 20 * k, 20 * k)
		var bar := Rect2(10 * k, 24 * k, ms.x - 20 * k, 6 * k)
		_vitals_bg.position = bar.position
		_vitals_bg.size = bar.size
		_vitals_fill.position = bar.position
		_vitals_fill.size = Vector2(bar.size.x * model.health, bar.size.y)
	# banner top centre, large
	_banner.visible = model.banner_visible()
	if _banner.visible:
		_pad(_banner, 22, 10)
		_size(_banner_title, 20)
		_size(_banner_goal, 34)
		_banner_title.text = model.title.to_upper()
		_banner_title.visible = model.title != ""
		_banner_goal.text = model.goal
		_banner.size = Vector2.ZERO
		var bs := _banner.get_combined_minimum_size()
		_place(_banner, Vector2((screen.x - bs.x) * 0.5, BANNER_TOP * k))
	# tracker top left
	_tracker.visible = model.tracker_visible()
	var below_tracker := my
	if _tracker.visible:
		_pad(_tracker, 16, 8)
		_size(_tracker_title, 16)
		_size(_tracker_goal, 22)
		_tracker_title.text = model.title.to_upper()
		_tracker_title.visible = model.title != ""
		_tracker_goal.text = model.goal
		_tracker_goal.custom_minimum_size = Vector2(0, 0)
		var tl := _tracker_goal.get_theme_font("font").get_string_size(model.goal, HORIZONTAL_ALIGNMENT_LEFT, -1, int(22 * k)).x
		_tracker_goal.custom_minimum_size.x = minf(tl + 2.0, 440.0 * k)
		_tracker.size = Vector2.ZERO
		_place(_tracker, Vector2(mx, my))
		below_tracker = _tracker.position.y + _tracker.size.y + 8 * k
	# timer
	var tleft := model.timer_shown(_mission_timer())
	_timer.visible = tleft >= 0.0 and (model.tracker_on or model.banner_visible())
	if _timer.visible:
		_pad(_timer, 16, 4)
		_size(_timer_label, 28)
		_timer_label.text = Model.fmt_timer(tleft)
		_timer.size = Vector2.ZERO
		_place(_timer, Vector2(mx, below_tracker))
	# money: top right driving, bottom right on foot
	_money.visible = model.money_visible()
	if _money.visible:
		_pad(_money, 16, 6)
		_size(_money_label, 26)
		var d := model.money_to - model.money_from
		_money_label.text = "%s %s   %s%s" % [Words.word("hud_rupee"), Model.fmt_money(model.money_value()), "+" if d >= 0 else "-",
			Model.fmt_money(absi(d))]
		_money.size = Vector2.ZERO
		var mz := _money.get_combined_minimum_size()
		_place(_money, Vector2(screen.x - mx - mz.x, my if driving else screen.y - my - mz.y))
	# speed bottom right in a vehicle
	_speed.visible = driving
	if _speed.visible:
		_pad(_speed, 16, 4)
		_size(_speed_num, 46)
		_size(_speed_unit, 18)
		_speed_num.text = str(kmh_now)
		_speed_unit.text = Words.word("hud_kmh")
		_speed.size = Vector2.ZERO
		var sz := _speed.get_combined_minimum_size()
		_place(_speed, Vector2(screen.x - mx - sz.x, screen.y - my - sz.y))
	_show_usables()


func _show_usables() -> void:
	var cam := get_viewport().get_camera_3d()
	var pts := PackedVector2Array()
	var p: Dictionary = usables.prompt
	for i: Dictionary in usables.dots:
		if not p.is_empty() and str(i.id) == str(p.id):
			continue
		var s: Variant = _on_screen(cam, i.anchor)
		if s != null:
			pts.append(s)
	_dots.r = 5.0 * k
	_dots.pts = pts
	_dots.queue_redraw()
	_prompt.visible = not p.is_empty()
	if not _prompt.visible:
		prompt_at = ""
		return
	_pad(_prompt, 12, 6)
	Prompt.fill_rows(_prompt_rows, p.verbs, k)
	_size(_prompt_name, 16)
	_prompt_name.text = str(p.name)
	_prompt.size = Vector2.ZERO
	var size := _prompt.get_combined_minimum_size()
	var s2: Variant = _on_screen(cam, p.anchor)
	if s2 != null:
		prompt_at = "object"
		var pos: Vector2 = s2 - Vector2(size.x * 0.5, size.y)
		pos.x = clampf(pos.x, Model.MARGIN_X * k, screen.x - Model.MARGIN_X * k - size.x)
		pos.y = clampf(pos.y, Model.MARGIN_Y * k, screen.y - Model.MARGIN_Y * k - size.y)
		_place(_prompt, pos)
	else:
		prompt_at = "fallback"
		_place(_prompt, Vector2((screen.x - size.x) * 0.5, screen.y - Model.MARGIN_Y * k - size.y - 120.0 * k))


## A world point on screen inside the safe area, or null (behind the camera or outside).
func _on_screen(cam: Camera3D, at: Variant) -> Variant:
	if cam == null or not (at is Vector3) or cam.is_position_behind(at):
		return null
	var s := cam.unproject_position(at)
	var safe := Rect2(Vector2(Model.MARGIN_X, Model.MARGIN_Y) * k, screen - Vector2(Model.MARGIN_X, Model.MARGIN_Y) * 2.0 * k)
	return s if safe.has_point(s) else null

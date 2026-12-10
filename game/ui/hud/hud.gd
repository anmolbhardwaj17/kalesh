## Autoload Hud: the grey HUD frame (P2-1067, GAMEPLAY_TRACK.md GP-4; HUD.md "Layouts", "Component list"; the
## owner's HUD answers of 2026-11-11). One CanvasLayer in the group "hud" (the debug hook hud(false) hides it), grey on
## purpose: plain dark panels and light text; fonts and colours are the refine look pass.
## P2-1099: the corners of harness/design/HUD_GTA6_REFERENCE.md section 2, safe margins 3 percent of the width and 5
## percent of the height (hud_model.gd margin()), nothing in the centre third but a prompt on its object:
##   top left       the objective tracker (mission name and goal, the timer under it) while a goal is on; the vitals
##                  under it (health; the driven vehicle's health in a vehicle), shown on a change, gone after 8 s calm
##   top centre     the compass strip (compass.gd, P2-1101); the new-goal banner under it for 4 s; a reserved area
##                  reveal slot under the banner (empty until the area reveal exists)
##   top right      the wanted stars and police knowledge chips (hud_wanted.gd, P2-1122), the ammo and weapon card
##                  (hud_weapon.gd, P2-1123), the money on a change, the phone text cards under it (phone_card.gd)
##   bottom left    the minimap alone (minimap.gd, P2-1068; the minimap_peek key calls it up)
##   bottom centre  the subtitle (subtitles.gd) above the entry prompt fallback; on foot the stack rises over the
##                  character's feet (bottom_base())
##   bottom right   the control hint stack (hud_hints.gd, P2-1100) above the speed (km/h, only in a vehicle), one shared
##                  dark backing behind both in a vehicle
##   on the object  the prompt (key glyph, verb, name, at most 2 verbs) and the usable dots within 6 m; P2-1118: the
##                  world prompt like GTA VI beside its target (a person's chest, a vehicle's door), a ring glyph and
##                  the action in condensed capitals, no panel (hud_prompt.gd)
## Every group's show and hide goes through one motion module (hud_motion.gd, stepped on SimClock): enter 200 ms ease
## out with a 14 px slide from its own edge, exit 160 ms ease in, wake fade 120 ms (a hit, a new target, a key press),
## one move per corner at a time, reduced motion fades only; modes Off, Dynamic, On per group in game/data/hud.json.
## Hidden as a whole on pause, under a node of the group "hud_cover" (the map screen, cards), in fly mode and with no
## player. Words from game/data/translations/ui.csv (hud_words.gd). The logic is hud_model.gd, stepped on SimClock.
## P2-1101: the H key (hud_minimise) cycles the motion module's minimise layout (hud_motion.gd next_layout()).
## Debug: hud('info') and hud('demo', opts) through game/debug/mission_routes.gd (docs/GAME_HOOKS.md "HUD").
extends CanvasLayer

const Model := preload("res://ui/hud/hud_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const Prompt := preload("res://ui/hud/hud_prompt.gd")
const Minimap := preload("res://ui/hud/minimap.gd")
const Motion := preload("res://ui/hud/hud_motion.gd")
const Info := preload("res://ui/hud/hud_info.gd")
const Build := preload("res://ui/hud/hud_build.gd")
const Hints := preload("res://ui/hud/hud_hints.gd")
const Compass := preload("res://ui/hud/compass.gd")
const Wanted := preload("res://ui/hud/hud_wanted.gd")
const Weapon := preload("res://ui/hud/hud_weapon.gd")
const CONFIG := "res://data/hud.json"

## Sizes at 1080p (px): minimap slot driving and on foot (a rounded rectangle about 1.7 to 1 as in the owner's GTA VI
## image, P2-1119; HUD.md had 312 by 208 and 268 by 180).
const MAP_DRIVE := Vector2(340, 200)
const MAP_FOOT := Vector2(292, 172)
const VITALS_H := 36.0
const VITALS_W := 268.0
## Reserved slots at 1080p (px): the hint stack bottom right, the area reveal under the goal banner (its tallest: a
## title and a goal row). The wanted and weapon slots are hud_wanted.gd's, the compass strip's its own (compass.gd).
const REVEAL := Vector2(520, 56)
const BANNER_MAX_H := 96.0
const HINTS := Vector2(300, 120)
const GAP := 10.0
## The bottom centre stack's height at 1080p (a prompt and a subtitle of 3 rows): its base never rises above the
## centre third plus this.
const STACK_H := 200.0
## How long a demo text card shows (s, as givers_model shows a text).
const DEMO_TEXT_S := 6.0

var model := Model.new()
var motion := Motion.new()
## The control hint stack bottom right and the prompt settings (hud_hints.gd, P2-1100).
var hints := Hints.new()
var config_errors: Array[String] = []
var k := 1.0
var screen := Vector2(1920, 1080)
var mode := "none"
var hidden := ""
var kmh_now := 0
var usables: Dictionary = {"dots": [], "prompt": {}}
## The prompt's screen place: "object" (on its anchor) or "fallback" (bottom centre).
var prompt_at := ""
## Where the prompt stands this frame (P2-1118): its target on screen, the side it took, the person's head box and the
## prompt's px over it, the px from the target to the prompt (hud_info.gd reads it).
var prompt_geo: Dictionary = {}
## A pad is in use: the last real input was a joypad button or stick (the prompt shows pad rings).
var pad_in_use := false
var _seq := 0
var _connected := false
var _health_source := ""
## minimap_peek held last frame: the peek fires on the rising edge (a debug Input.action_press made after this
## node's _process misses is_action_just_pressed, P2-1068)
var _peek_held := false
var _minimise_held := false
## The compass strip top centre (compass.gd, P2-1101); the wanted group and the weapon card top right (P2-1122, P2-1123).
var compass: Control
var wanted: Wanted
var weapon: Weapon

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
var _dots: Build.DotLayer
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
## The reserved slots (screen rects) by group name: compass, wanted, weapon, hints.
var slots: Dictionary = {}
## Where each corner stack starts this frame (px): the notifications' top, the bottom centre base line.
var notif_top := 0.0
var base_y := 0.0
var feet_y := -1.0
var _base_goal := -1.0
var _last_health := -1.0
var _prompt_id := ""
var _prompt_base := Vector2.ZERO
var _last_source := ""
var _timer_held := false
var _peeked := false
## The demo text card: a line of game/data/lines (hud('demo', {text})) and its seconds left.
var demo_text: Dictionary = {}
var demo_text_left := 0.0


func _ready() -> void:
	layer = 80
	process_mode = Node.PROCESS_MODE_ALWAYS
	add_to_group("hud")
	Build.build(self)
	var cfg := _read_config()
	config_errors = motion.load_config(cfg)
	hints.build(self, cfg)
	compass = Compass.new()
	compass.load_config(cfg)
	_root.add_child(compass)
	wanted = Wanted.new()
	_root.add_child(wanted)
	weapon = Weapon.new()
	config_errors.append_array(weapon.load_config(cfg))
	_root.add_child(weapon)
	if not config_errors.is_empty():
		push_warning("hud: %s; using the defaults" % ", ".join(config_errors))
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


static func _read_config() -> Dictionary:
	if not FileAccess.file_exists(CONFIG):
		return {}
	var j := JSON.new()
	if j.parse(FileAccess.get_file_as_string(CONFIG)) != OK or not (j.data is Dictionary):
		return {}
	return j.data


func _tick(dt: float) -> void:
	model.step(dt)
	minimap.step(dt)
	compass.step(dt)
	wanted.step(dt)
	weapon.step(dt)
	motion.step(dt)
	demo_text_left = maxf(0.0, demo_text_left - dt)
	if demo_text_left <= 0.0:
		demo_text = {}


func _input(event: InputEvent) -> void:
	hints.saw(event)
	if event is InputEventJoypadButton and event.is_pressed():
		pad_in_use = true
	elif event is InputEventJoypadMotion and absf((event as InputEventJoypadMotion).axis_value) > 0.5:
		pad_in_use = true
	elif (event is InputEventKey or event is InputEventMouseButton) and event.is_pressed():
		pad_in_use = false


func _process(delta: float) -> void:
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
	var min_held := InputMap.has_action("hud_minimise") and Input.is_action_pressed("hud_minimise")
	if min_held and not _minimise_held and hidden == "":
		hints.motion.set_layout(motion.next_layout())
	_minimise_held = min_held
	if hidden != "":
		hints.frame(self)
		return
	if peek_now:
		minimap.model.peek()
	_peeked = peek_now
	mode = _mode(pm, player)
	_read_money()
	_read_health(pm, player)
	kmh_now = Model.kmh(float(player.get("speed"))) if mode == "vehicle" and "speed" in player else 0
	usables = Model.pick_usables(Prompt.items(get_tree(), player) if mode == "foot" else Prompt.ride_items(get_tree(), player, kmh_now, 3.6))
	usables = Prompt.with_demo(usables) if hints.model.in_world else {"dots": [], "prompt": {}}
	_show(delta)
	hints.frame(self)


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
## money (a change in rupees from the shown balance), health (0..1 shown for healthS, default 2 s), text ({set, id}: a
## phone text card for textS, default 6 s, P2-1099), resetPops (true: the motion pop counters start again),
## promptVerbs ([{action, verb}]: verb rows shown on the current prompt in place of its own, [] clears; P2-1118),
## wanted ({level, searching, known}: as the wanted system would call set_wanted, P2-1122), weapon ({id, clip, reserve}:
## as the combat system would call set_weapon, P2-1123)}.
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
	if opts.get("text") is Dictionary:
		var line := _line_of(opts.text)
		demo_text = line
		demo_text_left = float(opts.get("textS", DEMO_TEXT_S)) if not line.is_empty() else 0.0
	if opts.get("promptVerbs") is Array:
		Prompt.demo_verbs = opts.promptVerbs
	if opts.get("wanted") is Dictionary:
		set_wanted(opts.wanted)
	if opts.get("weapon") is Dictionary: set_weapon(opts.weapon)
	if bool(opts.get("resetPops", false)):
		motion.reset_pops()
	return info()


## The wanted system's call (P2-1122): {level 0 to 5, searching, known: [witnesses, clothes, face, vehicle]}; level 0
## hides the stars. Returns {level, searching, known, errors} (hud_wanted.gd parse()).
func set_wanted(state: Dictionary) -> Dictionary:
	var p := wanted.set_state(state)
	if not (p.errors as Array).is_empty():
		push_warning("hud: set_wanted %s" % ", ".join(p.errors))
	return p


## The combat system's call (P2-1123): {id ("" unarmed), clip, reserve}; a change wakes the card (hud_weapon.gd).
func set_weapon(state: Dictionary) -> Dictionary:
	var p := weapon.set_state(state)
	if not (p.errors as Array).is_empty(): push_warning("hud: set_weapon %s" % ", ".join(p.errors))
	motion.wake_now("weapon", weapon.id != "", str(p.change) not in ["", "holster"])
	return p


## A line {speaker, romanized, en, id} of game/data/lines/<set>.json, or {} when the set or id is missing.
func _line_of(ref: Dictionary) -> Dictionary:
	var lines := get_node_or_null("/root/Lines")
	if lines == null or not lines.has_method("set_lines"):
		return {}
	var l: Variant = (lines.set_lines(str(ref.get("set", ""))) as Dictionary).get(str(ref.get("id", "")))
	return l if l is Dictionary else {}


## The demo text card's line while it shows, else {} (the phone card shows it when no real text does).
func demo_line() -> Dictionary:
	return demo_text if demo_text_left > 0.0 else {}


## Every element and group (hud_info.gd): {visible, text, value, rect} plus the frame numbers of the checkable rules.
func info() -> Dictionary:
	return Info.info(self)


## Every HUD group (hud_info.gd groups()).
func groups_info() -> Dictionary:
	return Info.groups(self)


## The prompt's screen rect while it shows, else null (the subtitle keeps off it, P2-1071).
func prompt_rect() -> Variant:
	return _prompt.get_global_rect() if _prompt != null and _prompt.is_visible_in_tree() else null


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

func _size(l: Label, px: float) -> void:
	l.add_theme_font_size_override("font_size", int(round(px * k)))


func _pad(p: PanelContainer, x: float, y: float) -> void:
	var st := p.get_theme_stylebox("panel") as StyleBoxFlat
	st.content_margin_left = x * k
	st.content_margin_right = x * k
	st.content_margin_top = y * k
	st.content_margin_bottom = y * k


func _show(delta: float) -> void:
	screen = get_viewport().get_visible_rect().size
	k = maxf(0.5, screen.y / 1080.0)
	var mg := Model.margin(screen)
	var mx := mg.x
	var my := mg.y
	var driving := mode == "vehicle"
	var gap := GAP * k
	# the compass top centre; the reserved slots: wanted and weapon top right, hints bottom right, the area reveal
	compass.frame(self, player_node(), mode, _on_mission(), my)
	slots["reveal"] = Rect2(Vector2((screen.x - REVEAL.x * k) * 0.5, (slots.compass as Rect2).end.y + gap * 2.0 + BANNER_MAX_H * k), REVEAL * k)
	slots["hints"] = Rect2(Vector2(screen.x - mx - HINTS.x * k, screen.y - my - 64.0 * k - gap - HINTS.y * k), HINTS * k)
	# top right: the wanted group, the weapon slot, the money, the phone cards' top (hud_wanted.gd, closes R-092)
	Wanted.top_right(self, mx, my, gap)
	_bottom_base(delta, my, driving)
	# top left: the objective tracker, the timer under it, the vitals under them
	var obj_on := model.tracker_visible()
	motion.want("objective", obj_on, obj_on)
	if obj_on:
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
		_tracker.size = _tracker.get_combined_minimum_size()
	_apply("objective", _tracker, Vector2(mx, my))
	var obj_a := motion.alpha("objective")
	var y := my + obj_a * (_tracker.size.y + gap)
	var tleft := model.timer_shown(_mission_timer())
	var timer_on := tleft >= 0.0 and (model.tracker_on or model.banner_visible())
	if timer_on:
		_timer_held = true
	var timer_a := maxf(obj_a, motion.alpha("banner")) if _timer_held else 0.0
	if timer_a <= 0.0 and not timer_on:
		_timer_held = false
	if timer_on:
		_pad(_timer, 16, 4)
		_size(_timer_label, 28)
		_timer_label.text = Model.fmt_timer(tleft)
		_timer.size = Vector2.ZERO
		_timer.size = _timer.get_combined_minimum_size()
	_timer.visible = _timer_held and (motion.drawn("objective") or motion.drawn("banner"))
	_timer.modulate.a = timer_a
	_timer.position = Vector2(mx, y) + motion.offset("objective") * k
	if _timer.visible:
		y += timer_a * (_timer.size.y + gap)
	var hit := _last_health >= 0.0 and _health_source == _last_source and absf(model.health - _last_health) > 0.0005
	_last_health = model.health
	_last_source = _health_source
	if hit:
		motion.poke("vitals")
	var hurt := model.health < 0.999
	motion.want("vitals", hurt or not motion.calm("vitals"), true, hit)
	var vs := Vector2(VITALS_W * k, VITALS_H * k)
	if motion.group("vitals").want:
		_size(_vitals_label, 16)
		_vitals_label.text = Words.word("hud_vehicle_health" if _health_source == "vehicle" else "hud_health")
		_vitals.size = vs
		_vitals_panel.position = Vector2.ZERO
		_vitals_panel.size = vs
		_vitals_label.position = Vector2(10 * k, 2 * k)
		_vitals_label.size = Vector2(vs.x - 20 * k, 20 * k)
		var bar := Rect2(10 * k, 24 * k, vs.x - 20 * k, 6 * k)
		_vitals_bg.position = bar.position
		_vitals_bg.size = bar.size
		_vitals_fill.position = bar.position
		_vitals_fill.size = Vector2(bar.size.x * model.health, bar.size.y)
	_apply("vitals", _vitals, Vector2(mx, y))
	# top centre: the goal banner under the compass slot
	var ban_on := model.banner_visible()
	motion.want("banner", ban_on, ban_on)
	if ban_on:
		_pad(_banner, 22, 10)
		_size(_banner_title, 20)
		_size(_banner_goal, 34)
		_banner_title.text = model.title.to_upper()
		_banner_title.visible = model.title != ""
		_banner_goal.text = model.goal
		_banner.size = Vector2.ZERO
		_banner.size = _banner.get_combined_minimum_size()
	_apply("banner", _banner, Vector2((screen.x - _banner.size.x) * 0.5, (slots.compass as Rect2).end.y + gap))
	# bottom left: the minimap alone
	var ms := (MAP_DRIVE if driving else MAP_FOOT) * k
	_map_slot.size = ms
	minimap.size = ms
	minimap.refresh(player_node(), mode, _on_mission(), model.calm_t < 1.0, k, motion.alpha("minimap") > 0.0 or motion.mode_of("minimap") == "on")
	motion.group("minimap").mode = str(minimap.model.visibility)
	motion.want("minimap", bool(minimap.wants), true, _peeked)
	_apply("minimap", _map_slot, Vector2(mx, screen.y - my - ms.y))
	# bottom right: the speed in a vehicle (the hint slot above it stays empty)
	motion.want("speed", driving, driving)
	if driving:
		_pad(_speed, 16, 4)
		_size(_speed_num, 46)
		_size(_speed_unit, 18)
		_speed_num.text = str(kmh_now)
		_speed_unit.text = Words.word("hud_kmh")
		_speed.size = Vector2.ZERO
		_speed.size = _speed.get_combined_minimum_size()
	_apply("speed", _speed, Vector2(screen.x - mx - _speed.size.x, screen.y - my - _speed.size.y))
	_show_usables()


## Draws a group's control through the motion module: shown while wanted or fading, its alpha, its slide offset.
func _apply(n: String, c: Control, pos: Vector2) -> void:
	c.visible = motion.drawn(n)
	c.modulate.a = motion.alpha(n)
	c.position = pos + motion.offset(n) * k


## The bottom centre base line (px from the top): the safe margin in a vehicle; on foot it rises over the character's
## feet (closes R-073), never so high that the subtitle and the prompt reach into the centre third. Eased (0.15 s).
func _bottom_base(delta: float, my: float, driving: bool) -> void:
	var goal := screen.y - my
	feet_y = -1.0
	var player := player_node()
	var cam := get_viewport().get_camera_3d()
	if not driving and player != null and cam != null and not cam.is_position_behind(player.global_position):
		var s := cam.unproject_position(player.global_position)
		if s.y > 0.0 and s.y < screen.y:
			feet_y = s.y
			goal = minf(goal, s.y - GAP * k)
	goal = maxf(goal, screen.y * 2.0 / 3.0 + STACK_H * k)
	if _base_goal < 0.0 or absf(base_y - goal) < 0.5:
		base_y = goal
	else:
		base_y = lerpf(base_y, goal, 1.0 - exp(-maxf(0.0, delta) / 0.15))
	_base_goal = goal


## The bottom centre base line for the subtitle (subtitles.gd): its panel's bottom edge sits on it.
func bottom_base() -> float:
	return base_y if base_y > 0.0 else get_viewport().get_visible_rect().size.y * (1.0 - Model.MARGIN_H)


func _show_usables() -> void:
	var cam := get_viewport().get_camera_3d()
	var pts := PackedVector2Array()
	var p: Dictionary = usables.prompt
	for i: Dictionary in Prompt.dot_items(usables.dots):
		if not p.is_empty() and str(i.id) == str(p.id):
			continue
		var s: Variant = _on_screen(cam, i.anchor)
		if s != null:
			pts.append(s)
	_dots.r = 5.0 * k
	_dots.modulate.a = hints.model.opacity() if motion.mode_of("prompts") != "off" else 0.0
	_dots.pts = pts
	_dots.queue_redraw()
	var on := not p.is_empty()
	var new_target := on and str(p.id) != _prompt_id
	_prompt_id = str(p.id) if on else ""
	motion.want("prompts", on, on, new_target)
	if not on:
		if not motion.drawn("prompts"):
			prompt_at = ""
			prompt_geo = {}
		_apply("prompts", _prompt, _prompt_base)
		_prompt.modulate.a *= hints.model.opacity()
		return
	Prompt.fill_rows(_prompt_rows, p.verbs, str(p.name), k, pad_in_use)
	_prompt.size = Vector2.ZERO
	var size := _prompt.get_combined_minimum_size()
	_prompt.size = size
	var target: Variant = p.get("target", p.anchor)
	var s2: Variant = _on_screen(cam, target)
	var mg := Model.margin(screen)
	var pos := Vector2.ZERO
	prompt_geo = {}
	if s2 != null:
		prompt_at = "object"
		prompt_geo = Prompt.stand(cam, p, s2, size, k, screen, mg, player_node() if mode == "foot" else null)
		pos = (prompt_geo.pos as Vector2).round()
	else:
		prompt_at = "fallback"
		pos = Vector2((screen.x - size.x) * 0.5, base_y - size.y).round()
	_prompt_base = pos
	_apply("prompts", _prompt, pos)
	_prompt.modulate.a *= hints.model.opacity()


## A world point on screen inside the safe area, or null (behind the camera or outside).
func _on_screen(cam: Camera3D, at: Variant) -> Variant:
	if cam == null or not (at is Vector3) or cam.is_position_behind(at):
		return null
	var s := cam.unproject_position(at)
	var safe := Rect2(Vector2(Model.MARGIN_X, Model.MARGIN_Y) * k, screen - Vector2(Model.MARGIN_X, Model.MARGIN_Y) * 2.0 * k)
	return s if safe.has_point(s) else null

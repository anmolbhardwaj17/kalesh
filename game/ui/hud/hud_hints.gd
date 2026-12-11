## The control hint stack bottom right (P2-1100; HUD_GTA6_REFERENCE.md section 3, layer B; the logic is hints_model.gd).
## Owned by the autoload Hud (hud.gd), which calls build() once, frame() every frame and saw() for every input event;
## the model and its own motion step on SimClock.ticked, once per engine physics frame (1/60 s), also while the sim
## is held, so the stack moves and teaches on the map screen too.
##   foot, vehicle  the stack sits under the HUD root bottom right, on the safe margin; in a vehicle above the speed
##                  (back_rect is the region of both; P2-1124: no backing or panel is drawn, as in GTA VI)
##   map            the stack sits on its own layer above the map screen, bottom right of the map, left of the legend
## Each line is a ring glyph like the world prompt's (prompt_ring.gd: the key inside a white ring, a pill for a long key
## name, the pad ring with a pad in use; read from the InputMap each frame, so a remap shows the next frame; mouse words
## for the map) and 1 to 3 words from ui.csv in the look kit's white with the soft shadow (hud_style.gd "hint"), with
## the Hindi word dim beside it where there is one. The counts of each mode's entries live in the save
## (save.gd hint_seen and set_hint_seen). Prompt visibility scales the stack's opacity; never its size.
extends RefCounted

const Model := preload("res://ui/hud/hints_model.gd")
const Motion := preload("res://ui/hud/hud_motion.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const Prompt := preload("res://ui/hud/hud_prompt.gd")
const HudModel := preload("res://ui/hud/hud_model.gd")
const Ring := preload("res://ui/hud/prompt_ring.gd")
const Text := preload("res://ui/hud/hud_text.gd")
const Style := preload("res://ui/hud/hud_style.gd")
const PATH := "res://data/hud_hints.json"
const TICK := 1.0 / 60.0
const GAP := 10.0
## The hint ring's diameter and the gap to its words (px at 1080p; the world prompt's ring is 34).
const RING_PX := 28.0
const RING_GAP_PX := 8.0
## A key name longer than this goes in a pill (the ring widened) at KEY_LONG_PX.
const KEY_SHORT := 2
const KEY_LONG_PX := 15.0
## A mouse move of more px than this counts as input.
const MOUSE_PX := 2.0
## A player moving faster than this (m/s) is not idle.
const MOVE_MS := 0.5
const MAP_LAYER := 106

var model := Model.new()
var motion := Motion.new()
var errors: Array[String] = []
## The play stack and the map stack (no panel drawn, P2-1124).
var stack: PanelContainer
var rows: VBoxContainer
var map_layer: CanvasLayer
var map_stack: PanelContainer
var map_rows: VBoxContainer
## The stack's screen rect this frame (its slot when it is not drawn), and the region of the stack and the speed in a
## vehicle (back_rect; no backing is drawn since P2-1124).
var rect := Rect2()
var back_rect := Rect2()
var where := ""
## The most lines drawn in one frame since the last reset (hud('hints', {resetPeak: true})).
var peak := 0
var _actions: Array[StringName] = []
var _active := false
var _help := false
var _help_held := false
## What each stack's rows show (mode, glyphs, scale): they are refilled only when it changes.
var _sigs: Dictionary = {}
var _sg: Node = null
var _hud: CanvasLayer = null


func build(h: CanvasLayer, cfg: Dictionary) -> void:
	errors = model.load_config(cfg)
	motion.load_config(cfg)
	motion.group("hints").mode = "dynamic"
	var d := _read(PATH)
	var actions: Array = InputMap.get_actions()
	var errs := Model.validate_lines(d, actions, {})
	errors.append_array(errs)
	model.load_lines(d)
	if not errors.is_empty():
		push_warning("hud hints: %s" % ", ".join(errors))
	for a: StringName in actions:
		if not str(a).begins_with("ui_"):
			_actions.append(a)
	stack = _panel("HintStack")
	rows = stack.get_child(0) as VBoxContainer
	h._root.add_child(stack)
	map_layer = CanvasLayer.new()
	map_layer.name = "HintMapLayer"
	map_layer.layer = MAP_LAYER
	h.add_child(map_layer)
	map_stack = _panel("HintStackMap")
	map_rows = map_stack.get_child(0) as VBoxContainer
	map_layer.add_child(map_stack)
	var clock := h.get_node_or_null("/root/SimClock")
	if clock != null and clock.has_signal("ticked"):
		clock.ticked.connect(func(_steps: int) -> void: tick(TICK))


static func _read(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		return {}
	var j := JSON.new()
	if j.parse(FileAccess.get_file_as_string(path)) != OK or not (j.data is Dictionary):
		return {}
	return j.data


static func _panel(n: String) -> PanelContainer:
	var p := PanelContainer.new()
	p.name = n
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.add_theme_stylebox_override("panel", StyleBoxEmpty.new())
	var box := VBoxContainer.new()
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.add_child(box)
	p.visible = false
	return p


## A real input event (Hud._input): any key, button or a mouse move counts; the help key's press is caught here too.
func saw(e: InputEvent) -> void:
	if e is InputEventMouseMotion:
		if (e as InputEventMouseMotion).relative.length() > MOUSE_PX:
			_active = true
	elif e is InputEventKey or e is InputEventMouseButton or e is InputEventJoypadButton:
		if e.is_pressed():
			_active = true
	elif e is InputEventJoypadMotion and absf((e as InputEventJoypadMotion).axis_value) > 0.3:
		_active = true


## One step of the model and the stack's motion (real seconds; SimClock.ticked, so also while the sim is held).
func tick(dt: float) -> void:
	var h := _hud
	if h == null:
		return
	var play := str(h.mode) if str(h.mode) in ["foot", "vehicle"] else ""
	var entered := model.step(dt, play, _map_open(h), _active, _help, _block(h))
	_active = false
	_help = false
	for m in entered:
		_save_seen(m)
	motion.want("hints", model.showing(), model.showing())
	motion.step(dt)



## Every frame (Hud._process, also while the HUD is hidden): reads the input actions and the help key, then lays out.
func frame(h: CanvasLayer) -> void:
	_hud = h
	if _sg == null:
		_sg = h.get_node_or_null("/root/SaveGame")
		_load_seen()
	for a in _actions:
		if Input.is_action_pressed(a):
			_active = true
			break
	var p: Node3D = h.player_node()
	if p != null and "speed" in p and absf(float(p.get("speed"))) > MOVE_MS:
		_active = true
	var held := InputMap.has_action("hud_help") and Input.is_action_pressed("hud_help")
	if held and not _help_held:
		_help = true
	_help_held = held
	_layout(h)


## Reads the counts from the save once it started (a new game: all 0).
func _load_seen() -> void:
	var s: Object = _save_obj()
	if s == null:
		_sg = null
		return
	for m: String in Model.MODES:
		model.seen[m] = maxi(int(model.seen.get(m, 0)), int(s.hint_seen(m)))


func _save_obj() -> Object:
	if _sg == null or not bool(_sg.get("started")) or _sg.get("save") == null:
		return null
	return _sg.save


func _save_seen(m: String) -> void:
	var s: Object = _save_obj()
	if s != null and s.has_method("set_hint_seen"):
		s.set_hint_seen(m, int(model.seen.get(m, 0)))


func _map_open(h: CanvasLayer) -> bool:
	var ms := h.get_node_or_null("/root/MapScreen")
	return ms != null and bool(ms.get("is_open"))


## Why nothing may show now: a mission card, a phone text card, a cutscene, a subtitle line, or the HUD hidden (pause,
## fly mode, no player; the map screen's cover is no block).
func _block(h: CanvasLayer) -> String:
	var cards := h.get_node_or_null("/root/Cards")
	if cards != null and cards.get("model") != null and bool(cards.model.visible()):
		return "card"
	var gv := h.get_node_or_null("/root/Givers")
	var card: Variant = gv.get("card") if gv != null else null
	if card is CanvasLayer and card.has_method("rect") and (card.rect() as Rect2).size.y > 0.0:
		return "card"
	if not h.get_tree().get_nodes_in_group("cutscene").is_empty():
		return "cutscene"
	var subs := h.get_node_or_null("/root/Subtitles")
	if subs != null and subs.has_method("rect") and (subs.rect() as Rect2).size.x > 0.0:
		return "subtitle"
	# P2-1102: a custom marker's name is being typed on the map (its keys are off the actions meanwhile)
	var ms := h.get_node_or_null("/root/MapScreen")
	if ms != null and ms.get("explore") != null and bool(ms.explore.typing()):
		return "typing"
	var hid := str(h.hidden)
	if hid != "" and not (hid == "cover" and _map_open(h)):
		return "hidden"
	return ""


## The glyph of a line: the action's first key, or the mouse word.
static func glyph(e: Dictionary) -> String:
	if e.has("mouse"):
		return Words.word("glyph_mouse_" + str(e.mouse))
	return Prompt.glyph(str(e.get("action", "")))


## The ring of a line: {ring: icon id, key: the words in it}. An action's ring from the InputMap (prompt_ring.gd ids,
## the pad ring with `pad`), a mouse line's word in a key ring.
static func ring_of(e: Dictionary, pad: bool) -> Dictionary:
	if e.has("mouse"):
		return {"ring": "key_ring", "key": glyph(e)}
	var r := Prompt.ring_of(str(e.get("action", "")), pad)
	return {"ring": str(r.ring), "key": str(r.key)}


## The signature of what a stack shows: the rows are refilled only when it changes, and a remap changes a ring's key,
## so the new key shows the next frame. Pure.
static func sig_of(mode: String, lines: Array, k: float, pad: bool) -> String:
	var sig := "%s|%s|%d|%s" % [mode, lines.size(), roundi(k * 100.0), pad]
	for e: Dictionary in lines:
		var r := ring_of(e, pad)
		sig += "|%s:%s" % [r.ring, r.key]
	return sig


func _fill(box: VBoxContainer, lines: Array, k: float, pad := false) -> void:
	var sig := sig_of(model.mode(), lines, k, pad)
	if str(_sigs.get(box.name, "")) == sig:
		return
	_sigs[box.name] = sig
	var have := box.get_children()
	while have.size() < lines.size():
		var row := HBoxContainer.new()
		row.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var ring := Ring.new()
		ring.name = "Ring"
		var kl := Label.new()
		kl.name = "Key"
		kl.mouse_filter = Control.MOUSE_FILTER_IGNORE
		kl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		kl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		ring.add_child(kl)
		row.add_child(ring)
		for n: String in ["Words", "Hindi"]:
			var l := Label.new()
			l.name = n
			l.mouse_filter = Control.MOUSE_FILTER_IGNORE
			l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
			row.add_child(l)
		box.add_child(row)
		have.append(row)
	box.add_theme_constant_override("separation", int(6 * k))
	var d: float = round(RING_PX * k)
	for i in have.size():
		var row := have[i] as HBoxContainer
		row.visible = i < lines.size()
		if not row.visible:
			continue
		var e: Dictionary = lines[i]
		row.add_theme_constant_override("separation", int(round(RING_GAP_PX * k)))
		var ring := row.get_child(0) as Control
		var kl := ring.get_child(0) as Label
		var r := ring_of(e, pad)
		var key := str(r.key)
		var long := key.length() > KEY_SHORT
		var kpx := KEY_LONG_PX if long else RING_PX * Prompt.KEY_SHARE
		if str(kl.get_meta("kit", "")) != "%s@%s" % [Style.edge_key(k), kpx]:
			kl.label_settings = Prompt.words_settings(k, kpx)
			kl.set_meta("kit", "%s@%s" % [Style.edge_key(k), kpx])
		kl.text = key
		kl.visible = key != ""
		# a long key name ("Shift", "Space") widens the ring into a pill
		var w := d
		if long:
			w = maxf(d, round(Text.text_w(kl, key) + d * 0.75))
		ring.set("ring", str(r.ring))
		ring.set_meta("ring", str(r.ring))
		ring.custom_minimum_size = Vector2(w, d)
		ring.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		kl.position = Vector2.ZERO
		kl.size = Vector2(w, d)
		var wl := row.get_child(1) as Label
		Text.use(wl, "hint", k)
		var wkey := str(e.get("key", ""))
		wl.text = Words.word(wkey)
		wl.custom_minimum_size = Vector2(0, d)
		var rl := row.get_child(2) as Label
		Text.use(rl, "hint_dim", k)
		var rkey := wkey.replace("hint_", "hintrom_")
		var rom := Words.word(rkey)
		rl.text = rom if rom != rkey else ""
		rl.visible = rl.text != ""
		rl.custom_minimum_size = Vector2(0, d)


func _layout(h: CanvasLayer) -> void:
	var k: float = h.k
	var screen: Vector2 = h.get_viewport().get_visible_rect().size
	var mg := HudModel.margin(screen)
	var gap := GAP * k
	var on_map := model.mode() == "map"
	var vehicle := model.mode() == "vehicle"
	var a := motion.alpha("hints")
	var op := model.opacity()
	var lines: Array = model.shown_lines() if model.showing() else (model.lines.get(model.mode(), []) as Array)
	var use := map_stack if on_map else stack
	var other := stack if on_map else map_stack
	other.visible = false
	var drawn := motion.drawn("hints") and not lines.is_empty() and model.mode() != ""
	if drawn:
		_fill(map_rows if on_map else rows, lines, k, bool(h.pad_in_use))
		use.size = Vector2.ZERO
		use.size = use.get_combined_minimum_size()
	var sz := use.size if drawn else Vector2(300, 120) * k
	var right := screen.x - mg.x
	var bottom := screen.y - mg.y
	var speed: Control = h._speed
	# the speed while it is drawn, its exit fade after F out included (P2-1125: the stack never draws over it)
	var speed_on := speed.visible and speed.modulate.a > 0.01
	if on_map:
		var ms := h.get_node_or_null("/root/MapScreen")
		var panel: Variant = ms.get("_panel") if ms != null else null
		right = (panel as Control).get_global_rect().position.x - 16.0 * k if panel is Control else right
		bottom = screen.y - 24.0 * k
	elif speed_on:
		bottom = speed.get_global_rect().position.y - gap
	rect = Rect2(Vector2(right - sz.x, bottom - sz.y), sz)
	where = "map" if on_map else ("vehicle" if vehicle else "foot")
	use.visible = drawn
	use.position = rect.position + motion.offset("hints") * k
	use.modulate.a = a * op
	if drawn and a > 0.01:
		peak = maxi(peak, lines.size())
	# the region of the speed and the stack in a vehicle (nothing drawn behind them since P2-1124)
	if speed_on:
		var sr := speed.get_global_rect()
		var top := lerpf(sr.position.y, rect.position.y, a if drawn else 0.0)
		var w := maxf(sr.size.x, rect.size.x if drawn else 0.0)
		back_rect = Rect2(Vector2(right - w, top), Vector2(w, sr.end.y - top))
	else:
		back_rect = Rect2()
	h.slots["hints"] = rect


## The stack's group as hud('info').groups reports it (from its own motion).
func group_info() -> Dictionary:
	return (motion.info() as Dictionary).get("hints", {})


func info() -> Dictionary:
	var use := map_stack if model.mode() == "map" else stack
	var shown := use.is_visible_in_tree() and use.modulate.a > 0.01
	var texts: Array[String] = []
	var box := map_rows if model.mode() == "map" else rows
	for row in box.get_children():
		if (row as Control).visible and shown:
			texts.append("%s %s" % [(row.get_child(0).get_child(0) as Label).text, (row.get_child(1) as Label).text])
	var ring_rows := []
	for row in box.get_children():
		if (row as Control).visible and shown:
			var ring := row.get_child(0) as Control
			var rr := ring.get_global_rect()
			ring_rows.append({"ring": str(ring.get_meta("ring", "")), "key": (ring.get_child(0) as Label).text,
				"rect": [snappedf(rr.position.x, 0.1), snappedf(rr.position.y, 0.1), snappedf(rr.size.x, 0.1), snappedf(rr.size.y, 0.1)]})
	var out := model.info()
	out["lines"] = texts.size() if shown else 0
	out["alpha"] = snappedf(use.modulate.a if use.visible else 0.0, 0.001)
	out["where"] = where
	out["peak"] = peak
	out["backing"] = [snappedf(back_rect.position.x, 0.1), snappedf(back_rect.position.y, 0.1), snappedf(back_rect.size.x, 0.1),
		snappedf(back_rect.size.y, 0.1)]
	out["errors"] = errors
	out["rings"] = ring_rows
	out["panels"] = panels()
	return {"visible": shown, "text": " / ".join(texts), "value": out,
		"rect": [snappedf(rect.position.x, 0.1), snappedf(rect.position.y, 0.1), snappedf(rect.size.x, 0.1), snappedf(rect.size.y, 0.1)]}


## The panels the stack draws (0 since P2-1124: no backing, no stack panel).
func panels() -> int:
	return Text.panels_of(stack) + Text.panels_of(map_stack)


## Every label of both stacks, shown or not (the look read: each in a kit font).
func all_labels() -> Array:
	var out := []
	for box in [rows, map_rows]:
		for row in (box as VBoxContainer).get_children():
			out.append(row.get_child(0).get_child(0))
			out.append(row.get_child(1))
			out.append(row.get_child(2))
	return out


## The words of the lines on screen (the HUD's smallest text check).
func labels() -> Array[Label]:
	var out: Array[Label] = []
	for box in [rows, map_rows]:
		for row in (box as VBoxContainer).get_children():
			if (row as Control).is_visible_in_tree():
				out.append(row.get_child(0).get_child(0) as Label)
				out.append(row.get_child(1) as Label)
				if (row.get_child(2) as Label).visible:
					out.append(row.get_child(2) as Label)
	return out

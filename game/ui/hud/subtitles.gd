## Autoload Subtitles: the subtitle of the line playing (P2-1071, GAMEPLAY_TRACK.md GP-8; the owner's HUD answer Q4 A:
## English UI, Hinglish subtitles). Grey on purpose: a dark panel, light text; fonts and colour are the HUD look pass.
## Bottom centre at 1080p: the speaker's name (18 px), the romanized Hinglish line (28 px) and the English row below
## (22 px, on unless the setting `english` is off). Never over a prompt or the start card: the panel moves up above
## anything it would cover (place()). It reads the autoload Lines each frame, so it shows in the frame its
## dialogue:line is sent (Lines plays on the sim tick, which runs before the frame's _process).
## Hidden with the HUD (pause, a card that covers the HUD, the map screen, fly mode, no player): it asks Hud.hidden.
## In the group "hud" (hud(false) hides it). Debug: hud('subs') is info() plus Lines.info().
## P2-1099: the HUD group "subtitles" (bottom centre): its show and hide go through the HUD's motion module (Hud.motion:
## a slide up from the bottom edge, a fade out that keeps the last line), its bottom edge on the HUD's bottom base line
## (Hud.bottom_base(): the safe margin in a vehicle, over the character's feet on foot), above the entry prompt
## fallback, never into the centre third of the screen.
extends CanvasLayer

const BG := Color(0.06, 0.07, 0.08, 0.72)
const INK := Color(0.97, 0.97, 0.94)
const DIM := Color(0.8, 0.8, 0.76)
## Font sizes at 1080p.
const SPEAKER_PX := 18.0
const LINE_PX := 28.0
const EN_PX := 22.0
## Bottom gap at 1080p (the HUD's safe margin is 56 px), the gap kept round what it avoids, the widest panel.
const BOTTOM := 64.0
const GAP := 10.0
const MAX_W := 1000.0

var english := true
var k := 1.0
var _panel: PanelContainer
var _speaker: Label
var _line: Label
var _en: Label
var _seq := -1
var _sig := ""
## The process frame the current line first showed in, and the frame its dialogue:line was sent in.
var shown_frame := -1
var event_frame := -1
var _avoid: Array[Rect2] = []
var _pos := Vector2.ZERO
## The last 8 lines shown: {seq, id, lagFrames}.
var history: Array[Dictionary] = []


func _ready() -> void:
	layer = 85
	process_mode = Node.PROCESS_MODE_ALWAYS
	add_to_group("hud")
	_panel = PanelContainer.new()
	_panel.name = "Subtitle"
	_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var st := StyleBoxFlat.new()
	st.bg_color = BG
	st.set_corner_radius_all(6)
	_panel.add_theme_stylebox_override("panel", st)
	add_child(_panel)
	var box := VBoxContainer.new()
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.add_theme_constant_override("separation", 2)
	_panel.add_child(box)
	_speaker = _label(box, DIM)
	_line = _label(box, INK)
	_en = _label(box, DIM)
	_panel.visible = false


func _process(_delta: float) -> void:
	var lines := get_node_or_null("/root/Lines")
	var cur: Dictionary = lines.model.current if lines != null else {}
	var hud := get_node_or_null("/root/Hud")
	var hidden := hud != null and str(hud.get("hidden")) != ""
	var motion: RefCounted = hud.motion if hud != null and "motion" in hud else null
	var want := not cur.is_empty()
	if motion != null:
		motion.want("subtitles", true, want)
	var drawn: bool = motion.drawn("subtitles") if motion != null else want
	_panel.visible = drawn and not hidden
	if not _panel.visible:
		return
	var screen := get_viewport().get_visible_rect().size
	var base: float = float(hud.bottom_base()) if hud != null and hud.has_method("bottom_base") else screen.y - BOTTOM * k
	if motion != null:
		_panel.modulate.a = motion.alpha("subtitles")
	if not want:
		# fading out: the last line stays where it was
		_panel.position = _pos + (motion.offset("subtitles") * k if motion != null else Vector2.ZERO)
		return
	var seq := int(lines.model.seq)
	if seq != _seq:
		_seq = seq
		shown_frame = Engine.get_process_frames()
		event_frame = int(lines.last_frame)
		history.append({"seq": seq, "id": str(cur.get("id", "")), "lagFrames": shown_frame - event_frame})
		if history.size() > 8:
			history.pop_front()
	_fill(cur)
	_avoid = avoid_rects()
	_panel.size = Vector2.ZERO
	_pos = place(_panel.get_combined_minimum_size(), screen, k, _avoid, base)
	_panel.position = _pos + (motion.offset("subtitles") * k if motion != null else Vector2.ZERO)


func _fill(cur: Dictionary) -> void:
	var screen := get_viewport().get_visible_rect().size
	k = maxf(0.5, screen.y / 1080.0)
	var sig := "%d|%s|%s|%.3f" % [_seq, english, screen, k]
	if sig == _sig:
		return
	_sig = sig
	var pad := _panel.get_theme_stylebox("panel") as StyleBoxFlat
	pad.content_margin_left = 20 * k
	pad.content_margin_right = 20 * k
	pad.content_margin_top = 8 * k
	pad.content_margin_bottom = 10 * k
	_size(_speaker, SPEAKER_PX)
	_size(_line, LINE_PX)
	_size(_en, EN_PX)
	_speaker.text = str(cur.get("speaker", ""))
	_speaker.visible = _speaker.text != ""
	_line.text = str(cur.get("romanized", ""))
	_en.text = str(cur.get("en", ""))
	_en.visible = english and _en.text != ""
	var w := 0.0
	for l: Label in [_speaker, _line, _en]:
		l.custom_minimum_size = Vector2.ZERO
		if l.visible:
			w = maxf(w, l.get_theme_font("font").get_string_size(l.text, HORIZONTAL_ALIGNMENT_LEFT, -1, l.get_theme_font_size("font_size")).x)
	# no wrap unless a row is wider than MAX_W (a wrapping label sizes from last frame's width: tall on its first frame)
	var wrap := w + 2.0 > MAX_W * k
	for l: Label in [_speaker, _line, _en]:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART if wrap else TextServer.AUTOWRAP_OFF
		l.custom_minimum_size.x = MAX_W * k if wrap else 0.0


## Where the panel goes: bottom centre, its bottom edge on `base` (px from the top; below 0: BOTTOM px over the screen's
## bottom edge); when it would cover a rect to avoid (grown by GAP), it moves up above that rect, and again for the
## next, never into the centre third (its top stays under two thirds of the height).
static func place(size: Vector2, screen: Vector2, k: float, avoid: Array[Rect2], base := -1.0) -> Vector2:
	var bottom := base if base > 0.0 else screen.y - BOTTOM * k
	var pos := Vector2(floorf((screen.x - size.x) * 0.5), floorf(bottom - size.y))
	for _i in 6:
		var moved := false
		for r in avoid:
			if Rect2(pos, size).intersects(r.grow(GAP * k)):
				pos.y = floorf(r.position.y - GAP * k - size.y)
				moved = true
		if not moved:
			break
	pos.y = maxf(pos.y, ceilf(screen.y * 2.0 / 3.0))
	return pos


## The panel's screen rect while it is drawn, else an empty rect (the HUD's group list).
func rect() -> Rect2:
	return _panel.get_global_rect() if _panel != null and _panel.is_visible_in_tree() else Rect2()


## What the subtitle must not cover: the HUD's prompt and the mission start card, when they show.
func avoid_rects() -> Array[Rect2]:
	var out: Array[Rect2] = []
	var hud := get_node_or_null("/root/Hud")
	if hud != null and hud.has_method("prompt_rect"):
		var r: Variant = hud.prompt_rect()
		if r is Rect2:
			out.append(r)
	var cards := get_node_or_null("/root/Cards")
	if cards != null and cards.has_method("start_rect"):
		var c: Variant = cards.start_rect()
		if c is Rect2:
			out.append(c)
	return out


func _size(l: Label, px: float) -> void:
	l.add_theme_font_size_override("font_size", int(round(px * k)))


static func _label(parent: Control, colour: Color) -> Label:
	var l := Label.new()
	l.add_theme_color_override("font_color", colour)
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.6))
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(l)
	return l


static func _rect(r: Rect2) -> Array:
	return [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)]


## {visible, seq, id, speaker, rows: [{row, text, px, rect}], rect, shownFrame, eventFrame, lagFrames, history, avoid, overlaps,
## english, screen}. px is the font size at the window's height; at 1080p it is the 1080p size.
func info() -> Dictionary:
	var shown := visible and _panel.is_visible_in_tree()
	var rows: Array = []
	for pair: Array in [["speaker", _speaker], ["line", _line], ["en", _en]]:
		var l: Label = pair[1]
		if shown and l.visible:
			rows.append({"row": pair[0], "text": l.text, "px": l.get_theme_font_size("font_size"), "rect": _rect(l.get_global_rect())})
	var pr := _panel.get_global_rect()
	var over := false
	for r in _avoid:
		if shown and pr.intersects(r):
			over = true
	var lines := get_node_or_null("/root/Lines")
	var cur: Dictionary = lines.model.current if lines != null else {}
	return {"visible": shown, "seq": _seq, "id": str(cur.get("id", "")) if shown else "", "speaker": _speaker.text if shown else "",
		"rows": rows, "rect": _rect(pr), "shownFrame": shown_frame, "eventFrame": event_frame,
		"lagFrames": shown_frame - event_frame if shown_frame >= 0 and event_frame >= 0 else null,
		"history": history, "avoid": _avoid.map(func(r: Rect2) -> Array: return _rect(r)), "overlaps": over, "english": english,
		"screen": [get_viewport().get_visible_rect().size.x, get_viewport().get_visible_rect().size.y]}

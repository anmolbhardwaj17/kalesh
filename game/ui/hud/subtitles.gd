## Autoload Subtitles: the caption of the line playing (P2-1071; restyled by P2-1117 to the owner's GTA VI reference,
## harness/design/HUD_GTA6_REFERENCE.md "Owner direction 2026-12-10", caption_and_prompt.png).
## One small line of plain white sans (the HUD look kit's "caption" style, hud_style.gd: Figtree 23 px at 1080p, scaled
## with the window height) with the kit's soft dark shadow only: no box or panel, no speaker colour bar, no speaker name
## (game/data/hud.json subtitles.speaker false), no English row and no Devanagari row. Captions are Hinglish only: the
## text is the line's "hinglish" field; a line without one shows its romanized field and info() flags it (fallback).
## One row where it fits, else at most 2 balanced rows inside 60 percent of the screen width (wrap_rows()).
## Bottom centre. In a vehicle its bottom edge sits on the HUD's bottom base line (Hud.bottom_base(), the safe margin).
## On foot it stays under the character's feet when it fits there with FEET_GAP clear (bottom at the safe margin, lower
## if the feet are low, never closer than LOW_PX to the screen edge), so it never covers the legs; else, and whenever the entry prompt sits at
## its bottom centre fallback, it goes back on the HUD base line over the feet, above the prompt (P2-1099).
## Never over a prompt or the mission start card: it moves up above anything it would cover (place()).
## It reads the autoload Lines each frame, so it shows in the frame its dialogue:line is sent.
## Hidden with the HUD (pause, a card that covers the HUD, the map screen, fly mode, no player): it asks Hud.hidden.
## In the group "hud" (hud(false) hides it). Debug: hud('subs') is info() plus Lines.info().
## Show and hide go through the HUD's motion module (Hud.motion, group "subtitles").
## P2-1148: the HUD page's subtitle size (Hud.settings.subtitle_k(): 1.0, 1.3 or 1.6 times the caption style).
extends CanvasLayer

const Style := preload("res://ui/hud/hud_style.gd")
const CONFIG := "res://data/hud.json"
## Bottom gap at 1080p when there is no Hud to ask, and the on-foot line under the feet (the reference sits a little
## over the HUD's 5 percent safe margin).
const BOTTOM := 64.0
## The gap kept round what it avoids and under the feet, px at 1080p.
const GAP := 10.0
## On foot it may sit this close to the bottom edge to stay under the feet (px at 1080p).
const LOW_PX := 18.0
## On foot the clear gap kept between the feet (the ground point under the player) and the caption's top, px at 1080p
## (reader 2026-12-10: 30 px nearly touched the sandals).
const FEET_GAP := 48.0
## The widest the text may run, as a part of the screen width, and the most rows.
const MAX_W_FRAC := 0.6
const MAX_ROWS := 2
## Devanagari, U+0900 to U+097F: never drawn.
const DEVANAGARI := Vector2i(0x0900, 0x097F)

var show_speaker := false
var k := 1.0
## The caption size factor of the HUD page (P2-1148).
var size_k := 1.0
var _box: VBoxContainer
var _speaker: Label
var _line: Label
var _seq := -1
var _sig := ""
var _text := ""
var _fallback := false
var _wrapped := PackedStringArray()
## The process frame the current line first showed in, and the frame its dialogue:line was sent in.
var shown_frame := -1
var event_frame := -1
var _avoid: Array[Rect2] = []
var _pos := Vector2.ZERO
var _placed := ""
## The last 8 lines shown: {seq, id, lagFrames, fallback}.
var history: Array[Dictionary] = []


func _ready() -> void:
	layer = 85
	process_mode = Node.PROCESS_MODE_ALWAYS
	add_to_group("hud")
	var cfg := _config()
	show_speaker = bool(cfg.get("speaker", false))
	_box = VBoxContainer.new()
	_box.name = "Subtitle"
	_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_box.add_theme_constant_override("separation", 0)
	add_child(_box)
	_speaker = _label(_box)
	_line = _label(_box)
	_box.visible = false


func _size_k() -> float:
	var hud := get_node_or_null("/root/Hud")
	var st: Variant = hud.get("settings") if hud != null else null
	return float(st.subtitle_k()) if st != null else 1.0


static func _config() -> Dictionary:
	var j := JSON.new()
	if not FileAccess.file_exists(CONFIG) or j.parse(FileAccess.get_file_as_string(CONFIG)) != OK or not (j.data is Dictionary):
		return {}
	var s: Variant = (j.data as Dictionary).get("subtitles", {})
	return s if s is Dictionary else {}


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
	_box.visible = drawn and not hidden
	if not _box.visible:
		return
	var screen := get_viewport().get_visible_rect().size
	if motion != null:
		_box.modulate.a = motion.alpha("subtitles")
	if not want:
		# fading out: the last line stays where it was
		_box.position = _pos + (motion.offset("subtitles") * k if motion != null else Vector2.ZERO)
		return
	var seq := int(lines.model.seq)
	if seq != _seq:
		_seq = seq
		shown_frame = Engine.get_process_frames()
		event_frame = int(lines.last_frame)
		var c := caption_of(cur)
		history.append({"seq": seq, "id": str(cur.get("id", "")), "lagFrames": shown_frame - event_frame, "fallback": c.fallback})
		if history.size() > 8:
			history.pop_front()
	_fill(cur)
	_avoid = avoid_rects()
	_box.size = Vector2.ZERO
	var size := _box.get_combined_minimum_size()
	var hud_base: float = float(hud.bottom_base()) if hud != null and hud.has_method("bottom_base") else screen.y - BOTTOM * k
	var feet := float(hud.get("feet_y")) if hud != null and hud.get("feet_y") != null else -1.0
	var fallback_prompt := hud != null and str(hud.get("prompt_at")) == "fallback"
	var base := base_line(screen, k, size.y, feet, hud_base, fallback_prompt)
	_placed = "under_feet" if feet > 0.0 and base != hud_base else "base"
	_pos = place(size, screen, k, _avoid, base)
	_box.position = _pos + (motion.offset("subtitles") * k if motion != null else Vector2.ZERO)


## The text a caption shows for a line: its "hinglish" field, else its romanized field (fallback true). Pure.
static func caption_of(line: Dictionary) -> Dictionary:
	var h := str(line.get("hinglish", "")).strip_edges()
	if h != "":
		return {"text": h, "fallback": false}
	return {"text": str(line.get("romanized", "")).strip_edges(), "fallback": true}


## How many Devanagari characters a text has (captions must have 0). Pure.
static func devanagari_count(s: String) -> int:
	var n := 0
	for i in s.length():
		var c := s.unicode_at(i)
		if c >= DEVANAGARI.x and c <= DEVANAGARI.y:
			n += 1
	return n


## The rows a caption wraps to: one when the whole text fits max_w, else the two-row split at a space whose wider row
## is narrowest (balanced, as film captions), else greedy rows (more than 2 only for a text too long for any split).
static func wrap_rows(text: String, font: Font, px: int, max_w: float) -> PackedStringArray:
	var out := PackedStringArray()
	var t := text.strip_edges()
	if font == null or _w(font, t, px) <= max_w:
		out.append(t)
		return out
	var words := t.split(" ", false)
	var best := -1
	var best_w := INF
	for i in range(1, words.size()):
		var a := " ".join(words.slice(0, i))
		var b := " ".join(words.slice(i))
		var w := maxf(_w(font, a, px), _w(font, b, px))
		if w <= max_w and w < best_w:
			best_w = w
			best = i
	if best > 0:
		out.append(" ".join(words.slice(0, best)))
		out.append(" ".join(words.slice(best)))
		return out
	var row := ""
	for wd: String in words:
		var next := wd if row == "" else row + " " + wd
		if row != "" and _w(font, next, px) > max_w:
			out.append(row)
			row = wd
		else:
			row = next
	if row != "":
		out.append(row)
	return out


static func _w(font: Font, s: String, px: int) -> float:
	return font.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, px).x


## The bottom edge for a caption of height h (px from the top). In a vehicle (no feet on screen) and while the entry
## prompt sits at its bottom centre fallback: the HUD base line. On foot: under the feet when it fits (at the safe
## margin, or lower down to LOW_PX over the bottom edge when the feet are low), else the HUD base line (over the feet).
## Pure.
static func base_line(screen: Vector2, k: float, h: float, feet_y: float, hud_base: float, prompt_fallback := false) -> float:
	if feet_y <= 0.0 or prompt_fallback:
		return hud_base
	var safe := screen.y - BOTTOM * k
	var under := maxf(safe, ceilf(feet_y + FEET_GAP * k + h))
	if under <= screen.y - LOW_PX * k:
		return under
	return hud_base


func _fill(cur: Dictionary) -> void:
	var screen := get_viewport().get_visible_rect().size
	k = maxf(0.5, screen.y / 1080.0)
	size_k = _size_k()
	var sig := "%d|%s|%.3f|%s|%.1f|%.2f" % [_seq, screen, k, show_speaker, Style.day_now, size_k]
	if sig == _sig:
		return
	_sig = sig
	var c := caption_of(cur)
	_text = c.text
	_fallback = c.fallback
	Style.apply(_line, "caption", k * size_k)
	Style.apply(_speaker, "caption", k * size_k * 0.8)
	_speaker.label_settings.font_color = Style.TEXT_DIM
	var px := Style.px("caption", k * size_k)
	_wrapped = wrap_rows(_text, _line.label_settings.font, px, screen.x * MAX_W_FRAC)
	_line.text = "\n".join(_wrapped)
	_speaker.text = str(cur.get("speaker", "")) if show_speaker else ""
	_speaker.visible = _speaker.text != ""


## Where the caption goes: bottom centre, its bottom edge on `base` (px from the top; below 0: BOTTOM px over the
## screen's bottom edge); when it would cover a rect to avoid (grown by GAP), it moves up above that rect, and again for
## the next, never into the centre third (its top stays under two thirds of the height).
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


## The caption's screen rect while it is drawn, else an empty rect (the HUD's group list).
func rect() -> Rect2:
	return _box.get_global_rect() if _box != null and _box.is_visible_in_tree() else Rect2()


## What the caption must not cover: the HUD's prompt and the mission start card, when they show.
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


## The on-foot character's screen boxes (empty rects when not on foot or off screen): body (feet to 1.8 m up, 0.35 m
## either side) and shins (0.08 to 0.5 m up). The bottom of each box is the lower of its corners on screen.
func body_rects() -> Dictionary:
	var out := {"body": Rect2(), "shins": Rect2()}
	var hud := get_node_or_null("/root/Hud")
	if hud == null or float(hud.get("feet_y")) <= 0.0 or not hud.has_method("player_node"):
		return out
	var p: Node3D = hud.player_node()
	var cam := get_viewport().get_camera_3d()
	if p == null or cam == null:
		return out
	var right := cam.global_transform.basis.x
	right.y = 0.0
	right = right.normalized() * 0.35
	for pair: Array in [["body", 0.0, 1.8], ["shins", 0.08, 0.5]]:
		var pts: Array[Vector2] = []
		for h: float in [float(pair[1]), float(pair[2])]:
			for s: float in [-1.0, 1.0]:
				var w := p.global_position + Vector3.UP * h + right * s
				if cam.is_position_behind(w):
					continue
				pts.append(cam.unproject_position(w))
		if pts.size() < 4:
			continue
		var r := Rect2(pts[0], Vector2.ZERO)
		for q in pts:
			r = r.expand(q)
		out[pair[0]] = r
	return out


## How many panels (a PanelContainer, a Panel or a drawn style box) sit behind the caption text. 0 by design.
func panel_count() -> int:
	var n := 0
	var nodes: Array[Node] = [_box]
	nodes.append_array(_box.find_children("*", "", true, false))
	for c: Node in nodes:
		if c is PanelContainer or c is Panel:
			n += 1
		elif c is Label:
			var sb := (c as Label).get_theme_stylebox("normal")
			if sb != null and not (sb is StyleBoxEmpty):
				n += 1
	return n


static func _label(parent: Control) -> Label:
	var l := Label.new()
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.autowrap_mode = TextServer.AUTOWRAP_OFF
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.add_theme_stylebox_override("normal", StyleBoxEmpty.new())
	parent.add_child(l)
	return l


static func _rect(r: Rect2) -> Array:
	return [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)]


static func _overlap(a: Rect2, b: Rect2) -> float:
	if a.size == Vector2.ZERO or b.size == Vector2.ZERO:
		return 0.0
	var i := a.intersection(b)
	return 0.0 if i.size.x <= 0.0 or i.size.y <= 0.0 else i.size.y


## {visible, seq, id, speaker, text, fallback, panels, lineRows, font, rows: [{row, text, px, rect}], rect, shownFrame,
## eventFrame, lagFrames, history, avoid, overlaps, placed, body, shins, bodyOverlapPx, shinOverlapPx, startCard,
## startOverlapPx, prompt, promptOverlapPx, devanagari, maxWidth, screen}. The overlaps are px of height shared with
## the caption's rect (0 when apart). px is the font size at the window's height; at 1080p it is the 1080p size. rows are the drawn labels
## (the speaker only when hud.json subtitles.speaker is on); lineRows the wrapped rows of the caption text.
func info() -> Dictionary:
	var shown := visible and _box.is_visible_in_tree()
	var rows: Array = []
	for pair: Array in [["speaker", _speaker], ["line", _line]]:
		var l: Label = pair[1]
		if shown and l.visible and l.text != "":
			rows.append({"row": pair[0], "text": l.text, "px": l.label_settings.font_size if l.label_settings != null else 0,
				"rect": _rect(l.get_global_rect())})
	var pr := _box.get_global_rect()
	var over := false
	for r in _avoid:
		if shown and pr.intersects(r):
			over = true
	var lines := get_node_or_null("/root/Lines")
	var cur: Dictionary = lines.model.current if lines != null else {}
	var bodies := body_rects() if shown else {"body": Rect2(), "shins": Rect2()}
	var font := _line.label_settings.font if _line.label_settings != null else null
	var start := Rect2()
	var cards := get_node_or_null("/root/Cards")
	if cards != null and cards.has_method("start_rect") and cards.start_rect() is Rect2:
		start = cards.start_rect()
	var prompt := Rect2()
	var hud := get_node_or_null("/root/Hud")
	if hud != null and hud.has_method("prompt_rect") and hud.prompt_rect() is Rect2:
		prompt = hud.prompt_rect()
	return {"visible": shown, "seq": _seq, "id": str(cur.get("id", "")) if shown else "", "speaker": _speaker.text if shown else "",
		"text": _text if shown else "", "fallback": _fallback if shown else false, "panels": panel_count(),
		"lineRows": _wrapped.size() if shown else 0, "font": font.get_font_name() if font != null else "",
		"rows": rows, "rect": _rect(pr), "shownFrame": shown_frame, "eventFrame": event_frame,
		"lagFrames": shown_frame - event_frame if shown_frame >= 0 and event_frame >= 0 else null,
		"history": history, "avoid": _avoid.map(func(r: Rect2) -> Array: return _rect(r)), "overlaps": over, "placed": _placed,
		"body": _rect(bodies.body), "shins": _rect(bodies.shins), "bodyOverlapPx": _overlap(pr, bodies.body) if shown else 0.0,
		"shinOverlapPx": _overlap(pr, bodies.shins) if shown else 0.0, "startCard": _rect(start),
		"startOverlapPx": _overlap(pr, start) if shown else 0.0, "prompt": _rect(prompt),
		"promptOverlapPx": _overlap(pr, prompt) if shown else 0.0, "devanagari": devanagari_count(_line.text) if shown else 0,
		"feetY": snappedf(float(hud.get("feet_y")), 0.1) if hud != null and hud.get("feet_y") != null else -1.0,
		"feetGap": snappedf(FEET_GAP * k, 0.1), "sizeK": size_k,
		"maxWidth": snappedf(get_viewport().get_visible_rect().size.x * MAX_W_FRAC, 0.1),
		"screen": [get_viewport().get_visible_rect().size.x, get_viewport().get_visible_rect().size.y]}

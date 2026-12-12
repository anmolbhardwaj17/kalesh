## The busted and wasted card (P2-1170, GAME.md "Police and wanted"; pillar "Filmi, never cheap"): over the whole
## screen the title (card_busted or card_wasted, ui.csv) in tall condensed capitals with its line under it
## (card_busted_sub, card_wasted_sub), then the screen goes to black; the black lifts on the wake place. One
## CanvasLayer over the HUD, in the group "hud_cover" while it shows (the HUD hides under it, hud.gd _covered()).
## Driven by police/wanted_wake.gd: show(kind), set_black(a) each tick, hide_card(). Pure part: title_alpha(t).
extends CanvasLayer

const Style := preload("res://ui/hud/hud_style.gd")
const Words := preload("res://ui/hud/hud_words.gd")
## The title comes in over this many seconds.
const TITLE_IN_S := 0.25
## The title's size and its line's at 1080p.
const TITLE_PX := 104
const SUB_PX := 26
## The dim of the first beat behind the title (the black comes on top).
const DIM_A := 0.35
const TITLE_RED := Color("#C8262B")

var kind := ""
var black := 0.0
var shown_t := 0.0
## True once the black lifts on the wake place: the words go with it.
var rising := false
var _dim: ColorRect
var _black: ColorRect
var _title: Label
var _sub: Label
var _box: VBoxContainer


func _ready() -> void:
	layer = 90
	process_mode = Node.PROCESS_MODE_ALWAYS
	_dim = _rect(Color(0, 0, 0, 0))
	_box = VBoxContainer.new()
	_box.set_anchors_preset(Control.PRESET_FULL_RECT)
	_box.alignment = BoxContainer.ALIGNMENT_CENTER
	_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_box)
	_title = _label(_box)
	_sub = _label(_box)
	_black = _rect(Color(0, 0, 0, 0))
	# the words stay over the black until it lifts
	move_child(_box, get_child_count() - 1)
	visible = false


func _rect(c: Color) -> ColorRect:
	var r := ColorRect.new()
	r.set_anchors_preset(Control.PRESET_FULL_RECT)
	r.color = c
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(r)
	return r


func _label(parent: Control) -> Label:
	var l := Label.new()
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(l)
	return l


## The title's alpha t seconds after the card came up. Pure.
static func title_alpha(t: float) -> float:
	return clampf(t / TITLE_IN_S, 0.0, 1.0)


## Shows the card of a kind ("busted" or "wasted").
func show_card(k: String) -> void:
	kind = k
	shown_t = 0.0
	black = 0.0
	rising = false
	var vh := float(get_viewport().get_visible_rect().size.y) if get_viewport() != null else 1080.0
	var sc := maxf(vh / 1080.0, 0.5)
	Style.apply(_title, "prompt", sc)
	(_title.label_settings as LabelSettings).font_size = int(round(TITLE_PX * sc))
	(_title.label_settings as LabelSettings).font_color = TITLE_RED if k == "wasted" else Style.TEXT
	Style.apply(_sub, "caption", sc)
	(_sub.label_settings as LabelSettings).font_size = int(round(SUB_PX * sc))
	_title.text = Words.word("card_" + k)
	_sub.text = Words.word("card_%s_sub" % k)
	visible = true
	if not is_in_group("hud_cover"):
		add_to_group("hud_cover")
	_apply()


## One step of the card: the title's fade in and the black over the screen (0 none, 1 all black).
func step(dt: float, black_a: float) -> void:
	if not visible:
		return
	shown_t += dt
	black = clampf(black_a, 0.0, 1.0)
	_apply()


func _apply() -> void:
	var a := title_alpha(shown_t) * (black if rising else 1.0)
	_dim.color = Color(0, 0, 0, DIM_A * a)
	_black.color = Color(0, 0, 0, black)
	_title.modulate = Color(1, 1, 1, a)
	_sub.modulate = Color(1, 1, 1, a)


func hide_card() -> void:
	visible = false
	kind = ""
	if is_in_group("hud_cover"):
		remove_from_group("hud_cover")


## {visible, kind, title, sub, black, titleAlpha, rising}.
func info() -> Dictionary:
	return {"visible": visible, "kind": kind, "title": _title.text if _title != null else "",
		"sub": _sub.text if _sub != null else "", "black": snappedf(black, 0.001),
		"titleAlpha": snappedf(title_alpha(shown_t), 0.001), "rising": rising}

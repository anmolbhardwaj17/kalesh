## The grey "Saved" note (P2-1064): a small panel in the bottom right corner for SHOW_S after each save or autosave,
## with the reason in plain words. Grey on purpose (GAMEPLAY_TRACK.md: the look pass is
## refine work). In the group "hud", so the debug hook hud(false) hides it. Made by the SaveGame autoload on its first
## write; it never takes input.
extends CanvasLayer

const SHOW_S := 3.0
const FADE_S := 0.5
const WORDS := {
	"vehicle_exit": "on foot", "timer": "autosave", "quit": "on quit", "mission_end": "mission done",
	"switch": "character switch", "manual": "game saved",
}

## Seconds the note still shows (0 hidden).
var left := 0.0
var text := ""
var _panel: PanelContainer
var _title: Label
var _sub: Label


## A pure helper: the second line for a write kind and reason.
static func words(kind: String, reason: String) -> String:
	if kind == "save":
		return WORDS.manual
	# a mission pass autosaves with the reason mission_<id> (R-047: never the raw key)
	if reason.begins_with("mission_"):
		return WORDS.mission_end
	return str(WORDS.get(reason, reason.replace("_", " ")))


func _ready() -> void:
	layer = 90
	process_mode = Node.PROCESS_MODE_ALWAYS
	add_to_group("hud")
	_panel = PanelContainer.new()
	var st := StyleBoxFlat.new()
	st.bg_color = Color(0.11, 0.12, 0.13, 0.78)
	st.set_corner_radius_all(6)
	st.content_margin_left = 14
	st.content_margin_right = 14
	st.content_margin_top = 8
	st.content_margin_bottom = 8
	_panel.add_theme_stylebox_override("panel", st)
	_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 0)
	_title = Label.new()
	_title.text = "SAVED"
	_title.add_theme_color_override("font_color", Color(0.93, 0.93, 0.9))
	_sub = Label.new()
	_sub.add_theme_color_override("font_color", Color(0.72, 0.72, 0.7))
	box.add_child(_title)
	box.add_child(_sub)
	_panel.add_child(box)
	add_child(_panel)
	_panel.visible = false


func show_saved(kind: String, reason: String) -> void:
	text = words(kind, reason)
	if _sub == null:
		return
	_sub.text = text
	left = SHOW_S
	_panel.visible = true
	_panel.modulate.a = 1.0
	_layout()


func _process(delta: float) -> void:
	if left <= 0.0:
		return
	left = maxf(0.0, left - delta)
	_panel.modulate.a = clampf(left / FADE_S, 0.0, 1.0)
	_layout()
	if left <= 0.0:
		_panel.visible = false


## Bottom right, 24 px in at 1080 p, sized with the window height.
func _layout() -> void:
	var vs := get_viewport().get_visible_rect().size
	var k := maxf(0.6, vs.y / 1080.0)
	_title.add_theme_font_size_override("font_size", int(22 * k))
	_sub.add_theme_font_size_override("font_size", int(15 * k))
	var size := _panel.get_combined_minimum_size()
	_panel.size = size
	_panel.position = Vector2(vs.x - size.x - 24.0 * k, vs.y - size.y - 24.0 * k)


func info() -> Dictionary:
	return {"shown": _panel != null and _panel.visible, "left": snappedf(left, 0.01), "text": text}

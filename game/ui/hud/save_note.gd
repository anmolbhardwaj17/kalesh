## The "Saved" note (P2-1064): bottom right for SHOW_S after each save or autosave, with the reason in plain words.
## P2-1124 (owner direction 2026-12-10, closes R-037): no panel; "SAVED" in the look kit's label capitals and the reason
## under it dim (hud_style.gd), white with the soft shadow on the world. In the group "hud", so the debug hook hud(false)
## hides it. Made by the SaveGame autoload on its first write; it never takes input.
extends CanvasLayer

const Style := preload("res://ui/hud/hud_style.gd")
const Text := preload("res://ui/hud/hud_text.gd")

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
var _k := ""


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
	_panel.name = "SavedNote"
	_panel.add_theme_stylebox_override("panel", StyleBoxEmpty.new())
	_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 0)
	_title = Label.new()
	_title.name = "Title"
	_title.text = "SAVED"
	_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_sub = Label.new()
	_sub.name = "Reason"
	_sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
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


## Bottom right, 24 px in at 1080 p, sized with the window height; the kit's styles once per scale.
func _layout() -> void:
	var vs := get_viewport().get_visible_rect().size
	var k := maxf(0.6, vs.y / 1080.0)
	if _k != Style.edge_key(k):
		_k = Style.edge_key(k)
		Style.apply(_title, "label", k)
		Style.apply(_sub, "title", k)
	var size := _panel.get_combined_minimum_size()
	_panel.size = size
	_panel.position = Vector2(vs.x - size.x - 24.0 * k, vs.y - size.y - 24.0 * k)


func info() -> Dictionary:
	return {"shown": _panel != null and _panel.visible, "left": snappedf(left, 0.01), "text": text}


## The look read (hud('info').look.groups.saved): no panel, its two labels, shown now.
func look() -> Dictionary:
	return {"panels": Text.panels_of(_panel), "labels": [_title, _sub], "shown": _panel != null and _panel.visible}

## The world objective pin (P2-1149, closes the "barely reads" half of R-049; HUD.md "World objective pin"): a marigold
## diamond with the distance under it (the route distance the minimap and the compass show, else the straight one), over the mission marker (Missions.marker_at(), 5.2 m above its ground), so the
## goal reads from any distance. When the marker is off screen or behind the camera the pin waits at the left or
## right edge of the safe area, in the middle band of the height (clear of the corner groups), with a small arrow
## pointing the way. It fades out within FADE_NEAR_M of the player, where the world marker (mission_marker.gd) and the
## prompt take over. A world marker, not a HUD group: it may sit in the centre third. Under the HUD root (hidden with
## the HUD); the Hud autoload makes it (hud_build.gd) and sets `hud`.
extends Control

const Model := preload("res://ui/hud/hud_model.gd")
const Text := preload("res://ui/hud/hud_text.gd")
const MinimapModel := preload("res://ui/hud/minimap_model.gd")
const COLOUR := Color("#ffb224")
const OUTLINE := Color(0.04, 0.04, 0.05, 0.85)
const ANCHOR_UP_M := 5.2
## Fully gone at FADE_NEAR_M, full from FADE_NEAR_M + FADE_M.
const FADE_NEAR_M := 15.0
const FADE_M := 10.0
## The diamond's half size at 1080p (px) and the edge band (shares of the height).
const HALF_PX := 11.0
const BAND := Vector2(0.38, 0.62)

var hud: CanvasLayer = null
## "on" (over the marker), "edge" (at a screen edge), or "" (none).
var mode := ""
var at := Vector2.ZERO
## -1 left, 1 right (edge mode).
var side := 0
var dist_m := INF
var alpha := 0.0
var _label: Label
var _k := -1.0


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_preset(Control.PRESET_FULL_RECT)
	_label = Label.new()
	_label.name = "PinDistance"
	_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	add_child(_label)


## The distance words, as the compass and the minimap write them ("120 m", "1.26 km"); "" with no distance.
static func distance_text(m: float) -> String:
	return MinimapModel.fmt_distance(m) if is_finite(m) and m >= 0.0 else ""


## The pin's place for a marker on screen at s (or not), the camera's side of it and the screen: {mode, at, side}.
## Pure: in front and inside the safe area it stands on s; else at the safe area's left or right edge in the band.
static func place(in_front: bool, s: Vector2, side_sign: float, screen: Vector2, margin: Vector2, half: float) -> Dictionary:
	var safe := Rect2(margin, screen - margin * 2.0)
	if in_front and safe.has_point(s):
		return {"mode": "on", "at": s, "side": 0}
	var sd := -1 if side_sign < 0.0 else 1
	var x := margin.x + half * 2.0 if sd < 0 else screen.x - margin.x - half * 2.0
	var y := clampf(s.y if in_front else screen.y * 0.5, screen.y * BAND.x, screen.y * BAND.y)
	return {"mode": "edge", "at": Vector2(x, y), "side": sd}


func _process(_delta: float) -> void:
	var k: float = float(hud.get("k")) if hud != null else 1.0
	var ms := get_node_or_null("/root/Missions")
	var mk: Variant = ms.call("marker_at") if ms != null and ms.has_method("marker_at") else null
	var cam := get_viewport().get_camera_3d()
	var player := get_tree().get_first_node_in_group("player") as Node3D
	if not (mk is Vector3) or cam == null or player == null:
		_hide()
		return
	var mp: Vector3 = mk
	var pp: Vector3 = player.call("foot_position") if player.has_method("foot_position") else player.global_position
	dist_m = Vector2(mp.x - pp.x, mp.z - pp.z).length()
	alpha = clampf((dist_m - FADE_NEAR_M) / FADE_M, 0.0, 1.0)
	if alpha <= 0.0:
		_hide()
		return
	var anchor := mp + Vector3.UP * ANCHOR_UP_M
	var in_front := not cam.is_position_behind(anchor)
	var s := cam.unproject_position(anchor) if in_front else Vector2.ZERO
	var side_sign := (anchor - cam.global_position).dot(cam.global_transform.basis.x)
	var screen := get_viewport().get_visible_rect().size
	var p := place(in_front, s, side_sign, screen, Vector2(Model.MARGIN_X, Model.MARGIN_Y) * k, HALF_PX * k)
	mode = str(p.mode)
	at = p.at
	side = int(p.side)
	if not is_equal_approx(_k, k):
		_k = k
		Text.use(_label, "hint", k)
	var mm: Variant = hud.get("minimap") if hud != null else null
	var left_m: float = float(mm.get("left_m")) if mm is Node and "left_m" in mm else -1.0
	_label.text = distance_text(left_m if left_m >= 0.0 else dist_m)
	_label.size = Vector2.ZERO
	var ls := _label.get_combined_minimum_size()
	_label.size = ls
	_label.position = (at + Vector2(-ls.x * 0.5, HALF_PX * k * 1.25)).round()
	_label.visible = true
	modulate.a = alpha
	visible = true
	queue_redraw()


func _hide() -> void:
	mode = ""
	visible = false


func _draw() -> void:
	if mode == "":
		return
	var k: float = float(hud.get("k")) if hud != null else 1.0
	var h := HALF_PX * k
	var o := maxf(2.0, 2.5 * k)
	draw_colored_polygon(_diamond(at, h + o), OUTLINE)
	draw_colored_polygon(_diamond(at, h), COLOUR)
	if mode == "edge":
		# an arrow beside the diamond, pointing off the screen the way to go
		var tip := at + Vector2(float(side) * (h * 2.0 + 6.0 * k), 0.0)
		var base := at + Vector2(float(side) * (h + 5.0 * k), 0.0)
		var tri := PackedVector2Array([tip, base + Vector2(0.0, -h * 0.7), base + Vector2(0.0, h * 0.7)])
		draw_colored_polygon(tri, COLOUR)


static func _diamond(c: Vector2, h: float) -> PackedVector2Array:
	return PackedVector2Array([c + Vector2(0.0, -h * 1.25), c + Vector2(h, 0.0), c + Vector2(0.0, h * 1.25), c + Vector2(-h, 0.0)])


func info() -> Dictionary:
	return {"shown": visible and mode != "", "mode": mode, "at": [roundi(at.x), roundi(at.y)], "side": side,
		"distM": snappedf(dist_m, 0.1) if is_finite(dist_m) else null, "alpha": snappedf(alpha, 0.01), "text": _label.text if _label != null else ""}

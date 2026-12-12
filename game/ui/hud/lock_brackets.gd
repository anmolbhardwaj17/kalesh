## The soft lock brackets (P2-1164; HUD.md "Reticle and lock-on": a melee lock shows the brackets only;
## HUD_GTA6_REFERENCE.md "Owner direction 2026-12-10": bright white on the world with a soft shadow, no panel): four
## corner marks around the locked enemy's body on screen (feet to the top of the head, BODY_W of its height wide). A new
## lock closes in from SNAP_SCALE to 1 in SNAP_S with a fade in; the lock's end fades them out in FADE_S. A world
## marker, not a HUD group: it may sit in the centre third. Under the HUD root (hidden with the HUD); hud_build.gd makes
## it. Reads the player's fighter (player_mode.gd `fighter`, combat/player_fighter.gd lock) each drawn frame.
extends Control

const INK := Color("#F5F5F2")
const SHADOW := Color(0.02, 0.02, 0.03, 0.55)
## The body box: its top over the feet (m), its width as a share of its height on screen.
const TOP_M := 1.75
const BODY_W := 0.5
## A corner arm as a share of the box's shorter side, at least ARM_MIN_PX at 1080p; the line width at 1080p (px).
const ARM := 0.26
const ARM_MIN_PX := 9.0
const LINE_PX := 2.5
## The box is padded by this share of its height.
const PAD := 0.04
const SNAP_S := 0.12
const SNAP_SCALE := 1.3
const FADE_S := 0.15

var hud: CanvasLayer = null
## The locked fighter id ("" none) and its box on screen this frame.
var target := ""
var box := Rect2()
var alpha := 0.0
var _scale := 1.0
## The camera the box was last projected with (its instance id, 0 none).
var cam_id := 0
var _last := ""


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_preset(Control.PRESET_FULL_RECT)


## The body's box on screen from its feet and head points (screen px): the head over the feet, BODY_W of the height
## wide, padded by PAD. Pure.
static func box_of(feet: Vector2, head: Vector2) -> Rect2:
	var h := maxf(4.0, feet.y - head.y)
	var w := h * BODY_W
	var c := Vector2((feet.x + head.x) * 0.5, (feet.y + head.y) * 0.5)
	var size := Vector2(w, h) * (1.0 + PAD * 2.0)
	return Rect2(c - size * 0.5, size)


## The four corner marks of a box (pairs of points, for draw_multiline): an arm of `arm` px along each side.
static func corners(r: Rect2, arm: float) -> PackedVector2Array:
	var a := minf(arm, minf(r.size.x, r.size.y) * 0.5)
	var p0 := r.position
	var p1 := r.position + Vector2(r.size.x, 0.0)
	var p2 := r.end
	var p3 := r.position + Vector2(0.0, r.size.y)
	return PackedVector2Array([p0, p0 + Vector2(a, 0.0), p0, p0 + Vector2(0.0, a),
		p1, p1 - Vector2(a, 0.0), p1, p1 + Vector2(0.0, a),
		p2, p2 - Vector2(a, 0.0), p2, p2 - Vector2(0.0, a),
		p3, p3 + Vector2(a, 0.0), p3, p3 - Vector2(0.0, a)])


func _process(delta: float) -> void:
	var pm := get_tree().get_first_node_in_group("player_mode")
	var fighter: Variant = pm.get("fighter") if pm != null else null
	var cam := get_viewport().get_camera_3d()
	var id := ""
	var body: Node3D = null
	if fighter is Node and is_instance_valid(fighter) and cam != null and (fighter as Node).has_method("active") \
			and bool(fighter.active()) and fighter.get("lock") != null:
		id = str(fighter.lock.target)
		body = fighter.host.body(id) if id != "" else null
	var dt := maxf(delta, 0.0)
	if body == null or cam.is_position_behind(body.global_position + Vector3.UP * TOP_M * 0.5):
		alpha = move_toward(alpha, 0.0, dt / FADE_S)
		if alpha <= 0.0:
			target = ""
			_last = ""
			visible = false
			return
		modulate.a = alpha
		queue_redraw()
		return
	if id != _last:
		_last = id
		_scale = SNAP_SCALE
	target = id
	cam_id = cam.get_instance_id()
	var feet := cam.unproject_position(body.global_position)
	var head := cam.unproject_position(body.global_position + Vector3.UP * TOP_M)
	box = box_of(feet, head)
	_scale = move_toward(_scale, 1.0, dt * (SNAP_SCALE - 1.0) / SNAP_S)
	alpha = move_toward(alpha, 1.0, dt / SNAP_S)
	modulate.a = alpha
	visible = true
	queue_redraw()


func _draw() -> void:
	if target == "":
		return
	var k: float = float(hud.get("k")) if hud != null else 1.0
	var c := box.get_center()
	var r := Rect2(c - box.size * 0.5 * _scale, box.size * _scale)
	var arm := maxf(ARM_MIN_PX * k, minf(r.size.x, r.size.y) * ARM)
	var w := maxf(1.5, LINE_PX * k)
	var lines := corners(r, arm)
	var off := Vector2(0.0, maxf(1.0, 1.2 * k))
	var shadow := PackedVector2Array()
	for p in lines:
		shadow.append(p + off)
	draw_multiline(shadow, SHADOW, w + 2.0 * k)
	draw_multiline(lines, INK, w)


func info() -> Dictionary:
	return {"shown": visible and target != "", "target": target, "alpha": snappedf(alpha, 0.01),
		"box": [roundi(box.position.x), roundi(box.position.y), roundi(box.size.x), roundi(box.size.y)], "camId": cam_id}

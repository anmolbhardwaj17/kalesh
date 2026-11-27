## The cine camera (P2-487, harness/design/REELS.md; docs/ARCHITECTURE.md "Cine core"): drives a Camera3D from one shot
## spec (shot.gd) for every caller: the reel rig, the trailer, mission intros, cutscenes and later photo mode. It ships in
## the game and never names game/debug.
## Two ways to run it:
##   render: the caller steps it one frame at a time, apply(u, shake_t) with u the 0..1 shot time (the reel rig, which
##       owns the frame count, the speed ramp of the world and the marker frames).
##   play: play(game_cam) runs the shot on the sim clock (one physics tick per step, after the game cameras followed),
##       eases its last hand_back.blend_s seconds into the live game camera, makes that camera current again on the last
##       tick and emits `finished` and the event `cine:end` {id, ticks, lengthS, lastPos, handbackJumpM}: handbackJumpM is
##       how far the drawn camera moved from the last cine frame to the first game camera frame.
## Keys, easing, dolly zoom, shake and focus as in cam_path.gd; the hour keys go to on_hour (the reel rig pins the day).
## `anchor` is world only for now (the follow mode task adds node, agent and player).
extends Node

const CamPath := preload("res://cine/cam_path.gd")

signal finished(result: Dictionary)

var spec: Dictionary = {}
var camera: Camera3D = null
## The depth of field writes here; a caller may swap it (the reel matte keeps exposure 1 with its own).
var attrs: CameraAttributesPractical = null
## Called with the hour of the pose when the keys carry one (>= 0).
var on_hour: Callable = Callable()
var playing := false
var result: Dictionary = {}

var _fov0 := 60.0
var _d0 := 10.0
var _game_cam: Camera3D = null
var _t := 0.0
var _tau := 0.0
var _tau_total := 1.0
var _ticks := 0
var _last_pos := Vector3.ZERO
var _measure := false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_PAUSABLE
	# after the chase and on-foot cameras (priority 10) followed this tick, so the hand-back blend reads their new pose
	process_physics_priority = 20


## Makes the camera for a spec under `parent` (current at once). `game_cam` gives the far plane when the lens has none;
## with inherit, its attributes (copied), environment and cull mask too, so play keeps the game's exposure and grade.
func setup(s: Dictionary, parent: Node, game_cam: Camera3D = null, cam_name := "CineCamera", inherit := false) -> void:
	spec = s
	if camera != null and is_instance_valid(camera):
		camera.queue_free()
	camera = Camera3D.new()
	camera.name = cam_name
	var lens: Dictionary = spec.lens
	camera.near = float(lens.near)
	camera.far = float(lens.far) if float(lens.far) > 0.0 else (game_cam.far if game_cam != null else 8000.0)
	attrs = CameraAttributesPractical.new()
	if inherit and game_cam != null:
		if game_cam.attributes is CameraAttributesPractical:
			attrs = game_cam.attributes.duplicate()
		camera.environment = game_cam.environment
		camera.cull_mask = game_cam.cull_mask
	camera.attributes = attrs
	parent.add_child(camera)
	camera.make_current()
	var keys: Array = spec.keys
	_fov0 = float(keys[0].fov)
	_d0 = (keys[0].look as Vector3).distance_to(keys[0].pos)


## The camera at normalised shot time u (0..1): keys, easing, dolly zoom, shake (at shake_t seconds), focus, hour.
## Answers the sampled pose.
func apply(u: float, shake_t: float) -> Dictionary:
	var keys: Array = spec.keys
	var k0: float = keys[0].t
	var k1: float = keys[keys.size() - 1].t
	var t := k0 + CamPath.ease_t(u, spec.ease) * (k1 - k0)
	var p := CamPath.sample(keys, t)
	var pos: Vector3 = p.pos
	var look: Vector3 = p.look
	var b := CamPath.look_basis(pos, look, p.roll)
	var sh: Variant = spec.shake
	if sh is Dictionary:
		var s := CamPath.shake(shake_t, int(sh.get("seed", 3)), float(sh.get("amp_deg", 0.25)), float(sh.get("freq_hz", 0.7)))
		b = b * Basis.from_euler(Vector3(deg_to_rad(s.x), deg_to_rad(s.y), deg_to_rad(s.z)))
	camera.global_transform = Transform3D(b, pos)
	var fov: float = p.fov
	if bool(spec.lens.dolly_zoom):
		fov = CamPath.dolly_fov(_fov0, _d0, pos.distance_to(look))
	camera.fov = clampf(fov, 2.0, 150.0)
	_apply_dof(float(p.focus_m))
	if on_hour.is_valid() and float(p.hour) >= 0.0:
		on_hour.call(float(p.hour))
	return p


func _apply_dof(focus_from_keys: float) -> void:
	var d: Dictionary = spec.lens.dof
	var focus := focus_from_keys if focus_from_keys > 0.0 else float(d.get("focus_m", -1.0))
	var on := bool(d.get("on", focus_from_keys > 0.0)) and focus > 0.0
	attrs.dof_blur_far_enabled = on
	attrs.dof_blur_near_enabled = on
	if not on:
		return
	var z := CamPath.dof(focus, float(d.get("aperture", 2.8)))
	attrs.dof_blur_near_distance = z.near_m
	attrs.dof_blur_near_transition = z.near_trans_m
	attrs.dof_blur_far_distance = z.far_m
	attrs.dof_blur_far_transition = z.far_trans_m
	attrs.dof_blur_amount = z.amount


# ---------------------------------------------------------------- play on the sim clock


## Plays the set up shot on the sim clock and hands back to game_cam at the end (the camera that was current before).
func play(game_cam: Camera3D) -> void:
	_game_cam = game_cam
	_t = 0.0
	_tau = 0.0
	_tau_total = CamPath.footage_time(spec.speed, int(round(float(spec.length_s) * 60.0)), 60.0)
	_ticks = 0
	_measure = false
	result = {}
	playing = true


## The weight of the game camera at output time t: 0 until the last blend_s seconds, then smoothstep up to 1 at the end.
static func handback_weight(t: float, length_s: float, blend_s: float) -> float:
	if blend_s <= 0.0:
		return 1.0 if t >= length_s else 0.0
	return smoothstep(0.0, 1.0, clampf((t - (length_s - blend_s)) / blend_s, 0.0, 1.0))


func _physics_process(delta: float) -> void:
	if _measure:
		_measure = false
		var now := _game_cam.global_position if is_instance_valid(_game_cam) else _last_pos
		result["handbackJumpM"] = snappedf(now.distance_to(_last_pos), 0.0001)
		finished.emit(result)
		_events().emit_event("cine:end", result)
		return
	if not playing:
		return
	var length := float(spec.length_s)
	var t := minf(_t, length)
	# footage time under the speed keys (output time when there are none)
	apply(clampf(_tau / maxf(_tau_total, 1e-6), 0.0, 1.0), _tau)
	if is_instance_valid(_game_cam):
		var w := handback_weight(t, length, float(spec.hand_back.blend_s))
		if w > 0.0:
			var a := camera.global_transform
			var g := _game_cam.global_transform
			var q := a.basis.get_rotation_quaternion().slerp(g.basis.get_rotation_quaternion(), w)
			camera.global_transform = Transform3D(Basis(q), a.origin.lerp(g.origin, w))
			camera.fov = lerpf(camera.fov, _game_cam.fov, w)
	_ticks += 1
	_t += delta
	_tau += CamPath.speed_at(spec.speed, _t) * delta
	if t >= length:
		_hand_back()


func _hand_back() -> void:
	playing = false
	_last_pos = camera.global_position
	result = {"id": spec.id, "ticks": _ticks, "lengthS": float(spec.length_s),
		"lastPos": [_last_pos.x, _last_pos.y, _last_pos.z], "gameCamera": str(_game_cam.name) if is_instance_valid(_game_cam) else ""}
	if is_instance_valid(_game_cam):
		_game_cam.make_current()
	camera.queue_free()
	camera = null
	_measure = true


func _events() -> Node:
	return get_node("/root/GameEvents")

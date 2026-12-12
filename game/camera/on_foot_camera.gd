## The on-foot camera (GAME.md "Movement and camera feel"): 3.0 m behind the head pivot (1.65 m over the feet, lower
## when crouched), 0.45 m to the right of it, FOV 65 degrees plus 5 while sprinting. Mouse or the look actions turn it
## (compass yaw, pitch); the character moves relative to its yaw (it writes the target's `view_yaw`).
## Walls: a 0.15 m sphere is swept from the head to the wanted spot and the camera stops short of the first contact, so it
## never sits inside geometry. When that leaves less than COMFORT metres it tries poses that squeeze the shoulder offset
## and rise over the head looking down, and takes the first with room; it never comes closer than 0.6 m to the head.
## It pulls in at once and eases back out. Walls between the camera and the body fade (wall_fade.gd).
## Weight (P2-041): the pivot trails the head by a few centimetres along its motion (LAG_S seconds of its speed, at
## most LAG_MAX, eased), so a start lets the body pull ahead and a stop lets the camera settle; a sprint adds a small
## step-timed sway (bob, side sway and roll, smooth sines scaled by the eased sprint share: never a jitter).
## Fight framing (P2-1164): in a fight (the target's fight node, combat/player_fighter.gd camera_focus(): a locked
## melee target, or a fighter engaged on the player) the pull back eases to fight_back (3.6 m) in FIGHT_IN_S and the
## yaw keeps the locked enemy within FRAME_RAD of the camera's way seen from the head pivot (only the excess is turned,
## so the look keys still work inside it); FIGHT_HOLD_S after the last fight sign it eases back to `back` in
## FIGHT_OUT_S (smoothstep of the blend, never a jump). With the blend the view tilts FIGHT_TILT further down (the
## camera rises, so an enemy beyond the player shows over the player's head) and the shoulder widens to
## FIGHT_SHOULDER. Walls still pull it in first.
## Follows on _physics_process after the character stepped (process_physics_priority 10). Coordinates: compass yaw 0
## looks north (-Z), PI/2 east (+X).
extends Camera3D

const WallFade := preload("res://camera/wall_fade.gd")

## After each sim tick's follow (dt > 0): the camera stands where it is drawn this tick (the fight watch reads it,
## debug/fight_cam_watch.gd).
signal followed

@export var target_path: NodePath
@export var back := 3.0
@export var shoulder := 0.45
@export var base_fov := 65.0
@export var sprint_fov := 5.0
@export var min_head := 0.6
@export var comfort := 1.2
@export var pitch_default := -0.17
@export var pitch_min := -1.1
@export var pitch_max := 0.6
## Full stick turn rate (rad/s) and mouse radians per pixel.
@export var look_rate := 3.0
@export var mouse_rad := 0.0025
## How fast the camera eases back out after a wall let it go (m/s) and lowers after a lift (rad/s).
@export var ease_out := 3.0
@export var lower_rate := 1.5
@export var sphere_r := 0.15
@export var wall_margin := 0.08
## The fight pull back (m, P2-1164).
@export var fight_back := 3.6

## Follow lag: seconds of the head's speed the pivot trails by, its cap (under the capsule's radius less the sweep
## sphere, so the trailing pivot never starts inside a wall) and how fast it eases (1/s).
const LAG_S := 0.03
const LAG_MAX := 0.14
const LAG_RATE := 7.0
## Sprint sway: steps a second, bob and side sway (m), roll (rad).
const SWAY_HZ := 3.4
const SWAY_BOB := 0.011
const SWAY_SIDE := 0.006
const SWAY_ROLL := 0.0035

## [lift (rad, the camera rises over the head and looks down), shoulder share] tried in order when a wall is close.
## The hit shake (P2-1162, kick()): trauma 0..1 decays at SHAKE_DECAY a second; the camera turns by up to SHAKE_RAD
## times trauma squared about its yaw, pitch and roll (a turn only: the camera never moves into a wall), at SHAKE_HZ.
const SHAKE_DECAY := 4.0
const SHAKE_RAD := 0.03
const SHAKE_HZ := 23.0
## The fight framing (P2-1164): seconds to ease out and back, the hold after the last fight sign, the free angle (rad)
## of the locked enemy from the camera's way and how fast the excess is turned (1/s, capped at FRAME_MAX rad/s).
const FIGHT_IN_S := 0.45
const FIGHT_OUT_S := 1.0
const FIGHT_HOLD_S := 0.3
const FIGHT_TILT := 0.14
const FIGHT_SHOULDER := 0.7
const FRAME_RAD := 0.6
const FRAME_RATE := 8.0
const FRAME_MAX := 5.0
const POSES := [[0.0, 1.0], [0.0, 0.0], [0.35, 0.5], [0.7, 0.3], [1.05, 0.1], [1.35, 0.0]]

var yaw := 0.0
var pitch := -0.17
## Eased pose: distance from the head, lift and shoulder share.
var dist := 3.0
var lift := 0.0
var shoulder_k := 1.0
## Last frame's numbers (probes): the free distance of the pose, how many body rays a wall blocked, the head pivot.
var free_m := 3.0
var blocked_rays := 0
var pivot := Vector3.ZERO
## How far the pivot trails the head now (m).
var lag_m := 0.0
var fade := WallFade.new()

var _sprint := 0.0
var _lag := Vector3.ZERO
var _head_was := Vector3.ZERO
var _sway_t := 0.0
var _pivot_y := NAN
var _sphere := PhysicsShapeQueryParameters3D.new()
var _target_id := 0
## The hit shake now (0..1).
var trauma := 0.0
var _shake_t := 0.0
## The fight framing now: in a fight (after the hold), the blend 0..1 toward fight_back, the pull back it gives (m), the
## locked enemy's point (NAN x without one) and the yaw the framing turned this tick (rad).
var fighting := false
var fight_k := 0.0
var reach := 3.0
var focus := Vector3(NAN, NAN, NAN)
var frame_turn := 0.0
var _calm_s := 0.0
## The fight blend's smoothstep share now (0..1): it sets the pull back, the tilt and the shoulder.
var _fs := 0.0


func _ready() -> void:
	process_physics_priority = 10
	fov = base_fov
	near = 0.05
	pitch = pitch_default
	reach = back
	dist = back
	var s := SphereShape3D.new()
	s.radius = sphere_r
	_sphere.shape = s
	_sphere.collision_mask = 3


func target() -> Node3D:
	return get_node_or_null(target_path) as Node3D


## Behind the character at once (a scene start, getting out of a vehicle, a teleport).
func snap_behind(h: float) -> void:
	yaw = h
	pitch = pitch_default
	lift = 0.0
	shoulder_k = 1.0
	fighting = false
	fight_k = 0.0
	_fs = 0.0
	reach = back
	_calm_s = FIGHT_HOLD_S
	dist = back
	_pivot_y = NAN
	_lag = Vector3.ZERO
	var t := target()
	if t != null and "view_yaw" in t:
		t.view_yaw = yaw
	follow(0.0)


## A hit's shake (P2-1162, combat/player_fighter.gd; the camera shake setting turns it off there): adds trauma.
func kick(amount: float) -> void:
	trauma = clampf(trauma + amount, 0.0, 1.0)


func _unhandled_input(event: InputEvent) -> void:
	if not current:
		return
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		var rel: Vector2 = event.relative
		yaw = wrapf(yaw + rel.x * mouse_rad, -PI, PI)
		pitch = clampf(pitch - rel.y * mouse_rad, pitch_min, pitch_max)
	elif event is InputEventMouseButton and event.pressed and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	elif event.is_action_pressed("ui_cancel"):
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE


func _physics_process(delta: float) -> void:
	if not current:
		return
	_read_look(delta)
	follow(delta)


func _read_look(dt: float) -> void:
	var lx := Input.get_axis("look_left", "look_right")
	var ly := Input.get_axis("look_down", "look_up")
	yaw = wrapf(yaw + lx * look_rate * dt, -PI, PI)
	pitch = clampf(pitch + ly * look_rate * 0.6 * dt, pitch_min, pitch_max)


## The camera basis of a pose: yaw, then the pitch less the lift (looking further down).
func _basis(l: float) -> Basis:
	return Basis(Vector3.UP, -yaw) * Basis(Vector3.RIGHT, clampf(pitch - l - FIGHT_TILT * _fs, -1.45, pitch_max))


func _offset(l: float, sk: float) -> Vector3:
	return _basis(l) * Vector3(lerpf(shoulder, FIGHT_SHOULDER, _fs) * sk, 0.0, reach)


## The pull back of a fight blend k (0 walking, 1 fighting): smoothstep between back and fight_back.
static func reach_of(k: float, walk_m: float, fight_m: float) -> float:
	var s := clampf(k, 0.0, 1.0)
	return lerpf(walk_m, fight_m, s * s * (3.0 - 2.0 * s))


## The yaw turn (rad) that brings `to` (pivot to enemy on the ground plane, x east, y south) back within FRAME_RAD of
## the compass yaw `y`: only the excess, at FRAME_RATE of it a second, at most FRAME_MAX rad/s. 0 inside the band.
static func frame_turn_of(y: float, to: Vector2, dt: float) -> float:
	if to.length() < 0.3 or dt <= 0.0:
		return 0.0
	var err := wrapf(atan2(to.x, -to.y) - y, -PI, PI)
	var over := absf(err) - FRAME_RAD
	if over <= 0.0:
		return 0.0
	var turn := minf(over, minf(over * FRAME_RATE, FRAME_MAX) * dt) if over > 0.02 else over
	return signf(err) * turn


## Reads the fight from the target's fight node and steps the blend, the pull back and the framing turn.
func _fight_step(t: Node3D, dt: float) -> void:
	var on := false
	focus = Vector3(NAN, NAN, NAN)
	var fn: Variant = t.get("fight") if "fight" in t else null
	if fn is Node and is_instance_valid(fn) and (fn as Node).has_method("camera_focus"):
		var f: Dictionary = (fn as Node).camera_focus()
		on = bool(f.get("on", false))
		if f.get("lock") is Vector3:
			focus = f.lock
	if on:
		_calm_s = 0.0
		fighting = true
	elif dt > 0.0:
		_calm_s += dt
		if _calm_s >= FIGHT_HOLD_S:
			fighting = false
	if dt > 0.0:
		fight_k = move_toward(fight_k, 1.0 if fighting else 0.0, dt / (FIGHT_IN_S if fighting else FIGHT_OUT_S))
	reach = reach_of(fight_k, back, fight_back)
	_fs = (reach - back) / (fight_back - back) if not is_equal_approx(fight_back, back) else 0.0
	frame_turn = 0.0
	if fighting and not is_nan(focus.x):
		frame_turn = frame_turn_of(yaw, Vector2(focus.x - pivot.x, focus.z - pivot.z), dt)
		yaw = wrapf(yaw + frame_turn, -PI, PI)


func follow(dt: float) -> void:
	var t := target()
	if t == null:
		return
	if t.get_instance_id() != _target_id:
		_target_id = t.get_instance_id()
		_pivot_y = NAN
	var head: Vector3 = t.head_position() if t.has_method("head_position") else t.global_position + Vector3.UP * 1.65
	# stairs and kerbs lift the feet in steps: the pivot follows the height smoothly
	if is_nan(_pivot_y) or dt <= 0.0:
		_pivot_y = head.y
	else:
		_pivot_y = lerpf(_pivot_y, head.y, 1.0 - exp(-14.0 * dt))
		_pivot_y = clampf(_pivot_y, head.y - 0.3, head.y + 0.3)
	# the follow lag: the pivot trails the head along its motion
	if dt > 0.0 and not is_nan(_head_was.x):
		var v := (head - _head_was) / dt
		v.y = 0.0
		var want := v * LAG_S
		# a teleport is not motion
		if v.length() > 20.0:
			want = Vector3.ZERO
			_lag = Vector3.ZERO
		elif want.length() > LAG_MAX:
			want = want.normalized() * LAG_MAX
		_lag = _lag.lerp(want, 1.0 - exp(-LAG_RATE * dt))
	else:
		_lag = Vector3.ZERO
	_head_was = head
	# pulled in by a wall the lag goes too, so the camera keeps its distance to the head itself
	var lag := _lag * clampf((dist - min_head) / maxf(0.01, reach - min_head), 0.0, 1.0)
	lag_m = lag.length()
	pivot = Vector3(head.x - lag.x, _pivot_y, head.z - lag.z)
	_fight_step(t, dt)
	var space := get_world_3d().direct_space_state if get_world_3d() != null else null
	var free_now := reach
	if space != null:
		_sphere.collision_mask = 3
		# the pose wanted: the first of POSES with room, or the roomiest
		var want_l := 0.0
		var want_s := 1.0
		var best := -1.0
		for p in POSES:
			var f := _free(space, _offset(float(p[0]), float(p[1])))
			if f >= comfort:
				want_l = float(p[0])
				want_s = float(p[1])
				best = f
				break
			if f > best:
				best = f
				want_l = float(p[0])
				want_s = float(p[1])
		# rise and squeeze at once, lower and widen slowly
		lift = want_l if want_l > lift else move_toward(lift, want_l, lower_rate * dt)
		shoulder_k = want_s if want_s < shoulder_k else move_toward(shoulder_k, want_s, 1.5 * dt)
		free_now = _free(space, _offset(lift, shoulder_k))
		if free_now < min_head:
			lift = want_l
			shoulder_k = want_s
			free_now = best
	free_m = free_now
	var goal := minf(reach, free_now)
	dist = goal if goal < dist or dt <= 0.0 else move_toward(dist, goal, ease_out * dt)
	var b := _basis(lift)
	var off := _offset(lift, shoulder_k)
	var at := pivot + off.normalized() * (dist * off.length() / reach)
	if "view_yaw" in t:
		t.view_yaw = yaw
	var sprinting: bool = "motor" in t and t.motor.gait == "sprint"
	_sprint = move_toward(_sprint, 1.0 if sprinting else 0.0, dt * 3.0)
	fov = base_fov + sprint_fov * _sprint
	# the sprint sway, eased in and out with the sprint (smoothstep of its share)
	var k := _sprint * _sprint * (3.0 - 2.0 * _sprint)
	if k > 0.0:
		_sway_t += dt
		var ph := TAU * SWAY_HZ * _sway_t
		at += b.y * (SWAY_BOB * k * sin(ph)) + b.x * (SWAY_SIDE * k * sin(ph * 0.5))
		b = b * Basis(Vector3.BACK, SWAY_ROLL * k * sin(ph * 0.5 + 0.6))
	else:
		_sway_t = 0.0
	if trauma > 0.0:
		_shake_t += dt
		var k2 := trauma * trauma * SHAKE_RAD
		var ph := TAU * SHAKE_HZ * _shake_t
		b = b * Basis.from_euler(Vector3(k2 * sin(ph * 1.13), k2 * sin(ph + 1.7), k2 * 0.6 * sin(ph * 0.71 + 0.4)))
		trauma = maxf(0.0, trauma - SHAKE_DECAY * dt)
	global_transform = Transform3D(b, at)
	if space != null:
		var feet := t.global_position
		blocked_rays = fade.update(space, global_position, [head, feet + Vector3.UP * 1.1, feet + Vector3.UP * 0.5], maxf(dt, 1.0 / 60.0))
	if dt > 0.0:
		followed.emit()


## Metres from the head the camera may go along `off` (scaled to the pull back now, `reach`) before the sphere meets the
## world, less the margin.
func _free(space: PhysicsDirectSpaceState3D, off: Vector3) -> float:
	var full := off.length()
	_sphere.transform = Transform3D(Basis.IDENTITY, pivot)
	_sphere.motion = off
	var r := space.cast_motion(_sphere)
	var share := 1.0 if r.size() < 2 else clampf(r[0], 0.0, 1.0)
	if share >= 1.0:
		return reach
	return maxf(0.0, share * full - wall_margin) * reach / full

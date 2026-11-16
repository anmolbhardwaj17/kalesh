## The free camera of fly mode (P2-183, game/camera/fly_mode.gd drives it). No collision: it passes through everything.
## Look: `yaw` is a compass heading (0 looks north, -Z; PI/2 east, +X), `pitch` is up from level (negative looks
## down). Moving: WASD move level with the ground along the yaw (so a height is easy to hold), Q and E go down and up.
## The velocity eases to the wished one over EASE_S, so a tap moves a little and a hold settles at the speed.
## Speeds: DEFAULT_MS, Shift FAST_MS, Ctrl SLOW_MS. Top view (T): pitch straight down at the current height; T again
## goes back to the pitch it had. Steps in wall time (the sim may be held or scaled while a reviewer looks round).
## Its parent is the FlyMode autoload (a plain Node), so its local transform is its world transform.
extends Camera3D

const DEFAULT_MS := 60.0
const FAST_MS := 250.0
const SLOW_MS := 10.0
const EASE_S := 0.25
## Radians per pixel of cursor movement (trackpad or mouse) and radians per second of a held arrow key.
const MOUSE_RAD := 0.0025
const KEY_YAW_RAD_S := 1.6
const KEY_PITCH_RAD_S := 1.1
const PITCH_MIN := deg_to_rad(-89.0)
const PITCH_MAX := deg_to_rad(60.0)
const TOP_PITCH := -PI / 2.0

var yaw := 0.0
var pitch := deg_to_rad(-25.0)
var top := false
var velocity := Vector3.ZERO
var _pitch_before_top := deg_to_rad(-25.0)


## The speed wished for: Shift wins over Ctrl.
static func wish_speed(fast: bool, slow: bool) -> float:
	if fast:
		return FAST_MS
	if slow:
		return SLOW_MS
	return DEFAULT_MS


## The world velocity wished for by the move input: `move` x right, y up, z forward (each -1..1), along `yaw_h`.
static func wish_velocity(move: Vector3, yaw_h: float, speed: float) -> Vector3:
	var fwd := Vector3(sin(yaw_h), 0.0, -cos(yaw_h))
	var right := Vector3(cos(yaw_h), 0.0, sin(yaw_h))
	var dir := fwd * move.z + right * move.x + Vector3.UP * move.y
	if dir.length() > 1.0:
		dir = dir.normalized()
	return dir * speed


## The velocity after `dt` seconds of easing from `v` toward `wish`.
static func ease_velocity(v: Vector3, wish: Vector3, dt: float) -> Vector3:
	return v.lerp(wish, 1.0 - exp(-dt / EASE_S))


## The camera basis of a yaw and pitch (no roll). Node3D rotation is YXZ; a compass yaw h is rotation.y = -h.
static func basis_of(yaw_h: float, pitch_r: float) -> Basis:
	return Basis.from_euler(Vector3(pitch_r, -yaw_h, 0.0))


## Turns the view: `dx`, `dy` in radians (dx right, dy up). The pitch holds while in the top view.
func turn(dx: float, dy: float) -> void:
	yaw = wrapf(yaw + dx, -PI, PI)
	if not top:
		pitch = clampf(pitch + dy, PITCH_MIN, PITCH_MAX)
	_apply()


func set_view(pos: Vector3, yaw_h: float, pitch_r: float) -> void:
	position = pos
	yaw = wrapf(yaw_h, -PI, PI)
	top = false
	pitch = clampf(pitch_r, PITCH_MIN, PITCH_MAX)
	velocity = Vector3.ZERO
	_apply()


## T: straight down at the current height, or back to the pitch before.
func toggle_top() -> void:
	if top:
		top = false
		pitch = _pitch_before_top
	else:
		_pitch_before_top = pitch
		top = true
		pitch = TOP_PITCH
	_apply()


## One step of `dt` wall seconds with the move input (x right, y up, z forward).
func step(dt: float, move: Vector3, fast: bool, slow: bool) -> void:
	var wish := wish_velocity(move, yaw, wish_speed(fast, slow))
	velocity = ease_velocity(velocity, wish, dt)
	if velocity.length() < 0.01 and wish == Vector3.ZERO:
		velocity = Vector3.ZERO
	position += velocity * dt
	_apply()


func _apply() -> void:
	basis = basis_of(yaw, pitch)

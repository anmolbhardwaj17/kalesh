## The height haze (P2-833, analysis 2026-12-03 section 4.4 item 4; light calibration only, game/render/light_cal.gd):
## Delhi's dust lies thick near the ground and thin above, so a camera high over the city looks through less of it.
## The engine's own height fog (fog_height_density) is not summed along the ray: it would grey the near street from
## any height by the same amount. Instead the drawing camera's depth fog is scaled by LightCal.haze_factor(height over
## the ground), the mean of exp(-y / scale) along a ray from the eye to the ground: 1 at eye height (street views keep
## their haze), about a half at 70 m. The style runner calls step() every frame; it writes only the world
## Environment's fog_density from the style's own (the Environment's meta fog_base, which every relight sets), and
## only with the switch on. Fly mode draws with its own Environment copy and scales that one itself. CPU only: one
## ground probe at most every PROBE_S, zero GPU cost.
extends RefCounted

const LightCal := preload("res://render/light_cal.gd")
## Real seconds between two ground probes under the camera (a probe is a ray down into the streamed ground).
const PROBE_S := 0.25
## A camera that moved this far (m) since the last probe probes again at once (a teleported shot camera).
const PROBE_MOVE_M := 8.0

var _tree: SceneTree
var _ground := NAN
var _probe_xz := Vector2(INF, INF)
var _probe_ms := -1000000
## The density last written (so a style relight that sets fog_base again is noticed) and whether one is in force.
var _written := -1.0


func _init(tree: SceneTree) -> void:
	_tree = tree


## Scales `env`'s fog density for the drawing camera's height over the ground (switch on), or puts the style's own
## density back once (switch turned off). Returns the factor in force.
func step(env: Environment) -> float:
	if env == null or not env.has_meta("fog_base"):
		return 1.0
	var base := float(env.get_meta("fog_base"))
	if not LightCal.on:
		if _written >= 0.0:
			env.fog_density = base
			_written = -1.0
			LightCal.haze_now = {}
		return 1.0
	var cam := _camera()
	if cam == null:
		return 1.0
	var p := cam.global_position
	var g := _ground_under(p)
	var h := 0.0 if is_nan(g) else p.y - g
	var f := LightCal.haze_now_factor(h)
	var d := base * f
	if not is_equal_approx(d, env.fog_density):
		env.fog_density = d
	_written = d
	LightCal.haze_now = {"height": snappedf(h, 0.1), "factor": snappedf(f, 0.001), "base": base, "density": d}
	return f


func _camera() -> Camera3D:
	if _tree == null or _tree.root == null:
		return null
	return _tree.root.get_viewport().get_camera_3d()


## The streamed ground under `p` (the fly_world interface, world_stream.gd fly_ground), probed at most every PROBE_S
## unless the camera jumped; NAN with no streamed world (the look-dev stage, a stand-in scene: no height haze).
func _ground_under(p: Vector3) -> float:
	var xz := Vector2(p.x, p.z)
	var now := Time.get_ticks_msec()
	if now - _probe_ms < int(PROBE_S * 1000.0) and xz.distance_to(_probe_xz) < PROBE_MOVE_M:
		return _ground
	_probe_ms = now
	_probe_xz = xz
	var world: Node = _tree.get_first_node_in_group("fly_world")
	_ground = float(world.fly_ground(p.x, p.z)) if world != null and world.has_method("fly_ground") else NAN
	return _ground

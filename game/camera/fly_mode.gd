## Autoload FlyMode (P2-183): a free camera for reviewing the city, in development play (the editor binary,
## `npm run play`), test builds (export feature `test_build`) and harness runs (--debug); off in a release build.
## Keys (InputMap actions, remappable): F8 `fly_toggle` on and off; WASD (`move_*`) move level with the ground, Q and E
## (`fly_down`, `fly_up`) down and up; Shift `fly_fast`, Ctrl `fly_slow`; the arrow keys (`fly_look_*`) or the
## trackpad cursor look round (no mouse wheel); T `fly_top` a straight-down view and back; M `fly_places` the place list.
## While flying the player's vehicle or person is held still where it was and gets no input, the streamed world
## follows the point the camera looks at (with a bigger ring high up) through the "fly_world" interface
## (game/world/world_stream.gd, any other world may join the group), and leaving drops the player on the nearest
## lane under the camera. The screen parts are game/ui/fly_hud.gd; the hook is state().fly and fly() (docs/GAME_HOOKS.md).
extends Node

const FlyCamera := preload("res://camera/fly_camera.gd")
const FlyHud := preload("res://ui/fly_hud.gd")
const FlyPlaces := preload("res://world/fly_places.gd")
const LightCal := preload("res://render/light_cal.gd")
## How far ahead of the camera the streaming focus may sit when looking out level.
const FOCUS_AHEAD_M := 400.0
const MAX_HEIGHT_M := 2000.0
## The look's haze is tuned for street views (a few hundred metres): up high it would hide the whole city. The fly
## camera draws with its own copy of the scene's Environment, refreshed every ENV_REFRESH_S (the look relights with
## the day clock), whose fog density is scaled by HAZE_FROM_M / height (at most 1, at least HAZE_MIN).
const ENV_REFRESH_S := 10.0
const HAZE_FROM_M := 150.0
const HAZE_MIN := 0.07

var enabled := false
var on := false
## "" flying or off; "dropping" while the player is put back on a lane.
var phase := ""
var camera: Camera3D = null
var hud: CanvasLayer = null
var focus: Node3D = null
var world: Node = null
var ground_y := 0.0
var height := 0.0
var loading := ""
var place_name := ""
var places: Array = []
## The last jump: {id, name, ms (wall ms until the ring was attached), ready}; the last drop: world.fly_drop's answer.
var last_jump := {}
var last_drop := {}
var toggles := 0
var _prev_camera: Camera3D = null
var _player: Node3D = null
var _held := {}
var _last_usec := 0
var _jumps := 0
var _name_t := 0
var _env_base_fog := -1.0
var _env_t := 0.0


## Whether fly mode is offered: development play, a test build or a harness run, never a plain release build. Pure.
static func offered(editor: bool, test_build: bool, debug: bool) -> bool:
	return editor or test_build or debug


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	var args := get_node_or_null("/root/GameArgs")
	enabled = offered(OS.has_feature("editor"), OS.has_feature("test_build"), args != null and bool(args.debug))
	set_process(enabled)
	set_process_input(enabled)


func _verify() -> bool:
	var args := get_node_or_null("/root/GameArgs")
	return args != null and bool(args.verify)


func _process(_delta: float) -> void:
	var now := Time.get_ticks_usec()
	var dt := 0.0 if _last_usec == 0 else minf(float(now - _last_usec) / 1e6, 0.1)
	_last_usec = now
	if _just("fly_toggle") and phase == "":
		if on:
			leave()
		else:
			enter()
	if not on or phase != "":
		return
	if not is_instance_valid(camera):
		on = false
		return
	var menu: bool = hud != null and hud.menu_open
	if _just("fly_places"):
		_open_menu(not menu)
		menu = hud.menu_open
	if not menu:
		if _just("fly_top"):
			camera.toggle_top()
		var lx := Input.get_axis("fly_look_left", "fly_look_right")
		var ly := Input.get_axis("fly_look_down", "fly_look_up")
		if lx != 0.0 or ly != 0.0:
			camera.turn(lx * FlyCamera.KEY_YAW_RAD_S * dt, ly * FlyCamera.KEY_PITCH_RAD_S * dt)
		var move := Vector3(Input.get_axis("move_left", "move_right"), Input.get_axis("fly_down", "fly_up"),
			Input.get_axis("move_back", "move_forward"))
		camera.step(dt, move, Input.is_action_pressed("fly_fast"), Input.is_action_pressed("fly_slow"))
	else:
		camera.step(dt, Vector3.ZERO, false, false)
	_follow()
	_haze(dt)
	_name_t -= 1
	if _name_t <= 0 and world != null and loading == "":
		place_name = world.fly_name(camera.position.x, camera.position.z)
		_name_t = 15
	hud.set_readout(place_name, height, camera.velocity.length(), camera.top, loading)


func _just(action: String) -> bool:
	return InputMap.has_action(action) and Input.is_action_just_pressed(action)


## Trackpad or mouse look, and the place list's keys.
func _input(event: InputEvent) -> void:
	if not on or phase != "" or camera == null:
		return
	if hud != null and hud.menu_open:
		if event is InputEventKey and event.pressed and not event.echo:
			var k: int = event.physical_keycode if event.physical_keycode != 0 else event.keycode
			if k >= KEY_0 and k <= KEY_9:
				var i := FlyPlaces.digit_pick(k - KEY_0, hud.page, places.size())
				if i >= 0:
					jump(i)
				get_viewport().set_input_as_handled()
			elif k == KEY_UP or k == KEY_DOWN:
				hud.move_mark(-1 if k == KEY_UP else 1)
				get_viewport().set_input_as_handled()
			elif k == KEY_LEFT or k == KEY_RIGHT:
				hud.turn_page(-1 if k == KEY_LEFT else 1)
				get_viewport().set_input_as_handled()
			elif k == KEY_ENTER or k == KEY_KP_ENTER:
				jump(hud.selected)
				get_viewport().set_input_as_handled()
			elif k == KEY_ESCAPE:
				_open_menu(false)
				get_viewport().set_input_as_handled()
		return
	if event is InputEventMouseMotion:
		var rel: Vector2 = event.relative
		camera.turn(rel.x * FlyCamera.MOUSE_RAD, -rel.y * FlyCamera.MOUSE_RAD)


func enter() -> void:
	if on:
		return
	var tree := get_tree()
	var vp := get_viewport()
	_prev_camera = vp.get_camera_3d()
	world = tree.get_first_node_in_group("fly_world")
	if camera == null or not is_instance_valid(camera):
		camera = FlyCamera.new()
		camera.name = "FlyCamera"
		add_child(camera)
		focus = Node3D.new()
		focus.name = "FlyFocus"
		add_child(focus)
	if hud == null:
		hud = FlyHud.new()
		hud.name = "FlyHud"
		add_child(hud)
		hud.picked.connect(jump)
	var pos := Vector3(0, 60, 0)
	var yaw := 0.0
	var pitch := deg_to_rad(-25.0)
	if _prev_camera != null:
		pos = _prev_camera.global_position
		var f := -_prev_camera.global_transform.basis.z
		yaw = atan2(f.x, -f.z)
		pitch = asin(clampf(f.y, -1.0, 1.0))
		camera.fov = _prev_camera.fov
		camera.near = maxf(0.1, _prev_camera.near)
	camera.set_view(pos, yaw, pitch)
	camera.far = 6000.0
	camera.environment = null
	_env_t = 0.0
	camera.make_current()
	_hold_player()
	places = []
	var outside := 0
	if world != null:
		var pl: Dictionary = world.fly_places()
		places = pl.places
		outside = (pl.outside as Array).size()
	hud.set_places(places, outside)
	hud.show_readout(true)
	hud.visible = _hud_on()
	if not _verify():
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	on = true
	phase = ""
	toggles += 1
	_follow()
	if world != null:
		world.fly_follow(focus)
	_event("fly", {"on": true})


func leave() -> void:
	if not on or phase != "":
		return
	phase = "dropping"
	_open_menu(false)
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	var at := camera.position
	_release_player()
	var p := _player
	if world != null and p != null and is_instance_valid(p):
		last_drop = await world.fly_drop(p, at.x, at.z)
		if not last_drop.ok and _held.has("pos"):
			# nothing to stand on under the camera: back where the player was
			var back: Vector3 = _held.pos
			await world.teleport(p, back, float(_held.get("heading", NAN)))
	else:
		if world != null:
			world.fly_follow(null)
		# no world to drop into (a flat scene): the player goes back where it was
		if p != null and is_instance_valid(p) and _held.has("pos") and p.has_method("place"):
			var back: Vector3 = _held.pos
			p.place(back.x, back.z, float(_held.get("heading", NAN)))
	hud.show_readout(false)
	if _prev_camera != null and is_instance_valid(_prev_camera):
		_prev_camera.make_current()
		if _prev_camera.has_method("snap"):
			_prev_camera.snap()
		elif _prev_camera.has_method("snap_behind") and p != null and is_instance_valid(p) and "motor" in p:
			_prev_camera.snap_behind(p.motor.heading)
	on = false
	phase = ""
	toggles += 1
	_event("fly", {"on": false, "drop": last_drop})


## Jumps to place `i` of the list: the camera hangs over it, the ring there loads in a burst.
func jump(i: int) -> void:
	if not on or phase != "" or i < 0 or i >= places.size():
		return
	var place: Dictionary = places[i]
	# the list's mark follows the last jump, so Down and Enter go on from there
	hud.selected = i
	_open_menu(false)
	_jumps += 1
	var mine := _jumps
	var gy := ground_y
	if world != null:
		var g: float = world.fly_ground(float(place.x), float(place.z))
		if not is_nan(g):
			gy = g
	var v: Dictionary = FlyPlaces.view_of(place, gy)
	camera.set_view(v.pos, v.yaw, v.pitch)
	loading = str(place.name)
	place_name = loading
	var t0 := Time.get_ticks_msec()
	focus.position = Vector3(float(place.x), gy, float(place.z))
	if world != null:
		world.fly_jump(focus.position)
		while is_instance_valid(world) and not world.fly_ready():
			await get_tree().process_frame
			if mine != _jumps or not on:
				return
		# the real ground there, now that it is loaded: hang at the place's height over it
		var g2: float = world.fly_ground(float(place.x), float(place.z))
		if not is_nan(g2) and absf(g2 - gy) > 2.0:
			var v2: Dictionary = FlyPlaces.view_of(place, g2)
			camera.set_view(v2.pos, camera.yaw, camera.pitch)
	last_jump = {"id": place.id, "name": place.name, "ms": Time.get_ticks_msec() - t0, "ready": world == null or world.fly_ready()}
	loading = ""
	_name_t = 0
	_event("fly_jump", last_jump)


## The fog scale for a camera `h` metres up. Pure, unit tested.
static func haze_scale(h: float) -> float:
	return clampf(HAZE_FROM_M / maxf(h, 1.0), HAZE_MIN, 1.0)


func _haze(dt: float) -> void:
	_env_t -= dt
	if camera.environment == null or _env_t <= 0.0:
		_env_t = ENV_REFRESH_S
		var w := get_viewport().find_world_3d()
		var env: Environment = w.environment if w != null else null
		if env == null:
			camera.environment = null
			return
		camera.environment = env.duplicate()
		# the style's own street density (P2-833: the world Environment's may be thinned for the camera's height)
		_env_base_fog = float(env.get_meta("fog_base", env.fog_density))
	if camera.environment != null and _env_base_fog >= 0.0:
		# under the light calibration the air's height haze (light_cal.gd haze_factor) where it is thinner (P2-833)
		camera.environment.fog_density = _env_base_fog * minf(haze_scale(height), LightCal.haze_now_factor(height))


## Where the streaming focus sits: the ground point the camera looks at (under it in the top view), at most
## FOCUS_AHEAD_M ahead; and the ring for the camera's height.
func _follow() -> void:
	var c := camera.position
	if world != null:
		var g: float = world.fly_ground(c.x, c.z)
		if not is_nan(g):
			ground_y = g
	if c.y - ground_y > MAX_HEIGHT_M:
		camera.position.y = ground_y + MAX_HEIGHT_M
		c = camera.position
	height = c.y - ground_y
	if loading != "":
		return
	var ahead := FOCUS_AHEAD_M
	if camera.pitch < -0.02:
		ahead = minf(FOCUS_AHEAD_M, maxf(0.0, height) / tan(-camera.pitch))
	var f := Vector2(sin(camera.yaw), -cos(camera.yaw)) * ahead
	focus.position = Vector3(c.x + f.x, ground_y, c.z + f.y)
	if world != null:
		world.fly_height(height)


## The player stays where it is with no input while flying: a vehicle is carried (frozen, no physics), a person on
## foot stops stepping.
func _hold_player() -> void:
	_held = {}
	_player = get_tree().get_first_node_in_group("player") as Node3D
	if _player == null:
		return
	if _player.has_method("carry") and _player.has_method("foot_position"):
		var h: float = _player.heading
		_held = {"kind": "vehicle", "pos": _player.foot_position(), "heading": h}
		_player.carry(_player.foot_position(), h, 0.0)
	elif "state" in _player:
		_held = {"kind": "foot", "pos": _player.global_position, "state": _player.state}
		if "motor" in _player:
			_held["heading"] = _player.motor.heading
		_player.state = "seated"


func _release_player() -> void:
	if _player == null or not is_instance_valid(_player):
		return
	if _held.get("kind", "") == "foot":
		_player.state = str(_held.get("state", "ground"))
		if _player.state == "seated":
			_player.state = "ground"


func _open_menu(open: bool) -> void:
	if hud == null:
		return
	hud.open_menu(open)
	if not _verify():
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if open else Input.MOUSE_MODE_CAPTURED


func _hud_on() -> bool:
	var server := get_node_or_null("/root/DebugServer")
	return server == null or bool(server.get("_hud_on"))


func _event(type: String, data: Dictionary) -> void:
	var ev := get_node_or_null("/root/GameEvents")
	if ev != null:
		ev.emit_event(type, data)


## What state().fly reports.
func info() -> Dictionary:
	var out := {"enabled": enabled, "on": on, "phase": phase, "toggles": toggles}
	if camera != null and is_instance_valid(camera):
		var c := camera.position
		out["pos"] = [c.x, c.y, c.z]
		out["speed"] = camera.velocity.length()
		out["yaw"] = camera.yaw
		out["pitch"] = camera.pitch
		out["top"] = camera.top
		out["current"] = on and get_viewport().get_camera_3d() == camera
	out["height"] = height
	out["ground"] = ground_y
	out["place"] = place_name
	out["loading"] = loading
	out["menu"] = {"open": hud != null and hud.menu_open, "page": hud.page if hud != null else 0,
		"selected": hud.selected if hud != null else 0, "count": places.size(), "outside": hud.outside if hud != null else 0,
		"names": places.map(func(p: Dictionary) -> String: return str(p.name))}
	out["lastJump"] = last_jump
	out["lastDrop"] = last_drop
	out["world"] = world.fly_info() if world != null and is_instance_valid(world) else null
	return out

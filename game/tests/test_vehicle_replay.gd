## The V2 vehicle replay (P2-325, harness/design/VEHICLE_PLATFORM.md section 13): the hand written tunes (car, auto,
## scooter, patrol_car) step exactly as before the platform suspension. Each one drives one fixed input script for 600
## ticks on flat ground with two low bumps (one across the road, one under the right wheels only): throttle, a right
## turn, the handbrake with a left steer, throttle again, then the brake. Its end pose and speed must equal the fixture
## recorded on main before the change (game/tests/fixtures/vehicle_replay.json) within 0.001 m and 0.001 m/s.
## Record the fixture again (only on purpose, on the old code): VEHICLE_REPLAY_RECORD=1 GODOT_TEST_ONLY=test_vehicle_replay
## node harness/bin/heavylock.mjs -- node harness/bin/godot.mjs test
## The runs use the autoload SimClock and real engine physics frames, staged under a hold (test_sim_clock.gd).
## P2-357: the platform cars (PLATFORM_IDS, the per axle suspension, the drivetrain and the spin state) drive the same
## script against their own fixture (game/tests/fixtures/vehicle_replay_platform.json), held exactly (TOL_EXACT): a
## change that only makes the step cheaper must not move them by a bit. Record it again only on purpose, on the old
## code: VEHICLE_REPLAY_RECORD_PLATFORM=1 GODOT_TEST_ONLY=test_vehicle_replay node harness/bin/heavylock.mjs -- node
## harness/bin/godot.mjs test
extends RefCounted

const Vehicle := preload("res://vehicles/vehicle.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const FIXTURE := "res://tests/fixtures/vehicle_replay.json"
const IDS := ["car", "auto", "scooter", "patrol_car"]
const PLATFORM_FIXTURE := "res://tests/fixtures/vehicle_replay_platform.json"
const PLATFORM_IDS := ["suv_mule"]
## The fixture keeps 15 digits: what is left is the JSON rounding, not a step that moved.
const TOL_EXACT := 1e-9
const N := 600
const WAIT_LIMIT := 3000
const TOL_M := 0.001
const TOL_MS := 0.001

var t
var tree: SceneTree

var _clock: Node
var _world: Node3D
var _v: RigidBody3D
var _start := 0


func test_hand_written_tunes_replay_as_recorded_on_main() -> void:
	_clock = tree.root.get_node("SimClock")
	_clock.set_scale(1.0)
	var got := {}
	for id: String in IDS:
		got[id] = await _run(id)
	_clock.set_scale(1.0)
	if OS.get_environment("VEHICLE_REPLAY_RECORD") == "1":
		DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(FIXTURE.get_base_dir()))
		var f := FileAccess.open(FIXTURE, FileAccess.WRITE)
		f.store_string(JSON.stringify({"_doc": "P2-325: end pose and speed of the replay in game/tests/test_vehicle_replay.gd, recorded on main before the platform suspension. Positions in metres, euler in radians, speed in m/s.", "ticks": N, "runs": got}, "  ", false))
		f.close()
		print("    vehicle replay fixture recorded: %s" % FIXTURE)
	t.ok(FileAccess.file_exists(FIXTURE), "the replay fixture exists (%s)" % FIXTURE)
	if not FileAccess.file_exists(FIXTURE):
		return
	var fx: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(FIXTURE))
	for id: String in IDS:
		var r: Dictionary = got[id]
		var want: Dictionary = fx.runs[id]
		t.ok(bool(r.ok), "%s: the run reached tick %d" % [id, N])
		var p := _v3(r.pos)
		var dp := p.distance_to(_v3(want.pos))
		var de := _v3(r.euler).distance_to(_v3(want.euler))
		var ds := absf(float(r.speed) - float(want.speed))
		t.less(dp, TOL_M, "%s ends where it ended on main (%.6f m off)" % [id, dp])
		t.less(ds, TOL_MS, "%s ends at the speed it had on main (%.6f m/s off)" % [id, ds])
		t.less(de, 0.0001, "%s ends facing as on main (%.7f rad off)" % [id, de])
		print("    replay %s: end (%.3f, %.3f, %.3f) at %.3f m/s, %.7f m and %.7f m/s from main" % [id, p.x, p.y, p.z, r.speed, dp, ds])
		# the script must have moved it: a replay of a vehicle standing still proves nothing
		t.ok(Vector2(p.x, p.z).length() > 20.0, "%s drove (%.1f m)" % [id, Vector2(p.x, p.z).length()])


func test_platform_cars_replay_exactly_as_recorded() -> void:
	_clock = tree.root.get_node("SimClock")
	_clock.set_scale(1.0)
	var got := {}
	for id: String in PLATFORM_IDS:
		got[id] = await _run(id)
	_clock.set_scale(1.0)
	if OS.get_environment("VEHICLE_REPLAY_RECORD_PLATFORM") == "1":
		var f := FileAccess.open(PLATFORM_FIXTURE, FileAccess.WRITE)
		f.store_string(JSON.stringify({"_doc": "P2-357: end pose, speed, wheel spin and suspension of the platform cars' replay in game/tests/test_vehicle_replay.gd, recorded before the cheaper vehicle step (main f13fc788). Positions in metres, euler in radians, speed in m/s, spin in rad/s, susp_x in m.", "ticks": N, "runs": got}, "  ", false))
		f.close()
		print("    platform replay fixture recorded: %s" % PLATFORM_FIXTURE)
	t.ok(FileAccess.file_exists(PLATFORM_FIXTURE), "the platform replay fixture exists (%s)" % PLATFORM_FIXTURE)
	if not FileAccess.file_exists(PLATFORM_FIXTURE):
		return
	var fx: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(PLATFORM_FIXTURE))
	for id: String in PLATFORM_IDS:
		var r: Dictionary = got[id]
		var want: Dictionary = fx.runs[id]
		t.ok(bool(r.ok), "%s: the run reached tick %d" % [id, N])
		var dp := _v3(r.pos).distance_to(_v3(want.pos))
		var de := _v3(r.euler).distance_to(_v3(want.euler))
		var ds := absf(float(r.speed) - float(want.speed))
		var dw := 0.0
		for k: String in ["spin", "susp_x"]:
			for i in (want[k] as Array).size():
				dw = maxf(dw, absf(float(r[k][i]) - float(want[k][i])))
		t.less(dp, TOL_EXACT, "%s ends exactly where it ended before (%.9f m off)" % [id, dp])
		t.less(ds, TOL_EXACT, "%s ends exactly at the speed it had (%.9f m/s off)" % [id, ds])
		t.less(de, TOL_EXACT, "%s ends facing exactly as before (%.9f rad off)" % [id, de])
		t.less(dw, TOL_EXACT, "%s ends with the same wheel spin and suspension (%.9f off)" % [id, dw])
		print("    replay %s: %.7f m, %.7f m/s, %.7f rad, wheels %.7f from the fixture; script %.4f ms a tick" % [id, dp, ds, de, dw, float(r.script_ms)])
		t.ok(Vector2(float(r.pos[0]), float(r.pos[2])).length() > 20.0, "%s drove" % id)


static func _v3(a: Array) -> Vector3:
	return Vector3(float(a[0]), float(a[1]), float(a[2]))


func _run(id: String) -> Dictionary:
	await _spawn(id)
	var out := {"ok": false, "pos": [0, 0, 0], "euler": [0, 0, 0], "speed": 0.0, "spin": [], "susp_x": [], "script_ms": 0.0}
	_clock.hold({"release": true, "at": (_start + N) * float(_clock.TICK)})
	if not await _wait_stopped():
		return await _end(out)
	out.ok = _clock.ticks - _start == N
	var p := _v.global_position
	var e := _v.global_transform.basis.get_euler()
	out.pos = [p.x, p.y, p.z]
	out.euler = [e.x, e.y, e.z]
	out.speed = _v.speed
	out.spin = Array(_v.wheel_spin)
	out.susp_x = Array(_v.susp_x)
	out.script_ms = float(_v.cpu_us) / maxf(1.0, _v.cpu_ticks) / 1000.0
	return await _end(out)


func _wait_stopped() -> bool:
	for i in WAIT_LIMIT:
		if _clock.paused and _clock.server_stopped:
			return true
		await tree.physics_frame
	t.ok(false, "the clock did not stop within %d physics frames" % WAIT_LIMIT)
	return false


## Flat ground, a 6 cm bump across the road 6 m north and an 8 cm bump under the right wheels 14 m north; the vehicle
## at the origin facing north, staged under a hold.
func _spawn(id: String) -> void:
	_clock.hold({"at": _clock.t})
	await _wait_stopped()
	_world = Node3D.new()
	_world.name = "VehicleReplayWorld"
	_world.add_child(_slab(Vector3(400, 1, 400), Vector3(0, -0.5, 0)))
	_world.add_child(_slab(Vector3(12, 0.06, 0.6), Vector3(0, 0.03, -6.0)))
	_world.add_child(_slab(Vector3(4, 0.08, 0.6), Vector3(2.3, 0.04, -14.0)))
	# the input script runs first on every tick (connected before the vehicle connects in its _ready)
	_clock.sim_tick.connect(_input_script)
	_v = Vehicle.new()
	_v.is_player = false
	_v.tune_path = PlatformCars.path_of(id) if id in PLATFORM_IDS else "res://data/vehicles/%s.tres" % id
	_world.add_child(_v)
	tree.root.add_child(_world)
	await tree.physics_frame
	await tree.physics_frame
	_start = _clock.ticks


static func _slab(size: Vector3, at: Vector3) -> StaticBody3D:
	var b := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = size
	cs.shape = box
	b.add_child(cs)
	b.position = at
	return b


## The input script by tick k (1..N).
func _input_script(_dt: float) -> void:
	if _v == null:
		return
	var k: int = _clock.ticks - _start
	if k <= 150:
		_v.controls(1.0, 0.0, 0.0)
	elif k <= 300:
		_v.controls(0.5, 0.0, 0.6)
	elif k <= 360:
		_v.controls(0.0, 0.0, -0.4, true)
	elif k <= 480:
		_v.controls(1.0, 0.0, 0.0)
	else:
		_v.controls(0.0, 1.0, 0.0)


func _end(out: Dictionary) -> Dictionary:
	if _clock.sim_tick.is_connected(_input_script):
		_clock.sim_tick.disconnect(_input_script)
	if _world != null:
		tree.root.remove_child(_world)
		_world.free()
		_world = null
		_v = null
	await tree.physics_frame
	await tree.physics_frame
	_clock.hold({"release": true, "cancel": true})
	return out

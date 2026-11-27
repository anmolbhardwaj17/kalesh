## The platform drivetrain (P2-327, game/vehicles/platform/drivetrain.gd): the torque curve, the wheel force through
## gear and final drive, the engine speed from the wheels, clutch slip at launch, shifts by rpm with the clutch-out
## pause, engine braking, reverse, the drive layout share, real drag; what the fit puts in the suv_mule tune and that a
## hand written tune keeps the gear table. Numbers are the ladder_suv chassis's, used as they are.
extends RefCounted

const Drivetrain := preload("res://vehicles/platform/drivetrain.gd")
const DriveInput := preload("res://vehicles/drive_input.gd")
const ChassisSpec := preload("res://vehicles/platform/chassis_spec.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const Tune := preload("res://vehicles/vehicle_tune.gd")
const DT := 1.0 / 60.0
const MASS := 1870.0

var t
var tree: SceneTree


## The P2-327 gearbox numbers the hand checks below are worked from (final drive 3.73, a 0.3 s shift, launch at
## 1,400 rpm); the chassis data carries the drive feel tune of P2-342 (3.91, 0.25 s, 1,600 rpm).
func _train(drive: Dictionary = {"layout": "rear", "front_share": 0.0}) -> Drivetrain:
	var c: Dictionary = ChassisSpec.load_id("ladder_suv").spec
	var gb: Dictionary = (c.gearbox as Dictionary).duplicate(true)
	gb.final_drive = 3.73
	gb.shift_time_s = 0.3
	gb.launch_rpm = 1400
	return Drivetrain.from_block(Drivetrain.block(c.engines.d22_130, gb, drive, 0.369, 1.2, 0.015)) as Drivetrain


## The tread speed (m/s) that turns the engine at rpm in a gear.
static func _ms_at(d: Drivetrain, g: int, rpm: float) -> float:
	return rpm / Drivetrain.RPM_PER_RAD_S / (d.ratio(g) * d.final_drive) * d.radius


## Acceptance 1.
func test_torque_curve_force_and_engine_speed() -> void:
	var d := _train()
	for p: Array in [[800, 180], [1200, 250], [1600, 300], [2800, 300], [3750, 247], [4500, 190]]:
		t.near(d.torque_at(float(p[0])), float(p[1]), 1.0, "torque at %d rpm is %d N m (%.2f)" % [p[0], p[1], d.torque_at(float(p[0]))])
	t.near(d.torque_at(2200.0), 300.0, 0.001, "flat between 1,600 and 2,800 rpm")
	t.near(d.torque_at(3275.0), (300.0 + 247.0) * 0.5, 0.01, "linear between the points")
	var want := 300.0 * 4.10 * 3.73 * 0.88 / 0.369
	var f := d.wheel_force(d.torque_at(2000.0), 1)
	t.near(f, want, want * 0.01, "1st gear at 2,000 rpm full throttle: %.0f N (want %.0f within 1 percent)" % [f, want])
	t.near(want, 10940.0, 10940.0 * 0.01, "the hand number 10,940 N")
	# the same through a tick: the wheels turn the engine at 2,000 rpm in first, full throttle
	d.reset()
	var fs: float = d.step(1.0, false, _ms_at(d, 1, 2000.0), DT)
	t.near(fs, want, want * 0.01, "a full throttle tick at 2,000 rpm in first gives %.0f N" % fs)
	t.ok(d.gear == 1 and not d.slipping and absf(d.rpm - 2000.0) < 1.0, "first gear, clutch in, %.1f rpm" % d.rpm)
	var rpm4 := d.gear_rpm(4, 100.0 / 3.6)
	t.near(rpm4, 2682.0, 2682.0 * 0.01, "100 km/h in 4th turns the engine at %.0f rpm (want 2,682 within 1 percent)" % rpm4)


func test_clutch_slips_below_the_launch_speed() -> void:
	var d := _train()
	var f: float = d.step(1.0, false, 0.0, DT)
	t.ok(d.slipping and d.rpm == 1400.0, "from rest with the pedal down the clutch slips at 1,400 rpm (%.0f)" % d.rpm)
	t.near(f, d.wheel_force(d.torque_at(1400.0), 1), 0.01, "and its torque at 1,400 rpm goes through first gear")
	t.ok(f > 9000.0, "a launch pushes %.0f N" % f)
	d.step(1.0, false, 2.0, DT)
	t.ok(d.slipping and d.rpm == 1400.0, "still slipping at 7 km/h (first gear at %.0f rpm)" % d.gear_rpm(1, 2.0))
	var lo: float = d.step(0.0, false, 2.0, DT)
	t.ok(lo == 0.0 and d.rpm == 800.0 and not d.slipping, "foot off below the launch speed: clutch open, idle 800 rpm, no force")
	d.step(1.0, false, _ms_at(d, 1, 1500.0), DT)
	t.ok(not d.slipping and absf(d.rpm - 1500.0) < 0.5, "over the launch speed the clutch is in (%.0f rpm)" % d.rpm)


func test_shifts_by_rpm_with_a_pause() -> void:
	var d := _train()
	var v := _ms_at(d, 1, 3899.0)
	d.step(1.0, false, v, DT)
	t.ok(d.gear == 1, "first gear holds under 3,900 rpm")
	v = _ms_at(d, 1, 3905.0)
	var f: float = d.step(1.0, false, v, DT)
	t.ok(d.gear == 2 and d.shift_timer > 0.29 and f == 0.0, "at 3,900 rpm it shifts to second with the clutch out (force %.0f)" % f)
	t.near(d.rpm, 3905.0 * 2.25 / 4.10, 1.0, "the engine drops to second's speed: %.0f rpm" % d.rpm)
	t.ok(d.rpm >= 2050.0 and d.rpm <= 2250.0, "the 1 to 2 drop lands at 2,050 to 2,250 rpm (%.0f)" % d.rpm)
	var ticks := 0
	while d.step(1.0, false, v, DT) == 0.0 and ticks < 60:
		ticks += 1
	t.ok(ticks >= 16 and ticks <= 18, "no drive for the 0.3 s pause (%d ticks)" % (ticks + 1))
	t.ok(d.force > 0.0 and d.gear == 2, "then second drives")
	# down: under 1,500 rpm in second, when first would stay under the upshift
	d.reset()
	d.gear = 2
	d.step(0.0, false, _ms_at(d, 2, 1450.0), DT)
	t.ok(d.gear == 1, "under 1,500 rpm in second it shifts down to first")
	d.reset()
	d.gear = 5
	d.step(0.0, false, _ms_at(d, 5, 1600.0), DT)
	t.ok(d.gear == 5, "over 1,500 rpm it stays in fifth")
	d.reset()
	d.gear = 3
	d.step(0.0, false, 0.1, DT)
	t.ok(d.gear == 1, "at a standstill with no pedal it drops to first")
	# the full climb: through the gears at full throttle the engine never passes the redline
	d.reset()
	var ms := 0.0
	var top_rpm := 0.0
	for i in 60 * 80:
		var fw: float = d.step(1.0, false, ms, DT)
		ms += (fw - d.resistance(ms, MASS)) / MASS * DT
		top_rpm = maxf(top_rpm, d.rpm)
	t.ok(top_rpm <= 4500.0, "a full throttle climb peaks at %.0f rpm (redline 4,500)" % top_rpm)


func test_engine_braking_and_reverse() -> void:
	var d := _train()
	d.gear = 4
	var v := 100.0 / 3.6
	var f: float = d.step(0.0, false, v, DT)
	var want := -45.0 * d.gear_rpm(4, v) / 4500.0 * 1.0 * 3.73 / 0.369 / 0.88
	t.near(f, want, 0.5, "foot off at 100 km/h in 4th: the engine brakes with %.0f N" % f)
	t.ok(d.engine_load == 0.0 and d.torque < 0.0, "off load, the torque is negative")
	d.reset()
	var r: float = d.step(1.0, true, 0.0, DT)
	t.ok(d.gear == -1 and r < 0.0 and d.slipping, "the reverse pedal at a standstill backs the car (%.0f N, gear %d)" % [r, d.gear])
	t.near(r, -d.wheel_force(d.torque_at(1400.0), -1), 0.01, "through the reverse ratio")
	t.ok(d.gear_rpm(-1, 12.0) > 4500.0, "the limiter holds reverse under about 43 km/h")
	d.reset()
	d.gear = -1
	t.near(d.step(1.0, true, -_ms_at(d, -1, 4500.0), DT), 0.0, 0.001, "at the redline the limiter cuts the torque")


func test_layout_share_per_axle() -> void:
	var tune: Tune = PlatformCars.build("suv_mule").tune
	var di := DriveInput.new()
	di.throttle_in = 1.0
	di.update(tune, 0.0, DT, 0.0)
	var total: float = di.train.force
	t.near(di.engine * 2.0, total, 0.01, "rear drive: the two rear wheels share the whole force (%.0f N each)" % di.engine)
	t.ok(di.engine_front == 0.0, "and the front wheels none")
	var awd: Tune = tune.duplicate(true)
	awd.wheels = tune.wheels.duplicate(true)
	awd.drivetrain = Drivetrain.block(ChassisSpec.load_id("ladder_suv").spec.engines.d22_130, ChassisSpec.load_id("ladder_suv").spec.gearbox,
		{"layout": "all", "front_share": 0.4}, 0.369, 1.2, 0.015)
	var ws: Array = awd.wheels
	for w: Array in ws:
		w[4] = true
	var da := DriveInput.new()
	da.throttle_in = 1.0
	da.update(awd, 0.0, DT, 0.0)
	t.near(da.engine_front * 2.0, da.train.force * 0.4, 0.01, "all wheel drive 0.4 front: the front axle takes 40 percent")
	t.near(da.engine * 2.0, da.train.force * 0.6, 0.01, "and the rear 60 percent")
	var fwd: Dictionary = Drivetrain.block({"idle_rpm": 800, "redline_rpm": 4500, "torque_nm": [[800, 100], [4500, 100]]}, {"ratios": [3.0], "reverse": 3.0,
		"final_drive": 4.0, "efficiency": 1.0, "shift_up_rpm": 4000, "shift_down_rpm": 1500, "shift_time_s": 0.3}, {"layout": "front"}, 0.3, 0.6, 0.012)
	t.ok(fwd.front_share == 1.0, "front drive puts all of it on the front")


func test_drag_and_rolling_resistance() -> void:
	var d := _train()
	var v := Vector3(0, 0, -100.0 / 3.6)
	var j: Vector3 = d.drag_impulse(v, Vector3.FORWARD, true, MASS, 1.0)
	var want := 0.5 * 1.225 * 1.2 * v.length_squared() + 0.015 * MASS * 9.8
	t.near(j.length(), want, 0.5, "at 100 km/h drag and rolling are %.0f N (want %.0f)" % [j.length(), want])
	t.ok(j.z > 0.0 and absf(j.x) < 1e-6, "against the motion")
	var air: Vector3 = d.drag_impulse(v, Vector3.FORWARD, false, MASS, 1.0)
	t.near(air.length(), 0.5 * 1.225 * 1.2 * v.length_squared(), 0.5, "in the air only the air drag")
	t.ok(d.drag_impulse(Vector3.ZERO, Vector3.FORWARD, true, MASS, DT) == Vector3.ZERO, "nothing at rest")
	var slow: Vector3 = d.drag_impulse(Vector3(0, 0, -0.001), Vector3.FORWARD, true, MASS, DT)
	t.ok(slow.length() <= MASS * 0.001 + 1e-9, "never more than stops the car")
	# the flat road numbers of acceptance 2 and 3 by hand: the balance speed, the coast from 100 km/h in 4th, and the
	# 6 percent grade at 100 km/h in 4th
	var top: float = d.top_speed_kmh(MASS)
	t.ok(top >= 155.0 and top <= 172.0, "the computed balance speed is %.1f km/h" % top)
	var ms := 100.0 / 3.6
	d.reset()
	d.gear = 4
	for i in 300:
		ms += (d.step(0.0, false, ms, DT) - d.resistance(ms, MASS)) / MASS * DT
	t.ok(ms * 3.6 >= 85.0 and ms * 3.6 <= 92.0, "foot off at 100 km/h in 4th: %.1f km/h after 5 s" % (ms * 3.6))


func test_launch_to_100_by_hand() -> void:
	var d := _train()
	var ms := 0.0
	var t100 := -1.0
	var shift := Vector2.ZERO
	for i in 60 * 30:
		var g: int = d.gear
		var before: float = d.rpm
		ms += (d.step(1.0, false, ms, DT) - d.resistance(ms, MASS)) / MASS * DT
		if g == 1 and d.gear == 2:
			shift = Vector2(before, d.rpm)
		if t100 < 0.0 and ms * 3.6 >= 100.0:
			t100 = (i + 1) * DT
	t.ok(t100 >= 11.0 and t100 <= 13.5, "a point mass with this drivetrain makes 0 to 100 km/h in %.2f s" % t100)
	t.ok(shift.x >= 3880.0 and shift.y >= 2050.0 and shift.y <= 2250.0, "1 to 2 at %.0f rpm drops to %.0f rpm" % [shift.x, shift.y])


func test_fit_writes_the_block_and_old_tunes_keep_the_gear_table() -> void:
	var r := PlatformCars.build("suv_mule")
	t.ok(r.ok, "suv_mule fits")
	if not r.ok:
		return
	var tune: Tune = r.tune
	t.ok(not tune.drivetrain.is_empty(), "the fitted tune carries a drivetrain block")
	t.ok(tune.linear_damp == 0.0, "and no linear damping (real drag instead)")
	t.near(float(tune.drivetrain.radius_m), 0.369, 1e-6, "on the 0.369 m tyre")
	t.near(float(tune.drivetrain.drag_area_m2), 1.2, 1e-6, "with the body's 1.2 m2 drag area")
	t.ok(str(tune.drivetrain.layout) == "rear" and float(tune.drivetrain.front_share) == 0.0, "rear drive")
	var rep: Dictionary = tune.get_meta("platform_fit")
	var fd := float(ChassisSpec.load_id("ladder_suv").spec.gearbox.final_drive)
	var f1 := 300.0 * 4.10 * fd * 0.88 / 0.369
	t.near(float(rep.drivetrain.wheelForce1st2000N), f1, f1 * 0.01, "the report's 1st gear force at 2,000 rpm (%.0f N with the chassis's final drive %.2f)" % [f1, fd])
	for id: String in ["car", "auto", "scooter", "patrol_car"]:
		var old: Tune = load("res://data/vehicles/%s.tres" % id)
		t.ok(old.drivetrain.is_empty(), "%s has no drivetrain block (the gear table drives it)" % id)
		var di := DriveInput.new()
		di.throttle_in = 1.0
		di.update(old, 20.0, DT)
		t.ok(di.train == null and di.engine_info().is_empty() and di.engine_front == di.engine, "%s: no drivetrain, front and rear forces alike" % id)
		t.ok(di.drag_impulse(Vector3(0, 0, -10), Vector3.FORWARD, true, 1000.0, DT) == Vector3.ZERO, "%s: no extra drag" % id)


## Acceptance 4 (the part this task adds): the drive input's tick with the drivetrain against the same tune on the
## gear table, timed side by side in one run (so machine load hits both alike), plus the drag impulse.
func test_drivetrain_tick_cost() -> void:
	var tune: Tune = PlatformCars.build("suv_mule").tune
	var table: Tune = tune.duplicate(true)
	table.drivetrain = {}
	var n := 20000
	var us := []
	for tn: Tune in [tune, table]:
		var di := DriveInput.new()
		di.throttle_in = 0.7
		var ms := 0.0
		var t0 := Time.get_ticks_usec()
		for i in n:
			di.update(tn, ms * 3.6, DT, ms)
			di.drag_impulse(Vector3(0, 0, -ms), Vector3.FORWARD, true, MASS, DT)
			ms = fmod(ms + 0.01, 45.0)
		us.append(float(Time.get_ticks_usec() - t0) / n)
	print("    drive input tick: %.2f us with the drivetrain, %.2f us on the gear table (+%.2f us)" % [us[0], us[1], us[0] - us[1]])
	t.less(us[0] - us[1], 8.0, "the drivetrain adds %.2f us a vehicle per tick to the script (under 8)" % (us[0] - us[1]))

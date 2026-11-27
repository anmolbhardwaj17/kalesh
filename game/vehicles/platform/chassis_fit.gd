## The fit of the vehicle platform (harness/design/VEHICLE_PLATFORM.md sections 2 and 3, P2-324): a chassis spec
## (chassis_spec.gd), a body's needs block (body_needs.gd) and a build sheet go in; the tune the V2 vehicle steps with
## (vehicle_tune.gd) and a report dictionary come out. Nobody writes the tune of a platform car by hand.
##   fit(chassis, needs, sheet) -> {ok, error, errors, tune, report}; a failed fit has ok false and a named error
##   (`fit_wheelbase_out_of_range`, `fit_track_front_out_of_range`, `fit_track_rear_out_of_range`,
##   `fit_clearance_out_of_range`, `fit_tyre_radius_out_of_range`, `fit_engine_unknown`, `fit_turning_circle_too_small`,
##   `fit_axle_too_light`, `fit_tyre_too_big_for_arch`, or the first chassis_* or needs_* error of the inputs).
## What it works out: the four hardpoints at the body's wheelbase and tracks; total mass, centre of mass, axle loads and
## inertia from chassis, body and sheet; spring rates per axle from the ride frequency and the sprung corner mass
## ((2 pi f)^2 m); dampers from the damping ratios; the tyre in the arch at full bump; the outer and inner wheel lock
## from the turning circle (Ackermann share); brake force from the stop target and the mass; drag from the body's drag
## area; the gear table from the ratios and the torque curve.
## The suspension per axle (P2-325, suspension.gd): preloaded springs whose wheel rate gives the ride frequency on the
## whole corner the model's spring carries (the V2 body includes the unsprung mass), dampers from the damping ratios,
## the travel from the ride position, the bump stop, anti-roll bars solved from the roll gradient (the spec's bar
## rates give the front to rear share), the roll arm from the roll axis height, Ackermann from the spec's share. The
## old single spring numbers (stiffness, compression, relaxation, travel) are still filled for the report.
## The drivetrain (P2-327, drivetrain.gd): the tune's `drivetrain` block carries the engine, the gearbox, the drive
## layout, the tyre radius, the body's drag area and the rolling resistance, and the vehicle drives through it with
## real drag, so linear_damp is 0. The old gear table (force share and top speed per gear) and the linear drag matched
## at 120 km/h are still worked out for the report. Front is -Z, right is +X, up is +Y; the tune's origin is
## the centre of mass. Pure logic, unit tested (game/tests/test_chassis_fit.gd). No class_name: loaded by path.
extends RefCounted

const Tune := preload("res://vehicles/vehicle_tune.gd")
const CarPaint := preload("res://vehicles/platform/car_paint.gd")
const ChassisSpec := preload("res://vehicles/platform/chassis_spec.gd")
const BodyNeeds := preload("res://vehicles/platform/body_needs.gd")
const Susp := preload("res://vehicles/platform/suspension.gd")
const Drivetrain := preload("res://vehicles/platform/drivetrain.gd")
const BuildSheet := preload("res://vehicles/platform/build_sheet.gd")

const G := 9.8
## One sim tick (SimClock): the brake caps are impulses per wheel and tick.
const TICK := 1.0 / 60.0
const AIR_DENSITY := 1.225
## The linear drag of the V2 vehicle matches the real drag (air plus rolling) at this speed.
const DRAG_REF_KMH := 120.0
## The tyre keeps this much room under the arch at full bump.
const ARCH_SPARE_M := 0.025
## The spring's unloaded length over the travel (the hardpoint sits this much higher than it must).
const REST_MARGIN_M := 0.05
## The frame drawn as a slab for the inertia: this high and this much longer than the wheelbase.
const FRAME_H := 0.35
const FRAME_OVERHANG := 1.0


static func fit(chassis: Dictionary, needs_in: Dictionary, sheet: Dictionary = {}) -> Dictionary:
	var ce := ChassisSpec.validate(chassis)
	if not ce.is_empty():
		return _fail(ce[0], ce)
	var nr := BodyNeeds.read(needs_in)
	if not (nr.errors as Array).is_empty():
		return _fail(nr.errors[0], nr.errors)
	var n: Dictionary = nr.needs
	var wh: Dictionary = chassis.wheels
	var r_tyre: float = wh.radius_m if is_nan(float(n.tyre_radius_m)) else n.tyre_radius_m
	var w_tyre: float = wh.width_m if is_nan(float(n.tyre_width_m)) else n.tyre_width_m
	# the engine (P2-447): the car file's `engine` first, then the body's, then the chassis's own
	var engine_id: String = engine_of(chassis, n, sheet)
	if not (chassis.engines as Dictionary).has(engine_id):
		return _fail("fit_engine_unknown", ["the car asks for engine %s; the chassis %s has %s" % [engine_id, chassis.get("id", ""), ", ".join((chassis.engines as Dictionary).keys())]])
	# the build sheet's mods (P2-343, build_sheet.gd), read after the body: a sheet that does not build is refused with
	# its named reasons; what it changes (ride, springs, torque, tyre, parts) is applied below
	var has_build := sheet.get("build") is Dictionary
	var bs := BuildSheet.read(sheet.get("build", {}))
	var bctx := BuildSheet.ctx_of(n)
	if has_build:
		var be := BuildSheet.validate(bs, bctx)
		if not be.is_empty():
			return _fail(be[0].get_slice(":", 0), be)
	var fx := BuildSheet.effects(bs, bctx)
	var ride_m := float(fx.ride_m)
	if not (fx.tyre as Dictionary).is_empty():
		r_tyre = float(fx.tyre.radius_m)
		w_tyre = float(fx.tyre.width_m)
	var L := float(n.wheelbase_m)
	var tf := float(n.track_front_m)
	var tr := float(n.track_rear_m)
	var sill := float(n.sill_clearance_m) + ride_m
	for c: Array in [["wheelbase_m", L, "fit_wheelbase_out_of_range"], ["track_front_m", tf, "fit_track_front_out_of_range"],
			["track_rear_m", tr, "fit_track_rear_out_of_range"], ["ground_clearance_m", sill, "fit_clearance_out_of_range"],
			["tyre_radius_m", r_tyre, "fit_tyre_radius_out_of_range"]]:
		var rg: Array = chassis.fit[c[0]]
		if float(c[1]) < float(rg[0]) - 1e-6 or float(c[1]) > float(rg[1]) + 1e-6:
			return _fail(c[2], ["%s %.3f m is outside the chassis range %.3f to %.3f m" % [c[0], c[1], rg[0], rg[1]]])
	var notes: Array[String] = []

	# mass: chassis + body + sheet; x is the distance behind the front axle, y the height over the ground at rest
	var cm: Dictionary = chassis.mass
	var m_ch := float(cm.kg)
	var m_body := float(n.mass_kg)
	var m_sheet := float(sheet.get("extra_mass_kg", 0.0))
	var mc: Dictionary = n.mass_centre
	var ch_x := (1.0 - float(cm.front_share)) * L
	# the ride height lifts everything the springs carry (the chassis's sprung share and the body)
	var ch_y := float(cm.centre_height_m) + ride_m
	var b_x := float(mc.behind_front_axle_m)
	var b_y := float(mc.height_m) + ride_m
	# the sheet's part variants (a bull bar) at their own place: [behind the front axle, height over the ground at stock ride]
	var m_parts := 0.0
	var mx_parts := 0.0
	var my_parts := 0.0
	for pv: Dictionary in fx.parts:
		var at: Array = pv.at if pv.at is Array and (pv.at as Array).size() == 2 else [b_x, float(mc.height_m)]
		m_parts += float(pv.kg)
		mx_parts += float(pv.kg) * float(at[0])
		my_parts += float(pv.kg) * (float(at[1]) + ride_m)
	var M := m_ch + m_body + m_sheet + m_parts
	# the sheet's mass (driver, fittings) sits at the body's centre
	var x_cg := (m_ch * ch_x + (m_body + m_sheet) * b_x + mx_parts) / M
	var y_cg := (m_ch * ch_y + (m_body + m_sheet) * b_y + my_parts) / M
	var share_f := 1.0 - x_cg / L
	var axle_f := M * share_f
	var axle_r := M - axle_f
	var u := float(cm.unsprung_corner_kg)
	var corner_f := (axle_f - 2.0 * u) * 0.5
	var corner_r := (axle_r - 2.0 * u) * 0.5
	if corner_f <= 0.0 or corner_r <= 0.0:
		return _fail("fit_axle_too_light", ["an axle carries less than its unsprung mass (front %.0f kg, rear %.0f kg)" % [axle_f, axle_r]])

	# springs: rate = (2 pi f)^2 times the sprung corner mass, per axle; the V2 vehicle has one stiffness (the mean)
	var fr: Dictionary = (chassis.front as Dictionary).duplicate()
	var rr: Dictionary = (chassis.rear as Dictionary).duplicate()
	# the sheet's springs (soft, stock, firm) scale the ride frequency of both axles
	fr.ride_hz = float(fr.ride_hz) * float(fx.spring_x)
	rr.ride_hz = float(rr.ride_hz) * float(fx.spring_x)
	var k_f := pow(TAU * float(fr.ride_hz), 2.0) * corner_f
	var k_r := pow(TAU * float(rr.ride_hz), 2.0) * corner_r
	var k_mean := (k_f + k_r) * 0.5
	var sag_f := axle_f * 0.5 * G / k_mean
	var sag_r := axle_r * 0.5 * G / k_mean

	# the tyre in its arch at full bump: with no arch_centre_up_m the arch is drawn round the wheel at full bump
	var bump_f := float(fr.travel_bump_m)
	var bump_r := float(rr.travel_bump_m)
	var arch_r := float(n.arch_radius_m)
	var arch := {}
	for side: Array in [["front", bump_f, fr], ["rear", bump_r, rr]]:
		var bump: float = side[1]
		var up: float = bump if is_nan(float(n.arch_centre_up_m)) else float(n.arch_centre_up_m) + ride_m
		var spare := arch_r - (r_tyre + bump - up)
		# P2-549: an axle's wheelhouse_m is how far the tyre may rise behind the arch's lip into the wheelhouse (a real
		# car's liner sits above the lip; the imported bodies measure only the lip, 25 mm over the tyre on the Balloono)
		var house := float((side[2] as Dictionary).get("wheelhouse_m", 0.0))
		var cut := 0.0
		if spare + house < ARCH_SPARE_M - 1e-9:
			cut = ARCH_SPARE_M - spare - house
			if bump - cut <= 0.0:
				return _fail("fit_tyre_too_big_for_arch", ["the %s tyre (radius %.3f m) does not fit the arch (radius %.3f m) even at rest" % [side[0], r_tyre, arch_r]])
			notes.append("%s bump travel cut by %.3f m so the tyre clears the arch by %.3f m" % [side[0], cut, ARCH_SPARE_M])
		arch[side[0]] = {"centreUpM": snappedf(up, 0.0001), "spareAtBumpM": snappedf(spare + cut, 0.0001), "bumpCutM": snappedf(cut, 0.0001),
			"behindLipM": snappedf(maxf(0.0, -(spare + cut)), 0.0001)}
	bump_f -= float(arch.front.bumpCutM)
	bump_r -= float(arch.rear.bumpCutM)
	# the V2 spring is symmetric about its unloaded length: the travel holds the static sag plus the bump of each axle
	var travel := maxf(sag_f + bump_f, sag_r + bump_r)
	var rest := travel + REST_MARGIN_M
	var droop_f := float(fr.travel_droop_m)
	var droop_r := float(rr.travel_droop_m)
	# dampers: c = 2 zeta sqrt(k m) for a corner of the V2 vehicle (a quarter of the whole mass on the mean spring)
	var crit := 2.0 * sqrt(k_mean * M * 0.25)
	var zb := (float(fr.damping_bump) + float(rr.damping_bump)) * 0.5
	var zr := (float(fr.damping_rebound) + float(rr.damping_rebound)) * 0.5
	var stop: Dictionary = fr.get("bump_stop", {"last_m": 0.025, "rate_x": 4.0})

	# steering: the outer front wheel's tyre centre runs on the turning circle less half a tyre width
	var st: Dictionary = chassis.steering
	var r_outer := float(st.turning_circle_m) * 0.5 - w_tyre * 0.5
	if r_outer <= L or r_outer * r_outer - L * L <= pow(tf, 2.0):
		return _fail("fit_turning_circle_too_small", ["a %.2f m turning circle cannot be met with a %.3f m wheelbase" % [st.turning_circle_m, L]])
	var lock_outer := asin(L / r_outer)
	var x_outer := sqrt(r_outer * r_outer - L * L)
	var lock_inner_full := atan(L / (x_outer - tf))
	var lock_inner := lock_outer + float(st.ackermann) * (lock_inner_full - lock_outer)
	var lock_single := atan(L / (x_outer - tf * 0.5))

	# brakes: the stop target from 100 km/h gives the deceleration; the force follows the mass
	var br: Dictionary = chassis.brakes
	var v100 := 100.0 / 3.6
	var decel := v100 * v100 / (2.0 * float(br.stop_from_100_m))
	var brake_n := M * decel
	var brake_rear := brake_n * (1.0 - float(br.front_share))

	# drag: air (the body's drag area) plus rolling, as a linear damp matched at DRAG_REF_KMH
	var v_ref := DRAG_REF_KMH / 3.6
	var drag_n := 0.5 * AIR_DENSITY * float(n.drag_area_m2) * v_ref * v_ref + float(chassis.drag.rolling) * M * G
	var linear_damp := drag_n / (M * v_ref)

	# engine and gears: the mean torque over the shift band, the force share and the redline speed per gear
	var eng: Dictionary = (chassis.engines[engine_id] as Dictionary).duplicate(true)
	# the sheet's engine stage: the whole torque curve times its factor (the engine brake stays)
	if float(fx.torque_x) != 1.0:
		var tq := []
		for pt: Array in eng.torque_nm:
			tq.append([pt[0], float(pt[1]) * float(fx.torque_x)])
		eng.torque_nm = tq
	# an engine entry may carry its own gearbox (P2-447: each small car's engine and box as one entry)
	var gb: Dictionary = gearbox_of(chassis, engine_id)
	var ratios: Array = gb.ratios
	var fd := float(gb.final_drive)
	var eff := float(gb.efficiency)
	var redline := float(eng.redline_rpm)
	var t_mean := _mean_torque(eng.torque_nm, float(gb.shift_down_rpm), float(gb.shift_up_rpm))
	var layout := str(chassis.drive.layout)
	var driven := 4 if layout == "all" else 2
	var gears := []
	var shares := []
	var gear_rows := []
	for r: Variant in ratios:
		var top := redline / 60.0 * TAU * r_tyre / (float(r) * fd) * 3.6
		gears.append(snappedf(top, 0.01))
		shares.append(snappedf(float(r) / float(ratios[0]), 0.0001))
		gear_rows.append({"ratio": r, "redlineKmh": snappedf(top, 0.1), "wheelForceN": roundf(t_mean * float(r) * fd * eff / r_tyre)})
	var shift_at := float(gb.shift_up_rpm) / redline
	var peak := _peak_power(eng.torque_nm, float(eng.idle_rpm), redline)

	# the suspension per axle (P2-325): wheel rates on the whole corner (the V2 body carries the unsprung mass too)
	var load_f := axle_f * 0.5
	var load_r := axle_r * 0.5
	var wk_f := pow(TAU * float(fr.ride_hz), 2.0) * load_f
	var wk_r := pow(TAU * float(rr.ride_hz), 2.0) * load_r
	var cc_f := 2.0 * sqrt(wk_f * load_f)
	var cc_r := 2.0 * sqrt(wk_r * load_r)
	var rest_ax := maxf(bump_f, bump_r) + REST_MARGIN_M
	var rl: Dictionary = chassis.roll
	var roll := Susp.roll_share(M, G, y_cg, float(rl.axis_height_m), float(rl.deg_per_g), wk_f, wk_r, tf, tr,
		float(fr.anti_roll_n_per_m), float(rr.anti_roll_n_per_m))
	if roll.short:
		notes.append("the springs alone roll less than %s degrees per g: no anti-roll bars" % rl.deg_per_g)
	var stop_r: Dictionary = rr.get("bump_stop", stop)
	var ack := float(st.ackermann)
	var steer_lock := Susp.steer_for_outer(lock_outer, tf * 0.5, L, ack)

	var t := Tune.new()
	t.id = str(sheet.get("id", needs_in.get("id", "platform")))
	t.mass = M
	t.box_half = BodyNeeds.box(n) * 0.5
	t.box_y = sill + t.box_half.y - y_cg
	t.body = "box"
	t.body_lift = 0.0
	t.model = ""
	t.paint = Color.html(str(sheet.get("paint", "#8d9095")))
	# a paint list in place of one colour (P2-341, car_paint.gd): the assembler picks a colour of it by the car's seed;
	# the tune's paint is then the list's first colour (what a caller without a seed sees); `wear` is the car's light
	# wear 0..1 on the body paint (vehicle_p wear)
	if str(sheet.get("paints", "")) != "":
		t.set_meta("paints", str(sheet.paints))
		if sheet.get("paint_weights") is Array:
			t.set_meta("paint_weights", sheet.paint_weights)
		if not sheet.has("paint"):
			var cs := CarPaint.colours(str(sheet.paints))
			if not cs.is_empty():
				t.paint = cs[0]
	if sheet.has("wear"):
		t.set_meta("wear", clampf(float(sheet.wear), 0.0, 1.0))
	t.camera_view = str(sheet.get("camera_view", "wide"))
	t.inertia = _inertia(M, m_ch, u, m_body + m_sheet + m_parts, BodyNeeds.box(n), Vector2(b_x, b_y), Vector2(ch_x, ch_y), Vector2(x_cg, y_cg), L, (tf + tr) * 0.5, r_tyre)
	# the drivetrain gives real drag and rolling resistance (P2-327): no linear damping on top
	t.linear_damp = 0.0
	t.drivetrain = Drivetrain.block(eng, gb, chassis.drive, r_tyre, float(n.drag_area_m2), float(chassis.drag.rolling))
	var train: RefCounted = Drivetrain.from_block(t.drivetrain)
	var front_drives := layout != "rear"
	var rear_drives := layout != "front"
	# preloaded springs: every hardpoint sits rest_ax over its wheel centre at the ride position
	var yf := r_tyre + rest_ax - y_cg
	var yr := yf
	t.wheels = [
		[-tf * 0.5, yf, -x_cg, true, front_drives], [tf * 0.5, yf, -x_cg, true, front_drives],
		[-tr * 0.5, yr, L - x_cg, false, rear_drives], [tr * 0.5, yr, L - x_cg, false, rear_drives],
	]
	t.radius = r_tyre
	t.wheel_width = w_tyre
	t.rest = rest_ax
	t.stiffness = k_mean / M
	t.compression = crit * zb / M
	t.relaxation = crit * zr / M
	t.travel = travel
	t.max_force = k_mean * (travel + float(stop.rate_x) * float(stop.last_m))
	var ty: Dictionary = chassis.get("tyres", {})
	for k: String in ["grip_front", "grip_rear", "grip_handbrake", "side_front", "side_rear", "side_damp"]:
		if ty.has(k):
			t.set(k, float(ty[k]))
	t.spring_rate = [wk_f, wk_f, wk_r, wk_r]
	t.spring_preload = [load_f * G, load_f * G, load_r * G, load_r * G]
	t.damp_bump = [cc_f * float(fr.damping_bump), cc_f * float(fr.damping_bump), cc_r * float(rr.damping_bump), cc_r * float(rr.damping_bump)]
	t.damp_rebound = [cc_f * float(fr.damping_rebound), cc_f * float(fr.damping_rebound), cc_r * float(rr.damping_rebound), cc_r * float(rr.damping_rebound)]
	t.travel_up = [bump_f, bump_f, bump_r, bump_r]
	t.travel_down = [droop_f, droop_f, droop_r, droop_r]
	# the bump stop lives in the last part of the travel: a short travel (a lowered build sheet, P2-343) keeps it in the
	# last half, so the car does not stand on its stops at rest
	t.stop_last = minf(float(stop.last_m), minf(bump_f, bump_r) * 0.5)
	t.stop_rate_x = float(stop.rate_x)
	# P2-549: past full bump only the tyre gives; its radial rate from the wheel hop frequency of the unsprung corner
	var hop := float((chassis.get("tyres", {}) as Dictionary).get("hop_hz", 0.0))
	t.tyre_rate = u * pow(TAU * hop, 2.0) if hop > 0.0 else 0.0
	t.anti_roll = [[0, 1, roll.front], [2, 3, roll.rear]]
	t.roll_influence = roll.influence
	t.ackermann = ack
	t.pitch_influence = 1.0 - float((chassis.get("pitch", {}) as Dictionary).get("anti_dive", 0.0))
	t.wheel_inertia = float(wh.mass_kg) * r_tyre * r_tyre * 0.8
	t.max_steer = steer_lock
	t.steer_rate = float(st.rate_rad_s)
	t.steer_return = float(st.return_rad_s)
	t.steer_cut_max = float(st.get("cut_max", t.steer_cut_max))
	t.steer_cut_kmh = float(st.get("cut_kmh", t.steer_cut_kmh))
	t.engine = t_mean * float(ratios[0]) * fd * eff / r_tyre / driven
	t.gear_force = shares
	t.gears = gears
	t.shift_at = shift_at
	t.fade_share = minf(0.06, 1.0 - shift_at)
	t.shift_pause = float(gb.shift_time_s)
	t.reverse_share = minf(1.0, float(gb.reverse) / float(ratios[0]))
	t.reverse_kmh = float(gb.shift_up_rpm) / 60.0 * TAU * r_tyre / (float(gb.reverse) * fd) * 3.6
	t.brake = brake_n / t.wheels.size() * TICK
	t.handbrake = brake_rear * float(br.handbrake_share_of_rear) * 0.5 * TICK

	var report := {
		"ok": true, "car": t.id, "chassis": str(chassis.get("id", "")), "body": str(needs_in.get("id", sheet.get("body", ""))),
		"engine": engine_id, "gearboxOwn": (chassis.engines[engine_id] as Dictionary).has("gearbox"),
		"hardpoints": {"wheelbaseM": snappedf(L, 0.0001), "trackFrontM": snappedf(tf, 0.0001), "trackRearM": snappedf(tr, 0.0001),
			"frontAxleZ": snappedf(-x_cg, 0.0001), "rearAxleZ": snappedf(L - x_cg, 0.0001), "wheels": t.wheels},
		"mass": {"totalKg": snappedf(M, 0.01), "chassisKg": m_ch, "bodyKg": m_body, "sheetKg": m_sheet,
			"unsprungKg": 4.0 * u, "comHeightM": snappedf(y_cg, 0.0001), "comBehindFrontAxleM": snappedf(x_cg, 0.0001),
			"frontShare": snappedf(share_f, 0.0001), "axleKg": [snappedf(axle_f, 0.1), snappedf(axle_r, 0.1)],
			"inertia": [roundf(t.inertia.x), roundf(t.inertia.y), roundf(t.inertia.z)]},
		"springs": {
			"front": _axle_row(k_f, corner_f, fr, sag_f, travel, axle_f, k_mean),
			"rear": _axle_row(k_r, corner_r, rr, sag_r, travel, axle_r, k_mean),
			"meanRateNPerM": roundf(k_mean), "tuneStiffness": snappedf(t.stiffness, 0.0001), "travelM": snappedf(travel, 0.0001),
			"restM": snappedf(rest, 0.0001), "compression": snappedf(t.compression, 0.0001), "relaxation": snappedf(t.relaxation, 0.0001),
			"maxForceN": roundf(t.max_force),
		},
		"ride": {"sillClearanceM": sill, "comHeightM": snappedf(y_cg, 0.0001), "tuneRideHeightM": snappedf(t.ride_height(G), 0.0001),
			"tyreRadiusM": r_tyre, "tyreWidthM": w_tyre, "boxBottomM": snappedf(t.box_y - t.box_half.y + y_cg, 0.0001)},
		"axles": {
			"front": _axle_p2325(wk_f, load_f, cc_f, fr, bump_f, droop_f, roll.front),
			"rear": _axle_p2325(wk_r, load_r, cc_r, rr, bump_r, droop_r, roll.rear),
			"restM": snappedf(rest_ax, 0.0001), "stopLastM": stop.last_m, "stopRateX": stop.rate_x, "rearStopSame": stop_r == stop,
			"roll": {"degPerG": rl.deg_per_g, "axisHeightM": rl.axis_height_m, "rollInfluence": snappedf(roll.influence, 0.0001),
				"pitchInfluence": snappedf(t.pitch_influence, 0.0001), "neededNmPerRad": roundf(roll.needed), "springsNmPerRad": roundf(roll.springs), "barFrontShare": snappedf(roll.frontShare, 0.0001)},
		},
		"arch": arch,
		"steering": {"turningCircleM": st.turning_circle_m, "lockOuterRad": snappedf(lock_outer, 0.0001),
			"lockInnerRad": snappedf(lock_inner, 0.0001), "lockInnerFullAckermannRad": snappedf(lock_inner_full, 0.0001),
			"tuneMaxSteerRad": snappedf(steer_lock, 0.0001), "singleTrackRad": snappedf(lock_single, 0.0001), "ackermann": ack},
		"brakes": {"forceN": roundf(brake_n), "frontN": roundf(brake_n - brake_rear), "rearN": roundf(brake_rear),
			"decelMs2": snappedf(decel, 0.001), "capPerWheelNs": snappedf(t.brake, 0.01), "handbrakeNs": snappedf(t.handbrake, 0.01)},
		"drag": {"areaM2": n.drag_area_m2, "rolling": chassis.drag.rolling, "forceAtRefN": roundf(drag_n), "refKmh": DRAG_REF_KMH,
			"linearDampMatched": snappedf(linear_damp, 0.00001), "linearDamp": 0.0, "model": "drivetrain"},
		"drivetrain": {"layout": layout, "frontShare": t.drivetrain.front_share, "launchRpm": t.drivetrain.launch_rpm,
			"wheelForce1st2000N": roundf(train.wheel_force(train.torque_at(2000.0), 1)),
			"rpmAt100KmhPerGear": _rpm_at(train, 100.0 / 3.6, ratios.size()),
			"topSpeedKmh": snappedf(train.top_speed_kmh(M), 0.1)},
		"engineFit": {"meanTorqueNm": snappedf(t_mean, 0.1), "peakPowerKw": snappedf(peak.x / 1000.0, 0.1), "peakPowerRpm": peak.y,
			"engineNPerDrivenWheel": roundf(t.engine), "driven": driven, "shiftAt": snappedf(shift_at, 0.0001), "gears": gear_rows},
		"notes": notes,
		# the visible running gear (P2-326, game/vehicles/platform/rig/): the rim design the sheet picks, the rim size
		# (inches) from the chassis wheels, the drawn brake disc
		"rig": {"rim": str(sheet.get("rim", "alloy_6")), "rimIn": _rim_size(str(wh.get("rim", "17 x 7"))).x,
			"rimWidthIn": _rim_size(str(wh.get("rim", "17 x 7"))).y, "discM": float(br.get("disc_m", 0.30)),
			# the parts the rig draws (P2-527, rig_mono.gd kinds): the chassis's frame, suspension kinds and drive layout
			"frame": str(chassis.get("frame", "ladder")), "front": str((chassis.get("front", {}) as Dictionary).get("kind", "")),
			"rear": str((chassis.get("rear", {}) as Dictionary).get("kind", "")), "drive": str(layout),
			"exhaust": exhaust_block(chassis.get("exhaust", {}), eng, n, BodyNeeds.box(n), float(fx.tip_x), ride_m)},
	}
	# the build sheet (P2-343): the sheet as read and what it applied; platform_cars.gd adds what it changed against
	# the stock car (`changed`)
	if has_build:
		var rim := str(bs.rims.design)
		report["build"] = {"sheet": bs, "rideM": ride_m, "springX": fx.spring_x, "torqueX": fx.torque_x, "stage": fx.stage,
			"exhaustDb": fx.exhaust_db, "wearX": fx.wear_x, "tyre": fx.tyre, "parts": fx.parts, "partsKg": m_parts}
		report.mass["partsKg"] = m_parts
		if rim != "stock":
			report.rig.rim = rim
			report.rig.ownWheels = false
			if int(bs.rims.size_in) > 0:
				report.rig.rimIn = float(bs.rims.size_in)
			elif not (bctx.tyre as Dictionary).is_empty():
				report.rig.rimIn = float(bctx.tyre.rim_in)
		if not (fx.tyre as Dictionary).is_empty():
			report.rig.rimIn = float(fx.tyre.rim_in)
		t.set_meta("build_sheet", report.build)
	t.set_meta("platform_fit", report)
	# the body's ends when its needs give the overhangs (an imported body, P2-335): the rig's frame stays inside them
	if n.has("front_overhang_m") and n.has("rear_overhang_m"):
		report.hardpoints["bodyFrontZ"] = snappedf(-x_cg - float(n.front_overhang_m), 0.0001)
		report.hardpoints["bodyRearZ"] = snappedf(L - x_cg + float(n.rear_overhang_m), 0.0001)
	return {"ok": true, "error": "", "errors": [], "tune": t, "report": report}


## The engine id a car drives (P2-447): the build sheet's `engine`, else the body's needs `engine`, else the chassis's.
static func engine_of(chassis: Dictionary, n: Dictionary, sheet: Dictionary) -> String:
	if str(sheet.get("engine", "")) != "":
		return str(sheet.engine)
	if str(n.get("engine", "")) != "":
		return str(n.engine)
	return str(chassis.get("engine", ""))


## The gearbox of an engine entry (P2-447): its own `gearbox` block when it has one, else the chassis's.
static func gearbox_of(chassis: Dictionary, engine_id: String) -> Dictionary:
	var e: Variant = (chassis.get("engines", {}) as Dictionary).get(engine_id)
	if e is Dictionary and (e as Dictionary).get("gearbox") is Dictionary:
		return e.gearbox
	return chassis.gearbox


## The exhaust of the visible running gear (P2-328, rig/rig_exhaust.gd): the chassis's exhaust (pipes, side, tip
## diameter) and the engine's fuel and cylinders, and the tip at the body's exit mount in the Lean frame (x right, y up
## over the ground at ride, z back; the body box is centred on the centre of mass along its length, so its rear face is
## at half its length). A body with no exit mount gets one on the chassis's side: 30 percent of its width out, just
## under the sill, flush with the rear face.
static func exhaust_block(ex: Dictionary, eng: Dictionary, n: Dictionary, box: Vector3, tip_x := 1.0, ride_m := 0.0) -> Dictionary:
	var side := -1.0 if str(ex.get("side", "rear_right")) == "rear_left" else 1.0
	var at: Array = n.get("exhaust_exit_m", [])
	var exit := Vector3(side * box.x * 0.3, float(n.sill_clearance_m) - 0.035, 0.0) if at.size() != 3 else Vector3(float(at[0]), float(at[1]), float(at[2]))
	exit.z += box.z * 0.5
	# the body's exit mount rides with the body (the build sheet's ride height, P2-343)
	exit.y += ride_m
	return {"pipes": int(ex.get("pipes", 1)), "side": "rear_left" if side < 0.0 else "rear_right", "tipM": float(ex.get("tip_m", 0.06)) * tip_x,
		"exit": [snappedf(exit.x, 0.0001), snappedf(exit.y, 0.0001), snappedf(exit.z, 0.0001)], "fuel": str(eng.get("fuel", "petrol")),
		"cylinders": int(eng.get("cylinders", 4))}


## The engine speed at a road speed (m/s) in each gear, clutch in (the report).
static func _rpm_at(train: RefCounted, ms: float, n: int) -> Array:
	var out := []
	for g in range(1, n + 1):
		out.append(roundf(train.gear_rpm(g, ms)))
	return out


## A rim size "17 x 7" as (diameter, width) in inches; 17 by 7 when it does not read.
static func _rim_size(s: String) -> Vector2:
	var p := s.to_lower().replace(" ", "").split("x")
	if p.size() == 2 and p[0].is_valid_float() and p[1].is_valid_float():
		return Vector2(float(p[0]), float(p[1]))
	return Vector2(17.0, 7.0)


## One axle's springs: the fitted rate, the ride frequency it gives the sprung corner (the chassis's, by construction),
## the frequency the V2 vehicle's one mean spring gives the whole corner, the static sag and the room left.
static func _axle_row(k: float, corner: float, s: Dictionary, sag: float, travel: float, axle_kg: float, k_mean: float) -> Dictionary:
	return {
		"rateNPerM": roundf(k), "sprungCornerKg": snappedf(corner, 0.1), "rideHz": snappedf(sqrt(k / corner) / TAU, 0.0001),
		"specHz": s.ride_hz, "tuneRideHz": snappedf(sqrt(k_mean / (axle_kg * 0.5)) / TAU, 0.0001),
		"staticSagM": snappedf(sag, 0.0001), "bumpLeftM": snappedf(travel - sag, 0.0001), "droopM": snappedf(sag, 0.0001),
		"specBumpM": s.travel_bump_m, "specDroopM": s.travel_droop_m,
	}


## One axle of the suspension per axle (P2-325): the wheel rate and the ride frequency it gives the whole corner, the
## preload, the dampers and their ratios, the travel and the fitted anti-roll bar.
static func _axle_p2325(k: float, corner_kg: float, crit: float, s: Dictionary, bump: float, droop: float, arb: float) -> Dictionary:
	return {
		"wheelRateNPerM": roundf(k), "cornerKg": snappedf(corner_kg, 0.1), "rideHz": snappedf(sqrt(k / corner_kg) / TAU, 0.0001),
		"preloadN": roundf(corner_kg * G), "bumpNsPerM": roundf(crit * float(s.damping_bump)), "reboundNsPerM": roundf(crit * float(s.damping_rebound)),
		"travelUpM": snappedf(bump, 0.0001), "travelDownM": droop, "antiRollNPerM": roundf(arb), "specAntiRollNPerM": s.anti_roll_n_per_m,
	}


## The mean torque over an rpm band (where the gearbox keeps the engine at full throttle).
static func _mean_torque(curve: Array, lo: float, hi: float) -> float:
	var n := 64
	var sum := 0.0
	for i in n + 1:
		sum += ChassisSpec.torque_at(curve, lerpf(lo, hi, float(i) / n))
	return sum / (n + 1)


## Peak power in watts and its rpm.
static func _peak_power(curve: Array, lo: float, hi: float) -> Vector2:
	var best := Vector2.ZERO
	var rpm := lo
	while rpm <= hi + 0.1:
		var p := ChassisSpec.torque_at(curve, rpm) * rpm * TAU / 60.0
		if p > best.x:
			best = Vector2(p, rpm)
		rpm += 25.0
	return best


## Principal inertia about the centre of mass (x pitch, y yaw, z roll, kg m2): the body as a box about its own centre,
## the sprung frame as a slab about the chassis centre, the four unsprung corners as points at the wheel centres. The
## vectors are (distance behind the front axle, height over the ground).
static func _inertia(_total: float, m_ch: float, u: float, m_body: float, box: Vector3, b: Vector2, ch: Vector2, cg: Vector2,
		L: float, track: float, r_tyre: float) -> Vector3:
	var i := _box_i(m_body, box.x, box.y, box.z, Vector2(b.x - cg.x, b.y - cg.y))
	i += _box_i(m_ch - 4.0 * u, track, FRAME_H, L + FRAME_OVERHANG, Vector2(ch.x - cg.x, ch.y - cg.y))
	for z: float in [0.0, L]:
		var dz := z - cg.x
		var dy := r_tyre - cg.y
		var dx := track * 0.5
		i += 2.0 * u * Vector3(dy * dy + dz * dz, dx * dx + dz * dz, dx * dx + dy * dy)
	return i


## A box's inertia about its centre moved by `off` (along, up) to the centre of mass (parallel axes).
static func _box_i(m: float, w: float, h: float, l: float, off: Vector2) -> Vector3:
	var own := m / 12.0 * Vector3(h * h + l * l, w * w + l * l, w * w + h * h)
	return own + m * Vector3(off.y * off.y + off.x * off.x, off.x * off.x, off.y * off.y)


static func _fail(err: String, details: Array) -> Dictionary:
	return {"ok": false, "error": err, "errors": details, "tune": null, "report": {"ok": false, "error": err, "details": details}}

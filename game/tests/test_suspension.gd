## The suspension per axle (P2-325, game/vehicles/platform/suspension.gd): the preloaded spring and its progressive
## bump stop, the dampers, the anti-roll bar, Ackermann and its inverse, the roll share solved from the roll gradient,
## the wheel spin state, the bounce analysis of the probe, and what the fit puts in the suv_mule tune.
extends RefCounted

const Tune := preload("res://vehicles/vehicle_tune.gd")
const Susp := preload("res://vehicles/platform/suspension.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const SuspRoutes := preload("res://debug/susp_routes.gd")
const G := 9.8

var t
var tree: SceneTree


func test_preloaded_spring_and_progressive_bump_stop() -> void:
	var k := 30000.0
	var pre := 5000.0
	t.near(Susp.spring(0.0, k, pre, 0.10, 0.025, 4.0), pre, 1e-9, "at the ride position the spring holds its preload")
	t.near(Susp.spring(-0.05, k, pre, 0.10, 0.025, 4.0), pre - k * 0.05, 1e-6, "in droop: preload less rate times travel")
	t.near(Susp.spring(0.07, k, pre, 0.10, 0.025, 4.0), pre + k * 0.07, 1e-6, "before the stop: linear")
	var full := Susp.spring(0.10, k, pre, 0.10, 0.025, 4.0)
	t.near(full, pre + k * 0.10 + 4.0 * k * 0.025 * 0.5, 1e-6, "at full bump the stop adds rate_x k last / 2")
	# the stop's rate climbs from 0 at its start to rate_x k at full bump (progressive)
	var h := 1e-5
	var r_start := (Susp.spring(0.075 + h, k, pre, 0.10, 0.025, 4.0) - Susp.spring(0.075, k, pre, 0.10, 0.025, 4.0)) / h
	var r_mid := (Susp.spring(0.0875 + h, k, pre, 0.10, 0.025, 4.0) - Susp.spring(0.0875, k, pre, 0.10, 0.025, 4.0)) / h
	var r_end := (Susp.spring(0.10, k, pre, 0.10, 0.025, 4.0) - Susp.spring(0.10 - h, k, pre, 0.10, 0.025, 4.0)) / h
	t.near(r_start, k, k * 0.01, "rate at the start of the stop is the spring's (%.0f)" % r_start)
	t.near(r_mid, k * 3.0, k * 0.01, "half way in, the stop adds half its rate (%.0f)" % r_mid)
	t.near(r_end, k * 5.0, k * 0.01, "at full bump the rate is 1 + rate_x times the spring's (%.0f)" % r_end)
	var past := Susp.spring(0.11, k, pre, 0.10, 0.025, 4.0)
	t.near(past - full, (k + 4.0 * k + Susp.SOLID_X * k) * 0.01, 1e-3, "past full bump the pressed stop is near solid (bottomed)")
	t.near(Susp.damper(-0.2, 2000.0, 4000.0), 400.0, 1e-9, "bump damper pushes against compression")
	t.near(Susp.damper(0.2, 2000.0, 4000.0), -800.0, 1e-9, "rebound damper pulls against extension")
	t.near(Susp.anti_roll(0.03, -0.01, 10000.0), 400.0, 1e-9, "the bar pushes the more compressed side up")
	t.near(Susp.anti_roll(-0.01, 0.03, 10000.0), -400.0, 1e-9, "and the other side down by as much")

	# P2-549: with a tyre rate the corner's rate past full bump is the tyre's (the stop is solid, only the tyre gives)
	var kt := 170000.0
	var solid := Susp.solid_rate(k, 4.0, kt)
	t.near(solid, kt - k, 1e-9, "past full bump the tyre rate less the spring's is added")
	var past_t := Susp.spring(0.11, k, pre, 0.10, 0.025, 4.0, solid)
	t.near(past_t - full, kt * 0.01, 1e-3, "past full bump the corner's rate is the tyre's")
	t.near(Susp.solid_rate(k, 4.0, 0.0), (4.0 + Susp.SOLID_X) * k, 1e-9, "without a tyre rate the P2-325 solid stop stays")


## P2-549: the small cars keep their chassis's bump travel (the wheelhouse behind the arch lip) and get the tyre's
## radial rate from the wheel hop frequency of the unsprung corner; the Bichhoo (ladder_suv, no wheelhouse_m, no
## hop_hz) kept its P2-342 numbers until P2-563 gave ladder_suv both.
func test_small_cars_keep_bump_travel_and_tyre_rate() -> void:
	for row: Array in [["hatch_balloono", 0.08, 0.09, 30.0], ["sedan_desire", 0.08, 0.09, 30.0], ["mpv_yatriga", 0.08, 0.09, 30.0],
			["van_ekko", 0.08, 0.09, 32.0], ["mpv_tribe", 0.08, 0.09, 30.0], ["hatch_aalu", 0.08, 0.09, 30.0]]:
		var b := PlatformCars.build(row[0])
		t.ok(b.ok, "%s fits (%s)" % [row[0], b.error])
		if not b.ok:
			continue
		var tu: Resource = b.tune
		t.near(float(tu.travel_up[0]), row[1], 1e-9, "%s front bump travel %.3f m" % [row[0], tu.travel_up[0]])
		t.near(float(tu.travel_up[2]), row[2], 1e-9, "%s rear bump travel %.3f m" % [row[0], tu.travel_up[2]])
		t.near(float(tu.tyre_rate), float(row[3]) * pow(TAU * 12.0, 2.0), 1e-6, "%s tyre rate %.0f N/m" % [row[0], tu.tyre_rate])
	# P2-563: the Bichhoo (ladder_suv) the same way: its bump travel 0.10 m front and 0.11 rear, hop 11 Hz on 45 kg
	for row: Array in [["suv_bichhoo", 0.10, 0.11, 45.0, 11.0], ["suv_mule", 0.10, 0.11, 45.0, 11.0]]:
		var b := PlatformCars.build(row[0])
		t.ok(b.ok, "%s fits (%s)" % [row[0], b.error])
		if not b.ok:
			continue
		var tu: Resource = b.tune
		t.near(float(tu.travel_up[0]), row[1], 1e-9, "%s front bump travel %.3f m" % [row[0], tu.travel_up[0]])
		t.near(float(tu.travel_up[2]), row[2], 1e-9, "%s rear bump travel %.3f m" % [row[0], tu.travel_up[2]])
		t.near(float(tu.tyre_rate), float(row[3]) * pow(TAU * float(row[4]), 2.0), 1e-6, "%s tyre rate %.0f N/m" % [row[0], tu.tyre_rate])


func test_ackermann_turns_the_inner_wheel_more() -> void:
	var L := 2.68
	var half := 0.725
	t.near(Susp.ackermann(0.3, half, L, 0.0), 0.3, 0.0, "share 0 is the old parallel steer, exactly")
	t.near(Susp.ackermann(0.0, half, L, 0.8), 0.0, 0.0, "no steer, no angle")
	var inner := Susp.ackermann(0.4, half, L, 1.0)
	var outer := Susp.ackermann(0.4, -half, L, 1.0)
	var r := L / tan(0.4)
	t.near(inner, atan(L / (r - half)), 1e-6, "full Ackermann: the inner wheel points at the turn centre")
	t.near(outer, atan(L / (r + half)), 1e-6, "full Ackermann: the outer wheel too")
	var i8 := Susp.ackermann(0.4, half, L, 0.8)
	var o8 := Susp.ackermann(0.4, -half, L, 0.8)
	t.ok(i8 > 0.4 and o8 < 0.4 and i8 < inner and o8 > outer, "share 0.8 lies between parallel and full (%.4f, %.4f)" % [i8, o8])
	t.near(Susp.ackermann(-0.4, -half, L, 0.8), -i8, 1e-9, "a left turn mirrors it (the left wheel is inner)")
	var s := Susp.steer_for_outer(0.52, half, L, 0.8)
	t.near(Susp.ackermann(s, -half, L, 0.8), 0.52, 1e-5, "steer_for_outer is the inverse for the outer wheel (%.4f)" % s)


func test_roll_share_meets_the_roll_gradient() -> void:
	var M := 1870.0
	var com := 0.69
	var r := Susp.roll_share(M, G, com, 0.25, 5.0, 31000.0, 36000.0, 1.45, 1.45, 22000.0, 8000.0)
	t.near(float(r.influence), (0.69 - 0.25) / 0.69, 1e-9, "the side forces act at the roll axis")
	t.ok(float(r.front) > 0.0 and float(r.rear) > 0.0 and not r.short, "both bars needed (%.0f, %.0f N/m)" % [r.front, r.rear])
	t.near(float(r.front) / float(r.rear), 22000.0 / 8000.0, 1e-6, "the spec's bar rates give the front to rear share")
	var k_total := float(r.springs) + (float(r.front) + float(r.rear)) * 1.45 * 1.45
	# steady roll: K phi = M a arm + M g arm phi, so phi per g = M g arm / (K - M g arm)
	var arm := 0.69 - 0.25
	var per_g := rad_to_deg(M * G * arm / (k_total - M * G * arm))
	t.near(per_g, 5.0, 1e-6, "the solved bars give 5 degrees per g (%.4f)" % per_g)
	var soft := Susp.roll_share(M, G, com, 0.6, 5.0, 31000.0, 36000.0, 1.45, 1.45, 22000.0, 8000.0)
	t.ok(soft.short and float(soft.front) == 0.0, "springs already stiff enough: no bars, and it says so")


func test_wheel_spin_rolls_spins_up_and_locks() -> void:
	var r := 0.37
	var iw := 3.0
	var w := 0.0
	for i in 120:
		w = Susp.spin(w, 10.0, r, iw, 0.0, 0.0, 0.0, false, 1.0 / 60.0).x
	t.near(w, 10.0 / r, 0.01, "a free rolling wheel spins at ground speed over radius (%.3f rad/s)" % w)
	var gripping := Susp.spin(10.0 / r, 10.0, r, iw, 0.0, 0.5, 1.0, false, 1.0 / 60.0)
	t.ok(gripping.y > 0.0 and gripping.y < 0.5, "a driving tyre in grip slips a little ahead (%.4f m/s)" % gripping.y)
	var launch := Vector2(0.0, 0.0)
	for i in 12:
		launch = Susp.spin(launch.x, 0.5, r, iw, 8.0, 1.0, 1.0, false, 1.0 / 60.0)
	t.ok(launch.y > 3.0, "drive past the grip spins the wheel up on a launch (tread %.2f m/s over the ground)" % launch.y)
	t.ok(launch.y <= Susp.SPIN_MAX_SLIP + 1e-6, "but no further than the spin limit")
	var hb := Susp.spin(20.0, 7.0, r, iw, 0.0, 0.3, -1.0, true, 1.0 / 60.0)
	t.near(hb.x, 0.0, 0.0, "the handbrake locks the wheel")
	t.near(hb.y, -7.0, 1e-9, "a locked wheel slides at the ground speed")
	var brk := Vector2(7.0 / r, 0.0)
	var slowed := Susp.spin(brk.x, 7.0, r, iw, -60.0, 1.0, -1.0, false, 1.0 / 60.0)
	t.ok(slowed.x < 7.0 / r and slowed.x > 0.0, "a brake past the grip slows the wheel below the ground (%.2f rad/s)" % slowed.x)
	for i in 6:
		brk = Susp.spin(brk.x, 7.0, r, iw, -60.0, 1.0, -1.0, false, 1.0 / 60.0)
	t.near(brk.x, 0.0, 0.0, "kept on, it locks the wheel; it never turns it backwards")


func test_bounce_analysis_reads_a_known_swing() -> void:
	var fn := 1.25
	var z := 0.4
	var wn := TAU * fn
	var wd := wn * sqrt(1.0 - z * z)
	var ys := PackedFloat64Array()
	for i in 240:
		var tt := (i + 1) / 60.0
		ys.append(0.03 * exp(-z * wn * tt) * sin(wd * tt))
	var a := SuspRoutes.analyse(ys, 1.0 / 60.0)
	t.ok(a.ok, "the swing is analysed (%s)" % [a])
	t.near(float(a.dampedHz), wd / TAU, 0.01, "damped frequency %.3f Hz" % a.dampedHz)
	t.near(float(a.rideHz), fn, 0.02, "ride frequency %.3f Hz from the oscillator fit" % a.rideHz)
	t.near(float(a.zetaBump), z, 0.03, "damping ratio in bump %.3f" % a.zetaBump)
	t.near(float(a.zetaRebound), z, 0.03, "damping ratio in rebound %.3f" % a.zetaRebound)
	t.near(float(a.rideHzLogDec), fn, 0.02, "the log decrement agrees on a symmetric swing (%.3f Hz)" % a.rideHzLogDec)
	# an asymmetric swing (bump 0.28, rebound 0.55): the fit still reads the spring
	var x := 0.0
	var v := 0.5
	var ya := PackedFloat64Array()
	var h := 1.0 / 6000.0
	for i in 24000:
		var c := 2.0 * (0.28 if v > 0.0 else 0.55) * wn
		v += (-wn * wn * x - c * v) * h
		x += v * h
		if i % 100 == 99:
			ya.append(x)
	var b := SuspRoutes.analyse(ya, 1.0 / 60.0)
	t.near(float(b.rideHz), fn, 0.03, "asymmetric dampers: the fit reads %.3f Hz (the log decrement reads %.3f)" % [b.rideHz, b.rideHzLogDec])
	t.near(float(b.zetaBump), 0.28, 0.03, "and bump damping %.3f" % b.zetaBump)
	t.near(float(b.zetaRebound), 0.55, 0.04, "and rebound damping %.3f" % b.zetaRebound)
	t.ok(float(a.settledCycles) < 2.0, "settled in %.2f cycles" % a.settledCycles)


func test_hand_written_tunes_keep_the_old_spring() -> void:
	for id: String in ["car", "auto", "scooter", "patrol_car"]:
		var tn := load("res://data/vehicles/%s.tres" % id) as Tune
		t.ok(not tn.axle_springs() and tn.ackermann == 0.0, "%s: no suspension per axle, no Ackermann" % id)
		var tb := Susp.wheel_table(tn, PackedVector3Array([Vector3(-0.7, 0, -1.4), Vector3(0.7, 0, -1.4), Vector3(0, 0, 1.4)]), PackedByteArray([1, 1, 0]))
		t.ok(not tb.on, "%s: the vehicle steps the old spring" % id)


func test_fit_fills_the_suspension_per_axle() -> void:
	var r := PlatformCars.build("suv_mule")
	t.ok(r.ok, "suv_mule fits (%s)" % r.error)
	if not r.ok:
		return
	var tn: Tune = r.tune
	var rep: Dictionary = r.report
	t.ok(tn.axle_springs(), "the platform car steps the suspension per axle")
	# the report rounds the axle loads to 0.1 kg: the checks allow for it
	var front_kg := float(rep.mass.axleKg[0]) * 0.5
	var rear_kg := float(rep.mass.axleKg[1]) * 0.5
	t.near(sqrt(float(tn.spring_rate[0]) / front_kg) / TAU, 1.25, 1e-3, "front wheel rate gives 1.25 Hz on its corner")
	t.near(sqrt(float(tn.spring_rate[2]) / rear_kg) / TAU, 1.45, 1e-3, "rear wheel rate gives 1.45 Hz on its corner")
	var pre := 0.0
	for p: Variant in tn.spring_preload:
		pre += float(p)
	t.near(pre, tn.mass * G, 0.01, "the preloads carry the whole car (%.0f N)" % pre)
	# the preloads balance about the centre of mass: the body sits level at x 0
	var mom := 0.0
	for i in 4:
		mom += float(tn.spring_preload[i]) * float(tn.wheels[i][2])
	t.near(mom, 0.0, 0.5, "the preloads balance about the centre of mass (%.3f N m)" % mom)
	var crit_f := 2.0 * sqrt(float(tn.spring_rate[0]) * front_kg)
	t.near(float(tn.damp_bump[0]) / crit_f, 0.28, 1e-3, "front bump damping ratio 0.28")
	t.near(float(tn.damp_rebound[0]) / crit_f, 0.55, 1e-3, "front rebound damping ratio 0.55")
	t.near(float(tn.travel_down[2]), 0.13, 1e-9, "rear droop 0.13 m from the ride position")
	t.ok(float(tn.travel_up[0]) > 0.05 and float(tn.travel_up[0]) <= 0.10, "front bump travel %.3f m" % tn.travel_up[0])
	t.ok(tn.anti_roll.size() == 2 and int(tn.anti_roll[0][0]) == 0 and int(tn.anti_roll[0][1]) == 1, "a bar per axle across the wheel pairs")
	t.near(tn.ackermann, 0.5, 1e-9, "Ackermann share from the spec (P2-326: 0.5)")
	t.near(tn.ride_height(), float(rep.mass.comHeightM), 0.0005, "ride height is the centre of mass height (no sag)")
	t.near(float(rep.axles.roll.rollInfluence), tn.roll_influence, 1e-4, "the roll arm rides on the tune")
	var r_out := Susp.ackermann(tn.max_steer, -0.725, tn.wheelbase(), tn.ackermann)
	t.near(r_out, float(rep.steering.lockOuterRad), 1e-4, "at full lock the outer wheel meets the turning circle (%.4f rad)" % r_out)

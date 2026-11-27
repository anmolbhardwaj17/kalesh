## The exhaust and the engine note (P2-328): the fit's exhaust block and the body's exit mount; the drawn route from the
## engine lump to the tip and its clearance to the frame and to the moving parts at ride, full bump, full droop and a
## twisted axle; the budgets with the exhaust in the frame mesh; the engine note's mixer (pitch follows the rpm, never
## more than two loops, no gap and a dip at a shift, the level from idle to full load); the loop bank's validation; the
## exhaust picture's pure parts (the shimmer by the hour, the haze by rpm, the diesel puff gate).
extends RefCounted

const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const ChassisSpec := preload("res://vehicles/platform/chassis_spec.gd")
const BodyNeeds := preload("res://vehicles/platform/body_needs.gd")
const Fit := preload("res://vehicles/platform/chassis_fit.gd")
const Layout := preload("res://vehicles/platform/rig/rig_layout.gd")
const Rig := preload("res://vehicles/platform/rig/rig.gd")
const Ex := preload("res://vehicles/platform/rig/rig_exhaust.gd")
const Drivetrain := preload("res://vehicles/platform/drivetrain.gd")
const EngineMix := preload("res://vehicles/platform/engine_mix.gd")
const EngineAudio := preload("res://vehicles/platform/engine_audio.gd")
const ExhaustFx := preload("res://vehicles/platform/exhaust_fx.gd")

const DT := 1.0 / 60.0

var t
var tree: SceneTree


func _tune() -> Resource:
	return PlatformCars.build("suv_mule").tune


func test_fit_carries_the_exhaust_and_the_exit_mount() -> void:
	var tn := _tune()
	var ex: Dictionary = tn.get_meta("platform_fit").rig.exhaust
	var half: float = tn.box_half.z
	t.ok(ex.fuel == "diesel" and int(ex.cylinders) == 4 and ex.side == "rear_right", "the d22 diesel four, exit on the right (%s)" % ex)
	t.near(float(ex.exit[0]), 0.55, 1e-4, "the tip at the mule's mount, 0.55 m right")
	t.near(float(ex.exit[1]), 0.165, 1e-4, "0.165 m over the ground, under the sill")
	t.near(float(ex.exit[2]), half + 0.01, 1e-4, "0.01 m past the body's rear face (half the box behind the centre of mass)")
	var needs: Dictionary = BodyNeeds.load_id("mule_suv").needs.duplicate(true)
	needs.erase("exhaust_exit_m")
	var r := Fit.fit(ChassisSpec.load_id("ladder_suv").spec, needs)
	var e2: Dictionary = r.report.rig.exhaust
	t.near(float(e2.exit[0]), 1.82 * 0.3, 1e-4, "no mount: 30 percent of the width out on the chassis's side")
	t.near(float(e2.exit[1]), 0.2 - 0.035, 1e-4, "no mount: just under the sill")
	needs["exhaust_exit_m"] = [0.5, -1.0, 0.0]
	t.ok("needs_bad:exhaust_exit_m" in Fit.fit(ChassisSpec.load_id("ladder_suv").spec, needs).errors, "a mount under the ground is a named error")


func test_route_runs_from_the_engine_lump_to_the_tip() -> void:
	var L := Layout.from_tune(_tune())
	var R := Ex.route(L)
	var p0: Vector3 = R.pipe[0]
	var m: Array = R.manifold
	var inside := p0.x >= (m[0] as Vector3).x and p0.x <= (m[1] as Vector3).x and p0.y >= (m[0] as Vector3).y and p0.y <= (m[1] as Vector3).y and p0.z >= (m[0] as Vector3).z and p0.z <= (m[1] as Vector3).z
	t.ok(inside, "the pipe starts in the manifold (%s in %s)" % [p0, m])
	t.near(absf((m[0] as Vector3).x), 0.26, 1e-6, "the manifold stands on the block's side (0.26 m out)")
	var zf: float = L.zf
	t.ok((m[0] as Vector3).z >= zf - 0.3 and (m[1] as Vector3).z <= zf + 0.4, "the manifold is within the engine block's length")
	var tip: Array = R.tip
	t.near((tip[1] as Vector3).distance_to(R.exit), 0.0, 1e-6, "the tip ends at the exit mount")
	t.near((R.tail[-1] as Vector3).distance_to(tip[0]), 0.02, 1e-4, "the tail pipe reaches into the tip")
	var sil: Array = R.silencer
	t.ok((R.pipe[-1] as Vector3).z > (sil[0] as Vector3).z and (R.tail[0] as Vector3).z < (sil[1] as Vector3).z, "the pipe runs into the silencer and the tail out of it")
	# no segment doubles back
	for key: String in ["pipe", "tail"]:
		var pts: Array = R[key]
		for i in pts.size() - 1:
			t.ok((pts[i + 1] as Vector3).z > (pts[i] as Vector3).z, "%s %d runs back along the car" % [key, i])


func test_exhaust_clears_the_frame_and_the_moving_parts() -> void:
	var tn := _tune()
	var L := Layout.from_tune(tn)
	var fr := Ex.frame_clearance(L)
	t.ok(float(fr.minM) >= 0.005, "the exhaust clears the frame by 5 mm or more: %.4f m (%s) %s" % [fr.minM, fr.worst, fr.parts])
	var up: Array = tn.travel_up
	var dn: Array = tn.travel_down
	var poses := {"ride": [0.0, 0.0, 0.0, 0.0], "bump": up, "droop": [-dn[0], -dn[1], -dn[2], -dn[3]], "twist": [up[0], -dn[1], -dn[2], up[3]],
		"twist_rear": [0.0, 0.0, up[2], -dn[3]]}
	for name: String in poses:
		var pos := []
		for i in 4:
			pos.append((L.hubs[i] as Vector3) + Vector3(0, float(poses[name][i]), 0))
		var mv := Ex.moving_clearance(L, pos)
		t.ok(float(mv.minM) >= 0.005, "%s: the exhaust clears the moving parts by 5 mm or more: %.4f m (%s)" % [name, mv.minM, mv.worst])
	# a left exit is the right one turned over in x, built that way (never mirrored)
	var L2 := L.duplicate(true)
	L2.exhaust.exit = [-0.55, 0.165, float(L.exhaust.exit[2])]
	var R2 := Ex.route(L2)
	t.ok((R2.pipe[3] as Vector3).x < 0.0 and float(R2.side) < 0.0, "a rear left exit runs on the left")
	t.ok(float(Ex.frame_clearance(L2).minM) >= 0.005, "the left run clears the frame too (the tank is on the right)")


func test_budgets_with_the_exhaust() -> void:
	var tn := _tune()
	var lean := Node3D.new()
	tree.root.add_child(lean)
	var rig := Rig.new()
	rig.build(lean, tn)
	var s: Dictionary = rig.stats()
	t.ok(int(s.gearTris) <= 4500, "the running gear without wheels with the exhaust: %d triangles (4,500 or less)" % s.gearTris)
	t.ok(int(s.drawCalls) <= 18, "the bare chassis with the exhaust: %d draw calls (18 or less)" % s.drawCalls)
	print("    exhaust: gear %d triangles, frame mesh %d" % [s.gearTris, s.parts.get("rig_frame", 0)])
	lean.queue_free()


func _train() -> Drivetrain:
	return Drivetrain.from_block(_tune().drivetrain) as Drivetrain


func _mix() -> EngineMix:
	var b := EngineAudio.load_bank("d22_130")
	var m := EngineMix.new()
	var rpms := PackedFloat64Array()
	for i in range(0, 8, 2):
		rpms.append(float(b.data.loops[i].rpm))
	m.configure(rpms, float(b.data.idleRpm), float(b.data.redlineRpm))
	return m


func test_mix_follows_the_engine_through_a_launch() -> void:
	var d := _train()
	var m := _mix()
	var ms := 0.0
	var most := 0
	var worst_pitch := 0.0
	var min_power := 9.0
	var shifts := 0
	var dips := 0
	var on_db := -99.0
	var idle_db := 0.0
	for i in 60 * 2:
		d.step(0.0, false, 0.0, DT)
		m.step(d.rpm, d.engine_load, d.shift_timer > 0.0, DT)
	idle_db = m.level_db()
	t.ok(m.loops[m.cur] == 1, "at idle the idle off load loop plays (%d)" % m.loops[m.cur])
	for i in 60 * 25:
		var g: int = d.gear
		ms += (d.step(1.0, false, ms, DT) - d.resistance(ms, 1950.0)) / 1950.0 * DT
		var sh: bool = d.shift_timer > 0.0
		m.step(d.rpm, d.engine_load, sh, DT)
		most = maxi(most, m.audible())
		min_power = minf(min_power, m.power())
		if d.gear != g:
			shifts += 1
		if sh and m.dip > 0.5:
			dips += 1
		if not sh and absf(m.sound_rpm - d.rpm) < 1.0:
			for v in 2:
				if m.loops[v] >= 0 and m.weights[v] > 0.0:
					worst_pitch = maxf(worst_pitch, absf(m.voice_pitch(v) * m.band_rpm[m.loops[v] / 2] - d.rpm) / d.rpm)
		if d.gear >= 2 and not sh and d.rpm > 2800.0 and d.rpm < 3400.0:
			on_db = maxf(on_db, m.level_db())
	t.ok(shifts >= 3, "the launch shifts (%d)" % shifts)
	t.ok(most <= 2, "never more than two loops heard (%d)" % most)
	t.ok(min_power >= 0.999, "the voices' summed power never drops in a crossfade (min %.4f): no gap" % min_power)
	t.ok(dips > 0, "a dip at the shifts")
	t.ok(worst_pitch < 0.0001, "outside a shift's glide every heard loop plays at the engine rpm (worst %.5f)" % worst_pitch)
	var lift := on_db - idle_db
	t.ok(lift >= 6.0 and lift <= 10.0, "full load near 3,000 rpm is %.2f dB over idle (6 to 10)" % lift)


func test_mix_glides_and_waits_for_a_silent_voice() -> void:
	var m := _mix()
	m.step(800.0, 0.0, false, DT)
	# a shift drop of 1,800 rpm glides at SLEW_RPM_S
	m.sound_rpm = 3900.0
	m.step(2100.0, 0.0, true, DT)
	t.near(m.sound_rpm, 3900.0 - EngineMix.SLEW_RPM_S * DT, 0.01, "the sound rpm glides down a shift")
	# hysteresis: just over the boundary stays in the band, past the margin moves up
	var bnd := sqrt(m.band_rpm[0] * m.band_rpm[1])
	t.ok(m.pick_band(bnd * 1.01, 0) == 0 and m.pick_band(bnd * 1.06, 0) == 1, "the band moves only past its hysteresis")
	t.ok(m.pick_band(bnd * 0.99, 1) == 1 and m.pick_band(bnd * 0.94, 1) == 0, "and back down the same way")
	# three targets in quick succession: the third waits until the fading voice is silent
	var m2 := _mix()
	m2.step(800.0, 0.0, false, DT)
	for i in 30:
		m2.step(800.0, 0.0, false, DT)
	m2.step(800.0, 1.0, false, DT * 6)
	var first := m2.loops[m2.cur]
	m2.step(1600.0, 1.0, false, DT)
	m2.step(1600.0, 1.0, false, DT)
	t.ok(m2.audible() <= 2, "two voices at most while targets change")
	t.ok(first == 0, "on load at idle: the idle on load loop (%d)" % first)


func test_bank_validation() -> void:
	var b := EngineAudio.load_bank("d22_130")
	t.ok((b.errors as Array).is_empty(), "the committed d22 bank is sound (%s)" % [b.errors])
	t.ok((b.data.loops as Array).size() == 8, "eight loops")
	var bad: Dictionary = (b.data as Dictionary).duplicate(true)
	bad.loops[2].rpm = 700
	bad.loops[5].id = "engine_x"
	var e := EngineAudio.validate(bad)
	t.ok(e.size() >= 2, "a falling rpm and a bad id are named (%s)" % [e])
	t.ok(not (EngineAudio.load_bank("no_such_engine").errors as Array).is_empty(), "a missing bank is an error, not a crash")
	for l: Dictionary in b.data.loops:
		t.ok(ResourceLoader.exists(str(l.file)) or FileAccess.file_exists(str(l.file)), "placeholder %s is there" % l.file)


func test_exhaust_picture_logic() -> void:
	t.near(ExhaustFx.heat_weight(6.3), 0.0, 1e-6, "no shimmer at dawn")
	t.near(ExhaustFx.heat_weight(15.0), 1.0, 1e-6, "full shimmer in the afternoon")
	t.near(ExhaustFx.heat_weight(17.75), 1.0, 1e-6, "full shimmer in golden light")
	t.near(ExhaustFx.heat_weight(22.0), 0.0, 1e-6, "none at night")
	t.ok(ExhaustFx.heat_weight(10.0) == 0.0 and ExhaustFx.heat_weight(19.2) == 0.0, "none in the morning or after sunset")
	# P2-545: the haze is faint warm (hard to see by day), thicker and whiter cold, thinner as the rpm rises
	var warm := ExhaustFx.haze_colour(1.0, 0.0)
	var cold := ExhaustFx.haze_colour(1.0, ExhaustFx.COLD_S)
	t.ok(warm.a <= 0.08, "a warm idle haze is faint (alpha %.3f)" % warm.a)
	t.ok(cold.a > warm.a * 2.0 and cold.v > warm.v, "a cold engine's haze is thicker and whiter")
	t.ok(ExhaustFx.haze_colour(0.3, 0.0).a < warm.a, "thinner off idle")
	t.ok(ExhaustFx.puff_colour("diesel").a <= 0.5 and ExhaustFx.puff_colour("diesel").v >= 0.2, "a diesel puff is a soft grey, never a solid black")
	t.ok(ExhaustFx.puff_colour("petrol").a < ExhaustFx.puff_colour("diesel").a, "a petrol puff is fainter than a diesel's")
	t.near(ExhaustFx.haze_ratio(800.0, 800.0, 0.0), 1.0, 1e-6, "full haze at idle")
	t.near(ExhaustFx.haze_ratio(1700.0, 800.0, 0.0), 0.0, 1e-6, "no haze by twice idle")
	var fx := ExhaustFx.new()
	fx.fuel = "diesel"
	var fired := 0
	# idle, then the pedal floored: one puff
	for i in 60:
		fired += int(fx.gate(0.0, 800.0, DT))
	for i in 120:
		fired += int(fx.gate(1.0, 1400.0, DT))
	t.ok(fired == 1, "a hard throttle from idle fires one puff (%d)" % fired)
	# a slow squeeze (0.3 to 1 over a second) fires none
	fx.gate(0.0, 800.0, 3.0)
	var slow := 0
	for i in 60:
		slow += int(fx.gate(0.3 + 0.7 * i / 59.0, 1400.0, DT))
	t.ok(slow == 0, "a slow squeeze fires none (%d)" % slow)
	# high rpm never puffs; a petrol engine puffs too (a faint one, puff_colour)
	fx.gate(0.0, 3000.0, 3.0)
	t.ok(not fx.gate(1.0, 3000.0, DT), "no puff from high rpm")
	fx.fuel = "petrol"
	fx.gate(0.0, 800.0, 3.0)
	t.ok(fx.gate(1.0, 1400.0, DT), "a petrol engine gives its faint puff")
	fx.free()


func test_mix_tick_cost() -> void:
	var m := _mix()
	var n := 20000
	var t0 := Time.get_ticks_usec()
	for i in n:
		var rpm := 800.0 + fmod(float(i) * 7.0, 3600.0)
		m.step(rpm, 1.0 if (i / 600) % 2 == 0 else 0.0, i % 300 < 18, DT)
		m.level_db()
	var us := float(Time.get_ticks_usec() - t0) / n
	print("    engine mix tick: %.2f us" % us)
	t.less(us, 10.0, "the engine mix steps in %.2f us a tick (under 10; the audio script's budget is 20)" % us)

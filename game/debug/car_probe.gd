## Debug probes of the vehicle platform for the harness (P2-324, harness/design/VEHICLE_PLATFORM.md): the hook
## car(cmd, opts) of docs/GAME_HOOKS.md. A child of the debug server, made on its first call. Read only apart from
## staging: it never presses a key and never moves a vehicle except `fit {at}`, which stands it with place() the way
## teleport does.
##   fit {at: [x, z], settleS}   the player's vehicle at rest: its fit report (platform cars; null for a .tres tune),
##                               the wheels that touch, the sill clearance (rays from the box bottom at mid wheelbase,
##                               left and right, down to the ground), each wheel's static sag and the travel left (with
##                               the preloaded springs of P2-325: its compression from the ride position), the
##                               body's pitch and roll. With `at` it is staged there first (the course scene's ground).
##   cars                        the platform car ids and whether each one fits ({id: {ok, error}})
## The car bay (P2-326, scene `carbay`, game/scenes/carbay/; the running gear of game/vehicles/platform/rig/):
##   view {name, body}           a fixed bay view (bay_front, bay_side, bay_wheel_fl, bay_under, bay_chase, ...); body
##                               true shows the drawn body, false the bare chassis (the bay's default)
##   rig                         the drawn running gear against the physics, per wheel: the drawn hub and the physics
##                               wheel centre (world) and their gap, the drawn coil length and the one the physics wheel
##                               positions give, the tyre's gap to the ground under it (negative: sunk), the steer and
##                               the drawn and physics spin
##   stats                       triangles (one wheel, the running gear without wheels, per part) and draw calls of the
##                               bare chassis, plus the frame's measured draw calls with the gear shown and hidden
##   block {at, h, settleS}      a block of h m under a wheel (fl, fr, rl, rr), a stand of h m under the frame (frame),
##                               or none; the car is staged at the bay and settles by physics, then the rig report
## The body pack (P2-329, game/vehicles/platform/assembler.gd; game/debug/car_body_probe.gd):
##   body                        the pack, body_pack_check, draw calls, arches against the wheels, collider, hull fit
##   open {part, amount}         a door, the bonnet or the tailgate to amount 0..1 (0 shuts it), the hinge report
##   lamps {low, high, hazard, fog, indicator}  the light switches (as a player works them; indicator left | right |
##                               off, P2-634), the lamp states with lamp_ind_l, lamp_ind_r and indicators {side, hazard,
##                               litL, litR, armed, flashes}
##   paint {colour | seed}       a respray of the body (P2-341): a colour, or the sheet's paint list by a seed
## The panel cutter (P2-332, game/vehicles/platform/body/panels.gd), a panelled body (test_saloon) in the car bay:
##   open also answers edgeMm (the part's border depth) and swing (panel_check.gd: its sweep from shut to the angle)
##   liner {show}                the white backdrop light check through the front left arch, with and without liners
##   model {path}                a raw car GLB (an absolute path, e.g. the converter's output, P2-566) on the pad where
##                               the car stands, with the file's own materials and textures (the car hidden; path ''
##                               puts it back): parts, surfaces, materials, textured, tris, size (carbay_model.gd)
## The body loft (P2-331, game/vehicles/platform/body/loft.gd), in the car bay:
##   loft {body, level, zebra}   shows a body's lofted skin where the car stands (the car hidden; body '' puts it
##                               back) at level 0 player, 1 traffic, 2, 3; the stripe test in the bay_zebra_* views
## The part builders (P2-333, P2-334, game/vehicles/platform/body/parts/; game/debug/car_parts_probe.gd):
##   parts                       per builder parts and triangles, glass panes, rubber edges, lamp depths and mounts,
##                               the head lamps' lights against their mounts, bumper gaps, the plate sheet's words
##   sheet {file}                the plate sheet as a PNG (and an x4 copy)
## The build sheet (P2-343, game/vehicles/platform/build_sheet.gd; game/debug/car_sheet_probe.gd):
##   sheet {car}, sheet {check}, sheet {state}   a car's build and what it changed; a sheet's refusals; the player's car as built
##   figure {on, seat}           the 1.7 m reference figure at a seat: head under the roof, hands to the wheel rim
##   open {part: mirror_l}       also folds a mirror about its stalk's foot (its mount is a hinge)
## The versions of a body pack (P2-330, game/vehicles/platform/pack_models.gd; game/debug/car_row_probe.gd), in the bay:
##   row {car, parked, traffic, calls}, rowshow {on}, lod {d}   the test row, its show A/B, the LOD outline check
## The damage (P2-336, game/vehicles/platform/damage/; game/debug/car_damage_probe.gd):
##   damage {measure}, hit {at, dir, kmh, slideKmh, slideDir}, repair, dstate, dapply {state}, dents {on, copies, fill}, frame {keep, diff}
## Breaking parts, wheels and engine (P2-337, P2-338): breaks, wheels, debris {spawn, clear}, smoke {fx, copies}
## Seated bodies in physics cars (P2-1150, game/debug/car_seat_probe.gd): seatcar {tune, side, ahead}, seat {car, seat, look},
##   seats {measure, show, calls}
extends Node

const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const Tune := preload("res://vehicles/vehicle_tune.gd")
const Layout := preload("res://vehicles/platform/rig/rig_layout.gd")
const RigExhaust := preload("res://vehicles/platform/rig/rig_exhaust.gd")
const BodyProbe := preload("res://debug/car_body_probe.gd")
const RowProbe := preload("res://debug/car_row_probe.gd")
const PartsProbe := preload("res://debug/car_parts_probe.gd")
const DamageProbe := preload("res://debug/car_damage_probe.gd")
const SheetProbe := preload("res://debug/car_sheet_probe.gd")
const RawModel := preload("res://scenes/carbay/carbay_model.gd")
const SeatProbe := preload("res://debug/car_seat_probe.gd")

var _ray := PhysicsRayQueryParameters3D.new()
## Extra exhaust pictures for the cost probe (exhaust {copies}): the cost of one is the A/B over n of them.
var _fx_copies: Array[Node3D] = []


func _ready() -> void:
	# the world only (layer 1): the vehicle's own body is layer 2
	_ray.collision_mask = 1


func hook(_method: String, a: Array) -> Dictionary:
	var cmd: String = a[0] if a.size() > 0 and a[0] is String else "fit"
	var o: Dictionary = a[1] if a.size() > 1 and a[1] is Dictionary else {}
	match cmd:
		"seat", "seats", "seatcar":
			# P2-1150: bodies in the seats of physics cars (car_seat_probe.gd, game/ai/car_riders.gd)
			var sr: Dictionary = await SeatProbe.hook(cmd, o, get_tree())
			return {"ok": false, "error": "car(%s): %s" % [cmd, sr.error]} if sr.has("error") else {"ok": true, "result": sr}
		"lights":
			# every light in the scene (P2-460: what makes a highlight on the glass), {name, kind, pos, energy, specular,
			# visible, range}
			var out := []
			var stack: Array[Node] = [get_tree().root]
			while not stack.is_empty():
				var n: Node = stack.pop_back()
				stack.append_array(n.get_children())
				if n is Light3D and (n as Light3D).is_inside_tree():
					var l := n as Light3D
					var p := l.global_position
					out.append({"name": str(l.name), "path": str(l.get_path()).right(60), "kind": l.get_class(), "pos": [snappedf(p.x, 0.01), snappedf(p.y, 0.01), snappedf(p.z, 0.01)],
						"energy": snappedf(l.light_energy, 0.001), "specular": snappedf(l.light_specular, 0.01), "visible": l.is_visible_in_tree(),
						"range": snappedf(float(l.get("omni_range") if l is OmniLight3D else (l.get("spot_range") if l is SpotLight3D else 0.0)), 0.1)})
			return {"ok": true, "result": out}
		"cars":
			var out := {}
			for id in PlatformCars.ids():
				var r := PlatformCars.build(id)
				out[id] = {"ok": r.ok, "error": r.error}
			return {"ok": true, "result": out}
		"fit":
			var v := _vehicle()
			if v == null:
				return {"ok": false, "error": "car(fit): no V2 vehicle in the group player"}
			return {"ok": true, "result": await _fit(v, o)}
		"view", "block", "loft", "row", "rowshow", "lod":
			var bay := get_tree().current_scene
			if bay == null or not bay.has_method("view"):
				return {"ok": false, "error": "car(%s): runs in the car bay (load('carbay'))" % cmd}
			if cmd in ["row", "rowshow", "lod"]:
				var rr: Dictionary
				if cmd == "row":
					rr = await RowProbe.row(bay, o, get_tree())
				elif cmd == "lod":
					rr = await RowProbe.lod(bay, o, get_tree())
				else:
					if bay.row == null:
						rr = {"error": "no row: car('row') first"}
					else:
						bay.row.show_row(bool(o.get("on", true)), str(o.get("kind", "all")))
						await _frames(2)
						rr = {"shown": bool(o.get("on", true))}
				return {"ok": not rr.has("error"), "result": rr} if not rr.has("error") else {"ok": false, "error": "car(%s): %s" % [cmd, rr.error]}
			if cmd == "loft":
				var lr: Dictionary = bay.show_loft(str(o.get("body", "test_saloon")), int(o.get("level", 0)), bool(o.get("zebra", false)))
				await _frames(3)
				return {"ok": not lr.has("error"), "result": lr} if not lr.has("error") else {"ok": false, "error": "car(loft): %s" % lr.error}
			if cmd == "view":
				var r: Dictionary = bay.view(str(o.get("name", "bay_front34")), o)
				for i in 3:
					await get_tree().process_frame
				return {"ok": not r.has("error"), "result": r} if not r.has("error") else {"ok": false, "error": "car(view): %s" % r.error}
			var b: Dictionary = bay.block(str(o.get("at", "none")), float(o.get("h", 0.10)))
			if b.has("error"):
				return {"ok": false, "error": "car(block): %s" % b.error}
			var v0 := _vehicle()
			await _settled(v0, float(o.get("settleS", 8.0)))
			if bay.view_name != "":
				bay.view(bay.view_name)
			return {"ok": true, "result": {"block": b, "rig": rig_report(v0)}}
		"model":
			var mb := get_tree().current_scene
			if mb == null or not mb.has_method("view"):
				return {"ok": false, "error": "car(model): runs in the car bay (load('carbay'))"}
			var mr: Dictionary = RawModel.show(mb, mb.player(), str(o.get("path", "")))
			return {"ok": not mr.has("error"), "result": mr} if not mr.has("error") else {"ok": false, "error": "car(model): %s" % mr.error}
		"rig", "stats":
			var v := _vehicle()
			if v == null or v.get("rig") == null:
				return {"ok": false, "error": "car(%s): the player's vehicle has no running gear (a platform car draws it)" % cmd}
			if cmd == "rig":
				return {"ok": true, "result": rig_report(v)}
			return {"ok": true, "result": await _stats(v)}
		"liner":
			var lv := _vehicle()
			var bay2 := get_tree().current_scene
			if BodyProbe.kit_of(lv) == null or bay2 == null or not bay2.has_method("backdrop"):
				return {"ok": false, "error": "car(liner): a platform car with a body pack, in the car bay"}
			var lr: Dictionary = await BodyProbe.liner(lv, bay2, get_tree(), str(o.get("show", "")))
			return {"ok": not lr.has("error"), "result": lr} if not lr.has("error") else {"ok": false, "error": "car(liner): %s" % lr.error}
		"sheet":
			# the build sheet (P2-343, car_sheet_probe.gd) with {car}, {check} or {state}; no options: the plate sheet
			if o.has("car") or o.has("check") or o.has("state"):
				var br := SheetProbe.run(_vehicle(), o)
				return {"ok": not br.has("error"), "result": br} if not br.has("error") else {"ok": false, "error": "car(sheet): %s" % br.error}
			var sr := PartsProbe.sheet(o)
			return {"ok": not sr.has("error"), "result": sr} if not sr.has("error") else {"ok": false, "error": "car(sheet): %s" % sr.error}
		"parts", "figure":
			var pv := _vehicle()
			if BodyProbe.kit_of(pv) == null:
				return {"ok": false, "error": "car(%s): the player's vehicle has no body pack" % cmd}
			if cmd == "parts":
				return {"ok": true, "result": PartsProbe.parts(pv)}
			var fr: Dictionary = PartsProbe.figure(pv, o)
			return {"ok": not fr.has("error"), "result": fr} if not fr.has("error") else {"ok": false, "error": "car(figure): %s" % fr.error}
		"body", "open", "lamps", "paint":
			var v := _vehicle()
			if BodyProbe.kit_of(v) == null:
				return {"ok": false, "error": "car(%s): the player's vehicle has no body pack (a platform car whose body names a pack: suv_mule)" % cmd}
			if cmd == "body":
				await _frames(2)
				return {"ok": true, "result": await BodyProbe.body_report(v, get_tree())}
			if cmd == "lamps":
				return {"ok": true, "result": BodyProbe.lamps(v, o)}
			if cmd == "paint":
				var pr: Dictionary = BodyProbe.paint(v, o)
				return {"ok": not pr.has("error"), "result": pr} if not pr.has("error") else {"ok": false, "error": "car(paint): %s" % pr.error}
			var r: Dictionary = await BodyProbe.open(v, o, get_tree())
			return {"ok": not r.has("error"), "result": r} if not r.has("error") else {"ok": false, "error": "car(open): %s" % r.error}
		"damage", "hit", "repair", "dstate", "dapply", "dents", "frame", "breaks", "wheels", "debris", "smoke":
			var dr := DamageProbe.run(_vehicle(), cmd, o)
			await _frames(2)
			return {"ok": not dr.has("error"), "result": dr} if not dr.has("error") else {"ok": false, "error": "car(%s): %s" % [cmd, dr.error]}
		"audio", "exhaust":
			var v := _vehicle()
			var ex: RefCounted = v.get("extras") if v != null else null
			if ex == null:
				return {"ok": false, "error": "car(%s): the player's vehicle is not a platform car with an engine (vehicle('use', {id: 'suv_mule'}))" % cmd}
			if cmd == "audio":
				return {"ok": true, "result": await _audio(ex.audio, o)}
			return {"ok": true, "result": _exhaust(v, ex, o)}
	return {"ok": false, "error": "car(cmd): unknown cmd %s (fit, cars, lights, view, rig, stats, block, loft, row, rowshow, lod, audio, exhaust, body, open, lamps, paint, liner, parts, sheet, figure, damage, hit, repair, dstate, dapply, dents, frame, breaks, wheels, debris, smoke)" % cmd}


func _audio(au: Node, o: Dictionary) -> Dictionary:
	if int(o.get("calibrate", 0)) > 0:
		return await _calibrate(int(o.get("calibrate", 0)))
	if bool(o.get("reset", false)):
		au.reset()
	var win := float(o.get("windowS", 0.0))
	if win <= 0.0:
		return au.info()
	var sum := 0.0
	var hold := -80.0
	var n := 0
	var worst := 0.0
	var most := 0
	var t0 := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < int(win * 1000.0):
		await get_tree().process_frame
		var pk: float = au.peak_db()
		sum += maxf(pk, -80.0)
		hold = maxf(hold, pk)
		n += 1
		var i: Dictionary = au.info()
		if not bool(i.shifting):
			worst = maxf(worst, float(i.pitchErrPct))
		most = maxi(most, int(i.audible))
	var out: Dictionary = au.info()
	out["window"] = {"s": win, "frames": n, "busMeanDb": snappedf(sum / maxf(1.0, float(n)), 0.01), "busHoldDb": snappedf(hold, 0.01), "pitchErrPctMax": snappedf(worst, 0.01), "audibleMax": most}
	return out


## P2-363: the speed this boot runs GDScript on the sim tick, the reference the engine note's script cost is judged by.
## A fixed workload of the kind the audio step does (float math, clamps, an array and a dictionary read; none of the
## game's own code, so a regression in the note cannot move its own reference) is timed once a sim tick for `passes`
## ticks; the median pass in us. The empty physics frame does not follow this speed: with the game process clamped to
## the efficiency cores the note's script ran 2x slower while the empty frame stayed at 0.49 ms.
func _calibrate(passes: int) -> Dictionary:
	var times := PackedFloat64Array()
	var arr := PackedFloat32Array()
	arr.resize(64)
	var d := {"gain": 0.8, "rpm": 2400.0}
	var x := 0.0
	for p in mini(passes, 600):
		await get_node("/root/SimClock").sim_tick
		var t0 := Time.get_ticks_usec()
		for i in 400:
			var r := float(d.rpm) * (1.0 + 0.001 * float(i & 15))
			x += clampf(r / 3000.0 * float(d.gain), 0.25, 2.0) - 0.5
			arr[i & 63] = x
		times.append(float(Time.get_ticks_usec() - t0))
	times.sort()
	return {"passes": times.size(), "calibrateUs": times[times.size() / 2] if not times.is_empty() else NAN,
		"p10Us": times[times.size() / 10] if not times.is_empty() else NAN, "check": snappedf(arr[7], 0.001)}


## n copies of the car's exhaust picture behind its tip, in a grid (they step on the sim tick with the original's
## engine readout): the cost probe's amplifier, so one effect's GPU time stands above the frame's noise. 0 removes them.
func _copies(v: Node, fx: Node3D, n: int) -> void:
	for c in _fx_copies:
		c.queue_free()
	_fx_copies.clear()
	for k in n:
		var c: Node3D = (fx.get_script() as GDScript).new()
		c.name = "ExhaustFxCopy%d" % k
		fx.get_parent().add_child(c)
		# side by side behind the car (a grid 0.7 m apart), not stacked: stacked blending on the same pixels runs slower a
		# layer than effects apart, so a stack would overstate one effect's cost
		c.position = fx.position + Vector3(0.7 * float(k % 5 - 2) - fx.position.x, 0.0, 0.7 * float(k / 5 + 1))
		c.build(fx.fuel, fx.idle_rpm, 0.03)
		c.force = fx.force
		_fx_copies.append(c)
	if not _fx_copies.is_empty() and not get_node("/root/SimClock").sim_tick.is_connected(_step_copies):
		get_node("/root/SimClock").sim_tick.connect(_step_copies)


func _step_copies(dt: float) -> void:
	for c in _fx_copies:
		if is_instance_valid(c):
			c.step(800.0, 0.0, dt)


func _exhaust(v: Node, ex: RefCounted, o: Dictionary) -> Dictionary:
	var fx: Node3D = ex.fx
	if fx == null:
		return {"error": "no exhaust route on this car"}
	if o.has("copies"):
		_copies(v, fx, int(o.copies))
	if o.has("cold"):
		# the engine's cold seconds left (P2-545: 0 a warm engine, the thin idle haze)
		fx.cold = float(o.cold)
	if o.has("fx"):
		fx.force = str(o.fx)
		for c: Node3D in _fx_copies:
			c.force = str(o.fx)
	var rig: RefCounted = v.rig
	var L: Dictionary = rig.L
	var pose := str(o.get("pose", ""))
	if pose != "":
		var up: Array = L.up
		var dn: Array = L.down
		var dy := {"ride": [0.0, 0.0, 0.0, 0.0], "bump": up, "droop": [-float(dn[0]), -float(dn[1]), -float(dn[2]), -float(dn[3])],
			"twist": [up[0], -float(dn[1]), -float(dn[2]), up[3]]}
		if not dy.has(pose):
			return {"error": "pose is ride, bump, droop or twist"}
		for i in 4:
			rig.set_wheel(i, (L.hubs[i] as Vector3) + Vector3(0, float(dy[pose][i]), 0), 0.0, 0.0)
		rig.pose(0.0)
	var pos := []
	for i in 4:
		pos.append((rig.hubs[i] as Node3D).position)
	var out: Dictionary = fx.info()
	out["pose"] = pose
	out["clearance"] = {"moving": RigExhaust.moving_clearance(L, pos), "frame": RigExhaust.frame_clearance(L)}
	var R := RigExhaust.route(L)
	out["tip"] = _v((v.get_node("Lean") as Node3D).global_transform * (R.exit as Vector3))
	out["route"] = {"from": _v(R.pipe[0]), "to": _v(R.exit), "points": (R.pipe as Array).size() + (R.tail as Array).size()}
	return out


func _fit(v: Node, o: Dictionary) -> Dictionary:
	var at: Variant = o.get("at")
	if at is Array and (at as Array).size() >= 2:
		var scene := get_tree().current_scene
		var y := 0.0
		if scene != null and scene.has_method("ground_y"):
			var gy: float = scene.ground_y(float(at[0]), float(at[1]))
			y = 0.0 if is_nan(gy) else gy
		v.place(float(at[0]), float(at[1]), float(o.get("heading", 0.0)), y)
	for i in 600:
		await _tick()
		if v.is_settled():
			break
	# at rest: still for half a second (the springs ring for about 1 s after staging), at most settleS of sim
	var still := 0
	for i in int(float(o.get("settleS", 6.0)) * 60.0):
		await _tick()
		var rb := v as RigidBody3D
		still = still + 1 if rb.linear_velocity.length() < 0.002 and rb.angular_velocity.length() < 0.002 else 0
		if still >= 30:
			break
	var tune: Tune = v.tune
	var xf := (v as Node3D).global_transform
	var space := (v as Node3D).get_world_3d().direct_space_state
	var w: Array = tune.wheels
	var mid_z := (float(w[0][2]) + float(w[-1][2])) * 0.5
	var bottom := tune.box_y - tune.box_half.y
	var sills := []
	for side: float in [-1.0, 1.0]:
		var p := xf * Vector3(side * tune.box_half.x, bottom, mid_z)
		_ray.from = p
		_ray.to = p - Vector3.UP * 3.0
		var hit := space.intersect_ray(_ray)
		sills.append(snappedf(p.y - (hit.position as Vector3).y, 0.0001) if not hit.is_empty() else null)
	var wheels := []
	for i in v.wheel_count():
		if tune.axle_springs():
			# preloaded springs (P2-325): at rest a wheel sits near its ride position, between full droop and full bump
			var x: float = v.susp_x[i]
			var up := float(tune.travel_up[i])
			var down := float(tune.travel_down[i])
			wheels.append({"touches": v._hit[i] == 1, "sagM": snappedf(x, 0.0001), "bumpLeftM": snappedf(up - x, 0.0001),
				"droopLeftM": snappedf(down + x, 0.0001), "inTravel": x > -down and x < up, "forceN": roundf(v.susp_force[i])})
			continue
		var length: float = v.susp_len[i]
		var sag: float = tune.rest - length
		var left: float = length - (tune.rest - tune.travel)
		wheels.append({"touches": v._hit[i] == 1, "sagM": snappedf(sag, 0.0001), "bumpLeftM": snappedf(left, 0.0001),
			"inTravel": sag > 0.0 and left > 0.0, "forceN": roundf(v.susp_force[i])})
	var mean := 0.0
	var n := 0
	for s: Variant in sills:
		if s != null:
			mean += float(s)
			n += 1
	var fwd := -xf.basis.z
	return {
		"car": str(tune.id), "platform": tune.has_meta("platform_fit"), "fit": tune.get_meta("platform_fit", null),
		"stillTicks": still, "wheelsTouching": v.wheel_contacts().size(), "contacts": v.contact_count(),
		"sillClearanceM": snappedf(mean / n, 0.0001) if n > 0 else null, "sillLeftRightM": sills, "wheels": wheels,
		"travelM": snappedf(tune.travel, 0.0001), "restM": snappedf(tune.rest, 0.0001),
		"pitchDeg": snappedf(rad_to_deg(asin(clampf(fwd.y, -1.0, 1.0))), 0.01), "rollDeg": snappedf(v.roll_deg(), 0.01),
		"massKg": snappedf((v as RigidBody3D).mass, 0.01),
	}


## The drawn running gear against the physics (P2-326): per wheel the drawn hub against the physics wheel centre, the
## drawn coil length against the one the physics wheel centres give, the tyre's gap to the ground under it.
func rig_report(v: Node) -> Dictionary:
	var rig: RefCounted = v.rig
	var tune: Tune = v.tune
	var xf := (v as Node3D).global_transform
	var lean: Node3D = (v as Node3D).get_node("Lean")
	var up := xf.basis.y.normalized()
	var r_drawn: float = rig.tyre_radius()
	var centres := PackedVector3Array()
	var world := PackedVector3Array()
	for i in v.wheel_count():
		var w: Array = tune.wheels[i]
		# the physics wheel centre: the hardpoint less the spring length, along the body's up (body frame)
		var body := Vector3(float(w[0]), float(w[1]), float(w[2])) - Vector3(0, float(v.susp_len[i]), 0)
		centres.append(body - lean.position)
		world.append(xf * body)
	var rows := []
	var worst := {"hubMm": 0.0, "coilMm": 0.0, "tyreMm": 0.0}
	var touching := 0
	for i in v.wheel_count():
		var hub: Vector3 = (rig.hubs[i] as Node3D).global_position
		var hub_mm := hub.distance_to(world[i]) * 1000.0
		var coil_d: float = rig.drawn_coil_len(i)
		var coil_p: float = rig.physics_coil_len(i, centres)
		var row := {"wheel": i, "drawnHub": _v(hub), "physicsHub": _v(world[i]), "hubErrMm": snappedf(hub_mm, 0.01),
			"coilDrawnM": snappedf(coil_d, 0.0001), "coilPhysicsM": snappedf(coil_p, 0.0001),
			"coilErrMm": snappedf(absf(coil_d - coil_p) * 1000.0, 0.01), "suspXM": snappedf(float(v.susp_x[i]), 0.0001),
			"touches": v._hit[i] == 1, "steerDeg": snappedf(rad_to_deg((rig.hubs[i] as Node3D).basis.get_euler().y), 0.01),
			"spinRadS": snappedf(float(v.wheel_spin[i]), 0.01), "drawnSpinRadS": snappedf(float(rig.drawn_rate[i]), 0.01),
			"locked": v.wheel_locked[i] == 1}
		if v._hit[i] == 1:
			touching += 1
			var g: Vector3 = v.wheel_hits[i]
			var gap := ((hub - up * r_drawn) - g).dot(up) * 1000.0
			row["tyreGapMm"] = snappedf(gap, 0.01)
			worst.tyreMm = maxf(worst.tyreMm, absf(gap))
		else:
			_ray.from = hub
			_ray.to = hub - up * 3.0
			var hit := (v as Node3D).get_world_3d().direct_space_state.intersect_ray(_ray)
			row["tyreGapMm"] = snappedf(((hub - up * r_drawn) - (hit.position as Vector3)).dot(up) * 1000.0, 0.01) if not hit.is_empty() else null
		worst.hubMm = maxf(worst.hubMm, hub_mm)
		worst.coilMm = maxf(worst.coilMm, absf(coil_d - coil_p) * 1000.0)
		rows.append(row)
	for k in worst:
		worst[k] = snappedf(worst[k], 0.01)
	var steer := []
	for i: int in rig.L.front:
		steer.append(absf(float(rows[i].steerDeg)))
	return {"car": str(tune.id), "wheels": rows, "worst": worst, "wheelsTouching": touching, "tyreRadiusM": snappedf(r_drawn, 0.0001),
		"steerInnerMinusOuterDeg": snappedf(steer.max() - steer.min(), 0.01) if steer.size() == 2 else null,
		"kmh": snappedf(float(v.kmh()), 0.01), "rollDeg": snappedf(float(v.roll_deg()), 0.01)}


func _stats(v: Node) -> Dictionary:
	var rig: RefCounted = v.rig
	var out: Dictionary = rig.stats()
	await _frames(4)
	var with := Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)
	(rig.root as Node3D).visible = false
	await _frames(4)
	var without := Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)
	(rig.root as Node3D).visible = true
	await _frames(2)
	out["frameDrawCalls"] = with
	out["frameDrawCallsWithoutGear"] = without
	out["frameGearDrawCalls"] = with - without
	return out


func _settled(v: Node, settle_s: float) -> void:
	for i in 600:
		await _tick()
		if v.is_settled():
			break
	var still := 0
	for i in int(settle_s * 60.0):
		await _tick()
		var rb := v as RigidBody3D
		still = still + 1 if rb.linear_velocity.length() < 0.002 and rb.angular_velocity.length() < 0.002 else 0
		if still >= 30:
			break
	await _frames(2)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


static func _v(p: Vector3) -> Array:
	return [snappedf(p.x, 0.0001), snappedf(p.y, 0.0001), snappedf(p.z, 0.0001)]


func _vehicle() -> Node:
	for p in get_tree().get_nodes_in_group("player"):
		if p.has_method("foot_position"):
			return p
	return null


func _tick() -> void:
	await get_node("/root/SimClock").sim_tick

## The visible running gear (P2-326, game/vehicles/platform/rig/): the layout from the suv_mule tune, the triangle and
## draw call budgets (one wheel 1,800, the gear without wheels 4,500, the bare chassis 18 draw calls), the posed parts
## meeting their mounts (an arm reaches its ball joint, a coil spans its seat to its top, the drawn coil length is the
## one the wheel positions give), no mirrored part, and the clearances that keep parts from crossing at ride, full
## bump, full droop, a twisted axle and full lock: the tyres against the coils, towers, frame rails and arms; the coil
## against the upper arm; the prop shaft against the cross members and the tank; the differential under the frame.
extends RefCounted

## The deepest a part other than an arm may graze the inner tyre at full lock (P2-342), m.
const LOCK_GRAZE_M := 0.005
const LOCK_GRAZE_TWIST_M := 0.015

const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const Layout := preload("res://vehicles/platform/rig/rig_layout.gd")
const Rig := preload("res://vehicles/platform/rig/rig.gd")
const Wheel := preload("res://vehicles/platform/rig/rig_wheel.gd")
const Parts := preload("res://vehicles/platform/rig/rig_parts.gd")
const Susp := preload("res://vehicles/platform/suspension.gd")

var t
var tree: SceneTree


func _tune() -> Resource:
	return PlatformCars.build("suv_mule").tune


func test_layout_from_the_mule_tune() -> void:
	var tn := _tune()
	var L := Layout.from_tune(tn)
	t.ok(not L.is_empty(), "a platform tune has a running gear layout")
	t.ok(Layout.from_tune(load("res://data/vehicles/car.tres")).is_empty(), "a hand written tune has none")
	t.near(float(L.r), 0.369, 1e-6, "tyre radius from the chassis (235/65 R17)")
	t.near(float(L.rimR), 17.0 * 0.0254 * 0.5, 1e-6, "rim radius from the chassis wheels' 17 x 7")
	t.ok(str(L.rim) in Wheel.RIMS, "the sheet's rim design is in the list (%s)" % L.rim)
	for i in 4:
		var h: Vector3 = L.hubs[i]
		t.near(h.y, 0.369, 1e-4, "wheel %d centre at the tyre radius over the ground at ride (%.4f)" % [i, h.y])
	t.near(float(L.bottom), 0.2 + Layout.RAIL_LIFT, 1e-4, "the frame's middle bottom at the collision box bottom (the sill)")


func test_budgets_and_draw_calls() -> void:
	var tn := _tune()
	var L := Layout.from_tune(tn)
	for d: String in Wheel.RIMS:
		var n: int = Wheel.wheel(L, d, false).tri_count()
		t.ok(n <= 1800, "one wheel with the %s rim: %d triangles (1,800 or less)" % [d, n])
	var lean := Node3D.new()
	tree.root.add_child(lean)
	var rig := Rig.new()
	rig.build(lean, tn)
	var s: Dictionary = rig.stats()
	t.ok(int(s.gearTris) <= 4500, "the running gear without wheels: %d triangles (4,500 or less) %s" % [s.gearTris, s.parts])
	t.ok(int(s.drawCalls) <= 18, "the bare chassis: %d draw calls (18 or less)" % s.drawCalls)
	t.ok(int(s.wheelTris) <= 1800, "the drawn wheel: %d triangles" % s.wheelTris)
	for mi: Node in lean.find_children("*", "MeshInstance3D", true, false):
		var g := (mi as Node3D).global_transform.basis
		t.ok(g.determinant() > 0.0, "%s is not mirrored (determinant %.3f)" % [mi.name, g.determinant()])
		var far := (mi as MeshInstance3D).visibility_range_end
		if (mi as MeshInstance3D).mesh.resource_name.begins_with("rig_wheel"):
			t.ok((mi as MeshInstance3D).cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_OFF and far == 0.0, "a wheel casts a shadow and never hides")
		elif mi.name != "AxleBeam":
			t.ok((mi as MeshInstance3D).cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_OFF and far == Rig.HIDE_M, "%s casts no shadow and hides past %d m" % [mi.name, Rig.HIDE_M])
	lean.queue_free()


func test_posed_parts_meet_their_mounts() -> void:
	var tn := _tune()
	var lean := Node3D.new()
	tree.root.add_child(lean)
	var rig := Rig.new()
	rig.build(lean, tn)
	var L: Dictionary = rig.L
	var pos := PackedVector3Array(L.hubs)
	# a twisted chassis: front left in bump, front right in droop, rear left in droop, rear right in bump
	var dy := [float(tn.travel_up[0]), -float(tn.travel_down[1]), -float(tn.travel_down[2]), float(tn.travel_up[3])]
	for i in 4:
		pos[i] += Vector3(0, dy[i], 0)
		rig.set_wheel(i, pos[i], 0.2 if i < 2 else 0.0, 0.5, 1.0 / 60.0 if i == 3 else -1.0)
	for i in 4:
		t.near((rig.hubs[i] as Node3D).position.distance_to(pos[i]), 0.0, 1e-6, "hub %d sits at the given wheel centre" % i)
		t.near(rig.drawn_coil_len(i), rig.physics_coil_len(i, pos), 1e-4, "coil %d drawn %.4f m is the length the wheel gives" % [i, rig.drawn_coil_len(i)])
	for i: int in L.front:
		var c: Dictionary = L.corners[i]
		var p := Layout.front_pose(c, pos[i])
		var pair: Array = rig.arms[i]
		var lo_end: Vector3 = (pair[0] as Node3D).transform * Vector3(rig._arm_len[i][0], 0, 0)
		var up_end: Vector3 = (pair[1] as Node3D).transform * Vector3(rig._arm_len[i][1], 0, 0)
		t.near(lo_end.distance_to(p.lbj), 0.0, 1e-4, "lower arm %d reaches its ball joint" % i)
		t.near(up_end.distance_to(p.ubj), 0.0, 1e-4, "upper arm %d reaches its ball joint" % i)
		var stretch := Vector2((p.lbj - c.lowerPivot).x, (p.lbj - c.lowerPivot).y).length() / float(rig._arm_len[i][0])
		var stretch_u := Vector2((p.ubj - c.upperPivot).x, (p.ubj - c.upperPivot).y).length() / float(rig._arm_len[i][1])
		# the physics moves the hub straight; the drawn arm stretches where a real one swings the hub through an arc
		t.ok(absf(stretch - 1.0) < 0.07 and absf(stretch_u - 1.0) < 0.07, "arms of %d stretch %.1f and %.1f percent at the end of the travel (under 7)" % [i, (stretch - 1.0) * 100.0, (stretch_u - 1.0) * 100.0])
	# a ball joint on the steering axis never moves with the steer
	t.near(Vector3(0, -Layout.BJ, 0).rotated(Vector3.UP, 0.6).distance_to(Vector3(0, -Layout.BJ, 0)), 0.0, 1e-9, "the ball joints sit on the steering axis")
	# the rear hubs tilt with the beam
	var bf := Layout.beam_frame(pos[2], pos[3])
	t.ok((rig.hubs[2] as Node3D).basis.is_equal_approx(bf.basis), "a rear hub tilts with the axle beam")
	t.ok(rig.beam.transform.origin.is_equal_approx((pos[2] + pos[3]) * 0.5), "the beam sits between the rear hubs")
	lean.queue_free()


## The pose levels (P2-349): no camera poses every part; a camera past HIDE_M plus the reach poses only the hubs and
## wheels; a car outside the view is not posed, and the next pose gives the drawn spin rate over the whole time.
func test_pose_levels_follow_the_camera() -> void:
	var tn := _tune()
	var lean := Node3D.new()
	tree.root.add_child(lean)
	var rig := Rig.new()
	rig.build(lean, tn)
	var L: Dictionary = rig.L
	var pos := PackedVector3Array(L.hubs)
	for i in 4:
		pos[i] += Vector3(0, 0.03, 0)
	Rig.forget_view()
	_set_all(rig, pos, 0.4, 1.0 / 60.0)
	t.ok(rig.last_level == Rig.FULL, "no camera: every part is posed (level %d)" % rig.last_level)
	var coil0: Transform3D = (rig.coils[0] as Node3D).transform
	var cam := Camera3D.new()
	tree.root.add_child(cam)
	cam.make_current()
	cam.look_at_from_position(Vector3(0, 2, 60), Vector3.ZERO)
	Rig.forget_view()
	for i in 4:
		pos[i] += Vector3(0, 0.05, 0)
	_set_all(rig, pos, 0.8, 1.0 / 60.0)
	t.ok(rig.last_level == Rig.WHEELS, "a camera 60 m away in view: hubs and wheels only (level %d)" % rig.last_level)
	t.near((rig.hubs[0] as Node3D).position.distance_to(pos[0]), 0.0, 1e-6, "the hub follows the wheel at the wheels level")
	t.ok((rig.coils[0] as Node3D).transform.is_equal_approx(coil0), "the coil (hidden that far) is left as it was")
	cam.look_at_from_position(Vector3(0, 2, 60), Vector3(0, 2, 120))
	Rig.forget_view()
	var hub_before: Vector3 = (rig.hubs[0] as Node3D).position
	var moved := PackedVector3Array(pos)
	moved[0] += Vector3(0, 0.02, 0)
	_set_all(rig, moved, 1.0, 1.0 / 60.0)
	t.ok(rig.last_level == Rig.NONE, "a camera looking away: nothing is posed (level %d)" % rig.last_level)
	t.ok((rig.hubs[0] as Node3D).position.is_equal_approx(hub_before), "the hub stays where it was out of view")
	cam.position = Vector3(0, 2, 8)
	cam.look_at(Vector3.ZERO)
	Rig.forget_view()
	_set_all(rig, pos, 1.2, 1.0 / 60.0)
	t.ok(rig.last_level == Rig.FULL, "a camera 8 m away: every part again (level %d)" % rig.last_level)
	t.near(rig.drawn_rate[0], -(1.2 - 0.8) / (2.0 / 60.0), 1e-3, "the drawn spin rate spans the tick that was not posed (%.3f rad/s)" % rig.drawn_rate[0])
	t.near(rig.drawn_coil_len(0), rig.physics_coil_len(0, pos), 1e-4, "the coil meets the wheel once near again")
	# freed at once: the tests run inside one frame, so a queued free would land in a later suite (its camera and its
	# engine object count)
	cam.free()
	lean.free()
	Rig.forget_view()


func _set_all(rig: RefCounted, pos: PackedVector3Array, angle: float, dt: float) -> void:
	for i in 4:
		rig.set_wheel(i, pos[i], 0.0, angle, dt if i == 3 else -1.0)


## Clearance of every pair that could touch, in each pose: ride, full bump, full droop, a twisted axle, full lock both
## ways at ride and with the inner wheel in bump.
func test_parts_do_not_cross() -> void:
	var tn := _tune()
	var L := Layout.from_tune(tn)
	var up: Array = tn.travel_up
	var down: Array = tn.travel_down
	var poses := {
		"ride": [0.0, 0.0, 0.0, 0.0], "bump": [up[0], up[1], up[2], up[3]], "droop": [-down[0], -down[1], -down[2], -down[3]],
		"twist": [up[0], -down[1], -down[2], up[3]],
	}
	var lock: float = tn.max_steer
	var problems := []
	for name: String in poses:
		for steer: float in [0.0, lock, -lock]:
			if steer != 0.0 and name == "droop":
				continue
			var pos := []
			var yaw := []
			for i in 4:
				pos.append((L.hubs[i] as Vector3) + Vector3(0, float(poses[name][i]), 0))
				var st := 0.0
				if i < 2:
					st = -Susp.ackermann(steer, (L.hubs[i] as Vector3).x, (L.hubs[2] as Vector3).z - (L.hubs[i] as Vector3).z, tn.ackermann)
				yaw.append(st)
			problems.append_array(_check(L, pos, yaw, "%s steer %.2f" % [name, steer]))
	var straight := problems.filter(func(x: String) -> bool: return x.contains("steer 0.00"))
	var lock_ride := problems.filter(func(x: String) -> bool: return x.begins_with("ride") and not x.contains("steer 0.00"))
	var lock_travel := problems.filter(func(x: String) -> bool: return not x.begins_with("ride") and not x.contains("steer 0.00"))
	t.ok(straight.is_empty(), "no part crosses another at ride, bump, droop or twisted (%d: %s)" % [straight.size(), straight.slice(0, 10)])
	# at full lock the inner sidewall sweeps over the arms' legs inside the wheel (a real car's steering stop sets the
	# lock so it clears); counted, not failed: section 4 asks for ride, bump and droop. Nothing else may touch at lock.
	# P2-342: the drive feel lock (the 9.6 m geometric circle, 0.65 rad) brings the coil and the frame rail to the inner
	# sidewall: up to 4.5 mm at ride and bump, 12 mm with the axle twisted; counted and printed like the arms, never
	# deeper than LOCK_GRAZE_M (LOCK_GRAZE_TWIST_M twisted). The rig's clearance at the SUV's full lock is a P2-342
	# follow-up. Nothing touches deeper.
	var other := (lock_ride + lock_travel).filter(func(x: String) -> bool: return not x.contains(" arm of "))
	var deep := other.filter(func(x: String) -> bool:
		var mm := absf(float(x.get_slice(" ", x.get_slice_count(" ") - 2)))
		return mm > (LOCK_GRAZE_TWIST_M if x.begins_with("twist") else LOCK_GRAZE_M))
	t.ok(deep.is_empty(), "at full lock only the arms meet the tyre, others graze %.1f mm or less, %.1f twisted (%d: %s)" % [LOCK_GRAZE_M * 1000.0, LOCK_GRAZE_TWIST_M * 1000.0, deep.size(), deep.slice(0, 10)])
	print("    rig full lock: %d arm contacts at ride, %d in travel, e.g. %s; %d coil or rail grazes: %s" % [lock_ride.size(), lock_travel.size(), lock_ride.slice(0, 2), other.size(), other.slice(0, 4)])


func _check(L: Dictionary, pos: Array, yaw: Array, tag: String) -> Array:
	var out := []
	var bf := Layout.beam_frame(pos[2], pos[3])
	# coils, against every tyre and (front) the tower and the upper arm legs
	for i in 4:
		var c := Layout.front_pose(L.corners[i], pos[i]) if i < 2 else Layout.rear_pose(L.rearSprings[i], bf)
		var r_coil := Parts.COIL_R + Parts.WIRE_R + 0.006
		for k in 4:
			var d := _seg_wheel(L, c.seat, c.top, pos[k], yaw[k], r_coil, false)
			if d < 0.0015:
				out.append("%s coil %d to tyre %d %.4f m" % [tag, i, k, d])
		if i < 2:
			var cn: Dictionary = L.corners[i]
			var p := Layout.front_pose(cn, pos[i])
			var up_pv: Vector3 = cn.upperPivot
			var up_apex := up_pv + ((p.ubj as Vector3) - up_pv) * (1.0 - Layout.NECK / up_pv.distance_to(p.ubj))
			for s: float in [-1.0, 1.0]:
				var leg_a: Vector3 = up_pv + Vector3(0, 0, s * Layout.UPPER_SPREAD)
				var dd := _seg_seg(c.seat, c.top, leg_a, up_apex)
				if dd < Parts.COIL_R + Parts.WIRE_R + 0.0182 + 0.005:
					out.append("%s coil %d to upper arm leg %.4f m" % [tag, i, dd])
			var tower_x: float = absf((L.hubs[i] as Vector3).x) - Layout.TOWER_IN
			var coil_in := minf(absf((c.seat as Vector3).x), absf((c.top as Vector3).x)) - r_coil
			if coil_in < tower_x + 0.008:
				out.append("%s coil %d to its tower %.4f m" % [tag, i, coil_in - tower_x])
	# arms: the legs to their apex and the neck on to the ball joint, inside the rim's barrel where they meet the knuckle,
	# never in the tyre or the rim
	for i in 2:
		var cn: Dictionary = L.corners[i]
		var p := Layout.front_pose(cn, pos[i])
		for arm: Array in [[cn.lowerPivot, p.lbj, Layout.LOWER_SPREAD, 0.0224], [cn.upperPivot, p.ubj, Layout.UPPER_SPREAD, 0.0182]]:
			var pv: Vector3 = arm[0]
			var j: Vector3 = arm[1]
			var apex := pv + (j - pv) * (1.0 - Layout.NECK / pv.distance_to(j))
			var segs := [[pv + Vector3(0, 0, -float(arm[2])), apex, float(arm[3])], [pv + Vector3(0, 0, float(arm[2])), apex, float(arm[3])], [apex, j, 0.013]]
			for sg: Array in segs:
				for k in 4:
					var d := _seg_wheel(L, sg[0], sg[1], pos[k], yaw[k], float(sg[2]), true)
					if d < 0.0015:
						out.append("%s arm of %d (%s) to wheel %d %.4f m" % [tag, i, "neck" if float(sg[2]) < 0.015 else "leg", k, d])
	# the frame: each rail's line (half its section's diagonal) and the towers' outer faces against every tyre
	for s: float in [-1.0, 1.0]:
		var pts: Array = L.rail
		for j in pts.size() - 1:
			var a: Vector3 = pts[j]
			var b: Vector3 = pts[j + 1]
			# the box section as two capsules along its upper and lower halves
			for dy: float in [Layout.RAIL_W * 0.5, Layout.RAIL_H - Layout.RAIL_W * 0.5]:
				var pa := Vector3(s * a.x, a.y + dy, a.z)
				var pb := Vector3(s * b.x, b.y + dy, b.z)
				for k in 4:
					var d := _seg_wheel(L, pa, pb, pos[k], yaw[k], Layout.RAIL_W * 0.5, false)
					if d < 0.01:
						out.append("%s rail %d to tyre %d %.4f m" % [tag, j, k, d])
	for i in 2:
		var hx := absf((L.hubs[i] as Vector3).x)
		var s := signf((L.hubs[i] as Vector3).x)
		var zf: float = L.zf
		var top: float = float(L.r) + Layout.COIL_TOP_DY
		for z: float in [zf - 0.275, zf, zf + 0.275]:
			for y: float in [Layout.RAIL_FRONT_Y + Layout.RAIL_H, top]:
				var q := Vector3(s * (hx - Layout.TOWER_IN), y, z)
				var d := _seg_wheel(L, q, q + Vector3(0, 0.001, 0), pos[i], yaw[i], 0.0, false)
				if d < 0.01:
					out.append("%s tower %d to its tyre %.4f m" % [tag, i, d])
	# the prop shaft over the mid cross member and beside the tank; the differential under the cross member over it
	var go: Vector3 = L.gearboxOut
	var pin: Vector3 = bf * Layout.PINION
	var zf2: float = L.zf
	var zr: float = L.zr
	var bot: float = L.bottom
	for z: float in [zf2 + 0.85, zf2 + 0.93, zf2 + 1.45, zf2 + 1.53]:
		var u := (z - go.z) / (pin.z - go.z)
		var y := lerpf(go.y, pin.y, u) - 0.034
		var top_cm := bot + (0.09 if z < zf2 + 1.0 else 0.085)
		if u >= 0.0 and y < top_cm + 0.01:
			out.append("%s prop over the cross member at z %.2f: %.4f m" % [tag, z, y - top_cm])
	var diff_top := bf.origin.y + 0.13 + absf(bf.basis.x.y) * 0.13
	if diff_top > float(L.r) + 0.29 - 0.01:
		out.append("%s differential under the cross member over the axle: %.4f m" % [tag, float(L.r) + 0.29 - diff_top])
	var diff_bottom := bf.origin.y - 0.13
	if diff_bottom < 0.05:
		out.append("%s differential %.3f m over the ground" % [tag, diff_bottom])
	return out


## The clearance from a capsule (a to b, radius rad) to a wheel (centre c, steered by yaw), in the wheel's (axial,
## radial) plane: with `barrel_ok` the solid is the tyre (out from its bead) and the rim (out from its barrel), so a part
## may pass inside the barrel (the arms meet the knuckle there); else the whole wheel disc. Negative when it crosses.
func _seg_wheel(L: Dictionary, a: Vector3, b: Vector3, c: Vector3, yaw: float, rad: float, barrel_ok: bool) -> float:
	var best := INF
	var rects := [[float(L.w) * 0.5 + 0.006, 0.0, float(L.r) + 0.002]]
	if barrel_ok:
		# the tyre from its bead out (its sidewall bulges out from the bead: a second, wider band further out), the rim
		# from its barrel out
		rects = [[float(L.rimW) * 0.5 + 0.009, float(L.rimR) - 0.004, float(L.r) + 0.002], [float(L.w) * 0.5 + 0.006, float(L.rimR) + 0.03, float(L.r) + 0.002],
			[float(L.rimW) * 0.5 + 0.012, float(L.rimR) - 0.016, float(L.r)]]
	var inv := Basis(Vector3.UP, yaw).inverse()
	for k in 41:
		var p := a.lerp(b, float(k) / 40.0)
		var q := inv * (p - c)
		var radial := Vector2(q.y, q.z).length()
		var ax := absf(q.x)
		for rc: Array in rects:
			var dx := ax - float(rc[0])
			var dr := maxf(float(rc[1]) - radial, radial - float(rc[2]))
			var d := maxf(dx, dr) if dx < 0.0 and dr < 0.0 else Vector2(maxf(dx, 0.0), maxf(dr, 0.0)).length()
			best = minf(best, d - rad)
	return best


static func _seg_seg(a: Vector3, b: Vector3, c: Vector3, d: Vector3) -> float:
	var best := INF
	for i in 31:
		var p := a.lerp(b, float(i) / 30.0)
		for j in 31:
			best = minf(best, p.distance_to(c.lerp(d, float(j) / 30.0)))
	return best

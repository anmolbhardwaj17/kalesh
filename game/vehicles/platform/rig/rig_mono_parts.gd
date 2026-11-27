## The parts of the monocoque running gear (P2-527, rig_mono.gd), built in code in the vehicle_b vertex format
## (rig_geo.gd), each in the frame rig.gd poses it in:
## - strut_lower(g, L, left): the strut's damper body, its clamp to the knuckle and the spring's lower seat, into the
##   knuckle's builder (it steers and moves with the hub; right side coordinates, the builder mirrors the left).
## - strut_upper(len0): the spring, the rod and the top mount along +Y from the seat (y 0) to the top (y len0).
## - drive_shaft(len0): along +Y from the gearbox joint (y 0) to the hub centre (y len0): the joints in their boots.
## - twist_arm(len0, stub, right): a trailing arm along +Y from its bushing (y 0) to the stub axle's end (y len0); local
##   X up, local Z toward the car's right (rig_mono.gd aim_y_right); the stub axle and the brake backing plate out to
##   the hub, the damper's bracket behind.
## - twist_beam(len0): the cross beam along +X between the arms, an open section, the spring pads on it.
## - spring(len0), damper(len0): a bare coil spring and a damper with its eyes, along +Y.
## - leaf_half(len0, clamp_end): half a leaf spring along +Y (local X up): the main leaf with its eye, the shorter
##   leaves under it toward the clamp, the U bolts at the clamp.
## - frame(L): one static mesh: the front subframe and the lower arm brackets, the engine and gearbox (across the front
##   on a front drive car, under the front seats on the van), the fuel tank, the rear bushing brackets, leaf hangers and
##   shackles, the spring and damper top plates, and the exhaust (rig_exhaust.gd).
## No class_name: loaded by path.
extends RefCounted

const Geo := preload("res://vehicles/platform/rig/rig_geo.gd")
const Layout := preload("res://vehicles/platform/rig/rig_layout.gd")
const Mono := preload("res://vehicles/platform/rig/rig_mono.gd")
const Parts := preload("res://vehicles/platform/rig/rig_parts.gd")
const Exhaust := preload("res://vehicles/platform/rig/rig_exhaust.gd")

const BODY_STEEL := Color(0.12, 0.12, 0.13)
const BUSH := Color(0.2, 0.2, 0.21)
const BOOT := Color(0.05, 0.05, 0.055)
const SHAFT := Color(0.24, 0.24, 0.25)
const STRUT_COIL_R := 0.062
const STRUT_WIRE_R := 0.0085
const REAR_COIL_R := 0.055
const LEAF_W := 0.055
const LEAF_T := 0.008


## Lathe along +Y: profile points (y, radius).
static func _lathe_y(g: Geo, prof: Array, seg: int, crease := 40.0) -> void:
	var old := g.xf
	g.xf = old * Transform3D(Geo._frame_x(Vector3.UP), Vector3.ZERO)
	g.lathe(prof, seg, Vector3.ZERO, crease)
	g.xf = old


static func strut_lower(g: Geo, c: Dictionary) -> void:
	var foot: Vector3 = c.foot
	var seat: Vector3 = c.seat
	# right side coordinates (the builder mirrors a left knuckle)
	var x := -absf(foot.x)
	var bj := float(c.get("bj", Layout.BJ))
	g.set_paint(Parts.DAMPER, Geo.CLS_METAL, 0.75)
	g.tube(Vector3(x, foot.y - 0.03, 0.0), Vector3(x, seat.y - 0.004, 0.0), 0.027, 10)
	# the clamp: two ears round the damper's foot, bolted to the upright's top
	g.set_paint(Color(0.30, 0.30, 0.31), Geo.CLS_DARK, 0.7)
	g.box(Vector3(x - 0.02, foot.y - 0.03, -0.034), Vector3(x + 0.035, foot.y + 0.04, 0.034))
	g.hexa([Vector3(x + 0.03, foot.y - 0.025, -0.022), Vector3(-0.02, bj - 0.05, -0.022), Vector3(-0.02, bj - 0.01, -0.022), Vector3(x + 0.03, foot.y + 0.03, -0.022),
		Vector3(x + 0.03, foot.y - 0.025, 0.022), Vector3(-0.02, bj - 0.05, 0.022), Vector3(-0.02, bj - 0.01, 0.022), Vector3(x + 0.03, foot.y + 0.03, 0.022)])
	# the spring's lower seat: a pressed cup on the damper body
	g.set_paint(Parts.DAMPER, Geo.CLS_METAL, 0.7)
	_lathe_y_at(g, Vector3(x, 0.0, 0.0), [Vector2(seat.y - 0.03, 0.028), Vector2(seat.y - 0.008, STRUT_COIL_R + STRUT_WIRE_R + 0.008),
		Vector2(seat.y, STRUT_COIL_R + STRUT_WIRE_R + 0.008), Vector2(seat.y, 0.028)], 10)


static func _lathe_y_at(g: Geo, at: Vector3, prof: Array, seg: int) -> void:
	var old := g.xf
	g.xf = old * Transform3D(Geo._frame_x(Vector3.UP), at)
	g.lathe(prof, seg, Vector3.ZERO, 40.0)
	g.xf = old


static func strut_upper(len0: float) -> Geo:
	var g := Geo.new()
	g.set_paint(Parts.SPRING, Geo.CLS_METAL, 0.85)
	g.coil(len0 - 0.012, STRUT_COIL_R, STRUT_WIRE_R, 4.5, 7, 5)
	# the rod out of the damper body, the dust boot over it, the upper seat and the top mount's rubber and plate
	g.set_paint(Parts.ROD, Geo.CLS_METAL, 0.9)
	g.tube(Vector3(0, -0.02, 0), Vector3(0, len0 + 0.03, 0), 0.011, 6, false)
	g.set_paint(BOOT, Geo.CLS_DARK, 0.6)
	g.tube(Vector3(0, 0.02, 0), Vector3(0, len0 * 0.6, 0), 0.022, 8)
	g.set_paint(Parts.DAMPER, Geo.CLS_METAL, 0.7)
	g.tube(Vector3(0, len0 - 0.012, 0), Vector3(0, len0, 0), STRUT_COIL_R + STRUT_WIRE_R + 0.01, 10)
	g.set_paint(BOOT, Geo.CLS_DARK, 0.6)
	g.tube(Vector3(0, len0, 0), Vector3(0, len0 + 0.035, 0), 0.06, 10)
	g.set_paint(BODY_STEEL, Geo.CLS_DARK, 0.7)
	g.tube(Vector3(0, len0 + 0.035, 0), Vector3(0, len0 + 0.042, 0), 0.075, 10)
	return g


static func drive_shaft(len0: float) -> Geo:
	var g := Geo.new()
	g.set_paint(SHAFT, Geo.CLS_METAL, 0.75)
	# the inner joint's housing at the gearbox, the shaft, the outer joint's bell in the knuckle
	_lathe_y(g, [Vector2(0.0, 0.0), Vector2(0.0, 0.044), Vector2(0.075, 0.044), Vector2(0.09, 0.03)], 8)
	g.tube(Vector3(0, 0.15, 0), Vector3(0, len0 - 0.15, 0), 0.0135, 8, false)
	_lathe_y(g, [Vector2(len0 - 0.085, 0.03), Vector2(len0 - 0.07, 0.042), Vector2(len0 - 0.01, 0.042), Vector2(len0, 0.0)], 8)
	# the rubber boots, ribbed cones from each joint to the shaft
	g.set_paint(BOOT, Geo.CLS_DARK, 0.55)
	_lathe_y(g, [Vector2(0.085, 0.036), Vector2(0.105, 0.04), Vector2(0.12, 0.03), Vector2(0.135, 0.032), Vector2(0.15, 0.02), Vector2(0.165, 0.0145)], 8, 60.0)
	_lathe_y(g, [Vector2(len0 - 0.165, 0.0145), Vector2(len0 - 0.15, 0.022), Vector2(len0 - 0.135, 0.034), Vector2(len0 - 0.12, 0.031), Vector2(len0 - 0.1, 0.042), Vector2(len0 - 0.08, 0.036)], 8, 60.0)
	return g


## right: the arm of the right wheel (its stub axle toward local +Z).
static func twist_arm(len0: float, stub: float, disc_r: float, right: bool) -> Geo:
	var g := Geo.new()
	var o := 1.0 if right else -1.0
	g.set_paint(Parts.AXLE, Geo.CLS_DARK, 0.75)
	# the arm: a pressed box section, deeper toward the stub axle
	g.hexa([Vector3(-0.03, 0.03, -0.022), Vector3(0.03, 0.03, -0.022), Vector3(0.03, 0.03, 0.022), Vector3(-0.03, 0.03, 0.022),
		Vector3(-0.045, len0, -0.024), Vector3(0.045, len0, -0.024), Vector3(0.045, len0, 0.024), Vector3(-0.045, len0, 0.024)])
	# the bushing eye across the car at the front, its rubber
	g.set_paint(BUSH, Geo.CLS_DARK, 0.7)
	g.tube(Vector3(0, 0, -0.035), Vector3(0, 0, 0.035), 0.033, 10)
	# the stub axle's flange plate and the brake backing plate inside the wheel, the stub to the hub
	g.set_paint(Parts.AXLE, Geo.CLS_DARK, 0.7)
	g.box(Vector3(-0.06, len0 - 0.05, minf(0.0, o * 0.03)), Vector3(0.06, len0 + 0.05, maxf(0.0, o * 0.03)))
	var old := g.xf
	g.xf = old * Transform3D(Geo._frame_x(Vector3(0, 0, o)), Vector3(0, len0, 0))
	g.tube(Vector3.ZERO, Vector3(stub - 0.02, 0, 0), 0.026, 8)
	g.disc(Vector3(stub - 0.014, 0, 0), 0.03, disc_r - 0.02, 10, 1.0)
	g.disc(Vector3(stub - 0.018, 0, 0), 0.03, disc_r - 0.02, 10, -1.0)
	g.xf = old
	# the damper's bracket behind the stub axle, down and back (rig_mono.gd TB_DAMPER_FOOT)
	g.set_paint(Parts.AXLE, Geo.CLS_DARK, 0.6)
	var f := Mono.TB_DAMPER_FOOT
	g.hexa([Vector3(-0.04, len0 - 0.02, -0.012), Vector3(0.03, len0 - 0.02, -0.012), Vector3(0.03, len0 - 0.02, 0.012), Vector3(-0.04, len0 - 0.02, 0.012),
		Vector3(f.y - 0.02, len0 + f.z + 0.02, -0.012), Vector3(f.y + 0.02, len0 + f.z + 0.02, -0.012), Vector3(f.y + 0.02, len0 + f.z + 0.02, 0.012), Vector3(f.y - 0.02, len0 + f.z + 0.02, 0.012)])
	return g


static func twist_beam(len0: float) -> Geo:
	var g := Geo.new()
	g.set_paint(Parts.AXLE, Geo.CLS_DARK, 0.75)
	# an open section, its mouth down: the top web and the two walls
	g.box(Vector3(0.0, 0.022, -0.045), Vector3(len0, 0.032, 0.045))
	g.box(Vector3(0.0, -0.04, -0.045), Vector3(len0, 0.022, -0.037))
	g.box(Vector3(0.0, -0.04, 0.037), Vector3(len0, 0.022, 0.045))
	# the spring pads, TB_SPRING_IN in from each arm, their tops at the seat (TB_SPRING_DY)
	g.set_paint(BUSH, Geo.CLS_DARK, 0.7)
	for x: float in [Mono.TB_SPRING_IN, len0 - Mono.TB_SPRING_IN]:
		g.box(Vector3(x - 0.065, 0.032, -0.06), Vector3(x + 0.065, Mono.TB_SPRING_DY, 0.06))
	return g


static func spring(len0: float) -> Geo:
	var g := Geo.new()
	g.set_paint(Parts.SPRING, Geo.CLS_METAL, 0.85)
	g.coil(len0, REAR_COIL_R, 0.008, 4.0, 6, 5)
	# the rubber bump stop inside it, hanging from the top
	g.set_paint(BOOT, Geo.CLS_DARK, 0.6)
	g.tube(Vector3(0, len0 * 0.6, 0), Vector3(0, len0, 0), 0.022, 8)
	return g


static func damper(len0: float) -> Geo:
	var g := Geo.new()
	g.set_paint(Parts.DAMPER, Geo.CLS_METAL, 0.75)
	g.tube(Vector3(0, 0.02, 0), Vector3(0, len0 * 0.58, 0), 0.024, 8)
	g.set_paint(Parts.ROD, Geo.CLS_METAL, 0.9)
	g.tube(Vector3(0, len0 * 0.58, 0), Vector3(0, len0 - 0.015, 0), 0.0095, 6, false)
	# the eyes, their bushings across the car
	g.set_paint(BUSH, Geo.CLS_DARK, 0.7)
	g.tube(Vector3(-0.025, 0, 0), Vector3(0.025, 0, 0), 0.019, 8)
	g.tube(Vector3(-0.025, len0, 0), Vector3(0.025, len0, 0), 0.019, 8)
	return g


## clamp_end: the clamp at y len0 (the front half, from the eye) or at y 0 (the rear half, to the shackle).
static func leaf_half(len0: float, clamp_end: bool) -> Geo:
	var g := Geo.new()
	g.set_paint(Parts.AXLE, Geo.CLS_DARK, 0.8)
	var hw := LEAF_W * 0.5
	# the main leaf on top, two shorter ones under it toward the clamp (local X up; the clamp point is the pack's foot)
	for k in 3:
		var share: float = [1.0, 0.62, 0.32][k]
		var x0 := LEAF_T * float(2 - k)
		var y0 := len0 * (1.0 - share) if clamp_end else 0.0
		var y1 := len0 if clamp_end else len0 * share
		g.box(Vector3(x0, y0, -hw), Vector3(x0 + LEAF_T - 0.001, y1, hw))
	# the eye (or the shackle's eye) at the far end, its bushing across the car
	var ye := 0.0 if clamp_end else len0
	g.set_paint(BUSH, Geo.CLS_DARK, 0.7)
	g.tube(Vector3(LEAF_T * 2.5, ye, -hw - 0.004), Vector3(LEAF_T * 2.5, ye, hw + 0.004), 0.02, 10)
	# the U bolts and the clamp plate over the pack at the axle
	var yc := len0 if clamp_end else 0.0
	g.set_paint(Color(0.3, 0.3, 0.31), Geo.CLS_METAL, 0.7)
	var dy := -0.05 if clamp_end else 0.0
	g.box(Vector3(LEAF_T * 3.0, yc + dy, -hw - 0.006), Vector3(LEAF_T * 3.0 + 0.012, yc + dy + 0.05, hw + 0.006))
	for z: float in [-hw - 0.006, hw + 0.002]:
		g.box(Vector3(-0.05, yc + dy + 0.008, z), Vector3(LEAF_T * 3.0, yc + dy + 0.02, z + 0.004))
	return g


static func frame(L: Dictionary) -> Geo:
	var g := Geo.new()
	var k: Dictionary = L.kinds
	var r: float = L.r
	var zf: float = L.zf
	var zr: float = L.zr
	var bot: float = L.bottom
	# the front subframe: two side members under the lower arms' pivots, the cross member between them, a bracket
	# round each arm bushing
	g.set_paint(Parts.FRAME, Geo.CLS_DARK, 0.85)
	var c0: Dictionary = L.corners[L.front[0]]
	var piv: Vector3 = c0.lowerPivot
	var px := absf(piv.x)
	var sp := Mono.LOWER_SPREAD
	for s: float in [-1.0, 1.0]:
		var xi := px - 0.085
		var xo := px - 0.035
		g.box(Vector3(minf(s * xi, s * xo), piv.y - 0.03, zf - 0.32), Vector3(maxf(s * xi, s * xo), piv.y + 0.03, zf + 0.30))
		for zs: float in [-1.0, 1.0]:
			for e: float in [-1.0, 1.0]:
				var zz := zf + zs * sp + e * 0.036
				g.box(Vector3(minf(s * (px - 0.04), s * (px + 0.026)), piv.y - 0.03, zz - 0.003), Vector3(maxf(s * (px - 0.04), s * (px + 0.026)), piv.y + 0.03, zz + 0.003))
	g.box(Vector3(-(px - 0.04), piv.y - 0.025, zf + 0.17), Vector3(px - 0.04, piv.y + 0.025, zf + 0.25))
	g.box(Vector3(-(px - 0.04), piv.y - 0.02, zf - 0.30), Vector3(px - 0.04, piv.y + 0.02, zf - 0.24))
	# the engine and gearbox
	var ez: float = L.engineZ
	g.set_paint(Parts.ENGINE, Geo.CLS_METAL, 0.7)
	if k.shafts:
		# across the front, ahead of the axle, the gearbox on the left; the drive shafts leave the gearbox's sides
		g.box(Vector3(-0.15, 0.33, ez - 0.34), Vector3(0.33, 0.74, ez))
		g.box(Vector3(-0.12, 0.74, ez - 0.31), Vector3(0.3, 0.81, ez - 0.03))
		g.box(Vector3(-0.1, 0.27, ez - 0.32), Vector3(0.26, 0.33, ez - 0.06))
		g.box(Vector3(-0.42, 0.27, ez - 0.30), Vector3(-0.15, 0.62, ez + 0.06))
		var si: Dictionary = L.shaftInner
		var yl: float = (si.l as Vector3).y
		g.tube(Vector3(-0.42, yl, zf), Vector3((si.r as Vector3).x - 0.005, yl, zf), 0.07, 12)
	else:
		# under the front seats, along the car, the gearbox behind it to the prop shaft
		g.box(Vector3(-0.22, 0.25, ez - 0.5), Vector3(0.22, 0.62, ez))
		g.box(Vector3(-0.17, 0.22, ez - 0.45), Vector3(0.17, 0.26, ez - 0.08))
		var go: Vector3 = L.gearboxOut
		g.hexa([Vector3(-0.2, 0.26, ez), Vector3(0.2, 0.26, ez), Vector3(0.2, 0.6, ez), Vector3(-0.2, 0.6, ez),
			Vector3(-0.1, go.y - 0.08, go.z - 0.06), Vector3(0.1, go.y - 0.08, go.z - 0.06), Vector3(0.1, go.y + 0.09, go.z - 0.06), Vector3(-0.1, go.y + 0.09, go.z - 0.06)])
		g.tube(Vector3(0, go.y, go.z - 0.07), Vector3(0, go.y, go.z), 0.045, 8)
	# the fuel tank under the rear seat, ahead of the rear suspension, clear of the exhaust's side
	g.set_paint(Parts.TANK, Geo.CLS_DARK, 0.7)
	var ex_s := 1.0
	var ex: Dictionary = L.get("exhaust", {})
	if not ex.is_empty() and float((ex.exit as Array)[0]) < 0.0:
		ex_s = -1.0
	var t0 := -ex_s * 0.42
	var t1 := ex_s * 0.2
	g.box(Vector3(minf(t0, t1), bot + 0.005, zr - 1.05), Vector3(maxf(t0, t1), bot + 0.2, zr - 0.6))
	# the rear suspension's mounts on the floor
	g.set_paint(Parts.FRAME, Geo.CLS_DARK, 0.75)
	if k.rear == "twist_beam":
		for i: int in L.rear:
			var a: Dictionary = L.twist[i]
			var p: Vector3 = a.pivot
			for e: float in [-1.0, 1.0]:
				g.box(Vector3(p.x - 0.045, p.y - 0.045, p.z - 0.004 + e * 0.04), Vector3(p.x + 0.045, bot + 0.01, p.z + 0.004 + e * 0.04))
			var st: Vector3 = a.springTop
			var zb: float = Mono.twist_pose(a, L.hubs[i]).beam.z
			g.tube(Vector3(st.x, st.y, zb), Vector3(st.x, st.y + 0.012, zb), REAR_COIL_R + 0.02, 12)
			var dt: Vector3 = a.damperTop
			g.box(Vector3(dt.x - 0.03, dt.y - 0.02, dt.z - 0.035), Vector3(dt.x + 0.03, dt.y + 0.03, dt.z + 0.035))
	elif k.rear == "leaf_axle":
		for i: int in L.rear:
			var f: Dictionary = L.leaves[i]
			for key: String in ["eye", "shackle"]:
				var p: Vector3 = f[key]
				var top := p.y + 0.09
				# the hanger (front) or the shackle's bracket (rear) from the floor to the eye, both sides of it
				for e: float in [-1.0, 1.0]:
					var z0 := p.z - 0.03
					var z1 := p.z + 0.03
					var x0 := p.x + e * (LEAF_W * 0.5 + 0.008)
					g.box(Vector3(minf(x0, x0 + e * 0.006), p.y + LEAF_T * 2.5 - 0.03, z0), Vector3(maxf(x0, x0 + e * 0.006), top, z1))
				g.box(Vector3(p.x - 0.045, top, p.z - 0.05), Vector3(p.x + 0.045, top + 0.012, p.z + 0.05))
			var dt: Vector3 = f.damperTop
			g.box(Vector3(dt.x - 0.03, dt.y - 0.02, dt.z - 0.035), Vector3(dt.x + 0.03, dt.y + 0.03, dt.z + 0.035))
	Exhaust.add(g, L)
	return g

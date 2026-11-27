## The suspension parts and the frame of the visible running gear (P2-326, harness/design/VEHICLE_PLATFORM.md section
## 4), built in code in the vehicle_b vertex format (rig_geo.gd), each in the frame rig.gd poses it in:
## - arm(len0, spread, lower): an A arm along +X from its pivot axis (local Z, bushings at +-spread) to its ball joint
##   housing at x len0. Symmetric front to back, so the left arm is the right one turned half round.
## - coilover(len0, r): a coil spring with the damper inside it, along +Y from its seat (y 0) to its top (y len0).
## - beam(L): the rear axle beam in its own frame (origin between the hubs, X to the right hub): tubes, the
##   differential and its pinion nose, the brake backing plates, the rear calipers, the spring seats.
## - prop(len0): the prop shaft along +Y with a yoke at each end.
## - frame(L): one static mesh: the two rails (kicked up over the rear axle), the cross members, the front coil towers
##   and the lower arm brackets, the engine and gearbox as one lump, the fuel tank.
## No class_name: loaded by path.
extends RefCounted

const Geo := preload("res://vehicles/platform/rig/rig_geo.gd")
const Layout := preload("res://vehicles/platform/rig/rig_layout.gd")
const Wheel := preload("res://vehicles/platform/rig/rig_wheel.gd")

## Colours (sRGB): black painted chassis steel, a red spring, grey dampers, the cast engine.
const FRAME := Color(0.11, 0.11, 0.12)
const ARM := Color(0.14, 0.14, 0.15)
const SPRING := Color(0.55, 0.12, 0.1)
const DAMPER := Color(0.32, 0.33, 0.35)
const ROD := Color(0.75, 0.76, 0.78)
const ENGINE := Color(0.34, 0.35, 0.36)
const TANK := Color(0.16, 0.16, 0.17)
const AXLE := Color(0.13, 0.13, 0.14)
## Coil spring: wire centre radius, wire radius, turns.
const COIL_R := 0.045
const WIRE_R := 0.0075
const TURNS := 5.0


## pan: where along the arm the coil's seat stands (0: no seat): a spring pan across the legs there.
static func arm(len0: float, spread: float, lower: bool, pan := 0.0, neck := Layout.NECK) -> Geo:
	var g := Geo.new()
	g.set_paint(ARM, Geo.CLS_DARK, 0.8)
	var t := 0.016 if lower else 0.013
	var apex := Vector3(len0 - neck, 0.0, 0.0)
	for s: float in [-1.0, 1.0]:
		var p := Vector3(0.0, 0.0, s * spread)
		var q := apex + Vector3(0.012, 0.0, s * 0.01)
		var d := (q - p).normalized()
		var side := Vector3(d.z, 0.0, -d.x) * t
		var up := Vector3(0.0, t * 1.4, 0.0)
		g.hexa([p - side - up, p + side - up, p + side + up, p - side + up, q - side - up, q + side - up, q + side + up, q - side + up])
	if pan > 0.0:
		# the spring pan: a plate across both legs under the coil's seat, its top at the seat (Layout.PERCH up)
		var zl := spread * (1.0 - pan / apex.x) + t
		g.box(Vector3(pan - 0.07, t * 1.4 - 0.008, -zl), Vector3(pan + 0.07, Layout.PERCH, zl))
	# the neck from the legs' apex to the ball joint housing (thin, it passes the rim barrel's inboard edge)
	var nw := Vector3(0.0, 0.0, 0.014)
	var nh := Vector3(0.0, 0.012, 0.0)
	var a := apex - Vector3(0.01, 0.0, 0.0)
	var b := Vector3(len0 - 0.012, 0.0, 0.0)
	g.hexa([a - nw - nh, a + nw - nh, a + nw + nh, a - nw + nh, b - nw - nh, b + nw - nh, b + nw + nh, b - nw + nh])
	# the bushings at the frame (along the pivot axis) and the ball joint housing round the knuckle's stud
	g.set_paint(Color(0.2, 0.2, 0.21), Geo.CLS_DARK, 0.7)
	for s: float in [-1.0, 1.0]:
		g.tube(Vector3(0.0, 0.0, s * spread - 0.028), Vector3(0.0, 0.0, s * spread + 0.028), 0.022, 8)
	g.tube(Vector3(len0, -0.016, 0.0), Vector3(len0, 0.016, 0.0), 0.019, 8)
	return g


static func coilover(len0: float, rear: bool) -> Geo:
	var g := Geo.new()
	g.set_paint(SPRING, Geo.CLS_METAL, 0.85)
	g.coil(len0, COIL_R, WIRE_R, TURNS if not rear else TURNS - 1.0, 9, 5)
	# spring seats (a ring at each end) and the damper inside: its body from the seat, its rod to the top
	g.set_paint(DAMPER, Geo.CLS_METAL, 0.75)
	g.tube(Vector3(0, -0.006, 0), Vector3(0, 0.0, 0), COIL_R + WIRE_R + 0.006, 12)
	g.tube(Vector3(0, len0, 0), Vector3(0, len0 + 0.006, 0), COIL_R + WIRE_R + 0.006, 12)
	g.tube(Vector3(0, -0.02, 0), Vector3(0, len0 * 0.58, 0), 0.026, 8)
	g.set_paint(ROD, Geo.CLS_METAL, 0.9)
	g.tube(Vector3(0, len0 * 0.58, 0), Vector3(0, len0 + 0.02, 0), 0.0105, 6, false)
	return g


static func beam(L: Dictionary) -> Geo:
	var g := Geo.new()
	var hr := float(L.hr)
	g.set_paint(AXLE, Geo.CLS_DARK, 0.75)
	# the axle tubes from the differential to the backing plates
	for s: float in [-1.0, 1.0]:
		g.tube(Vector3(s * 0.11, 0, 0), Vector3(s * (hr - 0.012), 0, 0), 0.04, 8, false)
	# the differential: a pumpkin round the car's length axis, its cover at the back, the pinion nose forward
	var old := g.xf
	g.xf = Transform3D(Basis(Vector3(0, 0, 1), Vector3(0, 1, 0), Vector3(-1, 0, 0)), Vector3.ZERO)
	g.lathe([Vector2(-0.13, 0.0), Vector2(-0.11, 0.075), Vector2(-0.05, 0.13), Vector2(0.05, 0.13), Vector2(0.1, 0.095), Vector2(0.115, 0.0)], 12, Vector3.ZERO, 50.0)
	g.xf = old
	g.tube(Vector3(0, 0.02, -0.11), Vector3(0, 0.02, -0.2), 0.05, 8, false)
	g.set_paint(Color(0.22, 0.22, 0.23), Geo.CLS_METAL, 0.7)
	g.tube(Vector3(0, 0.02, -0.2), Vector3(0, 0.02, Layout.PINION.z), 0.055, 8)
	# the brake backing plates and the rear calipers (as the front ones, over each disc's rear edge)
	var dr := float(L.discR)
	for s: float in [-1.0, 1.0]:
		g.set_paint(AXLE, Geo.CLS_DARK, 0.6)
		g.disc(Vector3(s * (hr - 0.012), 0, 0), 0.04, dr - 0.02, 12, s)
		g.disc(Vector3(s * (hr - 0.016), 0, 0), 0.04, dr - 0.02, 12, -s)
		# an imported body's own rear calipers ride on the hubs (P2-335): no second one here
		if bool(L.get("ownCalipers", false)):
			g.set_paint(Color(0.2, 0.2, 0.21), Geo.CLS_DARK, 0.7)
			g.obox(Vector3(s * (hr - Layout.REAR_COIL_IN), 0.025, 0.0), Vector3(0.13, 0.04, 0.13))
			continue
		g.set_paint(Wheel.CALIPER, Geo.CLS_DARK, 0.75)
		var c0 := dr - 0.05
		var c1 := dr + 0.012
		var a := deg_to_rad(22.0)
		var x0 := s * (hr + Wheel.DISC_X0 - 0.012)
		var x1 := s * (hr + Wheel.DISC_X1 + 0.008)
		g.hexa([Vector3(x0, -sin(a) * c0, cos(a) * c0), Vector3(x1, -sin(a) * c0, cos(a) * c0), Vector3(x1, -sin(a) * c1, cos(a) * c1), Vector3(x0, -sin(a) * c1, cos(a) * c1),
			Vector3(x0, sin(a) * c0, cos(a) * c0), Vector3(x1, sin(a) * c0, cos(a) * c0), Vector3(x1, sin(a) * c1, cos(a) * c1), Vector3(x0, sin(a) * c1, cos(a) * c1)])
		# the caliper's bracket back to the backing plate
		g.obox(Vector3(s * (hr - 0.004), 0.0, (c0 + 0.04) * 0.5 + 0.02), Vector3(0.02, 0.07, c0 - 0.03))
		# the spring seat on the tube
		g.set_paint(Color(0.2, 0.2, 0.21), Geo.CLS_DARK, 0.7)
		g.obox(Vector3(s * (hr - Layout.REAR_COIL_IN), 0.025, 0.0), Vector3(0.13, 0.04, 0.13))
	return g


static func prop(len0: float) -> Geo:
	var g := Geo.new()
	g.set_paint(Color(0.2, 0.2, 0.21), Geo.CLS_METAL, 0.8)
	g.tube(Vector3(0, 0.06, 0), Vector3(0, len0 - 0.06, 0), 0.034, 8)
	g.set_paint(Color(0.3, 0.3, 0.31), Geo.CLS_METAL, 0.7)
	g.obox(Vector3(0, 0.03, 0), Vector3(0.07, 0.06, 0.05))
	g.obox(Vector3(0, len0 - 0.03, 0), Vector3(0.07, 0.06, 0.05))
	return g


static func frame(L: Dictionary) -> Geo:
	var g := Geo.new()
	g.set_paint(FRAME, Geo.CLS_DARK, 0.85)
	var rh := Layout.RAIL_H
	var rw := Layout.RAIL_W
	var zf := float(L.zf)
	var zr := float(L.zr)
	var hf := float(L.hf)
	var r := float(L.r)
	var pts: Array = L.rail
	for s: float in [-1.0, 1.0]:
		var line := []
		for p: Vector3 in pts:
			line.append(Vector3(s * p.x, p.y + rh * 0.5, p.z))
		g.rail(line, rw, rh)
	# cross members: [z0, z1, y0, y1] between the rails at that z
	var bot := float(L.bottom)
	var cross := [
		[-float(L.halfLen) + 0.15, -float(L.halfLen) + 0.21, Layout.RAIL_FRONT_Y + 0.01, Layout.RAIL_FRONT_Y + 0.12],
		[zf - 0.42, zf - 0.36, Layout.RAIL_FRONT_Y, Layout.RAIL_FRONT_Y + 0.1],
		[zf + 0.85, zf + 0.93, bot + 0.02, bot + 0.09],
		[zf + 1.45, zf + 1.53, bot + 0.002, bot + 0.085],
		[zr - 0.04, zr + 0.04, r + 0.29, r + 0.37],
		[float(L.halfLen) - 0.21, float(L.halfLen) - 0.15, r + 0.21, r + 0.31],
	]
	for c: Array in cross:
		var xa := Layout.rail_at(L, float(c[0])).x
		var xb := Layout.rail_at(L, float(c[1])).x
		var x := minf(xa, xb)
		g.box(Vector3(-x, float(c[2]), float(c[0])), Vector3(x, float(c[3]), float(c[1])))
	# the front corners: the lower arm brackets under the rail, the coil towers on it with their top plates, and the
	# suspension cross member under the sump between the brackets
	var front_top := Layout.RAIL_FRONT_Y + rh
	var x_rail := hf - Layout.RAIL_FRONT_IN
	for s: float in [-1.0, 1.0]:
		var xb0 := x_rail - 0.005
		g.box(Vector3(minf(s * xb0, s * (xb0 + 0.03)), r - 0.185, zf - 0.2), Vector3(maxf(s * xb0, s * (xb0 + 0.03)), Layout.RAIL_FRONT_Y + 0.01, zf + 0.2))
		var t0 := x_rail - 0.01
		var t1 := hf - Layout.TOWER_IN
		var top := r + Layout.COIL_TOP_DY
		g.box(Vector3(minf(s * t0, s * t1), front_top - 0.01, zf - 0.275), Vector3(maxf(s * t0, s * t1), top, zf + 0.275))
		var p1 := hf - Layout.COIL_IN + 0.07
		g.box(Vector3(minf(s * t0, s * p1), top, zf - 0.085), Vector3(maxf(s * t0, s * p1), top + 0.022, zf + 0.085))
	g.box(Vector3(-(x_rail + 0.025), r - 0.185, zf + 0.2), Vector3(x_rail + 0.025, r - 0.135, zf + 0.28))
	# the engine and gearbox: block, head, sump, bell housing and gearbox tapering to the tail at the output
	g.set_paint(ENGINE, Geo.CLS_METAL, 0.7)
	# (under the plain box body's bonnet: its lower part tops out at 0.86 m)
	g.box(Vector3(-0.26, 0.36, zf - 0.3), Vector3(0.26, 0.76, zf + 0.4))
	g.box(Vector3(-0.2, 0.76, zf - 0.26), Vector3(0.2, 0.82, zf + 0.36))
	g.box(Vector3(-0.17, 0.285, zf - 0.2), Vector3(0.17, 0.37, zf + 0.18))
	var go: Vector3 = L.gearboxOut
	g.hexa([Vector3(-0.22, 0.36, zf + 0.4), Vector3(0.22, 0.36, zf + 0.4), Vector3(0.22, 0.74, zf + 0.4), Vector3(-0.22, 0.74, zf + 0.4),
		Vector3(-0.11, go.y - 0.09, go.z - 0.06), Vector3(0.11, go.y - 0.09, go.z - 0.06), Vector3(0.11, go.y + 0.1, go.z - 0.06), Vector3(-0.11, go.y + 0.1, go.z - 0.06)])
	g.tube(Vector3(0, go.y, go.z - 0.07), Vector3(0, go.y, go.z), 0.045, 8)
	# the gearbox mount on its cross member
	g.set_paint(FRAME, Geo.CLS_DARK, 0.6)
	g.box(Vector3(-0.06, bot + 0.09, zf + 0.86), Vector3(0.06, go.y - 0.085, zf + 0.92))
	# the fuel tank between the prop shaft and the right rail, ahead of the rear axle, its side on the rail
	g.set_paint(TANK, Geo.CLS_DARK, 0.7)
	var tx := Layout.rail_at(L, zr - 1.1).x - Layout.RAIL_W * 0.5 + 0.005
	g.box(Vector3(0.06, bot + 0.06, zr - 1.1), Vector3(tx, bot + 0.25, zr - 0.6))
	return g

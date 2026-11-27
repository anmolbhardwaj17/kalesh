## The wheel and the front knuckle of the visible running gear (P2-326, harness/design/VEHICLE_PLATFORM.md section 4),
## built in code in the vehicle_b vertex format (rig_geo.gd). In the hub frame: X out of the car through the wheel's
## face (the left wheel is built mirrored, never scaled negative), Y up, Z back; the wheel centre at the origin.
## - wheel(L, design, left): the tyre (a sidewall bulge, rounded shoulders with shoulder blocks), the rim (a design
##   from RIMS), the brake disc. It spins about X as one mesh, one draw call, at most 1,800 triangles.
## - knuckle(L, left, caliper): the upright with its two ball joint studs on the steering axis and the brake caliper over the
##   disc's rear edge. It steers and rides with the hub and does not spin.
## No class_name: loaded by path.
extends RefCounted

const Geo := preload("res://vehicles/platform/rig/rig_geo.gd")
const Layout := preload("res://vehicles/platform/rig/rig_layout.gd")

## The rim designs a build sheet can pick (`rim`): a six spoke alloy and a steel wheel with eight vents.
const RIMS := ["alloy_6", "steel_8"]
const SEG := 32
const BLOCKS := 16
## Colours (sRGB, as the model build bakes them).
const TYRE := Color(0.16, 0.16, 0.17)
const ALLOY := Color(0.6, 0.61, 0.63)
const STEEL := Color(0.30, 0.31, 0.33)
const DISC := Color(0.52, 0.5, 0.48)
## a cast iron caliper with a rust brown bloom (unpainted, as on the base Indian SUVs), lighter than the disc's dark edge
const CALIPER := Color(0.47, 0.35, 0.28)
const CAST := Color(0.30, 0.30, 0.31)
## The brake disc: its two faces (outboard of the ball joints) and its inner radius.
const DISC_X0 := 0.024
const DISC_X1 := 0.046
const DISC_IN := 0.07
## The hub's mounting face (the rim's offset outboard of the wheel centre plane).
const HUB_X := 0.064
## How deep the shoulder grooves are cut between the blocks.
const GROOVE := 0.006


static func wheel(L: Dictionary, design: String, left: bool) -> Geo:
	var g := Geo.new()
	g.mirror = left
	_tyre(g, float(L.r), float(L.w), float(L.rimR))
	_disc(g, float(L.discR))
	if design == "steel_8":
		_steel(g, float(L.rimR), float(L.rimW))
	else:
		_alloy(g, float(L.rimR), float(L.rimW))
	return g


## The tyre's cross section (axial x, radius) from the inboard bead to the outboard bead, the outside to the left of
## the walk. The shoulders are sunk by GROOVE: the blocks (BLOCKS a side) bring the surface back between the grooves.
static func tyre_profile(R: float, w: float, bead: float) -> Array:
	var hw := w * 0.5
	var bulge := hw + 0.004
	var sh := R - 0.026
	var inb := [Vector2(-hw * 0.8, bead - 0.003), Vector2(-bulge, bead + (sh - bead) * 0.42), Vector2(-hw * 0.99, sh)]
	var shoulder_in := [Vector2(-hw * 0.94, R - 0.013 - GROOVE), Vector2(-hw * 0.78, R - GROOVE), Vector2(-hw * 0.6, R)]
	var out := inb + shoulder_in
	for p: Vector2 in [Vector2(-hw * 0.6, R), Vector2(-hw * 0.78, R - GROOVE), Vector2(-hw * 0.94, R - 0.013 - GROOVE), Vector2(-hw * 0.99, sh),
			Vector2(-bulge, bead + (sh - bead) * 0.42), Vector2(-hw * 0.8, bead - 0.003)]:
		out.append(Vector2(-p.x, p.y))
	return out


static func _tyre(g: Geo, R: float, w: float, bead: float) -> void:
	g.set_paint(TYRE, Geo.CLS_TYRE, 0.9)
	var prof := tyre_profile(R, w, bead)
	g.lathe(prof, SEG, Vector3.ZERO, 35.0)
	# the shoulder blocks: each a patch over the sunk shoulder (points 2..5 of each side), raised by GROOVE in the middle
	# and meeting the tread and the sidewall at its ends, with walls on its leading and trailing edges
	var span := TAU / BLOCKS * 0.62
	for side: int in [0, 1]:
		var ids := [2, 3, 4, 5] if side == 0 else [prof.size() - 6, prof.size() - 5, prof.size() - 4, prof.size() - 3]
		var base := []
		var top := []
		for k in ids.size():
			var p: Vector2 = prof[ids[k]]
			var prv: Vector2 = prof[ids[k] - 1]
			var nxt: Vector2 = prof[ids[k] + 1]
			var d := (nxt - prv).normalized()
			var n := Vector2(-d.y, d.x)
			base.append(p)
			top.append(p + n * (GROOVE if k > 0 and k < ids.size() - 1 else 0.0))
		for b in BLOCKS:
			var a0 := TAU * float(b) / BLOCKS + (0.5 * TAU / BLOCKS if side == 1 else 0.0)
			var a1 := a0 + span
			var am := (a0 + a1) * 0.5
			for k in top.size() - 1:
				var p0: Vector2 = top[k]
				var p1: Vector2 = top[k + 1]
				var nn := Vector2(-(p1 - p0).y, (p1 - p0).x).normalized()
				var hint := Vector3(nn.x, cos(am) * nn.y, sin(am) * nn.y)
				g.quad(_ring(p0, a0), _ring(p0, a1), _ring(p1, a1), _ring(p1, a0), hint)
			for e: float in [a0, a1]:
				var wall := Vector3(0, -sin(e), cos(e)) * (1.0 if e == a1 else -1.0)
				for k in top.size() - 1:
					var t0: Vector2 = top[k]
					var t1: Vector2 = top[k + 1]
					var b0: Vector2 = base[k]
					var b1: Vector2 = base[k + 1]
					g.set_paint(TYRE, Geo.CLS_TYRE, 0.55)
					if t0.is_equal_approx(b0):
						var i0 := g.vert(_ring(t0, e), wall)
						var i1 := g.vert(_ring(t1, e), wall)
						var i2 := g.vert(_ring(b1, e), wall)
						g.tri(i0, i1, i2, wall)
					elif t1.is_equal_approx(b1):
						var i0 := g.vert(_ring(t0, e), wall)
						var i1 := g.vert(_ring(t1, e), wall)
						var i2 := g.vert(_ring(b0, e), wall)
						g.tri(i0, i1, i2, wall)
					else:
						g.quad(_ring(t0, e), _ring(t1, e), _ring(b1, e), _ring(b0, e), wall)
					g.set_paint(TYRE, Geo.CLS_TYRE, 0.9)


static func _ring(p: Vector2, a: float) -> Vector3:
	return Vector3(p.x, cos(a) * p.y, sin(a) * p.y)


## The ventilated disc: two faces and the rim of the rotor, outboard of the ball joints, inside the rim barrel.
static func _disc(g: Geo, dr: float) -> void:
	g.set_paint(DISC, Geo.CLS_METAL, 0.8)
	g.disc(Vector3(DISC_X1, 0, 0), DISC_IN, dr, 24, 1.0)
	g.disc(Vector3(DISC_X0, 0, 0), DISC_IN, dr, 24, -1.0)
	g.set_paint(DISC.darkened(0.25), Geo.CLS_METAL, 0.6)
	g.lathe([Vector2(DISC_X0, dr), Vector2(DISC_X1, dr)], 24)


## The rim's barrel and flanges: the outboard flange's face and lip, the barrel's inside (seen between the spokes),
## the inboard edge.
static func _barrel(g: Geo, rim_r: float, rim_w: float, c: Color) -> void:
	var hw := rim_w * 0.5 + 0.004
	g.set_paint(c, Geo.CLS_RIM, 0.85)
	g.lathe([Vector2(hw, rim_r + 0.013), Vector2(hw + 0.006, rim_r + 0.002), Vector2(hw - 0.002, rim_r - 0.014),
		Vector2(-hw + 0.004, rim_r - 0.014), Vector2(-hw, rim_r + 0.006)], SEG, Vector3.ZERO, 50.0)


static func _alloy(g: Geo, rim_r: float, rim_w: float) -> void:
	_barrel(g, rim_r, rim_w, ALLOY)
	var hw := rim_w * 0.5
	# the centre: hub barrel, face and cap
	g.set_paint(ALLOY, Geo.CLS_RIM, 0.9)
	g.lathe([Vector2(HUB_X - 0.02, 0.085), Vector2(HUB_X + 0.012, 0.085), Vector2(HUB_X + 0.016, 0.068),
		Vector2(HUB_X + 0.02, 0.03), Vector2(HUB_X + 0.02, 0.0)], 16, Vector3.ZERO, 45.0)
	# six spokes from the hub to the lip, dished outboard toward the rim
	for k in 6:
		var a := TAU * float(k) / 6.0
		var dir := Vector3(0, cos(a), sin(a))
		var side := Vector3(0, -sin(a), cos(a))
		var r0 := 0.078
		var r1 := rim_r - 0.012
		var x0 := HUB_X + 0.008
		var x1 := hw - 0.004
		var w0 := 0.027
		var w1 := 0.017
		# the spokes' backs stay outboard of the caliper (x DISC_X1 + 0.008) as they spin past it
		var d := 0.018
		g.hexa([
			Vector3(x0 - d, 0, 0) + dir * r0 - side * w0, Vector3(x0 - d, 0, 0) + dir * r0 + side * w0,
			Vector3(x0, 0, 0) + dir * r0 + side * w0 * 0.8, Vector3(x0, 0, 0) + dir * r0 - side * w0 * 0.8,
			Vector3(x1 - d * 0.7, 0, 0) + dir * r1 - side * w1, Vector3(x1 - d * 0.7, 0, 0) + dir * r1 + side * w1,
			Vector3(x1, 0, 0) + dir * r1 + side * w1 * 0.8, Vector3(x1, 0, 0) + dir * r1 - side * w1 * 0.8,
		])


static func _steel(g: Geo, rim_r: float, rim_w: float) -> void:
	_barrel(g, rim_r, rim_w, STEEL)
	var hw := rim_w * 0.5
	# the pressed face: a dish from the hub out to the barrel
	g.set_paint(STEEL, Geo.CLS_RIM, 0.85)
	g.lathe([Vector2(hw - 0.006, rim_r - 0.014), Vector2(HUB_X + 0.022, 0.15), Vector2(HUB_X + 0.012, 0.09)], SEG, Vector3.ZERO, 30.0)
	g.lathe([Vector2(HUB_X + 0.012, 0.09), Vector2(HUB_X + 0.02, 0.06), Vector2(HUB_X + 0.024, 0.0)], 16, Vector3.ZERO, 40.0)
	# eight vents: dark recesses on the face between the hub and the dish's bend
	g.set_paint(Color(0.05, 0.05, 0.05), Geo.CLS_DARK, 0.3)
	for k in 8:
		var a := TAU * (float(k) + 0.5) / 8.0
		var dir := Vector3(0, cos(a), sin(a))
		var side := Vector3(0, -sin(a), cos(a))
		# on the dish's face (x 0.012 over the hub face at r 0.09 to 0.022 at r 0.15), 1.5 mm proud of it
		var p0 := Vector3(HUB_X + 0.012 + (0.105 - 0.09) / 0.06 * 0.01, 0, 0) + dir * 0.105
		var p1 := Vector3(HUB_X + 0.012 + (0.14 - 0.09) / 0.06 * 0.01, 0, 0) + dir * 0.14
		var n := Vector3(1, 0, 0)
		g.quad(p0 - side * 0.016 + n * 0.0015, p0 + side * 0.016 + n * 0.0015, p1 + side * 0.022 + n * 0.0015, p1 - side * 0.022 + n * 0.0015, n)


## The front knuckle (the right one; `left` mirrors it): the upright between the ball joint studs on the steering axis,
## the caliper over the disc's rear edge on its bracket.
static func knuckle(L: Dictionary, left: bool, caliper := true) -> Geo:
	var g := Geo.new()
	g.mirror = left
	var bj := float(L.get("bj", Layout.BJ))
	var dr := float(L.discR)
	g.set_paint(CAST, Geo.CLS_DARK, 0.7)
	# the upright: a cast column inboard of the disc, a little wider at the spindle
	g.hexa([Vector3(-0.03, -bj + 0.02, -0.03), Vector3(DISC_X0 - 0.006, -bj + 0.02, -0.03), Vector3(DISC_X0 - 0.006, -bj + 0.02, 0.03), Vector3(-0.03, -bj + 0.02, 0.03),
		Vector3(-0.03, bj - 0.02, -0.025), Vector3(DISC_X0 - 0.006, bj - 0.02, -0.025), Vector3(DISC_X0 - 0.006, bj - 0.02, 0.025), Vector3(-0.03, bj - 0.02, 0.025)])
	g.obox(Vector3(-0.008, 0.0, 0.0), Vector3(0.04, 0.12, 0.1))
	# ball joint studs on the steering axis (the wheel centre's vertical line)
	g.set_paint(Color(0.42, 0.42, 0.43), Geo.CLS_METAL, 0.7)
	g.tube(Vector3(0, -bj - 0.02, 0), Vector3(0, -bj + 0.024, 0), 0.014, 8)
	# (a strut knuckle, P2-527, has no upper ball joint: the strut is clamped to its top, rig_mono_parts.gd)
	if str((L.get("kinds", {}) as Dictionary).get("front", "")) != "strut":
		g.tube(Vector3(0, bj - 0.024, 0), Vector3(0, bj + 0.02, 0), 0.014, 8)
	# the caliper: a block over the rotor's rear edge, both sides of it, and its bracket to the upright (an imported
	# wheel brings its own caliper: P2-335)
	if not caliper:
		return g
	g.set_paint(CALIPER, Geo.CLS_DARK, 0.75)
	var c0 := dr - 0.05
	var c1 := dr + 0.012
	var a := deg_to_rad(24.0)
	var x0 := DISC_X0 - 0.012
	var x1 := DISC_X1 + 0.008
	g.hexa([Vector3(x0, -sin(a) * c0, cos(a) * c0), Vector3(x1, -sin(a) * c0, cos(a) * c0), Vector3(x1, -sin(a) * c1, cos(a) * c1), Vector3(x0, -sin(a) * c1, cos(a) * c1),
		Vector3(x0, sin(a) * c0, cos(a) * c0), Vector3(x1, sin(a) * c0, cos(a) * c0), Vector3(x1, sin(a) * c1, cos(a) * c1), Vector3(x0, sin(a) * c1, cos(a) * c1)])
	g.set_paint(CAST, Geo.CLS_DARK, 0.6)
	g.hexa([Vector3(-0.02, -0.05, 0.02), Vector3(x0 + 0.004, -0.05, 0.02), Vector3(x0 + 0.004, -0.05, c0 * 0.95), Vector3(-0.02, -0.05, c0 * 0.95),
		Vector3(-0.02, 0.05, 0.02), Vector3(x0 + 0.004, 0.05, 0.02), Vector3(x0 + 0.004, 0.05, c0 * 0.95), Vector3(-0.02, 0.05, c0 * 0.95)])
	return g

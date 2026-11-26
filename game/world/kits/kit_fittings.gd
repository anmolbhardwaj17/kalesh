## Door and shop front fittings of the area kits (P2-095, split from kit_pieces.gd): the bulkhead lamp over a door
## with its light (a cone down the wall, a pool on the step and a halo, drawn additive by sign_pool.gdshader), and the
## collapsible steel gates (the owner's folding grille image as geometry). Same module frame and paint codes as
## kit_modules.gd.
extends RefCounted

const M := preload("res://world/kits/module_mesh.gd")
const P := preload("res://world/kits/kit_pieces.gd")


## A bulkhead lamp over a door, fixed under the lintel (its top at `y`, the soffit of the opening): a steel mounting
## plate and a cast hood, a frosted glass globe whose glow is brightest round the bulb (F_GLASS) and a wire guard over
## it (P2-095: the old fitting was one box with a flat white face, a white cube at night). It lights the door under it
## (the kit shader lights door leaves at night) and throws a cone of light down the wall, a pool on the step and a halo
## (door_light, drawn additive by sign_pool.gdshader).
static func bulkhead(m: M, y: float) -> void:
	m.paint(M.IRON, M.OWN, P.STEEL)
	m.box(Vector3(-0.075, y - 0.035, 0.07), Vector3(0.075, y, 0.21), false, true)
	m.box(Vector3(-0.068, y - 0.062, 0.078), Vector3(0.068, y - 0.035, 0.204), false, true)
	P._sign(m, 0, 0, P.F_GLASS)
	_glass(m, Vector3(-0.056, y - 0.19, 0.086), Vector3(0.056, y - 0.062, 0.196))
	m.paint(M.IRON, M.OWN, P.STEEL)
	for x in [-0.028, 0.028]:
		m.bar(Vector3(x, y - 0.196, 0.201), Vector3(x, y - 0.062, 0.201), 0.007)
	m.bar(Vector3(-0.06, y - 0.128, 0.201), Vector3(0.06, y - 0.128, 0.201), 0.007)
	m.bar(Vector3(-0.06, y - 0.196, 0.14), Vector3(0.06, y - 0.196, 0.14), 0.007)


## The centre of a bulkhead lamp's globe whose top is at `y` (bulkhead).
static func bulkhead_centre(y: float) -> Vector3:
	return Vector3(0.0, y - 0.126, 0.141)


## A frosted glass block: its front, sides and underside, each face with UV 0..1 (the F_GLASS glow is radial on a face).
static func _glass(m: M, lo: Vector3, hi: Vector3) -> void:
	var p := [Vector3(lo.x, lo.y, lo.z), Vector3(hi.x, lo.y, lo.z), Vector3(hi.x, lo.y, hi.z), Vector3(lo.x, lo.y, hi.z),
		Vector3(lo.x, hi.y, lo.z), Vector3(hi.x, hi.y, lo.z), Vector3(hi.x, hi.y, hi.z), Vector3(lo.x, hi.y, hi.z)]
	var u := PackedVector2Array([Vector2(0, 0), Vector2(0, 1), Vector2(1, 1), Vector2(1, 0)])
	m.quad(p[2], p[6], p[7], p[3], u)
	m.quad(p[3], p[7], p[4], p[0], u)
	m.quad(p[1], p[5], p[6], p[2], u)
	m.quad(p[0], p[1], p[2], p[3], u)


## The light of a door's bulkhead lamp (globe centre `c`) in the additive light surface (sign_pool.gdshader): a cone
## of light down the wall and the door (a soft oval whose centre lies under the lamp), a pool on the step and the
## street in front, and a halo round the globe (a quad in front of it painted black: the shader's halo kind).
static func door_light(m: M, c: Vector3) -> void:
	P.pool(m, [0.9, 1.6], [-1.1, c.y - 1.95, 1.1, c.y + 0.45])
	m.paint(M.BOARD, M.OWN, Color(0, 0, 0))
	m.front(c.x - 0.26, c.y - 0.26, c.x + 0.26, c.y + 0.26, c.z + 0.13, Rect2(0, 0, 1, 1))


## Collapsible steel gates (P2-095, the owner's decal_gate_folding_grille as geometry: an alpha cut image would need
## `discard` in the shader every kit mesh draws with). Flat channel pickets joined by scissor links, running in a
## channel track. GATE_STEEL is the dull grey paint they mostly wear.
const GATE_STEEL := Color(0.42, 0.43, 0.43)


## A collapsible gate folded open: a stack of pickets `n` deep at x0..x1 (a jamb of the opening), y0..y1, at depth z.
static func _gate_stack(m: M, x0: float, x1: float, y0: float, y1: float, z: float, n := 7) -> void:
	for i in n:
		var x := lerpf(x0, x1, float(i) / float(n - 1))
		m.bar(Vector3(x, y0, z), Vector3(x, y1, z), 0.013)
	# the folded links show as short ties across the stack every 0.4 m
	var y := y0 + 0.2
	while y < y1 - 0.1:
		m.bar(Vector3(x0, y, z + 0.009), Vector3(x1, y, z + 0.009), 0.008)
		y += 0.4


## A collapsible gate drawn across x0..x1: pickets every `step` and a pair of scissor links between each two pickets in
## tiers about 0.38 m high (flat strips in front of the pickets).
static func _gate_drawn(m: M, x0: float, x1: float, y0: float, y1: float, z: float, step := 0.1) -> void:
	var n := maxi(2, roundi((x1 - x0) / step) + 1)
	var tiers := maxi(1, roundi((y1 - y0) / 0.38))
	var th := (y1 - y0) / float(tiers)
	for i in n:
		var x := lerpf(x0, x1, float(i) / float(n - 1))
		m.bar(Vector3(x, y0, z), Vector3(x, y1, z), 0.014)
	var was := m.fine
	m.fine = true
	var zl := z + 0.011
	var w := 0.006
	for i in n - 1:
		var xa := lerpf(x0, x1, float(i) / float(n - 1))
		var xb := lerpf(x0, x1, float(i + 1) / float(n - 1))
		for k in tiers:
			var ya := y0 + th * float(k)
			var yb := ya + th
			# the two bars of an X cross a layer apart (P2-076: in one plane they fought where they cross)
			m.quad(Vector3(xa - w, ya, zl), Vector3(xa + w, ya, zl), Vector3(xb + w, yb, zl), Vector3(xb - w, yb, zl))
			m.quad(Vector3(xb - w, ya, zl + M.LAYER.STEP), Vector3(xb + w, ya, zl + M.LAYER.STEP), Vector3(xa + w, yb, zl + M.LAYER.STEP), Vector3(xa - w, yb, zl + M.LAYER.STEP))
	m.fine = was


## A shop's collapsible gate folded open at both jambs under its shutter, in its track (GB Road, the old city, Janpath).
static func _grille_fold(m: M, o := {}) -> void:
	var w: float = o.get("w", 1.3)
	var y0 := 0.19
	var y1 := 2.3
	m.paint(M.IRON, M.OWN, GATE_STEEL)
	# (P2-100: inside the jambs, behind the piers' front, kit_modules.gd SHOP_PIER_Z)
	_gate_stack(m, -w + 0.02, -w + 0.15, y0, y1, 0.21)
	_gate_stack(m, w - 0.15, w - 0.02, y0, y1, 0.21)
	m.box(Vector3(-w, y1, 0.19), Vector3(w, y1 + 0.035, 0.235), false, true)


## A collapsible gate in front of a house door (the old city galis, GB Road): its left half drawn across to the middle,
## the right half folded at the right post, in a track under the door head.
static func _grille_door(m: M, _o := {}) -> void:
	var r: Rect2 = Rect2(-0.6, 0.15, 1.2, 2.3)
	# (3.5 cm in front of the door frame, kit_modules.gd DOOR_FRAME_Z)
	var z := 0.235
	var y1 := r.end.y - 0.02
	m.paint(M.IRON, M.OWN, GATE_STEEL)
	_gate_drawn(m, r.position.x + 0.02, -0.02, r.position.y + 0.01, y1, z, 0.1)
	_gate_stack(m, r.end.x - 0.13, r.end.x - 0.02, r.position.y + 0.01, y1, z, 6)
	m.box(Vector3(r.position.x - 0.06, y1, z - 0.02), Vector3(r.end.x + 0.06, y1 + 0.035, z + 0.025), false, true)


## An outside stair up to a floor (moved from kit_pieces.gd, P2-076, to keep that file under the line limit).
## (P2-434 round 2) how far the first flight of a stair (`foot`) runs on below the floor under it, to the street
const FOOT_EXTRA_M := 0.8


static func _stair(m: M, o: Dictionary) -> void:
	# an outside stair from the floor below up to this floor, a landing across the bay, railings on the open side; the
	# first flight (`foot`) runs on down past the floor below to the street, two more steps in the same run
	var foot: bool = o.get("foot", false)
	var n := 13 if foot else 11
	var x0 := -1.35
	var x1 := 1.0
	var y0 := -M.MODULE_H - (FOOT_EXTRA_M if foot else 0.0)
	var z0 := 0.1
	var z1 := 1.0
	m.paint(M.CONCRETE, M.WALL, Color(0.8, 0.8, 0.8))
	for i in n:
		var xa := x0 + (x1 - x0) * float(i) / n
		var xb := x0 + (x1 - x0) * float(i + 1) / n
		var ya := y0 + (0.0 - y0) * float(i) / n
		var yb := y0 + (0.0 - y0) * float(i + 1) / n
		# (P2-083) a worn nosing: a small chamfer where the tread meets its riser (a FINE quad, LOD 0 only)
		m.quad(Vector3(xa, ya, z0), Vector3(xa, ya, z1), Vector3(xa, yb - 0.015, z1), Vector3(xa, yb - 0.015, z0)) # riser faces -x
		if i == n - 1:
			# the top tread is the landing's own top (P2-076: drawn twice in one plane)
			continue
		m.fine = true; m.quad(Vector3(xa, yb - 0.015, z0), Vector3(xa, yb - 0.015, z1), Vector3(xa + 0.015, yb, z1), Vector3(xa + 0.015, yb, z0)); m.fine = false
		m.quad(Vector3(xa + 0.015, yb, z0), Vector3(xa + 0.015, yb, z1), Vector3(xb, yb, z1), Vector3(xb, yb, z0)) # tread faces +y
	# the flight's underside and its outer stringer
	m.quad(Vector3(x0, y0 - 0.15, z1), Vector3(x0, y0 - 0.15, z0), Vector3(x1, -0.15, z0), Vector3(x1, -0.15, z1))
	m.quad(Vector3(x0, y0 - 0.15, z1), Vector3(x1, -0.15, z1), Vector3(x1, 0.0, z1), Vector3(x0, y0 + 0.28, z1))
	# the landing (the foot piece's, over a ground floor bay: 6 mm up and in, out of the plane of the bay's top band;
	# the upper flights' are stepped by the placement layers)
	var lx := 1.494 if foot else 1.5
	m.box(Vector3(-lx, -0.14, 0.05), Vector3(lx, 0.006 if foot else 0.0, z1 + 0.1), false, true)
	m.paint(M.IRON, M.ACCENT, P.WHITE)
	# the handrail along the flight: a slanted strip (a box from bar() would fill the flight's whole bounding box)
	var zr := z1 + 0.05
	m.quad(Vector3(x0, y0 + 0.92, zr), Vector3(x1, 0.92, zr), Vector3(x1, 0.97, zr), Vector3(x0, y0 + 0.97, zr))
	m.quad(Vector3(x0, y0 + 0.97, zr), Vector3(x1, 0.97, zr), Vector3(x1, 0.97, zr - 0.04), Vector3(x0, y0 + 0.97, zr - 0.04))
	m.quad(Vector3(x0, y0 + 0.5, zr), Vector3(x1, 0.5, zr), Vector3(x1, 0.53, zr), Vector3(x0, y0 + 0.53, zr))
	for f in [0.0, 0.5, 1.0]:
		var x := lerpf(x0, x1, f)
		var y := lerpf(y0, 0.0, f)
		m.bar(Vector3(x, y, z1 + 0.02), Vector3(x, y + 0.95, z1 + 0.02), 0.035)
	m.railing(-1.5, 1.5, 0.0, 0.95, z1 + 0.09, 0.16)

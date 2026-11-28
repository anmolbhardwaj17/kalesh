## The Diwan-i-Aam, the hall of public audience inside the Red Fort (P2-364), from the dated photos (harness/design/
## reference/reality/lm_fort_diwan_i_aam: 2023 front across the lawn, 2024 and 2025 inside): a long open hall of red
## sandstone on a plinth with steps, its front an arcade of nine cusped arches on paired piers, three bays deep inside
## (rows of piers and cusped arches carrying a flat roof), its short sides open three bays, its back a solid wall with
## the white marble throne canopy under a curved bangla roof in the middle, a chhajja, a parapet and a chhatri at each
## front corner.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const F := preload("res://world/landmarks/recipes/red_fort_facade.gd")
const FloodLight := preload("res://world/landmarks/flood_light.gd")

## (P2-422: the fort's one stone, a shade lighter as the hall's inner face was; it was its own brighter orange)
const INSIDE := F.RED_LIGHT
const ROOF := Color("#a99786")


## Builds the hall on footprint `b`; `front` the compass bearing its arcade faces (the Naubat Khana side, west).
## Returns the front side's frame for the floods ({a, b, len, o}).
static func build(m: KitMesh, b: Dictionary, front_deg: float, lod: int) -> Dictionary:
	var p := F.poly(b.ring)
	if p.size() < 3:
		return {}
	var rs := F.rects(p)
	if rs.is_empty():
		return {}
	var r: Dictionary = rs[0]
	for q: Dictionary in rs:
		if float(q.lu) * float(q.lv) > float(r.lu) * float(r.lv):
			r = q
	# the hall's frame: x across the front (its length), z from the front (0) to the back (depth)
	var want := Vector2(sin(deg_to_rad(front_deg)), -cos(deg_to_rad(front_deg)))
	var u: Vector2 = r.u
	var v := Vector2(-u.y, u.x)
	# (round 1: the hall on the largest rectangle left the rest of the footprint as solid blocks to the roof, hiding
	# the arcade) the hall stands on the footprint's whole box along its axes
	var lo := Vector2(INF, INF)
	var hi := -lo
	for q in p:
		lo = lo.min(Vector2(q.dot(u), q.dot(v)))
		hi = hi.max(Vector2(q.dot(u), q.dot(v)))
	r = {"u": u, "lu": hi.x - lo.x, "lv": hi.y - lo.y, "c": u * (lo.x + hi.x) * 0.5 + v * (lo.y + hi.y) * 0.5}
	rs = [r]
	var lu: float = r.lu
	var lv: float = r.lv
	# the front is the long side facing `want` most
	var out := v if absf(v.dot(want)) >= absf(u.dot(want)) else u
	if out.dot(want) < 0.0:
		out = -out
	var along := Vector2(-out.y, out.x)
	var width := lu if absf(out.dot(v)) > 0.5 else lv
	var depth := lv if absf(out.dot(v)) > 0.5 else lu
	var c: Vector2 = r.c
	var y0 := float(b.base)
	var plinth := 1.3
	var y := y0 + plinth
	var h := 9.6
	# a frame at the front's left corner: x along the front, -z out of it
	var o3 := Vector3(out.x, 0, out.y)
	var basis := Basis(Vector3.UP, atan2(-along.y, along.x))
	if (basis * Vector3(0, 0, -1)).dot(o3) < 0.0:
		along = -along
		basis = Basis(Vector3.UP, atan2(-along.y, along.x))
	var corner := c + out * depth * 0.5 - along * width * 0.5
	var xf := Transform3D(basis, Vector3(corner.x, 0, corner.y))
	# plinth with steps across the front
	m.use(m.part, "matte")
	var pl := Geometry2D.offset_polygon(p, 1.8, Geometry2D.JOIN_MITER)
	m.prism(pl[0] if pl.size() == 1 else p, y0 - 0.8, y, F.RED_LIGHT.darkened(0.04), F.RED_LIGHT, false)
	# (P2-661) the plinth's lip holds the lawn floods' light off the hall's floor and back wall
	if lod == 0:
		FloodLight.note_edge(m, pl[0] if pl.size() == 1 else p, y)
	F.solids(m, p, y0 - 0.8, y)
	# the other rectangles of the footprint (an annexe behind) stand as solid red blocks to the roof
	for q: Dictionary in rs:
		if q == r:
			continue
		var qu: Vector2 = q.u
		var qv := Vector2(-qu.y, qu.x)
		var qc: Vector2 = q.c
		var poly := PackedVector2Array()
		for s: Vector2 in [Vector2(-1, -1), Vector2(1, -1), Vector2(1, 1), Vector2(-1, 1)]:
			poly.append(qc + qu * s.x * float(q.lu) * 0.5 + qv * s.y * float(q.lv) * 0.5)
		m.prism(poly, y, y + h - 0.4, F.RED, ROOF, false)
	m.push(xf)
	var bays_x := 9
	var bays_z := 3
	var bx := width / float(bays_x)
	var bz := depth / float(bays_z)
	if lod >= 2:
		# a box with the arcade drawn dark on its front
		m.prism(_rect(0, 0, width, depth), y, y + h, F.RED, ROOF, false)
		m.pop()
		return {"a": corner, "b": corner + along * width, "len": width, "o": out}
	if m.collide:
		# the piers' row along the back wall and the roof slab: the player walks into the hall
		m.solid(Vector3(width * 0.5, y + h - 0.6, depth * 0.5), Vector3(width, 1.2, depth))
		m.solid(Vector3(width * 0.5, y + h * 0.5, depth - 0.5), Vector3(width, h, 1.0))
	# the roof slab with its soffit, the chhajja, the parapet
	m.prism(_rect(0, 0, width, depth), y + h - 1.2, y + h, F.RED, ROOF, false)
	m.cap(_rect(0, 0, width, depth), y + h - 1.2, INSIDE.darkened(0.15), false)
	F.chhajja(m, _rect(0, 0, width, depth), y + h - 1.5, 1.1, F.RED_DARK, lod)
	var rect_sides := F.sides(_rect(0, 0, width, depth))
	F.parapet(m, rect_sides, y + h, 1.0, 0.4, F.RED)
	for s: Dictionary in rect_sides:
		var so: Vector2 = s.o
		var a: Vector2 = s.a - so * 0.2
		var bb: Vector2 = s.b - so * 0.2
		Parts.merlons(m, Vector3(a.x, y + h + 1.0, a.y), Vector3(bb.x, y + h + 1.0, bb.y), Vector3(so.x, 0, so.y), 0.7, 0.8, 0.3, lod, F.RED)
	# the back wall, solid, and the throne canopy before it
	F._quad(m, Vector3(0, y, depth - 0.6), Vector3(width, y, depth - 0.6), Vector3(width, y + h - 1.2, depth - 0.6), Vector3(0, y + h - 1.2, depth - 0.6), INSIDE, Vector3(0, 0, -1))
	F._quad(m, Vector3(width, y, depth), Vector3(0, y, depth), Vector3(0, y + h, depth), Vector3(width, y + h, depth), F.RED, Vector3(0, 0, 1))
	_throne(m, Vector3(width * 0.5, y, depth - 0.6), lod)
	# the piers in rows from the front to the back wall (the last row is the wall itself), every arch on cusped arches
	var spring := 4.6
	var ow := bx - 1.1
	var bzz := (depth - 1.2) / float(bays_z)
	for i in bays_x + 1:
		for j in bays_z:
			_pier(m, Vector3(bx * i, y, 0.55 + bzz * j), 1.05 if j == 0 or i == 0 or i == bays_x else 0.8, h - 1.2, lod)
	var head := F.cusped(ow, spring, ow * 0.55, 7, ow * 0.09) if lod == 0 else F.pointed(ow, spring, ow * 0.5, 3)
	for j in bays_z:
		for i in bays_x:
			_spandrel(m, Transform3D(Basis.IDENTITY, Vector3(bx * (i + 0.5), y, 0.55 + bzz * j)), bx, h - 1.2, head, j == 0, lod)
	var sw := bzz - 1.1
	var shead := F.cusped(sw, spring, sw * 0.55, 7, sw * 0.09) if lod == 0 else F.pointed(sw, spring, sw * 0.5, 3)
	for j in bays_z:
		for side: float in [0.0, width]:
			var t := Transform3D(Basis(Vector3.UP, PI * 0.5 if side == 0.0 else -PI * 0.5), Vector3(side, y, 0.55 + bzz * (j + 0.5)))
			_spandrel(m, t, bzz, h - 1.2, shead, true, lod)
	# steps up the plinth across the middle of the front
	var n := 7
	for k in n:
		var hh := plinth * float(k + 1) / float(n)
		var zz := -1.8 - 0.32 * (n - k) + 0.16
		m.box(Vector3(width * 0.5, y0 + hh * 0.5 - 0.2, zz), Vector3(minf(width * 0.3, 14.0), hh + 0.4, 0.34), F.RED_LIGHT, 0.0, false, true)
	# the two front chhatris
	if lod <= 2:
		for cx: float in [1.6, width - 1.6]:
			Parts.chhatri(m, Vector3(cx, y + h + 1.0, 1.6), 1.6, 5.0, maxi(lod, 1), F.RED, F.RED_LIGHT, 6, true)
	m.pop()
	return {"a": corner, "b": corner + along * width, "len": width, "o": out, "ring": _box_ring(corner, along, out, width, depth)}


## (P2-661) The hall's box in the landmark's frame as a ring of [x, z] (the hall stands on its footprint's whole box;
## its floods go round this box, not round the footprint, whose notches put them inside the hall).
static func _box_ring(corner: Vector2, along: Vector2, out: Vector2, width: float, depth: float) -> Array:
	var out_ring: Array = []
	for q: Vector2 in [corner, corner + along * width, corner + along * width - out * depth, corner - out * depth]:
		out_ring.append([q.x, q.y])
	return out_ring


static func _rect(x0: float, z0: float, x1: float, z1: float) -> PackedVector2Array:
	return PackedVector2Array([Vector2(x0, z0), Vector2(x1, z0), Vector2(x1, z1), Vector2(x0, z1)])


## A pier (a square shaft with a base and a capital band), centred at c on the floor, `w` wide, `h` tall.
static func _pier(m: KitMesh, c: Vector3, w: float, h: float, lod: int) -> void:
	m.box(c + Vector3(0, h * 0.5, 0), Vector3(w, h, w), F.RED, 0.0, false, true)
	# (P2-661) the pier holds back the light of the floods on the lawn from the bays and the back wall behind it
	if lod == 0:
		FloodLight.note_occluder(m, m.xf * c, w * 0.6, (m.xf * (c + Vector3(0, h, 0))).y)
	if lod == 0:
		m.box(c + Vector3(0, 0.3, 0), Vector3(w + 0.24, 0.6, w + 0.24), F.RED_LIGHT, 0.0, false, false)
		m.box(c + Vector3(0, 4.35, 0), Vector3(w + 0.2, 0.3, w + 0.2), F.RED_LIGHT, 0.0, false, false)


## The wall over an arch between two piers in frame `t` (x across the bay, centred; the arch's face at z = 0): the
## panel from the arch head to the roof's soffit, both faces (it is seen from the lawn and from inside the hall), and
## the arch's frame on the outer face of a front arch.
static func _spandrel(m: KitMesh, t: Transform3D, bw: float, h: float, head: PackedVector2Array, front: bool, lod: int) -> void:
	m.push(t)
	var hw := bw * 0.5
	var outline := PackedVector2Array([Vector2(-hw, 0)])
	outline.append_array(head)
	outline.append_array([Vector2(hw, 0), Vector2(hw, h), Vector2(-hw, h)])
	m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, -0.3)))
	m.face(outline, F.RED)
	m.pop()
	m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(0, 0, 0.3)))
	m.face(outline, INSIDE)
	m.pop()
	if lod == 0:
		# the soffit of the arch between its two faces
		for k in head.size() - 1:
			var a := head[k]
			var b := head[k + 1]
			F._quad(m, Vector3(a.x, a.y, -0.3), Vector3(b.x, b.y, -0.3), Vector3(b.x, b.y, 0.3), Vector3(a.x, a.y, 0.3), INSIDE.darkened(0.08), Vector3(-(a + b).x, -1.0, 0))
	m.pop()


## The throne canopy: a white marble dais and a canopy on four columns under a curved bangla roof, against the back
## wall, its foot at c.
static func _throne(m: KitMesh, c: Vector3, lod: int) -> void:
	var keep := m.mat
	m.use(m.part, "marble")
	m.box(c + Vector3(0, 1.1, -1.6), Vector3(4.6, 2.2, 3.2), F.MARBLE, 0.0, false, false)
	for q: Vector2 in [Vector2(-1.9, -3.0), Vector2(1.9, -3.0), Vector2(-1.9, -0.4), Vector2(1.9, -0.4)]:
		m.box(c + Vector3(q.x, 3.3, q.y), Vector3(0.36, 2.2, 0.36), F.MARBLE, 0.0, false, false)
	# the bangla roof: a slab bowed up in the middle, its eaves curving down at the ends
	var n := 8 if lod == 0 else 4
	for k in n:
		var a := -2.6 + 5.2 * k / n
		var b := -2.6 + 5.2 * (k + 1) / n
		var ya := 4.4 + 0.7 * (1.0 - pow(a / 2.6, 2.0))
		var yb := 4.4 + 0.7 * (1.0 - pow(b / 2.6, 2.0))
		F._quad(m, c + Vector3(a, ya, -3.5), c + Vector3(b, yb, -3.5), c + Vector3(b, yb, 0.0), c + Vector3(a, ya, 0.0), F.MARBLE, Vector3(0, 1, 0))
		F._quad(m, c + Vector3(a, ya, -3.5), c + Vector3(b, yb, -3.5), c + Vector3(b, yb - 0.25, -3.5), c + Vector3(a, ya - 0.25, -3.5), F.MARBLE_SHADE, Vector3(0, 0, -1))
	m.use(m.part, keep)

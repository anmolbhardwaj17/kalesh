## The roof of the Digambar Jain Lal Mandir (P2-433; look-judge PD-01 2026-11-25 v25 to v27: from the top view at
## 320 m "a plain red box ... no parapet, tanks or roof detail"). The recipe used to cap its walls at the parapet's top,
## so from above the temple was one flat red slab with the spires as dark marks. Now, as the satellite shows a Delhi
## flat roof: a terrace one storey band over the walls, in sun-faded red lime with damp patches at its drains; a
## parapet round it (a wall 0.3 m thick with a lighter coping, small kanguras along its top near and middle); the
## corner chhatris on pedestals at the parapet corners; and what every Delhi roof carries, a stair room (mumty) with its
## door and two black water tanks on a steel stand, set at the back clear of the spires. A place of worship (respect
## rule, GAME.md): plain service fittings only, nothing on the roof that mocks or crowds it.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const Fill := preload("res://world/landmarks/parts_fill.gd")

## The terrace: sun-faded red lime; its damp at the drains; the coping and the kanguras.
const TERRACE := Color("#93564a")
const DAMP := Color("#6a3c31")
const FADED := Color("#a06656")
const COPING := Color("#d9b49a")
## The black polyethylene tanks and their steel stand.
const TANK := Color("#26272a")
const STEEL := Color("#5e5b56")
## The parapet's thickness (m) and how far its coping stands out over both faces.
const PARAPET_T := 0.3
const COPING_OUT := 0.04
## How far a stain stands off the terrace (m): over the layer step of game/world/kits/layers.gd.
const LAYER_Z := 0.006
## How far in from both sides of a corner a chhatri stands (m; the recipe's corner chhatris of radius 1.3).
const CHHATRI_IN := 1.6


## The terrace at `y0` over `ring` (the caller's trim band caps it), the parapet to `y1` along `outline` (the ring as
## the walls below draw it: chamfered at the near level), the fittings. `spires` are the recipe's spire spots ({c, w});
## `entry` the entrance side ({a, b, n}) or empty. Returns the corners the chhatris stand on (on their pedestals).
static func build(m: KitMesh, ring: PackedVector2Array, outline: PackedVector2Array, y0: float, y1: float, wall: Color, trim: Color, lod: int, spires: Array, entry: Dictionary) -> Array:
	var inner := _inset(outline, PARAPET_T)
	_parapet(m, outline, inner, y0, y1, wall, lod)
	if lod <= 1:
		_stains(m, inner, y0, lod)
	var corners := []
	for q in ring:
		var c := _corner_in(ring, q, CHHATRI_IN)
		if c != Vector2.INF:
			corners.append(c)
			# the chhatri's pedestal: a square pier on the terrace inside the parapet corner, to the coping's height
			m.prism(_square(c, 1.0), y0, y1, wall, COPING.darkened(0.06), false)
	if lod <= 2:
		_fittings(m, ring, y0, lod, spires, entry, wall, trim)
	return corners


## The parapet: the outer face carries on the wall below, the inner face looks over the terrace, the coping on top
## stands a little proud of both; small pointed kanguras along it at the near and middle levels.
static func _parapet(m: KitMesh, ring: PackedVector2Array, inner: PackedVector2Array, y0: float, y1: float, wall: Color, lod: int) -> void:
	var n := ring.size()
	var ccw := KitMesh._area(ring) < 0.0
	var cy := y1 - 0.08
	var out_r := _inset(ring, -COPING_OUT)
	var in_r := _inset(ring, PARAPET_T + COPING_OUT)
	for k in n:
		var a := ring[k]
		var b := ring[(k + 1) % n]
		var ia := inner[k]
		var ib := inner[(k + 1) % n]
		# outer face (out of the ring) and inner face (into it), up to the coping's foot
		_wall_quad(m, a, b, y0, cy, wall, ccw)
		_wall_quad(m, ib, ia, y0, cy, wall.darkened(0.08), ccw)
		# the coping: a flat band from just outside the outer face to just inside the inner face, its edges down 8 cm
		var oa := out_r[k]
		var ob := out_r[(k + 1) % n]
		var na := in_r[k]
		var nb := in_r[(k + 1) % n]
		_flat(m, oa, ob, nb, na, y1, COPING, ccw)
		_wall_quad(m, oa, ob, cy, y1, COPING.darkened(0.1), ccw)
		_wall_quad(m, nb, na, cy, y1, COPING.darkened(0.14), ccw)
		_flat_down(m, oa, ob, a, b, cy, COPING.darkened(0.3), ccw)
		_flat_down(m, ia, ib, na, nb, cy, COPING.darkened(0.3), ccw)
		if lod <= 1:
			var mid_a := (a + ia) * 0.5
			var mid_b := (b + ib) * 0.5
			var o2 := (a - ia).normalized()
			# (one band with their mean height in the middle distance: a kangura is under a pixel there)
			Parts.merlons(m, Vector3(mid_a.x, y1, mid_a.y), Vector3(mid_b.x, y1, mid_b.y), Vector3(o2.x, 0, o2.y), 0.34, 0.42, 0.2, 0 if lod == 0 else 2, COPING.darkened(0.04))


## A vertical quad from a to b between heights y0 and y1, facing out of a ring that runs `ccw` seen from above.
static func _wall_quad(m: KitMesh, a: Vector2, b: Vector2, y0: float, y1: float, col: Color, ccw: bool) -> void:
	if ccw:
		m.quad(Vector3(a.x, y0, a.y), Vector3(b.x, y0, b.y), Vector3(b.x, y1, b.y), Vector3(a.x, y1, a.y), col)
	else:
		m.quad(Vector3(b.x, y0, b.y), Vector3(a.x, y0, a.y), Vector3(a.x, y1, a.y), Vector3(b.x, y1, b.y), col)


## A flat quad at height y facing up.
static func _flat(m: KitMesh, a: Vector2, b: Vector2, c: Vector2, d: Vector2, y: float, col: Color, _ccw: bool) -> void:
	m.cap(PackedVector2Array([a, b, c, d]), y, col, true)


## A flat quad at height y facing down (the coping's soffit over each face).
static func _flat_down(m: KitMesh, a: Vector2, b: Vector2, c: Vector2, d: Vector2, y: float, col: Color, _ccw: bool) -> void:
	m.cap(PackedVector2Array([a, b, d, c]), y, col, false)


## The terrace's wear: damp round the drains (a spout through the parapet on some sides, where the water stands),
## sun-faded patches in the open.
static func _stains(m: KitMesh, inner: PackedVector2Array, y0: float, lod: int) -> void:
	var c := Vector2.ZERO
	for q in inner:
		c += q
	c /= float(inner.size())
	var seg := 12 if lod == 0 else 8
	var ccw := KitMesh._area(inner) < 0.0
	for k in inner.size():
		var a := inner[k]
		var b := inner[(k + 1) % inner.size()]
		var h := _h(a.x * 0.71 + b.y * 1.3)
		if h > 0.35 and a.distance_to(b) > 8.0:
			var at := a.lerp(b, 0.3 + 0.4 * h) + _normal_in(a, b, ccw) * 1.0
			_up_blob(m, at, 1.3 + 0.8 * h, 0.9 + 0.6 * h, y0, DAMP, TERRACE, h * 9.0, seg)
	for k in 5:
		var h := _h(float(k) * 3.7 + c.x)
		var at := c + Vector2(cos(float(k) * 2.4) * (4.0 + 6.0 * h), sin(float(k) * 2.4) * (5.0 + 7.0 * h))
		if Geometry2D.is_point_in_polygon(at, inner) and _clear(inner, at) > 3.0:
			_up_blob(m, at, 2.6 + 1.8 * h, 1.8 + 1.4 * h, y0, FADED, TERRACE, h * 5.0 + 1.0, seg)


## A Fill.blob lying on the terrace, facing up.
static func _up_blob(m: KitMesh, at: Vector2, rx: float, ry: float, y0: float, core: Color, rim: Color, seed: float, seg: int) -> void:
	m.push(Transform3D(Basis(Vector3.RIGHT, PI * 0.5), Vector3(at.x, y0 + LAYER_Z, at.y)))
	Fill.blob(m, Vector2.ZERO, rx, ry, 0.0, core, rim, seed, 0.0, seg)
	m.pop()


## The stair room and the tanks at the back of the terrace, away from the entrance side and clear of the spires.
static func _fittings(m: KitMesh, ring: PackedVector2Array, y0: float, lod: int, spires: Array, entry: Dictionary, wall: Color, trim: Color) -> void:
	var c := Vector2.ZERO
	for q in ring:
		c += q
	c /= float(ring.size())
	var along := Vector2(1, 0)
	var inward := Vector2(0, 1)
	if not entry.is_empty():
		along = ((entry.b as Vector2) - (entry.a as Vector2)).normalized()
		inward = -(entry.n as Vector2)
	# the back strip: past the middle, away from the entrance
	var depth := 0.0
	for q in ring:
		depth = maxf(depth, (q - c).dot(inward))
	var back := c + inward * maxf(3.0, depth - 6.5)
	var mumty := _free(ring, spires, back - along * 6.0, 1.7)
	if mumty != Vector2.INF:
		_mumty(m, mumty, along, inward, y0, lod, wall, trim)
	var tanks := _free(ring, spires, back + along * 6.5, 2.4)
	if tanks != Vector2.INF:
		_tanks(m, tanks, along, y0, lod)


## `want` if a square of half side `r` there stays 1 m inside the parapet and clear of the spires, else INF.
static func _free(ring: PackedVector2Array, spires: Array, want: Vector2, r: float) -> Vector2:
	if not Geometry2D.is_point_in_polygon(want, ring) or _clear(ring, want) < r * 1.42 + PARAPET_T + 1.0:
		return Vector2.INF
	for sp: Dictionary in spires:
		if want.distance_to(sp.c as Vector2) < float(sp.w) * 0.62 * 1.42 + r * 1.42 + 1.0:
			return Vector2.INF
	return want


## The stair room: a 3 by 3.2 m room 2.5 m tall in the temple's red, a lighter coping, its door to the terrace.
static func _mumty(m: KitMesh, at: Vector2, along: Vector2, inward: Vector2, y0: float, lod: int, wall: Color, trim: Color) -> void:
	var poly := PackedVector2Array()
	for q in [Vector2(-1.5, -1.6), Vector2(1.5, -1.6), Vector2(1.5, 1.6), Vector2(-1.5, 1.6)]:
		poly.append(at + along * q.x + inward * q.y)
	m.prism(poly, y0, y0 + 2.5, wall.darkened(0.04), TERRACE.lightened(0.04), false)
	if lod <= 1:
		m.prism(_inset(poly, -0.05), y0 + 2.5, y0 + 2.62, COPING.darkened(0.05), COPING.darkened(0.02), false)
		# the door on the side facing the entrance (toward the spires): a dark leaf 4 mm proud of the wall
		var face := at - inward * (1.6 + 0.004)
		# (a frame turned by t takes local -z to (-sin t, 0, -cos t): the leaf faces away from `inward`)
		m.push(Transform3D(Basis(Vector3.UP, atan2(inward.x, inward.y)), Vector3(face.x, y0, face.y)))
		m.quad(Vector3(0.45, 0.0, 0.0), Vector3(-0.45, 0.0, 0.0), Vector3(-0.45, 2.05, 0.0), Vector3(0.45, 2.05, 0.0), Color("#4a3426"))
		m.pop()


## Two black 1,000 litre tanks on a low steel stand.
static func _tanks(m: KitMesh, at: Vector2, along: Vector2, y0: float, lod: int) -> void:
	var stand := 0.45
	var poly := PackedVector2Array()
	var side := Vector2(-along.y, along.x)
	for q in [Vector2(-1.9, -0.8), Vector2(1.9, -0.8), Vector2(1.9, 0.8), Vector2(-1.9, 0.8)]:
		poly.append(at + along * q.x + side * q.y)
	if lod == 0:
		# the stand: four legs and a slab of steel angle
		for q in poly:
			var leg := q + (at - q).normalized() * 0.15
			m.box(Vector3(leg.x, y0 + stand * 0.5, leg.y), Vector3(0.06, stand, 0.06), STEEL, 0.0, false, false)
		m.prism(poly, y0 + stand - 0.06, y0 + stand, STEEL, STEEL.lightened(0.05), false)
	else:
		m.prism(poly, y0, y0 + stand, STEEL.darkened(0.2), STEEL, false)
	for s: float in [-0.95, 0.95]:
		var p := at + along * s
		var c3 := Vector3(p.x, y0 + stand, p.y)
		var segs := Parts.seg(lod, 16)
		m.cyl(c3, 0.62, 1.05, segs, TANK, 1.0, false)
		# the domed lid and its cap
		m.lathe(PackedVector2Array([Vector2(0.62, 1.05), Vector2(0.45, 1.22), Vector2(0.18, 1.28), Vector2(0.18, 1.34), Vector2(0.0, 1.34)]), segs, c3, TANK.lightened(0.06))
		if lod == 0:
			# the moulded ribs of the tank
			for y: float in [0.3, 0.65]:
				m.cyl(c3 + Vector3(0, y, 0), 0.635, 0.06, segs, TANK.lightened(0.1), 1.0, false)


## The ring moved `d` m inward along each corner's bisector (negative: outward), in the ring's own order.
static func _inset(ring: PackedVector2Array, d: float) -> PackedVector2Array:
	var n := ring.size()
	var ccw := KitMesh._area(ring) < 0.0
	var out := PackedVector2Array()
	for k in n:
		var p := ring[(k - 1 + n) % n]
		var q := ring[k]
		var r := ring[(k + 1) % n]
		var n1 := _normal_in(p, q, ccw)
		var n2 := _normal_in(q, r, ccw)
		var bis := (n1 + n2)
		var cosh := maxf(0.35, bis.length() * 0.5)
		out.append(q + bis.normalized() * d / cosh)
	return out


## The inward normal of edge a to b of a ring that runs `ccw` seen from above (x east, z south).
static func _normal_in(a: Vector2, b: Vector2, ccw: bool) -> Vector2:
	var t := (b - a).normalized()
	# counter-clockwise from above (negative shoelace in x, z): the inside is on the left of the walk
	var left := Vector2(t.y, -t.x)
	return left if ccw else -left


## A corner pulled `by` m in along its bisector (the pedestal of a chhatri); INF for a flat corner.
static func _corner_in(ring: PackedVector2Array, q: Vector2, by: float) -> Vector2:
	var k := ring.find(q)
	var p := ring[(k - 1 + ring.size()) % ring.size()]
	var r := ring[(k + 1) % ring.size()]
	var d1 := (p - q).normalized()
	var d2 := (r - q).normalized()
	if absf(d1.dot(d2)) > 0.6:
		return Vector2.INF
	return q + (d1 + d2).normalized() * by * 1.41


static func _clear(ring: PackedVector2Array, c: Vector2) -> float:
	var d := INF
	for k in ring.size():
		var q := Geometry2D.get_closest_point_to_segment(c, ring[k], ring[(k + 1) % ring.size()])
		d = minf(d, c.distance_to(q))
	return d if Geometry2D.is_point_in_polygon(c, ring) else -d


static func _square(c: Vector2, h: float) -> PackedVector2Array:
	return PackedVector2Array([c + Vector2(-h, -h), c + Vector2(h, -h), c + Vector2(h, h), c + Vector2(-h, h)])


static func _h(x: float) -> float:
	return fposmod(sin(x * 12.9898 + 4.1) * 43758.5453, 1.0)

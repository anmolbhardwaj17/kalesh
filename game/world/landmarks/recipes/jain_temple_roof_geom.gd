## Plan geometry shared by the Lal Mandir's roof files (P2-433 round 2: jain_temple_roof.gd, its wear and its
## fittings): rings moved in, distances to an outline, a stable hash, flat marks lying on the terrace. Plan points are
## (x, z) of the landmark frame, x east, z south. Pure.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Fill := preload("res://world/landmarks/parts_fill.gd")

## The terrace (sRGB vertex colour): sun-faded red lime over brick tiles, a little greyed by the city's dust (lighter
## than the walls: round 2, "a dark maroon square at night"; the marks of the wear fade into it).
const TERRACE := Color("#a07266")


## The ring moved `d` m inward along each corner's bisector (negative: outward), in the ring's own order.
static func inset(ring: PackedVector2Array, d: float) -> PackedVector2Array:
	var n := ring.size()
	var ccw := KitMesh._area(ring) < 0.0
	var out := PackedVector2Array()
	for k in n:
		var p := ring[(k - 1 + n) % n]
		var q := ring[k]
		var r := ring[(k + 1) % n]
		var bis := normal_in(p, q, ccw) + normal_in(q, r, ccw)
		var cosh := maxf(0.35, bis.length() * 0.5)
		out.append(q + bis.normalized() * d / cosh)
	return out


## The inward normal of edge a to b of a ring that runs `ccw` seen from above (x east, z south).
static func normal_in(a: Vector2, b: Vector2, ccw: bool) -> Vector2:
	var t := (b - a).normalized()
	# counter-clockwise from above (negative shoelace in x, z): the inside is on the left of the walk
	var left := Vector2(t.y, -t.x)
	return left if ccw else -left


## The distance from c to the ring's outline (negative outside).
static func clear(ring: PackedVector2Array, c: Vector2) -> float:
	var d := INF
	for k in ring.size():
		var q := Geometry2D.get_closest_point_to_segment(c, ring[k], ring[(k + 1) % ring.size()])
		d = minf(d, c.distance_to(q))
	return d if Geometry2D.is_point_in_polygon(c, ring) else -d


## Whether a disc of radius r at c stays `margin` m inside `ring` and off every keep-out disc ([[centre, radius]]).
static func fits(ring: PackedVector2Array, keep_out: Array, c: Vector2, r: float, margin := 0.0) -> bool:
	if clear(ring, c) < r + margin:
		return false
	for k: Array in keep_out:
		if c.distance_to(k[0] as Vector2) < r + float(k[1]):
			return false
	return true


static func square(c: Vector2, hs: float) -> PackedVector2Array:
	return PackedVector2Array([c + Vector2(-hs, -hs), c + Vector2(hs, -hs), c + Vector2(hs, hs), c + Vector2(-hs, hs)])


## A rectangle about c: `along` half `a`, its side half `b`.
static func rect(c: Vector2, along: Vector2, a: float, b: float) -> PackedVector2Array:
	var side := Vector2(-along.y, along.x)
	return PackedVector2Array([c - along * a - side * b, c + along * a - side * b, c + along * a + side * b, c - along * a + side * b])


## A stable hash 0..1 of a number.
static func h(x: float) -> float:
	return fposmod(sin(x * 12.9898 + 4.1) * 43758.5453, 1.0)


## A flat quad at height y facing up with a colour per corner (plan points a b c d in either winding).
static func up_quad(m: KitMesh, a: Vector2, b: Vector2, c: Vector2, d: Vector2, y: float, ca: Color, cb: Color, cc: Color, cd: Color) -> void:
	var z := Vector2.ZERO
	var a3 := Vector3(a.x, y, a.y)
	var b3 := Vector3(b.x, y, b.y)
	var c3 := Vector3(c.x, y, c.y)
	var d3 := Vector3(d.x, y, d.y)
	# counter-clockwise from above: (b - a) x (c - a) points up
	if (b3 - a3).cross(c3 - a3).y > 0.0:
		m.quad_uv(a3, b3, c3, d3, z, z, z, z, ca, cb, cc, cd)
	else:
		m.quad_uv(d3, c3, b3, a3, z, z, z, z, cd, cc, cb, ca)


## A soft mark lying on the terrace at height y (Fill.blob: the core colour in the middle, the rim the terrace's own, no
## edge), rx along `yaw` (radians from +x toward -z), ry across it.
static func up_blob(m: KitMesh, at: Vector2, rx: float, ry: float, y: float, core: Color, rim: Color, seed: float, seg: int, yaw := 0.0) -> void:
	m.push(Transform3D(Basis(Vector3.UP, yaw) * Basis(Vector3.RIGHT, PI * 0.5), Vector3(at.x, y, at.y)))
	Fill.blob(m, Vector2.ZERO, rx, ry, 0.0, core, rim, seed, 0.0, seg)
	m.pop()

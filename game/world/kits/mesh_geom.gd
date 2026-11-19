## The plane geometry of the mesh finish step (P2-076 round 3, mesh_finish.gd): a face's 2D frame, convex clips and
## differences of polygons in it, and the quick tests that two faces only touch. Pure: safe on a worker thread.
extends RefCounted

## The least overlap width the audit counts (mesh_finish.gd MIN_WIDTH).
const MIN_WIDTH := 5e-4


static func apart(p: PackedVector2Array, r: PackedVector2Array, k := 1.0) -> bool:
	var s := (p[1] - p[0]).cross(p[2] - p[0])
	if absf(s) < 1e-12:
		return true
	var sg := 1.0 if s > 0.0 else -1.0
	for i in 3:
		var a := p[i]
		var e := p[(i + 1) % 3] - a
		var l := e.length()
		if l <= 0.0:
			continue
		var lim := MIN_WIDTH * k * l
		if sg * e.cross(r[0] - a) <= lim and sg * e.cross(r[1] - a) <= lim and sg * e.cross(r[2] - a) <= lim:
			return true
	return false


## Two unit axes in the plane of normal `n` (the face's 2D frame).
static func basis(n: Vector3) -> Array:
	var u := n.cross(Vector3.UP if absf(n.y) < 0.9 else Vector3.RIGHT).normalized()
	return [u, n.cross(u)]


## Points in a face's 2D frame (axes `frame`, origin `o`).
static func flat(pts: Array, o: Vector3, frame: Array) -> PackedVector2Array:
	var out := PackedVector2Array()
	for p: Vector3 in pts:
		out.append(Vector2((frame[0] as Vector3).dot(p - o), (frame[1] as Vector3).dot(p - o)))
	return out


static func ccw(p: PackedVector2Array) -> PackedVector2Array:
	var s := 0.0
	for k in p.size():
		s += p[k].cross(p[(k + 1) % p.size()])
	if s < 0.0:
		p.reverse()
	return p


## The convex polygon `p` minus the convex polygon `w` (both counter-clockwise): convex pieces, none with a hole.
static func minus(p: PackedVector2Array, w: PackedVector2Array) -> Array[PackedVector2Array]:
	var out: Array[PackedVector2Array] = []
	var rest := p
	for i in w.size():
		var e0 := w[i]
		var e1 := w[(i + 1) % w.size()]
		var outside := half(rest, e1, e0)
		if area(outside) > 1e-9:
			out.append(outside)
		rest = half(rest, e0, e1)
		if rest.size() < 3:
			return out
	return out


## The part of the convex polygon `p` left of the line a to b (Sutherland-Hodgman, one edge).
static func half(p: PackedVector2Array, a: Vector2, b: Vector2) -> PackedVector2Array:
	var out := PackedVector2Array()
	var e := b - a
	for i in p.size():
		var c := p[i]
		var n := p[(i + 1) % p.size()]
		var sc := e.cross(c - a)
		var sn := e.cross(n - a)
		if sc >= 0.0:
			out.append(c)
		if (sc >= 0.0) != (sn >= 0.0):
			out.append(c.lerp(n, sc / (sc - sn)))
	return out


static func area(p: PackedVector2Array) -> float:
	var s := 0.0
	for k in p.size():
		s += p[k].cross(p[(k + 1) % p.size()])
	return absf(s) * 0.5


## Two faces of one quad (two corners in common) meet at their shared edge and never overlap.
static func shares_edge(idx: PackedInt32Array, a: int, b: int) -> bool:
	var n := 0
	for i in 3:
		var v := idx[a * 3 + i]
		if v == idx[b * 3] or v == idx[b * 3 + 1] or v == idx[b * 3 + 2]:
			n += 1
	return n >= 2

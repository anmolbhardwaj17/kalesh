## The flat end face of a lofted skin (P2-331): the loft's ends turn onto a plane (every line meets it with a vertical
## tangent and no curvature), and this fills the half face inside the end ring. The half face is bounded by the ring
## (the end station's section, from the underside lip to the top centre), the centre line (x = 0) down to the bottom,
## and the open bottom edge back to the lip. Filled by a Delaunay triangulation of the ring, points every `h` along the
## centre line and the bottom edge, and a triangular lattice of spacing h kept at least EDGE_KEEP h from the boundary,
## so no triangle is a sliver. `fill(ring, h)` answers {pts: PackedVector2Array (the ring first, in its order), tris:
## PackedInt32Array (counter clockwise seen from +z)}. No class_name: loaded by path.
extends RefCounted

const EDGE_KEEP := 0.55
## No edge of the fill under this (the audit's sliver rule is 4 mm).
const MIN_EDGE := 0.005


static func fill(ring: PackedVector2Array, h: float) -> Dictionary:
	var top := ring[ring.size() - 1]
	var lip := ring[0]
	var pts := ring.duplicate()
	# the centre line from just under the top centre down to the bottom corner, then the bottom edge out to the lip
	var yb := lip.y
	var nc := maxi(1, ceili((top.y - yb) / h))
	for i in range(1, nc + 1):
		pts.append(Vector2(0.0, lerpf(top.y, yb, float(i) / nc)))
	var nb := maxi(1, ceili(lip.x / h))
	for i in range(1, nb):
		pts.append(Vector2(lerpf(0.0, lip.x, float(i) / nb), yb))
	var poly := pts.duplicate()
	var nbound := pts.size()
	# an inner ring just inside the end ring: a point in from the middle of every ring edge (about a third of the
	# edge's length in), so the fill never joins three ring points along a gentle curve into a sliver
	var inner := PackedVector2Array()
	for i in ring.size() - 1:
		var e := ring[i + 1] - ring[i]
		var q := (ring[i] + ring[i + 1]) * 0.5 + Vector2(-e.y, e.x).normalized() * clampf(e.length() * 0.35, MIN_EDGE, h * 0.3)
		if not Geometry2D.is_point_in_polygon(q, poly) or _dist(q, poly) < MIN_EDGE * 0.8:
			continue
		if not inner.is_empty() and inner[inner.size() - 1].distance_to(q) < MIN_EDGE * 1.2:
			continue
		inner.append(q)
	pts.append_array(inner)
	# the lattice
	var lo := Vector2(INF, INF)
	var hi := Vector2(-INF, -INF)
	for q: Vector2 in poly:
		lo = lo.min(q)
		hi = hi.max(q)
	var row := 0
	var y := lo.y + h * 0.5
	var keep := h * EDGE_KEEP
	while y < hi.y:
		var x := lo.x + (h * 0.5 if row % 2 == 1 else 0.0) + h * 0.5
		while x < hi.x:
			var q := Vector2(x, y)
			if Geometry2D.is_point_in_polygon(q, poly) and _dist(q, poly) >= keep:
				pts.append(q)
			x += h
		y += h * 0.866
		row += 1
	var tri := Geometry2D.triangulate_delaunay(pts)
	var out := PackedInt32Array()
	for t in tri.size() / 3:
		var a := tri[t * 3]
		var b := tri[t * 3 + 1]
		var c := tri[t * 3 + 2]
		var pa := pts[a]
		var pb := pts[b]
		var pc := pts[c]
		var area := (pb - pa).cross(pc - pa) * 0.5
		if absf(area) < h * h * 1e-4:
			continue
		if not Geometry2D.is_point_in_polygon((pa + pb + pc) / 3.0, poly):
			continue
		# three boundary points along one nearly straight edge make no face, only a sliver
		var lmax := maxf(pa.distance_squared_to(pb), maxf(pb.distance_squared_to(pc), pc.distance_squared_to(pa)))
		if a < nbound and b < nbound and c < nbound and absf(area) * 2.0 < lmax / 30.0:
			continue
		if area > 0.0:
			out.append_array([a, b, c])
		else:
			out.append_array([a, c, b])
	return {"pts": pts, "tris": out}


static func _dist(q: Vector2, poly: PackedVector2Array) -> float:
	var best := INF
	var n := poly.size()
	for i in n:
		var a := poly[i]
		var b := poly[(i + 1) % n]
		best = minf(best, q.distance_to(Geometry2D.get_closest_point_to_segment(q, a, b)))
	return best

## Shared shape helpers of the part builders (P2-334): a closed section swept along a path, and lookups on a built
## panelled skin (the nearest skin point and its normal on a part). All in pack space; the builder (pack_geo.gd)
## winds by hints, so a swept solid is closed (no loose edge) and faces outward. No class_name: loaded by path.
extends RefCounted

const Geo := preload("res://vehicles/platform/pack_geo.gd")


## A closed section (2D points (a, b) round its edge, a on `us`, b on `vs`) swept along `path`; flat end caps unless
## `closed` (the path wraps). Smooth normals round the section unless a corner turns more than `crease` degrees.
static func sweep(g: Geo, path: Array, us: Array, vs: Array, section: PackedVector2Array, closed := false, crease := 50.0) -> void:
	var n := path.size()
	var m := section.size()
	if n < 2 or m < 3:
		return
	# the section's own normals per point (smooth unless a corner)
	var sn := []
	var cosc := cos(deg_to_rad(crease))
	var area := 0.0
	for k in m:
		area += section[k].cross(section[(k + 1) % m])
	var sgn := 1.0 if area > 0.0 else -1.0
	for k in m:
		var a := section[(k - 1 + m) % m]
		var b := section[k]
		var c := section[(k + 1) % m]
		var e0 := (b - a).normalized()
		var e1 := (c - b).normalized()
		var n0 := Vector2(e0.y, -e0.x) * sgn
		var n1 := Vector2(e1.y, -e1.x) * sgn
		sn.append([n0, n1, n0.dot(n1) > cosc])
	var rings := []
	for i in n:
		var p: Vector3 = path[i]
		var u: Vector3 = us[i]
		var v: Vector3 = vs[i]
		var ring := []
		for k in m:
			var q := p + u * section[k].x + v * section[k].y
			var s: Array = sn[k]
			if bool(s[2]):
				var nn := ((s[0] as Vector2) + (s[1] as Vector2)).normalized()
				var id := g.vert(q, u * nn.x + v * nn.y)
				ring.append([id, id])
			else:
				ring.append([g.vert(q, u * (s[0] as Vector2).x + v * (s[0] as Vector2).y), g.vert(q, u * (s[1] as Vector2).x + v * (s[1] as Vector2).y)])
		rings.append(ring)
	var segs := n if closed else n - 1
	for i in segs:
		var r0: Array = rings[i]
		var r1: Array = rings[(i + 1) % n]
		var mid := ((path[i] as Vector3) + (path[(i + 1) % n] as Vector3)) * 0.5
		for k in m:
			var k2 := (k + 1) % m
			var a: int = r0[k][1]
			var b: int = r0[k2][0]
			var c: int = r1[k2][0]
			var d: int = r1[k][1]
			var hint := (g.verts[a] + g.verts[b] + g.verts[c] + g.verts[d]) * 0.25 - _world(g, mid)
			hint = g._unmirror(hint)
			g.tri(a, b, c, hint)
			g.tri(a, c, d, hint)
	if not closed:
		for e: int in [0, n - 1]:
			var p: Vector3 = path[e]
			var t: Vector3 = ((path[1] as Vector3) - (path[0] as Vector3)) if e == 0 else ((path[n - 1] as Vector3) - (path[n - 2] as Vector3))
			var out := -t if e == 0 else t
			var u: Vector3 = us[e]
			var v: Vector3 = vs[e]
			var ctr := Vector2.ZERO
			for q in section:
				ctr += q
			ctr /= m
			var c0 := g.vert(p + u * ctr.x + v * ctr.y, out)
			var ids := []
			for k in m:
				ids.append(g.vert(p + u * section[k].x + v * section[k].y, out))
			for k in m:
				g.tri(c0, ids[k], ids[(k + 1) % m], out)


static func _world(g: Geo, p: Vector3) -> Vector3:
	var q := g.xf * p
	if g.mirror:
		q.x = -q.x
	return q


## A rounded rect section, w by h, corner radius r (a little under half the smaller side), `per` points a corner.
static func rrect(w: float, h: float, r: float, per := 2) -> PackedVector2Array:
	var out := PackedVector2Array()
	if per <= 0:
		# a plain rectangle
		return PackedVector2Array([Vector2(w * 0.5, h * 0.5), Vector2(-w * 0.5, h * 0.5), Vector2(-w * 0.5, -h * 0.5), Vector2(w * 0.5, -h * 0.5)])
	r = minf(r, minf(w, h) * 0.48)
	var cs := [Vector2(w * 0.5 - r, h * 0.5 - r), Vector2(-w * 0.5 + r, h * 0.5 - r), Vector2(-w * 0.5 + r, -h * 0.5 + r), Vector2(w * 0.5 - r, -h * 0.5 + r)]
	for c in 4:
		for k in per + 1:
			var a := PI * 0.5 * (c + float(k) / per)
			out.append((cs[c] as Vector2) + Vector2(cos(a), sin(a)) * r)
	return out


## A circle section of radius r, `sides` points.
static func circle(r: float, sides := 8) -> PackedVector2Array:
	var out := PackedVector2Array()
	for k in sides:
		var a := TAU * k / sides
		out.append(Vector2(cos(a), sin(a)) * r)
	return out


## The skin point nearest (z, y) on the side of x's sign among a part's level 0 vertices whose normal faces that side,
## and its normal: the mean of the 4 nearest. {pos, nrm} or {} when the part has none.
static func side_point(part: Dictionary, z: float, y: float, side: float, min_nx := 0.5) -> Dictionary:
	var l0: Dictionary = part.levels[0]
	var vv: PackedVector3Array = l0.verts
	var nn: PackedVector3Array = l0.norms
	var best := []
	for i in vv.size():
		if vv[i].x * side <= 0.0 or nn[i].x * side < min_nx:
			continue
		var d := Vector2(vv[i].z - z, vv[i].y - y).length_squared()
		best.append([d, i])
	if best.is_empty():
		return {}
	best.sort_custom(func(a: Array, b: Array) -> bool: return float(a[0]) < float(b[0]))
	var k := mini(4, best.size())
	var px := 0.0
	var n := Vector3.ZERO
	var wsum := 0.0
	for j in k:
		var i: int = best[j][1]
		var w := 1.0 / (sqrt(float(best[j][0])) + 1e-3)
		px += vv[i].x * w
		n += nn[i] * w
		wsum += w
	return {"pos": Vector3(px / wsum, y, z), "nrm": n.normalized()}


## The same over several parts (the first that has a point within `reach` of (z, y) wins, by distance).
static func side_point_any(parts: Dictionary, ids: Array, z: float, y: float, side: float, min_nx := 0.5) -> Dictionary:
	var best := {}
	var bd := INF
	for id: String in ids:
		if not parts.has(id):
			continue
		var l0: Dictionary = parts[id].levels[0]
		var vv: PackedVector3Array = l0.verts
		var nn: PackedVector3Array = l0.norms
		var dmin := INF
		for i in vv.size():
			if vv[i].x * side > 0.0 and nn[i].x * side >= min_nx:
				dmin = minf(dmin, Vector2(vv[i].z - z, vv[i].y - y).length_squared())
		if dmin < bd:
			bd = dmin
			best = side_point(parts[id], z, y, side, min_nx)
			best["part"] = id
	return best


## The first hit of a ray from o along d on a part's level 0 triangles: {pos, nrm (the triangle's, facing back along
## d)}, {} when it misses.
static func ray_hit(part: Dictionary, o: Vector3, d: Vector3) -> Dictionary:
	var l0: Dictionary = part.levels[0]
	var vv: PackedVector3Array = l0.verts
	var ix: PackedInt32Array = l0.idx
	var best := INF
	var out := {}
	for t in ix.size() / 3:
		var a := vv[ix[t * 3]]
		var b := vv[ix[t * 3 + 1]]
		var c := vv[ix[t * 3 + 2]]
		var hit: Variant = Geometry3D.ray_intersects_triangle(o, d, a, b, c)
		if hit is Vector3:
			var dist := o.distance_to(hit)
			if dist < best:
				best = dist
				var n := (b - a).cross(c - a).normalized()
				out = {"pos": hit, "nrm": n if n.dot(d) < 0.0 else -n}
	return out


## The skin's surface point at (z, y) on one side: a ray in from outside (along -x on the right) against the parts'
## level 0 triangles whose box spans (z, y), the nearest hit over the parts. {pos, nrm (out of the body), part}, {}
## when none is hit.
static func side_hit(parts: Dictionary, ids: Array, z: float, y: float, side: float) -> Dictionary:
	var best := {}
	var bd := INF
	var o := Vector3(side * 3.0, y, z)
	var d := Vector3(-side, 0.0, 0.0)
	for id: String in ids:
		if not parts.has(id):
			continue
		var l0: Dictionary = parts[id].levels[0]
		var vv: PackedVector3Array = l0.verts
		var lo := Vector2(INF, INF)
		var hi := Vector2(-INF, -INF)
		for q: Vector3 in vv:
			lo = lo.min(Vector2(q.z, q.y))
			hi = hi.max(Vector2(q.z, q.y))
		if z < lo.x or z > hi.x or y < lo.y or y > hi.y:
			continue
		var h := ray_hit(parts[id], o, d)
		if not h.is_empty() and o.distance_to(h.pos) < bd:
			bd = o.distance_to(h.pos)
			best = h
			best["part"] = id
	return best


## The top of a part over (x, z): a ray down onto its triangles, NAN when it misses.
static func top_y(part: Dictionary, x: float, z: float, _r := 0.04) -> float:
	var h := ray_hit(part, Vector3(x, 10.0, z), Vector3.DOWN)
	return float((h.pos as Vector3).y) if not h.is_empty() else NAN

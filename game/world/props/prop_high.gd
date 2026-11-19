## The high-detail builds of the baked prop kinds (P2-264, docs/ARCHITECTURE.md "Library props"): what a kind's
## `high()` draws with, on top of prop_mesh.gd. A high build is never drawn by the game: tools/assets/props_export.gd
## writes it beside the game mesh and tools/assets/prop_bake.mjs bakes it onto the game mesh's atlas (normal,
## occlusion, curvature, height). So it may be dense: carved lines and pitting as relief grids at a millimetre or two,
## arrises rounded over, smooth sweeps of rounded polygons. Its normals are only a hint (the baker shades it again with
## a crease angle) and its winding does not matter (the baker turns each face to its normals). Big pieces go in bulk
## into their own buckets (prop_mesh.gd appends a vertex at a time, which is slow on a large surface).
extends "res://world/props/prop_mesh.gd"

var _bucket := 0


## Appends a whole piece in the current frame: points, their normals and triangles (indices into the points).
func bulk(v: PackedVector3Array, n: PackedVector3Array, idx: PackedInt32Array) -> void:
	_bucket += 1
	use("high_%d" % _bucket)
	var s: Dictionary = _s[_id]
	var nv := v.size()
	var vv := PackedVector3Array()
	vv.resize(nv)
	var nn := PackedVector3Array()
	nn.resize(nv)
	for k in nv:
		vv[k] = _xf * v[k]
		nn[k] = (_xf.basis * n[k]).normalized()
	var uv := PackedVector2Array()
	uv.resize(nv)
	var c := PackedColorArray()
	c.resize(nv)
	c.fill(_col)
	s.v = vv
	s.n = nn
	s.uv = uv
	s.c = c
	s.i = idx


## A relief grid on a flat rectangle: corner `o`, `u` and `v` its two edges (vectors, metres), facing `nrm`; `nu` by
## `nv` cells; `height.call(x, y)` (x, y in metres along u and v) lifts each point along the normal (minus: cut in).
func relief(o: Vector3, u: Vector3, v: Vector3, nrm: Vector3, nu: int, nv: int, height: Callable) -> void:
	var su := u.length()
	var sv := v.length()
	var du := u / nu
	var dv := v / nv
	var hs := PackedFloat32Array()
	hs.resize((nu + 1) * (nv + 1))
	for j in nv + 1:
		for i in nu + 1:
			hs[j * (nu + 1) + i] = float(height.call(su * i / nu, sv * j / nv))
	var pts := PackedVector3Array()
	pts.resize(hs.size())
	var ns := PackedVector3Array()
	ns.resize(hs.size())
	var eu := u.normalized()
	var ev := v.normalized()
	for j in nv + 1:
		for i in nu + 1:
			var k := j * (nu + 1) + i
			pts[k] = o + du * i + dv * j + nrm * hs[k]
			var gx := (hs[j * (nu + 1) + mini(i + 1, nu)] - hs[j * (nu + 1) + maxi(i - 1, 0)]) / (su / nu * 2.0)
			var gy := (hs[mini(j + 1, nv) * (nu + 1) + i] - hs[maxi(j - 1, 0) * (nu + 1) + i]) / (sv / nv * 2.0)
			ns[k] = (nrm - eu * gx - ev * gy).normalized()
	var idx := PackedInt32Array()
	idx.resize(nu * nv * 6)
	var q := 0
	for j in nv:
		for i in nu:
			var a := j * (nu + 1) + i
			var b := a + nu + 1
			idx[q] = a
			idx[q + 1] = b
			idx[q + 2] = a + 1
			idx[q + 3] = a + 1
			idx[q + 4] = b
			idx[q + 5] = b + 1
			q += 6
	bulk(pts, ns, idx)


## A sweep of closed rings round +Y: each ring a closed outline (the same number of points, counter-clockwise seen
## from above, in x and z) at its height; a ring of one point closes the end (a cap). Shaded smooth.
func rings(list: Array) -> void:
	var pts := PackedVector3Array()
	var ns := PackedVector3Array()
	var idx := PackedInt32Array()
	var starts := []
	for k in list.size():
		var ring: PackedVector2Array = list[k][0]
		var y: float = list[k][1]
		starts.append(pts.size())
		# the normal hint from the sweep's own run (radius and height from the ring before to the ring after): a wall
		# faces out, a ledge stepping in faces up, one stepping out faces down
		var pa: Array = list[maxi(k - 1, 0)]
		var pb: Array = list[mini(k + 1, list.size() - 1)]
		var dy: float = float(pb[1]) - float(pa[1])
		for i in ring.size():
			var p: Vector2 = ring[i]
			pts.append(Vector3(p.x, y, p.y))
			var ra: float = _r_at(pa[0], i, ring.size())
			var rb: float = _r_at(pb[0], i, ring.size())
			var rad := Vector3(p.x, 0.0, p.y).normalized() if p.length_squared() > 1e-12 else Vector3.ZERO
			var n := rad * dy - Vector3.UP * (rb - ra)
			ns.append(n.normalized() if n.length_squared() > 1e-12 else Vector3.UP)
	for k in list.size() - 1:
		var ra: PackedVector2Array = list[k][0]
		var rb: PackedVector2Array = list[k + 1][0]
		var a0: int = starts[k]
		var b0: int = starts[k + 1]
		if rb.size() == 1:
			for i in ra.size():
				idx.append_array([a0 + i, a0 + (i + 1) % ra.size(), b0])
		elif ra.size() == 1:
			for i in rb.size():
				idx.append_array([a0, b0 + (i + 1) % rb.size(), b0 + i])
		else:
			var n := ra.size()
			for i in n:
				var i2 := (i + 1) % n
				idx.append_array([a0 + i, a0 + i2, b0 + i2, a0 + i, b0 + i2, b0 + i])
	bulk(pts, ns, idx)


static func _r_at(ring: PackedVector2Array, i: int, n: int) -> float:
	if ring.size() == 1:
		return 0.0
	return ring[i * ring.size() / n].length()


## A regular polygon of `sides` with apothem `a`, each corner rounded with radius `r` in `k` steps, its first side
## centred on +X turned by `phase` (radians); counter-clockwise from above.
static func rounded_poly(sides: int, a: float, r: float, k: int, phase := 0.0) -> PackedVector2Array:
	var out := PackedVector2Array()
	var half := PI / sides
	var rr := minf(r, a * 0.9)
	# the centre of each corner's round, on the corner's bisector
	var cd := (a - rr) / cos(half)
	for s in sides:
		var corner := phase + half * (2 * s + 1)
		var c := Vector2(cos(corner), sin(corner)) * cd
		for j in k + 1:
			var t := corner - half + 2.0 * half * float(j) / k
			out.append(c + Vector2(cos(t), sin(t)) * rr)
	return out


## A circle of `n` points, radius r.
static func circle(r: float, n: int) -> PackedVector2Array:
	var out := PackedVector2Array()
	for k in n:
		var t := TAU * float(k) / n
		out.append(Vector2(cos(t), sin(t)) * r)
	return out


## A quarter round along an arris from p0 to p1, between the faces turned to `da` and `db` (unit, at right angles or
## so): radius r, `k` steps; the arris itself is where the two faces would meet.
func round_edge(p0: Vector3, p1: Vector3, da: Vector3, db: Vector3, r: float, k: int, along := 1) -> void:
	var pts := PackedVector3Array()
	var ns := PackedVector3Array()
	var idx := PackedInt32Array()
	var off := -(da + db) * r
	for j in along + 1:
		var p := p0.lerp(p1, float(j) / along) + off
		for i in k + 1:
			var t := PI * 0.5 * float(i) / k
			var d := (da * cos(t) + db * sin(t)).normalized()
			pts.append(p + d * r)
			ns.append(d)
	for j in along:
		for i in k:
			var a := j * (k + 1) + i
			var b := a + k + 1
			idx.append_array([a, b, a + 1, a + 1, b, b + 1])
	bulk(pts, ns, idx)

## The mesh builder of the library's code-made props (P2-155, docs/ARCHITECTURE.md "Props"): every kind in
## game/world/props/kinds/ draws itself with these primitives, one surface per library material id
## (game/data/materials.json), so the exported model's material slots are library ids and the intake
## (tools/assets/intake.mjs) maps them without a --map. What a primitive gives a prop (FIDELITY_BAR row 8: no razor
## edges): chamfered boxes, frustums with bevelled rims, lathed profiles with smooth normals, tubes swept along a path,
## flat outlines extruded with a bevel band, and plates with real holes (a jaali). UVs are planar in metres (the library
## surfaces draw in world metres; the UVs are for the intake and any image layer), the vertex colour tints a library
## surface that reads it (`use_color`), and its alpha is 1. Coordinates: +X east, +Y up, -Z north (the front), metres,
## the origin at the base centre on the ground. Front faces wind clockwise (Godot); every triangle is checked against
## the normal it was made with. Not used at runtime by the game: the game draws the intake's model
## (game/world/props/prop_library.gd); tools/assets/props_export.gd turns these builds into that model.
extends RefCounted

## Per material id: {v, n, uv, c, i} (vertex, normal, uv, colour, index arrays).
var _s := {}
var _order: PackedStringArray = PackedStringArray()
var _id := ""
var _col := Color.WHITE
var _xf := Transform3D.IDENTITY
var _stack: Array[Transform3D] = []


## The material the next primitives draw with, and their tint (sRGB, as drawn by a `use_color` surface).
func use(id: String, colour := Color.WHITE) -> RefCounted:
	_id = id
	_col = colour
	if not _s.has(id):
		_s[id] = {"v": PackedVector3Array(), "n": PackedVector3Array(), "uv": PackedVector2Array(), "c": PackedColorArray(), "i": PackedInt32Array()}
		_order.append(id)
	return self


func tint(colour: Color) -> void:
	_col = colour


## Places the next primitives: pushes `xf` (relative to the current frame) until pop().
func push(xf: Transform3D) -> void:
	_stack.append(_xf)
	_xf = _xf * xf


func pop() -> void:
	_xf = _stack.pop_back() if not _stack.is_empty() else Transform3D.IDENTITY


func ids() -> PackedStringArray:
	return _order


func tris() -> int:
	var n := 0
	for id: String in _s:
		n += (_s[id].i as PackedInt32Array).size() / 3
	return n


func bounds() -> AABB:
	var box := AABB()
	var first := true
	for id: String in _s:
		for p: Vector3 in (_s[id].v as PackedVector3Array):
			if first:
				box = AABB(p, Vector3.ZERO)
				first = false
			else:
				box = box.expand(p)
	return box


# ------------------------------------------------------------------ low level


## One vertex in the current frame; returns its index.
func vert(p: Vector3, nrm: Vector3, uv: Vector2) -> int:
	var s: Dictionary = _s[_id]
	var v: PackedVector3Array = s.v
	v.append(_xf * p)
	s.v = v
	var n: PackedVector3Array = s.n
	n.append((_xf.basis * nrm).normalized())
	s.n = n
	var u: PackedVector2Array = s.uv
	u.append(uv)
	s.uv = u
	var c: PackedColorArray = s.c
	c.append(_col)
	s.c = c
	return v.size() - 1


## A triangle of three vertex indices, wound so its front faces along the normals it was made with.
func tri_i(a: int, b: int, c: int) -> void:
	var s: Dictionary = _s[_id]
	var v: PackedVector3Array = s.v
	var n: PackedVector3Array = s.n
	var face := (v[b] - v[a]).cross(v[c] - v[a])
	if face.length_squared() < 1e-14:
		return
	var i: PackedInt32Array = s.i
	# Godot's front faces are clockwise: the cross product of a front face points away from its normal
	if face.dot(n[a] + n[b] + n[c]) > 0.0:
		i.append_array([a, c, b])
	else:
		i.append_array([a, b, c])
	s.i = i


## A flat polygon (convex, in order) with one normal; UVs planar in metres on the face.
func face(pts: Array, nrm := Vector3.ZERO) -> void:
	if pts.size() < 3:
		return
	if nrm == Vector3.ZERO:
		for k in range(1, pts.size() - 1):
			nrm += ((pts[k] as Vector3) - (pts[0] as Vector3)).cross((pts[k + 1] as Vector3) - (pts[0] as Vector3))
		if nrm.length_squared() < 1e-14:
			return
		nrm = nrm.normalized()
	var ix := PackedInt32Array()
	for p: Vector3 in pts:
		ix.append(vert(p, nrm, planar_uv(p, nrm)))
	if pts.size() >= 5:
		# a concave outline (a stop chamfered side): triangulate it in its own plane
		var ax := (pts[1] as Vector3 - pts[0] as Vector3).normalized()
		var ay := nrm.cross(ax).normalized()
		var flat := PackedVector2Array()
		for p: Vector3 in pts:
			var q := p - (pts[0] as Vector3)
			flat.append(Vector2(q.dot(ax), q.dot(ay)))
		var tr := Geometry2D.triangulate_polygon(flat)
		if tr.size() >= 3:
			for t in range(0, tr.size(), 3):
				tri_i(ix[tr[t]], ix[tr[t + 1]], ix[tr[t + 2]])
			return
	for k in range(1, pts.size() - 1):
		tri_i(ix[0], ix[k], ix[k + 1])


## A face of a solid whose centre is `ctr`, turned to face away from it.
func face_out(pts: Array, ctr: Vector3) -> void:
	var nrm := Vector3.ZERO
	for k in range(1, pts.size() - 1):
		nrm += ((pts[k] as Vector3) - (pts[0] as Vector3)).cross((pts[k + 1] as Vector3) - (pts[0] as Vector3))
	if nrm.length_squared() < 1e-14:
		return
	var mid := Vector3.ZERO
	for p: Vector3 in pts:
		mid += p
	mid /= pts.size()
	nrm = nrm.normalized()
	if nrm.dot(mid - ctr) < 0.0:
		nrm = -nrm
	face(pts, nrm)


static func planar_uv(p: Vector3, nrm: Vector3) -> Vector2:
	var a := nrm.abs()
	if a.y >= a.x and a.y >= a.z:
		return Vector2(p.x, p.z)
	if a.z >= a.x:
		return Vector2(p.x, -p.y)
	return Vector2(p.z, -p.y)


## A picture face: four corners (bottom left, bottom right, top right, top left as the reader sees it) with the
## picture's UVs (0,0 its top left, 1,1 its bottom right), facing `nrm`. A printed board or plate.
func picture(bl: Vector3, br: Vector3, tr: Vector3, tl: Vector3, nrm: Vector3, uv := Rect2(0, 0, 1, 1)) -> void:
	var a := vert(bl, nrm, Vector2(uv.position.x, uv.end.y))
	var b := vert(br, nrm, Vector2(uv.end.x, uv.end.y))
	var c := vert(tr, nrm, Vector2(uv.end.x, uv.position.y))
	var d := vert(tl, nrm, Vector2(uv.position.x, uv.position.y))
	tri_i(a, b, c)
	tri_i(a, c, d)


## A picture on a flat outline (counter-clockwise, in the frame's XY at z, facing +Z): the outline's points map into
## the picture by `rect` (the frame's x and y that the picture's left, right, top and bottom edges sit at).
func picture_flat(outline: PackedVector2Array, z: float, rect: Rect2) -> void:
	var tri := Geometry2D.triangulate_polygon(outline)
	var ix := PackedInt32Array()
	for p: Vector2 in outline:
		var uv := Vector2((p.x - rect.position.x) / rect.size.x, (rect.end.y - p.y) / rect.size.y)
		ix.append(vert(Vector3(p.x, p.y, z), Vector3(0, 0, 1), uv))
	for t in range(0, tri.size(), 3):
		tri_i(ix[tri[t]], ix[tri[t + 1]], ix[tri[t + 2]])


# ------------------------------------------------------------------ solids


## A box from lo to hi with every edge between two drawn faces chamfered by `e` (a corner triangle where three meet).
## `bottom` false leaves out the underside (it stands on something); `top` false the top.
func box(lo: Vector3, hi: Vector3, e := 0.0, bottom := false, top := true) -> void:
	var d := hi - lo
	e = minf(e, minf(d.x, minf(d.y, d.z)) * 0.45)
	var c := (lo + hi) * 0.5
	if e <= 0.0005:
		e = 0.0
	var has := [[true, true], [bottom, top], [true, true]]
	# the faces, set in by e where the neighbour face is drawn
	for i in 3:
		var j := (i + 1) % 3
		var k := (i + 2) % 3
		for si in 2:
			if not has[i][si]:
				continue
			var j0: float = lo[j] + (e if has[j][0] else 0.0)
			var j1: float = hi[j] - (e if has[j][1] else 0.0)
			var k0: float = lo[k] + (e if has[k][0] else 0.0)
			var k1: float = hi[k] - (e if has[k][1] else 0.0)
			var q := []
			for n in 4:
				var v := Vector3.ZERO
				v[i] = hi[i] if si == 1 else lo[i]
				v[j] = j0 if n == 0 or n == 3 else j1
				v[k] = k0 if n < 2 else k1
				q.append(v)
			face_out(q, c)
	if e == 0.0:
		return
	# the chamfer strips, one per edge whose two faces are drawn
	for i in 3:
		var j := (i + 1) % 3
		var k := (i + 2) % 3
		for si in 2:
			for sj in 2:
				if not has[i][si] or not has[j][sj]:
					continue
				var k0: float = lo[k] + (e if has[k][0] else 0.0)
				var k1: float = hi[k] - (e if has[k][1] else 0.0)
				var a := Vector3.ZERO
				a[i] = hi[i] if si == 1 else lo[i]
				a[j] = (hi[j] - e) if sj == 1 else (lo[j] + e)
				var b := Vector3.ZERO
				b[i] = (hi[i] - e) if si == 1 else (lo[i] + e)
				b[j] = hi[j] if sj == 1 else lo[j]
				var a0 := a
				var a1 := a
				var b0 := b
				var b1 := b
				a0[k] = k0
				a1[k] = k1
				b0[k] = k0
				b1[k] = k1
				face_out([a0, a1, b1, b0], c)
	# the corner triangles where three drawn faces meet
	for sx in 2:
		for sy in 2:
			for sz in 2:
				if not (has[0][sx] and has[1][sy] and has[2][sz]):
					continue
				var cx: float = hi.x if sx == 1 else lo.x
				var cy: float = hi.y if sy == 1 else lo.y
				var cz: float = hi.z if sz == 1 else lo.z
				var ix: float = (hi.x - e) if sx == 1 else (lo.x + e)
				var iy: float = (hi.y - e) if sy == 1 else (lo.y + e)
				var iz: float = (hi.z - e) if sz == 1 else (lo.z + e)
				face_out([Vector3(cx, iy, iz), Vector3(ix, cy, iz), Vector3(ix, iy, cz)], c)


## A box given by its centre and size (see box()).
func cbox(ctr: Vector3, size: Vector3, e := 0.0, bottom := false, top := true) -> void:
	box(ctr - size * 0.5, ctr + size * 0.5, e, bottom, top)


## A frustum of `n` sides standing on y0: radius r0 at y0, r1 at y1 (the corner radius of the polygon), `phase` turns
## it (radians). `e` bevels the top rim (and the bottom rim with `bottom`); `smooth` shades the sides round.
func prism(n: int, r0: float, r1: float, y0: float, y1: float, e := 0.0, smooth := false, phase := 0.0, top := true, bottom := false) -> void:
	var prof := PackedVector2Array()
	if bottom:
		prof.append(Vector2(0.0, y0))
		if e > 0.0:
			prof.append(Vector2(r0 - e, y0))
			prof.append(Vector2(r0, y0 + e))
		else:
			prof.append(Vector2(r0, y0))
	else:
		prof.append(Vector2(r0, y0))
	if e > 0.0 and top:
		var rt := r1 + (r0 - r1) * (e / maxf(y1 - y0, 1e-4))
		prof.append(Vector2(rt, y1 - e))
		prof.append(Vector2(r1 - e, y1))
	else:
		prof.append(Vector2(r1, y1))
	if top:
		prof.append(Vector2(0.0, y1))
	lathe(prof, n, smooth, phase, true)


## A surface of revolution about +Y: `prof` is [(radius, y)] from the bottom up; a radius 0 point closes it (a cap).
## `smooth` shades round the axis (a turned pot or post); else every side is flat (an octagonal shaft). `hard` keeps a
## crease at every profile corner (each profile segment its own normals): a turned pot with crisp rings.
func lathe(prof: PackedVector2Array, n: int, smooth := true, phase := 0.0, hard := true) -> void:
	if prof.size() < 2 or n < 3:
		return
	var seg_len := 0.0
	for s in prof.size() - 1:
		var a: Vector2 = prof[s]
		var b: Vector2 = prof[s + 1]
		var dl := (b - a).length()
		if dl < 1e-6:
			continue
		# the profile normal (outward in the radius, along y): the profile runs up the outside and in over the top (counter-clockwise in radius and height): its outward
		# normal is to its right, so an inner wall going down faces the axis and a cap going in faces up
		var pn := Vector2(b.y - a.y, -(b.x - a.x)).normalized()
		var na := pn
		var nb := pn
		if not hard:
			na = _prof_normal(prof, s)
			nb = _prof_normal(prof, s + 1)
		var ring_a := PackedInt32Array()
		var ring_b := PackedInt32Array()
		for k in n + 1:
			var t := phase + TAU * float(k) / n
			var dirv := Vector3(cos(t), 0.0, sin(t))
			var u := float(k) / n * TAU * maxf(a.x, b.x)
			if smooth:
				ring_a.append(vert(Vector3(a.x * dirv.x, a.y, a.x * dirv.z), Vector3(na.x * dirv.x, na.y, na.x * dirv.z), Vector2(u, -(seg_len))))
				ring_b.append(vert(Vector3(b.x * dirv.x, b.y, b.x * dirv.z), Vector3(nb.x * dirv.x, nb.y, nb.x * dirv.z), Vector2(u, -(seg_len + dl))))
		if smooth:
			for k in n:
				_quad_i(ring_a[k], ring_a[k + 1], ring_b[k + 1], ring_b[k])
		else:
			# flat sides: each side its own normal (a polygon post)
			for k in n:
				var t0 := phase + TAU * float(k) / n
				var t1 := phase + TAU * float(k + 1) / n
				var d0 := Vector3(cos(t0), 0.0, sin(t0))
				var d1 := Vector3(cos(t1), 0.0, sin(t1))
				var dm := ((d0 + d1) * 0.5).normalized()
				var fn := Vector3(pn.x * dm.x, pn.y, pn.x * dm.z).normalized()
				var p0 := Vector3(a.x * d0.x, a.y, a.x * d0.z)
				var p1 := Vector3(a.x * d1.x, a.y, a.x * d1.z)
				var p2 := Vector3(b.x * d1.x, b.y, b.x * d1.z)
				var p3 := Vector3(b.x * d0.x, b.y, b.x * d0.z)
				var w := (p1 - p0).length() if a.x > b.x else (p2 - p3).length()
				var u0 := float(k) * w
				var i0 := vert(p0, fn, Vector2(u0, -seg_len))
				var i1 := vert(p1, fn, Vector2(u0 + w, -seg_len))
				var i2 := vert(p2, fn, Vector2(u0 + w, -(seg_len + dl)))
				var i3 := vert(p3, fn, Vector2(u0, -(seg_len + dl)))
				_quad_i(i0, i1, i2, i3)
		seg_len += dl


func _prof_normal(prof: PackedVector2Array, i: int) -> Vector2:
	var acc := Vector2.ZERO
	for s in [i - 1, i]:
		if s < 0 or s + 1 >= prof.size():
			continue
		var a: Vector2 = prof[s]
		var b: Vector2 = prof[s + 1]
		var pn := Vector2(b.y - a.y, -(b.x - a.x))
		if pn.length_squared() < 1e-12:
			continue
		acc += pn.normalized()
	return acc.normalized() if acc.length_squared() > 1e-12 else Vector2(1, 0)


func _quad_i(a: int, b: int, c: int, d: int) -> void:
	tri_i(a, b, c)
	tri_i(a, c, d)


## A round (or `sides`-gon) tube of radius r along the points (a polyline in the frame); caps at open ends.
## `rr` per point radii (optional). Smooth round the tube; the frames follow the path (no twist).
func tube(pts: PackedVector3Array, r: float, sides := 8, caps := true, rr := PackedFloat32Array()) -> void:
	if pts.size() < 2:
		return
	var rings: Array[PackedInt32Array] = []
	var up := Vector3.UP
	var t0 := (pts[1] - pts[0]).normalized()
	if absf(t0.dot(up)) > 0.95:
		up = Vector3.RIGHT
	var side := t0.cross(up).normalized()
	var along := 0.0
	for k in pts.size():
		var tg: Vector3
		if k == 0:
			tg = pts[1] - pts[0]
		elif k == pts.size() - 1:
			tg = pts[k] - pts[k - 1]
		else:
			tg = (pts[k + 1] - pts[k]).normalized() + (pts[k] - pts[k - 1]).normalized()
		tg = tg.normalized()
		# parallel transport of the side vector
		side = (side - tg * side.dot(tg)).normalized()
		var bi := tg.cross(side).normalized()
		if k > 0:
			along += (pts[k] - pts[k - 1]).length()
		var rad: float = rr[k] if rr.size() == pts.size() else r
		var miter := 1.0  # a sharp corner keeps its section: widened by the miter
		if k > 0 and k < pts.size() - 1:
			var dd := (pts[k + 1] - pts[k]).normalized().dot((pts[k] - pts[k - 1]).normalized())
			miter = 1.0 / maxf(sqrt((1.0 + dd) * 0.5), 0.5)
		var ring := PackedInt32Array()
		for s in sides + 1:
			var a := TAU * float(s) / sides
			var nrm := side * cos(a) + bi * sin(a)
			var off := nrm * rad
			if miter > 1.0:
				var bend := ((pts[k + 1] - pts[k]).normalized() - (pts[k] - pts[k - 1]).normalized()).normalized()
				off += bend * off.dot(bend) * (miter - 1.0)
			ring.append(vert(pts[k] + off, nrm, Vector2(float(s) / sides * TAU * rad, -along)))
		rings.append(ring)
	for k in pts.size() - 1:
		for s in sides:
			_quad_i(rings[k][s], rings[k][s + 1], rings[k + 1][s + 1], rings[k + 1][s])
	if caps:
		for end in [0, pts.size() - 1]:
			var tg2 := (pts[1] - pts[0]).normalized() if end == 0 else (pts[end] - pts[end - 1]).normalized()
			var nrm2 := -tg2 if end == 0 else tg2
			var cap := []
			for s in sides:
				var src: int = rings[end][s]
				cap.append((_s[_id].v as PackedVector3Array)[src])
			# the cap is in world space already: add it outside the frame
			var keep := _xf
			_xf = Transform3D.IDENTITY
			face(cap, (keep.basis * nrm2).normalized())
			_xf = keep


## A flat outline (2D points in x, y, counter-clockwise, simple, concave too) extruded from z0 to z1 in the frame, a
## bevel `e` round both faces; `k0`, `k1` lean the back and front faces (z0 + k0 * y, z1 + k1 * y: a moulded barrier).
func slab(outline: PackedVector2Array, z0: float, z1: float, e := 0.0, back := true, front := true, k0 := 0.0, k1 := 0.0) -> void:
	if outline.size() < 3:
		return
	var inner := outline
	if e > 0.0:
		var off := Geometry2D.offset_polygon(outline, -e)
		if off.size() == 1 and (off[0] as PackedVector2Array).size() >= 3:
			inner = off[0]
		else:
			e = 0.0
	var tri := Geometry2D.triangulate_polygon(inner)
	var sides_drawn := []
	if front:
		sides_drawn.append(1)
	if back:
		sides_drawn.append(0)
	for side: int in sides_drawn:
		var z: float = z1 if side == 1 else z0
		var k: float = k1 if side == 1 else k0
		var nrm := Vector3(0, -k, 1).normalized() if side == 1 else Vector3(0, k, -1).normalized()
		var ix := PackedInt32Array()
		for p: Vector2 in inner:
			ix.append(vert(Vector3(p.x, p.y, z + k * p.y), nrm, Vector2(p.x, -p.y)))
		for t in range(0, tri.size(), 3):
			tri_i(ix[tri[t]], ix[tri[t + 1]], ix[tri[t + 2]])
	# the sides (and the bevel bands from the outline to the set-in faces)
	var zi0 := z0 + e
	var zi1 := z1 - e
	var m := outline.size()
	if e > 0.0:
		# the bevel joins the outline's corners to the nearest set-in point
		var near := PackedInt32Array()
		for p: Vector2 in outline:
			var best := 0
			var bd := INF
			for q in inner.size():
				var dd := p.distance_squared_to(inner[q])
				if dd < bd:
					bd = dd
					best = q
			near.append(best)
		for k in m:
			var a := outline[k]
			var b := outline[(k + 1) % m]
			var ia := inner[near[k]]
			var ib := inner[near[(k + 1) % m]]
			var dd := (b - a).normalized()
			var o := Vector3(dd.y, -dd.x, 0.0)
			face([Vector3(a.x, a.y, zi1 + k1 * a.y), Vector3(b.x, b.y, zi1 + k1 * b.y), Vector3(ib.x, ib.y, z1 + k1 * ib.y), Vector3(ia.x, ia.y, z1 + k1 * ia.y)], (o + Vector3(0, -k1, 1)).normalized())
			if back:
				face([Vector3(a.x, a.y, zi0 + k0 * a.y), Vector3(b.x, b.y, zi0 + k0 * b.y), Vector3(ib.x, ib.y, z0 + k0 * ib.y), Vector3(ia.x, ia.y, z0 + k0 * ia.y)], (o + Vector3(0, k0, -1)).normalized())
	for k in m:
		var a := outline[k]
		var b := outline[(k + 1) % m]
		var d := (b - a).normalized()
		var nrm := Vector3(d.y, -d.x, 0.0)
		face([Vector3(a.x, a.y, zi0 + k0 * a.y), Vector3(b.x, b.y, zi0 + k0 * b.y), Vector3(b.x, b.y, zi1 + k1 * b.y), Vector3(a.x, a.y, zi1 + k1 * a.y)], nrm)


## A plate of thickness `t` (z0 to z0 + t) with real holes (a jaali): a grid of cols x rows cells of size `cell` from
## `origin`, each cut by `hole(i, j)` (points round the cell centre, counter-clockwise, a multiple of 8 so the corners are
## covered; [] none) as a ring from the cell square to the hole, both faces, and the hole's walls (`wall_tint`).
func pierced(origin: Vector2, cell: Vector2, cols: int, rows: int, z0: float, t: float, hole: Callable, wall_tint := Color(0, 0, 0, 0)) -> void:
	var z1 := z0 + t
	var face_col := _col
	for j in rows:
		for i in cols:
			var c := origin + Vector2((i + 0.5) * cell.x, (j + 0.5) * cell.y)
			var h: PackedVector2Array = hole.call(i, j)
			if h.size() < 3:
				face([Vector3(c.x - cell.x * 0.5, c.y - cell.y * 0.5, z1), Vector3(c.x + cell.x * 0.5, c.y - cell.y * 0.5, z1), Vector3(c.x + cell.x * 0.5, c.y + cell.y * 0.5, z1), Vector3(c.x - cell.x * 0.5, c.y + cell.y * 0.5, z1)], Vector3(0, 0, 1))
				face([Vector3(c.x - cell.x * 0.5, c.y - cell.y * 0.5, z0), Vector3(c.x + cell.x * 0.5, c.y - cell.y * 0.5, z0), Vector3(c.x + cell.x * 0.5, c.y + cell.y * 0.5, z0), Vector3(c.x - cell.x * 0.5, c.y + cell.y * 0.5, z0)], Vector3(0, 0, -1))
				continue
			# the cell square at the hole points' angles
			var sq := PackedVector2Array()
			for p: Vector2 in h:
				var d := (p - c)
				var s := minf(cell.x * 0.5 / maxf(absf(d.x), 1e-6), cell.y * 0.5 / maxf(absf(d.y), 1e-6))
				sq.append(c + d * s)
			var m := h.size()
			for side in [1, 0]:
				var z: float = z1 if side == 1 else z0
				var nrm := Vector3(0, 0, 1 if side == 1 else -1)
				for k in m:
					var a := sq[k]
					var b := sq[(k + 1) % m]
					var ha := h[k]
					var hb := h[(k + 1) % m]
					face([Vector3(a.x, a.y, z), Vector3(b.x, b.y, z), Vector3(hb.x, hb.y, z), Vector3(ha.x, ha.y, z)], nrm)
			# the hole's walls face its centre (`wall_tint`: their own tint, the dust a cut collects)
			_col = wall_tint if wall_tint.a > 0.0 else face_col
			for k in m:
				var ha := h[k]
				var hb := h[(k + 1) % m]
				var mid := (ha + hb) * 0.5
				var nrm2 := Vector3(c.x - mid.x, c.y - mid.y, 0.0).normalized()
				face([Vector3(ha.x, ha.y, z0), Vector3(hb.x, hb.y, z0), Vector3(hb.x, hb.y, z1), Vector3(ha.x, ha.y, z1)], nrm2)
			_col = face_col


## A polygon (counter-clockwise) set in by `w` along its corner bisectors (mitred): the same number of points, each
## matching its source, so a band between the two is a ring of quads.
static func inset(poly: PackedVector2Array, w: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	var n := poly.size()
	for i in n:
		var a := poly[(i + n - 1) % n]
		var b := poly[i]
		var c := poly[(i + 1) % n]
		var e1 := (b - a).normalized()
		var e2 := (c - b).normalized()
		# inward normals of a counter-clockwise outline
		var n1 := Vector2(-e1.y, e1.x)
		var n2 := Vector2(-e2.y, e2.x)
		var m := (n1 + n2).normalized()
		var d := maxf(m.dot(n1), 0.25)
		out.append(b + m * (w / d))
	return out


## A star of `points` tips (radius r_tip, valleys r_valley) round the origin, counter-clockwise, the first tip up.
static func star(points: int, r_tip: float, r_valley: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for k in points * 2:
		var a := PI * 0.5 + PI * float(k) / points
		var r := r_tip if k % 2 == 0 else r_valley
		out.append(Vector2(cos(a), sin(a)) * r)
	return out


## The flat ring between an outline and its matching inset (`inset`), in the frame's XY plane at z, facing +Z.
func band(outer: PackedVector2Array, inner: PackedVector2Array, z := 0.0) -> void:
	var n := outer.size()
	for k in n:
		var a := outer[k]
		var b := outer[(k + 1) % n]
		var ia := inner[k]
		var ib := inner[(k + 1) % n]
		face([Vector3(a.x, a.y, z), Vector3(b.x, b.y, z), Vector3(ib.x, ib.y, z), Vector3(ia.x, ia.y, z)], Vector3(0, 0, 1))


## The frame of a vertical face: its plane is the frame's XY (x to the right seen from outside, y up), its outside +Z,
## `d` the face's outward direction in the prop and `o` a point on it.
static func on_face(d: Vector3, o: Vector3) -> Transform3D:
	var z := d.normalized()
	var x := Vector3.UP.cross(z).normalized()
	return Transform3D(Basis(x, z.cross(x), z), o)


# ------------------------------------------------------------------ out


## The mesh: one surface per material id in the order first used, the surface named by its id and given a plain
## material of that name (the exported model's material slots are library ids; the game sets the library material).
func mesh() -> ArrayMesh:
	var m := ArrayMesh.new()
	for id: String in _order:
		var s: Dictionary = _s[id]
		if (s.i as PackedInt32Array).is_empty():
			continue
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = s.v
		a[Mesh.ARRAY_NORMAL] = s.n
		a[Mesh.ARRAY_TEX_UV] = s.uv
		a[Mesh.ARRAY_COLOR] = s.c
		a[Mesh.ARRAY_INDEX] = s.i
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
		var k := m.get_surface_count() - 1
		m.surface_set_name(k, id)
		var mat := StandardMaterial3D.new()
		mat.resource_name = id
		mat.vertex_color_use_as_albedo = true
		m.surface_set_material(k, mat)
	return m

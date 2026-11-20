## Geometry primitives for the procedural stand-in scenes (geo.gd builds on them).
## A Sink (geo.gd) merges many transformed primitives into one surface per material, so a whole block is a handful of draw
## calls. Unit primitives are cached with enough segments for smooth silhouettes (the owner rejects a low poly look:
## columns, domes, tanks and wheels use SEG_ROUND). extrude() turns a 2D outline into a solid (arches, vehicle side
## profiles, building footprints). Pure geometry, no nodes: tested in game/tests/test_standin.gd.
## Winding: Godot front faces are clockwise seen from the front, so for a front face (b - a).cross(c - a) points
## away from the outward normal. tri() enforces that from the normal it is given.
extends RefCounted

const SEG_ROUND := 32
const SEG_MID := 20
const SEG_SMALL := 12
const SEG_THIN := 6

static var _cache := {}
## Tiles build stand-ins on WorkerThreadPool threads (stream_core.gd prepare): two threads inserting into the shared
## cache at once corrupted it and crashed the game in Batch.add (P2-119, seen in plot_dress_kit _lamp_lantern). Every
## cache lookup and insert holds this lock; the cached arrays are only read after that.
static var _lock := Mutex.new()


## The cached unit arrays under `key`, built once by `build` (thread safe).
static func _cached(key: String, build: Callable) -> Array:
	_lock.lock()
	var a: Variant = _cache.get(key)
	if a == null:
		a = build.call()
		_cache[key] = a
	_lock.unlock()
	return a


## One surface: positions, normals, vertex colours (albedo) and indices.
class Batch:
	var verts := PackedVector3Array()
	var norms := PackedVector3Array()
	var cols := PackedColorArray()
	var idx := PackedInt32Array()

	func add(arrays: Array, xf: Transform3D, col: Color) -> void:
		var base := verts.size()
		var v: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
		var n: PackedVector3Array = arrays[Mesh.ARRAY_NORMAL]
		var nb := xf.basis.inverse().transposed()
		var count := v.size()
		verts.resize(base + count)
		norms.resize(base + count)
		cols.resize(base + count)
		# (P2-298) a primitive may carry its own vertex colours: they multiply `col` (a plinth darker at its foot)
		var ac := PackedColorArray()
		if arrays.size() > Mesh.ARRAY_COLOR and arrays[Mesh.ARRAY_COLOR] is PackedColorArray and (arrays[Mesh.ARRAY_COLOR] as PackedColorArray).size() == count:
			ac = arrays[Mesh.ARRAY_COLOR]
		for i in count:
			verts[base + i] = xf * v[i]
			norms[base + i] = (nb * n[i]).normalized()
			cols[base + i] = col * ac[i] if not ac.is_empty() else col
		var ind: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]
		var ib := idx.size()
		idx.resize(ib + ind.size())
		for k in ind.size():
			idx[ib + k] = ind[k] + base

	func arrays() -> Array:
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = verts
		a[Mesh.ARRAY_NORMAL] = norms
		a[Mesh.ARRAY_COLOR] = cols
		a[Mesh.ARRAY_INDEX] = idx
		return a


## The unit primitives are built here on the CPU, never through BoxMesh, CylinderMesh or SphereMesh: a
## PrimitiveMesh's get_mesh_arrays() reads its surface back from the RenderingServer, which on a worker thread waits
## until the main thread flushes the renderer (P2-217: a tile worker held `_lock` through that wait, the shape of the
## P2-216 boot hang). The builders follow the engine's own generators (scene/resources/3d/primitive_meshes.cpp: the
## same vertices, order and triangles; test_standin.gd checks them against the engine on the main thread), with
## positions, normals and indices only (all that Batch.add reads).
static func unit_box() -> Array:
	return _cached("box", func() -> Array: return box_arrays(Vector3.ONE))


## Cylinder of radius 1 (bottom) and height 1, centred on the origin.
static func unit_cyl(seg: int, taper := 1.0) -> Array:
	var key := "cyl%d_%.3f" % [seg, taper]
	return _cached(key, func() -> Array: return cylinder_arrays(taper, 1.0, 1.0, seg, 0))


static func unit_sphere(seg: int) -> Array:
	var key := "sph%d" % seg
	return _cached(key, func() -> Array: return sphere_arrays(1.0, 2.0, seg, maxi(4, seg / 2)))


## A box of full size `size` about the origin with every edge chamfered by `e` metres and a triangle at each corner
## (P2-083 step 2: a wall, a post or a plinth of the plots never meets at a bare right angle). Flat normals; positions,
## normals and indices as Batch.add reads them (clockwise front faces).
static func soft_box_arrays(size: Vector3, e: float) -> Array:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var ind := PackedInt32Array()
	var h := size * 0.5
	var ax := [Vector3.RIGHT, Vector3.UP, Vector3.BACK]
	var hv := [h.x, h.y, h.z]
	var face := func(pts: Array, want: Vector3) -> void:
		var base := v.size()
		var nn := want.normalized()
		for q: Vector3 in pts:
			v.append(q)
			n.append(nn)
		var ccw: bool = ((pts[1] as Vector3) - (pts[0] as Vector3)).cross((pts[2] as Vector3) - (pts[0] as Vector3)).dot(want) > 0.0
		for t in pts.size() - 2:
			if ccw:
				ind.append_array([base, base + t + 2, base + t + 1])
			else:
				ind.append_array([base, base + t + 1, base + t + 2])
	for i in 3:
		var j := (i + 1) % 3
		var k := (i + 2) % 3
		var u: Vector3 = ax[j] * (hv[j] - e)
		var w: Vector3 = ax[k] * (hv[k] - e)
		for sg: float in [1.0, -1.0]:
			var o: Vector3 = ax[i] * sg * hv[i]
			face.call([o - u - w, o + u - w, o + u + w, o - u + w], ax[i] * sg)
		var l: Vector3 = ax[i] * (hv[i] - e)
		for sj: float in [1.0, -1.0]:
			for sk: float in [1.0, -1.0]:
				var a: Vector3 = ax[j] * sj * hv[j] + ax[k] * sk * (hv[k] - e)
				var d: Vector3 = ax[j] * sj * (hv[j] - e) + ax[k] * sk * hv[k]
				face.call([a - l, a + l, d + l, d - l], ax[j] * sj + ax[k] * sk)
	for sx: float in [1.0, -1.0]:
		for sy: float in [1.0, -1.0]:
			for sz: float in [1.0, -1.0]:
				face.call([Vector3(sx * h.x, sy * (h.y - e), sz * (h.z - e)), Vector3(sx * (h.x - e), sy * h.y, sz * (h.z - e)),
					Vector3(sx * (h.x - e), sy * (h.y - e), sz * h.z)], Vector3(sx, sy, sz))
	var out := []
	out.resize(Mesh.ARRAY_MAX)
	out[Mesh.ARRAY_VERTEX] = v
	out[Mesh.ARRAY_NORMAL] = n
	out[Mesh.ARRAY_INDEX] = ind
	return out


## BoxMesh (no subdivisions) of full size `size`, as the engine builds it: front and back, right and left, top and
## bottom, two faces interleaved per pass.
static func box_arrays(size: Vector3) -> Array:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var ind := PackedInt32Array()
	var st := size * -0.5
	# [rows, cols, step of the row axis, step of the col axis, point and normal of the first face, of the second]
	var passes := [
		[func(a: float, b: float) -> Vector3: return Vector3(b, -a, -st.z), Vector3(0, 0, 1),
			func(a: float, b: float) -> Vector3: return Vector3(-b, -a, st.z), Vector3(0, 0, -1), st.y, size.y, st.x, size.x],
		[func(a: float, b: float) -> Vector3: return Vector3(-st.x, -a, -b), Vector3(1, 0, 0),
			func(a: float, b: float) -> Vector3: return Vector3(st.x, -a, b), Vector3(-1, 0, 0), st.y, size.y, st.z, size.z],
		[func(a: float, b: float) -> Vector3: return Vector3(-b, -st.y, -a), Vector3(0, 1, 0),
			func(a: float, b: float) -> Vector3: return Vector3(b, st.y, -a), Vector3(0, -1, 0), st.z, size.z, st.x, size.x],
	]
	for ps: Array in passes:
		var thisrow := v.size()
		var prevrow := 0
		var a: float = ps[4]
		for j in 2:
			var b: float = ps[6]
			for i in 2:
				v.append((ps[0] as Callable).call(a, b))
				n.append(ps[1])
				v.append((ps[2] as Callable).call(a, b))
				n.append(ps[3])
				if i > 0 and j > 0:
					var i2 := i * 2
					ind.append_array([prevrow + i2 - 2, prevrow + i2, thisrow + i2 - 2, prevrow + i2, thisrow + i2, thisrow + i2 - 2])
					ind.append_array([prevrow + i2 - 1, prevrow + i2 + 1, thisrow + i2 - 1, prevrow + i2 + 1, thisrow + i2 + 1, thisrow + i2 - 1])
				b += float(ps[7])
			a += float(ps[5])
			prevrow = thisrow
			thisrow = v.size()
	return _arrays(v, n, ind)


## CylinderMesh with both caps, as the engine builds it: the side rings from the top down, the top cap, the bottom cap.
static func cylinder_arrays(top_radius: float, bottom_radius: float, height: float, seg: int, rings: int) -> Array:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var ind := PackedInt32Array()
	var side_y := (bottom_radius - top_radius) / height
	var thisrow := 0
	var prevrow := 0
	for j in rings + 2:
		var t := float(j) / float(rings + 1)
		var radius := top_radius + (bottom_radius - top_radius) * t
		var y := height * 0.5 - height * t
		for i in seg + 1:
			var u := float(i) / float(seg)
			var x := sin(u * TAU)
			var z := cos(u * TAU)
			v.append(Vector3(x * radius, y, z * radius))
			n.append(Vector3(x, side_y, z).normalized())
			if i > 0 and j > 0:
				ind.append_array([prevrow + i - 1, prevrow + i, thisrow + i - 1, prevrow + i, thisrow + i, thisrow + i - 1])
		prevrow = thisrow
		thisrow = v.size()
	for cap: float in [1.0, -1.0]:
		var r := top_radius if cap > 0.0 else bottom_radius
		if r <= 0.0:
			continue
		var y := height * 0.5 * cap
		var centre := v.size()
		v.append(Vector3(0, y, 0))
		n.append(Vector3(0, cap, 0))
		for i in seg + 1:
			var u := float(i) / float(seg)
			v.append(Vector3(sin(u * TAU) * r, y, cos(u * TAU) * r))
			n.append(Vector3(0, cap, 0))
			if i > 0:
				var p := v.size()
				ind.append_array([centre, p - 1, p - 2] if cap > 0.0 else [centre, p - 2, p - 1])
	return _arrays(v, n, ind)


## SphereMesh (full sphere) as the engine builds it: rows from the top pole down.
static func sphere_arrays(radius: float, height: float, seg: int, rings: int) -> Array:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var ind := PackedInt32Array()
	var scale := height * 0.5
	var thisrow := 0
	var prevrow := 0
	for j in rings + 2:
		var t := float(j) / float(rings + 1)
		var w := sin(PI * t)
		var y := scale * cos(PI * t)
		for i in seg + 1:
			var u := float(i) / float(seg)
			var x := sin(u * TAU)
			var z := cos(u * TAU)
			v.append(Vector3(x * radius * w, y, z * radius * w))
			n.append(Vector3(x * w * scale, radius * (y / scale), z * w * scale).normalized())
			if i > 0 and j > 0:
				ind.append_array([prevrow + i - 1, prevrow + i, thisrow + i - 1, prevrow + i, thisrow + i, thisrow + i - 1])
		prevrow = thisrow
		thisrow = v.size()
	return _arrays(v, n, ind)


static func _arrays(v: PackedVector3Array, n: PackedVector3Array, ind: PackedInt32Array) -> Array:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = v
	a[Mesh.ARRAY_NORMAL] = n
	a[Mesh.ARRAY_INDEX] = ind
	return a


## Upper half of the unit sphere (y from 0 to 1), with a flat base cap.
static func unit_dome(seg: int) -> Array:
	return _cached("dome%d" % seg, func() -> Array: return _build_dome(seg))


static func _build_dome(seg: int) -> Array:
	var rings := maxi(4, seg / 4)
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var ind := PackedInt32Array()
	for j in rings + 1:
		var phi := PI * 0.5 * j / rings
		for i in seg + 1:
			var th := TAU * i / seg
			var p := Vector3(cos(phi) * cos(th), sin(phi), cos(phi) * sin(th))
			v.append(p)
			n.append(p.normalized())
	for j in rings:
		for i in seg:
			var a := j * (seg + 1) + i
			var b := a + 1
			var c := a + seg + 1
			var d := c + 1
			_tri_idx(v, n, ind, a, b, d)
			_tri_idx(v, n, ind, a, d, c)
	# base cap
	var centre := v.size()
	v.append(Vector3.ZERO)
	n.append(Vector3.DOWN)
	var rim := v.size()
	for i in seg + 1:
		var th := TAU * i / seg
		v.append(Vector3(cos(th), 0, sin(th)))
		n.append(Vector3.DOWN)
	for i in seg:
		_tri_idx(v, n, ind, centre, rim + i, rim + i + 1, Vector3.DOWN)
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = v
	a[Mesh.ARRAY_NORMAL] = n
	a[Mesh.ARRAY_INDEX] = ind
	return a


## Appends triangle (i, j, k) wound as a front face for normal nrm (default: the first vertex normal).
static func _tri_idx(v: PackedVector3Array, n: PackedVector3Array, ind: PackedInt32Array, i: int, j: int, k: int,
		nrm := Vector3.ZERO) -> void:
	var want := nrm if nrm != Vector3.ZERO else (n[i] + n[j] + n[k])
	if (v[j] - v[i]).cross(v[k] - v[i]).dot(want) > 0.0:
		ind.append_array([i, k, j])
	else:
		ind.append_array([i, j, k])


## Appends a flat triangle with its own three vertices facing nrm.
static func tri(v: PackedVector3Array, n: PackedVector3Array, ind: PackedInt32Array, a: Vector3, b: Vector3,
		c: Vector3, nrm: Vector3) -> void:
	var base := v.size()
	v.append_array([a, b, c])
	n.append_array([nrm, nrm, nrm])
	_tri_idx(v, n, ind, base, base + 1, base + 2, nrm)


static func signed_area(poly: PackedVector2Array) -> float:
	var s := 0.0
	for i in poly.size():
		var a := poly[i]
		var b := poly[(i + 1) % poly.size()]
		s += a.x * b.y - b.x * a.y
	return s * 0.5


## A simple polygon (x right, y up, either winding) extruded from z = 0 to z = depth: two caps plus one flat quad
## per edge. Arcs need enough points in the outline (arch() gives SEG_ROUND per half circle).
static func extrude(poly: PackedVector2Array, depth: float) -> Array:
	var p := poly.duplicate()
	if signed_area(p) < 0.0:
		p.reverse()
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var ind := PackedInt32Array()
	var t := Geometry2D.triangulate_polygon(p)
	for i in range(0, t.size(), 3):
		var a := p[t[i]]
		var b := p[t[i + 1]]
		var c := p[t[i + 2]]
		tri(v, n, ind, Vector3(a.x, a.y, 0), Vector3(b.x, b.y, 0), Vector3(c.x, c.y, 0), Vector3.FORWARD)
		tri(v, n, ind, Vector3(a.x, a.y, depth), Vector3(b.x, b.y, depth), Vector3(c.x, c.y, depth), Vector3.BACK)
	for i in p.size():
		var a := p[i]
		var b := p[(i + 1) % p.size()]
		var e := b - a
		if e.length() < 1e-6:
			continue
		var out := Vector3(e.y, -e.x, 0).normalized()
		var a0 := Vector3(a.x, a.y, 0)
		var b0 := Vector3(b.x, b.y, 0)
		var a1 := Vector3(a.x, a.y, depth)
		var b1 := Vector3(b.x, b.y, depth)
		tri(v, n, ind, a0, b0, b1, out)
		tri(v, n, ind, a0, b1, a1, out)
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = n
	arr[Mesh.ARRAY_INDEX] = ind
	return arr


## Transform that maps the unit cylinder (axis Y, centred) onto a rod from a to b with radius r.
static func rod_xf(a: Vector3, b: Vector3, r: float) -> Transform3D:
	var d := b - a
	var len := d.length()
	var y := d / len if len > 1e-6 else Vector3.UP
	var ref := Vector3.UP if absf(y.y) < 0.9 else Vector3.RIGHT
	var x := ref.cross(y).normalized()
	var z := x.cross(y)
	return Transform3D(Basis(x * r, y * maxf(len, 1e-4), z * r), (a + b) * 0.5)


## Outline of a block w wide and h tall (x from -w/2, y from 0) with a round headed arch opening of width ow whose
## springing line is at spring. The opening runs down to y = 0.
static func arch(w: float, h: float, ow: float, spring: float, seg := SEG_ROUND) -> PackedVector2Array:
	var p := PackedVector2Array()
	var r := ow * 0.5
	p.append(Vector2(-w * 0.5, 0))
	p.append(Vector2(-r, 0))
	for i in seg + 1:
		var a := PI - PI * i / seg
		p.append(Vector2(cos(a) * r, spring + sin(a) * r))
	p.append(Vector2(r, 0))
	p.append(Vector2(w * 0.5, 0))
	p.append(Vector2(w * 0.5, h))
	p.append(Vector2(-w * 0.5, h))
	return p


## A curved shell outline: an arc from angle a0 to a1 (radians, 0 = +x) of radius r around c, thickness th.
static func arc_shell(c: Vector2, r: float, th: float, a0: float, a1: float, seg := SEG_MID) -> PackedVector2Array:
	var p := PackedVector2Array()
	for i in seg + 1:
		var a := lerpf(a0, a1, float(i) / seg)
		p.append(c + Vector2(cos(a), sin(a)) * r)
	for i in seg + 1:
		var a := lerpf(a1, a0, float(i) / seg)
		p.append(c + Vector2(cos(a), sin(a)) * (r - th))
	return p


## A polyline (x right, y up) given a thickness th on its right hand side: the outline of a bent plate (canopies).
static func strip(pts: PackedVector2Array, th: float) -> PackedVector2Array:
	var out := pts.duplicate()
	var inner := PackedVector2Array()
	for i in pts.size():
		var a := pts[maxi(0, i - 1)]
		var b := pts[mini(pts.size() - 1, i + 1)]
		var t := (b - a).normalized()
		inner.append(pts[i] + Vector2(t.y, -t.x) * th)
	inner.reverse()
	out.append_array(inner)
	return out


## Outline of a round headed opening ow wide whose springing line is at spring (a panel shape for niches).
static func arch_opening(ow: float, spring: float, seg := SEG_MID) -> PackedVector2Array:
	var p := PackedVector2Array()
	var r := ow * 0.5
	p.append(Vector2(-r, 0))
	p.append(Vector2(r, 0))
	for i in seg + 1:
		var a := PI * i / seg
		p.append(Vector2(cos(a) * r, spring + sin(a) * r))
	return p


## Basis that stands a footprint outline up: outline x -> +X, outline y -> -Z (north), extrusion -> +Y.
static func upright() -> Basis:
	return Basis(Vector3(1, 0, 0), Vector3(0, 0, -1), Vector3(0, 1, 0))


## Basis for side profiles of things facing -Z: outline x -> +Z (back), outline y -> +Y, extrusion -> -X.
## Place it at x = +width/2 so the solid spans the full width.
static func side() -> Basis:
	return Basis(Vector3(0, 0, 1), Vector3(0, 1, 0), Vector3(-1, 0, 0))


## A rectangle (x from x0 to x1, y from y0 to y1) with its corners rounded by rad (seg points per corner).
static func rounded_rect(x0: float, y0: float, x1: float, y1: float, rad: float, seg := 6) -> PackedVector2Array:
	var p := PackedVector2Array()
	var corners := [[Vector2(x1 - rad, y0 + rad), -PI * 0.5], [Vector2(x1 - rad, y1 - rad), 0.0],
		[Vector2(x0 + rad, y1 - rad), PI * 0.5], [Vector2(x0 + rad, y0 + rad), PI]]
	for c in corners:
		for i in seg + 1:
			var a: float = c[1] + PI * 0.5 * i / seg
			p.append(c[0] + Vector2(cos(a), sin(a)) * rad)
	return p


## The arrays of a primitive without its faces that face down (normal y under -0.5): a box set into the ground
## (P2-076). Indexed or not; the vertices are kept, only the indices go.
static func no_bottom(a: Array) -> Array:
	var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var idx: PackedInt32Array = a[Mesh.ARRAY_INDEX] if a[Mesh.ARRAY_INDEX] is PackedInt32Array and not (a[Mesh.ARRAY_INDEX] as PackedInt32Array).is_empty() else PackedInt32Array()
	if idx.is_empty():
		idx.resize(v.size() - v.size() % 3)
		for i in idx.size():
			idx[i] = i
	var keep := PackedInt32Array()
	for t in idx.size() / 3:
		var p0 := v[idx[t * 3]]
		# Godot's front face is clockwise seen from the front: the front normal is (c - a) x (b - a)
		var nrm := (v[idx[t * 3 + 2]] - p0).cross(v[idx[t * 3 + 1]] - p0)
		if nrm.length_squared() > 0.0 and nrm.normalized().y < -0.5:
			continue
		keep.append_array([idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]])
	var out := a.duplicate()
	out[Mesh.ARRAY_INDEX] = keep
	return out

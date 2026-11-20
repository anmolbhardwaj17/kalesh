## A cross-section swept along a ground polyline (P2-298, the plinth of the Lal Qila fence and the Lal Mandir railing):
## one continuous mesh with mitred joints, so a long plinth has no box ends, steps or seams every metre (the critic read
## "flat red with block seams"). The section is a list of points (across m to the left of the way, y m over the
## ground at that point) in order round the solid, outside on the right of the walk along it (up the left face, across
## the top, down the right face); each point has a colour factor, so a face can darken toward its foot (splash, damp)
## with no edge. Every point of the line also takes a small tone of its own (`vary`), blended smoothly along. Flat
## normals per face, Godot's clockwise front faces, written into a Geo.Sink batch (its vertex colours multiply `col`).
extends RefCounted

const Geo := preload("res://scenes/standin/geo.gd")


## Sweeps `section` along `pts` (each point's y is the ground there). `muls`: a colour factor per section point.
## `caps`: close both ends with the section's outline. `vary`: the share a point's tone may shift (0 to about 0.1).
static func sweep(s: Geo.Sink, mat: String, col: Color, pts: PackedVector3Array, section: PackedVector2Array, muls: PackedFloat32Array, caps: bool, vary: float) -> void:
	var path := _clean(pts)
	var n := path.size()
	if n < 2 or section.size() < 2:
		return
	# the mitre of every point: the direction a section's "across" runs there and how far it is stretched
	var dirs: Array[Vector2] = []
	var tones := PackedFloat32Array()
	for k in n:
		var a := Vector2(path[maxi(k - 1, 0)].x, path[maxi(k - 1, 0)].z)
		var b := Vector2(path[k].x, path[k].z)
		var c := Vector2(path[mini(k + 1, n - 1)].x, path[mini(k + 1, n - 1)].z)
		var d0 := (b - a).normalized() if k > 0 else (c - b).normalized()
		var d1 := (c - b).normalized() if k < n - 1 else d0
		var l0 := Vector2(-d0.y, d0.x)
		var l1 := Vector2(-d1.y, d1.x)
		var mi := (l0 + l1).normalized()
		var stretch := 1.0 / maxf(mi.dot(l1), 0.5)
		dirs.append(mi * stretch)
		tones.append(1.0 + (_h(b.x * 0.71 + b.y * 1.37) - 0.5) * 2.0 * vary)
	var v := PackedVector3Array()
	var nm := PackedVector3Array()
	var cl := PackedColorArray()
	var idx := PackedInt32Array()
	for k in n - 1:
		for j in section.size() - 1:
			var p0 := _at(path[k], dirs[k], section[j])
			var p1 := _at(path[k], dirs[k], section[j + 1])
			var q0 := _at(path[k + 1], dirs[k + 1], section[j])
			var q1 := _at(path[k + 1], dirs[k + 1], section[j + 1])
			var c0 := muls[j] * tones[k]
			var c1 := muls[j + 1] * tones[k]
			var e0 := muls[j] * tones[k + 1]
			var e1 := muls[j + 1] * tones[k + 1]
			# outward: the section edge's normal (the section runs clockwise round the solid), turned into the world
			var e := section[j + 1] - section[j]
			var n2 := Vector2(-e.y, e.x).normalized()
			var ac := (dirs[k] + dirs[k + 1]).normalized()
			_quad(v, nm, cl, idx, p0, p1, q1, q0, [c0, c1, e1, e0], Vector3(ac.x * n2.x, n2.y, ac.y * n2.x))
	if caps:
		for end in [0, n - 1]:
			var poly := PackedVector2Array()
			for q in section:
				poly.append(q)
			var tri := Geometry2D.triangulate_polygon(poly)
			var back := 1.0 if end == 0 else -1.0
			var along := Vector3(path[mini(end + 1, n - 1)] - path[maxi(end - 1, 0)])
			along.y = 0.0
			var want := -along.normalized() * back
			for t in range(0, tri.size(), 3):
				var a := _at(path[end], dirs[end], section[tri[t]])
				var b := _at(path[end], dirs[end], section[tri[t + 1]])
				var c := _at(path[end], dirs[end], section[tri[t + 2]])
				_tri(v, nm, cl, idx, a, b, c, [muls[tri[t]], muls[tri[t + 1]], muls[tri[t + 2]]], want)
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = nm
	arr[Mesh.ARRAY_COLOR] = cl
	arr[Mesh.ARRAY_INDEX] = idx
	s.put(mat, arr, Transform3D.IDENTITY, col)


## A point of the polyline with the duplicates (under 2 cm apart) left out.
static func _clean(pts: PackedVector3Array) -> PackedVector3Array:
	var out := PackedVector3Array()
	for p in pts:
		if out.is_empty() or Vector2(p.x - out[out.size() - 1].x, p.z - out[out.size() - 1].z).length() > 0.02:
			out.append(p)
	return out


static func _at(p: Vector3, across: Vector2, q: Vector2) -> Vector3:
	return Vector3(p.x + across.x * q.x, p.y + q.y, p.z + across.y * q.x)


## A quad a b c d with its corner colour factors, facing `want`.
static func _quad(v: PackedVector3Array, nm: PackedVector3Array, cl: PackedColorArray, idx: PackedInt32Array, a: Vector3, b: Vector3, c: Vector3, d: Vector3, f: Array, want: Vector3) -> void:
	var nrm := (b - a).cross(d - a) + (d - c).cross(b - c)
	if nrm.length_squared() < 1e-12:
		return
	nrm = nrm.normalized()
	if nrm.dot(want) < 0.0:
		nrm = -nrm
	var base := v.size()
	v.append_array([a, b, c, d])
	nm.append_array([nrm, nrm, nrm, nrm])
	for x: float in f:
		cl.append(Color(x, x, x, 1.0))
	# (Godot's front face is clockwise seen from the front: (c - a) x (b - a) points out)
	if (c - a).cross(b - a).dot(nrm) > 0.0:
		idx.append_array([base, base + 1, base + 2, base, base + 2, base + 3])
	else:
		idx.append_array([base, base + 2, base + 1, base, base + 3, base + 2])


## A triangle facing `want`.
static func _tri(v: PackedVector3Array, nm: PackedVector3Array, cl: PackedColorArray, idx: PackedInt32Array, a: Vector3, b: Vector3, c: Vector3, f: Array, want: Vector3) -> void:
	var nrm := (b - a).cross(c - a)
	if nrm.length_squared() < 1e-12:
		return
	nrm = nrm.normalized()
	if nrm.dot(want) < 0.0:
		nrm = -nrm
	var base := v.size()
	v.append_array([a, b, c])
	nm.append_array([nrm, nrm, nrm])
	for x: float in f:
		cl.append(Color(x, x, x, 1.0))
	if (c - a).cross(b - a).dot(nrm) > 0.0:
		idx.append_array([base, base + 1, base + 2])
	else:
		idx.append_array([base, base + 2, base + 1])


static func _h(x: float) -> float:
	return fposmod(sin(x * 12.9898 + 4.1) * 43758.5453, 1.0)

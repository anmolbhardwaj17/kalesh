## Mesh builder of the visible running gear (P2-326, harness/design/VEHICLE_PLATFORM.md section 4) in the vehicle_b
## vertex format (game/vehicles/shaders/vehicle_b.gdshader): colour in COLOR (sRGB, as the model build bakes it), the
## part class in UV2.x and its ambient occlusion in UV2.y. Classes: 2 dark, 3 metal, 10 tyre, 11 rim (the platform
## shader vehicle_p.gdshader, P2-329).
## Faces are given with an outward hint and wound for Godot (clockwise seen from the front), so the shader's back face
## darkening never shows on an outside. `mirror` builds the left part of a right one: x is negated and the winding
## follows, never a negative scale. `xf` (rotation and translation) places the primitives that follow.
## Units: metres. No class_name: loaded by path.
extends RefCounted

const CLS_DARK := 2
const CLS_METAL := 3
const CLS_TYRE := 10
const CLS_RIM := 11

var verts := PackedVector3Array()
var norms := PackedVector3Array()
var cols := PackedColorArray()
var uv2s := PackedVector2Array()
var idx := PackedInt32Array()
var mirror := false
var xf := Transform3D.IDENTITY
## The paint of what follows: sRGB colour, class and occlusion (0 dark crease, 1 open).
var col := Color(0.5, 0.5, 0.5)
var cls := CLS_METAL
var ao := 1.0


func set_paint(c: Color, k: int, occ := 1.0) -> void:
	col = c
	cls = k
	ao = occ


func tri_count() -> int:
	return idx.size() / 3


## One vertex in the builder's frame (xf, then the mirror): its index.
func vert(p: Vector3, n: Vector3, occ := -1.0) -> int:
	var q := xf * p
	var m := xf.basis * n
	if mirror:
		q.x = -q.x
		m.x = -m.x
	verts.append(q)
	norms.append(m.normalized() if m.length_squared() > 1e-12 else Vector3.UP)
	cols.append(col)
	uv2s.append(Vector2(float(cls), ao if occ < 0.0 else occ))
	return verts.size() - 1


## A triangle of three vertex indices facing `hint` (a direction in the builder's frame before the mirror).
func tri(a: int, b: int, c: int, hint: Vector3) -> void:
	var h := xf.basis * hint
	if mirror:
		h.x = -h.x
	var g := (verts[b] - verts[a]).cross(verts[c] - verts[a])
	# Godot draws a face as front when its corners run clockwise seen from the front: (c - a) x (b - a) faces out
	if g.dot(h) > 0.0:
		idx.append_array([a, c, b])
	else:
		idx.append_array([a, b, c])


## A flat quad (corners in order round its edge) facing `hint`.
func quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, hint: Vector3, occ := -1.0) -> void:
	var n := hint.normalized()
	var ia := vert(a, n, occ)
	var ib := vert(b, n, occ)
	var ic := vert(c, n, occ)
	var id := vert(d, n, occ)
	tri(ia, ib, ic, hint)
	tri(ia, ic, id, hint)


## A six faced solid from its 8 corners: a0..a3 one end round its edge, b0..b3 the other end in the same order. Flat
## faces, each facing away from the solid's centre.
func hexa(c: Array) -> void:
	var mid := Vector3.ZERO
	for p: Vector3 in c:
		mid += p
	mid /= 8.0
	var faces := [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
	for f: Array in faces:
		var p0: Vector3 = c[f[0]]
		var p1: Vector3 = c[f[1]]
		var p2: Vector3 = c[f[2]]
		var p3: Vector3 = c[f[3]]
		var fc := (p0 + p1 + p2 + p3) * 0.25
		var n := (p1 - p0).cross(p2 - p0) + (p2 - p0).cross(p3 - p0)
		if n.dot(fc - mid) < 0.0:
			n = -n
		quad(p0, p1, p2, p3, n)


## An axis aligned box from lo to hi (12 triangles).
func box(lo: Vector3, hi: Vector3) -> void:
	hexa([Vector3(lo.x, lo.y, lo.z), Vector3(hi.x, lo.y, lo.z), Vector3(hi.x, hi.y, lo.z), Vector3(lo.x, hi.y, lo.z),
		Vector3(lo.x, lo.y, hi.z), Vector3(hi.x, lo.y, hi.z), Vector3(hi.x, hi.y, hi.z), Vector3(lo.x, hi.y, hi.z)])


## A box of size sz centred at c, turned by basis b.
func obox(c: Vector3, sz: Vector3, b := Basis.IDENTITY) -> void:
	var h := sz * 0.5
	var out := []
	for k in 8:
		var s := Vector3(-1.0 if k in [0, 3, 4, 7] else 1.0, -1.0 if k in [0, 1, 4, 5] else 1.0, -1.0 if k < 4 else 1.0)
		out.append(c + b * (h * s))
	hexa(out)


## A surface of revolution about the X axis through `at`: profile points (axial x, radius r) walked so the outside lies
## to the left of the walk in the (x, r) plane. Smooth round the axis and across gentle bends of the profile; a bend
## over `crease` degrees is hard. `seg` sides; `phase` turns the first side (radians).
func lathe(profile: Array, seg: int, at := Vector3.ZERO, crease := 40.0, phase := 0.0) -> void:
	var segs := []
	for i in profile.size() - 1:
		var a: Vector2 = profile[i]
		var b: Vector2 = profile[i + 1]
		var d := b - a
		if d.length() < 1e-6:
			continue
		var nn := Vector2(-d.y, d.x).normalized()
		segs.append([a, b, nn])
	var cos_c := cos(deg_to_rad(crease))
	for s in segs.size():
		var a: Vector2 = segs[s][0]
		var b: Vector2 = segs[s][1]
		var n0: Vector2 = segs[s][2]
		var n1: Vector2 = n0
		if s > 0 and (segs[s - 1][2] as Vector2).dot(n0) > cos_c and (segs[s - 1][1] as Vector2).is_equal_approx(a):
			n0 = ((segs[s - 1][2] as Vector2) + n0).normalized()
		if s < segs.size() - 1 and (segs[s + 1][2] as Vector2).dot(n1) > cos_c and (segs[s + 1][0] as Vector2).is_equal_approx(b):
			n1 = ((segs[s + 1][2] as Vector2) + n1).normalized()
		var ring0: Array[int] = []
		var ring1: Array[int] = []
		for k in seg + 1:
			var ang := phase + TAU * float(k) / seg
			var dir := Vector3(0.0, cos(ang), sin(ang))
			ring0.append(vert(at + Vector3(a.x, 0, 0) + dir * a.y, Vector3(n0.x, 0, 0) + dir * n0.y))
			ring1.append(vert(at + Vector3(b.x, 0, 0) + dir * b.y, Vector3(n1.x, 0, 0) + dir * n1.y))
		var segn := (segs[s][2] as Vector2)
		for k in seg:
			var ang := phase + TAU * (float(k) + 0.5) / seg
			var dir := Vector3(0.0, cos(ang), sin(ang))
			var hint := Vector3(segn.x, 0, 0) + dir * segn.y
			# a ring on the axis is a fan: one triangle a side
			if a.y > 1e-6:
				tri(ring0[k], ring0[k + 1], ring1[k + 1] if b.y > 1e-6 else ring1[k], hint)
			if b.y > 1e-6:
				tri(ring0[k], ring1[k + 1], ring1[k], hint)


## A flat ring (annulus) in the plane x = at.x facing +X (face 1) or -X (face -1), radii r0 to r1.
func disc(at: Vector3, r0: float, r1: float, seg: int, face := 1.0, phase := 0.0) -> void:
	lathe([Vector2(at.x, r1), Vector2(at.x, r0)] if face > 0.0 else [Vector2(at.x, r0), Vector2(at.x, r1)], seg, Vector3(0, at.y, at.z), 40.0, phase)


## A round tube of radius r from a to b with `sides` sides, closed at both ends when `caps`.
func tube(a: Vector3, b: Vector3, r: float, sides := 8, caps := true) -> void:
	var d := b - a
	var len := d.length()
	if len < 1e-6:
		return
	var old := xf
	xf = old * Transform3D(_frame_x(d / len), a)
	var prof := [Vector2(0.0, r), Vector2(len, r)]
	if caps:
		prof = [Vector2(0.0, 0.0), Vector2(0.0, r), Vector2(0.0, r), Vector2(len, r), Vector2(len, r), Vector2(len, 0.0)]
	lathe(prof, sides, Vector3.ZERO, 40.0, PI / sides)
	xf = old


## A round pipe swept along a polyline (the exhaust, P2-328): `sides` sides of radius r, smooth round. The section is
## carried from segment to segment without twist (turned about each bend's own axis), and each joint's ring is the
## incoming section cut by the bend's bisecting plane (a mitre: the walls stay straight up to the joint). Open ends.
func pipe(pts: Array, r: float, sides := 8) -> void:
	var n := pts.size()
	if n < 2:
		return
	var dirs: Array[Vector3] = []
	for i in n - 1:
		dirs.append(((pts[i + 1] as Vector3) - (pts[i] as Vector3)).normalized())
	var u := _frame_x(dirs[0]).y
	var rings := []
	for i in n:
		var p: Vector3 = pts[i]
		var din: Vector3 = dirs[maxi(0, i - 1)]
		var dout: Vector3 = dirs[mini(n - 2, i)]
		var t := (din + dout).normalized()
		var v := din.cross(u).normalized()
		var ring: Array[int] = []
		for k in sides + 1:
			var a := TAU * float(k) / sides
			var off := (u * cos(a) + v * sin(a)) * r
			# onto the bisecting plane along the incoming segment
			var q := p + off - din * (off.dot(t) / maxf(0.2, din.dot(t)))
			ring.append(vert(q, off))
		rings.append(ring)
		if i > 0 and i < n - 1:
			var ax := din.cross(dout)
			if ax.length() > 1e-6:
				# the section turned onto the outgoing segment about the bend's axis (no twist)
				u = u.rotated(ax.normalized(), din.signed_angle_to(dout, ax.normalized()))
			u = (u - dout * u.dot(dout)).normalized()
	for i in n - 1:
		var r0: Array = rings[i]
		var r1: Array = rings[i + 1]
		var mid := ((pts[i] as Vector3) + (pts[i + 1] as Vector3)) * 0.5
		for k in sides:
			var hint := (verts[r0[k]] + verts[r0[k + 1]] + verts[r1[k]] + verts[r1[k + 1]]) * 0.25
			var h := _unmirror(hint - (xf * mid if not mirror else _mirror_pt(xf * mid)))
			tri(r0[k], r0[k + 1], r1[k + 1], h)
			tri(r0[k], r1[k + 1], r1[k], h)


func _mirror_pt(p: Vector3) -> Vector3:
	return Vector3(-p.x, p.y, p.z)


## A swept rectangular section along a polyline (a frame rail): w across (in the plane of `side`), h along `up`.
## Joints are mitred; flat faces; the ends are closed.
func rail(pts: Array, w: float, h: float, up := Vector3.UP) -> void:
	var n := pts.size()
	var rings := []
	for i in n:
		var p: Vector3 = pts[i]
		var t := Vector3.ZERO
		if i > 0:
			t += (p - (pts[i - 1] as Vector3)).normalized()
		if i < n - 1:
			t += ((pts[i + 1] as Vector3) - p).normalized()
		t = t.normalized()
		var side := up.cross(t).normalized()
		var u := t.cross(side).normalized()
		# mitre: stretch the section so the faces stay parallel to the segments
		var k := 1.0
		if i > 0 and i < n - 1:
			k = 1.0 / maxf(0.5, ((p - (pts[i - 1] as Vector3)).normalized()).dot(t))
		var hw := w * 0.5
		var hh := h * 0.5 * k
		rings.append([p - side * hw - u * hh, p + side * hw - u * hh, p + side * hw + u * hh, p - side * hw + u * hh])
	for i in n - 1:
		var r0: Array = rings[i]
		var r1: Array = rings[i + 1]
		var mid := ((pts[i] as Vector3) + (pts[i + 1] as Vector3)) * 0.5
		for f in 4:
			var a: Vector3 = r0[f]
			var b: Vector3 = r0[(f + 1) % 4]
			var c: Vector3 = r1[(f + 1) % 4]
			var d: Vector3 = r1[f]
			quad(a, b, c, d, (a + b + c + d) * 0.25 - mid)
	for e: int in [0, n - 1]:
		var r: Array = rings[e]
		var out: Vector3 = ((pts[0] as Vector3) - (pts[1] as Vector3)) if e == 0 else ((pts[n - 1] as Vector3) - (pts[n - 2] as Vector3))
		quad(r[0], r[1], r[2], r[3], out)


## A coil spring along +Y from y 0 to `length`: `turns` turns of radius `r` (to the wire centre), wire radius `wr`,
## `per_turn` steps a turn and `sides` sides to the wire. The end turns are closed flat (ground ends), the wire ends
## are capped.
func coil(length: float, r: float, wr: float, turns: float, per_turn := 10, sides := 5) -> void:
	var steps := int(ceil(turns * per_turn))
	var rings: Array = []
	var centres: Array = []
	for s in steps + 1:
		var u := float(s) / steps
		var ang := TAU * turns * u
		# the end quarter turns climb only the wire's thickness (a flat seat), the active turns share the rest
		var y := _coil_y(u, turns, length, wr)
		var c := Vector3(cos(ang) * r, y, sin(ang) * r)
		var tang := Vector3(-sin(ang) * r * TAU * turns, 0.0, cos(ang) * r * TAU * turns)
		tang.y = (_coil_y(minf(1.0, u + 0.001), turns, length, wr) - _coil_y(maxf(0.0, u - 0.001), turns, length, wr)) / 0.002
		tang = tang.normalized()
		var radial := Vector3(cos(ang), 0, sin(ang))
		var bin := tang.cross(radial).normalized()
		var ring: Array[int] = []
		for k in sides + 1:
			var a := TAU * float(k) / sides
			var nrm := radial * cos(a) + bin * sin(a)
			ring.append(vert(c + nrm * wr, nrm))
		rings.append(ring)
		centres.append(c)
	for s in steps:
		var r0: Array = rings[s]
		var r1: Array = rings[s + 1]
		for k in sides:
			var hint := (verts[r0[k]] + verts[r1[k + 1]]) * 0.5 - (((centres[s] as Vector3) + (centres[s + 1] as Vector3)) * 0.5)
			hint = _unmirror(hint)
			tri(r0[k], r0[k + 1], r1[k + 1], hint)
			tri(r0[k], r1[k + 1], r1[k], hint)


func _coil_y(u: float, turns: float, length: float, wr: float) -> float:
	var seat := 0.75 / turns
	if u < seat:
		return wr + (u / seat) * wr
	if u > 1.0 - seat:
		return length - wr - ((1.0 - u) / seat) * wr
	return lerpf(wr * 2.0, length - wr * 2.0, (u - seat) / (1.0 - 2.0 * seat))


## Undo the builder's frame and mirror on a direction already in mesh space (a hint taken from built vertices).
func _unmirror(d: Vector3) -> Vector3:
	var m := d
	if mirror:
		m.x = -m.x
	return xf.basis.inverse() * m


## A basis whose X axis is `d` (unit), the other two any stable perpendiculars.
static func _frame_x(d: Vector3) -> Basis:
	var ref := Vector3.UP if absf(d.y) < 0.9 else Vector3.BACK
	var z := d.cross(ref).normalized()
	var y := z.cross(d).normalized()
	return Basis(d, y, z)


## The mesh: one surface, its material set.
func mesh(mat: Material, name := "") -> ArrayMesh:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = norms
	arrays[Mesh.ARRAY_COLOR] = cols
	arrays[Mesh.ARRAY_TEX_UV2] = uv2s
	arrays[Mesh.ARRAY_INDEX] = idx
	var m := ArrayMesh.new()
	if verts.is_empty():
		return m
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	m.surface_set_material(0, mat)
	if name != "":
		m.resource_name = name
	return m

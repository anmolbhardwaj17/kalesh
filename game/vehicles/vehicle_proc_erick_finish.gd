## The e-rickshaw's close finish and wear (P2-679), split from vehicle_proc_erick.gd. The auto beside it reads worn
## because its atlas carries grime, fade and scuffs; the procedural e-rickshaw has no atlas, so its wear rides in the
## paint class vertex colours (vehicle_b.gdshader repaints class 0 by the vertex luminance, so a darker vertex is the
## same paint gone grimy and a lighter one the same paint sun-faded) and in small parts with a cause:
##   - paint films on the tub sides, the rear wall and the cowl sides: grime heavy low down and round the rear wheel
##     arch (road splash), the paint chalky toward the sun, polished by hands at the entry; soft, from value noise,
##     each film cell clipped to the panel's outline so no gap shows the clean panel under it (4 mm off the panel);
##   - a dent at a rear corner (a kerb or a cycle rickshaw), its normals bent in so the sun draws its hollow;
##   - scratches to bare steel past the dent and on the nose, rust where water stands (the arch foot, the footboard);
##   - stickers: the owner's phone number, a round disc on the rear wall, a 48 V warning on the battery box;
##   - the battery box under the passenger benches with louvres and a hasp, and its cables to the motor.
## Ids and frames as in vehicle_proc_erick.gd (faces -Z, origin on the ground at its middle, metres).
extends RefCounted

const Geo := preload("res://scenes/standin/geo.gd")

## The paint class grey the set repaints (vehicle_proc.gd BASE): film colours are it scaled in linear light.
const BASE := Color("#b5b5b5")
## A film or sticker layer sits this far off the face under it (game/world/kits/layers.gd).
const STEP := 0.004
const FILM_CELL := 0.125
const RUST := Color("#6e3b22")
const BARE := Color("#bdbab2")
const DUST := Color("#8c7f6a")
const MUD := Color("#5a4d3d")


## The paint colour at factor f of the base luminance (1 = the clean paint; the shader clamps 0.35 to 1.5).
static func paint_at(f: float) -> Color:
	var l := BASE.srgb_to_linear()
	return Color(l.r * f, l.g * f, l.b * f).linear_to_srgb()


static func _hash(p: Vector2) -> float:
	return fposmod(sin(p.dot(Vector2(127.1, 311.7))) * 43758.5453, 1.0)


## Smooth value noise in 0..1.
static func noise(p: Vector2) -> float:
	var i := p.floor()
	var f := p - i
	f = f * f * (Vector2(3, 3) - f * 2.0)
	var a := _hash(i)
	var b := _hash(i + Vector2(1, 0))
	var c := _hash(i + Vector2(0, 1))
	var d := _hash(i + Vector2(1, 1))
	return lerpf(lerpf(a, b, f.x), lerpf(c, d, f.x), f.y)


## A paint film over poly (2D outline in the face's own coordinates), cut in cells of FILM_CELL, each cell clipped to
## the outline. to3: maps a 2D point to the model frame; nrm: the face's outward normal; fn: factor at a 2D point.
static func film(s: Geo.Sink, poly: PackedVector2Array, to3: Callable, nrm: Vector3, fn: Callable) -> void:
	var lo := poly[0]
	var hi := poly[0]
	for p in poly:
		lo = Vector2(minf(lo.x, p.x), minf(lo.y, p.y))
		hi = Vector2(maxf(hi.x, p.x), maxf(hi.y, p.y))
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var ind := PackedInt32Array()
	var u := lo.x
	while u < hi.x - 1e-4:
		var w := lo.y
		var u1 := minf(u + FILM_CELL, hi.x)
		while w < hi.y - 1e-4:
			var w1 := minf(w + FILM_CELL, hi.y)
			var cell := PackedVector2Array([Vector2(u, w), Vector2(u1, w), Vector2(u1, w1), Vector2(u, w1)])
			for piece: PackedVector2Array in Geometry2D.intersect_polygons(cell, poly):
				var t := Geometry2D.triangulate_polygon(piece)
				var base := v.size()
				for q in piece:
					v.append(to3.call(q))
					n.append(nrm)
					c.append(paint_at(float(fn.call(q))))
				for k in range(0, t.size(), 3):
					Geo._tri_idx(v, n, ind, base + t[k], base + t[k + 1], base + t[k + 2], nrm)
			w = w1
		u = u1
	s.put("paint", _arrays(v, n, ind, c), Transform3D.IDENTITY, Color.WHITE)


static func _arrays(v: PackedVector3Array, n: PackedVector3Array, ind: PackedInt32Array, c := PackedColorArray()) -> Array:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = v
	a[Mesh.ARRAY_NORMAL] = n
	a[Mesh.ARRAY_INDEX] = ind
	if not c.is_empty():
		a[Mesh.ARRAY_COLOR] = c
	return a


## The tub side's wear at (z, y): grime low down and round the rear arch, chalky toward the top, hand polish at the
## entry, all broken up by noise; seed moves the noise so the two sides differ.
static func side_wear(q: Vector2, arch: Vector2, arch_r: float, seed: float) -> float:
	var low := (1.0 - smoothstep(0.38, 0.66, q.y)) * 0.5
	var d := q.distance_to(arch)
	var splash := (1.0 - smoothstep(arch_r, arch_r + 0.26, d)) * 0.4 * (0.6 + noise(q * 9.0 + Vector2(seed, 0)) * 0.8)
	var blot := (noise(q * 6.0 + Vector2(seed * 3.1, 7.0)) - 0.5) * 0.34 + (noise(q * 19.0 + Vector2(1.3, seed)) - 0.5) * 0.12
	var fade := smoothstep(0.6, 0.8, q.y) * 0.22
	var hand := (1.0 - smoothstep(0.0, 0.2, Vector2((q.x + 0.05) * 0.8, (q.y - 0.78) * 2.0).length())) * 0.18
	return clampf(1.0 - low - splash + blot + fade + hand, 0.4, 1.4)


## Wear of a face with its foot at y0: grime toward the foot, noise blots, a little fade up high.
static func plain_wear(q: Vector2, y0: float, seed: float) -> float:
	var low := (1.0 - smoothstep(y0, y0 + 0.28, q.y)) * 0.45
	var blot := (noise(q * 7.0 + Vector2(seed, 2.0)) - 0.5) * 0.32
	return clampf(1.0 - low + blot + smoothstep(y0 + 0.3, y0 + 0.6, q.y) * 0.1, 0.45, 1.35)


## A ragged band along the bottom edge y0 from z0 to z1 (z, y): its top h high on average, broken by noise.
static func sill(z0: float, z1: float, y0: float, h: float, seed: float) -> PackedVector2Array:
	var p := PackedVector2Array([Vector2(z0, y0 - 0.02)])
	var z := z0
	while z <= z1 + 1e-4:
		p.append(Vector2(z, y0 + h * (0.45 + noise(Vector2(z * 6.0, seed * 5.0)) * 0.7 + noise(Vector2(z * 23.0, seed)) * 0.15)))
		z += 0.055
	p.append(Vector2(z1, y0 - 0.02))
	return p


## A ragged band round the wheel arch (centre a, radius r; z, y): splash thrown up by the tyre, w wide on average.
static func arch_band(a: Vector2, r: float, w: float, seed: float) -> PackedVector2Array:
	var outer := PackedVector2Array()
	var inner := PackedVector2Array()
	for i in 11:
		var t := deg_to_rad(lerpf(165.0, 15.0, i / 10.0))
		var d := Vector2(cos(t), sin(t))
		outer.append(a + d * (r + w * (0.45 + noise(Vector2(i * 0.9, seed * 3.0)) * 0.8)))
		inner.append(a + d * (r - 0.01))
	inner.reverse()
	outer.append_array(inner)
	return outer


## A shallow dent: a disc of radius r on the face at c (model frame) with outward normal nrm and in-face axes ax, ay,
## its normals bent toward its middle (the hollow) and its paint a little darker; rings of 12.
static func dent(s: Geo.Sink, c: Vector3, nrm: Vector3, ax: Vector3, ay: Vector3, r: float, f: float) -> void:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var col := PackedColorArray()
	var ind := PackedInt32Array()
	const SEG := 12
	const RINGS := 2
	v.append(c)
	n.append(nrm)
	col.append(paint_at(f * 0.86))
	for k in range(1, RINGS + 1):
		var t := float(k) / RINGS
		for i in SEG:
			var a := TAU * i / SEG
			var d := ax * cos(a) + ay * sin(a) * 0.7
			v.append(c + d * r * t)
			# the slope of a hollow: zero at the middle and the rim, steepest between; the normal leans to the middle
			n.append((nrm - d * sin(PI * t) * 0.55).normalized())
			col.append(paint_at(f * lerpf(0.86, 1.0, t)))
	for i in SEG:
		Geo._tri_idx(v, n, ind, 0, 1 + i, 1 + (i + 1) % SEG, nrm)
	for k in range(1, RINGS):
		var r0 := 1 + (k - 1) * SEG
		var r1 := 1 + k * SEG
		for i in SEG:
			var j := (i + 1) % SEG
			Geo._tri_idx(v, n, ind, r0 + i, r1 + i, r1 + j, nrm)
			Geo._tri_idx(v, n, ind, r0 + i, r1 + j, r0 + j, nrm)
	s.put("paint", _arrays(v, n, ind, col), Transform3D.IDENTITY, Color.WHITE)


## A ragged blob (rust, a scuff) of mean radius r on a face: one face, an outline of 9 points jittered by seed, in
## the face's 2D frame placed by xf (outline x, y on the face, its front toward +Z), a hair off the face.
static func blob(s: Geo.Sink, mat: String, col: Color, r: Vector2, seed: float, xf: Transform3D) -> void:
	var p := PackedVector2Array()
	for i in 9:
		var a := TAU * i / 9.0
		var k := 0.6 + _hash(Vector2(seed, i)) * 0.6
		p.append(Vector2(cos(a) * r.x, sin(a) * r.y) * k)
	plate(s, mat, col, p, xf.translated_local(Vector3(0, 0, 0.0015)))


## A flat one-sided outline (x, y) facing +Z of xf: decals, stickers, figures (a box spends 12 triangles on a
## sticker whose edges nobody sees).
static func plate(s: Geo.Sink, mat: String, col: Color, p: PackedVector2Array, xf: Transform3D) -> void:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var ind := PackedInt32Array()
	var t := Geometry2D.triangulate_polygon(p)
	if t.is_empty():
		p = p.duplicate()
		p.reverse()
		t = Geometry2D.triangulate_polygon(p)
	for k in range(0, t.size(), 3):
		Geo.tri(v, n, ind, Vector3(p[t[k]].x, p[t[k]].y, 0), Vector3(p[t[k + 1]].x, p[t[k + 1]].y, 0), Vector3(p[t[k + 2]].x, p[t[k + 2]].y, 0), Vector3.BACK)
	s.put(mat, _arrays(v, n, ind), xf, col)


## A rectangle decal centred at c, sz (width along ax, height along ay), facing nrm (ax and ay in the face).
static func quad(s: Geo.Sink, mat: String, col: Color, c: Vector3, sz: Vector2, ax: Vector3, ay: Vector3) -> void:
	var hx := sz.x * 0.5
	var hy := sz.y * 0.5
	plate(s, mat, col, PackedVector2Array([Vector2(-hx, -hy), Vector2(hx, -hy), Vector2(hx, hy), Vector2(-hx, hy)]), frame(c, ax, ay))


## A face frame for the outline helpers: outline x along ax, y along ay, +Z along the outward normal, at o.
static func frame(o: Vector3, ax: Vector3, ay: Vector3) -> Transform3D:
	return Transform3D(Basis(ax, ay, ax.cross(ay)), o)


## Everything above, on the model the e-rickshaw builds (its constants passed in so the two files agree).
## panel: the tub side outline (z, y); w: the body width; arch: the rear wheel arch centre (z, y) and radius;
## cowl: the cowl's inset side outline (z, y) and its half width; hl: half the length.
static func build(small: Geo.Sink, panel: PackedVector2Array, w: float, arch: Vector2, arch_r: float, cowl: PackedVector2Array,
		cowl_hw: float, hl: float) -> void:
	for sx: float in [-1.0, 1.0]:
		var x := sx * (w * 0.5 + STEP)
		var seed := 3.0 if sx > 0.0 else 11.0
		# the tub side, under the lip of its top edge
		var under := Geometry2D.intersect_polygons(panel, PackedVector2Array([Vector2(-2, 0), Vector2(2, 0), Vector2(2, 0.782), Vector2(-2, 0.782)]))
		for part: PackedVector2Array in under:
			film(small, part, func(q: Vector2) -> Vector3: return Vector3(x, q.y, q.x), Vector3(sx, 0, 0),
				func(q: Vector2) -> float: return side_wear(q, arch, arch_r, seed))
		# the cowl's flat side
		var cx := sx * (cowl_hw + STEP)
		film(small, cowl, func(q: Vector2) -> Vector3: return Vector3(cx, q.y, q.x), Vector3(sx, 0, 0),
			func(q: Vector2) -> float: return plain_wear(q, 0.4, seed + 5.0))
		_side_marks(small, sx, w, arch, arch_r)
		# road dust and mud on the sill and round the arch, clipped to the panel (z, y): pale dry dust higher, dark mud low
		var to_face := func(q: Vector2) -> Vector2: return Vector2(-sx * q.x, q.y)
		var rf := frame(Vector3(x, 0, 0), Vector3(0, 0, -sx), Vector3.UP)
		for layer in 2:
			var h := 0.08 if layer == 0 else 0.04
			var col := DUST if layer == 0 else MUD
			var xf := rf.translated_local(Vector3(0, 0, 0.0015 * (layer + 1)))
			for band: PackedVector2Array in [sill(-1.0, 1.15, 0.38, h, seed + layer), arch_band(arch, arch_r, h * 0.9, seed + layer)]:
				for piece: PackedVector2Array in Geometry2D.intersect_polygons(band, panel):
					var fp := PackedVector2Array()
					for q in piece:
						fp.append(to_face.call(q))
					plate(small, "dark", col, fp, xf)
	# the rear wall under the rear-facing bench (its back face at z 1.115)
	var rz := 1.115 + STEP
	film(small, PackedVector2Array([Vector2(-0.46, 0.38), Vector2(0.46, 0.38), Vector2(0.46, 0.78), Vector2(-0.46, 0.78)]),
		func(q: Vector2) -> Vector3: return Vector3(q.x, q.y, rz), Vector3(0, 0, 1), func(q: Vector2) -> float: return plain_wear(q, 0.38, 17.0))
	_rear_marks(small, rz, hl)
	for layer in 2:
		var band := sill(-0.46, 0.46, 0.38, 0.09 if layer == 0 else 0.045, 23.0 + layer)
		var piece := Geometry2D.intersect_polygons(band, PackedVector2Array([Vector2(-0.46, 0.38), Vector2(0.46, 0.38), Vector2(0.46, 0.78), Vector2(-0.46, 0.78)]))
		for pc: PackedVector2Array in piece:
			plate(small, "dark", DUST if layer == 0 else MUD, pc, Transform3D(Basis.IDENTITY, Vector3(0, 0, rz + 0.0015 * (layer + 1))))
	_battery(small)


## One side's marks: the dent at the rear corner (the right side only: wear is never symmetric), scratches past it
## and along the entry, rust at the arch foot, the owner's phone number sticker.
static func _side_marks(small: Geo.Sink, sx: float, w: float, arch: Vector2, arch_r: float) -> void:
	var x := sx * (w * 0.5 + STEP)
	var out := Vector3(sx, 0, 0)
	var ax := Vector3(0, 0, -sx)
	if sx > 0.0:
		dent(small, Vector3(x + 0.002, 0.56, 1.0), out, Vector3(0, 0, 1), Vector3.UP, 0.075, 0.9)
		dent(small, Vector3(x + 0.002, 0.47, -0.62), out, Vector3(0, 0, 1), Vector3.UP, 0.05, 0.8)
	# scratches to bare steel: a few thin strokes, slanted
	var strokes := [[Vector2(0.82, 0.6), 0.16, 0.12], [Vector2(0.9, 0.67), 0.09, -0.05], [Vector2(-0.45, 0.5), 0.22, 0.04],
		[Vector2(-0.6, 0.45), 0.08, -0.2]] if sx > 0.0 else [[Vector2(0.05, 0.7), 0.18, 0.06], [Vector2(-0.7, 0.47), 0.12, -0.1]]
	for st: Array in strokes:
		var p: Vector2 = st[0]
		# a thin stroke slanted by st[2] (rise over run) in the face
		var dir := (ax + Vector3.UP * float(st[2])).normalized()
		quad(small, "metal", BARE, Vector3(x + sx * 0.003, p.y, p.x), Vector2(float(st[1]), 0.004), dir, out.cross(dir))
	# rust where the water stands: the foot of the arch both ends and the panel's bottom corner
	var rf := frame(Vector3(x + sx * 0.002, 0, 0), ax, Vector3.UP)
	for k in 3:
		var a := deg_to_rad([150.0, 32.0, 120.0][k])
		var q := arch + Vector2(cos(a), sin(a)) * (arch_r + 0.035)
		blob(small, "dark", RUST, Vector2(0.03, 0.022), sx * 7.0 + k, rf.translated_local(Vector3(q.x * -sx, q.y, 0)))
	blob(small, "dark", RUST, Vector2(0.05, 0.02), sx * 3.0, rf.translated_local(Vector3(1.07 * -sx, 0.415, 0)))
	# the phone number sticker (white vinyl, dark figures) low on the side ahead of the arch
	var zc := 0.05 if sx > 0.0 else 0.12
	quad(small, "trim", Color("#e9e5da"), Vector3(x + sx * 0.002, 0.5, zc), Vector2(0.3, 0.045), ax, Vector3.UP)
	for k in 10:
		quad(small, "trim", Color("#23242a"), Vector3(x + sx * 0.004, 0.5, zc - 0.13 + k * 0.029), Vector2(0.017, 0.028), ax, Vector3.UP)


## The rear: a round sticker disc (a red ring round a yellow face with a dark mark), rust along the footboard's lip.
static func _rear_marks(small: Geo.Sink, rz: float, hl: float) -> void:
	var ring := PackedVector2Array()
	var face := PackedVector2Array()
	for i in 18:
		var a := TAU * i / 18.0
		ring.append(Vector2(cos(a), sin(a)) * 0.085)
		face.append(Vector2(cos(a), sin(a)) * 0.066)
	var at := Vector3(0.18, 0.6, rz + 0.001)
	plate(small, "trim", Color("#b52a22"), ring, Transform3D(Basis.IDENTITY, at))
	plate(small, "trim", Color("#e8c23a"), face, Transform3D(Basis.IDENTITY, at + Vector3(0, 0, 0.002)))
	quad(small, "trim", Color("#2a2420"), at + Vector3(0, 0.005, 0.004), Vector2(0.07, 0.02), Vector3.RIGHT, Vector3.UP)
	quad(small, "trim", Color("#2a2420"), at + Vector3(0, -0.03, 0.004), Vector2(0.05, 0.012), Vector3.RIGHT, Vector3.UP)
	# rust on the footboard's rear lip and a scuff of the riders' shoes
	for k in 3:
		blob(small, "dark", RUST, Vector2(0.05, 0.012), 40.0 + k, Transform3D(Basis.IDENTITY, Vector3(-0.3 + k * 0.28, 0.462, hl - 0.039)))
	blob(small, "metal", BARE, Vector2(0.12, 0.05), 51.0, Transform3D(Basis(Vector3.RIGHT, -PI * 0.5), Vector3(0.05, 0.4785, 1.26)))


## The battery box under the forward bench (its front face at z -0.08, facing the driver): a grey steel cover with
## louvres, a hasp with a padlock, a yellow 48 V warning triangle; the heavy red and black cables to the motor.
static func _battery(small: Geo.Sink) -> void:
	var z := -0.08 - STEP
	small.box("metal", Color("#5d6166"), Vector3(0, 0.575, z), Vector3(0.62, 0.3, 0.004))
	for k in 5:
		quad(small, "dark", Color("#1d1f21"), Vector3(-0.12, 0.49 + k * 0.042, z - 0.004), Vector2(0.28, 0.012), Vector3.LEFT, Vector3.UP)
	small.box("metal", Color("#8e9296"), Vector3(0.2, 0.66, z - 0.006), Vector3(0.04, 0.07, 0.008))
	small.box("metal", Color("#b8952e"), Vector3(0.2, 0.6, z - 0.012), Vector3(0.04, 0.045, 0.02))
	var tri := PackedVector2Array([Vector2(-0.045, 0), Vector2(0.045, 0), Vector2(0, 0.075)])
	small.ext("trim", Color("#e4b520"), tri, 0.0015, Transform3D(Basis(Vector3.UP, PI), Vector3(0.12, 0.47, z - 0.004)))
	quad(small, "trim", Color("#1d1e22"), Vector3(0.12, 0.495, z - 0.0065), Vector2(0.01, 0.03), Vector3.LEFT, Vector3.UP)
	# cables: out of the box's foot, under the floor to the motor on the rear axle
	for k in 2:
		var cx := 0.285 + k * 0.025
		var colr := Color("#a5221d") if k == 0 else Color("#1a1a1a")
		small.rod("dark", colr, Vector3(cx, 0.36, 0.0), Vector3(cx, 0.335, 0.5), 0.009, Geo.SEG_THIN)
		small.rod("dark", colr, Vector3(cx, 0.335, 0.5), Vector3(0.19, 0.29 - k * 0.03, 0.66), 0.009, Geo.SEG_THIN)


## A side profile (z, y) given a width with rounded sides (P2-679: the cowl was a flat slab): the outline is pulled in
## by up to b at the two side faces and swells to full size b in from them along a quarter round of `steps` rings, so
## the edge between a side and the front catches the light softly. Smooth normals across the round. Returns the
## inset outline of the side faces (z, y), for the paint film.
static func pillow(s: Geo.Sink, mat: String, col: Color, poly: PackedVector2Array, hw: float, b: float, steps := 3) -> PackedVector2Array:
	var p := poly.duplicate()
	if Geo.signed_area(p) < 0.0:
		p.reverse()
	var m := p.size()
	var vn := PackedVector2Array()
	for i in m:
		var e0 := p[i] - p[(i - 1 + m) % m]
		var e1 := p[(i + 1) % m] - p[i]
		var n0 := Vector2(e0.y, -e0.x).normalized()
		var n1 := Vector2(e1.y, -e1.x).normalized()
		var nn := (n0 + n1).normalized()
		vn.append(nn / maxf(nn.dot(n1), 0.5))
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var ind := PackedInt32Array()
	# rings from the -X side to the +X side: (x, inset, normal x weight, normal outline weight)
	var rings: Array = []
	for k in steps + 1:
		var a := PI * 0.5 * k / steps
		rings.append([-(hw - b + b * cos(a)), b * (1.0 - sin(a)), -cos(a), sin(a)])
	for k in range(steps, -1, -1):
		var a := PI * 0.5 * k / steps
		rings.append([hw - b + b * cos(a), b * (1.0 - sin(a)), cos(a), sin(a)])
	for r: Array in rings:
		for i in m:
			var q: Vector2 = p[i] - vn[i] * float(r[1])
			v.append(Vector3(float(r[0]), q.y, q.x))
			var nv := vn[i].normalized()
			n.append(Vector3(float(r[2]), nv.y * float(r[3]), nv.x * float(r[3])).normalized())
	for j in rings.size() - 1:
		for i in m:
			var a0 := j * m + i
			var a1 := j * m + (i + 1) % m
			var b0 := a0 + m
			var b1 := a1 + m
			var want := (n[a0] + n[a1] + n[b0] + n[b1])
			Geo._tri_idx(v, n, ind, a0, a1, b1, want)
			Geo._tri_idx(v, n, ind, a0, b1, b0, want)
	var inset := PackedVector2Array()
	for i in m:
		inset.append(p[i] - vn[i] * b)
	var t := Geometry2D.triangulate_polygon(inset)
	for sx: float in [-1.0, 1.0]:
		var nrm := Vector3(sx, 0, 0)
		for k in range(0, t.size(), 3):
			var qa := inset[t[k]]
			var qb := inset[t[k + 1]]
			var qc := inset[t[k + 2]]
			Geo.tri(v, n, ind, Vector3(sx * hw, qa.y, qa.x), Vector3(sx * hw, qb.y, qb.x), Vector3(sx * hw, qc.y, qc.x), nrm)
	s.put(mat, _arrays(v, n, ind), Transform3D.IDENTITY, col)
	return inset


## One pass of corner cutting (Chaikin) on a closed outline: each corner becomes two points a quarter in.
static func chaikin(poly: PackedVector2Array) -> PackedVector2Array:
	var out := PackedVector2Array()
	for i in poly.size():
		var a := poly[i]
		var c := poly[(i + 1) % poly.size()]
		out.append(a.lerp(c, 0.25))
		out.append(a.lerp(c, 0.75))
	return out

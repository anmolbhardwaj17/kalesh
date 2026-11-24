## The Red Fort's barbicans (P2-311): the block that stands in front of a gate (red_fort_gate.gd `barbican_of`), read
## from the dated photos of the front (pd01_day_p1 2024-11-06, pd01_day_p2 2023-11-29): a crenellated screen wall about
## 10 m over the forecourt with a round bastion and a red domed chhatri at each front corner and, in front of the Lahori
## Gate, a grass bank behind its parapet. Round 2: the bastions are faceted drums (red_fort_ground.gd `drum`), the string
## courses in the plain dressed trim. Landmark frame: x east, z south, y up from the fort's foot.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const Gate := preload("res://world/landmarks/recipes/red_fort_gate.gd")
const Ground := preload("res://world/landmarks/recipes/red_fort_ground.gd")

const RED := Gate.RED
const RED_DARK := Gate.RED_DARK
const RED_LIGHT := Gate.RED_LIGHT
const GRASS := Color("#6c7642")
const GRASS_DRY := Color("#857f50")
const EARTH := Color("#76604a")


## The barbican: the block in the fort's stone to BARBICAN_H over its ground, its soot-dark foot, a string course,
## merlons along every edge, blind arches on the long faces, a round bastion with a red domed chhatri where its
## outline rounds a corner (the front corners), and on the Lahori Gate's the grass bank behind its front parapet
## (pd01_day_p1, p2).
static func barbican(m: KitMesh, b: Dictionary, g: Dictionary, lod: int) -> void:
	var poly := Gate._poly(b.ring)
	if poly.size() < 3:
		return
	var y0 := float(b.base) - 0.6
	var top := float(b.top) + Gate.BARBICAN_H
	var foot := float(b.base) + 3.0
	if lod <= 1:
		# (both pieces stand on the ground for the stone's contact grime: the face above the dark foot started its own
		# seam 3 m up, a pale band of grime and dust across the face, round 1's "ghost band")
		# (P2-316: and its crest, for the stone's weathering by cause; the foot no darker band of its own)
		m._foot = (m.xf * Vector3(0, float(b.base), 0)).y
		m._top = (m.xf * Vector3(0, top, 0)).y
		if lod == 0:
			# (one prism: the lower one's cap met the face in its plane at the seam and drew a dotted joint at 2 m)
			m.prism(poly, y0, top, RED, RED_LIGHT.darkened(0.12))
		else:
			m.prism(poly, y0, foot, Gate.foot_col(lod), Color(0, 0, 0, 0), false)
			m.prism(poly, foot, top, RED, RED_LIGHT.darkened(0.12))
		m._foot = NAN
		m._top = NAN
	else:
		m.prism(poly, y0, top, RED, RED_LIGHT.darkened(0.12))
	if lod >= 3:
		return
	var area := KitMesh._area(poly)
	for k in poly.size():
		var a2 := poly[k]
		var b2 := poly[(k + 1) % poly.size()]
		var len := a2.distance_to(b2)
		if len < 3.0:
			continue
		var d := (b2 - a2) / len
		var o2 := Vector2(d.y, -d.x) if area > 0.0 else Vector2(-d.y, d.x)
		var o := Vector3(o2.x, 0, o2.y)
		Parts.merlons(m, Vector3(a2.x, top, a2.y) - o * 0.45, Vector3(b2.x, top, b2.y) - o * 0.45, o, 1.4, 2.0, 0.8, lod, RED)
		if lod <= 1:
			# the string course in the plain dressed trim (its own joints, not the wall's coursing running on through it)
			m.use(m.part, "lodge")
			m.box(Vector3((a2.x + b2.x) * 0.5, top - 3.0, (a2.y + b2.y) * 0.5) + o * 0.14, Vector3(len, 0.45, 0.36), RED_LIGHT, atan2(-d.y, d.x), false, false)
			m.use(m.part)
		if lod == 0 and len > 8.0:
			var basis := Basis(Vector3.UP, atan2(-d.y, d.x))
			if (basis * Vector3(0, 0, -1)).dot(o) < 0.0:
				basis = Basis(Vector3.UP, atan2(-d.y, d.x) + PI)
			# a row of small arched niches between the string course and the merlons (pd01_day_p2: the barbican's face is
			# plain below its course; round 1's tall arches at the foot read as doors)
			var n := int(len / 3.4)
			for i in n:
				var p := a2.lerp(b2, (i + 0.5) / float(n))
				m.push(Transform3D(basis, Vector3(p.x, top - 2.5, p.y)))
				Parts.blind_arch(m, 0.0, 0.0, 1.1, 1.1, 0.55, lod, RED_LIGHT, RED_DARK, 0.06)
				m.pop()
	for arc: Dictionary in arcs(poly):
		_bastion(m, arc.c, clampf(float(arc.r) * 1.15, 4.5, 7.0), float(b.base), top + 1.2, lod)
	# (the bank only where a dated photo shows it: the Lahori Gate's barbican)
	if str(g.name).contains("Lahori"):
		_bank(m, poly, g, top, lod)


## The rounded corners of an outline: runs of three or more edges shorter than 3.5 m, each as {c: middle, r: radius}.
static func arcs(poly: PackedVector2Array) -> Array:
	var n := poly.size()
	var out := []
	var start := -1
	for i in n:
		if poly[i].distance_to(poly[(i + 1) % n]) >= 3.5:
			start = i
			break
	if start < 0:
		return out
	var run := PackedVector2Array()
	for k in range(1, n + 1):
		var i := (start + k) % n
		var j := (i + 1) % n
		if k < n and poly[i].distance_to(poly[j]) < 3.5:
			if run.is_empty():
				run.append(poly[i])
			run.append(poly[j])
			continue
		if run.size() >= 4:
			var c := Vector2.ZERO
			for p in run:
				c += p
			c /= float(run.size())
			var r := 0.0
			for p in run:
				r += p.distance_to(c)
			out.append({"c": c, "r": r / float(run.size())})
		run = PackedVector2Array()
	return out


## A round bastion at c (x, z) from the ground to `top`, merlons round its crest and a domed chhatri on it.
static func _bastion(m: KitMesh, c2: Vector2, r: float, base: float, top: float, lod: int) -> void:
	var c := Vector3(c2.x, base, c2.y)
	var h := top - base
	var s := Parts.seg(lod, 24)
	Ground.drum(m, c, r, 3.0, h, 0.92, lod, RED, RED_DARK, RED_LIGHT.darkened(0.12))
	if m.collide:
		m.solid(c + Vector3(0, h * 0.5 - 0.3, 0), Vector3(r * 1.6, h + 0.6, r * 1.6))
	if lod <= 1:
		m.use(m.part, "lodge")
		m.ngon(c + Vector3(0, h - 3.0, 0), r * 0.965, s, 0.0, 0.42, RED_LIGHT)
		m.use(m.part)
	var count := 12
	for k in count:
		var a0 := TAU * k / count
		var a1 := TAU * (k + 0.55) / count
		var pa := c + Vector3(cos(a0) * r * 0.84, h, sin(a0) * r * 0.84)
		var pb := c + Vector3(cos(a1) * r * 0.84, h, sin(a1) * r * 0.84)
		var o := Vector3(cos((a0 + a1) * 0.5), 0, sin((a0 + a1) * 0.5))
		Parts.merlons(m, pa, pb, o, minf(1.3, pa.distance_to(pb)), 1.8, 0.7, maxi(lod, 1), RED)
	Parts.chhatri(m, c + Vector3(0, h, 0), r * 0.62, r * 1.5, lod, RED, RED_LIGHT, 8, true)


## The grass bank behind the barbican's front parapet, across the middle half of the gate's width: it rises from the
## roof at the front to 6 m at its back, where the courtyard in front of the gate begins (the green band the photos
## show between the barbican's crest and the gate). On the first 10 m strip of solid barbican past the courtyard.
static func _bank(m: KitMesh, poly: PackedVector2Array, g: Dictionary, top: float, lod: int) -> void:
	if lod >= 3:
		return
	var f: Vector2 = g.front
	var n: Vector2 = g.out
	var along := Vector2(-n.y, n.x)
	var half := float(g.w) * 0.25
	var d0 := -1.0
	var d := 2.0
	while d < 60.0 and d0 < 0.0:
		var ok := true
		for dd: float in [0.0, 5.0, 10.5]:
			for t: float in [-1.0, 0.0, 1.0]:
				if not Geometry2D.is_point_in_polygon(f + n * (d + dd) + along * half * t, poly):
					ok = false
		if ok:
			d0 = d
		d += 1.0
	if d0 < 0.0:
		return
	var rise := Gate.BANK_RISE
	var db := d0 + 0.5
	var df := d0 + 10.0
	var up := Vector3(n.x, 2.0, n.y).normalized()
	# the slope on a grid whose corners take their own shade of grass, dry grass or worn earth (patches that blend,
	# never stripes); its back an earth face down to the roof
	var cols := 4 if lod <= 1 else 1
	var rows := 2 if lod <= 1 else 1
	var grid := []
	for j in rows + 1:
		var line := []
		for i in cols + 1:
			var t := -1.0 + 2.0 * i / cols
			var r := float(j) / rows
			var p := f + n * lerpf(df, db, r) + along * half * t
			var hh := fposmod(sin(float(i) * 12.9898 + float(j) * 78.233) * 43758.5453, 1.0)
			var col := GRASS.lerp(GRASS_DRY, hh)
			if j == 0:
				col = col.lerp(EARTH, 0.35)
			line.append({"p": Vector3(p.x, top + 0.05 + (rise - 0.05) * r, p.y), "c": col})
		grid.append(line)
	for j in rows:
		for i in cols:
			var q := [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
			Gate._qc(m, q[0].p, q[1].p, q[2].p, q[3].p, up, q[0].c, q[1].c, q[2].c, q[3].c)
	for i in cols:
		var p0: Vector3 = grid[rows][i].p
		var p1: Vector3 = grid[rows][i + 1].p
		Gate._q(m, p0, p1, Vector3(p1.x, top, p1.z), Vector3(p0.x, top, p0.z), Vector3(-n.x, 0, -n.y), EARTH)
	for t: float in [-1.0, 1.0]:
		var a := f + n * df + along * half * t
		var b := f + n * db + along * half * t
		var side := Vector3(along.x, 0, along.y) * t
		var p := [Vector3(a.x, top + 0.05, a.y), Vector3(b.x, top + rise, b.y), Vector3(b.x, top, b.y)]
		if (p[1] - p[0]).cross(p[2] - p[0]).dot(side) >= 0.0:
			m.tri(p[0], p[1], p[2], EARTH)
		else:
			m.tri(p[0], p[2], p[1], EARTH)

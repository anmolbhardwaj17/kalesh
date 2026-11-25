## The working buildings inside the Red Fort (P2-364): the ASI's conservation workshops and stores, the CISF posts,
## the canteen, and a ruin, from the dated photos (harness/design/reference/reality/lm_fort_workshop: the Diwan-i-Khas
## under repair, 2016, scaffold poles and a green net) and the fort's own rooms. Kinds:
## - `workshop`: a one storey room of lime washed brick on a low plinth, a corrugated iron roof on a slope with its
##   eaves out, a steel door painted green, barred windows, dressed sandstone blocks stacked by its wall;
## - `yard`: a workshop under repair: scaffold poles and planks along its front with a green net on them;
## - `post`: a small white CISF room with a flat roof and a tin hood over its door;
## - `canteen`: a one storey lime washed room with a tin awning on posts over its front, tables and chairs under it;
## - `ruin`: low broken walls of old brick on the footprint's outline.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const F := preload("res://world/landmarks/recipes/red_fort_facade.gd")

const TIN := Color("#7c7c78")
const RUST := Color("#7a4a30")
const DOOR := Color("#3e5a45")
const BRICK := Color("#8a5a44")
const POLE := Color("#9a9a94")
const NET := Color("#2f6b3c")
const PLANK := Color("#8a6a45")


## Builds one on footprint `b`; `seed` varies it. Returns {} (no floods: they stand dark at night).
static func build(m: KitMesh, b: Dictionary, kind: String, seed: int, lod: int) -> Dictionary:
	var p := F.poly(b.ring)
	if p.size() < 3:
		return {}
	var y := float(b.base)
	if kind == "ruin":
		_ruin(m, p, y, seed, lod)
		return {}
	var h := 3.4 if kind != "post" else 2.8
	var sides := F.sides(p)
	var longest: Dictionary = sides[0]
	for s: Dictionary in sides:
		if float(s.len) > float(longest.len):
			longest = s
	m.use(m.part, "matte")
	var pl := Geometry2D.offset_polygon(p, 0.12, Geometry2D.JOIN_MITER)
	m.prism(pl[0] if pl.size() == 1 else p, y - 0.6, y + 0.35, F.RED_LIGHT.darkened(0.2), F.RED_LIGHT.darkened(0.12), false)
	F.solids(m, p, y - 0.6, y + h + 0.6)
	m.use(m.part, "plaster")
	var wall := F.LIME_DIRTY if kind != "post" else F.LIME
	if lod >= 2:
		m.prism(p, y + 0.35, y + h, wall, TIN, false)
		return {}
	for s: Dictionary in sides:
		m.push(s.xf)
		var len: float = s.len
		if s == longest and len > 2.6:
			# the door in the middle of the long side, windows either side
			var n := maxi(1, int(round(len / 3.0)))
			var bw := len / float(n)
			for i in n:
				m.push(Transform3D(Basis.IDENTITY, Vector3(bw * i, y + 0.35, 0)))
				if i == n / 2:
					F.panel(m, bw, h - 0.35, F.opening(1.2, 2.15, false), 0.0, 0.25, wall, wall.darkened(0.1), DOOR, lod)
				else:
					F.panel(m, bw, h - 0.35, F.opening(0.9, 1.1, false), 1.0, 0.25, wall, wall.darkened(0.1), F.DEEP, lod)
					if lod == 0:
						# the bars of the window
						m.use(m.part, "metal")
						for k in 4:
							m.box(Vector3(bw * 0.5 - 0.33 + 0.22 * k, 1.55, 0.05), Vector3(0.025, 1.1, 0.025), Color("#2e2e2c"), 0.0, false, false)
						m.use(m.part, "plaster")
				m.pop()
		elif len > 4.0:
			# (round 1: a long bare wall on the far side) barred windows along every other long side
			var n := maxi(1, int(round(len / 3.6)))
			var bw := len / float(n)
			for i in n:
				m.push(Transform3D(Basis.IDENTITY, Vector3(bw * i, y + 0.35, 0)))
				# (flat, the reveal left out: the works part keeps under the hero rule's 25,000 triangles)
				F.panel(m, bw, h - 0.35, F.opening(0.9, 1.1, false), 1.0, 0.25, wall, wall.darkened(0.1), F.DEEP, maxi(lod, 1))
				m.pop()
		else:
			F._quad(m, Vector3(0, y + 0.35, 0), Vector3(len, y + 0.35, 0), Vector3(len, y + h, 0), Vector3(0, y + h, 0), wall)
		m.pop()
	# the roof
	if kind == "post":
		m.cap(p, y + h, F.LIME_DIRTY)
		F.parapet(m, sides, y + h, 0.4, 0.15, F.LIME)
		if lod == 0:
			_hood(m, longest, y + 2.4)
	else:
		m.use(m.part, "metal")
		for r: Dictionary in F.rects(p):
			F.roof(m, r, y + h, 0.18, 0.6, false, TIN if seed % 3 != 0 else RUST, wall)
	if kind == "canteen":
		_awning(m, longest, y, lod)
	elif kind == "yard":
		_scaffold(m, longest, y, h, lod)
	elif lod == 0 and kind == "workshop":
		_blocks(m, longest, y, seed)
	m.use(m.part, "plaster")
	return {}


## A tin hood over a door on side `s` at height y.
static func _hood(m: KitMesh, s: Dictionary, y: float) -> void:
	var o: Vector2 = s.o
	var d: Vector2 = (s.b - s.a) / float(s.len)
	var c: Vector2 = (s.a + s.b) * 0.5 + o * 0.45
	m.use(m.part, "metal")
	m.box(Vector3(c.x, y, c.y), Vector3(1.8, 0.05, 0.9), TIN, atan2(-d.y, d.x), true, false)
	m.use(m.part, "plaster")


## Dressed sandstone blocks stacked against the long side (the conservation work's stone), a few in two rows.
static func _blocks(m: KitMesh, s: Dictionary, y: float, seed: int) -> void:
	var o: Vector2 = s.o
	var d: Vector2 = (s.b - s.a) / float(s.len)
	m.use(m.part, "matte")
	for k in 3 + seed % 3:
		var t := 0.15 + 0.12 * k
		var c: Vector2 = s.a.lerp(s.b, fmod(t + 0.07 * seed, 0.9)) + o * 1.4
		var sz := Vector3(1.1 + 0.2 * (k % 2), 0.5, 0.6)
		m.box(Vector3(c.x, y + 0.25, c.y), sz, F.RED_LIGHT.lerp(F.RED, 0.3 * (k % 2)), atan2(-d.y, d.x) + 0.08 * (k - 1), false, true)
		if k % 2 == 0:
			m.box(Vector3(c.x, y + 0.75, c.y), sz * Vector3(0.8, 1, 0.9), F.RED_LIGHT, atan2(-d.y, d.x) - 0.05, false, false)


## A tin awning on posts along side `s` with tables and chairs under it.
static func _awning(m: KitMesh, s: Dictionary, y: float, lod: int) -> void:
	var o: Vector2 = s.o
	var len: float = s.len
	var d: Vector2 = (s.b - s.a) / len
	var yaw := atan2(-d.y, d.x)
	var mid: Vector2 = (s.a + s.b) * 0.5 + o * 1.6
	m.use(m.part, "metal")
	m.box(Vector3(mid.x, y + 2.75, mid.y), Vector3(len, 0.05, 3.4), TIN, yaw, true, false)
	var n := maxi(2, int(len / 3.5) + 1)
	for i in n:
		var q: Vector2 = s.a.lerp(s.b, float(i) / float(n - 1)) + o * 3.1
		m.box(Vector3(q.x, y + 1.37, q.y), Vector3(0.08, 2.75, 0.08), Color("#3e4a52"), 0.0, false, true)
	if lod == 0:
		m.use(m.part, "satin")
		for i in maxi(1, int(len / 4.0)):
			var q: Vector2 = s.a.lerp(s.b, (i + 0.5) / maxf(1.0, float(int(len / 4.0)))) + o * 1.9
			m.box(Vector3(q.x, y + 0.72, q.y), Vector3(1.2, 0.05, 0.8), Color("#dcdcd6"), yaw, false, false)
			m.box(Vector3(q.x, y + 0.36, q.y), Vector3(0.1, 0.72, 0.1), Color("#dcdcd6"), yaw, false, false)
			for sx: float in [-1.0, 1.0]:
				var cq := q + d * sx * 0.95
				m.box(Vector3(cq.x, y + 0.23, cq.y), Vector3(0.45, 0.45, 0.45), Color("#d8d4c8"), yaw, false, false)
				m.box(Vector3(cq.x + o.x * 0.0, y + 0.7, cq.y), Vector3(0.45, 0.5, 0.05), Color("#d8d4c8"), yaw + PI * 0.5, false, false)


## Scaffold poles and planks along side `s`, a green net hung on its outer face.
static func _scaffold(m: KitMesh, s: Dictionary, y: float, h: float, lod: int) -> void:
	var o: Vector2 = s.o
	var len: float = s.len
	var d: Vector2 = (s.b - s.a) / len
	var yaw := atan2(-d.y, d.x)
	var top := h + 1.4
	m.use(m.part, "metal")
	var n := maxi(2, int(len / 2.4) + 1)
	for i in n:
		var q: Vector2 = s.a.lerp(s.b, float(i) / float(n - 1))
		for k in 2:
			var c := q + o * (0.6 + 1.1 * k)
			m.box(Vector3(c.x, y + top * 0.5, c.y), Vector3(0.06, top, 0.06), POLE, 0.0, false, true)
	for lvl: float in [1.6, 3.2]:
		for k in 2:
			var c: Vector2 = (s.a + s.b) * 0.5 + o * (0.6 + 1.1 * k)
			m.box(Vector3(c.x, y + lvl + 0.9, c.y), Vector3(len, 0.05, 0.05), POLE, yaw, false, false)
		var pc: Vector2 = (s.a + s.b) * 0.5 + o * 1.15
		m.use(m.part, "satin")
		m.box(Vector3(pc.x, y + lvl, pc.y), Vector3(len, 0.05, 1.0), PLANK, yaw, true, false)
		m.use(m.part, "metal")
	if lod == 0:
		# the green net on the outer poles, a hand off them
		m.use(m.part, "paint")
		# (round 1: a net over the whole side hid the work) the net on the middle third only, the poles and planks bare
		var a: Vector2 = s.a.lerp(s.b, 0.33) + o * 1.75
		var b: Vector2 = s.a.lerp(s.b, 0.67) + o * 1.75
		F._quad(m, Vector3(a.x, y + 0.9, a.y), Vector3(b.x, y + 0.9, b.y), Vector3(b.x, y + top, b.y), Vector3(a.x, y + top, a.y), NET, Vector3(o.x, 0, o.y))
		F._quad(m, Vector3(b.x, y + 0.9, b.y), Vector3(a.x, y + 0.9, a.y), Vector3(a.x, y + top, a.y), Vector3(b.x, y + top, b.y), NET.darkened(0.2), Vector3(-o.x, 0, -o.y))


## A ruin: the outline as low broken walls of old brick, each side's top stepped down and up.
static func _ruin(m: KitMesh, p: PackedVector2Array, y: float, seed: int, lod: int) -> void:
	m.use(m.part, "matte")
	for s: Dictionary in F.sides(p):
		var len: float = s.len
		var o: Vector2 = s.o
		var d: Vector2 = (s.b - s.a) / len
		var n := maxi(1, int(len / 1.6))
		for i in n:
			var hh := 0.8 + 1.4 * absf(sin(float(seed) * 1.7 + float(i) * 2.3))
			var c: Vector2 = s.a.lerp(s.b, (i + 0.5) / float(n)) - o * 0.3
			m.box(Vector3(c.x, y + hh * 0.5 - 0.3, c.y), Vector3(len / float(n) + 0.02 * (i % 2), hh + 0.6, 0.6), BRICK.lerp(F.RED_DARK, 0.3 * (i % 2)), atan2(-d.y, d.x), false, true)
			if i % 2 == 0 and lod <= 1:
				# a worn sandstone coping stone left on the broken top here and there
				m.use(m.part, "lodge")
				m.box(Vector3(c.x, y + hh + 0.07, c.y), Vector3(len / float(n) * 0.7, 0.14, 0.7), F.RED_LIGHT.darkened(0.15), atan2(-d.y, d.x) + 0.05, false, false)
				m.use(m.part, "matte")

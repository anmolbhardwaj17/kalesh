## The working buildings inside the Red Fort (P2-364): the ASI's conservation workshops and stores, the CISF posts,
## the canteen, and a ruin, from the dated photos (harness/design/reference/reality/lm_fort_workshop: the Diwan-i-Khas
## under repair, 2016, scaffold poles and a green net) and the fort's own rooms. Kinds:
## - `workshop`: a one storey room of lime washed brick on a low plinth, a corrugated iron roof on a slope with its
##   eaves out, a steel door painted green, barred windows, dressed sandstone blocks stacked by its wall;
## - `yard`: a workshop under repair: scaffold poles and planks along its front with a green net on them;
## - `post`: a small white CISF room with a flat roof and a tin hood over its door;
## - `canteen`: a one storey lime washed room with a tin awning on posts over its front, tables and chairs under it;
## - `ruin`: low broken walls of old brick on the footprint's outline.
## Round 2 (the critic: "the net is one flat slab", "canteen chairs are white blocks, tables are slabs, no stock, no
## board"): the yard a steel tube scaffold of standards, ledgers and braces with plank decks and a ladder, a strip of
## torn green net on its top lift only (as the 2016 photos), cement bags and dressed stone on the ground and the ASI's
## work board; the canteen moulded plastic chairs and tables, a counter with its glass case, its menu board and a tube
## light under the awning.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const F := preload("res://world/landmarks/recipes/red_fort_facade.gd")
const Fit := preload("res://world/landmarks/recipes/red_fort_fittings.gd")

const TIN := Color("#7c7c78")
const RUST := Color("#7a4a30")
const DOOR := Color("#3e5a45")
const BRICK := Color("#8a5a44")
const POLE := Color("#9a9a94")
const NET := Color("#2f6b3c")
const PLANK := Color("#8a6a45")
const BAG := Color("#c9c3b4")
const PLASTIC := Color("#e6e4dc")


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
		# moulded plastic tables and chairs under it, a counter with its glass case at one end, the menu board on the
		# wall and a tube light under the tin
		var nt := maxi(1, int((len - 3.0) / 3.2))
		for i in nt:
			var q: Vector2 = s.a.lerp(s.b, (i + 0.5) / float(nt) * (len - 3.0) / len) + o * 1.9
			_table(m, Vector3(q.x, y, q.y), yaw + 0.06 * (i % 3 - 1))
			for sx: float in [-1.0, 1.0]:
				var cq := q + d * sx * (0.72 + 0.04 * (i % 2))
				_chair(m, Vector3(cq.x, y, cq.y), yaw + (PI * 0.5 if sx > 0.0 else -PI * 0.5) + 0.15 * ((i + int(sx)) % 3 - 1))
		var kq: Vector2 = s.b - d * 1.5 + o * 0.8
		m.use(m.part, "satin")
		m.box(Vector3(kq.x, y + 0.5, kq.y), Vector3(2.2, 1.0, 0.7), Color("#8a2c24"), yaw, false, true)
		m.use(m.part, "glass")
		m.box(Vector3(kq.x, y + 1.22, kq.y), Vector3(1.6, 0.44, 0.5), Fit.GLASS.lightened(0.3), yaw, false, false)
		m.use(m.part, "satin")
		for k in 4:
			m.box(Vector3(kq.x + d.x * (-0.6 + 0.4 * k), y + 1.08, kq.y + d.y * (-0.6 + 0.4 * k)), Vector3(0.28, 0.12, 0.3), [Color("#d9a425"), Color("#c46a2b"), Color("#e0d3b8"), Color("#b8322a")][k], yaw, false, false)
		var bq: Vector2 = (s.a + s.b) * 0.5 + o * 0.02
		Fit.board(m, Vector3(bq.x, y + 1.6, bq.y), o, 1.6, 0.9, 0.0, Color("#1f5a8a"), Color("#f2efe4"), 3)
		m.use(m.part, "glow")
		var tq: Vector2 = (s.a + s.b) * 0.5 + o * 1.4
		m.box(Vector3(tq.x, y + 2.68, tq.y), Vector3(1.2, 0.04, 0.05), Color("#f4f6ff"), yaw, false, false)
		m.use(m.part, "plaster")


## A moulded plastic table at `foot` turned by `yaw`: its top with a lip and four legs.
static func _table(m: KitMesh, foot: Vector3, yaw: float) -> void:
	m.use(m.part, "satin")
	m.box(foot + Vector3(0, 0.72, 0), Vector3(1.1, 0.04, 0.75), PLASTIC, yaw, false, false)
	var b := Basis(Vector3.UP, yaw)
	for q: Vector2 in [Vector2(-0.48, -0.31), Vector2(0.48, -0.31), Vector2(0.48, 0.31), Vector2(-0.48, 0.31)]:
		var a := foot + b * Vector3(q.x, 0.7, q.y)
		m.rod(foot + b * Vector3(q.x * 1.04, 0.0, q.y * 1.06), a, 0.022, 4, PLASTIC.darkened(0.05))


## A moulded plastic chair (the white chair of every Delhi canteen) at `foot`, facing `yaw` (its front towards -z of
## the turned frame): a seat, four splayed legs, arms and a back raked a little.
static func _chair(m: KitMesh, foot: Vector3, yaw: float) -> void:
	m.use(m.part, "satin")
	var b := Basis(Vector3.UP, yaw)
	m.box(foot + Vector3(0, 0.43, 0), Vector3(0.46, 0.035, 0.44), PLASTIC, yaw, false, false)
	for q: Vector2 in [Vector2(-0.2, -0.19), Vector2(0.2, -0.19), Vector2(0.2, 0.19), Vector2(-0.2, 0.19)]:
		m.rod(foot + b * Vector3(q.x * 1.18, 0.0, q.y * 1.18), foot + b * Vector3(q.x, 0.42, q.y), 0.018, 4, PLASTIC.darkened(0.06))
	# the back: a panel raked back from the seat's rear edge, and the arms
	var r0 := foot + b * Vector3(-0.22, 0.45, 0.21)
	var r1 := foot + b * Vector3(0.22, 0.45, 0.21)
	var r2 := foot + b * Vector3(0.21, 0.86, 0.3)
	var r3 := foot + b * Vector3(-0.21, 0.86, 0.3)
	F._quad(m, r0, r1, r2, r3, PLASTIC, b * Vector3(0, 0.2, -1))
	F._quad(m, r1, r0, r3, r2, PLASTIC.darkened(0.08), b * Vector3(0, -0.2, 1))
	for sx: float in [-1.0, 1.0]:
		m.box(foot + b * Vector3(sx * 0.23, 0.62, 0.02), Vector3(0.04, 0.03, 0.4), PLASTIC, yaw, false, false)
		m.rod(foot + b * Vector3(sx * 0.23, 0.45, -0.16), foot + b * Vector3(sx * 0.23, 0.62, -0.16), 0.015, 4, PLASTIC)


## A steel tube scaffold along side `s` (the 2016 photos of the Diwan-i-Khas under repair, lm_fort_workshop): two
## rows of standards every 2.1 m, ledgers at each 1.8 m lift, transoms across, a brace on the diagonal of every other
## bay, a deck of loose planks at each lift with a toe board, a ladder, and a strip of green net torn along the top
## lift only. On the ground: cement bags in a pile, dressed blocks and the ASI's work board.
static func _scaffold(m: KitMesh, s: Dictionary, y: float, h: float, lod: int) -> void:
	var o: Vector2 = s.o
	var len: float = s.len
	var d: Vector2 = (s.b - s.a) / len
	var yaw := atan2(-d.y, d.x)
	var top := h + 1.6
	var lifts := [1.8, 3.6]
	var rows := [0.5, 1.7]
	m.use(m.part, "metal")
	var n := maxi(2, int(len / 2.1) + 1)
	var p := func(t: float, out: float, up: float) -> Vector3:
		var q: Vector2 = s.a.lerp(s.b, t) + o * out
		return Vector3(q.x, y + up, q.y)
	for i in n:
		var t := float(i) / float(n - 1)
		for r: float in rows:
			m.rod(p.call(t, r, 0.0), p.call(t, r, top), 0.024, 4 if lod == 0 else 3, POLE)
			if lod == 0:
				m.box(p.call(t, r, 0.02), Vector3(0.15, 0.04, 0.15), POLE.darkened(0.2), yaw, false, false)
		if lod == 0:
			for lv: float in lifts:
				m.rod(p.call(t, rows[0] - 0.1, lv), p.call(t, rows[1] + 0.1, lv), 0.02, 4, POLE)
	for r: float in rows:
		for lv: float in [0.3] + lifts + [top - 0.1]:
			m.rod(p.call(0.0, r, lv), p.call(1.0, r, lv), 0.022, 4 if lod == 0 else 3, POLE)
	if lod == 0:
		for i in range(0, n - 1, 2):
			var t0 := float(i) / float(n - 1)
			var t1 := float(i + 1) / float(n - 1)
			m.rod(p.call(t0, rows[1] + 0.05, 0.3), p.call(t1, rows[1] + 0.05, lifts[0]), 0.02, 4, POLE.darkened(0.1))
		# a ladder up to the first lift at the near end
		for sx: float in [0.0, 0.4]:
			m.rod(p.call(0.04, rows[1] + 0.35 + sx, 0.0), p.call(0.04, rows[1] + 0.15 + sx, lifts[0] + 0.9), 0.02, 4, Color("#8a8a80"))
		for k in 6:
			var u := (k + 0.5) / 6.0
			m.rod(p.call(0.04, rows[1] + 0.35 - 0.2 * u, (lifts[0] + 0.9) * u), p.call(0.04, rows[1] + 0.75 - 0.2 * u, (lifts[0] + 0.9) * u), 0.015, 3, Color("#8a8a80"))
	# the decks: loose planks of two lengths, a little askew, and the toe board
	m.use(m.part, "satin")
	for lv: float in lifts:
		var k := 0
		var t := 0.0
		while t < 0.98:
			var pl := minf(3.6 + 0.6 * (k % 2), len * (1.0 - t))
			var t1 := t + pl / len
			for w in 3:
				var c: Vector3 = (p.call((t + t1) * 0.5, 0.75 + 0.3 * w, lv + 0.045) as Vector3)
				m.box(c, Vector3(pl - 0.05, 0.04, 0.26), PLANK.darkened(0.06 * float((k + w) % 3)), yaw + 0.01 * float((k + w) % 3 - 1), false, false)
			t = t1
			k += 1
			if lod > 0:
				break
		if lod == 0:
			var tc: Vector3 = p.call(0.5, rows[1] + 0.06, lv + 0.18)
			m.box(tc, Vector3(len, 0.15, 0.03), PLANK.darkened(0.15), yaw, false, false)
	if lod == 0:
		# the green net: a strip on the outer face of the top lift, torn short at one end, a second strip sagging
		m.use(m.part, "paint")
		# (a strip about 5 m long: round 2's first try ran it most of the side and read as round 1's slab again)
		var tn := minf(0.3, 5.0 / len)
		var na: Vector3 = p.call(0.04, rows[1] + 0.08, lifts[1] + 0.1)
		var nb: Vector3 = p.call(0.04 + tn, rows[1] + 0.08, lifts[1] + 0.1)
		F._quad(m, na, nb, nb + Vector3(0, top - lifts[1] - 0.15, 0), na + Vector3(0, top - lifts[1] - 0.15, 0), NET, Vector3(o.x, 0, o.y))
		F._quad(m, nb, na, na + Vector3(0, top - lifts[1] - 0.15, 0), nb + Vector3(0, top - lifts[1] - 0.15, 0), NET.darkened(0.25), Vector3(-o.x, 0, -o.y))
		var nc: Vector3 = p.call(0.04 + tn, rows[1] + 0.1, lifts[1] + 0.6)
		var nd: Vector3 = p.call(0.04 + tn * 1.35, rows[1] + 0.12, lifts[1] + 1.2)
		F._quad(m, nb + Vector3(0, 0.5, 0), nc + Vector3(0, -0.3, 0), nd + Vector3(0, 0.4, 0), nb + Vector3(0, top - lifts[1] - 0.15, 0), NET.darkened(0.1), Vector3(o.x, 0, o.y))
		# cement bags in a pile, stone blocks and the work board, on the ground before the scaffold
		m.use(m.part, "satin")
		for k in 7:
			var row := 0 if k < 4 else (1 if k < 6 else 2)
			var c: Vector3 = p.call(0.3 + 0.035 * float(k % 4) - 0.02 * row, 3.0 + 0.08 * float(k % 2), 0.08 + 0.15 * row)
			m.box(c, Vector3(0.62, 0.15, 0.42), BAG.darkened(0.05 * float(k % 3)), yaw + 0.2 * float(k % 3 - 1), false, false)
		m.use(m.part, "matte")
		for k in 3:
			var c: Vector3 = p.call(0.55 + 0.06 * k, 3.1, 0.25)
			m.box(c, Vector3(1.0, 0.5, 0.55), F.RED_LIGHT.lerp(F.RED, 0.3 * float(k % 2)), yaw + 0.1 * float(k - 1), false, true)
		var bf: Vector3 = p.call(0.16, 3.4, 0.0)
		Fit.board(m, bf, o, 1.5, 1.0, 0.7, Color("#f0ede2"), Color("#1d3f78"), 7)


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

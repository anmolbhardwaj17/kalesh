## The British barracks inside the Red Fort (P2-364), from the dated photos (harness/design/reference/reality/
## lm_fort_barrack: 2014, 2015, 2017, 2019). Two kinds:
## - `victorian`: the big three storey barracks north of the Naubat Khana, now the museums (Netaji Subhas Chandra Bose
##   and the INA, Yaad-e-Jallian, the 1857 war, Drishyakala): grey coursed stone, every floor an arcade of round arches
##   in red brick with a cream keystone over a deep verandah, cream bands at each floor, cream corner pilasters, a
##   cream cornice, a slate roof with gables and brick chimneys, on the fort's red sandstone plinth.
## - `lime`: the two storey barracks and offices (the ASI offices, the freedom struggle museum, stores) and the
##   one storey canteen: lime washed walls, an arcaded verandah on the long sides, windows with green shutters on the
##   short ones, a red tiled hipped roof (the red roofs of the satellite view), on a red sandstone plinth.
## Round 2 (the critic: "dark charcoal stone where the photos show pale lime plaster with red brick trim", "arches are
## bare dark caves, no verandah rails, shutters or glazing", "night walls glow cream with no lamp"): the walls pale lime
## over the stone (the 2015 and 2017 photos read them pale grey cream at every distance), each arch only as deep as its
## wall with the verandah behind it (floor, ceiling, back wall) and in its back wall a glazed window with green
## shutters or, on the ground floor, a panelled door; iron rails across the upper verandahs; a lantern either side of
## the middle door and the museum's board on posts before it (red_fort_fittings.gd).
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const F := preload("res://world/landmarks/recipes/red_fort_facade.gd")
const Fit := preload("res://world/landmarks/recipes/red_fort_fittings.gd")

## (round 2: #6f6c68 read charcoal; the photos' walls are a pale grey cream lime over the coursed stone)
const STONE := Color("#c9c1b0")
const STONE_LIGHT := Color("#b9b1a2")
## (round 1: #8a3a2c read as a painted red stripe at 2 m; the photos' arches are a brown brick red)
const BRICK := Color("#7a3c30")
const CREAM := Color("#ddd2b6")
const SLATE := Color("#55585b")
const TILE := Color("#93472f")
const TILE_DARK := Color("#7a3a27")
const SHUTTER := Color("#3f4d3e")
const VERANDAH := Color("#8f8678")
## The verandah's floor (worn sandstone flags) and ceiling (lime, in shade).
const FLAGS := Color("#8a6a58")
const CEILING := Color("#b4ac9c")
## The museum boards (the ASI's maroon boards with cream lettering).
const BOARD := Color("#5e2424")
const INK := Color("#eadfc4")
const PLINTH_M := 0.9


## Builds one barrack on footprint `b` (a kit part: ring, base, height, levels) in the current part. `style` is
## victorian or lime, `floors` its storeys. Returns the side the floods stand along (its longest), or {}.
static func build(m: KitMesh, b: Dictionary, style: String, floors: int, lod: int) -> Dictionary:
	var p := F.poly(b.ring)
	if p.size() < 3:
		return {}
	var y0 := float(b.base)
	var victorian := style == "victorian"
	var fh := 4.6 if victorian else 4.1
	var top := y0 + PLINTH_M + fh * floors
	var sides := F.sides(p)
	var longest: Dictionary = {}
	for s: Dictionary in sides:
		if longest.is_empty() or float(s.len) > float(longest.len):
			longest = s
	var wall := STONE if victorian else F.LIME_DIRTY
	var mat := "plaster"
	# the plinth in the fort's sandstone, a hand proud of the walls
	m.use(m.part, "matte")
	var plinth := Geometry2D.offset_polygon(p, 0.18, Geometry2D.JOIN_MITER)
	m.prism(plinth[0] if plinth.size() == 1 else p, y0 - 0.8, y0 + PLINTH_M, F.RED, F.RED_LIGHT.darkened(0.08), false)
	if lod >= 3:
		m.use(m.part, mat)
		m.prism(p, y0 + PLINTH_M, top, wall, SLATE if victorian else TILE, false)
		return longest
	m.use(m.part, mat)
	if lod >= 2:
		m.prism(p, y0 + PLINTH_M, top, wall, Color(0, 0, 0, 0), false)
	else:
		for s: Dictionary in sides:
			_side(m, s, y0 + PLINTH_M, fh, floors, victorian, lod, s == longest)
	F.solids(m, p, y0 - 0.8, top + 1.0)
	if lod == 0 and not longest.is_empty() and float(longest.len) > 8.0:
		# (round 2) the museum's or the office's board on posts before the middle of its front
		var o: Vector2 = longest.o
		var c: Vector2 = (longest.a + longest.b) * 0.5 + o * 4.2
		Fit.board(m, Vector3(c.x, y0, c.y), o, 1.7, 1.05, 0.55, BOARD, INK, int(absf(c.x + c.y)) % 11)
		m.use(m.part, mat)
	# bands at each floor and the cornice, cream on the stone, a shade lighter on the lime
	var band := CREAM if victorian else F.LIME
	m.use(m.part, "plaster")
	if lod <= 1:
		for f in range(1, floors):
			F.course(m, sides, y0 + PLINTH_M + fh * f - 0.2, 0.36, 0.1, band)
	F.course(m, sides, top - 0.55, 0.6, 0.28 if victorian else 0.22, band)
	if victorian and lod <= 1:
		# cream pilasters at the corners (the quoins of the photos), a step proud of the stone
		for s: Dictionary in sides:
			if float(s.len) < F.MIN_SIDE:
				continue
			var a: Vector2 = s.a
			var o: Vector2 = s.o
			var d: Vector2 = (s.b - s.a) / float(s.len)
			var c := a + d * 0.4 + o * 0.05
			m.box(Vector3(c.x, (y0 + PLINTH_M + top) * 0.5, c.y), Vector3(0.8, top - y0 - PLINTH_M - 0.6, 0.12), band, atan2(-d.y, d.x), false, false)
	# the roof: a slate roof with gables (the barracks) or red tiles, hipped (the lime ones), over the wings
	m.use(m.part, "satin" if victorian else "matte")
	var rs := F.rects(p)
	for r: Dictionary in rs:
		if victorian:
			F.roof(m, r, top, 0.55, 0.45, false, SLATE, STONE_LIGHT)
		else:
			F.roof(m, r, top, 0.42, 0.7, true, TILE, TILE_DARK)
	if lod == 0 and victorian:
		# brick chimneys on the ridges with a cream cap, one every 11 m
		m.use(m.part, "matte")
		for r: Dictionary in rs:
			var u: Vector2 = r.u
			var lu: float = r.lu
			var lv: float = r.lv
			if lv > lu:
				u = Vector2(-u.y, u.x)
				var t := lu
				lu = lv
				lv = t
			var n := int(lu / 11.0)
			for i in n:
				var c: Vector2 = r.c + u * (-lu * 0.5 + lu * (i + 0.5) / float(n))
				var ry := top + lv * 0.5 * 0.55
				m.box(Vector3(c.x, ry + 0.6, c.y), Vector3(0.9, 2.4, 0.7), BRICK, atan2(-u.y, u.x), false, false)
				m.box(Vector3(c.x, ry + 1.85, c.y), Vector3(1.1, 0.16, 0.9), CREAM, atan2(-u.y, u.x), false, false)
	m.use(m.part, mat)
	return longest


## One side of a barrack: its bays floor by floor. A victorian side is an arcade on every floor (round arches in red
## brick with a cream keystone); a lime one is an arcade on its long sides and shuttered windows on its short ones.
## (round 2) Each arch is as deep as its wall (0.55 m); behind it the verandah: its flags, its ceiling and its back wall
## with a glazed, shuttered window (upper floors) or a door (the ground floor's middle bays, else a window), and on an
## upper floor an iron rail across the arch. The end bays of a side (where two sides' verandahs would cross) and the
## bays of a short side are shallow: a window in the back of the arch.
static func _side(m: KitMesh, s: Dictionary, y: float, fh: float, floors: int, victorian: bool, lod: int, front := false) -> void:
	var len: float = s.len
	var wall := STONE if victorian else F.LIME_DIRTY
	m.push(s.xf)
	if len < F.MIN_SIDE:
		F._quad(m, Vector3(0, y, 0), Vector3(len, y, 0), Vector3(len, y + fh * floors, 0), Vector3(0, y + fh * floors, 0), wall)
		m.pop()
		return
	var arcade := victorian or len > 9.0
	var bay := 4.3 if victorian else (3.8 if arcade else 3.2)
	var n := maxi(1, int(round(len / bay)))
	var bw := len / float(n)
	var wall_d := 0.55
	var deep_d := 2.4
	for f in floors:
		var fy := y + fh * f
		for i in n:
			m.push(Transform3D(Basis.IDENTITY, Vector3(bw * i, fy, 0)))
			var deep := arcade and n >= 3 and i > 0 and i < n - 1
			var cx := bw * 0.5
			if arcade:
				var ow := minf(bw * 0.6, 2.6)
				var oh := fh * 0.74
				var shape := F.opening(ow, oh, true)
				if lod >= 1:
					F.panel(m, bw, fh, shape, 0.0, deep_d, wall, wall.lightened(0.05), VERANDAH.darkened(0.3), lod)
				else:
					F.panel(m, bw, fh, shape, 0.0, wall_d if deep else 0.4, wall, wall.lightened(0.05), wall.darkened(0.12) if not deep else Color(0, 0, 0, 0), lod)
				if lod == 0:
					var door := f == 0 and (front and i == n / 2 or (victorian and i % 3 == 1))
					if deep:
						# the verandah behind the arch and the window or door in its back wall
						var rw := ow * 0.5 + 0.45
						Fit.room(m, cx - rw, cx + rw, 0.0, minf(oh + 0.35, fh - 0.12), wall_d, deep_d, wall.darkened(0.05), FLAGS, CEILING, wall.darkened(0.06))
						if door:
							Fit.door(m, cx, 0.0, 1.3, 2.3, deep_d, SHUTTER.lerp(Fit.WOOD, 0.6))
						else:
							Fit.window(m, cx, 0.75, 1.1, 1.9, deep_d, SHUTTER)
						if f > 0:
							Fit.rail(m, cx, 0.0, ow - 0.04, 0.22)
					else:
						if door:
							Fit.door(m, cx, 0.0, 1.3, 2.3, 0.4, SHUTTER.lerp(Fit.WOOD, 0.6))
						else:
							Fit.window(m, cx, 0.75, minf(1.1, ow - 0.5), 1.9, 0.4, SHUTTER, false)
					# the arch's ring (red brick, or a cream band on the lime) and its keystone
					var wide := F.opening(ow + 0.56, oh + 0.28, true)
					m.use(m.part, "lodge" if victorian else "plaster")
					F.arch_band(m, cx, 0.0, _head(shape, oh - ow * 0.5), _head(wide, oh - ow * 0.5), 0.025, BRICK if victorian else F.LIME)
					if victorian:
						m.use(m.part, "plaster")
						m.box(Vector3(cx, oh + 0.08, -0.06), Vector3(0.42, 0.55, 0.12), CREAM, 0.0, false, false)
					if front and f == 0 and i == n / 2:
						# a lantern either side of the middle door
						for sx: float in [-1.0, 1.0]:
							Fit.lantern(m, cx + sx * (ow * 0.5 + 0.45), oh - 0.7, 0.0)
					m.use(m.part, "plaster")
			else:
				# a window with green shutters
				var shape := F.opening(1.2, 1.9, false)
				F.panel(m, bw, fh, shape, 0.9, 0.3, wall, wall.lightened(0.05), SHUTTER if lod >= 1 else wall.darkened(0.12), lod)
				if lod == 0:
					Fit.window(m, cx, 0.92, 1.1, 1.82, 0.3, SHUTTER, false)
					m.use(m.part, "plaster")
					m.box(Vector3(cx, 0.86, -0.05), Vector3(1.5, 0.1, 0.12), F.LIME, 0.0, false, false)
					m.box(Vector3(cx, 2.95, -0.08), Vector3(1.7, 0.14, 0.3), F.LIME, 0.0, false, false)
					m.use(m.part, "plaster")
			m.pop()
	m.pop()


## The head of an arch outline: its points from the springing line up (the straight sides below are left out, so a
## band round it is only the arch's ring).
static func _head(shape: PackedVector2Array, spring: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for q in shape:
		if q.y >= spring - 0.01:
			out.append(q)
	return out

## The Mughal pavilions inside the Red Fort (P2-364), from the dated photos (harness/design/reference/reality/
## lm_fort_marble_palace: Rang Mahal 2022 and 2023, Diwan-i-Khas 2019 and 2025, Moti Masjid 2019). One builder for
## the halls on the river side and in the gardens:
## - `marble`: the white palaces (Rang Mahal, Khas Mahal, Diwan-i-Khas, Mumtaz Mahal, the Hammam, the Sawan and
##   Bhadon pavilions, Hira Mahal): a red sandstone plinth with steps, white marble walls in cusped (multifoil) arches
##   on the front, blind cusped niches on the other sides, a thin sloped chhajja, a low parapet, chhatris at the
##   corners of the halls that have them (Diwan-i-Khas, Khas Mahal, Rang Mahal);
## - `red`: the same in the fort's sandstone (Zafar Mahal in the Hayat Bakhsh tank);
## - `masjid`: the Moti Masjid, high red sandstone walls round a marble prayer hall with three bulbous domes;
## - `burj`: the Shahi Burj, an octagonal marble tower with a chhatri on the river wall.
## Round 2 (the critic: "flat cream stone with no inlay, no pierced screens", "arch fans are chunky wedges", "at night
## the marble is blown to yellow white with no lamp source"): each cusped arch is as deep as its pier (0.6 m), finer,
## and opens on the hall behind it (floor, ceiling, its back wall with a carved jali window or the middle door); a
## pietra dura panel at the foot of each pier; a jali in every blind niche; the marble a cooler white; a cast iron lamp
## either side of the steps; the night wash a third of round 1's (red_fort_interior.gd FLOOD).
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const F := preload("res://world/landmarks/recipes/red_fort_facade.gd")
const Fit := preload("res://world/landmarks/recipes/red_fort_fittings.gd")

const ROOF := Color("#c9c2b3")
const NICHE := Color("#9d988c")
## The hall behind the arcade: its floor, ceiling and back wall in shade.
const HALL_FLOOR := Color("#c9c6bc")
const HALL_CEIL := Color("#d6d0c0")
## Pietra dura: the inlaid flowers of the piers (carnelian, green jade, lapis).
const INLAY := [Color("#9a3b2e"), Color("#4f6b3e"), Color("#3d4f78")]


## Builds the pavilion on footprint `b` in the current part. `spec`: style (marble, red, masjid, burj), h (the wall to
## the chhajja, m), chhatris (0, 2 or 4), front (compass bearing of the arcaded front, or -1: the longest side),
## arcade (front, all). Returns the arcaded front side (for the floods), or {}.
static func build(m: KitMesh, b: Dictionary, spec: Dictionary, lod: int) -> Dictionary:
	var p := F.poly(b.ring)
	if p.size() < 3:
		return {}
	var style := str(spec.get("style", "marble"))
	if style == "burj":
		return _burj(m, p, float(b.base), float(spec.get("h", 12.0)), lod)
	var stone := F.RED if style == "red" else F.MARBLE
	var mat := "matte" if style == "red" else "marble"
	var y0 := float(b.base)
	var plinth := float(spec.get("plinth", 1.2))
	var h := float(spec.get("h", 7.0))
	var y1 := y0 + plinth
	var top := y1 + h
	var sides := F.sides(p)
	var front := _front(sides, float(spec.get("front", -1.0)))
	# the plinth: the fort's sandstone, a metre and a half proud, with its top edge
	m.use(m.part, "matte")
	var pl := Geometry2D.offset_polygon(p, 1.5, Geometry2D.JOIN_MITER)
	m.prism(pl[0] if pl.size() == 1 else p, y0 - 0.8, y1, F.RED, F.RED_LIGHT.darkened(0.06), false)
	if lod <= 1 and not front.is_empty():
		_steps(m, front, y0, plinth)
		if lod == 0 and style == "marble" and float(front.len) > 6.0:
			# (round 2) a cast iron lamp at either end of the steps, on the plinth
			var fo: Vector2 = front.o
			var fd: Vector2 = (front.b - front.a) / float(front.len)
			var fm: Vector2 = (front.a + front.b) * 0.5 + fo * 0.9
			var sw := minf(float(front.len) * 0.4, 8.0)
			for sx: float in [-1.0, 1.0]:
				var q := fm + fd * sx * (sw * 0.5 + 0.7)
				Fit.lamp_post(m, Vector3(q.x, y1, q.y))
	F.solids(m, p, y0 - 0.8, top + 1.0)
	m.use(m.part, mat)
	if style == "masjid":
		return _masjid(m, p, sides, front, y1, h, lod)
	if lod >= 2:
		m.prism(p, y1, top, stone, ROOF, false)
		if lod >= 3:
			return front
	else:
		var all := str(spec.get("arcade", "front")) == "all"
		for s: Dictionary in sides:
			var open := all or s == front
			_side(m, s, y1, h, open, stone, style == "red", lod, all)
		m.cap(p, top, ROOF)
	# the chhajja under the parapet, the parapet and the corner chhatris
	F.chhajja(m, p, top - 0.5, 0.9, stone.darkened(0.04), lod)
	if lod <= 1:
		F.parapet(m, sides, top, 0.85, 0.35, stone)
		if style == "red":
			for s: Dictionary in sides:
				var o: Vector2 = s.o
				var a: Vector2 = s.a - o * 0.18
				var bb: Vector2 = s.b - o * 0.18
				Parts.merlons(m, Vector3(a.x, top + 0.85, a.y), Vector3(bb.x, top + 0.85, bb.y), Vector3(o.x, 0, o.y), 0.6, 0.7, 0.3, lod, stone)
	var nc := int(spec.get("chhatris", 0))
	if nc > 0 and lod <= 2:
		var corners := _corners(p, nc, front)
		for c: Vector2 in corners:
			Parts.chhatri(m, Vector3(c.x, top + 0.85, c.y), 1.5, 4.6, maxi(lod, 1), stone, stone, 6, true)
	return front


## The side whose outward normal is nearest the compass bearing `deg` (0 north = -z, 90 east), or the longest side.
static func _front(sides: Array, deg: float) -> Dictionary:
	var best: Dictionary = {}
	var score := -INF
	var want := Vector2(sin(deg_to_rad(deg)), -cos(deg_to_rad(deg)))
	for s: Dictionary in sides:
		var v := float(s.len) if deg < 0.0 else (s.o as Vector2).dot(want) * 100.0 + float(s.len) * 0.05
		if float(s.len) >= F.MIN_SIDE and v > score:
			score = v
			best = s
	return best


## Steps up the plinth in front of the arcaded side: three treads across its middle third.
static func _steps(m: KitMesh, s: Dictionary, y0: float, plinth: float) -> void:
	var o: Vector2 = s.o
	var d: Vector2 = (s.b - s.a) / float(s.len)
	var mid: Vector2 = (s.a + s.b) * 0.5
	var w := minf(float(s.len) * 0.4, 8.0)
	var n := maxi(2, int(plinth / 0.17))
	for k in n:
		var out := 1.5 + 0.32 * (n - k)
		var c := mid + o * (out - 0.16)
		var hh := plinth * float(k + 1) / float(n)
		m.box(Vector3(c.x, y0 + hh * 0.5 - 0.2, c.y), Vector3(w, hh + 0.4, 0.34), F.RED_LIGHT, atan2(-d.y, d.x), false, false)


## One side: an arcade of cusped arches (open, the hall behind) or blind cusped niches with a jali in each.
## (round 2) An open arch is as deep as its pier; the middle bays open on the hall (its floor, ceiling and back wall
## with a jali window, a door in the middle one), the end bays of an arcade on every side keep a shallow back with
## a jali (two sides' halls would cross at a corner). A pietra dura panel at the foot of every pier.
static func _side(m: KitMesh, s: Dictionary, y: float, h: float, open: bool, stone: Color, red: bool, lod: int, all := false) -> void:
	var len: float = s.len
	m.push(s.xf)
	if len < F.MIN_SIDE:
		F._quad(m, Vector3(0, y, 0), Vector3(len, y, 0), Vector3(len, y + h, 0), Vector3(0, y + h, 0), stone)
		m.pop()
		return
	var bay := 3.6 if open else 3.2
	var n := maxi(1, int(round(len / bay)))
	var bw := len / float(n)
	var ow := minf(bw * 0.7, 3.0)
	var spring := h * 0.52
	var rise := ow * 0.62
	var shape := F.cusped(ow, spring, rise, 7, ow * 0.09, 3) if lod == 0 else F.pointed(ow, spring, ow * 0.6, 3)
	var inside := stone.darkened(0.42) if open else (stone.darkened(0.12) if red else NICHE)
	var pier := 0.6
	var hall := 3.2
	for i in n:
		m.push(Transform3D(Basis.IDENTITY, Vector3(bw * i, y, 0)))
		var deep := open and (not all or (i > 0 and i < n - 1))
		var cx := bw * 0.5
		if lod >= 1:
			F.panel(m, bw, h, shape, 0.0 if open else 0.6, hall if open else 0.28, stone, stone.darkened(0.06), inside, lod)
		elif open:
			F.panel(m, bw, h, shape, 0.0, pier, stone, stone.darkened(0.05), Color(0, 0, 0, 0) if deep else stone.darkened(0.2), lod)
			if deep:
				var x0 := maxf(cx - ow * 0.5 - 0.6, 0.35 - bw * i)
				var x1 := minf(cx + ow * 0.5 + 0.6, len - 0.35 - bw * i)
				var ceil := minf(spring + rise + 0.45, h - 0.35)
				Fit.room(m, x0, x1, 0.0, ceil, pier, hall, stone.darkened(0.04), HALL_FLOOR if not red else F.RED_LIGHT, HALL_CEIL if not red else F.RED_LIGHT.darkened(0.1), stone.darkened(0.08))
				# in the back wall: the middle bay's door, else a cusped window with a jali
				if i == n / 2:
					Fit.door(m, cx, 0.0, 1.5, 2.6, hall, Color("#6a4a30"))
				else:
					var win := F.pointed(1.3, 1.6, 0.75, 3)
					m.push(Transform3D(Basis.IDENTITY, Vector3(cx, 0.9, hall - 0.01)))
					m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, 0.005)))
					m.face(win, Color("#2c2824"))
					m.pop()
					Fit.jali(m, win, 0.0, -0.02, stone.darkened(0.03), 1 if not red else 0, 8)
					m.pop()
			else:
				var win := F.pointed(minf(ow - 0.5, 1.4), spring * 0.8, 0.8, 3)
				m.push(Transform3D(Basis.IDENTITY, Vector3(cx, 0.4, pier - 0.02)))
				Fit.jali(m, win, 0.0, 0.0, stone.darkened(0.03), 1, 8)
				m.pop()
		else:
			F.panel(m, bw, h, shape, 0.6, 0.28, stone, stone.darkened(0.06), inside, lod)
			if lod == 0:
				# (round 2) a carved jali in the niche, a hand in front of its back
				m.push(Transform3D(Basis.IDENTITY, Vector3(cx, 0.6, 0.22)))
				Fit.jali(m, shape, 0.0, 0.0, stone.darkened(0.02), (i + 2) % 4, 10)
				m.pop()
		if lod == 0:
			# the frame of the arch a hand proud
			var wide := F.pointed(ow + 0.4, spring, rise + 0.3, 5)
			F.arch_band(m, cx, 0.0 if open else 0.6, _head(shape, spring), _head(wide, spring), 0.03, stone.lightened(0.05))
			if i > 0 and not red:
				# pietra dura on the pier between this bay and the last: a framed panel with a flower spray
				var pw := minf(bw - ow - 0.25, 0.7)
				if pw > 0.25:
					# a sunk frame, the field, and the spray: a flower of four petals round its heart, two leaves under it
					Fit.rect(m, -pw * 0.5, 0.3, pw * 0.5, 1.55, -Fit.STEP, stone.darkened(0.14))
					Fit.rect(m, -pw * 0.5 + 0.05, 0.35, pw * 0.5 - 0.05, 1.5, -Fit.STEP * 2.0, stone.lightened(0.03))
					var c: Color = INLAY[i % INLAY.size()]
					var fy := 1.05
					for k in 4:
						var a := PI * 0.5 * k
						var q := Vector2(cos(a), sin(a)) * 0.055
						Fit.rect(m, q.x - 0.04, fy + q.y - 0.04, q.x + 0.04, fy + q.y + 0.04, -Fit.STEP * 3.0, c)
					Fit.rect(m, -0.025, fy - 0.025, 0.025, fy + 0.025, -Fit.STEP * 4.0, Color("#c9a24a"))
					Fit.rect(m, -0.012, 0.6, 0.012, fy - 0.08, -Fit.STEP * 3.0, INLAY[1])
					for sx: float in [-1.0, 1.0]:
						Fit.rect(m, minf(0.0, sx * 0.13), 0.78 + 0.1 * (sx + 1.0), maxf(0.0, sx * 0.13), 0.84 + 0.1 * (sx + 1.0), -Fit.STEP * 3.0, INLAY[1])
		m.pop()
	m.pop()


static func _head(shape: PackedVector2Array, spring: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for q in shape:
		if q.y >= spring - 0.01:
			out.append(q)
	return out


## The corners for `n` chhatris: the four corners of the main rectangle, or the two at the front.
static func _corners(p: PackedVector2Array, n: int, front: Dictionary) -> Array:
	var rs := F.rects(p)
	if rs.is_empty():
		return []
	var r: Dictionary = rs[0]
	for q: Dictionary in rs:
		if float(q.lu) * float(q.lv) > float(r.lu) * float(r.lv):
			r = q
	var u: Vector2 = r.u
	var v := Vector2(-u.y, u.x)
	var out := []
	for su: float in [-1.0, 1.0]:
		for sv: float in [-1.0, 1.0]:
			out.append(r.c + u * su * (float(r.lu) * 0.5 - 1.6) + v * sv * (float(r.lv) * 0.5 - 1.6))
	if n >= 4 or front.is_empty():
		return out
	# the two nearest the front
	var fm: Vector2 = (front.a + front.b) * 0.5
	out.sort_custom(func(a: Vector2, b: Vector2) -> bool: return a.distance_to(fm) < b.distance_to(fm))
	return out.slice(0, 2)


## The Moti Masjid: a high red sandstone wall round its court (the footprint's outline), the marble prayer hall in the
## west half with three cusped arches and three bulbous domes over it.
static func _masjid(m: KitMesh, p: PackedVector2Array, sides: Array, front: Dictionary, y: float, h: float, lod: int) -> Dictionary:
	var wall_h := h + 1.5
	m.use(m.part, "matte")
	if lod >= 2:
		m.prism(p, y, y + wall_h, F.RED, F.RED_LIGHT, false)
	else:
		# the court wall: a side a box 0.9 m thick, then its parapet; the court's marble floor
		F.parapet(m, sides, y, wall_h, 0.9, F.RED)
		F.parapet(m, sides, y + wall_h, 0.6, 0.5, F.RED_LIGHT)
		if lod == 0:
			# (round 1: a plain red slab) blind arches in panels along the court wall's outer faces
			for s: Dictionary in sides:
				var len: float = s.len
				var n := int(len / 3.6)
				m.push(s.xf)
				for i in n:
					Parts.blind_arch(m, (i + 0.5) * len / float(n), y + 1.2, 2.2, 3.4, 1.3, lod, F.RED_LIGHT, F.RED_DARK, 0.06)
				m.pop()
		m.use(m.part, "marble")
		m.cap(p, y + 0.05, F.MARBLE_SHADE)
	# the prayer hall: the west third of the main rectangle, marble, with its domes
	var rs := F.rects(p)
	if rs.is_empty():
		return front
	var r: Dictionary = rs[0]
	for q: Dictionary in rs:
		if float(q.lu) * float(q.lv) > float(r.lu) * float(r.lv):
			r = q
	var u: Vector2 = r.u
	var lu: float = r.lu
	var lv: float = r.lv
	var v := Vector2(-u.y, u.x)
	# the hall runs across the west end: the end of the long axis that lies further west
	var west := -1.0 if u.x > 0.0 else 1.0
	var depth := minf(lu * 0.38, 9.0)
	var hc: Vector2 = r.c + u * west * (lu * 0.5 - depth * 0.5 - 0.9)
	var hall := PackedVector2Array()
	for q: Vector2 in [Vector2(-1, -1), Vector2(1, -1), Vector2(1, 1), Vector2(-1, 1)]:
		hall.append(hc + u * q.x * depth * 0.5 + v * q.y * (lv * 0.5 - 0.9))
	m.use(m.part, "marble")
	# (round 1: the domes hid behind the court wall) the hall stands over the wall, its domes well clear of it
	var hall_h := h + 1.8
	m.prism(hall, y, y + hall_h, F.MARBLE, ROOF, false)
	if lod <= 1:
		F.chhajja(m, hall, y + hall_h - 0.45, 0.7, F.MARBLE_SHADE, lod)
	for k in 3:
		var t := (float(k) - 1.0) * (lv - 1.8) / 3.2
		var c := hc + v * t
		var dr := 2.3 if k == 1 else 1.9
		m.cyl(Vector3(c.x, y + hall_h, c.y), dr * 0.95, 0.7, Parts.seg(maxi(lod, 1), 16), F.MARBLE, 1.0, false)
		Parts.onion_dome(m, Vector3(c.x, y + hall_h + 0.7, c.y), dr * 1.15, dr * 2.6, maxi(lod, 1), F.MARBLE)
	return front


## The Shahi Burj: an octagonal tower in marble on the river wall, a chhajja and a chhatri on its roof.
static func _burj(m: KitMesh, p: PackedVector2Array, y: float, h: float, lod: int) -> Dictionary:
	var c := Vector2.ZERO
	for q in p:
		c += q
	c /= float(p.size())
	var r := 0.0
	for q in p:
		r += q.distance_to(c)
	r = clampf(r / float(p.size()) * 0.9, 3.0, 9.0)
	m.use(m.part, "matte")
	m.ngon(Vector3(c.x, y - 0.8, c.y), r + 0.8, 8, 0.0, 2.0, F.RED, PI / 8.0)
	m.use(m.part, "marble")
	if m.collide:
		m.solid(Vector3(c.x, y + h * 0.5, c.y), Vector3(r * 1.6, h + 2.0, r * 1.6))
	if lod >= 2:
		m.ngon(Vector3(c.x, y + 1.2, c.y), r, 8, 0.0, h, F.MARBLE, PI / 8.0)
	else:
		var oct := KitMesh.ngon_poly(Vector3(c.x, 0, c.y), r, 8, PI / 8.0)
		# a blind cusped niche on each face, the roof and the chhajja
		for s: Dictionary in F.sides(oct):
			m.push(s.xf)
			var len: float = s.len
			m.push(Transform3D(Basis.IDENTITY, Vector3(0, y + 1.2, 0)))
			F.panel(m, len, h, F.pointed(len * 0.5, h * 0.45, len * 0.3, 3), 1.4, 0.25, F.MARBLE, F.MARBLE_SHADE, NICHE, lod)
			m.pop()
			m.pop()
		m.cap(oct, y + 1.2 + h, ROOF)
		F.chhajja(m, oct, y + 1.2 + h - 0.6, 0.8, F.MARBLE_SHADE, lod)
	if lod <= 2:
		Parts.chhatri(m, Vector3(c.x, y + 1.2 + h, c.y), r * 0.6, r * 1.3, maxi(lod, 1), F.MARBLE, F.MARBLE, 8, true)
	return {}

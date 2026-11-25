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
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const F := preload("res://world/landmarks/recipes/red_fort_facade.gd")

const ROOF := Color("#c9c2b3")
const NICHE := Color("#c4bba8")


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
			_side(m, s, y1, h, open, stone, style == "red", lod)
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


## One side: an arcade of cusped arches (open, its back the hall's shaded inside) or blind cusped niches.
static func _side(m: KitMesh, s: Dictionary, y: float, h: float, open: bool, stone: Color, red: bool, lod: int) -> void:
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
	var shape := F.cusped(ow, spring, ow * 0.62, 7, ow * 0.11) if lod == 0 else F.pointed(ow, spring, ow * 0.6, 3)
	var inside := stone.darkened(0.42) if open else (stone.darkened(0.12) if red else NICHE)
	for i in n:
		m.push(Transform3D(Basis.IDENTITY, Vector3(bw * i, y, 0)))
		F.panel(m, bw, h, shape, 0.0 if open else 0.6, 3.2 if open else 0.28, stone, stone.darkened(0.06), inside, lod)
		if lod == 0:
			# the frame of the arch a hand proud, and in a blind niche a jali window
			var wide := F.pointed(ow + 0.4, spring, ow * 0.62 + 0.3, 4)
			F.arch_band(m, bw * 0.5, 0.0 if open else 0.6, _head(shape, spring), _head(wide, spring), 0.03, stone.lightened(0.05))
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

## The Naubat Khana (the drum house) inside the Red Fort (P2-364), from the dated photos (harness/design/reference/
## reality/lm_fort_naubat_khana: 2018, 2019 fronts, 2023 close detail): a three storey gatehouse of red sandstone on
## the axis from Chhatta Chowk to the Diwan-i-Aam. Its two long faces (west and east): a tall pointed iwan through
## the ground floor (the passage, open both ends) with a blind cusped arch either side, the first floor a row of
## cusped windows over a chhajja, the top floor a gallery of cusped openings framed in white lime, a white lime
## parapet and a small chhatri at each corner of the front. Its short sides blind arches in panels.
## Round 2 (the critic: "the photo has carved panels, jali windows ... here the upper arches are dark voids"): a carved
## sandstone jali in every window of the first floor and the gallery (red_fort_fittings.gd jali), and sunk panels in
## frames over the blind arches either side of the iwan.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const F := preload("res://world/landmarks/recipes/red_fort_facade.gd")
const Fit := preload("res://world/landmarks/recipes/red_fort_fittings.gd")

## (P2-422: a shade of the fort's one stone; it was its own brighter orange)
static var PANEL: Color = F.RED.darkened(0.08)
## (P2-742) The white parapet over the roof's chhajja, its coping 0.1 m over it (photo 06: about a tenth of the face)
const PARAPET_H := 1.5


## Builds the gatehouse on footprint `b`; `axis_deg` the compass bearing of the passage (west to east: 90).
static func build(m: KitMesh, b: Dictionary, axis_deg: float, lod: int) -> Dictionary:
	var p := F.poly(b.ring)
	var rs := F.rects(p)
	if rs.is_empty():
		return {}
	var r: Dictionary = rs[0]
	for q: Dictionary in rs:
		if float(q.lu) * float(q.lv) > float(r.lu) * float(r.lv):
			r = q
	var want := Vector2(sin(deg_to_rad(axis_deg)), -cos(deg_to_rad(axis_deg)))
	var u: Vector2 = r.u
	var v := Vector2(-u.y, u.x)
	# the passage runs along `want`: the faces it passes through are the ones across it
	var thru := u if absf(u.dot(want)) >= absf(v.dot(want)) else v
	var across := Vector2(-thru.y, thru.x)
	var depth := float(r.lu) if thru == u else float(r.lv)
	var width := float(r.lv) if thru == u else float(r.lu)
	var c: Vector2 = r.c
	var y0 := float(b.base)
	var y := y0 + 0.6
	var floors := [7.4, 4.4, 4.2]
	var top := y + 16.0
	m.use(m.part, "matte")
	var plinth := PackedVector2Array()
	for s: Vector2 in [Vector2(-1, -1), Vector2(1, -1), Vector2(1, 1), Vector2(-1, 1)]:
		plinth.append(c + across * s.x * (width * 0.5 + 0.4) + thru * s.y * (depth * 0.5 + 0.4))
	m.prism(plinth, y0 - 0.8, y, F.RED_LIGHT.darkened(0.05), F.RED_LIGHT, false)
	var body := PackedVector2Array()
	for s: Vector2 in [Vector2(-1, -1), Vector2(1, -1), Vector2(1, 1), Vector2(-1, 1)]:
		body.append(c + across * s.x * width * 0.5 + thru * s.y * depth * 0.5)
	if m.collide:
		# two blocks either side of the passage (5 m wide) and the floors over it
		var pw := 5.0
		var side_w := (width - pw) * 0.5
		for sx: float in [-1.0, 1.0]:
			var sc := c + across * sx * (pw * 0.5 + side_w * 0.5)
			m.solid(Vector3(sc.x, (y0 + top) * 0.5, sc.y), Vector3(side_w, top - y0 + 1.0, depth), atan2(-across.y, across.x))
		m.solid(Vector3(c.x, y + 8.5 + (top - y - 8.5) * 0.5, c.y), Vector3(pw, top - y - 8.5, depth), atan2(-across.y, across.x))
		m.solid(Vector3(c.x, y0 - 0.2, c.y), Vector3(pw, 1.6, depth + 0.8), atan2(-across.y, across.x))
	if lod >= 2:
		m.prism(body, y, top, F.RED, F.RED_LIGHT, false)
		_roof(m, body, top, lod)
		return {}
	var fronts := []
	for s: Dictionary in F.sides(body):
		var o: Vector2 = s.o
		var is_front := absf(o.dot(thru)) > 0.7
		m.push(s.xf)
		if is_front:
			_front(m, float(s.len), y, floors, lod)
			fronts.append(s)
		else:
			_flank(m, float(s.len), y, floors, lod)
		m.pop()
	# the passage through the ground floor: its vault and walls inside
	_passage(m, c, thru, across, depth, y, lod)
	m.cap(body, top, F.RED_LIGHT)
	_roof(m, body, top, lod)
	return fronts[0] if not fronts.is_empty() else {}


## A long face (frame x along it from 0 to len, -z out): the iwan, the windows, the gallery, the courses.
static func _front(m: KitMesh, len: float, y: float, floors: Array, lod: int) -> void:
	var g := float(floors[0])
	# ground floor: the iwan in the middle (an opening right through, drawn by _passage), a blind arch either side
	var iw := 5.0
	var ih := 7.0
	var iwan := F.pointed(iw, ih * 0.62, ih * 0.38, 4 if lod == 0 else 3)
	var side_w := (len - iw - 2.4) * 0.5
	var outline := PackedVector2Array([Vector2(-len * 0.5, 0)])
	for q in iwan:
		outline.append(q)
	outline.append_array([Vector2(len * 0.5, 0), Vector2(len * 0.5, g), Vector2(-len * 0.5, g)])
	m.push(Transform3D(Basis.IDENTITY, Vector3(len * 0.5, y, 0)))
	m.face(outline, F.RED)
	if lod == 0:
		var wide := F.pointed(iw + 1.2, ih * 0.62, ih * 0.38 + 0.7, 4)
		F.arch_band(m, 0.0, 0.0, _head(iwan, ih * 0.62), _head(wide, ih * 0.62), 0.05, F.RED_LIGHT)
		# the rectangular frame (alfiz) round the iwan
		m.box(Vector3(0, ih + 0.55, -0.06), Vector3(iw + 2.0, 0.3, 0.12), F.RED_LIGHT, 0.0, false, false)
		for sx: float in [-1.0, 1.0]:
			m.box(Vector3(sx * (iw * 0.5 + 0.85), (ih + 0.7) * 0.5, -0.06), Vector3(0.3, ih + 0.7, 0.12), F.RED_LIGHT, 0.0, false, false)
	m.pop()
	# the blind cusped arches either side of the iwan
	if lod == 0:
		for sx: float in [-1.0, 1.0]:
			var x := len * 0.5 + sx * (iw * 0.5 + 1.2 + side_w * 0.5)
			var bw := minf(side_w * 0.6, 3.4)
			m.push(Transform3D(Basis.IDENTITY, Vector3(x, y + 0.4, 0)))
			var sh := F.cusped(bw, 2.6, bw * 0.55, 7, bw * 0.11)
			m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, -0.02)))
			m.face(sh, PANEL.darkened(0.35))
			m.pop()
			F.arch_band(m, 0.0, 0.0, _head(sh, 2.6), _head(F.pointed(bw + 0.5, 2.6, bw * 0.55 + 0.35, 4), 2.6), 0.05, F.RED_LIGHT.lightened(0.08))
			# (round 2) a sunk panel in its frame over the blind arch, and a smaller one over that
			for k in 2:
				var py := 4.95 + k * 0.95
				var pw := bw + 0.3 - 0.6 * k
				Fit.rect(m, -pw * 0.5, py, pw * 0.5, py + 0.8, -0.022, F.RED_LIGHT.lightened(0.04))
				Fit.rect(m, -pw * 0.5 + 0.1, py + 0.1, pw * 0.5 - 0.1, py + 0.7, -0.022 - Fit.STEP * 2.0, PANEL)
				Fit.rect(m, -0.12, py + 0.28, 0.12, py + 0.52, -0.022 - Fit.STEP * 3.0, F.RED_LIGHT.lightened(0.1))
			m.pop()
	# first floor: cusped windows over a chhajja; top floor: the white gallery
	var y1 := y + g
	_row(m, len, y1, float(floors[1]), 5, 0.9, F.RED, PANEL.darkened(0.3), lod)
	var y2 := y1 + float(floors[1])
	_row(m, len, y2, float(floors[2]), 7, 0.3, F.RED, F.SHADOW, lod)
	if lod == 0:
		# (round 1, the 2019 photos) the gallery's openings framed in white lime
		m.use(m.part, "plaster")
		var bw := len / 7.0
		var gw := minf(bw * 0.62, 2.4)
		var gs := (float(floors[2]) - 0.3) * 0.55
		for i in 7:
			var sh := F.cusped(gw, gs, gw * 0.55, 7, gw * 0.11)
			# (P2-742: a 20 cm band read as icicles under a snow cap at 35 m; the photo 06's frames are thin white lines)
			F.arch_band(m, bw * (i + 0.5), y2 + 0.3, _head(sh, gs), _head(F.pointed(gw + 0.16, gs, gw * 0.55 + 0.1, 4), gs), 0.03, F.LIME)
		m.use(m.part, "matte")
	if lod == 0:
		# the frieze under the roof's chhajja (P2-742: it was a 0.7 m white lime band, which with the parapet over it read
		# as a cap of snow at 35 m; the photo 06 has red stone with a row of brackets here, the white only above the eave)
		m.box(Vector3(len * 0.5, y2 + float(floors[2]) - 0.35, -0.06), Vector3(len, 0.7, 0.12), F.RED_DARK, 0.0, false, false)
		var nbr := int(len / 1.2)
		for k in nbr:
			m.box(Vector3(len * (k + 0.5) / float(nbr), y2 + float(floors[2]) - 0.42, -0.3), Vector3(0.16, 0.5, 0.36), F.RED_LIGHT.darkened(0.1), 0.0, false, false)
	m.box(Vector3(len * 0.5, y1 - 0.15, -0.45), Vector3(len, 0.22, 0.9), F.RED_DARK, 0.0, true, false)
	m.box(Vector3(len * 0.5, y2 - 0.15, -0.3), Vector3(len, 0.3, 0.6), F.RED_LIGHT, 0.0, true, false)


## A row of `n` cusped openings `h` high along a face of `len` at y, their sill at `sill`.
static func _row(m: KitMesh, len: float, y: float, h: float, n: int, sill: float, wall: Color, back: Color, lod: int) -> void:
	var bw := len / float(n)
	var ow := minf(bw * 0.62, 2.4)
	var spring := (h - sill) * 0.55
	var shape := F.cusped(ow, spring, ow * 0.55, 7, ow * 0.11) if lod == 0 else F.pointed(ow, spring, ow * 0.5, 3)
	for i in n:
		m.push(Transform3D(Basis.IDENTITY, Vector3(bw * i, y, 0)))
		F.panel(m, bw, h, shape, sill, 0.9, wall, wall.darkened(0.08), back, lod)
		if lod == 0:
			# (round 2) a carved sandstone jali in the window, half way in
			m.push(Transform3D(Basis.IDENTITY, Vector3(bw * 0.5, sill, 0)))
			Fit.jali(m, shape, 0.0, 0.45, F.RED_LIGHT.lightened(0.06), (i + n) % 4, 10)
			m.pop()
		m.pop()


## A short side: blind arches in rectangular panels on each floor.
static func _flank(m: KitMesh, len: float, y: float, floors: Array, lod: int) -> void:
	var fy := y
	for k in floors.size():
		var fh := float(floors[k])
		var n := maxi(1, int(round(len / 4.0)))
		var bw := len / float(n)
		for i in n:
			m.push(Transform3D(Basis.IDENTITY, Vector3(bw * i, fy, 0)))
			var ow := minf(bw * 0.55, 2.2)
			F.panel(m, bw, fh, F.pointed(ow, (fh - 0.8) * 0.55, ow * 0.5, 3), 0.8, 0.3, F.RED, F.RED_DARK, PANEL, lod)
			m.pop()
		fy += fh


## The passage through the ground floor along `thru`: its two walls and its pointed vault, 5 m wide.
static func _passage(m: KitMesh, c: Vector2, thru: Vector2, across: Vector2, depth: float, y: float, lod: int) -> void:
	var iw := 5.0
	var ih := 7.0
	var head := F.pointed(iw, ih * 0.62, ih * 0.38, 4 if lod == 0 else 3)
	var hd := depth * 0.5
	for k in head.size() - 1:
		var a := head[k]
		var b := head[k + 1]
		var pa := c + across * a.x
		var pb := c + across * b.x
		var p0 := Vector3(pa.x, y + a.y, pa.y) - Vector3(thru.x, 0, thru.y) * hd
		var p1 := Vector3(pb.x, y + b.y, pb.y) - Vector3(thru.x, 0, thru.y) * hd
		var p2 := Vector3(pb.x, y + b.y, pb.y) + Vector3(thru.x, 0, thru.y) * hd
		var p3 := Vector3(pa.x, y + a.y, pa.y) + Vector3(thru.x, 0, thru.y) * hd
		var mid := (a + b) * 0.5
		var inward := Vector3(-across.x * mid.x, ih * 0.4 - mid.y, -across.y * mid.x)
		F._quad(m, p0, p1, p2, p3, F.RED_LIGHT.darkened(0.12), inward)
	# the passage floor in stone
	var fl := PackedVector2Array()
	for s: Vector2 in [Vector2(-1, -1), Vector2(1, -1), Vector2(1, 1), Vector2(-1, 1)]:
		fl.append(c + across * s.x * iw * 0.5 + thru * s.y * hd)
	m.cap(fl, y + 0.02, F.RED_LIGHT.darkened(0.15))


## The roof: the white lime parapet with a small chhatri at each corner.
static func _roof(m: KitMesh, body: PackedVector2Array, top: float, lod: int) -> void:
	var sides := F.sides(body)
	if lod <= 1:
		# (P2-742, the critic: "the white cornice reads as snow") the eave the photos show under the white parapet: a red
		# chhajja about 0.9 m proud with its dark underside, a shadow line that sets the white off as a built band, and
		# the parapet's coping and its sunk line (photo 06)
		F.chhajja(m, body, top - 0.24, 0.55, F.RED_DARK, lod)
		m.use(m.part, "plaster")
		F.parapet(m, sides, top, PARAPET_H, 0.4, F.LIME)
		F.parapet(m, F.sides(_grown(body, 0.04)), top + PARAPET_H, 0.1, 0.48, F.LIME_DIRTY.darkened(0.08))
		if lod == 0:
			for s: Dictionary in sides:
				var o: Vector2 = s.o
				var mid: Vector2 = (s.a + s.b) * 0.5 + o * 0.006
				var d: Vector2 = (s.b - s.a) / float(s.len)
				m.box(Vector3(mid.x, top + PARAPET_H * 0.6, mid.y), Vector3(float(s.len) - 0.1, 0.05, 0.01), F.LIME_DIRTY.darkened(0.3), atan2(-d.y, d.x), false, false)
		m.use(m.part, "matte")
	if lod <= 2:
		for s: Dictionary in sides:
			var a: Vector2 = s.a
			var o: Vector2 = s.o
			var d: Vector2 = (s.b - s.a) / float(s.len)
			var c := a + d * 1.6 - o * 1.6
			Parts.chhatri(m, Vector3(c.x, top + PARAPET_H + 0.1, c.y), 1.3, 4.2, maxi(lod, 1), F.RED, F.LIME, 6, true)


static func _grown(p: PackedVector2Array, by: float) -> PackedVector2Array:
	var g := Geometry2D.offset_polygon(p, by, Geometry2D.JOIN_MITER)
	return g[0] if g.size() == 1 else p


static func _head(shape: PackedVector2Array, spring: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for q in shape:
		if q.y >= spring - 0.01:
			out.append(q)
	return out

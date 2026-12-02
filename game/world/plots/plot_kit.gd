## The parts of the plot edge pass (P2-038): compound walls with grille tops, red sandstone walls, iron railings on a
## plinth, hedges, chain bollards, construction hoardings (green shade net, corrugated sheet), gates, guard huts, car
## park booths, stand boards, barricades and works, construction site props, petrol pump canopies, and the parked
## vehicles (cars, taxis, vans, autos, scooters, motorbikes; e-rickshaws, cycle rickshaws and the police van come
## from game/vehicles/vehicle_standins.gd). Shapes go into a Geo.Sink with the stand-in
## kit's material keys (game/scenes/standin/kit.gd materials(): the look restyles them), except the see-through
## fence panels and the car park paint, which go into Quads with UVs for their own shaders (fence.gdshader,
## paint.gdshader). Every part faces -Z, origin on the ground; walls run along their polyline. Pure geometry, safe on
## a worker thread once warm() ran on the main thread (the primitive caches).
extends RefCounted

const Geo := preload("res://scenes/standin/geo.gd")
const Kit := preload("res://scenes/standin/kit.gd")
const Dress := preload("res://world/plots/plot_dress_kit.gd")
const Layers := preload("res://world/kits/layers.gd")
const Walk := preload("res://world/plots/plot_walk_kit.gd")
const Standins := preload("res://vehicles/vehicle_standins.gd")

## Fence panel kinds of fence.gdshader (its `kind` uniform), by material key.
const FENCES := {"fence_bars": 0, "fence_net": 1, "fence_sheet": 2}
## Wheel segments of parked vehicles (round enough at street distance, a quarter of the player car's).
const WHEEL_SEG := 10
## Compound wall paints (sRGB): mostly cream, off white and light grey, some dull ochre, pale pink, terracotta, mint.
const WALL_PAINTS := [Color("#ddd4bf"), Color("#e4e2da"), Color("#cdb48a"), Color("#d2b9ac"), Color("#c4c0b6"),
	Color("#a8705a"), Color("#b9c4b2"), Color("#d6cfbf"), Color("#e4e2da"), Color("#c4c0b6")]
const GRILLE_PAINTS := [Color("#1e1f1e"), Color("#22362a"), Color("#2b2b33"), Color("#5a4b3a")]
const CAR_PAINTS := [Color("#efefec"), Color("#efefec"), Color("#c3c6c8"), Color("#8b8f92"), Color("#2a2c30"),
	Color("#7c1d1d"), Color("#1f3a66"), Color("#efefec"), Color("#5d4b3c"), Color("#c3c6c8"), Color("#9a2a22")]
const SCOOTER_PAINTS := [Color("#1c1d20"), Color("#8f1f22"), Color("#e8e6df"), Color("#2b4f7c"), Color("#8b8f92"),
	Color("#5a6b3a"), Color("#c25a18")]
## Petrol pump brands (fascia band, second band): orange and blue, green and yellow, blue and red.
const FUEL_BRANDS := [[Color("#e2711d"), Color("#1d3f8a")], [Color("#1f7a3a"), Color("#f2c230")], [Color("#1d3f8a"), Color("#c62828")]]


## UV'd quads for the fence and paint shaders: UV.x metres along, UV.y 0 at the bottom to 1 at the top (fences) or
## across (paint); the vertex colour is the paint.
class Quads:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()
	var c := PackedColorArray()
	var i := PackedInt32Array()

	## A quad a b c d (counter-clockwise seen from the side the normal points to) with the UVs of its corners.
	func quad(a: Vector3, b: Vector3, cc: Vector3, d: Vector3, ua: Vector2, ub: Vector2, uc: Vector2, ud: Vector2, col: Color) -> void:
		var base := v.size()
		var nrm := (b - a).cross(d - a).normalized()
		v.append_array([a, b, cc, d])
		n.append_array([nrm, nrm, nrm, nrm])
		uv.append_array([ua, ub, uc, ud])
		c.append_array([col, col, col, col])
		# Godot's front faces are clockwise: a d c, a c b
		i.append_array([base, base + 3, base + 2, base, base + 2, base + 1])

	## The same quad wound so its face looks up (a slab, a ramp), whatever order the corners come in.
	func quad_up(a: Vector3, b: Vector3, cc: Vector3, d: Vector3, col: Color) -> void:
		if (b - a).cross(d - a).y < 0.0:
			quad(a, d, cc, b, Vector2(a.x, a.z), Vector2(d.x, d.z), Vector2(cc.x, cc.z), Vector2(b.x, b.z), col)
		else:
			quad(a, b, cc, d, Vector2(a.x, a.z), Vector2(b.x, b.z), Vector2(cc.x, cc.z), Vector2(d.x, d.z), col)

	## quad_up with a colour per corner (`cols` in the order a b cc d), kept with its corner whichever way it winds.
	func quad_up_c(a: Vector3, b: Vector3, cc: Vector3, d: Vector3, cols: Array) -> void:
		var base := c.size()
		quad_up(a, b, cc, d, Color(1, 1, 1))
		var flip := (b - a).cross(d - a).y < 0.0
		var order := [0, 3, 2, 1] if flip else [0, 1, 2, 3]
		for k in 4:
			c[base + k] = cols[order[k]]

	func empty() -> bool:
		return v.is_empty()

	func arrays() -> Array:
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = v
		a[Mesh.ARRAY_NORMAL] = n
		a[Mesh.ARRAY_TEX_UV] = uv
		a[Mesh.ARRAY_COLOR] = c
		a[Mesh.ARRAY_INDEX] = i
		return a


## Fills the primitive caches on the main thread (worker threads only read them).
static func warm() -> void:
	Geo.unit_box()
	for seg in [WHEEL_SEG, 8, Geo.SEG_SMALL, Geo.SEG_THIN, Geo.SEG_MID, Geo.SEG_ROUND]:
		Geo.unit_cyl(seg)
		Geo.unit_cyl(seg, 0.6)
		Geo.unit_dome(seg)
		Geo.unit_sphere(seg)


static func _pick(list: Array, v: float) -> Variant:
	return list[clampi(int(v * list.size()), 0, list.size() - 1)]


## A dull, sun-faded version of a paint (wear 0..1).
static func faded(c: Color, wear: float) -> Color:
	var g := c.r * 0.3 + c.g * 0.59 + c.b * 0.11
	return c.lerp(Color(g, g, g), 0.25 * wear).lerp(Color("#b9ab92"), 0.12 * wear)


# ------------------------------------------------------------------ walls along a polyline


## One wall, fence, railing, hedge or hoarding along `pts` (tile metres, the ground under each point). `v` 0..1 picks
## its paint. Solid parts go into the sink, see-through panels into `q` (material key -> Quads).
static func wall(s: Geo.Sink, q: Dictionary, kind: String, pts: PackedVector3Array, v: float) -> void:
	if pts.size() < 2:
		return
	match kind:
		"compound", "sandstone":
			_masonry(s, q, kind, pts, v)
		"railing":
			_railing(s, q, pts, v)
		"fort_fence", "temple_railing":
			Dress.plinth_railing(s, _quads(q, "fence_bars"), kind, pts, v)
		"hedge":
			_hedge(s, pts, v)
		"chain":
			_chain(s, pts)
		"canal_edge":
			Dress.canal_edge(s, pts)
		"site_mesh", "site_sheet":
			_hoarding(s, q, kind, pts, v)
		"pipe_rail":
			_pipe_rail(s, pts, v)
		"strip":
			_strip(s, q, pts, 2.6, true)
		"strip_narrow":
			_strip(s, q, pts, 1.6, false)
		"strip_chowk":
			Walk.strip_chowk(s, _quads(q, "slab_chowk"), pts)
		"band_kerb":
			for k in range(1, pts.size()):
				var o := Layers.STEP if k % 2 == 0 else 0.0
				_seg_box(s, "matte", Color("#a9a59c"), pts[k - 1], pts[k], 0.25 + 2.0 * o, -0.12, 0.15 + o, 0.1)
		_:
			_masonry(s, q, "compound", pts, v)


## Points every `step` metres along the polyline (and its ends), with the arc length: [[Vector3, s], ...].
static func _every(pts: PackedVector3Array, step: float) -> Array:
	var out := [[pts[0], 0.0]]
	var acc := 0.0
	var next := step
	for k in range(1, pts.size()):
		var a := pts[k - 1]
		var b := pts[k]
		var l := Vector2(b.x - a.x, b.z - a.z).length()
		while next <= acc + l - 0.01:
			var t := (next - acc) / l
			out.append([a.lerp(b, t), next])
			next += step
		acc += l
	out.append([pts[pts.size() - 1], acc])
	return out


## A level box from a to b (centre line), thickness th, from y0 to y1 over the lower ground of the two ends.
static func _seg_box(s: Geo.Sink, mat: String, col: Color, a: Vector3, b: Vector3, th: float, y0: float, y1: float, extra := 0.0) -> void:
	var d := Vector2(b.x - a.x, b.z - a.z)
	var l := d.length()
	if l < 0.02:
		return
	var base := minf(a.y, b.y)
	var top := maxf(a.y, b.y)
	var mid := (a + b) * 0.5
	var h := (top - base) + y1 - y0
	# a box that starts under the ground has no bottom (P2-076)
	s.box(mat, col, Vector3(mid.x, base + y0 + h * 0.5, mid.z), Vector3(l + extra, h, th), atan2(-d.y, d.x), y0 < 0.0)


## A see-through panel from a to b, from h0 to h1 over each end's ground, both faces (the shader draws both sides).
static func _panel(q: Quads, a: Vector3, b: Vector3, h0: float, h1: float, s0: float, col: Color) -> void:
	var l := Vector2(b.x - a.x, b.z - a.z).length()
	q.quad(a + Vector3(0, h0, 0), b + Vector3(0, h0, 0), b + Vector3(0, h1, 0), a + Vector3(0, h1, 0),
		Vector2(s0, 0), Vector2(s0 + l, 0), Vector2(s0 + l, 1), Vector2(s0, 1), col)


static func _quads(q: Dictionary, key: String) -> Quads:
	if not q.has(key):
		q[key] = Quads.new()
	return q[key]


## Plastered brick (or red sandstone) wall with a coping, pillars every 3 m and an iron grille on top.
static func _masonry(s: Geo.Sink, q: Dictionary, kind: String, pts: PackedVector3Array, v: float) -> void:
	var stone := kind == "sandstone"
	var paint: Color = Kit.SAND_RED if stone else _pick(WALL_PAINTS, v)
	var cope: Color = Kit.SAND_BUFF if stone else paint.lightened(0.12)
	var h := 1.15 if stone else 1.5
	var gh := 0.7 if stone else 0.55
	var th := 0.32 if stone else 0.23
	var grille: Color = _pick(GRILLE_PAINTS, fmod(v * 7.3, 1.0))
	var bars := _quads(q, "fence_bars")
	var acc := 0.0
	for k in range(1, pts.size()):
		var a := pts[k - 1]
		var b := pts[k]
		# every other piece a layer wider and taller: the pieces reach past their ends to close the corners, and two
		# neighbours of one size lay their faces in one plane where they overlap (P2-076)
		var o := Layers.STEP if k % 2 == 0 else 0.0
		_seg_box(s, "matte", paint, a, b, th + 2.0 * o, -0.25, h + o, th * 0.5)
		# (its ends 5 mm past the wall's: on a sloped run the level boxes overlap in height at their end faces)
		_seg_box(s, "matte", cope, a, b, th + 0.08 + 2.0 * o, h + o, h + 0.07 + o, th * 0.5 + 0.01)
		# a dark plinth band of splashed dirt at the foot
		_seg_box(s, "matte", paint.darkened(0.32), a, b, th + 0.02 + 2.0 * o, -0.25, 0.22 + o, th * 0.5 + 0.02)  # ends past the wall's
		_panel(bars, a, b, h + 0.07, h + 0.07 + gh, acc, grille)
		acc += Vector2(b.x - a.x, b.z - a.z).length()
	var posts := PackedVector3Array()
	for e: Array in _every(pts, 3.0):
		var p: Vector3 = e[0]
		# one pillar a place (a closed run, a short last leg: two pillars that close share faces, P2-076)
		if Dress.near_any(posts, p, th + 0.3):
			continue
		posts.append(p)
		var ph := h + gh + 0.1 + 0.25
		s.box("matte", paint, p + Vector3(0, -0.25 + ph * 0.5, 0), Vector3(th + 0.16, ph, th + 0.16), 0.0, true)
		s.box("matte", cope, p + Vector3(0, h + gh + 0.14, 0), Vector3(th + 0.24, 0.08, th + 0.24))


## Green or black iron railing on a low stone plinth, posts every 2.5 m.
static func _railing(s: Geo.Sink, q: Dictionary, pts: PackedVector3Array, v: float) -> void:
	var iron: Color = Color("#2c4a33") if v < 0.6 else Color("#1f2021")
	var plinth := Color("#bcb6a8")
	var bars := _quads(q, "fence_bars")
	var acc := 0.0
	for k in range(1, pts.size()):
		var a := pts[k - 1]
		var b := pts[k]
		var o := Layers.STEP if k % 2 == 0 else 0.0
		_seg_box(s, "matte", plinth, a, b, 0.3 + 2.0 * o, -0.2, 0.35 + o, 0.15)
		_panel(bars, a, b, 0.35, 1.25, acc, iron)
		_seg_box(s, "metal", iron, a + Vector3(0, 1.25, 0), b + Vector3(0, 1.25, 0), 0.05 + 2.0 * o, -0.02 - o, 0.03 + o)
		acc += Vector2(b.x - a.x, b.z - a.z).length()
	for e: Array in _every(pts, 2.5):
		var p: Vector3 = e[0]
		s.box("metal", iron, p + Vector3(0, 0.82, 0), Vector3(0.07, 0.95, 0.07))
		s.ball("metal", iron, p + Vector3(0, 1.32, 0), Vector3(0.05, 0.06, 0.05), 8)


## The low steel pipe rail of an auto rank (P2-774; GOLDEN_STREET.md section 5, the M01 stand): the Delhi Traffic
## Police queue rail, round posts (60 mm) every 2 m set in the paving, 1.0 m tall with a cap, two rails (48 mm) at 0.45
## and 0.92 m welded to them, painted in yellow and black bands 0.5 m long. The paint is dull and the black bands lost
## their sheen; one post in five leans a little where an auto's bumper pushed it. Open: an eye sees the autos through it.
static func _pipe_rail(s: Geo.Sink, pts: PackedVector3Array, v: float) -> void:
	var yellow := Color("#c9a12a")
	var black := Color("#25231f")
	var rails := [0.45, 0.92]
	var band := 0.5
	var acc := 0.0
	for k in range(1, pts.size()):
		var a := pts[k - 1]
		var b := pts[k]
		var l := Vector2(b.x - a.x, b.z - a.z).length()
		if l < 0.05:
			continue
		var n := maxi(1, roundi(l / band))
		for i in n:
			var pa := a.lerp(b, float(i) / n)
			var pb := a.lerp(b, float(i + 1) / n)
			var col := yellow if (int((acc + l * (float(i) + 0.5) / n) / band) % 2 == 0) else black
			for y: float in rails:
				s.rod("metal", col, pa + Vector3(0, y, 0), pb + Vector3(0, y, 0), 0.024, 8)
		acc += l
	var j := 0
	for e: Array in _every(pts, 2.0):
		var p: Vector3 = e[0]
		var lean := Vector3.ZERO
		if posmod(j * 7 + int(v * 13.0), 5) == 0:
			lean = Vector3(0.05 * sin(float(j) + v * 6.0), 0, 0.05 * cos(float(j) * 1.3 + v * 4.0))
		s.rod("metal", black if j % 2 == 0 else yellow, p + Vector3(0, -0.15, 0), p + Vector3(0, 1.0, 0) + lean, 0.03, 8)
		s.ball("metal", black, p + Vector3(0, 1.0, 0) + lean, Vector3(0.034, 0.025, 0.034), 8)
		j += 1


## A clipped hedge (dark leaves) about 0.95 m high, its top a little uneven.
static func _hedge(s: Geo.Sink, pts: PackedVector3Array, v: float) -> void:
	var leaf := Color("#3e5a27").lerp(Color("#57702e"), v * 0.5)
	for k in range(1, pts.size()):
		var a := pts[k - 1]
		var b := pts[k]
		var hh := 0.9 + 0.12 * sin(float(k) * 1.7 + v * 9.0)
		_seg_box(s, "leaf", leaf, a, b, 0.75 + (2.0 * Layers.STEP if k % 2 == 0 else 0.0), -0.1, hh, 0.35)


## Low cream stone bollards every 2.2 m with a black chain between them (India Gate lawns).
static func _chain(s: Geo.Sink, pts: PackedVector3Array) -> void:
	var stone := Color("#d8cfb9")
	var prev := Vector3.INF
	for e: Array in _every(pts, 2.2):
		var p: Vector3 = e[0]
		s.cyl("matte", stone, p + Vector3(0, 0.3, 0), 0.12, 0.7, 8)
		s.dome("matte", stone, p + Vector3(0, 0.65, 0), 0.12, 0.08, 8)
		if prev != Vector3.INF:
			s.wire("metal", Color("#1b1b1b"), prev + Vector3(0, 0.55, 0), p + Vector3(0, 0.55, 0), 0.12, 0.012)
		prev = p


## A raised footpath strip (P2-038, owner 2026-11-15): a slab about 15 cm up, `w` wide on the left of the line (the
## line is the building front), paved (its top goes to the "slab_top" quads: the ground shader's footway pavers), a kerb
## stone along its open edge, ramps down at both ends, and with `full` a yellow tactile line and black cast bollards
## along the kerb (the CP colonnade walk).
static func _strip(s: Geo.Sink, q: Dictionary, pts: PackedVector3Array, w: float, full: bool) -> void:
	var top := _quads(q, "slab_top")
	var H := 0.15
	var white := Color(1, 1, 1)
	for k in range(1, pts.size()):
		var a := pts[k - 1]
		var b := pts[k]
		var d := Vector3(b.x - a.x, 0, b.z - a.z)
		if d.length() < 0.02:
			continue
		var t := d.normalized()
		var n := Vector3(-t.z, 0, t.x)
		var up := Vector3(0, H, 0)
		top.quad_up(a - n * 0.3 + up, b - n * 0.3 + up, b + n * w + up, a + n * w + up, white)
		var o := Layers.STEP if k % 2 == 0 else 0.0
		_seg_box(s, "matte", Kit.KERB, a + n * (w - 0.1), b + n * (w - 0.1), 0.2 + 2.0 * o, -0.12, H + 0.01 + o, 0.02)
		if full:
			_seg_box(s, "paint", Color("#cfa327"), a + n * 1.1, b + n * 1.1, 0.3 + 2.0 * o, H - o, H + 0.008 + o)
	if full:
		for e: Array in _every(pts, 2.4):
			# the bollard stands on the kerb side: offset from the line along the local left normal
			var i := clampi(int(float(e[1]) / 0.5), 0, pts.size() - 2)
			var t2 := Vector3(pts[mini(i + 1, pts.size() - 1)].x - pts[i].x, 0, pts[mini(i + 1, pts.size() - 1)].z - pts[i].z)
			if t2.length() < 0.01:
				continue
			t2 = t2.normalized()
			var n2 := Vector3(-t2.z, 0, t2.x)
			var bp := _on(pts, float(e[1])) + n2 * (w - 0.45)
			s.cyl("satin", Color("#1e1f21"), bp + Vector3(0, H + 0.42, 0), 0.09, 0.84, 8)
			s.ball("satin", Color("#1e1f21"), bp + Vector3(0, H + 0.86, 0), Vector3(0.1, 0.07, 0.1), 8)
	# ramps down at both ends, as wide as the slab
	for end in [0, 1]:
		var i0 := 0 if end == 0 else pts.size() - 1
		var i1 := 1 if end == 0 else pts.size() - 2
		var e0 := pts[i0]
		var dd := Vector3(e0.x - pts[i1].x, 0, e0.z - pts[i1].z)
		if dd.length() < 0.02:
			continue
		var t := dd.normalized()
		var tn := Vector3(pts[1].x - pts[0].x, 0, pts[1].z - pts[0].z).normalized() if end == 0 else Vector3(pts[i0].x - pts[i1].x, 0, pts[i0].z - pts[i1].z).normalized()
		var n := Vector3(-tn.z, 0, tn.x)
		var up := Vector3(0, H, 0)
		top.quad_up(e0 - n * 0.3 + up, e0 + n * w + up, e0 + n * w + t * 1.2, e0 - n * 0.3 + t * 1.2, white)


## The point at arc length `at` along a polyline.
static func _on(pts: PackedVector3Array, at: float) -> Vector3:
	var acc := 0.0
	for k in range(1, pts.size()):
		var l := Vector2(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z).length()
		if acc + l >= at:
			return pts[k - 1].lerp(pts[k], clampf((at - acc) / maxf(l, 1e-6), 0.0, 1.0))
		acc += l
	return pts[pts.size() - 1]


## Construction hoarding: steel posts every 2.4 m with green shade net or painted corrugated sheet, 2.3 m high.
static func _hoarding(s: Geo.Sink, q: Dictionary, kind: String, pts: PackedVector3Array, v: float) -> void:
	var sheet := kind == "site_sheet"
	var col: Color = Color("#2f6b3a") if not sheet else _pick([Color("#2e5f8a"), Color("#4c7a4e"), Color("#cfd2cc"), Color("#2e5f8a")], v)
	var panels := _quads(q, "fence_sheet" if sheet else "fence_net")
	var acc := 0.0
	for k in range(1, pts.size()):
		var a := pts[k - 1]
		var b := pts[k]
		_panel(panels, a + Vector3(0, -0.1, 0), b + Vector3(0, -0.1, 0), 0.0, 2.4, acc, col)
		acc += Vector2(b.x - a.x, b.z - a.z).length()
	for e: Array in _every(pts, 2.4):
		var p: Vector3 = e[0]
		s.box("metal", Color("#4d4a44"), p + Vector3(0, 1.15, 0), Vector3(0.06, 2.5, 0.06))


# ------------------------------------------------------------------ props


## One prop of kind `k` at the local frame (faces -Z, origin on the ground), `v` 0..1 its draw.
static func prop(s: Geo.Sink, q: Dictionary, k: String, v: float) -> void:
	match k:
		"gate":
			_gate(s, q, v, 5.2, true)
		"gate_light":
			_gate(s, q, v, 4.4, false)
		"guard_hut":
			_hut(s, Color("#ded6c2") if v < 0.5 else Color("#c9d3d6"), 1.7, 2.4, v)
		"booth":
			_hut(s, Color("#2f5f9e"), 1.25, 2.2, v)
		"stand_sign":
			s.rod("metal", Color("#575a5c"), Vector3.ZERO, Vector3(0, 2.5, 0), 0.04, 8)
			# painted face to the road, a bare galvanised back (P2-308 judge review 2 v31: a blank yellow back at 3 m)
			s.box("paint", Color("#f2c230"), Vector3(0, 2.2, -0.02), Vector3(1.0, 0.55, 0.01))
			s.box("metal", Color("#8d8f8c"), Vector3(0, 2.2, 0.005), Vector3(0.98, 0.53, 0.04))
			s.box("paint", Color("#1c1c1e"), Vector3(0, 2.2, -0.03), Vector3(0.86, 0.14, 0.01))
		"barricade":
			_barricade(s, v)
		"bench", "cart_icecream", "cart_tea", "balloon_seller", "sign_green", "lamp_lantern":
			Dress.prop(s, k, v)
		"work_sign":
			for a in [0.0, 2.1, 4.2]:
				s.rod("metal", Color("#3a3a3a"), Vector3.ZERO + Vector3(sin(a) * 0.35, 0, cos(a) * 0.35), Vector3(0, 1.1, 0), 0.02, 6)
			s.ext("paint", Color("#e86a12"), PackedVector2Array([Vector2(-0.45, 0.85), Vector2(0.45, 0.85), Vector2(0, 1.6)]), 0.04, Transform3D(Basis.IDENTITY, Vector3(0, 0, -0.02)))
		"earth_heap":
			s.dome("matte", Color("#7d6448"), Vector3.ZERO, 1.5, 0.75, 10)
			s.dome("matte", Color("#8a7052"), Vector3(0.9, 0, 0.5), 0.8, 0.45, 8)
		"pipes":
			for k2 in 3:
				var y := 0.45 if k2 < 2 else 1.22
				var x := (float(k2) - 0.5) * 0.95 if k2 < 2 else 0.0
				s.put("matte", Geo.unit_cyl(12), Transform3D(Basis(Vector3.BACK, PI * 0.5) * Basis.from_scale(Vector3(0.45, 2.4, 0.45)), Vector3(x, y, 0)).rotated(Vector3.UP, PI * 0.5), Color("#a6a29a"))
		"trench":
			s.box("matte", Color("#2a2219"), Vector3(0, 0.01, 0), Vector3(6.0, 0.03, 0.8))
			s.box("matte", Color("#7d6448"), Vector3(0, 0.12, 0.62), Vector3(6.2, 0.26, 0.45))
			s.box("matte", Color("#7d6448"), Vector3(0, 0.1, -0.6), Vector3(6.2, 0.2, 0.35))
		"sand_heap":
			s.dome("matte", Color("#c9a77c"), Vector3.ZERO, 1.7, 1.0, 10)
		"bricks":
			for k2 in 3:
				s.box("matte", Kit.BRICK, Vector3((float(k2) - 1.0) * 1.15, 0.35, 0), Vector3(1.0, 0.7 - float(k2 % 2) * 0.2, 0.9))
		"rebar":
			for k2 in 9:
				var x := (float(k2) - 4.0) * 0.07
				s.rod("metal", Color("#5a3a26"), Vector3(x, 0.06 + float(k2 % 3) * 0.05, -3.0), Vector3(x, 0.06 + float(k2 % 3) * 0.05, 3.0), 0.016, 6)
		"mixer":
			s.box("metal", Color("#3a3a3a"), Vector3(0, 0.45, 0), Vector3(0.9, 0.1, 1.6))
			s.put("paint", Geo.unit_cyl(12, 0.6), Transform3D(Basis(Vector3.RIGHT, 1.0) * Basis.from_scale(Vector3(0.55, 1.1, 0.55)), Vector3(0, 1.05, -0.1)), Color("#e8a21a"))
			for x in [-0.5, 0.5]:
				_wheel(s, Vector3(x, 0.3, 0.55), 0.3, 0.12)
		"site_hut":
			s.box("matte", Color("#2e5f8a"), Vector3(0, 1.2, 0), Vector3(3.6, 2.4, 2.6))
			s.box("matte", Color("#8b8f92"), Vector3(0, 2.45, 0), Vector3(3.9, 0.08, 2.9))
			s.box("matte", Color("#1f3d5c"), Vector3(0.9, 1.0, -1.31), Vector3(0.9, 2.0, 0.03))
		"cement_bags":
			for k2 in 6:
				s.box("matte", Color("#d9d6cc"), Vector3((float(k2 % 3) - 1.0) * 0.75, 0.13 + float(k2 / 3) * 0.24, 0), Vector3(0.72, 0.22, 0.48))
		"pit":
			s.box("matte", Color("#2a2219"), Vector3(0, 0.01, 0), Vector3(4.0, 0.03, 3.0))
			for side in [-1.0, 1.0]:
				s.box("matte", Color("#7d6448"), Vector3(side * 2.3, 0.15, 0), Vector3(0.6, 0.3, 3.4))
		"site_gate":
			var sheet := _quads(q, "fence_sheet")
			_panel(sheet, Vector3(-3.0, 0, 0), Vector3(0, 0, 0), 0.0, 2.4, 0.0, Color("#2e5f8a"))
			_panel(sheet, Vector3(0.0, 0, 0), Vector3(2.4, 0, -1.6), 0.0, 2.4, 3.0, Color("#2e5f8a"))
		"island":
			# a kerbed island in a car park band (P2-038): a kerb ring round an earth bed and a tree
			var hl := 2.1
			var hw := 0.95
			s.box("matte", Color("#6e5a44"), Vector3(0, 0.08, 0), Vector3(hw * 2.0 - 0.3, 0.16, hl * 2.0 - 0.3), 0.0, true)
			# kerb ring: long sides whole, short ends fit between them (no shared corner faces, P2-076)
			for side in [-1.0, 1.0]:
				s.box("matte", Kit.KERB, Vector3(side * (hw - 0.1), 0.05, 0), Vector3(0.2, 0.34, hl * 2.0), 0.0, true)
				s.box("matte", Kit.KERB, Vector3(0, 0.05 + Layers.STEP, side * (hl - 0.1)), Vector3(hw * 2.0 - 0.4, 0.34, 0.2), 0.0, true)
			var tr := RandomNumberGenerator.new()
			tr.seed = int(v * 100000.0) + 7
			Kit.tree(s, tr, 0.95)
		"bins":
			# two municipal wheeled bins (green and blue) at a back wall, a bag on the ground
			for k2 in 2:
				var bc := Color("#2f6b3a") if k2 == 0 else Color("#2e5f8a")
				s.box("paint", bc, Vector3((float(k2) - 0.5) * 0.85, 0.5, 0), Vector3(0.7, 1.0, 0.75))
				s.box("paint", bc.darkened(0.25), Vector3((float(k2) - 0.5) * 0.85, 1.03, 0.05), Vector3(0.74, 0.06, 0.82))
			s.ball("matte", Color("#3a3a3a"), Vector3(0.2, 0.18, -0.55), Vector3(0.3, 0.2, 0.25), 8)
		"generator":
			# a diesel generator set in its grey canopy, an exhaust pipe up the wall
			s.box("paint", Color("#7d8288"), Vector3(0, 0.75, 0), Vector3(2.2, 1.4, 1.1))
			s.box("metal", Color("#3a3a3a"), Vector3(0, 0.05, 0), Vector3(2.3, 0.1, 1.2))
			s.box("matte", Color("#2a2a2a"), Vector3(-0.6, 0.85, -0.56), Vector3(0.7, 0.5, 0.02))
			s.rod("metal", Color("#3f3a34"), Vector3(0.8, 1.45, 0.3), Vector3(0.8, 3.2, 0.62), 0.06, 8)
		"fuel_canopy":
			_fuel(s, v)
		"fuel_kiosk":
			var br: Array = _pick(FUEL_BRANDS, v)
			s.box("matte", Color("#ecebe6"), Vector3(0, 1.6, 0), Vector3(4.4, 3.2, 3.0))
			s.box("glass", Kit.GLASS, Vector3(0, 1.3, -1.51), Vector3(3.2, 1.8, 0.03))
			s.box("paint", br[0], Vector3(0, 2.9, -1.52), Vector3(4.4, 0.45, 0.04))


## A compound gate: two pillars and two iron leaves (one ajar). `masonry` false: two posts and no leaves.
static func _gate(s: Geo.Sink, q: Dictionary, v: float, width: float, masonry: bool) -> void:
	var paint: Color = _pick(WALL_PAINTS, v)
	var iron: Color = _pick(GRILLE_PAINTS, fmod(v * 7.3, 1.0))
	var hw := width * 0.5
	for side in [-1.0, 1.0]:
		if masonry:
			s.box("matte", paint, Vector3(side * (hw + 0.25), 1.05, 0), Vector3(0.5, 2.1, 0.5))
			s.box("matte", paint.lightened(0.12), Vector3(side * (hw + 0.25), 2.16, 0), Vector3(0.62, 0.12, 0.62))
		else:
			s.box("metal", iron, Vector3(side * (hw + 0.05), 0.75, 0), Vector3(0.1, 1.5, 0.1))
	if not masonry:
		return
	var bars := _quads(q, "fence_bars")
	var lw := hw - 0.05
	# left leaf closed, right leaf swung open into the compound
	var a := Vector3(-hw, 0.05, 0)
	var b := Vector3(-hw + lw, 0.05, 0)
	_panel(bars, a, b, 0.0, 1.8, 0.0, iron)
	s.box("metal", iron, (a + b) * 0.5 + Vector3(0, 1.82, 0), Vector3(lw, 0.06, 0.05))
	s.box("metal", iron, (a + b) * 0.5 + Vector3(0, 0.08, 0), Vector3(lw, 0.06, 0.05))
	var ang := 0.6 + v * 0.6
	var c := Vector3(hw, 0.05, 0)
	var d := c + Vector3(-cos(ang), 0, sin(ang)) * lw
	_panel(bars, d, c, 0.0, 1.8, 0.0, iron)
	s.box("metal", iron, (c + d) * 0.5 + Vector3(0, 1.82, 0), Vector3(lw, 0.06, 0.05), ang)


## A small hut or booth: walls, a glass band, a flat roof with an overhang, a door on the front.
static func _hut(s: Geo.Sink, col: Color, w: float, h: float, v: float) -> void:
	s.box("matte", col, Vector3(0, h * 0.5, 0), Vector3(w, h, w))
	s.box("matte", Color("#f0eee8"), Vector3(0, h * 0.5 + 0.1, 0), Vector3(w + 0.02, 0.12, w + 0.02))
	s.box("glass", Kit.GLASS, Vector3(0, h * 0.62, -w * 0.5 - 0.01), Vector3(w * 0.8, h * 0.28, 0.03))
	s.box("glass", Kit.GLASS, Vector3(w * 0.5 + 0.01, h * 0.62, 0), Vector3(0.03, h * 0.28, w * 0.6))
	s.box("matte", Color("#8b8f92"), Vector3(0, h + 0.05, 0), Vector3(w + 0.4, 0.1, w + 0.4))
	s.box("paint", col.darkened(0.3), Vector3(-w * 0.18, h * 0.35, -w * 0.5 - 0.01), Vector3(w * 0.38, h * 0.7, 0.03))
	if v > 0.6:
		s.box("metal", Color("#c9c7c1"), Vector3(0, h + 0.3, w * 0.25), Vector3(0.7, 0.35, 0.45))


## A water-filled plastic barrier (red or white, alternating) or a yellow and black steel police barricade.
static func _barricade(s: Geo.Sink, v: float) -> void:
	if v < 0.55:
		var col := Color("#c62828") if v < 0.28 else Color("#eeeeea")
		s.ext("paint", col, PackedVector2Array([Vector2(-0.24, 0), Vector2(0.24, 0), Vector2(0.1, 0.35), Vector2(0.08, 0.8), Vector2(-0.08, 0.8), Vector2(-0.1, 0.35)]), 1.5, Transform3D(Basis(Vector3.UP, PI * 0.5), Vector3(-0.75, 0, 0)))
	else:
		for x in [-0.9, 0.9]:
			s.box("metal", Color("#2a2a2a"), Vector3(x, 0.55, 0), Vector3(0.06, 1.1, 0.06))
			s.box("metal", Color("#2a2a2a"), Vector3(x, 0.03, 0), Vector3(0.08, 0.06, 0.6))
		for k in 5:
			s.box("paint", Color("#f2c230") if k % 2 == 0 else Color("#1c1c1e"), Vector3(-0.72 + float(k) * 0.36, 0.8, 0), Vector3(0.36, 0.42, 0.04))
		s.box("metal", Color("#2a2a2a"), Vector3(0, 1.05, 0), Vector3(1.86, 0.05, 0.05))


## A petrol pump canopy (15 x 9 m, 5 m up) on four columns, with the brand bands and two dispenser islands under it.
static func _fuel(s: Geo.Sink, v: float) -> void:
	var br: Array = _pick(FUEL_BRANDS, v)
	for x in [-5.0, 5.0]:
		for z in [-2.4, 2.4]:
			s.box("matte", Color("#ecebe6"), Vector3(x, 2.5, z), Vector3(0.45, 5.0, 0.45))
	s.box("matte", Color("#f2f1ec"), Vector3(0, 5.3, 0), Vector3(15.0, 0.6, 9.0))
	s.box("paint", br[0], Vector3(0, 5.15, 0), Vector3(15.06, 0.3, 9.06))
	s.box("paint", br[1], Vector3(0, 5.48, 0), Vector3(15.06, 0.16, 9.06))
	s.box("glow", Color("#fffaf0"), Vector3(0, 4.98, 0), Vector3(13.0, 0.03, 7.0))
	for z in [-2.4, 2.4]:
		s.box("matte", Color("#b8b5ad"), Vector3(0, 0.08, z), Vector3(5.0, 0.16, 1.0))
		for x in [-1.3, 1.3]:
			s.box("paint", Color("#f4f3ee"), Vector3(x, 0.95, z), Vector3(0.9, 1.6, 0.5))
			s.box("paint", br[0], Vector3(x, 1.55, z), Vector3(0.92, 0.25, 0.52))
			s.box("glass", Kit.GLASS, Vector3(x, 1.2, z - 0.26), Vector3(0.5, 0.25, 0.02))


static func _wheel(s: Geo.Sink, c: Vector3, r: float, w: float) -> void:
	var b := Basis(Vector3.BACK, PI * 0.5)
	s.put("satin", Geo.unit_cyl(WHEEL_SEG), Transform3D(b * Basis.from_scale(Vector3(r, w, r)), c), Color("#1b1b1b"))
	s.put("metal", Geo.unit_cyl(8), Transform3D(b * Basis.from_scale(Vector3(r * 0.55, w + 0.02, r * 0.55)), c), Color("#8e9396"))


# ------------------------------------------------------------------ parked vehicles


## The parked vehicle kinds and how many paint variants each has.
const VEHICLES := {"hatch": 11, "sedan": 11, "suv": 11, "taxi": 1, "van": 3, "auto": 2, "erick": 4, "scooter": 7, "moto": 5, "scrap": 3,
	"cycle_rick": 3, "police_van": 1}


## The parked vehicle of a kind and paint variant into a sink (faces -Z, origin on the ground at its middle).
static func vehicle(s: Geo.Sink, kind: String, variant: int) -> void:
	match kind:
		"hatch", "sedan", "suv":
			var col: Color = CAR_PAINTS[variant % CAR_PAINTS.size()]
			Kit.car(s, col, kind, false)
			var hl := (4.2 if kind == "hatch" else 4.6) * 0.5
			var r := 0.36 if kind == "suv" else 0.32
			for zf in [-1.0, 1.0]:
				for xs in [-1.0, 1.0]:
					_wheel(s, Vector3(xs * 0.81, r, zf * (hl - 0.82)), r, 0.2)
			_plates(s, hl, Color("#f4f3ee"))
		"taxi":
			Kit.car(s, Color("#f1f0eb"), "sedan", false)
			for zf in [-1.0, 1.0]:
				for xs in [-1.0, 1.0]:
					_wheel(s, Vector3(xs * 0.81, 0.32, zf * (2.3 - 0.82)), 0.32, 0.2)
			_plates(s, 2.3, Color("#f2c230"))
		"van":
			var col: Color = [Color("#f1f0eb"), Color("#c3c6c8"), Color("#9a2a22")][variant % 3]
			s.box("paint", col, Vector3(0, 1.08, 0.1), Vector3(1.48, 1.45, 3.5))
			s.box("paint", col, Vector3(0, 0.62, -1.62), Vector3(1.46, 0.55, 0.45))
			s.box("glass", Kit.GLASS, Vector3(0, 1.38, -1.66), Vector3(1.32, 0.62, 0.1))
			s.box("glass", Kit.GLASS, Vector3(0, 1.42, 0.1), Vector3(1.5, 0.48, 2.8))
			for zf in [-1.15, 1.25]:
				for xs in [-1.0, 1.0]:
					_wheel(s, Vector3(xs * 0.66, 0.3, zf), 0.3, 0.18)
			_plates(s, 1.88, Color("#f4f3ee"))
		"auto":
			Kit.auto_rickshaw(s, false)
			_wheel(s, Vector3(0, 0.23, -1.05), 0.23, 0.14)
			for xs in [-1.0, 1.0]:
				_wheel(s, Vector3(xs * 0.64, 0.23, 0.85), 0.23, 0.14)
		"erick", "cycle_rick", "police_van":
			Standins.build(s, kind, variant)
		"scooter":
			s.push(Transform3D(Basis(Vector3.BACK, 0.09), Vector3.ZERO))
			Kit.scooter(s, SCOOTER_PAINTS[variant % SCOOTER_PAINTS.size()], false)
			_wheel(s, Vector3(0, 0.25, -0.6), 0.25, 0.1)
			_wheel(s, Vector3(0, 0.25, 0.6), 0.25, 0.1)
			s.pop()
		"moto":
			_moto(s, SCOOTER_PAINTS[(variant * 3) % SCOOTER_PAINTS.size()])
		"scrap":
			# an abandoned car: dull dusty paint, sitting low on flat tyres, a little askew, no plates
			var dust: Color = [Color("#8c8378"), Color("#6f6a62"), Color("#7d5e4c")][variant % 3]
			s.push(Transform3D(Basis(Vector3.BACK, 0.03) * Basis(Vector3.RIGHT, 0.02), Vector3(0, -0.09, 0)))
			Kit.car(s, dust, "hatch", false)
			s.pop()
			for zf in [-1.0, 1.0]:
				for xs in [-1.0, 1.0]:
					s.put("satin", Geo.unit_cyl(WHEEL_SEG), Transform3D(Basis(Vector3.BACK, PI * 0.5) * Basis.from_scale(Vector3(0.2, 0.22, 0.3)), Vector3(xs * 0.8, 0.2, zf * (2.1 - 0.82))), Color("#1b1b1b"))


static func _plates(s: Geo.Sink, hl: float, col: Color) -> void:
	s.box("paint", col, Vector3(0, 0.52, -hl - 0.07), Vector3(0.52, 0.12, 0.02))
	s.box("paint", col, Vector3(0, 0.62, hl + 0.07), Vector3(0.52, 0.12, 0.02))


## A commuter motorbike on its side stand: tank, seat, engine, two spoked-size wheels.
static func _moto(s: Geo.Sink, col: Color) -> void:
	s.push(Transform3D(Basis(Vector3.BACK, 0.1), Vector3.ZERO))
	_wheel(s, Vector3(0, 0.3, -0.68), 0.3, 0.09)
	_wheel(s, Vector3(0, 0.3, 0.66), 0.3, 0.1)
	s.box("metal", Color("#3a3a3a"), Vector3(0, 0.42, 0.0), Vector3(0.28, 0.32, 0.45))
	s.ball("paint", col, Vector3(0, 0.82, -0.18), Vector3(0.17, 0.12, 0.3), 8)
	s.box("satin", Color("#1c1c1e"), Vector3(0, 0.84, 0.32), Vector3(0.24, 0.08, 0.6))
	s.rod("metal", Color("#2a2a2a"), Vector3(0, 0.35, -0.66), Vector3(0, 0.95, -0.45), 0.03, 6)
	s.rod("metal", Color("#2a2a2a"), Vector3(-0.34, 1.0, -0.45), Vector3(0.34, 1.0, -0.45), 0.015, 6)
	s.rod("metal", Color("#9a9a9a"), Vector3(0.14, 0.3, 0.1), Vector3(0.14, 0.38, 0.75), 0.04, 6)
	s.box("paint", col, Vector3(0, 0.62, 0.62), Vector3(0.2, 0.08, 0.5))
	s.pop()

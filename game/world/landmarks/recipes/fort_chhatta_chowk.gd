## Chhatta Chowk, the covered bazaar inside the Lahori Gate (P2-364), from the dated photos (harness/design/reference/
## reality/lm_fort_chhatta_chowk, 2025): a vaulted street running on from the gate's passage, two tiers of arches down
## each side, the lower ones small shops (souvenirs, cloth, crafts) and the upper ones a gallery, the inside in white
## lime with red painted frames and a red dado, a pointed vault with ribs over it. Outside, red sandstone walls with a
## parapet and merlons, the street's mouth a tall pointed arch at each end. The player walks through it.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const F := preload("res://world/landmarks/recipes/red_fort_facade.gd")

## (round 1: #8e2d24 read as a bright paint stripe in the lime; the photos' frames are a dull oxide red)
const FRAME := Color("#6e2a22")
const SHOP := Color("#3b302a")
const STREET_W := 7.0
const H := 10.0
const GOODS := [Color("#b8322a"), Color("#d9a425"), Color("#2f6a8f"), Color("#7a2f6b"), Color("#e0d3b8"), Color("#3f7a45"), Color("#c46a2b")]


## Builds the bazaar on footprint `b`; `axis_deg` the compass bearing of its street (west to east from the gate: 90).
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
	var thru := u if absf(u.dot(want)) >= absf(v.dot(want)) else v
	if thru.dot(want) < 0.0:
		thru = -thru
	var across := Vector2(-thru.y, thru.x)
	var length := float(r.lu) if thru == u else float(r.lv)
	var width := float(r.lv) if thru == u else float(r.lu)
	var c: Vector2 = r.c
	var y := float(b.base) + 0.1
	var top := y + H
	# a frame on the street's axis: x across it (0 its middle), z along it from the west mouth (0) to the east (length)
	var basis := Basis(Vector3.UP, atan2(-across.y, across.x))
	if (basis * Vector3(0, 0, 1)).dot(Vector3(thru.x, 0, thru.y)) < 0.0:
		across = -across
		basis = Basis(Vector3.UP, atan2(-across.y, across.x))
	var start := c - thru * length * 0.5
	m.push(Transform3D(basis, Vector3(start.x, 0, start.y)))
	var hw := width * 0.5
	var sw := STREET_W * 0.5
	if m.collide:
		for sx: float in [-1.0, 1.0]:
			m.solid(Vector3(sx * (sw + (hw - sw) * 0.5), y + H * 0.5, length * 0.5), Vector3(hw - sw, H + 1.0, length))
		m.solid(Vector3(0, top - 0.4, length * 0.5), Vector3(STREET_W, 0.8, length))
	m.use(m.part, "matte")
	if lod >= 2:
		for sx: float in [-1.0, 1.0]:
			var x0 := sx * sw
			var x1 := sx * hw
			m.prism(PackedVector2Array([Vector2(minf(x0, x1), 0), Vector2(maxf(x0, x1), 0), Vector2(maxf(x0, x1), length), Vector2(minf(x0, x1), length)]), y, top, F.RED, F.RED_LIGHT, false)
		m.pop()
		return {}
	# the outer walls: the two long sides plain red stone with blind arches, the two ends with the street's mouth
	for sx: float in [-1.0, 1.0]:
		var a := Vector3(sx * hw, y, 0)
		var bb := Vector3(sx * hw, y, length)
		F._quad(m, a, bb, bb + Vector3(0, H, 0), a + Vector3(0, H, 0), F.RED, Vector3(sx, 0, 0))
	var mouth := F.pointed(STREET_W - 0.4, H * 0.55, H * 0.32, 4 if lod == 0 else 3)
	for end: float in [0.0, length]:
		var outline := PackedVector2Array([Vector2(-hw, 0)])
		outline.append_array(mouth)
		outline.append_array([Vector2(hw, 0), Vector2(hw, H), Vector2(-hw, H)])
		var t := Transform3D(Basis.IDENTITY, Vector3(0, y, end)) if end == 0.0 else Transform3D(Basis(Vector3.UP, PI), Vector3(0, y, end))
		m.push(t)
		m.face(outline, F.RED)
		if lod == 0:
			F.arch_band(m, 0.0, 0.0, _head(mouth, H * 0.55), _head(F.pointed(STREET_W + 0.6, H * 0.55, H * 0.32 + 0.5, 4), H * 0.55), 0.05, F.RED_LIGHT)
		m.pop()
	# the roof and its parapet with merlons
	m.cap(PackedVector2Array([Vector2(-hw, 0), Vector2(hw, 0), Vector2(hw, length), Vector2(-hw, length)]), top, F.RED_LIGHT)
	var roof_sides := F.sides(PackedVector2Array([Vector2(-hw, 0), Vector2(hw, 0), Vector2(hw, length), Vector2(-hw, length)]))
	F.parapet(m, roof_sides, top, 0.9, 0.4, F.RED)
	for s: Dictionary in roof_sides:
		var o: Vector2 = s.o
		var a2: Vector2 = s.a - o * 0.2
		var b2: Vector2 = s.b - o * 0.2
		Parts.merlons(m, Vector3(a2.x, top + 0.9, a2.y), Vector3(b2.x, top + 0.9, b2.y), Vector3(o.x, 0, o.y), 0.7, 0.8, 0.3, lod, F.RED)
	# inside: the street's walls in two tiers of arches, white lime with red frames, and the vault
	m.use(m.part, "plaster")
	var bays := maxi(2, int(round(length / 4.2)))
	var bl := length / float(bays)
	for sx: float in [-1.0, 1.0]:
		# a frame on each inner wall: x along the street, -z into the street
		var wt := Transform3D(Basis(Vector3.UP, -PI * 0.5 * sx), Vector3(sx * sw, y, 0 if sx < 0.0 else length))
		if sx > 0.0:
			wt = Transform3D(Basis(Vector3.UP, PI * 0.5), Vector3(sx * sw, y, length))
		else:
			wt = Transform3D(Basis(Vector3.UP, -PI * 0.5), Vector3(sx * sw, y, 0))
		m.push(wt)
		for i in bays:
			m.push(Transform3D(Basis.IDENTITY, Vector3(bl * i, 0, 0)))
			# the shop: a doorway with its goods; the gallery over it
			var shop := Parts.round_arch(minf(bl * 0.7, 2.8), 2.2, 6) if lod == 0 else Parts.round_arch(minf(bl * 0.7, 2.8), 2.2, 3)
			F.panel(m, bl, 4.2, shop, 0.35, 2.6, F.LIME, F.LIME_DIRTY, SHOP, lod)
			var gal := F.cusped(minf(bl * 0.6, 2.4), 1.6, 1.1, 5, 0.12) if lod == 0 else F.pointed(minf(bl * 0.6, 2.4), 1.6, 1.0, 3)
			m.push(Transform3D(Basis.IDENTITY, Vector3(0, 4.2, 0)))
			F.panel(m, bl, H * 0.62 - 4.2, gal, 0.9, 1.2, F.LIME, F.LIME_DIRTY, F.SHADOW, lod)
			m.pop()
			if lod == 0:
				# the red dado and the red frame round the shop, and the goods in it
				m.box(Vector3(bl * 0.5, 0.2, -0.04), Vector3(bl, 0.4, 0.08), FRAME, 0.0, false, false)
				F.arch_band(m, bl * 0.5, 0.35, _head(shop, 2.2), _head(Parts.round_arch(minf(bl * 0.7, 2.8) + 0.4, 2.2, 6), 2.2), 0.03, FRAME)
				_goods(m, bl * 0.5, 0.35, minf(bl * 0.7, 2.8), i + (0 if sx < 0.0 else 7))
			m.pop()
		m.pop()
	# the vault: a pointed barrel over the street from the walls' top, with a red rib at every bay
	var spring := H * 0.62
	var head := F.pointed(STREET_W, 0.0, STREET_W * 0.42, 5 if lod == 0 else 3)
	for k in head.size() - 1:
		var a := head[k]
		var b2 := head[k + 1]
		if a.y < 0.001 and b2.y < 0.001:
			continue
		F._quad(m, Vector3(a.x, y + spring + a.y, 0), Vector3(b2.x, y + spring + b2.y, 0), Vector3(b2.x, y + spring + b2.y, length), Vector3(a.x, y + spring + a.y, length), F.LIME, Vector3(-(a + b2).x, -1.0, 0))
	if lod == 0:
		for i in bays + 1:
			for k in head.size() - 1:
				var a := head[k]
				var b2 := head[k + 1]
				if a.y < 0.001 and b2.y < 0.001:
					continue
				var z := bl * i
				var dn := Vector3(0, -0.12, 0)
				F._quad(m, Vector3(a.x * 0.97, y + spring + a.y * 0.97, z - 0.2) + dn, Vector3(b2.x * 0.97, y + spring + b2.y * 0.97, z - 0.2) + dn, Vector3(b2.x * 0.97, y + spring + b2.y * 0.97, z + 0.2) + dn, Vector3(a.x * 0.97, y + spring + a.y * 0.97, z + 0.2) + dn, FRAME, Vector3(-(a + b2).x, -1.0, 0))
	# the street's floor
	m.use(m.part, "matte")
	m.cap(PackedVector2Array([Vector2(-sw, 0), Vector2(sw, 0), Vector2(sw, length), Vector2(-sw, length)]), y + 0.02, F.RED_LIGHT.darkened(0.12))
	m.pop()
	return {}


## The goods of a shop in its doorway (frame: the doorway's middle at x, its sill at y): a low wooden counter with
## folded cloth in stacks (each piece its own colour and a little askew), and stoles hung in folds under the arch, as
## the 2025 photos show the souvenir and textile shops. `seed` picks the colours.
static func _goods(m: KitMesh, x: float, y: float, w: float, seed: int) -> void:
	var keep := m.mat
	m.use(m.part, "satin")
	m.box(Vector3(x, y + 0.4, 0.5), Vector3(w * 0.8, 0.8, 0.5), Color("#5a4636"), 0.0, false, false)
	# (round 1: coloured boxes read as toys) stacks of folded cloth, 5 to 7 thin pieces each
	for k in 3:
		var gx := x - w * 0.26 + w * 0.26 * k
		var n := 5 + (seed + k) % 3
		for j in n:
			var col: Color = GOODS[(seed * 3 + k * 2 + j) % GOODS.size()]
			var tw := 0.42 - 0.02 * (j % 2)
			m.box(Vector3(gx + 0.015 * ((j * 7 + seed) % 3 - 1), y + 0.83 + 0.055 * j, 0.52), Vector3(tw, 0.05, 0.32), col.darkened(0.05 * (j % 2)), 0.03 * ((j + k) % 3 - 1), false, false)
	# stoles hung from a rod under the arch: each two panels folded a little out of the plane
	m.use(m.part, "metal")
	m.box(Vector3(x, y + 2.12, 0.25), Vector3(w * 0.8, 0.03, 0.03), Color("#3a3632"), 0.0, false, false)
	m.use(m.part, "satin")
	for k in 6:
		var col: Color = GOODS[(seed * 5 + k + 2) % GOODS.size()]
		var gx := x - w * 0.34 + w * 0.136 * k
		var hh := 0.8 + 0.12 * ((seed + k) % 3)
		var fold := 0.05 + 0.03 * (k % 2)
		F._quad(m, Vector3(gx - 0.1, y + 2.1, 0.25), Vector3(gx, y + 2.1, 0.25 - fold), Vector3(gx, y + 2.1 - hh, 0.25 - fold), Vector3(gx - 0.1, y + 2.1 - hh, 0.25), col)
		F._quad(m, Vector3(gx, y + 2.1, 0.25 - fold), Vector3(gx + 0.1, y + 2.1, 0.25), Vector3(gx + 0.1, y + 2.1 - hh + 0.05, 0.25), Vector3(gx, y + 2.1 - hh, 0.25 - fold), col.darkened(0.12))
	m.use(m.part, keep)


static func _head(shape: PackedVector2Array, spring: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for q in shape:
		if q.y >= spring - 0.01:
			out.append(q)
	return out

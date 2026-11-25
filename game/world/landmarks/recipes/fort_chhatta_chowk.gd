## Chhatta Chowk, the covered bazaar inside the Lahori Gate (P2-364), from the dated photos (harness/design/reference/
## reality/lm_fort_chhatta_chowk, 2025): a vaulted street running on from the gate's passage, two tiers of arches down
## each side, the lower ones small shops (souvenirs, cloth, crafts) and the upper ones a gallery, the inside in white
## lime with red painted frames and a red dado, a pointed vault with ribs over it. Outside, red sandstone walls with a
## parapet and merlons, the street's mouth a tall pointed arch at each end. The player walks through it.
## Round 2 (the critic: "shop stalls are brown boxes with flat cloth strips", "no bags, signs", "night walls are
## overbright cream with nothing lighting them"): each shop a cusped arch over a doorway, the head of the arch a
## carved fan (the scalloped hoods of the 2025 photos) and below it the shop itself: its wooden leaves folded back, a
## pegboard of goods on its back wall, a counter with stock, bags hung along its front, its painted board and a tube
## light; one in six shut behind its wooden doors. At night only the tubes and the bazaar's own light (a faint wash).
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const F := preload("res://world/landmarks/recipes/red_fort_facade.gd")
const Fit := preload("res://world/landmarks/recipes/red_fort_fittings.gd")

## (round 1: #8e2d24 read as a bright paint stripe in the lime; the photos' frames are a dull oxide red)
const FRAME := Color("#6e2a22")
const SHOP := Color("#3b302a")
## (round 2, the critic: "the vault reads sunlit") The lime of the gallery tier and the vault in the shade of the
## covered street: the sky reaches them only through its mouths (the 2025 photos: the vault a grey white, darker than
## the walls at the shops), so their tone carries that shade, by day and at night.
const IN_HIGH := Color("#bdb5a5")
const IN_VAULT := Color("#9c968b")
## Shop boards: painted fields and their lettering.
const BOARDS := [[Color("#b0261f"), Color("#f3e7c8")], [Color("#e3b62c"), Color("#2a2320")], [Color("#1f4f8a"), Color("#f0ece0")], [Color("#2f6a3a"), Color("#f2e9cf")], [Color("#f0ebe0"), Color("#a3251e")]]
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
			# the shop: a cusped arch over its doorway, the carved fan in the head and the shop behind; the gallery over
			var sw2 := minf(bl * 0.7, 2.8)
			var shop := F.cusped(sw2, 2.4, sw2 * 0.5, 7, sw2 * 0.07, 3) if lod == 0 else Parts.round_arch(sw2, 2.4, 3)
			F.panel(m, bl, 4.2, shop, 0.35, 0.4, F.LIME, F.LIME_DIRTY, Color(0, 0, 0, 0) if lod == 0 else SHOP, lod)
			var gal := F.cusped(minf(bl * 0.6, 2.4), 1.6, 1.1, 5, 0.12) if lod == 0 else F.pointed(minf(bl * 0.6, 2.4), 1.6, 1.0, 3)
			m.push(Transform3D(Basis.IDENTITY, Vector3(0, 4.2, 0)))
			F.panel(m, bl, H * 0.62 - 4.2, gal, 0.9, 1.2, IN_HIGH, IN_HIGH.darkened(0.08), F.SHADOW, lod)
			m.pop()
			if lod == 0:
				# the red dado and the red frame round the shop, and the shop
				m.box(Vector3(bl * 0.5, 0.2, -0.04), Vector3(bl, 0.4, 0.08), FRAME, 0.0, false, false)
				F.arch_band(m, bl * 0.5, 0.35, _head(shop, 2.4), _head(F.pointed(sw2 + 0.4, 2.4, sw2 * 0.5 + 0.25, 5), 2.4), 0.03, FRAME)
				m.push(Transform3D(Basis.IDENTITY, Vector3(bl * 0.5, 0.35, 0)))
				_shop(m, shop, sw2, i * 5 + (0 if sx < 0.0 else 3))
				m.pop()
				m.use(m.part, "plaster")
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
		F._quad(m, Vector3(a.x, y + spring + a.y, 0), Vector3(b2.x, y + spring + b2.y, 0), Vector3(b2.x, y + spring + b2.y, length), Vector3(a.x, y + spring + a.y, length), IN_VAULT, Vector3(-(a + b2).x, -1.0, 0))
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


## A shop in its arch (frame: the doorway's middle at x 0, its floor at y 0, the arch's wall 0.4 m deep, the shop
## behind to 2.6 m): the carved fan in the head of the arch (its flutes radiating from the springing), the shop's room,
## its wooden leaves folded back on the reveals, a pegboard of goods (bags, caps, keyrings, scarves) on its back wall,
## a counter of stock, bags hung on a rod along its front, its board under the fan and a tube light; one in six shut
## behind its wooden doors. `w` the doorway, `seed` varies it. (The 2025 photos, lm_fort_chhatta_chowk 04, 05, 08.)
static func _shop(m: KitMesh, shape: PackedVector2Array, w: float, seed: int) -> void:
	var part := m.part
	var keep := m.mat
	var hw := w * 0.5
	var spring := 2.4
	var wall_d := 0.4
	var deep := 2.6
	# the fan: the head of the arch closed at the springing, a shade under the lime, its flutes and their hub
	var head := PackedVector2Array([Vector2(-hw, spring)])
	for q in shape:
		if q.y > spring + 0.01:
			head.append(q)
	head.append(Vector2(hw, spring))
	m.use(part, "plaster")
	m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, wall_d)))
	m.face(head, F.LIME_DIRTY.darkened(0.06))
	m.pop()
	var apex := 0.0
	for q in head:
		apex = maxf(apex, q.y)
	for k in 7:
		var a := PI * (k + 0.5) / 7.0
		var dir := Vector2(cos(a), sin(a))
		var r := minf(hw * 0.92, apex - spring - 0.06) if absf(dir.x) < 0.5 else hw * 0.9
		var p0 := Vector2(0, spring) + dir * 0.18
		var p1 := Vector2(0, spring) + dir * r
		var nrm := Vector2(-dir.y, dir.x) * 0.035
		F._quad(m, Vector3(p0.x - nrm.x, p0.y - nrm.y, wall_d - Fit.STEP), Vector3(p1.x - nrm.x, p1.y - nrm.y, wall_d - Fit.STEP), Vector3(p1.x + nrm.x, p1.y + nrm.y, wall_d - Fit.STEP), Vector3(p0.x + nrm.x, p0.y + nrm.y, wall_d - Fit.STEP), F.LIME_DIRTY.darkened(0.2), Vector3(0, 0, -1))
	Fit.rect(m, -0.2, spring, 0.2, spring + 0.16, wall_d - Fit.STEP * 2.0, FRAME)
	var board: Array = BOARDS[seed % BOARDS.size()]
	if seed % 6 == 5:
		# shut: two boarded leaves across the doorway and a padlocked hasp
		m.use(part, "wood")
		Fit.rect(m, -hw, 0.0, -0.01, spring, wall_d - Fit.STEP, Fit.WOOD)
		Fit.rect(m, 0.01, 0.0, hw, spring, wall_d - Fit.STEP, Fit.WOOD.darkened(0.08))
		m.use(part, "metal")
		Fit.rect(m, -0.06, 1.05, 0.06, 1.2, wall_d - Fit.STEP * 2.0, Color("#8a7a52"))
		m.use(part, keep)
		return
	# the shop's room: whitewashed, a tiled floor
	m.use(part, "plaster")
	Fit.room(m, -hw - 0.3, hw + 0.3, 0.0, spring, wall_d, deep, F.LIME_DIRTY, Color("#8d8478"), F.LIME_DIRTY.darkened(0.1), F.LIME_DIRTY.darkened(0.05))
	# the leaves folded back against the reveals
	m.use(part, "wood")
	for sx: float in [-1.0, 1.0]:
		var x := sx * (hw - Fit.STEP)
		F._quad(m, Vector3(x, 0.02, 0.02), Vector3(x, 0.02, wall_d - 0.02), Vector3(x, spring - 0.05, wall_d - 0.02), Vector3(x, spring - 0.05, 0.02), Fit.WOOD.lightened(0.05 * sx), Vector3(-sx, 0, 0))
	# the pegboard of goods on the back wall: rows of small things, each its own colour and size
	m.use(part, "satin")
	Fit.rect(m, -hw - 0.1, 0.5, hw + 0.1, 2.25, deep - Fit.STEP, Color("#7d6a55"))
	for row in 4:
		var gy := 0.62 + row * 0.42
		var cols := 5 + (seed + row) % 2
		for k in cols:
			var gx := -hw + (w + 0.0) * (k + 0.5) / float(cols)
			var col: Color = GOODS[(seed * 3 + row * 5 + k * 2) % GOODS.size()]
			var gw := 0.16 + 0.06 * float((seed + k + row) % 3)
			var gh := 0.2 + 0.08 * float((seed * 2 + k) % 3)
			Fit.rect(m, gx - gw * 0.5, gy, gx + gw * 0.5, gy + gh, deep - Fit.STEP * 2.0, col.darkened(0.08 * float(k % 2)))
	# the counter of stock across the front of the shop
	m.box(Vector3(0, 0.42, 0.75), Vector3(w * 0.82, 0.84, 0.5), Color("#6b5340"), 0.0, false, false)
	for k in 4:
		var col: Color = GOODS[(seed + k * 3) % GOODS.size()]
		var bx := -w * 0.32 + w * 0.21 * k
		m.box(Vector3(bx, 0.84 + 0.07 + 0.03 * (k % 2), 0.72), Vector3(0.3, 0.14 + 0.06 * (k % 2), 0.26), col, 0.04 * (k - 1.5), false, false)
	# bags hung on a rod along the front of the shop, under the board
	m.use(part, "metal")
	Fit.rect(m, -hw + 0.1, 1.98, hw - 0.1, 2.0, 0.46, Color("#3a3632"))
	m.use(part, "satin")
	var nb := 4 + seed % 2
	for k in nb:
		var col: Color = GOODS[(seed * 5 + k + 2) % GOODS.size()]
		var bx := -hw + 0.25 + (w - 0.5) * (k + 0.5) / float(nb)
		var bh := 0.3 + 0.06 * float((seed + k) % 3)
		m.box(Vector3(bx, 1.84 - bh * 0.5, 0.52), Vector3(0.26, bh, 0.07), col, 0.0, false, false)
		Fit.rect(m, bx - 0.08, 1.84, bx + 0.08, 1.99, 0.48, col.darkened(0.3))
	# the shop's board under the fan and its tube light
	m.use(part, "paint")
	Fit.rect(m, -hw + 0.05, 2.04, hw - 0.05, 2.36, wall_d - 0.06, board[0])
	Fit.rect(m, -hw * 0.75, 2.22, hw * 0.75, 2.31, wall_d - 0.064, board[1])
	Fit.rect(m, -hw * 0.6, 2.09, hw * (0.2 + 0.1 * float(seed % 4)), 2.15, wall_d - 0.064, board[1])
	m.use(part, "glow")
	F._quad(m, Vector3(-0.6, spring - 0.02, 0.75), Vector3(0.6, spring - 0.02, 0.75), Vector3(0.6, spring - 0.02, 0.8), Vector3(-0.6, spring - 0.02, 0.8), Color("#f4f6ff"), Vector3.DOWN)
	# the tube over the board, seen from the street
	Fit.rect(m, -hw * 0.7, 2.37, hw * 0.7, 2.4, wall_d - 0.068, Color("#eef2ff"))
	m.use(part, keep)


static func _head(shape: PackedVector2Array, spring: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for q in shape:
		if q.y >= spring - 0.01:
			out.append(q)
	return out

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
const STREET_W := 7.0
const H := 10.0
## (P2-428, the critic: "a green board with white bars and no text") The shops' lettered boards: cells of the market
## kit's sign atlas (game/world/kits/textures/market_signs.png, tools/kits/make_signs.mjs GROUPS fascia: 512 by 128 px
## cells, four to a row) whose trades are the Chhatta Chowk's own (the 2025 photos: crafts, stoles, silver, beads) and
## that name no other street: Kalamkari Kothi, Beads and Stones Counter, Oxidised Silver Studio, Bhaav Taav Bazaar,
## Rajasthani Mirror Work, Rainbow Scarves and Stoles. Drawn with the landmark kit's "board" material (fort_board.gdshader).
const BOARD_CELLS := [0, 5, 6, 16, 18, 19]
const SIGN_PX := 2048.0
const CELL := Vector2(512.0, 128.0)
## (P2-428, the critic: "vault is lit sky blue inside a roof") The bazaar's own lamps: a brass lantern hung on a chain
## from the crown of every rib (the 2025 photos 04 and 08: lamps down the vault), drawn lit; the lime round them is lit
## by them and the shop tubes only (material_library.gd FORT_BAZAAR_LAMPLIT, the "bazaar" surface, no floods' wash).
const LANTERN := Color("#6a5432")
## (P2-742) The light of a bay lantern (a warm SpotLight down from it, its reach, half angle and strength at full
## night) and of a shop's tube (a small OmniLight under its ceiling), both out past LAMP_FADE m from the camera. Warm
## white, not amber: amber on the lime turned the night street one warm colour (cast 0.67 against the 0.6 limit).
const BAY_RANGE := 11.0
const BAY_ANGLE := 72.0
const BAY_ENERGY := 5.0
## (falling off as a bare lamp's light does: the floor between the lanterns and the walls far from them dimmer)
const BAY_ATTEN := 1.4
const BAY_COLOR := "#ffe6cc"
const TUBE_RANGE := 3.6
const TUBE_ENERGY := 1.4
const TUBE_COLOR := "#f1efe8"
const LAMP_FADE := 40.0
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
	# inside: the street's walls in two tiers of arches, white lime with red frames, and the vault (P2-428: the "bazaar"
	# lime, lit at night only by its own lamps)
	var lime := "bazaar" if lod == 0 else "plaster"
	m.use(m.part, lime)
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
				m.use(m.part, lime)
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
		# the bay lamps: a lantern on a chain from the crown of every rib but the two at the mouths, drawn in the part
		# "lamp" so the look lights the street from each one (P2-742, the verifier on P2-428: "the floor, the stalls and
		# the doors near black, the lamps light only themselves"): a warm SpotLight down from the lantern over the floor,
		# the shop fronts and the doors (landmarks.gd LIT, stylised_b.gd _floodlight; the recipe's `lamps`)
		var crown := y + spring + STREET_W * 0.42 - 0.12
		var keep_part := m.part
		for i in range(1, bays):
			var z := bl * i
			m.use("lamp", "metal")
			m.rod(Vector3(0, crown, z), Vector3(0, crown - 1.6, z), 0.012, 4, Fit.IRON)
			m.box(Vector3(0, crown - 1.62, z), Vector3(0.34, 0.05, 0.34), LANTERN, 0.0, false, false)
			m.box(Vector3(0, crown - 2.2, z), Vector3(0.3, 0.05, 0.3), LANTERN, 0.0, false, false)
			m.use("lamp", "glow")
			m.box(Vector3(0, crown - 1.91, z), Vector3(0.24, 0.53, 0.24), Color("#ffd9a0"), 0.0, false, false)
			_lamp(m, {"p": m.xf * Vector3(0, crown - 2.0, z), "at": m.xf * Vector3(0, y, z), "range": BAY_RANGE, "angle": BAY_ANGLE, "energy": BAY_ENERGY, "atten": BAY_ATTEN, "color": BAY_COLOR, "fade": LAMP_FADE})
		m.use(keep_part, "matte")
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
	m.use(part, "bazaar")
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
	if seed % 6 == 5:
		# shut: two boarded leaves across the doorway and a padlocked hasp
		m.use(part, "wood")
		Fit.rect(m, -hw, 0.0, -0.01, spring, wall_d - Fit.STEP, Fit.WOOD)
		Fit.rect(m, 0.01, 0.0, hw, spring, wall_d - Fit.STEP, Fit.WOOD.darkened(0.08))
		# (P2-742) the batten over the leaves' meeting edge: the 2 cm gap showed the lit street through a shut shop
		Fit.rect(m, -0.035, 0.0, 0.035, spring, wall_d - Fit.STEP * 2.0, Fit.WOOD.darkened(0.18))
		m.use(part, "metal")
		Fit.rect(m, -0.06, 1.05, 0.06, 1.2, wall_d - Fit.STEP * 3.0, Color("#8a7a52"))
		m.use(part, keep)
		return
	# the shop's room: whitewashed, a tiled floor
	m.use(part, "bazaar")
	Fit.room(m, -hw - 0.3, hw + 0.3, 0.0, spring, wall_d, deep, F.LIME_DIRTY, Color("#8d8478"), F.LIME_DIRTY.darkened(0.1), F.LIME_DIRTY.darkened(0.05))
	# the leaves folded back against the reveals
	m.use(part, "wood")
	for sx: float in [-1.0, 1.0]:
		var x := sx * (hw - Fit.STEP)
		F._quad(m, Vector3(x, 0.02, 0.02), Vector3(x, 0.02, wall_d - 0.02), Vector3(x, spring - 0.05, wall_d - 0.02), Vector3(x, spring - 0.05, 0.02), Fit.WOOD.lightened(0.05 * sx), Vector3(-sx, 0, 0))
	# (P2-428, the critic: "stalls are coloured toy blocks") the goods of the 2025 photos: stoles and scarves hung in
	# rows on the back wall, a rack of postcards and fridge magnets, folded cloth stacked on the counter, bags with
	# their handles and long stoles hung from the rod along the front
	m.use(part, "satin")
	Fit.rect(m, -hw - 0.1, 0.5, hw + 0.1, 2.25, deep - Fit.STEP, Color("#6d5c4a"))
	var split := -hw + w * (0.45 + 0.1 * float(seed % 3))
	# the stoles: each a strip hung from the top rail, two or three bands of colour and a fringe of its own shade
	var ns := maxi(3, int((split + hw) / 0.2))
	for k in ns:
		var x0 := -hw + (split + hw) * float(k) / float(ns) + 0.012
		var x1 := -hw + (split + hw) * float(k + 1) / float(ns) - 0.012
		var top := 2.15 - 0.04 * float((seed + k) % 2)
		var ln := 1.1 + 0.25 * float((seed * 3 + k) % 3)
		var c0: Color = GOODS[(seed * 3 + k * 2) % GOODS.size()]
		var c1: Color = GOODS[(seed + k * 5 + 3) % GOODS.size()]
		var z := deep - Fit.STEP * (2.0 + float(k % 2))
		Fit.rect(m, x0, top - ln * 0.42, x1, top, z, c0)
		Fit.rect(m, x0, top - ln * 0.58, x1, top - ln * 0.42, z, c1)
		Fit.rect(m, x0, top - ln, x1, top - ln * 0.58, z, c0.darkened(0.12))
		Fit.rect(m, x0 + 0.01, top - ln - 0.05, x1 - 0.01, top - ln, z, c1.lightened(0.15))
	# the rack: postcards and magnets in rows, each a pale card with its picture
	var rows := 5
	var cols := maxi(2, int((hw - split) / 0.16))
	for row in rows:
		for k in cols:
			# (P2-742: a grid of one card read as a pasted tile once the night lights showed it) each card hung a little
			# off the row, its own size, its picture its own part of the card
			var j := (seed * 131 + row * 37 + k * 59) % 97
			var cx := split + 0.06 + (hw - split - 0.1) * (float(k) + 0.5) / float(cols) + 0.012 * float(j % 5 - 2)
			var cy := 0.75 + row * 0.28 + 0.01 * float(j % 7 - 3)
			var ch := 0.17 + 0.01 * float(j % 4)
			var cw := 0.05 + 0.006 * float(j % 3)
			var pic: Color = GOODS[(seed * 7 + row * 3 + k) % GOODS.size()]
			Fit.rect(m, cx - cw, cy, cx + cw, cy + ch, deep - Fit.STEP * 2.0, Color("#e9e2d0").darkened(0.03 * float(j % 4)))
			var py := 0.03 + 0.01 * float(j % 5)
			Fit.rect(m, cx - cw + 0.012, cy + py, cx + cw - 0.012, cy + ch - 0.025 - 0.008 * float(j % 3), deep - Fit.STEP * 3.0, pic.lerp(Color("#5b7a96"), 0.1 * float(j % 4)))
	# the counter and the folded cloth stacked on it, a stack every 30 cm, each fold its own colour
	# (P2-742: a shade lighter, the 2025 photos' counters are pale sheesham or draped; at night it read 0.13 luma at 2 m)
	m.box(Vector3(0, 0.42, 0.75), Vector3(w * 0.82, 0.84, 0.5), Color("#7e6450"), 0.0, false, false)
	var nst := maxi(2, int(w * 0.82 / 0.34))
	for k in nst:
		var bx := -w * 0.41 + w * 0.82 * (float(k) + 0.5) / float(nst)
		var folds := 3 + (seed + k) % 4
		for f in folds:
			var col: Color = GOODS[(seed * 2 + k * 3 + f) % GOODS.size()]
			m.box(Vector3(bx + 0.01 * float((f * 7 + k) % 3 - 1), 0.84 + 0.025 + 0.05 * f, 0.72), Vector3(0.28, 0.045, 0.22), col.darkened(0.06 * float(f % 2)), 0.02 * float((f + k) % 3 - 1), false, false)
	# the rod along the front: bags with their handles, and a long stole at each end
	m.use(part, "metal")
	Fit.rect(m, -hw + 0.1, 1.8, hw - 0.1, 1.82, 0.46, Color("#3a3632"))
	m.use(part, "satin")
	var nb := 3 + seed % 2
	for k in nb:
		var col: Color = GOODS[(seed * 5 + k + 2) % GOODS.size()]
		var bx := -hw + 0.55 + (w - 1.1) * (k + 0.5) / float(nb)
		var bh := 0.28 + 0.06 * float((seed + k) % 3)
		var bw := 0.24 + 0.04 * float((seed + k) % 2)
		var top := 1.62
		m.box(Vector3(bx, top - bh * 0.5, 0.52), Vector3(bw, bh, 0.08), col, 0.0, false, false)
		# its flap and its two handles up to the rod
		Fit.rect(m, bx - bw * 0.5, top - 0.09, bx + bw * 0.5, top, 0.476, col.darkened(0.25))
		for hx: float in [-1.0, 1.0]:
			Fit.rect(m, bx + hx * bw * 0.3 - 0.012, top, bx + hx * bw * 0.3 + 0.012, 1.8, 0.5, col.darkened(0.35))
	for sx2: float in [-1.0, 1.0]:
		var col: Color = GOODS[(seed * 3 + int(sx2 + 1.0) * 2 + 1) % GOODS.size()]
		var bx := sx2 * (hw - 0.3)
		Fit.rect(m, bx - 0.1, 0.55, bx + 0.1, 1.8, 0.47, col)
		Fit.rect(m, bx - 0.1, 0.95, bx + 0.1, 1.1, 0.466, col.lightened(0.3))
	# the shop's lettered board under the fan (a cell of the sign atlas, BOARD_CELLS), on a dark frame, and its tube
	var cell: int = BOARD_CELLS[seed % BOARD_CELLS.size()]
	var u0 := float(cell % 4) * CELL.x / SIGN_PX
	var v0 := floorf(float(cell) / 4.0) * CELL.y / SIGN_PX
	var u1 := u0 + CELL.x / SIGN_PX
	var v1 := v0 + CELL.y / SIGN_PX
	var bh2 := minf(0.5, (w - 0.1) * 0.25)
	var bz := wall_d - 0.06
	m.use(part, "paint")
	Fit.rect(m, -hw + 0.02, 2.36 - bh2 - 0.03, hw - 0.02, 2.39, bz, Color("#2b2522"))
	m.use(part, "board")
	var bx0 := -hw + 0.05
	var bx1 := hw - 0.05
	var by0 := 2.36 - bh2
	var by1 := 2.36
	var zz := bz - Fit.STEP
	var white := Color(1, 1, 1)
	# (seen from the street, -z, the frame's +x is on the viewer's left: the print starts there)
	m.quad_uv(Vector3(bx0, by0, zz), Vector3(bx0, by1, zz), Vector3(bx1, by1, zz), Vector3(bx1, by0, zz), Vector2(u1, v1), Vector2(u1, v0), Vector2(u0, v0), Vector2(u0, v1), white, white, white, white)
	# the shop's tube on its ceiling behind the board, and its light: the room, its goods and counter, and a pool out of
	# the doorway onto the street's floor, set a little forward of the tube so the counter's front takes it too (P2-742;
	# the white tube once drawn over the board read as a strip floating over every board by day, fa_chhatta_shop_2m_t11,
	# and went)
	m.use(part, "metal")
	F._quad(m, Vector3(-0.66, spring - 0.005, 0.72), Vector3(0.66, spring - 0.005, 0.72), Vector3(0.66, spring - 0.005, 0.83), Vector3(-0.66, spring - 0.005, 0.83), Color("#c9c6bd"), Vector3.DOWN)
	m.use(part, "glow")
	F._quad(m, Vector3(-0.6, spring - 0.02, 0.75), Vector3(0.6, spring - 0.02, 0.75), Vector3(0.6, spring - 0.02, 0.8), Vector3(-0.6, spring - 0.02, 0.8), Color("#f4f6ff"), Vector3.DOWN)
	_lamp(m, {"p": m.xf * Vector3(0, spring - 0.25, 0.45), "at": m.xf * Vector3(0, 0, 0.45), "range": TUBE_RANGE, "angle": 0.0, "energy": TUBE_ENERGY, "color": TUBE_COLOR, "fade": LAMP_FADE * 0.7, "omni": true})
	m.use(part, keep)


## Notes a light of the bazaar on the kit's meta "lamp_list" ({p, at, range, angle, energy, color, fade, omni} in the
## landmark's frame); red_fort_interior.gd returns them as the recipe's `lamps` of the part "lamp".
static func _lamp(m: KitMesh, l: Dictionary) -> void:
	if not m.has_meta("lamp_list"):
		m.set_meta("lamp_list", [])
	(m.get_meta("lamp_list") as Array).append(l)


static func _head(shape: PackedVector2Array, spring: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for q in shape:
		if q.y >= spring - 0.01:
			out.append(q)
	return out

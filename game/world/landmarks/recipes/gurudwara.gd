## Gurdwara Sis Ganj Sahib on the Chandni Chowk (P2-371, the PD-02 anchor, blueprint pd02 plot S3), built on the footprint
## of the map (OSM way/265824668) as the street sees it. From the dated photos of the PD-02 sheet (harness/design/target/
## PD-02/day_p1 and dusk_p1, 2025-12-01; chandni_chowk_main.md C7 to C11): a cream sandstone front of four storeys with
## rows of arched jaali windows lit warm behind, a deep red band with a scalloped trim and a stone chhajja over the ground
## storey, a brown eave at the roof; on the roof the white kiosks with their gold domes (the big one over the west end
## that the Chowk sees first, with its khanda finial) and the Nishan Sahib in kesari; at the street the ornamental gateway
## with its lit soffit and the small gold domes on its piers, the white marble steps up to it, the shoe counter (joda
## ghar) on one side and the head-cover counter on the other. The sides that face no street are plain party walls.
## The fountain chowk before it (plot K2) is built by gurudwara_fountain.gd in the same kit.
## A place of worship (respect rule, GAME.md): built with care, nothing on it mocks or breaks; quiet ground
## (game/world/systems/quiet_ground.gd); worship flag in the file. A stand-in in the signed stylised look.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const Fill := preload("res://world/landmarks/parts_fill.gd")
const Fountain := preload("res://world/landmarks/recipes/gurudwara_fountain.gd")

## The cream sandstone of the front (dusk_p1: a warm cream ashlar a shade pink), its plinth, the red band, the eaves.
const STONE := Color("#d9c6a6")
const PLINTH := Color("#b9a184")
const RED := Color("#8c3a2c")
const EAVE := Color("#6f4b36")
const TRIM := Color("#e6d7bc")
## The white marble of the kiosks and the steps, the gold of the domes (metal), the kesari of the Nishan Sahib.
const MARBLE := Color("#eee9df")
const GOLD := Color("#c9a24a")
const KESARI := Color("#f08a1c")
const WARM := Color("#6a4a2c")
const WOOD := Color("#5c3b26")
const BLUE := Color("#1f3f7a")
## Heights over the foot (m): the plinth, the red band, the chhajja over the ground storey, the window rows, the roof
## eave, the parapet's top.
const PLINTH_H := 0.6
const BAND_Y := 5.0
const CHHAJJA_Y := 6.0
const ROW_Y := [7.0, 10.6]
const VENT_Y := 14.4
const EAVE_Y := 16.6
const ROOF_Y := 17.0
const PARAPET_Y := 17.8
## The window bays along the front (m) and the gateway's width, height and how far its portal stands proud.
const BAY_M := 3.6
const GATE_W := 7.0
const GATE_H := 9.6
const GATE_OUT := 1.2
## The big kiosk with the gold dome: from the front's west end and back from the front (m), its radius and height.
const KIOSK_AT := Vector2(7.5, 6.0)
const KIOSK_R := 3.4
const KIOSK_H := 3.0
const DOME_R := 3.3
const DOME_H := 4.2
## The Nishan Sahib's mast on the roof terrace behind the kiosk (m back from the front, its height over the roof).
const MAST_BACK := 14.0
const MAST_H := 14.0


static func build(m: KitMesh, kit: Dictionary, _lm: Dictionary, lod: int) -> Dictionary:
	var ring := _ring(kit)
	m.use("gurudwara")
	if ring.size() < 3:
		return {"heightM": 0.0, "heightPart": "no footprint"}
	var roof := Color("#bcae97")
	if lod >= 2:
		m.prism(ring, -0.3, PARAPET_Y, STONE, roof, false)
	else:
		m.soft = lod == 0
		m.prism(ring, -0.3, PLINTH_H, PLINTH, Color(0, 0, 0, 0), false)
		m.prism(ring, PLINTH_H, EAVE_Y, STONE, Color(0, 0, 0, 0), false)
		m.prism(ring, EAVE_Y, ROOF_Y, STONE.darkened(0.04), roof, false)
	_colliders(m, ring)
	var front := _front(kit, ring)
	var top := PARAPET_Y
	var dome_top := PARAPET_Y
	if not front.is_empty():
		_front_face(m, front, lod)
		dome_top = _roof(m, front, lod)
		top = maxf(top, dome_top)
	var out := {"heightM": dome_top, "heightPart": "the khanda finial over the gold dome of the corner kiosk"}
	# the fountain chowk before the front, in the median (blueprint pd02 plot K2)
	if kit.get("gurudwara") is Dictionary and (kit.gurudwara as Dictionary).has("fountain"):
		Fountain.build(m, kit.gurudwara, lod)
	m.use("gurudwara")
	return out


## The front side: the side of 4 m or more whose outward normal lies nearest the registry's front bearing (compass
## degrees; x east, z south: a bearing b points along (sin b, -cos b)). {} when no side is long enough.
static func _front(kit: Dictionary, ring: PackedVector2Array) -> Dictionary:
	var deg := float((kit.gurudwara as Dictionary).get("frontDeg", 0.0)) if kit.get("gurudwara") is Dictionary else 0.0
	var want := Vector2(sin(deg_to_rad(deg)), -cos(deg_to_rad(deg)))
	var best := {}
	var best_dot := -2.0
	for k in ring.size():
		var a := ring[k]
		var b := ring[(k + 1) % ring.size()]
		if a.distance_to(b) < 4.0:
			continue
		var d := (b - a).normalized()
		var n := Vector2(d.y, -d.x)
		if Geometry2D.is_point_in_polygon((a + b) * 0.5 + n * 0.4, ring):
			n = -n
		var dot := n.dot(want)
		if dot > best_dot:
			best_dot = dot
			best = {"a": a, "b": b, "n": n, "len": a.distance_to(b)}
	return best


## The frame of the front: +z out of the wall, +x along it from left to right seen from the street, y up.
static func _push_front(m: KitMesh, f: Dictionary) -> void:
	var n: Vector2 = f.n
	var mid: Vector2 = (f.a + f.b) * 0.5
	m.push(Transform3D(Basis(Vector3.UP, atan2(n.x, n.y)), Vector3(mid.x, 0.0, mid.y)))


static func _front_face(m: KitMesh, f: Dictionary, lod: int) -> void:
	var len: float = f.len
	var hl := len * 0.5
	_push_front(m, f)
	# (the eaves' brackets, sills and vents are 6 to 17 m up: square boxes; the gateway, its steps and counters, walked
	# up to, keep the soft edges)
	var soft := m.soft
	m.soft = false
	# the red band over the ground storey with its scalloped trim, the stone chhajja over it, the brown roof eave
	m.quad(Vector3(-hl, BAND_Y, 0.03), Vector3(hl, BAND_Y, 0.03), Vector3(hl, CHHAJJA_Y, 0.03), Vector3(-hl, CHHAJJA_Y, 0.03), RED)
	_chhajja(m, hl, CHHAJJA_Y, 0.9, TRIM.darkened(0.08), lod)
	_chhajja(m, hl, EAVE_Y, 1.1, EAVE, lod)
	# the parapet: a low wall on the roof's edge with a coping
	m.box(Vector3(0.0, (ROOF_Y + PARAPET_Y) * 0.5, -0.12), Vector3(len, PARAPET_Y - ROOF_Y, 0.24), STONE, 0.0, false, false)
	if lod == 0:
		m.box(Vector3(0.0, PARAPET_Y + 0.05, -0.12), Vector3(len + 0.1, 0.1, 0.34), TRIM, 0.0, false, false)
		# the scallops hanging off the band's foot: small pointed lobes in red, one every 0.6 m
		var nl := int(len / 0.6)
		for i in nl:
			var x := -hl + (i + 0.5) * len / nl
			m.quad(Vector3(x - 0.28, BAND_Y, 0.05), Vector3(x, BAND_Y - 0.26, 0.05), Vector3(x + 0.28, BAND_Y, 0.05), Vector3(x, BAND_Y, 0.05), RED.darkened(0.1))
	# the window bays: two rows of arched jaali windows lit warm behind, a row of square vents under the eave
	var bays := maxi(1, int(len / BAY_M))
	var bw := len / bays
	var gate_x := 0.0
	for i in bays:
		var x := -hl + (i + 0.5) * bw
		var at_gate := absf(x - gate_x) < GATE_W * 0.5 + 0.6
		for r in ROW_Y.size():
			var y: float = ROW_Y[r]
			if at_gate and r == 0:
				continue
			if lod >= 1:
				# far off one plain lit field per window (the niche surface keeps its night glow)
				m.use("gurudwara", "niche")
				m.quad(Vector3(x - 0.7, y, 0.02), Vector3(x + 0.7, y, 0.02), Vector3(x + 0.7, y + 2.2, 0.02), Vector3(x - 0.7, y + 2.2, 0.02), WARM)
				m.use("gurudwara")
				continue
			m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(x, y, 0.0)))
			Parts.blind_arch(m, 0.0, 0.0, 1.4, 1.7, 0.7, lod, TRIM, WARM, 0.07, "niche")
			if lod == 0:
				m.use("screens")
				Fill.jali(m, 1.4, 1.7, 0.7, 0.0, lod, TRIM, int(_h(x * 0.41 + float(r)) * 4.0))
				m.use("gurudwara")
			m.pop()
			if lod == 0:
				m.box(Vector3(x, y - 0.08, 0.12), Vector3(1.8, 0.12, 0.24), TRIM.darkened(0.05), 0.0, false, false)
		if lod == 0:
			m.box(Vector3(x, VENT_Y + 0.45, 0.03), Vector3(0.95, 0.9, 0.04), WARM.darkened(0.2), 0.0, false, false)
			m.box(Vector3(x, VENT_Y + 0.45, 0.06), Vector3(1.15, 1.1, 0.02), TRIM, 0.0, false, false)
	m.soft = soft
	_gateway(m, gate_x, lod)
	m.soft = false
	m.pop()


## A sloped stone eave along the whole front at `y`, `out` m deep, with brackets every 1.8 m at full detail.
static func _chhajja(m: KitMesh, hl: float, y: float, out: float, col: Color, lod: int) -> void:
	m.quad(Vector3(-hl, y + 0.25, 0.02), Vector3(-hl, y - 0.1, out), Vector3(hl, y - 0.1, out), Vector3(hl, y + 0.25, 0.02), col)
	m.quad(Vector3(-hl, y - 0.24, out), Vector3(hl, y - 0.24, out), Vector3(hl, y - 0.1, out), Vector3(-hl, y - 0.1, out), col.darkened(0.15))
	m.quad(Vector3(hl, y - 0.24, out), Vector3(-hl, y - 0.24, out), Vector3(-hl, y - 0.24, 0.02), Vector3(hl, y - 0.24, 0.02), col.darkened(0.3))
	if lod == 0:
		var nb := int(hl * 2.0 / 1.8)
		for i in nb:
			var x := -hl + (i + 0.5) * hl * 2.0 / nb
			m.box(Vector3(x, y - 0.5, out * 0.45), Vector3(0.18, 0.42, out * 0.85), col.darkened(0.08), 0.0, false, false)


## The ornamental gateway at `gx`: a portal proud of the front, peach cream with maroon edging, a tall cusped arch with
## its soffit lit, gold domes on its two piers; the white marble steps up to the plinth; the shoe counter on its left
## and the head-cover counter on its right (C9, C10).
static func _gateway(m: KitMesh, gx: float, lod: int) -> void:
	var peach := Color("#e8c9a6")
	m.box(Vector3(gx, GATE_H * 0.5, GATE_OUT * 0.5), Vector3(GATE_W, GATE_H, GATE_OUT), peach, 0.0, false, true)
	m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(gx, PLINTH_H, GATE_OUT + 0.01)))
	Parts.blind_arch(m, 0.0, 0.0, GATE_W - 2.6, 4.4, 1.9, lod, RED, Parts.SHADOW, 0.1)
	m.pop()
	if lod <= 1:
		# the lit soffit: a warm band at the arch's head, lit at dusk (C10); the niche surface, so it is stone by day and
		# never a bare glowing bar (the builder's day shot)
		m.use("gurudwara", "niche")
		m.quad(Vector3(gx - 1.4, PLINTH_H + 4.5, GATE_OUT + 0.03), Vector3(gx + 1.4, PLINTH_H + 4.5, GATE_OUT + 0.03),
			Vector3(gx + 1.4, PLINTH_H + 4.75, GATE_OUT + 0.03), Vector3(gx - 1.4, PLINTH_H + 4.75, GATE_OUT + 0.03), Color("#ffd9a0"))
		m.use("gurudwara")
		# maroon edging round the portal and a cornice over it
		m.box(Vector3(gx, GATE_H + 0.12, GATE_OUT * 0.5), Vector3(GATE_W + 0.4, 0.24, GATE_OUT + 0.3), RED, 0.0, false, false)
		for side in [-1.0, 1.0]:
			m.box(Vector3(gx + side * (GATE_W * 0.5 - 0.1), GATE_H * 0.5, GATE_OUT + 0.02), Vector3(0.2, GATE_H, 0.04), RED, 0.0, false, false)
	for side in [-1.0, 1.0]:
		if lod > 0:
			break
		var c := Vector3(gx + side * (GATE_W * 0.5 - 0.7), GATE_H + 0.24, GATE_OUT * 0.5)
		_kiosk(m, c, 0.7, 1.3, 0.75, 1.1, lod)
	# the steps: four white marble treads from the forecourt up to the plinth, wider than the gate
	for st in 4:
		var sy := PLINTH_H * (st + 1) / 4.0
		m.box(Vector3(gx, sy * 0.5 - 0.1, GATE_OUT + 0.25 + (3 - st) * 0.42), Vector3(GATE_W + 2.0 - st * 0.3, sy + 0.2, 0.42), MARBLE.darkened(0.04 * st), 0.0, false, true)
	if lod == 0:
		_counter(m, Vector3(gx - GATE_W * 0.5 - 2.4, 0.0, 0.75), "shoes")
		_counter(m, Vector3(gx + GATE_W * 0.5 + 2.4, 0.0, 0.75), "heads")


## A counter booth against the front (`at` its foot in the front's frame): cream with maroon edging, a dark opening over
## a marble counter, a blue board over it with its lines of Gurmukhi, Hindi and English (stand-in strips). "shoes": rows
## of pigeon holes behind; "heads": stacks of kesari and blue head covers on the counter.
static func _counter(m: KitMesh, at: Vector3, kind: String) -> void:
	var w := 3.4
	m.box(at + Vector3(0, 1.35, 0.0), Vector3(w, 2.7, 1.5), TRIM, 0.0, false, true)
	m.box(at + Vector3(0, 1.55, 0.765), Vector3(w - 0.5, 1.1, 0.01), Parts.SHADOW, 0.0, false, false)
	m.box(at + Vector3(0, 0.95, 0.85), Vector3(w - 0.3, 0.08, 0.36), MARBLE, 0.0, false, false)
	m.box(at + Vector3(0, 2.72, 0.05), Vector3(w + 0.2, 0.06, 1.7), RED, 0.0, false, false)
	if kind == "shoes":
		for r in 3:
			m.box(at + Vector3(0, 1.2 + r * 0.32, 0.79), Vector3(w - 0.6, 0.03, 0.03), WOOD, 0.0, false, false)
		for c in 6:
			m.box(at + Vector3(-w * 0.5 + 0.55 + c * (w - 1.1) / 5.0, 1.55, 0.79), Vector3(0.03, 1.0, 0.03), WOOD, 0.0, false, false)
	else:
		for c in 5:
			var col := KESARI if c % 2 == 0 else BLUE
			m.box(at + Vector3(-1.1 + c * 0.55, 1.05, 0.88), Vector3(0.42, 0.12 + 0.03 * (c % 3), 0.28), col, 0.0, false, false)
	# the board: blue with cream lines of script (stand-in strips until the boards' text kit reaches landmarks)
	m.box(at + Vector3(0, 2.35, 0.79), Vector3(w - 0.3, 0.55, 0.05), BLUE, 0.0, false, false)
	for ln in 3:
		var lw := (w - 0.9) * (1.0 - 0.18 * ln)
		m.box(at + Vector3(0, 2.52 - ln * 0.16, 0.82), Vector3(lw, 0.06, 0.01), Color("#efe6c8"), 0.0, false, false)


## The roof: the big white kiosk with the gold dome over the front's west end (the first sight from the fountain), a
## smaller one at the east end, small gold domes on the parapet between, the Nishan Sahib behind. Returns the finial's
## top over the foot.
static func _roof(m: KitMesh, f: Dictionary, lod: int) -> float:
	var len: float = f.len
	var hl := len * 0.5
	_push_front(m, f)
	# which end is west: the front's +x runs left to right seen from the street; facing a north front (looking south)
	# that is east to west, so +x is west
	var n: Vector2 = f.n
	var west := 1.0 if n.y < 0.0 else -1.0
	var kc := Vector3(west * (hl - KIOSK_AT.x), ROOF_Y, -KIOSK_AT.y)
	var top := _kiosk(m, kc, KIOSK_R, KIOSK_H, DOME_R, DOME_H, lod)
	_kiosk(m, Vector3(-west * (hl - 5.0), ROOF_Y, -4.0), 2.2, 2.6, 2.0, 2.8, lod)
	if lod == 0:
		var ns := 3
		for i in ns:
			var x := -hl + 16.0 + i * (len - 32.0) / maxf(1.0, ns - 1)
			if absf(x - kc.x) < 6.0:
				continue
			_kiosk(m, Vector3(x, PARAPET_Y, -0.6), 0.75, 1.3, 0.8, 1.2, lod)
	# the Nishan Sahib: a mast clad in kesari cloth, the steel khanda at its head, the kesari flag
	if lod <= 2:
		var mc := Vector3(kc.x - west * 4.0, ROOF_Y, -MAST_BACK)
		m.use("gurudwara_flag", "satin")
		m.cyl(mc, 0.22, 0.6, 8, MARBLE)
		m.cyl(mc + Vector3(0, 0.6, 0), 0.14, MAST_H, Parts.seg(lod, 10), KESARI, 0.5)
		var tip := mc + Vector3(0, 0.6 + MAST_H, 0)
		if lod <= 1:
			# the flag: a kesari triangle off the mast near its head, both faces
			var fa := tip + Vector3(0, -0.6, 0)
			var fb := tip + Vector3(0, -3.6, 0)
			var fc := tip + Vector3(west * 4.2, -1.8, 0.4)
			m.tri(fa, fc, fb, KESARI)
			m.tri(fa, fb, fc, KESARI)
		if lod == 0:
			m.use("gurudwara_domes", "metal")
			_khanda(m, tip, 0.9, lod)
		m.use("gurudwara")
	m.pop()
	return top


## A white marble kiosk on `c`: a plinth, pillars round an open middle, a chhajja eave, a drum, and a gold onion dome
## with its finial (metal). Radius r, posts h tall; the dome dr wide and dh tall. Returns the finial's top.
static func _kiosk(m: KitMesh, c: Vector3, r: float, h: float, dr: float, dh: float, lod_in: int) -> float:
	# (the signature's budget: 12,000 triangles at level 0, 1,500 at level 1) the small kiosks a level coarser up close,
	# every kiosk at level 2's detail from level 1 on
	var lod := lod_in + 1 if dr < 1.5 or lod_in >= 1 else lod_in
	var pillars := 8
	var phase := PI / pillars
	var plat := 0.35
	m.ngon(c, r * 0.98, pillars, 0.0, plat, MARBLE, phase)
	if lod >= 2:
		m.ngon(c, r * 0.8, pillars, plat, plat + h, MARBLE, phase)
	else:
		for k in pillars:
			var a := phase + TAU * k / pillars
			var pc := c + Vector3(cos(a) * r * 0.8, plat, sin(a) * r * 0.8)
			if lod == 0:
				m.cyl(pc, maxf(0.09, r * 0.07), h, 8, MARBLE)
			else:
				m.box(pc + Vector3(0, h * 0.5, 0), Vector3(r * 0.14, h, r * 0.14), MARBLE)
		# the shade inside the open middle, a lamp's warmth at dusk (dusk_p1: the kiosk glows red-pink inside)
		m.ngon(c, r * 0.62, pillars, plat, plat + h, Color("#c98a7a"), phase)
	var y := plat + h
	m.lathe(PackedVector2Array([Vector2(r * 0.75, y), Vector2(r * 1.12, y - 0.2), Vector2(r * 1.12, y - 0.2), Vector2(r * 1.0, y + 0.3), Vector2(r * 1.0, y + 0.3), Vector2(r * 0.6, y + 0.3)]),
		pillars if lod >= 2 else pillars * 2, c, MARBLE.darkened(0.05), PackedColorArray(), phase)
	y += 0.3
	var drum := maxf(0.3, dh * 0.12)
	m.cyl(c + Vector3(0, y, 0), dr * 0.82, drum, Parts.seg(lod, 16), MARBLE, 1.0, false)
	y += drum
	var keep := m.part
	m.use("gurudwara_domes", "metal")
	Parts.onion_dome(m, c + Vector3(0, y, 0), dr, dh, lod, GOLD, GOLD)
	var top := c.y + y + dh + maxf(0.6, dr * 0.32) * 2.6 * 0.9
	if dr >= 2.0 and lod == 0:
		_khanda(m, c + Vector3(0, y + dh + maxf(0.6, dr * 0.32) * 2.0, 0), 0.7, lod)
		top += 0.7
	m.use(keep)
	return top


## The khanda at the head of a finial or the mast (gold, metal): a double-edged blade upright, the ring (chakkar)
## round it, the two kirpans curving out at the sides (as flat shapes on both faces), `s` m tall.
static func _khanda(m: KitMesh, c: Vector3, s: float, lod: int) -> void:
	m.box(c + Vector3(0, s * 0.5, 0), Vector3(s * 0.12, s, s * 0.05), GOLD, 0.0, false, false)
	if lod >= 2:
		return
	var n := 12
	for k in n:
		var a0 := TAU * k / n
		var a1 := TAU * (k + 1) / n
		var p0 := c + Vector3(cos(a0) * s * 0.3, s * 0.42 + sin(a0) * s * 0.3, 0)
		var p1 := c + Vector3(cos(a1) * s * 0.3, s * 0.42 + sin(a1) * s * 0.3, 0)
		m.rod(p0, p1, s * 0.04, 4, GOLD)
	for side in [-1.0, 1.0]:
		m.rod(c + Vector3(side * s * 0.1, s * 0.05, 0), c + Vector3(side * s * 0.42, s * 0.5, 0), s * 0.035, 4, GOLD)
		m.rod(c + Vector3(side * s * 0.42, s * 0.5, 0), c + Vector3(side * s * 0.38, s * 0.72, 0), s * 0.03, 4, GOLD)


static func _ring(kit: Dictionary) -> PackedVector2Array:
	var src: Array = []
	if kit.get("body") is Array and (kit.body as Array).size() > 0 and kit.body[0] is Array:
		src = kit.body[0]
	elif kit.get("footprint") is Array:
		src = kit.footprint
	var out := PackedVector2Array()
	for p in src:
		out.append(Vector2(float(p[0]), float(p[1])))
	if out.size() > 1 and out[0].is_equal_approx(out[out.size() - 1]):
		out.remove_at(out.size() - 1)
	return out


static func _colliders(m: KitMesh, ring: PackedVector2Array) -> void:
	if not m.collide:
		return
	var pieces := Geometry2D.decompose_polygon_in_convex(ring)
	if pieces.is_empty():
		pieces = [ring]
	for piece: PackedVector2Array in pieces:
		var pts := PackedVector3Array()
		for q in piece:
			pts.append(m.xf * Vector3(q.x, -0.3, q.y))
			pts.append(m.xf * Vector3(q.x, PARAPET_Y, q.y))
		m.colliders.append({"kind": "hull", "points": pts})


static func _h(x: float) -> float:
	return fposmod(sin(x * 12.9898) * 43758.5453, 1.0)

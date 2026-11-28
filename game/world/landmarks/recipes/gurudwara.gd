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
const FloodLight := preload("res://world/landmarks/flood_light.gd")

## The white marble of the front (round 2, the orchestrator's read of round 1: "a long flat beige brick wall, like a fort
## wall, not the white marble face of Sis Ganj Sahib"; dusk_p1: a white stone face a shade warm, the owner's
## tex_marble_white_gurudwara laid over it by the recipe's material, landmarks.gd LANDMARK_STONE_OPTS), its plinth, the
## red band, the eaves.
const STONE := Color("#efebe3")
const PLINTH := Color("#ddd6ca")
const RED := Color("#8c3a2c")
const EAVE := Color("#7a5640")
const TRIM := Color("#f6f3ec")
## The white marble of the kiosks and the steps, the gold of the domes (metal), the kesari of the Nishan Sahib.
const MARBLE := Color("#eee9df")
const GOLD := Color("#c9a24a")
const KESARI := Color("#f08a1c")
const WARM := Color("#5c3e28")
## The carved screens of the windows: dark warm stone against the marble (dusk_p1: the jaalis read brown, lit behind).
const JAALI := Color("#86593a")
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
## Round 2 (the orchestrator: "the gold domes are small and hidden behind the parapet"): at the front's edge over the
## corner, where day_p1 (C7) shows it from the Chowk, and the dome as wide as the kiosk's eave.
const KIOSK_AT := Vector2(6.0, 3.7)
const KIOSK_R := 3.3
const KIOSK_H := 3.0
const DOME_R := 3.5
const DOME_H := 4.6
## (P2-374) The domes lit gold at night from the roof (night_p1 2024-03-12: the domes glow gold over the lit front; the
## light comes from the terrace, its fittings out of sight behind the parapet): two uplights beside each of the three big
## kiosks (the west one, the one beside it and the east corner's, the one the Chowk sees from the east), on the terrace, aimed at the dome's middle. Energy at full night, range m, cone degrees.
const DOME_LAMP_E := 10.0
const DOME_LAMP_RANGE := 12.0
const DOME_LAMP_ANGLE := 40.0
## The second gold dome beside it (C7: two domes over the corner, the second a size smaller, a step back).
const KIOSK2_AT := Vector2(13.6, 5.2)
## The gateway's passage into the building (level 0): its depth behind the front and the opening's width.
const PASS_D := 3.2
## The forecourt's depth from the front (m): short of the Chowk's south walking piece where the front comes nearest it.
const FORE_M := 1.6
## How far under the foot the forecourt's blocks and the gateway's steps reach (m).
const FORE_FOOT := -0.8
const OPEN_W := 4.4
## The Nishan Sahib's mast on the roof terrace behind the kiosk (m back from the front, its height over the roof).
const MAST_BACK := 14.0
const MAST_H := 14.0
## (P2-661) The front's night wash from its own fittings (lib_surface fit wash): small floods on the ground storey's
## chhajja, one a bay clear of the gateway, aimed up the marble at FLOOD_AT m with a wide beam (FLOOD_EDGE_DEG); the
## wash on the stone's surfaces (white marble takes about a third of the fort's sandstone wash).
const FLOOD_AT := 12.0
const FLOOD := {"matte": 0.13, "far": 0.2, "fit": 1.0}
const FLOOD_EDGE_DEG := 55.0


static func build(m: KitMesh, kit: Dictionary, _lm: Dictionary, lod: int) -> Dictionary:
	var ring := _ring(kit)
	m.use("gurudwara")
	if ring.size() < 3:
		return {"heightM": 0.0, "heightPart": "no footprint"}
	var roof := Color("#bcae97")
	var front := _front(kit, ring)
	if lod >= 2:
		m.prism(ring, -0.3, PARAPET_Y, STONE, roof, false)
	else:
		m.soft = lod == 0
		# (round 2) at level 0 the front is cut back at the gateway: a passage PASS_D deep into the hall (the arch was a
		# dark void, the orchestrator's read); the colliders keep the whole outline
		var body := _notched(ring, front) if lod == 0 and not front.is_empty() else ring
		m.prism(body, -0.3, PLINTH_H, PLINTH, Color(0, 0, 0, 0), false)
		m.prism(body, PLINTH_H, EAVE_Y, STONE, Color(0, 0, 0, 0), false)
		m.prism(body, EAVE_Y, ROOF_Y, STONE.darkened(0.04), roof, false)
	_colliders(m, ring)
	var top := PARAPET_Y
	var dome_top := PARAPET_Y
	if not front.is_empty():
		_front_face(m, front, lod)
		dome_top = _roof(m, front, lod)
		top = maxf(top, dome_top)
	var out := {"heightM": dome_top, "heightPart": "the khanda finial over the gold dome of the corner kiosk", "flood": {"gurudwara": FLOOD}}
	# the fountain chowk before the front, in the median (blueprint pd02 plot K2)
	if kit.get("gurudwara") is Dictionary and (kit.gurudwara as Dictionary).has("fountain"):
		Fountain.build(m, kit.gurudwara, lod)
	m.use("gurudwara")
	# (P2-374) the lights of its own fittings (the domes' uplights, the memorial's): the look lights the part "lamp"
	if m.has_meta("lamp_list"):
		out["lamps"] = {"lamp": m.get_meta("lamp_list")}
	return out


## The outline with the gateway's passage cut into the front side's middle: OPEN_W plus a hand wide, PASS_D deep.
static func _notched(ring: PackedVector2Array, f: Dictionary) -> PackedVector2Array:
	var a: Vector2 = f.a
	var b: Vector2 = f.b
	var d := (b - a).normalized()
	var n: Vector2 = f.n
	var mid := (a + b) * 0.5
	var hw := OPEN_W * 0.5 + 0.15
	var out := PackedVector2Array()
	for k in ring.size():
		out.append(ring[k])
		if ring[k].is_equal_approx(a) and ring[(k + 1) % ring.size()].is_equal_approx(b):
			out.append_array([mid - d * hw, mid - d * hw - n * PASS_D, mid + d * hw - n * PASS_D, mid + d * hw])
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
	# (round 2) the band and the chhajja stop either side of the gateway's arch (inside the portal): the passage at
	# level 0, the hall's field on the face further off
	var gap := OPEN_W * 0.5 + 0.15
	var spans: Array = [[-hl, -gap], [gap, hl]]
	for sp: Array in spans:
		var x0: float = sp[0]
		var x1: float = sp[1]
		m.quad(Vector3(x0, BAND_Y, 0.03), Vector3(x1, BAND_Y, 0.03), Vector3(x1, CHHAJJA_Y, 0.03), Vector3(x0, CHHAJJA_Y, 0.03), RED)
		_chhajja(m, x0, x1, CHHAJJA_Y, 0.9, TRIM.darkened(0.08), lod)
	_chhajja(m, -hl, hl, EAVE_Y, 1.1, EAVE, lod)
	# the parapet: a low wall on the roof's edge with a coping
	m.box(Vector3(0.0, (ROOF_Y + PARAPET_Y) * 0.5, -0.12), Vector3(len, PARAPET_Y - ROOF_Y, 0.24), STONE, 0.0, false, false)
	if lod == 0:
		m.box(Vector3(0.0, PARAPET_Y + 0.05, -0.12), Vector3(len + 0.1, 0.1, 0.34), TRIM, 0.0, false, false)
		# the scallops hanging off the band's foot: small pointed lobes in red, one every 0.6 m
		var nl := int(len / 0.6)
		for i in nl:
			var x := -hl + (i + 0.5) * len / nl
			if absf(x) < gap + 0.3:
				continue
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
				Fill.jali(m, 1.4, 1.7, 0.7, 0.0, lod, JAALI, int(_h(x * 0.41 + float(r)) * 4.0))
				m.use("gurudwara")
			m.pop()
			if lod == 0:
				m.box(Vector3(x, y - 0.08, 0.12), Vector3(1.8, 0.12, 0.24), TRIM.darkened(0.05), 0.0, false, false)
		if lod == 0 and absf(x - gate_x) > GATE_W * 0.5 + 1.0:
			_chhajja_flood(m, x)
		if lod == 0:
			# the square jaali vent under the eave, 14 m up: a frame and its dark screen as two layers on the face
			m.quad(Vector3(x - 0.58, VENT_Y - 0.1, 0.02), Vector3(x + 0.58, VENT_Y - 0.1, 0.02), Vector3(x + 0.58, VENT_Y + 1.0, 0.02), Vector3(x - 0.58, VENT_Y + 1.0, 0.02), TRIM)
			m.quad(Vector3(x - 0.45, VENT_Y + 0.02, 0.03), Vector3(x + 0.45, VENT_Y + 0.02, 0.03), Vector3(x + 0.45, VENT_Y + 0.88, 0.03), Vector3(x - 0.45, VENT_Y + 0.88, 0.03), JAALI.darkened(0.3))
	m.soft = soft
	if lod <= 1:
		# the forecourt along the whole front (round 2, the orchestrator: "a dark band across the forecourt"; dusk_p1: pale
		# stone paving from the front to the Chowk's walk): marble slabs FORE_M deep at the foot's level, then two treads
		# down towards the Chowk, which lies about 0.57 m under the foot 4 m out (city('surface') at x 913: the bake's
		# pad, then the ground falling to the Chowk's paving). Every block reaches FORE_FOOT under the foot, so where the
		# ground falls further its riser meets it and nothing floats.
		m.box(Vector3(0.0, (0.04 + FORE_FOOT) * 0.5, FORE_M * 0.5), Vector3(len, 0.04 - FORE_FOOT, FORE_M), MARBLE.darkened(0.1), 0.0, false, false)
		for t in 2:
			var ty := -0.19 * (t + 1)
			m.box(Vector3(0.0, (ty + FORE_FOOT) * 0.5, FORE_M + 0.2 + 0.4 * t), Vector3(len - 0.4 * (t + 1), ty - FORE_FOOT, 0.4), MARBLE.darkened(0.12 + 0.03 * t), 0.0, false, false)
	_gateway(m, gate_x, lod)
	m.soft = false
	m.pop()


## A sloped stone eave along the front from x0 to x1 at `y`, `out` m deep, with brackets every 3.6 m (a bay) at full
## detail.
static func _chhajja(m: KitMesh, x0: float, x1: float, y: float, out: float, col: Color, lod: int) -> void:
	m.quad(Vector3(x0, y + 0.25, 0.02), Vector3(x0, y - 0.1, out), Vector3(x1, y - 0.1, out), Vector3(x1, y + 0.25, 0.02), col)
	m.quad(Vector3(x0, y - 0.24, out), Vector3(x1, y - 0.24, out), Vector3(x1, y - 0.1, out), Vector3(x0, y - 0.1, out), col.darkened(0.15))
	m.quad(Vector3(x1, y - 0.24, out), Vector3(x0, y - 0.24, out), Vector3(x0, y - 0.24, 0.02), Vector3(x1, y - 0.24, 0.02), col.darkened(0.3))
	if lod == 0:
		var nb := maxi(1, int((x1 - x0) / 3.6))
		for i in nb:
			var x := x0 + (i + 0.5) * (x1 - x0) / nb
			m.box(Vector3(x, y - 0.5, out * 0.45), Vector3(0.18, 0.42, out * 0.85), col.darkened(0.08), 0.0, false, false)


## The ornamental gateway at `gx`: a white marble portal proud of the front with gold edging round a tall cusped arch,
## gold domes on its two piers; through the arch (level 0) a passage PASS_D deep into the building, marble floored, its
## ceiling lit by a brass lantern, and at its back the hall's inner door: the gilded leaves folded open and the warm
## lit hall beyond (round 2: the arch was a dark void); the white marble steps up to the plinth; the shoe counter on
## its left and the head-cover counter on its right (C9, C10).
static func _gateway(m: KitMesh, gx: float, lod: int) -> void:
	var spring := 4.4
	var rise := 1.9
	var n := 6 if lod == 0 else 3
	var arch := Parts.pointed_arch(OPEN_W, spring, rise, n)
	# the portal: the arch cut through it (x right, y up from the plinth; the frame turned so its front faces the street)
	m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(gx, PLINTH_H, GATE_OUT)))
	m.extrude(Parts.wall_with_opening(GATE_W, GATE_H - PLINTH_H, arch), GATE_OUT + 0.05, TRIM)
	m.pop()
	# under the piers, down to the forecourt
	for side: float in [-1.0, 1.0]:
		var pw := (GATE_W - OPEN_W) * 0.5
		m.box(Vector3(gx + side * (OPEN_W * 0.5 + pw * 0.5), PLINTH_H * 0.5 - 0.15, GATE_OUT * 0.5), Vector3(pw, PLINTH_H + 0.3, GATE_OUT), PLINTH, 0.0, false, false)
	if lod <= 1:
		# the arch's frame: a red band proud of the portal, a gold bead inside it (Parts.blind_arch's band, no field)
		m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(gx, PLINTH_H, GATE_OUT + 0.01)))
		var band := 0.5
		var outer := Parts.pointed_arch(OPEN_W + band * 2.0, spring, rise + band * 1.2, n)
		var ring := PackedVector2Array(outer)
		for k in range(arch.size() - 1, -1, -1):
			ring.append(arch[k])
		m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, -0.06)))
		m.face(ring, RED)
		m.pop()
		m.pop()
		# maroon edging round the portal and a cornice over it, gold at its lip
		m.box(Vector3(gx, GATE_H + 0.12, GATE_OUT * 0.5), Vector3(GATE_W + 0.4, 0.24, GATE_OUT + 0.3), RED, 0.0, false, false)
		m.use("gurudwara_domes", "metal")
		m.box(Vector3(gx, GATE_H - 0.03, GATE_OUT + 0.16), Vector3(GATE_W + 0.3, 0.06, 0.04), GOLD, 0.0, false, false)
		m.use("gurudwara")
		for side: float in [-1.0, 1.0]:
			m.box(Vector3(gx + side * (GATE_W * 0.5 - 0.1), GATE_H * 0.5, GATE_OUT + 0.02), Vector3(0.2, GATE_H, 0.04), RED, 0.0, false, false)
	if lod == 0:
		_passage(m, gx, spring + rise)
	else:
		# far off the main face shows in the arch: the hall's warm field on it
		m.use("gurudwara", "niche")
		m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(gx, PLINTH_H, 0.03)))
		m.face(arch, Color("#d9b27a"))
		m.pop()
		m.use("gurudwara")
	for side: float in [-1.0, 1.0]:
		if lod > 0:
			break
		var c := Vector3(gx + side * (GATE_W * 0.5 - 0.7), GATE_H + 0.24, GATE_OUT * 0.5)
		_kiosk(m, c, 0.7, 1.3, 0.75, 1.1, lod)
	# the steps: six white marble treads from the plinth's top down to the forecourt's lower tread, wider than the gate
	# as they go down, each block reaching FORE_FOOT so the lowest riser meets the falling ground
	for st in 6:
		var sy := PLINTH_H - (PLINTH_H + 0.38) * (st + 1) / 6.0
		m.box(Vector3(gx, (sy + FORE_FOOT) * 0.5, GATE_OUT + 0.05 + 0.4 * st + 0.2), Vector3(GATE_W + 0.6 + st * 0.3, sy - FORE_FOOT, 0.4), MARBLE.darkened(0.02 * st), 0.0, false, true)
	if lod == 0:
		_counter(m, Vector3(gx - GATE_W * 0.5 - 2.4, 0.0, 0.75), "shoes")
		_counter(m, Vector3(gx + GATE_W * 0.5 + 2.4, 0.0, 0.75), "heads")


## The passage behind the portal's arch (level 0, the front's frame): the notch the body leaves (gurudwara.gd
## `_notched`) floored in marble, closed over the arch's head, with the hall's inner door at its back. `apex` the arch's
## top over the plinth.
static func _passage(m: KitMesh, gx: float, apex: float) -> void:
	var hw := OPEN_W * 0.5 + 0.15
	var y0 := PLINTH_H + apex + 0.1
	# the wall over the passage up to the roof (its front in the front's plane, the portal's back against it)
	m.box(Vector3(gx, (y0 + ROOF_Y) * 0.5, -PASS_D * 0.5), Vector3(hw * 2.0 - 0.02, ROOF_Y - y0, PASS_D - 0.02), STONE, 0.0, false, false)
	# the floor: marble slabs at the plinth's top, the passage's foot under them
	m.box(Vector3(gx, PLINTH_H - 0.2, -PASS_D * 0.5 + GATE_OUT * 0.5), Vector3(hw * 2.0 - 0.02, 0.4, PASS_D + GATE_OUT - 0.04), MARBLE, 0.0, false, false)
	# a marble dado along the passage's sides, a hand proud
	for side: float in [-1.0, 1.0]:
		m.box(Vector3(gx + side * (hw - 0.03), PLINTH_H + 0.6, -PASS_D * 0.5), Vector3(0.06, 1.2, PASS_D - 0.1), MARBLE.darkened(0.05), 0.0, false, false)
	# the inner door at the back: a gold framed arch, its leaves folded back against the passage walls, the lit hall in
	# it (the niche surface: lit warm at night by the hall's lamps, a pale warm stone by day)
	var dw := 2.6
	var ds := 2.9
	var dr := 1.0
	var door := Parts.pointed_arch(dw, ds, dr, 5)
	m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(gx, PLINTH_H, -PASS_D + 0.02)))
	m.use("gurudwara", "niche")
	m.face(door, Color("#a27a4c"))
	m.use("gurudwara_domes", "metal")
	var frame := PackedVector2Array(Parts.pointed_arch(dw + 0.36, ds, dr + 0.22, 5))
	for k in range(door.size() - 1, -1, -1):
		frame.append(door[k])
	m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, -0.03)))
	m.face(frame, GOLD)
	m.pop()
	m.pop()
	# the two gilded leaves, open against the side walls, each with its panels in relief
	var lw := dw * 0.5
	for side: float in [-1.0, 1.0]:
		var x := gx + side * (hw - 0.12)
		m.box(Vector3(x, PLINTH_H + ds * 0.5, -PASS_D + 0.08 + lw * 0.5), Vector3(0.06, ds, lw), GOLD.darkened(0.1), 0.0, false, false)
		for r in 3:
			m.box(Vector3(x - side * 0.04, PLINTH_H + 0.45 + r * 0.9, -PASS_D + 0.08 + lw * 0.5), Vector3(0.03, 0.62, lw - 0.3), GOLD, 0.0, false, false)
	# the runner down the passage from the inner door to the portal's lip (a maroon carpet, as at every gurudwara door)
	m.box(Vector3(gx, PLINTH_H + 0.006, -PASS_D * 0.5 + GATE_OUT * 0.5 - 0.1), Vector3(1.4, 0.012, PASS_D + GATE_OUT - 0.3), Color("#6e1f24"), 0.0, false, false)
	# the brass lantern on its chain from the passage's ceiling (the source of the warm light inside)
	var lc := Vector3(gx, y0 - 1.3, -PASS_D * 0.45)
	m.rod(lc + Vector3(0, 0.35, 0), Vector3(gx, y0, lc.z), 0.012, 4, GOLD.darkened(0.3))
	m.cyl(lc, 0.19, 0.06, 8, GOLD)
	m.cyl(lc + Vector3(0, 0.32, 0), 0.2, 0.08, 8, GOLD, 0.4)
	m.use("gurudwara", "niche")
	m.cyl(lc + Vector3(0, 0.06, 0), 0.15, 0.26, 8, Color("#ffe2b0"), 1.0, false)
	m.use("gurudwara")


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
	var k2 := Vector3(west * (hl - KIOSK2_AT.x), ROOF_Y, -KIOSK2_AT.y)
	top = maxf(top, _kiosk(m, k2, 2.5, 2.6, 2.7, 3.6, lod))
	# the east corner's kiosk at the front's edge too
	_kiosk(m, Vector3(-west * (hl - 4.2), ROOF_Y, -3.2), 2.2, 2.4, 2.2, 3.0, lod)
	if lod == 0:
		# (P2-374) the domes' own light: uplights on the terrace beside the two big kiosks, a little toward the street
		for k: Array in [[kc, KIOSK_R, KIOSK_H, DOME_H], [k2, 2.5, 2.6, 3.6], [Vector3(-west * (hl - 4.2), ROOF_Y, -3.2), 2.2, 2.4, 3.0]]:
			var c: Vector3 = k[0]
			var mid := c + Vector3(0, 0.35 + float(k[2]) + 0.3 + maxf(0.3, float(k[3]) * 0.12) + float(k[3]) * 0.4, 0)
			for side: float in [-1.0, 1.0]:
				Fountain.uplight(m, c + Vector3(side * (float(k[1]) + 0.8), 0.0, 1.2), mid, DOME_LAMP_RANGE, DOME_LAMP_ANGLE, DOME_LAMP_E)
		m.use("gurudwara")
		# the small gold-domed kiosks along the parapet's front edge, one about every 12 m (C7: the row of small domes
		# stepping down the front from the corner), none over the gateway's own two
		var ns := maxi(2, int((len - 20.0) / 12.0) + 1)
		for i in ns:
			var x := -hl + 10.0 + i * (len - 20.0) / maxf(1.0, ns - 1)
			if absf(x) < GATE_W * 0.5 + 1.5 or absf(x - kc.x) < 6.0 or absf(x - k2.x) < 5.0 or absf(x + west * (hl - 4.2)) < 5.0:
				continue
			# each on a marble pedestal from the roof to the parapet's top, just behind the parapet
			m.box(Vector3(x, (ROOF_Y + PARAPET_Y) * 0.5, -1.06), Vector3(1.8, PARAPET_Y - ROOF_Y, 1.6), TRIM, 0.0, false, false)
			_kiosk(m, Vector3(x, PARAPET_Y, -1.06), 0.85, 1.4, 0.95, 1.4, lod)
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
	# (the signature's budget: 12,000 triangles at level 0, 1,500 at level 1) the kiosks under the big one a level coarser up close,
	# every kiosk at level 2's detail from level 1 on
	var lod := lod_in + 1 if dr < 3.0 or lod_in >= 1 else lod_in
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
	# (the small kiosks' eave, drum and dome at level 2's detail: a metre wide, 18 m up)
	var dlod := 2 if dr < 1.5 else lod
	var y := plat + h
	m.lathe(PackedVector2Array([Vector2(r * 0.75, y), Vector2(r * 1.12, y - 0.2), Vector2(r * 1.12, y - 0.2), Vector2(r * 1.0, y + 0.3), Vector2(r * 1.0, y + 0.3), Vector2(r * 0.6, y + 0.3)]),
		pillars if dlod >= 2 else pillars * 2, c, MARBLE.darkened(0.05), PackedColorArray(), phase)
	y += 0.3
	var drum := maxf(0.3, dh * 0.12)
	m.cyl(c + Vector3(0, y, 0), dr * 0.82, drum, Parts.seg(dlod, 16), MARBLE, 1.0, false)
	y += drum
	var keep := m.part
	m.use("gurudwara_domes", "metal")
	Parts.onion_dome(m, c + Vector3(0, y, 0), dr, dh, dlod, GOLD, GOLD)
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
	for side: float in [-1.0, 1.0]:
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


## (P2-661) A flood on the ground storey's chhajja at `x` of the front (its frame): a dark housing on a short bracket
## at the chhajja's outer third, its lens turned up the face at FLOOD_AT; its glare noted, no ground spill (it stands
## over the forecourt 6 m up).
static func _chhajja_flood(m: KitMesh, x: float) -> void:
	var keep := m.mat
	var foot := Vector3(x, CHHAJJA_Y + 0.05, 0.6)
	var aim := (Vector3(x, FLOOD_AT, 0.0) - (foot + Vector3(0, 0.2, 0))).normalized()
	m.use("gurudwara", "metal")
	m.box(foot + Vector3(0, 0.05, 0), Vector3(0.22, 0.1, 0.22), Color("#3b3a37"), 0.0, false, false)
	m.push(Transform3D(Basis.looking_at(aim, Vector3.UP), foot + Vector3(0, 0.2, 0)))
	m.box(Vector3(0, 0, 0.05), Vector3(0.32, 0.22, 0.16), Color("#3b3a37"), 0.0, false, false)
	m.use("gurudwara", "glow")
	m.quad(Vector3(0.13, -0.08, -0.035), Vector3(-0.13, -0.08, -0.035), Vector3(-0.13, 0.08, -0.035), Vector3(0.13, 0.08, -0.035), Color("#fff0d0"))
	FloodLight.note_fitting(m, m.xf * Vector3(0, 0, -0.035), (m.xf.basis * Vector3(0, 0, -1)).normalized(), 0, 0.6, 0.0, 1.0, 1.0, FLOOD_EDGE_DEG)
	m.pop()
	m.use("gurudwara", keep)

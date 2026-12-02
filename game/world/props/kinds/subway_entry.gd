## Pedestrian subway entry shed by the Red Fort (P2-774, owner 2026-12-02, RP-160: "the auto stand"; owner photo 01,
## Street View of Netaji Subhash Marg, October 2025, and blueprint chandni_chowk_main.json plot F1 "subway"): the
## covered head of the stair down to the foot subway under the road. A shed 6.0 m long and 2.4 m wide on a concrete
## plinth 0.18 m high: eight square teal posts, teal sheet panels to 1.15 m on the two long sides and the back end,
## upright bars above them to the eaves, a barrel roof of teal sheet (eaves 2.55 m, crown 2.9 m) with a gutter on each
## eave, and the blue Delhi government board on two posts over the road side eave (दिल्ली सरकार, भूमिगत पैदल पार पथ,
## SUBWAY, the stair pictogram at each end; tools/assets/prop_faces_street.mjs subway_entry_face.png). The mouth at +X is
## shut by a collapsible iron grille with a padlock (the subway is walkable only from P3-015), a teal lintel sheet over
## it. The stair itself is not drawn: the ground is not cut (the map is locked), so the grille closes the mouth and the
## bars show the landing. The front (-Z) faces the road.
## Wear recipe: the teal paint chalky and chipped at the posts' feet (kick band 0.3 m), rust runs from the gutters and
## the bar feet, grime and splash to 0.4 m on the panels, the plinth stained and chipped at its edge, the board faded
## with dust on its lower half.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PF := preload("res://world/props/prop_finish.gd")
const SOURCE := "code_model"
const LOD_M := [45.0, 140.0, 360.0]
const SHADOW := [true, true, false]
const OPTS := {
	"concrete_precast": {"piece": [1.2, 0.6], "wear": 0.85, "contact": 1, "age": [3.0, 0.32, 0.55, 0.75]},
	"metal_painted": {"wear": 0.6, "contact": 1, "age": [6.0, 0.4, 0.7, 0.65], "marks": [0.3, 0.0, 1.1, 0.0]},
	"metal_galvanised": {"wear": 0.65, "contact": 1, "age": [4.0, 0.35, 0.6, 0.6]},
	"print_sign": {"wear": 0.55, "fade": 0.4, "sheen": 0.8, "tone2": Color("#8d8f8c")},
	"emit_lamp_head": {"body": Color("#e6e4dc")},
}
## (round 2, critic 2026-12-02: no night source) the tube batten on two arms over the board's face: lit at night, it
## lights the board and the walk in front of the shed (dressing.gd gives the nearest heads a real light).
const LIGHTS := [Vector3(0.0, 3.66, -1.92)]
const LIGHT := {"energy": 1.2, "range": 8.0, "color": Color(0.95, 0.97, 1.0)}
const COLLISION := {"shape": "box", "size": [6.2, 2.9, 2.6], "centre": [0.0, 1.45, 0.0]}
const IMAGES := {"print_sign": "subway_entry_face.png"}
const HX := 3.0
const HZ := 1.2
const PH := 0.18
const SHEET_H := 1.15
const EAVE := 2.55
const CROWN := 2.9
const TEAL := Color("#2f7f86")
const IRON := Color("#2b2d2c")
const BOARD_BLUE := Color("#1d3f8f")
const POSTS_X := [-2.95, -0.98, 0.98, 2.95]
## The board over the road side eave: centre x, half width, bottom and top.
const BW := 1.1
const BY0 := 2.78
const BY1 := 3.53


static func build(lod: int) -> PM:
	var m := PM.new()
	var e := 0.012 if lod == 0 else 0.0
	m.use("concrete_precast")
	m.box(Vector3(-HX - 0.1, 0.0, -HZ - 0.08), Vector3(HX + 0.1, PH, HZ + 0.08), 0.02 if lod < 2 else 0.0)
	m.use("metal_painted", TEAL)
	for x: float in POSTS_X:
		for z: float in [-HZ, HZ]:
			m.box(Vector3(x - 0.04, PH, z - 0.04), Vector3(x + 0.04, EAVE + 0.02, z + 0.04), e * 0.5)
	# the long side panels and the back panel, to 1.15 m, a step inside the posts' faces
	for z: float in [-HZ, HZ]:
		m.box(Vector3(-HX + 0.04, PH, z - 0.015), Vector3(HX - 0.04, SHEET_H, z + 0.015), 0.0, false, true)
	m.box(Vector3(-HX - 0.015, PH, -HZ + 0.04), Vector3(-HX + 0.015, SHEET_H, HZ - 0.04), 0.0, false, true)
	if lod < 2:
		# a top rail over the sheet and a rail under the eave, all round but the mouth
		for z: float in [-HZ, HZ]:
			m.box(Vector3(-HX + 0.04, SHEET_H, z - 0.03), Vector3(HX - 0.04, SHEET_H + 0.05, z + 0.03), e * 0.3)
			m.box(Vector3(-HX + 0.04, EAVE - 0.08, z - 0.03), Vector3(HX - 0.04, EAVE, z + 0.03), e * 0.3)
		m.box(Vector3(-HX - 0.03, SHEET_H, -HZ + 0.04), Vector3(-HX + 0.03, SHEET_H + 0.05, HZ - 0.04), e * 0.3)
		_bars(m, lod)
	_roof(m, lod)
	_board(m, lod)
	_grille(m, lod)
	return m


## Upright bars from the sheet's top rail to the eave rail (12 cm apart at level 0, 36 cm at level 1).
static func _bars(m: PM, lod: int) -> void:
	m.use("metal_painted", TEAL.darkened(0.15))
	var step := 0.12 if lod == 0 else 0.36
	var y0 := SHEET_H + 0.05
	var y1 := EAVE - 0.08
	for z: float in [-HZ, HZ]:
		var x := -HX + 0.1
		while x < HX - 0.08:
			if absf(x - POSTS_X[1]) > 0.06 and absf(x - POSTS_X[2]) > 0.06:
				m.box(Vector3(x - 0.008, y0, z - 0.008), Vector3(x + 0.008, y1, z + 0.008), 0.0, false, false)
			x += step
	var zz := -HZ + 0.12
	while zz < HZ - 0.08:
		m.box(Vector3(-HX - 0.008, y0, zz - 0.008), Vector3(-HX + 0.008, y1, zz + 0.008), 0.0, false, false)
		zz += step


## The barrel roof across the shed (z), straight along it (x), with its underside and the gutters on the eaves.
static func _roof(m: PM, lod: int) -> void:
	m.use("metal_painted", TEAL.lightened(0.08))
	var n := 4 if lod < 2 else 2
	var rz := HZ + 0.15
	var t := 0.025
	var x0 := -HX - 0.2
	var x1 := HX + 0.2
	var arc := []
	for k in n + 1:
		var u := -1.0 + 2.0 * float(k) / n
		arc.append(Vector2(u * rz, EAVE + (CROWN - EAVE) * (1.0 - u * u)))
	# each segment's up, then each point's (the mean of its segments'), so the underside and the end caps share edges
	var ups := []
	for k in n:
		var d := ((arc[k + 1] as Vector2) - (arc[k] as Vector2)).normalized()
		ups.append(Vector3(0.0, absf(d.x), -d.y * signf(d.x)).normalized())
	var top := []
	var under := []
	for k in n + 1:
		var u: Vector3 = ((ups[maxi(k - 1, 0)] as Vector3) + (ups[mini(k, n - 1)] as Vector3)).normalized()
		var p := Vector3(0.0, (arc[k] as Vector2).y, (arc[k] as Vector2).x)
		top.append(p)
		under.append(p - u * t)
	for k in n:
		var up: Vector3 = ups[k]
		var pa: Vector3 = top[k]
		var pb: Vector3 = top[k + 1]
		var qa: Vector3 = under[k]
		var qb: Vector3 = under[k + 1]
		m.face([Vector3(x0, 0, 0) + pa, Vector3(x0, 0, 0) + pb, Vector3(x1, 0, 0) + pb, Vector3(x1, 0, 0) + pa], up)
		m.face([Vector3(x0, 0, 0) + qa, Vector3(x1, 0, 0) + qa, Vector3(x1, 0, 0) + qb, Vector3(x0, 0, 0) + qb], -up)
		for sx: float in [-1.0, 1.0]:
			var xx := x0 if sx < 0.0 else x1
			m.face([Vector3(xx, 0, 0) + pa, Vector3(xx, 0, 0) + qa, Vector3(xx, 0, 0) + qb, Vector3(xx, 0, 0) + pb], Vector3(sx, 0, 0))
	if lod == 2:
		return
	# the gutters along the eaves, a little rust run from each end
	m.use("metal_galvanised")
	for sz: float in [-1.0, 1.0]:
		var z := sz * (rz + 0.04)
		m.box(Vector3(x0 + 0.012, EAVE - 0.1, z - 0.05), Vector3(x1 - 0.012, EAVE - 0.01, z + 0.05), e_of(lod), true)
	# the arched end ribs over the mouth and the back
	m.use("metal_painted", TEAL)
	for x: float in [-HX, HX]:
		var rib := PackedVector3Array()
		for p: Vector2 in arc:
			rib.append(Vector3(x, p.y - 0.05, p.x * 0.95))
		m.tube(rib, 0.03, 5 if lod == 0 else 3, true)


static func e_of(lod: int) -> float:
	return 0.006 if lod == 0 else 0.0


## The blue board on two posts over the road side eave: its face to the road (-Z), its back bare galvanised.
static func _board(m: PM, lod: int) -> void:
	var z := -HZ - 0.32
	m.use("metal_galvanised")
	for x: float in [-0.7, 0.7]:
		m.box(Vector3(x - 0.03, EAVE - 0.3, z + 0.04), Vector3(x + 0.03, BY1 - 0.05, z + 0.1), e_of(lod))
		if lod < 2:
			# the bracket from the post to the eave rail
			m.box(Vector3(x - 0.02, EAVE - 0.07, z + 0.07), Vector3(x + 0.02, EAVE - 0.02, -HZ - 0.02), 0.0)
	m.use("metal_painted", BOARD_BLUE)
	m.box(Vector3(-BW, BY0, z), Vector3(BW, BY1, z + 0.035), e_of(lod), true)
	m.use("print_sign")
	var zf := z - PF.LIFT
	m.picture(Vector3(BW - 0.02, BY0 + 0.02, zf), Vector3(-BW + 0.02, BY0 + 0.02, zf), Vector3(-BW + 0.02, BY1 - 0.02, zf), Vector3(BW - 0.02, BY1 - 0.02, zf), Vector3.FORWARD)
	if lod == 2:
		return
	# the tube light: two arms off the board's posts out over its face, a white channel, the milky tube, the flex
	var c: Vector3 = LIGHTS[0]
	m.use("metal_galvanised")
	for x: float in [-0.7, 0.7]:
		m.tube(PackedVector3Array([Vector3(x, BY1 - 0.12, z + 0.07), Vector3(x, BY1 + 0.08, z + 0.07), Vector3(x * 0.85, c.y + 0.05, c.z + 0.02)]), 0.014, 5 if lod == 0 else 3, true)
	m.use("metal_painted", Color("#d9d7cf"))
	m.box(Vector3(c.x - 0.64, c.y + 0.016, c.z - 0.035), Vector3(c.x + 0.64, c.y + 0.055, c.z + 0.035), e_of(lod), true)
	m.use("emit_lamp_head")
	m.push(Transform3D(Basis(Vector3.FORWARD, PI * 0.5), Vector3(c.x, c.y, c.z)))
	m.lathe(PackedVector2Array([Vector2(0.0, -0.6), Vector2(0.015, -0.6), Vector2(0.015, 0.6), Vector2(0.0, 0.6)]), 8 if lod == 0 else 5, true)
	m.pop()


## The shut collapsible grille at the mouth (+X): flat uprights in pairs, the scissor bars between them at level 0,
## top and bottom channels, a padlock on its hasp; a teal lintel sheet over it to the eave.
static func _grille(m: PM, lod: int) -> void:
	var x := HX + 0.02
	var y0 := PH
	var y1 := 2.2
	m.use("metal_painted", TEAL)
	m.box(Vector3(x - 0.015, y1 + 0.006, -HZ + 0.04), Vector3(x + 0.015, EAVE - 0.006, HZ - 0.04), 0.0, true, true)
	m.use("metal_painted", IRON)
	m.box(Vector3(x - 0.03, y0, -HZ + 0.04), Vector3(x + 0.03, y0 + 0.05, HZ - 0.04), e_of(lod))
	m.box(Vector3(x - 0.03, y1 - 0.06, -HZ + 0.04), Vector3(x + 0.03, y1, HZ - 0.04), e_of(lod))
	if lod == 2:
		m.box(Vector3(x - 0.004, y0 + 0.05, -HZ + 0.04), Vector3(x + 0.004, y1 - 0.06, HZ - 0.04))
		return
	var step := 0.11 if lod == 0 else 0.22
	var zs := []
	var z := -HZ + 0.1
	while z < HZ - 0.06:
		zs.append(z)
		m.box(Vector3(x - 0.012, y0 + 0.05, z - 0.01), Vector3(x + 0.012, y1 - 0.06, z + 0.01), 0.0, false, false)
		z += step
	if lod == 0:
		# the scissor bars: three crossings up each bay
		for k in zs.size() - 1:
			var za: float = zs[k]
			var zb: float = zs[k + 1]
			for r in 3:
				var ya := y0 + 0.15 + float(r) * 0.62
				var yb := ya + 0.55
				m.tube(PackedVector3Array([Vector3(x + 0.016, ya, za), Vector3(x + 0.016, yb, zb)]), 0.006, 4, false)
				m.tube(PackedVector3Array([Vector3(x + 0.022, yb, za), Vector3(x + 0.022, ya, zb)]), 0.006, 4, false)
		# the hasp and the padlock at the meeting uprights
		m.use("metal_galvanised")
		m.box(Vector3(x + 0.02, 1.0, -0.08), Vector3(x + 0.05, 1.07, 0.08), 0.004)
		# a big brass padlock (70 by 90 mm) on the hasp, its steel shackle through the hasp's eye
		m.tube(PackedVector3Array([Vector3(x + 0.07, 0.96, -0.022), Vector3(x + 0.07, 1.045, -0.022), Vector3(x + 0.07, 1.07, 0.0), Vector3(x + 0.07, 1.045, 0.022), Vector3(x + 0.07, 0.96, 0.022)]), 0.006, 6, false)
		m.use("metal_painted", Color("#9a7a3a"))
		m.box(Vector3(x + 0.05, 0.86, -0.035), Vector3(x + 0.09, 0.96, 0.035), 0.006)

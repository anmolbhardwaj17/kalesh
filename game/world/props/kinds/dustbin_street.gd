## Street dustbin, the MCD twin bin (P2-156, plan PD-01 no. 25; "Dustbins near Necklace Road", Wikimedia Commons,
## 2023-05-01, the closest dated photo of the type): two steel bins, D shaped in plan (a flat back on the frame, a round
## front), 0.4 m wide and 0.6 m tall, open at the top with a rolled rim, hung side by side on a frame bar from one
## square steel post 1.0 m tall set in a small concrete pad. Blue for dry waste, green for wet; each carries its band in
## Hindi and English with the MCD roundel (tools/assets/prop_faces_street.mjs). Litter at the foot (a cup, wrappers).
## Wear recipe (the painted metal of the striped bollard and the barricade, which passed): the paint chipped at the rims
## and the front where bins are kicked (kick band), stains run down from the rim (runs), grime and splash to 0.4 m, the
## post rubbed at hand height, the pad stained dark round its foot.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const SOURCE := "code_model"
const LOD_M := [22.0, 60.0, 160.0]
const SHADOW := [true, true, false]
const OPTS := {
	"metal_painted": {"wear": 0.75, "contact": 1, "age": [4.0, 0.4, 0.8, 0.7], "marks": [0.45, 0.0, 0.95, 0.0]},
	"concrete_precast": {"piece": [3.0, 3.0], "wear": 0.8, "contact": 1, "age": [3.0, 0.3, 0.5, 0.85]},
	"print_sign": {"wear": 0.7, "fade": 0.45, "sheen": 0.3, "tone2": Color("#7f7b70")},
	"plastic_moulded": {"wear": 0.4, "contact": 0},
}
const COLLISION := {"shape": "box", "size": [0.96, 1.0, 0.36], "centre": [0.0, 0.5, -0.12]}
const BAKE := {"lods": [0], "texel": 0.01, "scale": [3], "cage": 0.008, "ao": 0.15, "height": 0.004, "crease": 40, "ground": true}
const IMAGES := {"print_sign": "dustbin_labels.png"}
const R := 0.2
const Y0 := 0.32
const Y1 := 0.92
const ZB := -0.04
## The two bins: [x of the centre, tint, uv row of its band].
const BINS := [[-0.23, Color("#2a5d9a"), 0.0], [0.23, Color("#2f7340"), 0.5]]
const BLACK := Color("#262626")


static func build(lod: int) -> PM:
	return _draw(PM.new(), lod)


## The high build for the bake (BAKE): the game level itself, so the bake gives it its occlusion (the ground, the
## crevices and the parts on each other), its curvature (chips on the arrises) and smooth normals across the chamfers.
static func high() -> PH:
	return _draw(PH.new(), 0) as PH


static func _draw(m: PM, lod: int) -> PM:
	if lod == 2:
		# far: the post and two blocks
		m.use("metal_painted", BLACK)
		m.box(Vector3(-0.025, 0.0, 0.035), Vector3(0.025, 1.0, 0.085))
		for b: Array in BINS:
			m.use("metal_painted", b[1])
			m.box(Vector3(float(b[0]) - R, Y0, ZB - R), Vector3(float(b[0]) + R, Y1, ZB))
		return m
	m.use("concrete_precast")
	m.box(Vector3(-0.14, 0.0, -0.06), Vector3(0.14, 0.06, 0.18), 0.012)
	m.use("metal_painted", BLACK)
	m.box(Vector3(-0.025, 0.06, 0.035), Vector3(0.025, 1.0, 0.085), 0.004 if lod == 0 else 0.0)
	# the frame bar the bins hang on
	m.box(Vector3(-0.47, Y1 - 0.12, ZB), Vector3(0.47, Y1 - 0.08, 0.035), 0.004 if lod == 0 else 0.0, true)
	for b: Array in BINS:
		m.use("metal_painted", b[1])
		_bin(m, float(b[0]), lod)
		if lod < 2:
			m.use("print_sign")
			_band(m, float(b[0]), float(b[2]), lod)
	if lod == 0:
		m.use("plastic_moulded")
		for l: Array in [[Vector3(-0.32, 0.005, -0.22), 0.05, Color("#e9e4d6")], [Vector3(0.2, 0.005, -0.21), 0.04, Color("#c63c2f")], [Vector3(0.36, 0.005, 0.05), 0.035, Color("#d8b13a")]]:
			m.tint(l[2])
			var c: Vector3 = l[0]
			var s: float = l[1]
			m.face([c + Vector3(-s, 0, -s * 0.6), c + Vector3(s, 0, -s * 0.4), c + Vector3(s * 0.8, 0.004, s * 0.6), c + Vector3(-s * 0.7, 0.003, s * 0.5)], Vector3.UP)
	return m


## A D bin at x: its plan ring (a flat back at ZB, a round front), a little wider at the top; outer wall, the floor,
## and (near levels) the inner wall and the rolled rim, so its open top shows its inside.
static func _bin(m: PM, cx: float, lod: int) -> void:
	var k: int = [6, 4, 2][lod]
	var ring := PackedVector2Array()
	for j in k + 1:
		var a := PI * float(j) / k
		ring.append(Vector2(cx + cos(a) * R, ZB - sin(a) * R))
	var top := 1.06
	var outer := []
	var inner := []
	for p: Vector2 in ring:
		var q := Vector2(cx, ZB) + (p - Vector2(cx, ZB)) * top
		outer.append([Vector3(p.x, Y0, p.y), Vector3(q.x, Y1, q.y)])
		var qi := Vector2(cx, ZB) + (p - Vector2(cx, ZB)) * (top - 0.06)
		inner.append(Vector3(qi.x, Y1 - 0.01, qi.y))
	for j in ring.size() - 1:
		var a0: Array = outer[j]
		var a1: Array = outer[j + 1]
		var nm := Vector3(cos(PI * (j + 0.5) / k), 0.0, -sin(PI * (j + 0.5) / k))
		m.face([a0[0], a1[0], a1[1], a0[1]], nm)
	# the floor and the back
	var fl := []
	for j in range(ring.size() - 1, -1, -1):
		fl.append((outer[j] as Array)[0])
	m.face(fl, Vector3.DOWN)
	m.face([(outer[0] as Array)[0], (outer[k] as Array)[0], (outer[k] as Array)[1], (outer[0] as Array)[1]], Vector3.BACK)
	if lod == 2:
		var lid := []
		for j in ring.size():
			lid.append((outer[j] as Array)[1])
		m.face(lid, Vector3.UP)
		return
	for j in ring.size() - 1:
		var t0: Vector3 = (outer[j] as Array)[1]
		var t1: Vector3 = (outer[j + 1] as Array)[1]
		var i0: Vector3 = inner[j]
		var i1: Vector3 = inner[j + 1]
		# the rim, then the inside down to the rubbish 0.35 m below it
		m.face([t0, t1, i1, i0], Vector3.UP)
		var nm := -Vector3(cos(PI * (j + 0.5) / k), 0.0, -sin(PI * (j + 0.5) / k))
		m.face([i0, i1, i1 + Vector3(0, -0.35, 0), i0 + Vector3(0, -0.35, 0)], nm)
	var bottom := []
	for j in ring.size():
		bottom.append((inner[j] as Vector3) + Vector3(0, -0.35, 0))
	m.tint(Color("#3a3328"))
	m.face(bottom, Vector3.UP)


## The band round the bin's front, from 0.5 to 0.7 m: one quad on each of the wall's middle facets (the same corners,
## so the wall never pokes through it), a layer step (4 mm) out along the facet's normal; its picture across them, left
## to right as the reader sees it (+X is their left).
static func _band(m: PM, cx: float, row: float, lod: int) -> void:
	var k: int = [6, 4, 2][lod]
	var j0: int = 1
	var j1: int = k - 1
	var y0 := 0.5
	var y1 := 0.7
	var g0 := lerpf(1.0, 1.06, (y0 - Y0) / (Y1 - Y0)) * R
	var g1 := lerpf(1.0, 1.06, (y1 - Y0) / (Y1 - Y0)) * R
	for j in range(j0, j1):
		var t0 := float(j - j0) / (j1 - j0)
		var t1 := float(j - j0 + 1) / (j1 - j0)
		var a0 := PI * float(j) / k
		var a1 := PI * float(j + 1) / k
		var nm := Vector3(cos((a0 + a1) * 0.5), 0.0, -sin((a0 + a1) * 0.5))
		var off := nm * 0.004
		var p00 := Vector3(cx + cos(a0) * g0, y0, ZB - sin(a0) * g0) + off
		var p10 := Vector3(cx + cos(a1) * g0, y0, ZB - sin(a1) * g0) + off
		var p11 := Vector3(cx + cos(a1) * g1, y1, ZB - sin(a1) * g1) + off
		var p01 := Vector3(cx + cos(a0) * g1, y1, ZB - sin(a0) * g1) + off
		m.picture(p00, p10, p11, p01, nm, Rect2(t0, row, t1 - t0, 0.5))

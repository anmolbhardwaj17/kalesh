## Tea stall, a chai tapri (P2-156, plan PD-01 no. 23; "20191205 masala chai seller in Old Delhi", Wikimedia Commons,
## and the stalls of the corridor): a wooden counter 1.5 by 0.75 m and 0.9 m high with a blue tin sheet over its front, on it a single
## burner gas stove with the big aluminium patila of chai on the boil, a dented kettle, a row of small glasses, three
## glass jars of biscuits and rusk with red lids; the stall's yellow tin board (राजू टी स्टॉल, the goods, a number) on
## two pipes over the back edge; the red gas cylinder on the ground beside it and a plank bench for the customers. Faces
## the road (-Z): the chaiwala stands behind it.
## Wear recipe: the counter top black with tea rings and soot by the stove and polished by hands at its front edge
## (hand band), kicked and splashed at its foot; aluminium dull, sooty at the pan's foot; the cylinder chipped; the board
## faded with soot on its top strip (the print).
## Round 3 (P2-160 round 2; critic: "no soot on the counter, no tea stains, no chips; kettle, jars, glasses small; no
## flame or bulb glow at night"): the stove stands on a tin plate black with soot, soot climbs the board over it (the
## print), two dried tea spills on the top by the tray, a stack of clean glasses upside down beside the kettle, the gas
## flame a blue ring under the patila (lit day and night, emit_glow), and a hand painted price on the tin front.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const SOURCE := "code_model"
const LOD_M := [30.0, 90.0, 220.0]
const SHADOW := [true, true, false]
const OPTS := {
	"wood_plank": {"tone": Color("#6e4f35"), "tone2": Color("#3e2b1c"), "piece": [1.5, 0.18], "wear": 0.95, "contact": 1, "age": [3.5, 0.4, 0.6, 0.9], "marks": [0.3, 0.0, 0.88, 0.0]},
	"metal_painted": {"wear": 0.6, "contact": 1, "age": [5.0, 0.35, 0.5, 0.65], "marks": [0.3, 0.0, 0.0, 0.0]},
	"metal_galvanised": {"tone": Color("#9a9a96"), "wear": 0.6, "contact": 0, "age": [5.0, 0.0, 0.3, 0.7]},
	"kit_glass": {"wear": 0.4},
	"plastic_moulded": {"wear": 0.4, "contact": 0},
	"print_sign": {"wear": 0.65, "fade": 0.4, "sheen": 0.4, "tone2": Color("#8b8276")},
	"emit_lamp_head": {"body": Color("#e9e4d6")},
	"emit_glow": {"energy": 2.5},
}
## The board's print fills the top 0.75 of tea_stall_board.png; the price painted on the tin front is the strip under it.
const UV_BOARD := Rect2(0.0, 0.0, 1.0, 0.75)
const UV_PRICE := Rect2(0.0, 0.75, 1.0, 0.25)
## (P2-160) The bare bulb over the counter, hung on its flex from a rod bent forward off the board's west pipe: lit at
## night (dressing.gd gives the nearest heads a real light), the glow every chai stall has after dark.
const LIGHTS := [Vector3(-0.9, 1.72, 0.02)]
const LIGHT := {"energy": 1.0, "range": 5.0}
const COLLISION := {"shape": "box", "size": [3.0, 1.0, 0.8], "centre": [0.17, 0.5, 0.0]}
const BAKE := {"lods": [0], "texel": 0.02, "scale": [3], "cage": 0.01, "ao": 0.2, "height": 0.004, "crease": 40, "ground": true}
const IMAGES := {"print_sign": "tea_stall_board.png"}
## The counter: x from CX0 to CX1, z from -CD to CD, top at CH.
const CX0 := -1.0
const CX1 := 0.5
const CD := 0.375
const CH := 0.9
const BLACK := Color("#232323")
const RED := Color("#b0291f")


static func build(lod: int) -> PM:
	return _draw(PM.new(), lod)


## The high build for the bake (BAKE): the game level itself, so the bake gives it its occlusion (the ground, the
## crevices and the parts on each other), its curvature (chips on the arrises) and smooth normals across the chamfers.
static func high() -> PH:
	return _draw(PH.new(), 0) as PH


static func _draw(m: PM, lod: int) -> PM:
	_counter(m, lod)
	_board(m, lod)
	_bench(m, lod)
	if lod < 2:
		_cylinder(m, lod)
		_stove(m, lod)
	if lod == 0:
		_wares(m)
	if lod < 2:
		_bulb(m, lod)
	return m


## (P2-160) The rod off the west pipe's top, bent forward over the counter, the flex down from it and the bulb in its
## holder; the flex runs back along the rod and down the pipe.
static func _bulb(m: PM, lod: int) -> void:
	var c: Vector3 = LIGHTS[0]
	var top := Vector3(CX0 + 0.1, 1.98, CD - 0.03)
	m.use("metal_painted", BLACK)
	m.tube(PackedVector3Array([top, top + Vector3(0.0, 0.06, -0.08), Vector3(c.x, 2.04, c.z + 0.04), Vector3(c.x, 2.0, c.z)]), 0.008, 4 if lod == 0 else 3, false)
	if lod == 0:
		m.use("plastic_moulded", Color("#222222"))
		m.tube(PackedVector3Array([Vector3(c.x, 2.0, c.z), Vector3(c.x + 0.006, 1.88, c.z), Vector3(c.x, c.y + 0.11, c.z)]), 0.0028, 3, false)
		m.push(Transform3D(Basis.IDENTITY, c + Vector3(0.0, 0.055, 0.0)))
		m.prism(6, 0.016, 0.016, 0.0, 0.05, 0.0, true)
		m.pop()
	m.use("emit_lamp_head")
	m.push(Transform3D(Basis.IDENTITY, c))
	m.lathe(PackedVector2Array([Vector2(0.0, -0.035), Vector2(0.025, -0.02), Vector2(0.03, 0.005), Vector2(0.014, 0.04), Vector2(0.014, 0.06)]), 8 if lod == 0 else 5, true)
	m.pop()


static func _counter(m: PM, lod: int) -> void:
	m.use("wood_plank")
	m.box(Vector3(CX0, 0.0, -CD + 0.02), Vector3(CX1, CH - 0.04, CD), 0.01 if lod == 0 else 0.0)
	# the top, overhanging the front by 4 cm
	m.box(Vector3(CX0 - 0.02, CH - 0.04, -CD - 0.04), Vector3(CX1 + 0.02, CH, CD + 0.02), 0.01 if lod < 2 else 0.0, true)
	if lod == 0:
		# the painted tin sheet nailed over the front (blue, as the tapris of the lanes), a step proud of the planks
		m.use("metal_painted", Color("#2f5f8c"))
		m.box(Vector3(CX0 + 0.025, 0.07, -CD + 0.008), Vector3(CX1 - 0.025, CH - 0.07, -CD + 0.02), 0.004)
		m.use("wood_plank")
		# a skirting plank kicked at the foot
		m.box(Vector3(CX0, 0.0, -CD + 0.004), Vector3(CX1, 0.05, -CD + 0.02), 0.004)


static func _board(m: PM, lod: int) -> void:
	m.use("metal_painted", BLACK)
	var z := CD - 0.03
	var n: int = [6, 4, 3][lod]
	for x: float in [CX0 + 0.1, CX1 - 0.1]:
		m.tube(PackedVector3Array([Vector3(x, CH, z), Vector3(x, 2.0, z)]), 0.016, n, true)
	if lod < 2:
		var bc := (CX0 + CX1) * 0.5
		m.box(Vector3(bc - 0.52, 1.58, z - 0.032), Vector3(bc + 0.52, 1.99, z - 0.016), 0.004 if lod == 0 else 0.0)
	m.use("print_sign")
	var zf := z - 0.036
	var c := (CX0 + CX1) * 0.5
	# faces the road: the reader's left is world +X
	m.picture(Vector3(c + 0.5, 1.6, zf), Vector3(c - 0.5, 1.6, zf), Vector3(c - 0.5, 1.975, zf), Vector3(c + 0.5, 1.975, zf), Vector3.FORWARD, UV_BOARD)
	if lod == 0:
		# the price painted on the blue tin front, a 4 mm step proud of the sheet (layers.gd)
		var zt := -CD + 0.004
		m.picture(Vector3(0.25, 0.42, zt), Vector3(-0.75, 0.42, zt), Vector3(-0.75, 0.67, zt), Vector3(0.25, 0.67, zt), Vector3.FORWARD, UV_PRICE)


static func _bench(m: PM, lod: int) -> void:
	m.use("wood_plank")
	m.box(Vector3(0.7, 0.4, -0.18), Vector3(1.7, 0.45, 0.12), 0.008 if lod == 0 else 0.0, true)
	if lod == 2:
		return
	for x: float in [0.78, 1.62]:
		m.box(Vector3(x - 0.04, 0.0, -0.14), Vector3(x + 0.04, 0.4, 0.08), 0.004 if lod == 0 else 0.0)


static func _cylinder(m: PM, lod: int) -> void:
	m.use("metal_painted", RED)
	var n: int = [14, 8, 6][lod]
	m.push(Transform3D(Basis.IDENTITY, Vector3(-1.2, 0.0, 0.1)))
	var prof := PackedVector2Array([Vector2(0.13, 0.0), Vector2(0.15, 0.02), Vector2(0.155, 0.08), Vector2(0.155, 0.48), Vector2(0.13, 0.56), Vector2(0.05, 0.6), Vector2(0.0, 0.6)])
	if lod == 1:
		prof = PackedVector2Array([Vector2(0.15, 0.0), Vector2(0.155, 0.48), Vector2(0.06, 0.6), Vector2(0.0, 0.6)])
	m.lathe(prof, n, true, 0.0, false)
	if lod == 0:
		# the collar ring with its handle holes (a ring of plate) and the valve
		m.lathe(PackedVector2Array([Vector2(0.09, 0.56), Vector2(0.1, 0.6), Vector2(0.1, 0.7), Vector2(0.085, 0.7)]), 12, false)
		m.use("metal_galvanised")
		m.prism(6, 0.025, 0.025, 0.6, 0.66, 0.0, false)
		# its hose to the stove
		m.use("plastic_moulded", Color("#c53f2a"))
		m.tube(PackedVector3Array([Vector3(0.0, 0.65, 0.0), Vector3(0.08, 0.75, -0.05), Vector3(0.25, 0.85, -0.12), Vector3(0.42, 0.9, -0.14)]), 0.008, 4, false)
	m.pop()


static func _stove(m: PM, lod: int) -> void:
	m.use("metal_painted", BLACK)
	var sc := Vector3(-0.6, CH, 0.02)
	if lod == 0:
		# the tin plate under the stove, black with soot and spilt chai, 4 mm on the top
		m.use("metal_painted", Color("#171412"))
		m.box(sc + Vector3(-0.3, 0.0, -0.27), sc + Vector3(0.28, 0.004, 0.25), 0.0, false)
		m.use("metal_painted", BLACK)
		sc.y += 0.004
	m.box(sc + Vector3(-0.2, 0.0, -0.18), sc + Vector3(0.2, 0.1, 0.18), 0.008 if lod == 0 else 0.0, true)
	if lod == 0:
		# the gas flame: a blue ring of tongues on the burner under the patila, lit day and night
		m.use("emit_glow", Color("#4f7dff"))
		m.push(Transform3D(Basis.IDENTITY, sc + Vector3(0.0, 0.1, 0.0)))
		m.prism(10, 0.085, 0.05, 0.0, 0.019, 0.0, true, 0.0, false)
		m.pop()
	var n: int = [16, 8, 6][lod]
	# the burner's pan supports and the patila of chai on it
	m.use("metal_galvanised")
	m.push(Transform3D(Basis.IDENTITY, sc + Vector3(0.0, 0.1, 0.0)))
	var pan := PackedVector2Array([Vector2(0.0, 0.02), Vector2(0.15, 0.02), Vector2(0.17, 0.04), Vector2(0.18, 0.22), Vector2(0.19, 0.235), Vector2(0.175, 0.235), Vector2(0.165, 0.2)])
	if lod == 1:
		pan = PackedVector2Array([Vector2(0.0, 0.02), Vector2(0.17, 0.03), Vector2(0.18, 0.235), Vector2(0.0, 0.235)])
	m.lathe(pan, n, true, 0.0, lod == 0)
	if lod == 0:
		# the chai in it, milky brown, 3 cm under the rim
		m.use("plastic_moulded", Color("#9a6a3c"))
		m.lathe(PackedVector2Array([Vector2(0.172, 0.2), Vector2(0.0, 0.205)]), n, true)
	m.pop()


## The kettle, the glasses, the jars of biscuits and rusk, a steel tray.
static func _wares(m: PM) -> void:
	m.use("metal_galvanised")
	var kc := Vector3(-0.25, CH, -0.12)
	m.push(Transform3D(Basis.IDENTITY, kc))
	m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.09, 0.0), Vector2(0.11, 0.06), Vector2(0.1, 0.13), Vector2(0.05, 0.17), Vector2(0.04, 0.19), Vector2(0.0, 0.2)]), 12, true, 0.0, false)
	m.tube(PackedVector3Array([Vector3(0.08, 0.05, 0.0), Vector3(0.16, 0.12, 0.0), Vector3(0.2, 0.17, 0.0)]), 0.012, 5, false)
	m.tube(PackedVector3Array([Vector3(-0.05, 0.16, 0.0), Vector3(-0.02, 0.26, 0.0), Vector3(0.05, 0.25, 0.0), Vector3(0.06, 0.16, 0.0)]), 0.007, 4, false)
	m.pop()
	# the steel tray with five small glasses (the cutting chai's), one empty
	m.box(Vector3(0.0, CH, -0.28), Vector3(0.34, CH + 0.012, -0.06), 0.004)
	for k in 5:
		var gc := Vector3(0.05 + (k % 3) * 0.12, CH + 0.012, -0.22 + (k / 3) * 0.11)
		# glass with tea in it reads the tea's colour (the library glass is not see through); the last one is empty
		m.use("kit_glass", Color("#a8764a") if k < 4 else Color("#9aa39a"))
		m.push(Transform3D(Basis.IDENTITY, gc))
		m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.024, 0.0), Vector2(0.032, 0.085), Vector2(0.029, 0.085)]), 8, true, 0.0, false)
		m.pop()
	# a stack of clean glasses upside down beside the kettle, ready for the next round
	m.use("kit_glass", Color("#c9cfc8"))
	m.push(Transform3D(Basis.IDENTITY, Vector3(-0.02, CH, -0.06)))
	m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.032, 0.0), Vector2(0.03, 0.03), Vector2(0.034, 0.035), Vector2(0.032, 0.07), Vector2(0.036, 0.075),
		Vector2(0.034, 0.11), Vector2(0.024, 0.125), Vector2(0.0, 0.125)]), 7, true, 0.0, false)
	m.pop()
	# two dried tea spills on the top by the tray, a 4 mm step proud of it
	m.use("plastic_moulded", Color("#4a2e18"))
	for sp: Vector3 in [Vector3(0.38, CH, -0.02), Vector3(-0.08, CH, -0.27)]:
		m.push(Transform3D(Basis(Vector3.UP, sp.x * 7.0).scaled(Vector3(1.0, 1.0, 0.7)), sp))
		m.prism(7, 0.05, 0.05, 0.0, 0.004, 0.0, true, 0.0)
		m.pop()
	# the jars: glass with red lids, biscuits and rusk inside
	var fills := [Color("#b98d55"), Color("#a6743f"), Color("#c7a467")]
	for k in 3:
		var jc := Vector3(0.2 - k * 0.2 - 0.25, CH, CD - 0.15)
		m.push(Transform3D(Basis.IDENTITY, jc + Vector3(0.45, 0.0, 0.0)))
		# the jar's glass reads its biscuits through it, a pale empty band at its shoulder
		m.use("kit_glass", fills[k])
		m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.075, 0.0), Vector2(0.078, 0.02), Vector2(0.078, 0.2), Vector2(0.06, 0.23), Vector2(0.05, 0.24)]), 10, true, 0.0, false)
		m.use("plastic_moulded", RED)
		m.lathe(PackedVector2Array([Vector2(0.056, 0.235), Vector2(0.058, 0.265), Vector2(0.0, 0.268)]), 10, true)
		m.pop()

## Delhi Police booth (P2-156, plan PD-01 no. 27; owner photo of Ajmeri Gate, Delhi, 2022 or later: the red and blue
## Delhi Police booth beside the gate; owner 2026-11-20: rebuilt from the Delhi photo, not the round Hyderabad kiosk).
## A steel box cabin 1.6 by 1.3 m on a concrete plinth 0.15 m high: dark blue panels to 1.05 m, red above to 2.3 m with a
## white trim between; a lean-to tin roof (galvanised grey) falling to the front, overhanging 0.2 to 0.3 m all round; on
## the front a window with bars on the left and the door on the right (a small window in it, a handle), the step in
## front of it; small barred windows in both sides; the force's tin board (दिल्ली पुलिस, DELHI POLICE, the badge) over
## the front; posters on the west side, the 112 sticker by the door, a junction box on the front. Faces the road (-Z).
## Its printed faces are tools/assets/prop_faces_street.mjs `policeBoothSvg`.
## Wear recipe (the electric pillar and the tea stall, which passed, and the baked method of P2-264): the red and blue
## paint chalky, dented and chipped to rust at the corners and round the door (hand band), rust running from the roof's
## edge and the window bars (runs), road grime to 0.5 m and splash on the plinth (kick band); the roof sheet's ribs and
## the joints dark with dust (the bake's cavity), its edge rusted; the glass dusty; the board and posters faded.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const SOURCE := "code_model"
const LOD_M := [40.0, 120.0, 300.0]
const SHADOW := [true, true, false]
const OPTS := {
	"concrete_precast": {"piece": [3.0, 3.0], "wear": 0.8, "contact": 1, "age": [3.0, 0.3, 0.5, 0.8]},
	"metal_painted": {"wear": 0.85, "contact": 1, "age": [4.0, 0.5, 0.9, 0.75], "marks": [0.45, 0.0, 1.1, 0.0]},
	"kit_glass": {"tone2": Color("#6f746f"), "wear": 0.6},
	"print_sign": {"wear": 0.7, "fade": 0.5, "sheen": 0.3, "tone2": Color("#8b8a84")},
	"emit_lamp_head": {"body": Color("#e6e4dc")},
}
## (P2-160) The tube light on the front wall over the window: lit at night, it lights the step and the walk in front (dressing.gd gives the nearest heads a real light).
const LIGHTS := [Vector3(-0.39, 1.885, -0.676)]
const LIGHT := {"energy": 1.1, "range": 6.0}
const COLLISION := {"shape": "box", "size": [1.7, 2.5, 1.4], "centre": [0.0, 1.25, 0.0]}
const BAKE := {"lods": [0], "texel": 0.02, "scale": [3], "cage": 0.012, "ao": 0.25, "height": 0.005, "crease": 40, "ground": true}
const IMAGES := {"print_sign": "police_booth_face.png"}
## The cabin: x from -HX to HX, z from -HZ (the front) to HZ, from the plinth top PY to TOP; the blue below MID.
const HX := 0.8
const HZ := 0.65
const PY := 0.15
const MID := 1.05
const TOP := 2.3
## The roof: its underside meets the front wall's top and rises SLOPE metres a metre to the back.
const SLOPE := 0.1
const BLUE := Color("#22397a")
const RED := Color("#a82a24")
const TRIM := Color("#d8d4c8")
const TIN := Color("#8d908c")
const DARK := Color("#2b2b2b")
## The glass: dark with the cabin behind it.
const GLASS := Color("#3e4746")
## The front window and the door: [x0, x1, y0, y1].
const WINDOW := [-0.66, -0.12, 1.15, 1.75]
const DOOR := [0.1, 0.7, PY, 1.98]


static func build(lod: int) -> PM:
	return _draw(PM.new(), lod, false)


## The high build for the bake (BAKE): the game level with the roof sheet's ribs as relief.
static func high() -> PH:
	return _draw(PH.new(), 0, true) as PH


static func _draw(m: PM, lod: int, hi: bool) -> PM:
	var e := 0.012 if lod == 0 else 0.0
	m.use("concrete_precast")
	m.box(Vector3(-HX - 0.05, 0.0, -HZ - 0.05), Vector3(HX + 0.05, PY, HZ + 0.05), 0.015 if lod < 2 else 0.0)
	# the body: blue below, red above, the white trim between, the walls up to the roof line at the sides and back
	m.use("metal_painted", BLUE)
	m.box(Vector3(-HX, PY, -HZ), Vector3(HX, MID, HZ), e)
	m.use("metal_painted", RED)
	m.box(Vector3(-HX, MID, -HZ), Vector3(HX, TOP, HZ), e)
	if lod < 2:
		_gables(m)
		m.use("metal_painted", TRIM)
		m.box(Vector3(-HX - 0.008, MID - 0.02, -HZ - 0.008), Vector3(HX + 0.008, MID + 0.02, HZ + 0.008), 0.004 if lod == 0 else 0.0)
	_roof(m, lod, hi)
	if lod == 2:
		return m
	if hi:
		_dents(m as PH)
	_front(m, lod)
	_board(m, lod)
	_tube(m, lod)
	if lod == 0:
		for sx: float in [-1.0, 1.0]:
			_side_window(m, sx)
		_posters(m)
	return m


## The dents of the high build (BAKE): a relief a millimetre off the blue of the front and the west side, pushed in
## where carts and bikes hit it, so the bake gives the game level the dents' shading and dust in them.
static func _dents(m: PH) -> void:
	m.use("metal_painted", BLUE)
	var front := func(x: float, y: float) -> float: return _dent(x, y, [Vector3(0.25, 0.35, 0.09), Vector3(0.95, 0.55, 0.12), Vector3(1.35, 0.25, 0.07)])
	m.relief(Vector3(HX - 0.02, PY + 0.02, -HZ - 0.001), Vector3(-(HX * 2.0 - 0.04), 0.0, 0.0), Vector3(0.0, MID - PY - 0.06, 0.0), Vector3.FORWARD, 160, 84, front)
	var side := func(x: float, y: float) -> float: return _dent(x, y, [Vector3(0.3, 0.4, 0.1), Vector3(0.9, 0.2, 0.08)])
	m.relief(Vector3(-HX - 0.001, PY + 0.02, -HZ + 0.02), Vector3(0.0, 0.0, HZ * 2.0 - 0.04), Vector3(0.0, MID - PY - 0.06, 0.0), Vector3.LEFT, 130, 84, side)


## The depth (minus: pushed in) at (x, y) of a panel with these dents [x, y, radius], 6 mm deep at their middle.
static func _dent(x: float, y: float, dents: Array) -> float:
	var h := 0.0
	for d: Vector3 in dents:
		var r := Vector2(x - d.x, (y - d.y) * 1.4).length() / d.z
		h = minf(h, -0.006 * exp(-r * r * 2.0))
	return h


## The roof line over a point at depth z (its underside).
static func _roof_y(z: float) -> float:
	return TOP + (z + HZ) * SLOPE


## The side walls' and the back wall's red up to the roof line (the lean-to's gables).
static func _gables(m: PM) -> void:
	m.use("metal_painted", RED)
	var yb := _roof_y(HZ)
	for sx: float in [-1.0, 1.0]:
		m.face([Vector3(sx * HX, TOP, -HZ), Vector3(sx * HX, TOP, HZ), Vector3(sx * HX, yb, HZ)], Vector3(sx, 0.0, 0.0))
	m.face([Vector3(HX, TOP, HZ), Vector3(-HX, TOP, HZ), Vector3(-HX, yb, HZ), Vector3(HX, yb, HZ)], Vector3.BACK)
	m.face([Vector3(-HX, TOP, -HZ), Vector3(HX, TOP, -HZ), Vector3(HX, yb, HZ), Vector3(-HX, yb, HZ)], Vector3.UP)


## The lean-to tin roof, overhanging 0.2 m at the sides and back and 0.3 m at the front, 2 cm thick with a turned-down
## edge; in the high build its ribs every 7.5 cm.
static func _roof(m: PM, lod: int, hi: bool) -> void:
	m.use("metal_painted", TIN)
	var z0 := -HZ - 0.3
	var z1 := HZ + 0.2
	var y0 := _roof_y(z0)
	var y1 := _roof_y(z1)
	var ang := atan(SLOPE)
	var mid := Vector3(0.0, (y0 + y1) * 0.5 + 0.01, (z0 + z1) * 0.5)
	var half := Vector2(HX + 0.2, (z1 - z0) * 0.5 / cos(ang))
	m.push(Transform3D(Basis(Vector3.RIGHT, -ang), mid))
	if hi:
		# the ribs run down the slope: a trapezoid rib 2 cm high every 7.5 cm over the sheet's top
		var ph := m as PH
		var rib := func(x: float, _y: float) -> float: return 0.018 * clampf(1.5 - absf(fposmod(x, 0.075) / 0.075 - 0.5) * 4.0, 0.0, 1.0)
		ph.relief(Vector3(-half.x, 0.01, half.y), Vector3(half.x * 2.0, 0.0, 0.0), Vector3(0.0, 0.0, -half.y * 2.0), Vector3.UP, 320, 24, rib)
		m.use("metal_painted", TIN)
		m.box(Vector3(-half.x, -0.01, -half.y), Vector3(half.x, 0.0101, half.y), 0.0, true, false)
	else:
		m.box(Vector3(-half.x, -0.01, -half.y), Vector3(half.x, 0.01, half.y), 0.004 if lod == 0 else 0.0, true)
	if lod == 0:
		# the turned-down edge along the front
		m.box(Vector3(-half.x, -0.05, -half.y), Vector3(half.x, -0.01, -half.y + 0.012), 0.0, false)
	m.pop()


## The front: the window with its frame and bars, the door with its small window and handle, the step, the 112
## sticker and the junction box with its conduit.
static func _front(m: PM, lod: int) -> void:
	var z := -HZ
	m.use("metal_painted", RED.darkened(0.15))
	m.box(Vector3(WINDOW[0] - 0.04, WINDOW[2] - 0.04, z - 0.018), Vector3(WINDOW[1] + 0.04, WINDOW[3] + 0.04, z), 0.005 if lod == 0 else 0.0, false)
	m.use("kit_glass", GLASS)
	m.face([Vector3(WINDOW[1], WINDOW[2], z - 0.022), Vector3(WINDOW[0], WINDOW[2], z - 0.022), Vector3(WINDOW[0], WINDOW[3], z - 0.022), Vector3(WINDOW[1], WINDOW[3], z - 0.022)], Vector3.FORWARD)
	m.use("metal_painted", BLUE.darkened(0.1))
	m.box(Vector3(DOOR[0], DOOR[2] + 0.02, z - 0.02), Vector3(DOOR[1], DOOR[3], z), 0.006 if lod == 0 else 0.0, false)
	if lod > 0:
		return
	m.use("metal_painted", DARK)
	var nb := 4
	for k in nb:
		var x: float = lerpf(WINDOW[0], WINDOW[1], (k + 1.0) / (nb + 1.0))
		m.box(Vector3(x - 0.007, WINDOW[2], z - 0.034), Vector3(x + 0.007, WINDOW[3], z - 0.02), 0.0, false)
	# the door's small window, its handle and hinges
	m.use("kit_glass", GLASS)
	m.face([Vector3(DOOR[1] - 0.12, 1.45, z - 0.024), Vector3(DOOR[0] + 0.12, 1.45, z - 0.024), Vector3(DOOR[0] + 0.12, 1.8, z - 0.024), Vector3(DOOR[1] - 0.12, 1.8, z - 0.024)], Vector3.FORWARD)
	m.use("metal_painted", DARK)
	m.box(Vector3(DOOR[0] + 0.05, 1.0, z - 0.06), Vector3(DOOR[0] + 0.07, 1.14, z - 0.02), 0.003)
	for y: float in [0.45, 1.7]:
		m.box(Vector3(DOOR[1] - 0.006, y, z - 0.03), Vector3(DOOR[1] + 0.02, y + 0.1, z - 0.005), 0.0, false)
	# the junction box high on the east side behind its window, its conduit up under the roof
	m.use("metal_painted", Color("#c9c6bc"))
	m.box(Vector3(HX, 1.84, 0.3), Vector3(HX + 0.09, 2.04, 0.5), 0.008)
	m.use("metal_painted", DARK)
	m.tube(PackedVector3Array([Vector3(HX + 0.04, 2.04, 0.4), Vector3(HX + 0.04, _roof_y(0.4) - 0.005, 0.4)]), 0.012, 6, false)
	m.use("concrete_precast")
	m.box(Vector3(DOOR[0] - 0.02, 0.0, z - 0.32), Vector3(DOOR[1] + 0.02, PY - 0.02, z - 0.05), 0.012)
	# the 112 sticker on the blue by the door
	m.use("print_sign")
	m.picture(Vector3(-0.15, 0.6, z - 0.004), Vector3(-0.45, 0.6, z - 0.004), Vector3(-0.45, 0.9, z - 0.004), Vector3(-0.15, 0.9, z - 0.004), Vector3.FORWARD,
		Rect2(0.5, 0.5625, 0.25, 0.25))


## The force's tin board over the front, on two brackets: its face printed.
static func _board(m: PM, lod: int) -> void:
	var z := -HZ - 0.03
	m.use("metal_painted", Color("#d6d3cb"))
	m.box(Vector3(-0.76, 1.98, z - 0.015), Vector3(0.76, 2.28, z + 0.015), 0.004 if lod == 0 else 0.0)
	m.use("print_sign")
	m.picture(Vector3(0.74, 2.0, z - 0.019), Vector3(-0.74, 2.0, z - 0.019), Vector3(-0.74, 2.26, z - 0.019), Vector3(0.74, 2.26, z - 0.019), Vector3.FORWARD,
		Rect2(0.0, 0.0, 1.0, 0.1875))


## (P2-160) The tube light: a white batten 0.5 m long on two brackets on the red wall between the window's top and the
## board, its milky tube lit at night (emit_lamp_head); its flex runs along the wall to the door's hinge side.
static func _tube(m: PM, lod: int) -> void:
	var c: Vector3 = LIGHTS[0]
	var z := -HZ
	m.use("metal_painted", Color("#d9d7cf"))
	m.box(Vector3(c.x - 0.27, c.y + 0.012, z - 0.045), Vector3(c.x + 0.27, c.y + 0.04, z - 0.002), 0.004 if lod == 0 else 0.0, true)
	if lod == 0:
		for hx: float in [-0.24, 0.24]:
			m.box(Vector3(c.x + hx - 0.01, c.y - 0.02, z - 0.05), Vector3(c.x + hx + 0.01, c.y + 0.012, z - 0.002), 0.0, true)
		m.use("metal_painted", DARK)
		m.tube(PackedVector3Array([Vector3(c.x + 0.27, c.y + 0.03, z - 0.01), Vector3(DOOR[0] - 0.03, c.y + 0.03, z - 0.008), Vector3(DOOR[0] - 0.03, 1.5, z - 0.008)]), 0.0035, 3, false)
	m.use("emit_lamp_head")
	m.push(Transform3D(Basis(Vector3.FORWARD, PI * 0.5), Vector3(c.x, c.y, c.z)))
	m.lathe(PackedVector2Array([Vector2(0.0, -0.25), Vector2(0.014, -0.25), Vector2(0.014, 0.25), Vector2(0.0, 0.25)]), 8 if lod == 0 else 5, true)
	m.pop()


## A small barred window in a side wall (sx: +1 east, -1 west).
static func _side_window(m: PM, sx: float) -> void:
	var x := sx * HX
	var d := Vector3(sx, 0.0, 0.0)
	var z0 := -0.25
	var z1 := 0.2
	m.use("metal_painted", RED.darkened(0.15))
	m.box(Vector3(minf(x, x + sx * 0.018), 1.3, z0 - 0.04), Vector3(maxf(x, x + sx * 0.018), 1.78, z1 + 0.04), 0.004, false)
	m.use("kit_glass", GLASS)
	var xg := x + sx * 0.022
	var pts := [Vector3(xg, 1.34, z0), Vector3(xg, 1.34, z1), Vector3(xg, 1.74, z1), Vector3(xg, 1.74, z0)]
	if sx < 0.0:
		pts.reverse()
	m.face(pts, d)
	m.use("metal_painted", DARK)
	for k in 3:
		var z := lerpf(z0, z1, (k + 1.0) / 4.0)
		m.box(Vector3(minf(x + sx * 0.022, x + sx * 0.034), 1.34, z - 0.007), Vector3(maxf(x + sx * 0.022, x + sx * 0.034), 1.74, z + 0.007), 0.0, false)


## Posters on the west side (-X), pasted a layer step off the wall at different heights.
static func _posters(m: PM) -> void:
	m.use("print_sign")
	var x := -HX - 0.004
	for p: Array in [[-0.45, 0.45, Rect2(0.0, 0.1875, 0.333, 0.375)], [-0.05, 0.52, Rect2(0.333, 0.1875, 0.333, 0.375)], [0.32, 0.6, Rect2(0.666, 0.1875, 0.334, 0.375)]]:
		var z: float = p[0]
		var y: float = p[1]
		# the reader on the west faces +X: their left is -Z
		m.picture(Vector3(x, y, z), Vector3(x, y, z + 0.26), Vector3(x, y + 0.36, z + 0.26), Vector3(x, y + 0.36, z), Vector3.LEFT, p[2])

## Sandstone kiosk of the Chowk (P2-155, plan PD-01 no. 8; owner photos 03 and 07, 2026-11-14 and 18): a booth 2.0 by
## 1.5 m clad in the Chowk's red sandstone, 2.6 m to its parapet: a base course, raised panels on the sides and back,
## a chhajja (the sloping stone eave of old Delhi) on small brackets all round at 2.3 m, a flat roof slab with a
## cornice. (P2-313 round 2: the Chowk's kiosks are open by day, verifier round 1.) The front (-Z) is open: its steel
## rolling shutter rolled up into the shutter box between its guide channels, a stone counter front to 0.86 m under a
## stone counter ledge at 0.9 m, and behind it a booth 0.7 m deep: three steel shelves of printed boxes and bottles on
## the back wall, chips packs and sachet strips hanging inside the lintel, toffee jars and the papers on the ledge
## (P2-348: all printed from the goods atlas, `_booth`), a tube light under the ceiling (lit at night with the bulkhead lamp: the kiosk keeps a late trade). Kiosk owners paint the shutter; this one
## is the grey green of the photos, its paint chipped to rust; the stone dirty at its foot and streaked under the eave
## where the rain drips (the library's painted metal and stone with their age).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [30.0, 80.0, 200.0]
const SHADOW := [true, true, true]
const OPTS := {
	"kit_stone": {"piece": [0.6, 0.3], "joint": 0.004, "wear": 0.55, "contact": 1, "age": [3.0, 0.35, 0.65, 0.6]},
	# (round 2: the shutter is rolled up and the stock on the shelves is painted too: a light age, no rust on packets)
	"metal_painted": {"wear": 0.3, "contact": 1, "age": [2.0, 0.15, 0.3, 0.35]},
	"emit_lamp_head": {"body": Color("#dcd8cc")},
	# (P2-348) the stock's print (kiosk_stock.png): film and board a little faded and dusty in the shade of the booth
	"print_sign": {"wear": 0.35, "fade": 0.2, "sheen": 0.45, "rough": 0.5, "tone2": Color("#5a4a36")},
	# the bottles' PET, the jar lids
	"plastic_moulded": {"tone2": Color("#5a544a"), "wear": 0.25, "contact": 1, "age": [6.0, 0.1, 0.2, 0.4]},
}
## (P2-348) the stock's goods atlas (tools/assets/prop_faces_street.mjs kioskStockSvg)
const IMAGES := {"print_sign": "kiosk_stock.png"}
## (P2-160) The caged bulkhead lamp on the lintel over the shutter: lit at night, it lights the counter ledge and the
## paving in front (dressing.gd gives the nearest heads a real light).
const LIGHTS := [Vector3(0.0, 2.06, -0.81)]
const LIGHT := {"energy": 0.9, "range": 5.0}
const COLLISION := {"shape": "box", "size": [2.0, 2.6, 1.5], "centre": [0.0, 1.3, 0.0]}
const STONE := Color("#a96752")
const SHUTTER := Color("#6f7a6c")
const TRIM := Color("#3a3d3a")
const W := 1.0
const D := 0.75
const H := 2.3
## (P2-313 round 2) the booth's depth behind the front, its side walls and the packet colours (Delhi kiosk stock: chips,
## biscuits, soap, toffee, gutka strips: bright print on foil, a little faded in the shade)
const BOOTH := 0.72
const SIDE := 0.1
const PACKS := [Color("#9c4a40"), Color("#b99a4e"), Color("#4a6488"), Color("#5a7a4e"), Color("#b87a44"), Color("#6e4a66"),
	Color("#cdc8b8"), Color("#4a7a7c"), Color("#d6d2c6"), Color("#8a8478")]


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("kit_stone", STONE)
	var e := 0.015 if lod == 0 else 0.0
	# the body: base course, walls (the front wall is two piers and a lintel round the shutter opening)
	m.box(Vector3(-W - 0.04, 0.0, -D - 0.04), Vector3(W + 0.04, 0.2, D + 0.04), e)
	# the back of the booth, its side walls and ceiling (the booth itself is open to the front)
	m.box(Vector3(-W, 0.2, -D + BOOTH), Vector3(W, H + 0.14, D), e)
	for sx in [-1.0, 1.0]:
		m.box(Vector3(-W if sx < 0 else W - SIDE, 0.2, -D + 0.1), Vector3(-W + SIDE if sx < 0 else W, H + 0.14, -D + BOOTH), e)
	m.box(Vector3(-W + SIDE, 1.98, -D + 0.1), Vector3(W - SIDE, H + 0.14, -D + BOOTH), e, true, true)
	for sx in [-1.0, 1.0]:
		m.box(Vector3(sx * W - (0.22 if sx > 0 else 0.005), 0.2, -D), Vector3(sx * W + (0.005 if sx > 0 else 0.22), H, -D + 0.1), e)
	m.box(Vector3(-W + 0.22, 1.98, -D), Vector3(W - 0.22, H, -D + 0.1), e)
	# the counter front under the ledge
	m.box(Vector3(-W + 0.22, 0.2, -D), Vector3(W - 0.22, 0.86, -D + 0.08), e)
	if lod < 2:
		# raised panels on the sides and back
		for p: Array in [[Vector3.RIGHT, 0.0], [Vector3.LEFT, 0.0], [Vector3.BACK, -0.45], [Vector3.BACK, 0.45]]:
			var d: Vector3 = p[0]
			var off: float = p[1]
			var face := (W if absf(d.x) > 0.5 else D)
			var hw := 0.5 if absf(d.x) > 0.5 else 0.38
			m.push(PM.on_face(d, d * face + Vector3(0, 1.15, 0) + d.cross(Vector3.UP) * -off))
			m.slab(PackedVector2Array([Vector2(-hw, -0.75), Vector2(hw, -0.75), Vector2(hw, 0.75), Vector2(-hw, 0.75)]), 0.0, 0.025, 0.012 if lod == 0 else 0.0, false)
			m.pop()
	# the chhajja: a stone eave sloping down and out 0.3 m all round, on brackets; the roof slab and cornice
	_eave(m, H + 0.02, 0.3, 0.12)
	if lod == 0:
		for k in 6:
			var x := -W + 0.25 + k * (2.0 * W - 0.5) / 5.0
			for sz in [-1.0, 1.0]:
				m.box(Vector3(x - 0.04, H - 0.3, sz * D - (0.16 if sz < 0 else 0.0)), Vector3(x + 0.04, H - 0.155, sz * D + (0.0 if sz < 0 else 0.16)))
	m.box(Vector3(-W - 0.05, H + 0.14, -D - 0.05), Vector3(W + 0.05, 2.48, D + 0.05), e)
	m.box(Vector3(-W - 0.09, 2.48, -D - 0.09), Vector3(W + 0.09, 2.6, D + 0.09), e)
	# the counter ledge in front of the shutter
	m.box(Vector3(-0.82, 0.86, -D - 0.32), Vector3(0.82, 0.93, -D + 0.02), e)
	if lod == 0:
		for sx in [-0.7, 0.7]:
			m.box(Vector3(sx - 0.05, 0.6, -D - 0.12), Vector3(sx + 0.05, 0.86, -D), 0.008)
	# the shutter rolled up into its box over the opening, its guide channels down the piers
	m.use("metal_painted", SHUTTER)
	var sx0 := -W + 0.22
	var sx1 := W - 0.22
	var z := -D + 0.04
	if lod == 0:
		for gx in [sx0, sx1]:
			m.box(Vector3(gx - 0.03, 0.86, z - 0.035), Vector3(gx + 0.03, 1.84, z + 0.01), 0.005)
	m.box(Vector3(sx0 - 0.03, 1.84, z - 0.15), Vector3(sx1 + 0.03, 1.98, z + 0.02), e * 0.5, true)
	if lod < 2:
		_booth(m, lod)
	if lod < 2:
		_bulkhead(m, lod)
	return m


## (P2-160) A bulkhead lamp on the lintel: a cast base plate on four screws, a frosted globe out from it, a wire guard
## of three bars over the globe; its conduit runs up under the eave.
static func _bulkhead(m: PM, lod: int) -> void:
	var c: Vector3 = LIGHTS[0]
	var wz := -D
	m.use("metal_painted", TRIM)
	m.box(Vector3(c.x - 0.075, c.y - 0.075, wz - 0.025), Vector3(c.x + 0.075, c.y + 0.075, wz), 0.006 if lod == 0 else 0.0)
	if lod == 0:
		for k in 3:
			var a := PI * 0.5 + TAU * float(k) / 3.0
			m.tube(PackedVector3Array([Vector3(c.x + cos(a) * 0.05, c.y + sin(a) * 0.05, wz - 0.025), Vector3(c.x + cos(a) * 0.054, c.y + sin(a) * 0.054, c.z - 0.005),
				Vector3(c.x, c.y, c.z - 0.04)]), 0.0035, 3, false)
		m.tube(PackedVector3Array([Vector3(c.x, c.y + 0.075, wz - 0.012), Vector3(c.x, H + 0.0, wz - 0.012)]), 0.008, 5, false)
	m.use("emit_lamp_head")
	m.push(Transform3D(Basis(Vector3.RIGHT, -PI * 0.5), Vector3(c.x, c.y, wz - 0.025)))
	m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.046, 0.0), Vector2(0.048, 0.03), Vector2(0.036, 0.062), Vector2(0.0, 0.07)]), 10 if lod == 0 else 6, true)
	m.pop()


## (P2-313 round 2, P2-348) The open booth's stock, printed (critic at P2-313, detail 5.5: plain flat coloured cuboids
## and octagon jars, no print, label or lid). An Old Delhi paan and general kiosk as in the dated Chowk photos: three
## steel shelves on the back wall, the lowest of biscuit, rusk and toothpaste cartons standing at mixed heights and soap
## lying in a stack, the middle of tea and namkeen boxes with a stack of incense packets, the top of soft drink and water
## bottles with their labels; a string of chips pillow packs sagging across the opening, sachet strips hanging at its
## sides, clear toffee jars with ribbed coloured lids on the ledge, the day's papers in a stack and a hand written price
## card. Every face of the stock is the goods atlas (kiosk_stock.png, tools/assets/prop_faces_street.mjs
## kioskStockSvg): fronts, sides, labels, the sweets through the jar's wall. The draws are fixed (one model for every
## kiosk). Level 1 keeps one printed row of fronts a shelf.
static func _booth(m: PM, lod: int) -> void:
	var zb := -D + BOOTH
	var x0 := -W + SIDE + 0.01
	var x1 := W - SIDE - 0.01
	var shelves := [1.02, 1.34, 1.66]
	for sy: float in shelves:
		m.use("metal_painted", Color("#5b5f5c"))
		m.box(Vector3(x0, sy - 0.025, zb - 0.24), Vector3(x1, sy, zb), 0.0, true)
	if lod > 0:
		# a printed row of fronts standing on each of the two lower shelves
		m.use("print_sign")
		for s in 2:
			var sy: float = shelves[s]
			var z := zb - 0.16
			m.picture(Vector3(x1 - 0.02, sy, z), Vector3(x0 + 0.02, sy, z), Vector3(x0 + 0.02, sy + 0.18, z), Vector3(x1 - 0.02, sy + 0.18, z), Vector3.FORWARD,
				Rect2(0.0, 0.0, 1.0, 0.1875))
		return
	# the back row of each shelf: more of the same stock packed against the back wall behind the front row (its fronts
	# printed in one card a shelf half, a layer step off the wall)
	m.use("print_sign")
	for s in 3:
		var sy: float = shelves[s]
		var row := Rect2(0.0, 0.0 if s < 2 else 0.1875, 1.0, 0.1875)
		var zc := zb - 0.006
		var hw := (x1 - x0 - 0.02) * 0.5
		for half in 2:
			var xa := x0 + 0.01 + hw * float(half)
			m.picture(Vector3(xa + hw, sy, zc), Vector3(xa, sy, zc), Vector3(xa, sy + 0.165, zc), Vector3(xa + hw, sy + 0.165, zc), Vector3.FORWARD, row)
	# the lowest shelf: cartons standing, a few with a smaller one on top; at its right end soap lying in a stack
	var row1 := [[0, 0.15, 0.2, 0.07], [5, 0.17, 0.09, 0.05], [2, 0.12, 0.17, 0.1], [7, 0.13, 0.15, 0.09], [0, 0.15, 0.2, 0.07], [1, 0.12, 0.13, 0.08],
		[6, 0.07, 0.19, 0.04]]
	var x := x0 + 0.03
	var k := 0
	for b: Array in row1:
		var wd: float = b[1]
		var ht: float = b[2]
		var dp: float = b[3]
		var zf := zb - 0.03 - dp - 0.05 * _h(k * 7 + 1)
		_pbox(m, Vector3(x, 1.02, zf), Vector3(x + wd, 1.02 + ht, zf + dp), int(b[0]))
		x += wd + 0.008 + 0.02 * _h(k * 5 + 2)
		k += 1
	for i in 3:
		var lx := x1 - 0.21 + 0.012 * float(i % 2)
		var ly := 1.02 + 0.045 * float(i)
		_pbox(m, Vector3(lx, ly, zb - 0.17), Vector3(lx + 0.17, ly + 0.045, zb - 0.06), 4)
	# the middle shelf: tea and namkeen boxes, toothpaste, a tall stack of incense packets
	var row2 := [[3, 0.16, 0.22, 0.08], [3, 0.16, 0.22, 0.08], [7, 0.13, 0.17, 0.09], [5, 0.17, 0.09, 0.05], [1, 0.12, 0.13, 0.08], [2, 0.12, 0.17, 0.1]]
	x = x0 + 0.05
	for b: Array in row2:
		var wd: float = b[1]
		var ht: float = b[2]
		var dp: float = b[3]
		var zf := zb - 0.03 - dp - 0.06 * _h(k * 7 + 1)
		_pbox(m, Vector3(x, 1.34, zf), Vector3(x + wd, 1.34 + ht, zf + dp), int(b[0]))
		x += wd + 0.01 + 0.03 * _h(k * 5 + 2)
		k += 1
	for i in 4:
		var ly := 1.34 + 0.05 * float(i)
		var lx := x1 - 0.2 - 0.01 * float(i % 2)
		_pbox(m, Vector3(lx, ly, zb - 0.15), Vector3(lx + 0.07, ly + 0.05, zb - 0.04), 6)
	# the top shelf: soft drink and water bottles, two of each kind a little apart
	var bot := [[0, -0.64], [1, -0.47], [2, -0.3], [3, 0.0]]
	for b: Array in bot:
		_bottle(m, Vector3(float(b[1]), 1.66, zb - 0.1 - 0.06 * _h(int(b[0]) * 3 + 7)), int(b[0]))
	# chips pillow packs clipped on a string sagging across the top of the opening, each turned a little
	m.use("metal_painted", Color("#2a2a28"))
	# (tied to the side walls)
	var sz := -D + 0.2
	var ys := 1.92
	var sag := 0.075
	var pts := PackedVector3Array()
	for i in 7:
		var px := -0.9 + 0.3 * float(i)
		pts.append(Vector3(px, ys - sag * (1.0 - (px / 0.9) * (px / 0.9)), sz))
	m.tube(pts, 0.003, 3, false)
	for i in 6:
		var px := -0.55 + 0.22 * float(i)
		var t := px / 0.9
		# (each held by a plastic peg over the string and its top seal, the seal a layer step under the string)
		var sy := ys - sag * (1.0 - t * t)
		m.push(Transform3D(Basis(Vector3.UP, (_h(i * 13 + 4) - 0.5) * 0.3), Vector3(px, sy - 0.0075, sz)))
		_pouch(m, 0.1, 0.15, (i * 3 + 1) % 8)
		m.pop()
		m.use("plastic_moulded", [Color("#d23a2a"), Color("#2a62c8"), Color("#e8c21c")][i % 3])
		m.box(Vector3(px - 0.006, sy - 0.03, sz - 0.007), Vector3(px + 0.006, sy + 0.012, sz + 0.007), 0.0, false)
	# sachet strips hanging inside the piers, one each side and one more on the right
	var strips := [[-0.69, 0, 7], [0.69, 3, 8], [0.59, 5, 6]]
	for st: Array in strips:
		_strip(m, float(st[0]), 1.93, -D + 0.17, int(st[1]), int(st[2]))
		m.use("metal_painted", Color("#2a2a28"))
		# its wire hook from the ceiling through the strip's punched hole, in front of the strip
		m.tube(PackedVector3Array([Vector3(float(st[0]), 1.98, -D + 0.162), Vector3(float(st[0]), 1.918, -D + 0.162)]), 0.0025, 3, false)
	# toffee jars on the ledge (clear plastic, a ribbed coloured lid), the papers in a stack, the price card
	var jars := [[-0.62, 0.062, 0.21, 0, Color("#c62a20")], [-0.46, 0.058, 0.18, 1, Color("#e8b41c")], [-0.31, 0.06, 0.23, 2, Color("#1e56b0")]]
	for j: Array in jars:
		_jar(m, Vector3(float(j[0]), 0.93, -D - 0.17), float(j[1]), float(j[2]), int(j[3]), j[4])
	_pbox_rect(m, Vector3(0.36, 0.93, -D - 0.27), Vector3(0.68, 0.99, -D - 0.05), Rect2(0.5, 0.79, 0.25, 0.085), Rect2(0.5, 0.75, 0.25, 0.125))
	m.use("print_sign")
	var cz := -D - 0.005
	m.picture(Vector3(0.14, 1.708, cz), Vector3(-0.14, 1.708, cz), Vector3(-0.14, 1.838, cz), Vector3(0.14, 1.838, cz), Vector3.FORWARD, Rect2(0.75, 0.75, 0.25, 0.125))
	# the tube light under the ceiling, its batten
	m.use("metal_painted", TRIM)
	m.box(Vector3(-0.4, 1.94, -D + 0.24), Vector3(0.4, 1.98, -D + 0.28), 0.004)
	m.use("emit_lamp_head")
	m.push(Transform3D(Basis(Vector3.BACK, -PI * 0.5), Vector3(0.0, 1.927, -D + 0.26)))
	m.prism(6, 0.013, 0.013, -0.38, 0.38, 0.0, true, 0.0, true, true)
	m.pop()


## A printed carton from lo to hi standing on its shelf: its front (-Z, the street) the atlas's box front `cell`, its
## two sides and top the same box's side print.
static func _pbox(m: PM, lo: Vector3, hi: Vector3, cell: int) -> void:
	_pbox_rect(m, lo, hi, Rect2(cell * 0.125, 0.0, 0.125, 0.1875), Rect2(cell * 0.125, 0.875, 0.125, 0.125))


## A printed block: its front (-Z) `front` of the atlas, the sides and top `side` (each read upright from outside).
static func _pbox_rect(m: PM, lo: Vector3, hi: Vector3, front: Rect2, side: Rect2) -> void:
	m.use("print_sign")
	m.picture(Vector3(hi.x, lo.y, lo.z), Vector3(lo.x, lo.y, lo.z), Vector3(lo.x, hi.y, lo.z), Vector3(hi.x, hi.y, lo.z), Vector3.FORWARD, front)
	m.picture(Vector3(lo.x, lo.y, lo.z), Vector3(lo.x, lo.y, hi.z), Vector3(lo.x, hi.y, hi.z), Vector3(lo.x, hi.y, lo.z), Vector3.LEFT, side)
	m.picture(Vector3(hi.x, lo.y, hi.z), Vector3(hi.x, lo.y, lo.z), Vector3(hi.x, hi.y, lo.z), Vector3(hi.x, hi.y, hi.z), Vector3.RIGHT, side)
	m.picture(Vector3(hi.x, hi.y, lo.z), Vector3(lo.x, hi.y, lo.z), Vector3(lo.x, hi.y, hi.z), Vector3(hi.x, hi.y, hi.z), Vector3.UP, side)


## A band of a cylinder (radius r, y0 to y1 in the frame, centre c) wrapped in `rect` of the atlas: the rect's middle
## faces the street (-Z), reading left to right for a reader in front; smooth normals round the axis.
static func _wrap(m: PM, c: Vector3, r: float, y0: float, y1: float, n: int, rect: Rect2) -> void:
	m.use("print_sign")
	var ia := PackedInt32Array()
	var ib := PackedInt32Array()
	for k in n + 1:
		var p := -PI + TAU * float(k) / n
		var t := -PI * 0.5 + p
		var d := Vector3(cos(t), 0.0, sin(t))
		var u := rect.position.x + rect.size.x * (0.5 - p / TAU)
		ia.append(m.vert(c + d * r + Vector3(0, y0, 0), d, Vector2(u, rect.end.y)))
		ib.append(m.vert(c + d * r + Vector3(0, y1, 0), d, Vector2(u, rect.position.y)))
	for k in n:
		m.tri_i(ia[k], ia[k + 1], ib[k + 1])
		m.tri_i(ia[k], ib[k + 1], ib[k])


## A soft drink or water bottle standing at c: a 600 ml PET bottle 0.24 m tall, its liquid the plastic in the label's
## colour, the label printed round its middle, a shoulder to the neck and a cap. `kind` 0 cola, 1 orange, 2 lemon, 3 water.
static func _bottle(m: PM, c: Vector3, kind: int) -> void:
	var liquid := [Color("#2a1408"), Color("#f08a12"), Color("#c8d84a"), Color("#cfe0e8")]
	var caps := [Color("#c8221c"), Color("#f2f2ee"), Color("#2f8a3a"), Color("#1e56b0")]
	var r := 0.031
	m.use("plastic_moulded", liquid[kind])
	m.push(Transform3D(Basis(), c))
	m.lathe(PackedVector2Array([Vector2(r - 0.004, 0.0), Vector2(r, 0.07)]), 7, true, 0.0, false)
	m.lathe(PackedVector2Array([Vector2(r, 0.14), Vector2(r * 0.8, 0.18), Vector2(0.013, 0.222)]), 7, true, 0.0, false)
	m.use("plastic_moulded", caps[kind])
	m.lathe(PackedVector2Array([Vector2(0.0145, 0.222), Vector2(0.0145, 0.238), Vector2(0.0, 0.238)]), 7, true, 0.0, true)
	m.pop()
	_wrap(m, c, r, 0.07, 0.14, 7, Rect2(0.5 + kind * 0.125, 0.625, 0.125, 0.125))


## A clear toffee jar on the ledge at c: its wall the sweets seen through the plastic (atlas cell `cell`), radius r,
## h tall to the neck, a ribbed screw lid in `lid` colour.
static func _jar(m: PM, c: Vector3, r: float, h: float, cell: int, lid: Color) -> void:
	_wrap(m, c, r, 0.0, h, 10, Rect2(0.5 + cell * 0.125, 0.375, 0.125, 0.25))
	m.use("plastic_moulded", lid)
	m.push(Transform3D(Basis(), c))
	m.lathe(PackedVector2Array([Vector2(r * 0.9, h), Vector2(r + 0.004, h + 0.032), Vector2(r - 0.004, h + 0.04), Vector2(0.0, h + 0.04)]), 10, true, 0.0, true)
	m.pop()


## A chips pillow pack hung by its top seal at the frame's origin, w by h: the printed film puffed out front and back,
## flat at the crimped seals (atlas cell `cell` of the packs).
static func _pouch(m: PM, w: float, h: float, cell: int) -> void:
	m.use("print_sign")
	var rect := Rect2(cell * 0.125, 0.1875, 0.125, 0.1875)
	var cols := 3
	var rows := 2
	for side in 2:
		var sgn := -1.0 if side == 0 else 1.0
		var ix := PackedInt32Array()
		for j in rows + 1:
			for i in cols + 1:
				var fu := float(i) / cols
				var fv := float(j) / rows
				var puff := sin(PI * fu) * sin(PI * clampf((fv - 0.1) / 0.8, 0.0, 1.0))
				var p := Vector3((0.5 - fu) * w * -sgn, -fv * h, sgn * 0.018 * puff)
				var nrm := Vector3(-sgn * 0.6 * cos(PI * fu), 0.0, sgn).normalized()
				var u := rect.position.x + rect.size.x * fu
				ix.append(m.vert(p, nrm, Vector2(u, rect.position.y + rect.size.y * fv)))
		for j in rows:
			for i in cols:
				var a := ix[j * (cols + 1) + i]
				var b := ix[j * (cols + 1) + i + 1]
				var d := ix[(j + 1) * (cols + 1) + i]
				var e := ix[(j + 1) * (cols + 1) + i + 1]
				m.tri_i(a, b, e)
				m.tri_i(a, e, d)


## A strip of `count` sachets hanging from a hook at (x, y, z): each 6 by 6 cm, folded a little at every perforation so
## the strip catches the light in steps (atlas strip `cell`).
static func _strip(m: PM, x: float, y: float, z: float, cell: int, count: int) -> void:
	m.use("print_sign")
	var s := 0.06
	var top := Vector3(x, y, z)
	for i in count:
		var tilt := 0.12 if i % 2 == 0 else -0.08
		var bot := top + Vector3(0.0, -s * cos(tilt), -s * sin(tilt))
		var u0 := cell * 0.0625
		var v0 := 0.375 + float(i % 8) * 0.0625
		m.picture(bot + Vector3(s * 0.5, 0, 0), bot - Vector3(s * 0.5, 0, 0), top - Vector3(s * 0.5, 0, 0), top + Vector3(s * 0.5, 0, 0),
			Vector3(0.0, sin(tilt), -cos(tilt)), Rect2(u0, v0, 0.0625, 0.0625))
		top = bot


## A hash of an integer, 0..1 (the stock's fixed draws).
static func _h(i: int) -> float:
	return fposmod(sin(float(i) * 12.9898 + 1.3) * 43758.5453, 1.0)


## A sloping eave round the box at height y: out `reach` metres, dropping `drop`, a fascia under its edge.
static func _eave(m: PM, y: float, reach: float, drop: float) -> void:
	var a := [Vector3(-W, y, -D), Vector3(W, y, -D), Vector3(W, y, D), Vector3(-W, y, D)]
	var b := [Vector3(-W - reach, y - drop, -D - reach), Vector3(W + reach, y - drop, -D - reach), Vector3(W + reach, y - drop, D + reach), Vector3(-W - reach, y - drop, D + reach)]
	var c := Vector3(0, y - 1.0, 0)
	for k in 4:
		var k2 := (k + 1) % 4
		# the sloping top, the fascia (4 cm) and the underside back to the wall
		m.face_out([a[k], a[k2], b[k2], b[k]], c)
		var b2: Vector3 = b[k2] + Vector3(0, -0.04, 0)
		var bk: Vector3 = b[k] + Vector3(0, -0.04, 0)
		m.face_out([b[k], b[k2], b2, bk], Vector3(0, y, 0))
		var w2: Vector3 = (a[k2] as Vector3) + Vector3(0, -drop - 0.06, 0)
		var wk: Vector3 = (a[k] as Vector3) + Vector3(0, -drop - 0.06, 0)
		m.face_out([bk, b2, w2, wk], Vector3(0, y + 1.0, 0))

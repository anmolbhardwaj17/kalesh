## Pavement stall under a blue tarp (P2-156, plan PD-01 no. 22; Street View 04 and 05 of Netaji Subhash Marg,
## 2025-10): the clothes stalls along the Lal Qila side of the Chowk. Four bamboo poles (2.15 m at the front, 2.45 m at
## the back) lashed to bamboo beams carry a blue tarp 3.3 by 2.2 m that sags between them and hangs over the front, tied
## down with rope at its corners; it is sun bleached on top, patched with a piece of an older orange sheet and torn at
## one back corner. Under it a wooden takht 2.6 by 1.3 m holds folded clothes in stacks (shirts, sweaters, shawls), and
## four jackets hang on hangers from the front beam. Faces the road (-Z).
## Round 2 (critic: "tarp is clean and taut, no patches, no rope ties"; reference "Street stalls gurudwara bangla
## sahib", Wikimedia Commons, 2018-09-28): the tarp sags 0.26 m between the beams with creases running to its ties,
## sun bleached grey-blue on top with a dried water stain in its sag, two patches sewn on (an orange sheet, a white
## sack), rope ties from its grommets round the front beam, its back corners roped down to stones; broken kerb stones
## round the front poles' feet; the stallholder's red plastic stool behind the takht; a bare bulb hung from the front
## beam on its flex (dull by day, lit at night: LIGHTS).
## Wear recipe (the tea stall and handcart, which passed, and the baked method of P2-264): the bamboo grey and split at
## its foot, dusty to 0.4 m; the takht's edge polished by hands, its legs kicked, dark under the tarp's shade (the bake's
## occlusion); the tarp's hem and creases dusty, its bleached top lighter (a two sided sheet: drawn plain, BAKE skip);
## the stones stained by the road; the goods clean (they are for sale).
## Round 3 (P2-160 round 2; critic: "the goods are stacked cloth slabs ... and five flat coloured cards hanging as
## sachets, they read as toy paper squares at 2 m, not fruit, sacks, trays or packets"): a fruit and vegetable stall as
## on the pavements of Netaji Subhash Marg and the Chowk (Street View 2025-10): kinnow in a wooden crate tipped to the
## customer, potatoes in a second crate, a heap of red onions on a jute sheet, a pyramid of kinnow, potatoes in a steel
## paraat, the steel thalis and tumblers, an open gunny sack of onions on the paving with its mouth rolled down, and two
## strips of masala and namkeen sachets hung from the front beam, each a sealed pillow pouch with its print (the goods
## atlas stall_tarp_goods.png, tools/assets/prop_faces_street.mjs). The produce is a lumpy heap with the atlas's pieces
## printed on it; the takht, poles and crates take dust and stains (wood wear up).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const PP := preload("res://world/props/prop_parts.gd")
const SOURCE := "code_model"
const LOD_M := [35.0, 100.0, 250.0]
const SHADOW := [true, true, false]
const OPTS := {
	"wood_plank": {"tone": Color("#8a7754"), "tone2": Color("#5e4e35"), "piece": [2.6, 0.2], "wear": 0.95, "contact": 1, "age": [3.5, 0.45, 0.6, 0.85], "marks": [0.35, 0.0, 0.62, 0.0]},
	"plastic_moulded": {"tone2": Color("#5a544a"), "wear": 0.4, "contact": 1, "age": [6.0, 0.3, 0.3, 0.6], "cull": false},
	"concrete_precast": {"piece": [3.0, 3.0], "wear": 0.8, "contact": 1, "age": [3.0, 0.3, 0.5, 0.85]},
	"emit_lamp_head": {"body": Color("#e9e4d6")},
	"metal_galvanised": {"tone": Color("#b9bbb8"), "wear": 0.45, "contact": 1, "age": [5.0, 0.0, 0.25, 0.7]},
	"print_sign": {"wear": 0.5, "fade": 0.15, "sheen": 0.25, "rough": 0.6, "tone2": Color("#5a4a36")},
}
## The goods atlas (1 m across, 1024 px): kinnow, onion, potato heaps, the crate's slats, eight sachets.
const IMAGES := {"print_sign": "stall_tarp_goods.png"}
const UV_KINNOW := Rect2(0.0, 0.0, 0.5, 0.5)
const UV_ONION := Rect2(0.5, 0.0, 0.5, 0.5)
const UV_POTATO := Rect2(0.0, 0.5, 0.5, 0.25)
const UV_CRATE := Rect2(0.0, 0.75, 0.5, 0.25)
## One sachet's print: column 0..3, row 0..1 of the packets block.
const UV_PACKS := Rect2(0.5, 0.5, 0.5, 0.5)
## Baked from itself (the tea stall's method): the tarp's shade on the takht and the goods, occlusion at every joint;
## the tarp, the cloth goods and the ropes (plastic_moulded, two sided: one baked normal cannot light both faces of the
## sheet, and the cloth stays clean) are skipped.
const BAKE := {"lods": [0], "texel": 0.02, "scale": [3], "cage": 0.01, "ao": 0.25, "height": 0.004, "crease": 40, "ground": true, "skip": ["plastic_moulded", "print_sign"]}
## The bulb on the front beam, lit at night (the props street hangs a small warm light under it).
const LIGHTS := [Vector3(-0.08, 1.86, -0.99)]
const LIGHT := {"energy": 1.4, "range": 6.0}
## (P2-772) Where the stallholder stands by day: behind the bed, clear of the stall's collision box (it ends 1.0 m behind
## the middle), facing the customers (-Z, the stall's front). The crowd puts one seller at each stall here
## (game/ai/people_layout.gd, the dressing's stall spots).
const VENDOR := Vector3(-0.35, 0.0, 1.3)
const COLLISION := {"shape": "box", "size": [3.0, 2.45, 2.0], "centre": [0.0, 1.22, 0.0]}
## The box above is closed so nobody walks through the stall, but the eye sees through it between the takht and the
## tarp: a sight line (the people counting rule) leaves this kind's collider out (dressing.gd sight_skip_rids, P2-299).
const SEE_THROUGH := true
const HX := 1.45
const ZF := -0.95
const ZB := 0.95
const HF := 2.15
const HB := 2.45
const BLUE := Color("#2f5d9e")
const BLUE_FADED := Color("#7d93b3")
const STAIN := Color("#8f9296")
const HEM := Color("#4a5566")
## The patches sewn on the tarp: [first cell (i, j), cells (w, h), tint].
const PATCHES := [[Vector2i(3, 2), Vector2i(2, 2), Color("#c8732c")], [Vector2i(6, 4), Vector2i(2, 1), Color("#d9d4c6")]]
## The grommets tied round the front beam (cells of the front edge) and the stones the back corners are roped to.
const TIES := [1, 3, 7, 9]
const STONE_AT := [Vector3(-2.05, 0.0, 1.7), Vector3(2.0, 0.0, 1.75)]
const ROPE := Color("#b9a57a")
const TAKHT_Y := 0.6
## The produce on the takht: [kind uv, centre x, z, half x, half z, height, crate (0 none, 1 crate), tilt to the front].
const HEAPS := [
	[UV_KINNOW, -0.95, -0.3, 0.24, 0.16, 0.2, 1, 0.16],
	[UV_POTATO, -0.95, 0.24, 0.24, 0.15, 0.17, 1, 0.0],
	[UV_ONION, -0.32, -0.24, 0.25, 0.22, 0.15, 0, 0.0],
	[UV_KINNOW, -0.3, 0.3, 0.2, 0.18, 0.2, 0, 0.0],
]
## The sachet strips on the front beam: [x, designs top to bottom (0..7)].
const SACHETS := [[0.5, [0, 1, 0, 4, 1, 2]], [0.92, [3, 6, 5, 7, 3, 6]]]
const JUTE := Color("#8c7350")
const STEEL := Color("#c4c6c4")


static func build(lod: int) -> PM:
	return _draw(PM.new(), lod)


## The high build for the bake (BAKE): the game level itself (occlusion under the tarp and at the joints, curvature).
static func high() -> PH:
	return _draw(PH.new(), 0) as PH


## (P2-772) The variant being drawn: {} is this kind itself. The stall market of the sand strip (owner photo 04) draws
## its variants from this one build (game/world/props/kinds/stall_tarp_*.gd, asset library `variantOf` stall_tarp):
##   tarp, faded   the sheet's colour and its sun-bleached colour (blue, sun faded, orange, green)
##   hf, hb        the front and back pole heights (the frame height)
##   base          "takht" (the wooden bed) or "table" (planks on two stacks of crates)
##   goods         "produce" (this kind's), "cloth" (folded stacks and jackets on hangers), "cartons" (boxed stock and
##                 packets), "steel" (thalis, tumblers, buckets and pots), "rack" (a rail of hung kurtas over stacks)
##   patches, bulb the patched sheet and the bulb on its flex (false: none)
##   shut          the night state: the tarp pulled down over the front and sides to the paving and roped, no goods
## Set only through build_variant and high_variant (reset after the build): a builder's static state, main thread.
static var V := {}


static func build_variant(lod: int, v: Dictionary) -> PM:
	V = v
	var m := _draw(PM.new(), lod)
	V = {}
	return m


static func high_variant(v: Dictionary) -> PH:
	V = v
	var m := _draw(PH.new(), 0) as PH
	V = {}
	return m


static func _hf() -> float:
	return float(V.get("hf", HF))


static func _hb() -> float:
	return float(V.get("hb", HB))


static func _tarp_col() -> Color:
	return V.get("tarp", BLUE)


static func _faded() -> Color:
	return V.get("faded", BLUE_FADED)


static func _patches() -> Array:
	return PATCHES if bool(V.get("patches", true)) else []


## The bulb's point on its flex under the front beam (LIGHTS of a variant that keeps it).
static func _bulb_at() -> Vector3:
	return Vector3(-0.08, _hf() - 0.29, -0.99)


static func _draw(m: PM, lod: int) -> PM:
	var shut := bool(V.get("shut", false))
	_frame(m, lod)
	if str(V.get("base", "takht")) == "table":
		_table(m, lod)
	else:
		_takht(m, lod)
	_tarp(m, lod)
	if shut:
		_shut(m, lod)
	elif lod < 2:
		match str(V.get("goods", "produce")):
			"cloth":
				_cloth_goods(m, lod, false)
			"rack":
				_cloth_goods(m, lod, true)
			"cartons":
				_carton_goods(m, lod)
			"steel":
				_steel_goods(m, lod)
			_:
				_goods(m, lod)
	if lod == 0:
		_stones(m)
		if not shut:
			_stool(m)
		if bool(V.get("bulb", true)) and not shut:
			_bulb(m)
	return m


static func _frame(m: PM, lod: int) -> void:
	m.use("wood_plank")
	var sides: int = [7, 5, 3][lod]
	for c: Vector3 in [Vector3(-HX, _hf(), ZF), Vector3(HX, _hf(), ZF), Vector3(-HX, _hb(), ZB), Vector3(HX, _hb(), ZB)]:
		# a bamboo pole, a little bent, set straight on the paving
		var lean := Vector3(0.02 if c.x > 0.0 else -0.015, 0.0, 0.01)
		# (P2-301: the top ends inside the beam; 6 cm over it, it came up through the sheet and flickered there)
		m.tube(PackedVector3Array([Vector3(c.x, 0.0, c.z), Vector3(c.x, c.y * 0.5, c.z) + lean, Vector3(c.x, c.y, c.z)]), 0.035, sides, true)
		if lod == 0:
			# the nodes of the bamboo
			for y: float in [0.7, 1.55]:
				if y < c.y:
					m.push(Transform3D(Basis.IDENTITY, Vector3(c.x, y, c.z) + lean * minf(y / (c.y * 0.5), 1.0)))
					m.prism(sides, 0.039, 0.039, 0.0, 0.025, 0.0, true, 0.0, false)
					m.pop()
	var r := 0.03
	m.tube(PackedVector3Array([Vector3(-HX - 0.15, _hf(), ZF - 0.04), Vector3(HX + 0.15, _hf(), ZF - 0.04)]), r, sides, true)
	m.tube(PackedVector3Array([Vector3(-HX - 0.15, _hb(), ZB + 0.04), Vector3(HX + 0.15, _hb(), ZB + 0.04)]), r, sides, true)
	if lod < 2:
		for x: float in [-HX - 0.04, HX + 0.04]:
			m.tube(PackedVector3Array([Vector3(x, _hf() - 0.03, ZF - 0.1), Vector3(x, _hb() - 0.03, ZB + 0.1)]), r, sides, true)
	if lod == 0:
		# rope lashings at the joints
		m.use("plastic_moulded", ROPE)
		for c: Vector3 in [Vector3(-HX, _hf(), ZF), Vector3(HX, _hf(), ZF), Vector3(-HX, _hb(), ZB), Vector3(HX, _hb(), ZB)]:
			m.push(Transform3D(Basis.IDENTITY, c + Vector3(0.0, -0.05, 0.0)))
			m.prism(6, 0.052, 0.052, 0.0, 0.08, 0.0, true, 0.0, false)
			m.pop()


static func _takht(m: PM, lod: int) -> void:
	m.use("wood_plank")
	m.box(Vector3(-1.3, TAKHT_Y - 0.06, -0.65), Vector3(1.3, TAKHT_Y, 0.65), 0.012 if lod == 0 else 0.0, true)
	if lod == 2:
		return
	for c: Vector2 in [Vector2(-1.22, -0.57), Vector2(1.22, -0.57), Vector2(-1.22, 0.57), Vector2(1.22, 0.57)]:
		m.box(Vector3(c.x - 0.045, 0.0, c.y - 0.045), Vector3(c.x + 0.045, TAKHT_Y - 0.06, c.y + 0.045), 0.006 if lod == 0 else 0.0)


## The tarp: a grid over the beams, sagging between them with creases toward its ties, hanging 0.3 m over the front;
## bleached on top (lighter towards the middle) with a dried water stain where its sag holds the rain, two patches
## sewn on, one back corner torn away; rope ties from its grommets round the front beam and its back corners roped down
## to stones. Two sided (plastic_moulded, cull off).
static func _tarp(m: PM, lod: int) -> void:
	m.use("plastic_moulded", _tarp_col())
	var nx: int = [10, 4, 1][lod]
	var nz: int = [6, 4, 1][lod]
	var pts := _tarp_grid(nx, nz, lod)
	for j in nz:
		for i in nx:
			if _torn(i, j, nx, nz, lod):
				continue
			var u := (float(i) + 0.5) / nx
			var v := (float(j) + 0.5) / nz
			var bleach := clampf(sin(PI * u) * sin(PI * v) * 1.2, 0.0, 1.0)
			var col := _tarp_col().lerp(_faded(), bleach * 0.85)
			# the dried water stain in the lowest part of the sag
			var low := clampf(1.0 - Vector2((u - 0.5) * 2.4, (v - 0.55) * 2.2).length(), 0.0, 1.0)
			col = col.lerp(STAIN, low * 0.45)
			# the patches sewn on (P2-301: the sheet's own cells in the patch's colour; as a second sheet 4 mm over a
			# sagging grid they cut through it at the creases and flickered)
			var patch := _patch(i, j, lod)
			if patch.a > 0.0:
				col = patch.lerp(STAIN, low * 0.25)
			# creases and grime: each quad a shade off its neighbours
			col = col.darkened(0.07 * absf(sin(float(i) * 3.7 + float(j) * 5.3)))
			m.tint(col)
			_quad(m, pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i])
	if lod < 2:
		# the front flap hanging over the beam, its hem uneven and dusty
		for i in nx:
			var a: Vector3 = pts[0][i]
			var b: Vector3 = pts[0][i + 1]
			var da := 0.3 + 0.05 * sin(float(i) * 2.3)
			var db := 0.3 + 0.05 * sin(float(i + 1) * 2.3)
			var wa := Vector3(0.0, 0.0, -0.03 - 0.02 * sin(float(i) * 1.9))
			var wb := Vector3(0.0, 0.0, -0.03 - 0.02 * sin(float(i + 1) * 1.9))
			m.tint(_tarp_col().lerp(_faded(), 0.3))
			var a1 := a + Vector3(0.0, -da * 0.55, 0.0) + wa
			var b1 := b + Vector3(0.0, -db * 0.55, 0.0) + wb
			m.face([a, b, b1, a1], Vector3.FORWARD)
			m.tint(HEM)
			m.face([a1, b1, b + Vector3(0.0, -db, -0.015) + wb, a + Vector3(0.0, -da, -0.015) + wa], Vector3.FORWARD)
	if lod > 0:
		return
	# the ropes: from the front corners down to the poles, ties from the grommets round the front beam, the back
	# corners down to the stones
	m.use("plastic_moulded", ROPE)
	for sx: float in [-1.0, 1.0]:
		var top: Vector3 = pts[0][0 if sx < 0.0 else nx]
		# (into the pole's middle: ending on its skin, the rope lay along it and flickered)
		_cord(m, PackedVector3Array([top + Vector3(0.0, -0.3, -0.03), Vector3(sx * HX + (0.01 if sx > 0.0 else -0.008), 1.6, ZF)]), 0.01)
	for i: int in TIES:
		# from the grommet under the hem round the beam, up through the sheet behind the beam and back over the sheet
		# to the grommet (P2-301: each run a layer step clear of the beam and the sheet)
		var g: Vector3 = pts[0][i]
		var bm := Vector3(g.x, _hf(), ZF - 0.04)
		_cord(m, PackedVector3Array([g + Vector3(0.0, -0.03, -0.006), bm + Vector3(0.0, -0.045, -0.04), bm + Vector3(0.0, -0.045, 0.04), bm + Vector3(0.0, 0.02, 0.045), bm + Vector3(0.0, 0.07, 0.0), g + Vector3(0.0, 0.014, 0.0)]), 0.009)
	for k in 2:
		# (the back east corner is torn: its rope holds the side hem before the tear)
		var corner: Vector3 = pts[nz][0] if k == 0 else pts[nz - 3][nx]
		var st: Vector3 = STONE_AT[k]
		_cord(m, PackedVector3Array([corner + Vector3(0.0, -0.01, 0.0), st + Vector3(0.0, 0.12, 0.0)]), 0.01)


## The tarp's points: (nx + 1) by (nz + 1) over the beams, the sag with its creases. P2-301: a row of points lies on
## each of the front and back beams and a column on each side beam (levels 0 and 1), 15 mm over the pole's top, and
## the sag runs between them: the sheet rests on its frame. (The old grid sagged across the beams too, and they came up
## through the sheet near the poles and flickered there.) The overhang beyond the beams does not sag.
static func _tarp_grid(nx: int, nz: int, lod: int) -> Array:
	var xs := _lines(-HX - 0.2, -HX - 0.04, HX + 0.04, HX + 0.2, nx, lod < 2)
	var zs := _lines(ZF - 0.12, ZF - 0.04, ZB + 0.04, ZB + 0.12, nz, true)
	var zf := ZF - 0.04
	var zb := ZB + 0.04
	var pts := []
	for j in nz + 1:
		var row := []
		var z: float = zs[j]
		var v := float(j) / nz
		var tv := clampf((z - zf) / (zb - zf), 0.0, 1.0)
		for i in nx + 1:
			var x: float = xs[i]
			var u := float(i) / nx
			var tu := clampf((x + HX + 0.04) / (2.0 * HX + 0.08), 0.0, 1.0)
			var y := _hf() + (_hb() - _hf()) * (z - zf) / (zb - zf) + 0.045
			# sag between the beams (front and back) and between the side beams, creases running to the ties
			var s := 0.26 * sin(PI * tv) * sin(PI * tu)
			s += 0.018 * sin(u * 31.0 + v * 7.0) * sin(PI * tv) * sin(PI * tu)
			if lod == 2:
				s = 0.0
			# the torn corner's inner point droops into the tear
			if lod == 0 and i == nx - 2 and j == nz - 2:
				s += 0.06
			row.append(Vector3(x, y - s, z))
		pts.append(row)
	return pts


## The n + 1 grid lines from a to d: on b and c (the beams) when `beams`, the rest spread evenly between them.
static func _lines(a: float, b: float, c: float, d: float, n: int, beams: bool) -> PackedFloat32Array:
	var out := PackedFloat32Array()
	if not beams or n < 3:
		for k in n + 1:
			out.append(lerpf(a, d, float(k) / n))
		return out
	out.append(a)
	for k in n - 1:
		out.append(lerpf(b, c, float(k) / (n - 2)))
	out.append(d)
	return out


## The torn back corner (east, level 0): the corner cell over the crossing beams and the overhang beside it.
static func _torn(i: int, j: int, nx: int, nz: int, lod: int) -> bool:
	return lod == 0 and i >= nx - 2 and j >= nz - 2


## The colour of a patch sewn over cell (i, j), or a clear colour.
static func _patch(i: int, j: int, lod: int) -> Color:
	if lod > 0:
		return Color(0, 0, 0, 0)
	for p: Array in _patches():
		var c0: Vector2i = p[0]
		var cw: Vector2i = p[1]
		if i >= c0.x and i < c0.x + cw.x and j >= c0.y and j < c0.y + cw.y:
			return p[2]
	return Color(0, 0, 0, 0)


## A quad of the sheet as two triangles facing up.
static func _quad(m: PM, a: Vector3, b: Vector3, c: Vector3, d: Vector3) -> void:
	var n1 := (c - a).cross(b - a).normalized()
	m.face([a, b, c], n1 if n1.y > 0.0 else -n1)
	var n2 := (d - a).cross(c - a).normalized()
	m.face([a, c, d], n2 if n2.y > 0.0 else -n2)


## Broken kerb stones round the front poles' feet and the two the back ropes are tied to.
static func _stones(m: PM) -> void:
	m.use("concrete_precast")
	for sx: float in [-1.0, 1.0]:
		m.push(Transform3D(Basis(Vector3.UP, 0.4 * sx), Vector3(sx * HX + 0.11 * sx, 0.0, ZF - 0.02)))
		m.box(Vector3(-0.09, 0.0, -0.07), Vector3(0.09, 0.11, 0.07), 0.015)
		m.pop()
	for k in 2:
		m.push(Transform3D(Basis(Vector3.UP, 0.7 + k), STONE_AT[k]))
		m.box(Vector3(-0.12, 0.0, -0.09), Vector3(0.12, 0.13, 0.09), 0.02)
		m.pop()


## The stallholder's red plastic stool behind the takht.
static func _stool(m: PM) -> void:
	m.use("plastic_moulded", Color("#b3261e"))
	m.push(Transform3D(Basis.IDENTITY, Vector3(0.95, 0.0, 0.95)))
	m.lathe(PackedVector2Array([Vector2(0.16, 0.0), Vector2(0.12, 0.27), Vector2(0.145, 0.29), Vector2(0.145, 0.31), Vector2(0.0, 0.315)]), 7, true)
	m.pop()


## The bare bulb on its flex from the front beam, between the jackets.
static func _bulb(m: PM) -> void:
	var c := _bulb_at()
	m.use("plastic_moulded", Color("#222222"))
	_cord(m, PackedVector3Array([Vector3(c.x, _hf() + 0.02, ZF - 0.04), Vector3(c.x + 0.01, c.y + 0.12, c.z)]), 0.006)
	m.push(Transform3D(Basis.IDENTITY, c + Vector3(0.0, 0.06, 0.0)))
	m.prism(6, 0.016, 0.016, 0.0, 0.05, 0.0, true)
	m.pop()
	m.use("emit_lamp_head")
	m.push(Transform3D(Basis.IDENTITY, c))
	m.lathe(PackedVector2Array([Vector2(0.0, -0.035), Vector2(0.025, -0.02), Vector2(0.03, 0.005), Vector2(0.014, 0.04), Vector2(0.014, 0.06)]), 8, true)
	m.pop()


## The goods: the produce heaps (in their crates or on a jute sheet), the steel and a paraat of potatoes, the sachet
## strips on the front beam, the open gunny sack on the paving and the white sack of stock under the takht.
static func _goods(m: PM, lod: int) -> void:
	var k := 0
	for hp: Array in HEAPS:
		var c := Vector3(float(hp[1]), TAKHT_Y, float(hp[2]))
		var hx: float = hp[3]
		var hz: float = hp[4]
		var tilt: float = hp[7]
		m.push(Transform3D(Basis(Vector3.RIGHT, -tilt), c + Vector3(0.0, hz * sin(tilt), 0.0)))
		if int(hp[6]) == 1:
			_crate(m, hx + 0.02, hz + 0.02, 0.17, lod)
			# the heap fills the crate to its brim and crowns over it
			# (P2-301: its rim a centimetre over the slats' tops when it crowns, else under them: level with them, the
			# two flickered)
			var crown := float(hp[5]) >= 0.19
			var base := 0.135 if crown else 0.12
			_heap(m, Vector3(0.0, base, 0.0), hx + 0.016, hz + 0.016, float(hp[5]) - base + 0.01, hp[0], 0.95, lod, k)
		else:
			if lod == 0 and k == 2:
				# the jute sheet under the onions, its corners folded under
				m.use("plastic_moulded", JUTE)
				m.face([Vector3(-hx - 0.06, 0.004, -hz - 0.05), Vector3(hx + 0.07, 0.004, -hz - 0.04), Vector3(hx + 0.05, 0.004, hz + 0.06), Vector3(-hx - 0.05, 0.004, hz + 0.05)], Vector3.UP)
			_heap(m, Vector3.ZERO, hx, hz, float(hp[5]), hp[0], 1.0, lod, k, true)
		m.pop()
		if tilt > 0.0:
			# the crate is tipped to the customer on a brick under its back edge
			var hzc := hz + 0.02
			var back := 2.0 * hzc * sin(tilt)
			m.use("concrete_precast", Color("#9a5a3e"))
			m.box(Vector3(c.x - 0.11, TAKHT_Y, c.z + hzc * cos(tilt) - 0.08), Vector3(c.x + 0.11, TAKHT_Y + back, c.z + hzc * cos(tilt) - 0.01), 0.004 if lod == 0 else 0.0)
		k += 1
	if lod == 1:
		return
	_steel(m)
	# a steel paraat of potatoes beside the thalis
	m.use("metal_galvanised", STEEL)
	m.push(Transform3D(Basis.IDENTITY, Vector3(0.98, TAKHT_Y, 0.3)))
	m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.17, 0.0), Vector2(0.2, 0.05), Vector2(0.215, 0.06)]), 8, true, 0.0, false)
	_heap(m, Vector3(0.0, 0.02, 0.0), 0.15, 0.12, 0.1, UV_POTATO, 1.0, lod, 9, true)
	m.pop()
	# the sachet strips: a string tied round the beam, the pouches clipped down it, each turned a little on the string
	for st: Array in SACHETS:
		var x: float = st[0]
		var designs: Array = st[1]
		var y0 := _hf() - 0.05
		m.use("plastic_moulded", ROPE)
		# (P2-301: the string behind the pouches, clear of their turned corners, and drawn as two crossed ribbons: a thin
		# closed tube in this kind's two sided plastic met its own back faces at every edge and flickered)
		_cord(m, PackedVector3Array([Vector3(x, _hf() + 0.02, ZF - 0.055), Vector3(x, y0 - 0.14 * designs.size(), ZF - 0.055)]), 0.005)
		m.use("print_sign")
		for j in designs.size():
			var turn := 0.3 * sin(float(j) * 2.2 + x * 7.0)
			_pouch(m, Vector3(x, y0 - 0.14 * j - 0.07, ZF - 0.08), turn, int(designs[j]))
	# the open gunny sack of onions on the paving at the takht's east front, its mouth rolled down
	m.use("plastic_moulded", JUTE)
	m.push(Transform3D(Basis(Vector3.UP, 0.5), Vector3(0.98, 0.0, -0.8)))
	m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.16, 0.0), Vector2(0.225, 0.13), Vector2(0.19, 0.3), Vector2(0.245, 0.325), Vector2(0.205, 0.35)]), 8, true)
	_heap(m, Vector3(0.0, 0.33, 0.0), 0.15, 0.15, 0.07, UV_ONION, 1.0, lod, 11, true)
	m.pop()
	# the sack of stock under the takht: white woven poly, its mouth tied
	m.use("plastic_moulded", Color("#d8d3c6"))
	m.push(Transform3D(Basis(Vector3.UP, 0.4), Vector3(0.62, 0.0, 0.22)))
	m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.2, 0.01), Vector2(0.25, 0.14), Vector2(0.22, 0.34), Vector2(0.1, 0.44), Vector2(0.0, 0.5)]), 7, true)
	m.pop()


## A cord along `pts`, `w` wide: two ribbons crossed along each run (P2-301: this kind's plastic is two sided for the
## tarp, and a thin closed tube drawn so meets its own back faces at its edges and flickers; a ribbon is one surface).
static func _cord(m: PM, pts: PackedVector3Array, w: float) -> void:
	for i in pts.size() - 1:
		var a := pts[i]
		var b := pts[i + 1]
		var d := (b - a).normalized()
		var side := d.cross(Vector3.FORWARD if absf(d.z) < 0.9 else Vector3.UP).normalized()
		for k in 2:
			var o := side.rotated(d, PI * 0.25 + PI * 0.5 * k) * (w * 0.5)
			m.face([a - o, a + o, b + o, b - o])


## A heap of produce with its base rectangle (half sizes hx, hz) at `c` in the frame, `h` high at its crown: a lumpy
## dome (a grid of 4 by 3 cells, 2 by 2 far) whose pieces are the atlas cell `uv`, printed at `dens` of the atlas's
## metre (the cell's pieces at their real size); `round` makes the base an ellipse (in a paraat or a sack mouth).
static func _heap(m: PM, c: Vector3, hx: float, hz: float, h: float, uv: Rect2, dens: float, lod: int, seed: int, round := false) -> void:
	m.use("print_sign")
	var nu := 4 if lod == 0 else 2
	var nv := 4 if lod == 0 else 2
	var idx := []
	for j in nv + 1:
		for i in nu + 1:
			var fu := float(i) / nu * 2.0 - 1.0
			var fv := float(j) / nv * 2.0 - 1.0
			var p := _heap_at(fu, fv, hx, hz, h, seed, round)
			var e := 0.02
			var nx := (_heap_at(fu + e, fv, hx, hz, h, seed, round) - _heap_at(fu - e, fv, hx, hz, h, seed, round))
			var nz := (_heap_at(fu, fv + e, hx, hz, h, seed, round) - _heap_at(fu, fv - e, hx, hz, h, seed, round))
			var nrm := nz.cross(nx).normalized()
			if nrm.y < 0.0:
				nrm = -nrm
			var t := Vector2((p.x + hx) * dens, (p.z + hz) * dens)
			t = Vector2(minf(t.x, uv.size.x), minf(t.y, uv.size.y))
			idx.append(m.vert(c + p, nrm, uv.position + t))
	for j in nv:
		for i in nu:
			var a: int = idx[j * (nu + 1) + i]
			var b: int = idx[j * (nu + 1) + i + 1]
			var d: int = idx[(j + 1) * (nu + 1) + i]
			var e2: int = idx[(j + 1) * (nu + 1) + i + 1]
			m.tri_i(a, b, e2)
			m.tri_i(a, e2, d)


## A point of the heap at (fu, fv) in -1..1: a dome falling to a low rim, with lumps of about one piece's size.
static func _heap_at(fu: float, fv: float, hx: float, hz: float, h: float, seed: int, round: bool) -> Vector3:
	var x := fu * hx
	var z := fv * hz
	if round:
		# the square grid pulled in to an ellipse (corners onto the rim)
		var k := maxf(absf(fu), absf(fv))
		var l := Vector2(fu, fv).length()
		if l > 1e-5:
			x = fu / l * k * hx
			z = fv / l * k * hz
	var r2 := clampf((x / hx) * (x / hx) + (z / hz) * (z / hz), 0.0, 1.0) if round else clampf(maxf(fu * fu, fv * fv), 0.0, 1.0)
	# a pile on the board slopes from its crown to a low foot; a crate's fill is level with the brim, crowned a little
	var dome := 0.08 + 0.92 * pow(1.0 - sqrt(r2), 0.85) if round else 0.6 + 0.4 * (1.0 - r2)
	var lump := 0.01 * sin(x * 17.0 + float(seed) * 1.7) * cos(z * 15.0 + float(seed) * 2.3)
	return Vector3(x, h * dome + lump * (1.0 - r2 * 0.5), z)


## A wooden crate, half sizes hx, hz, `h` tall, standing on the frame's origin: four sides of rough slats (the atlas's
## crate cell, outside and in), no lid; the produce heap fills it.
static func _crate(m: PM, hx: float, hz: float, h: float, lod: int) -> void:
	m.use("print_sign")
	var cs := [Vector3(-hx, 0.0, -hz), Vector3(hx, 0.0, -hz), Vector3(hx, 0.0, hz), Vector3(-hx, 0.0, hz)]
	for k in 4:
		var a: Vector3 = cs[k]
		var b: Vector3 = cs[(k + 1) % 4]
		var out := (a + b).normalized()
		out.y = 0.0
		var nrm := Vector3(signf(out.x), 0.0, 0.0) if absf(a.z - b.z) > 0.01 else Vector3(0.0, 0.0, signf(out.z))
		var w := (b - a).length()
		var uv := Rect2(UV_CRATE.position, Vector2(minf(w, UV_CRATE.size.x), UV_CRATE.size.y * h / 0.25))
		# the print reads left to right for a reader outside: the reader's right is -nrm x up
		if (b - a).dot((-nrm).cross(Vector3.UP)) < 0.0:
			var t := a
			a = b
			b = t
		m.picture(a, b, b + Vector3(0, h, 0), a + Vector3(0, h, 0), nrm, uv)
		if lod == 0:
			var ia := a - nrm * 0.015
			var ib := b - nrm * 0.015
			if k % 2 == 0:
				# the top of the long slats (the short ends are seen edge on)
				m.picture(a + Vector3(0, h, 0), b + Vector3(0, h, 0), ib + Vector3(0, h, 0), ia + Vector3(0, h, 0), Vector3.UP, Rect2(UV_CRATE.position + Vector2(0.0, 0.01), Vector2(minf(w, 0.5), 0.012)))


## A sealed sachet pouch, 0.09 by 0.13 m, hanging with its top centre at `top`, turned `turn` on its string: its front
## and back bulge 8 mm at the middle (a filled pillow), the seals flat; the print is sachet `design` of the atlas.
static func _pouch(m: PM, top: Vector3, turn: float, design: int) -> void:
	var w := 0.09
	var h := 0.13
	var cell := Rect2(UV_PACKS.position + Vector2(float(design % 4) * 0.125, float(design / 4) * 0.25), Vector2(0.125, 0.25))
	var bs := Basis(Vector3.UP, turn)
	for side: float in [-1.0, 1.0]:
		var idx := []
		for j in 3:
			for i in 3:
				var fu := float(i) / 2.0
				var fv := float(j) / 2.0
				var bulge := 0.008 * sin(PI * fu) * sin(PI * fv) * (1.0 if (j == 1) else 0.6)
				if j != 1:
					bulge = 0.0
				var p := Vector3((fu - 0.5) * w, 0.07 - fv * h, side * (0.002 + bulge))
				var nrm := Vector3((0.5 - fu) * 0.6 * absf(side) * (1.0 if j == 1 else 0.0), 0.0, side).normalized()
				var u := fu if side < 0.0 else 1.0 - fu
				idx.append(m.vert(top + bs * p, bs * nrm, cell.position + Vector2(u * cell.size.x, fv * cell.size.y)))
		for j in 2:
			for i in 2:
				var a: int = idx[j * 3 + i]
				var b: int = idx[j * 3 + i + 1]
				var c: int = idx[(j + 1) * 3 + i]
				var d: int = idx[(j + 1) * 3 + i + 1]
				m.tri_i(a, b, d)
				m.tri_i(a, d, c)


## The steel at the east end of the takht: a stack of thalis with their rims, three tumblers and a stack of katoris.
static func _steel(m: PM) -> void:
	m.use("metal_galvanised", STEEL)
	m.push(Transform3D(Basis.IDENTITY, Vector3(0.5, TAKHT_Y, -0.28)))
	var plates := PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.13, 0.0), Vector2(0.156, 0.022), Vector2(0.153, 0.042), Vector2(0.162, 0.062), Vector2(0.0, 0.064)])
	m.lathe(plates, 10, true, 0.0, false)
	m.pop()
	for k in 3:
		m.push(Transform3D(Basis.IDENTITY, Vector3(0.82 + 0.09 * k, TAKHT_Y, -0.36 + 0.05 * (k % 2))))
		m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.03, 0.0), Vector2(0.037, 0.11), Vector2(0.033, 0.11), Vector2(0.026, 0.01)]), 6, true, 0.0, false)
		m.pop()
	m.push(Transform3D(Basis.IDENTITY, Vector3(0.78, TAKHT_Y, 0.22)))
	m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.05, 0.0), Vector2(0.075, 0.035), Vector2(0.08, 0.07), Vector2(0.0, 0.04)]), 8, true, 0.0, false)
	m.pop()


# ---------------------------------------------------------------------------------------------------------------------
# (P2-772) The variants of the stall market on the sand strip (owner photo 04, Netaji Subhash Marg, Street View
# 2025-10: clothes, shoes, steel and packet stalls under blue tarps, shut at night under the same sheets).

const CLOTH := [Color("#b8322b"), Color("#e2c44a"), Color("#2f6f8f"), Color("#e8e1d2"), Color("#6b3d6e"), Color("#3f7d4a"), Color("#d9822b"), Color("#22303f"), Color("#c95b86"), Color("#8a6a4a")]
const CARTON := Color("#a8845a")
const CARTON_WHITE := Color("#d6d1c4")
const PACKS := [Color("#c83a2c"), Color("#e7b53a"), Color("#2c5fa8"), Color("#2f8a4a"), Color("#e46a2a")]
const HANGER := Color("#3a3a3a")
## How far back each kurta hangs on the rail: neighbours 5.5 cm or more apart (a garment's faces lie 12 and 18 mm off
## its middle, so a smaller step can bring one's back into the next one's front plane).
const RACK_BACK := [0.0, 0.07, 0.01, 0.08, 0.0, 0.07, 0.015]


## The table base: planks on two stacks of fruit crates (the crate cell of the goods atlas), top at TAKHT_Y.
static func _table(m: PM, lod: int) -> void:
	m.use("wood_plank")
	m.box(Vector3(-1.3, TAKHT_Y - 0.04, -0.6), Vector3(1.3, TAKHT_Y, 0.6), 0.008 if lod == 0 else 0.0, true)
	if lod == 2:
		return
	for x: float in [-0.85, 0.85]:
		for k in 2:
			m.push(Transform3D(Basis(Vector3.UP, 0.06 * (k * 2 - 1) + x * 0.03), Vector3(x, 0.28 * k, 0.0)))
			_crate(m, 0.28, 0.42, 0.28, lod)
			m.pop()


## Folded clothes in stacks on the bed (each fold a slab a shade off its neighbour), and either jackets on hangers from
## the front beam or (`rack`) a rail of hung kurtas across the front between the poles.
static func _cloth_goods(m: PM, lod: int, rack: bool) -> void:
	var seed := int(V.get("seed", 3))
	var stacks := [[-0.9, -0.25], [-0.45, -0.3], [0.0, -0.25], [0.45, -0.3], [0.9, -0.25], [-0.7, 0.3], [-0.2, 0.3], [0.3, 0.3]]
	if rack:
		stacks = [[-0.8, 0.0], [-0.25, 0.05], [0.3, 0.0], [0.85, 0.05]]
	var e := 0.012 if lod == 0 else 0.0
	for si in stacks.size():
		var st: Array = stacks[si]
		var n := 3 + (si * 7 + seed) % 4
		if lod == 1:
			n = mini(n, 3)
		var y := TAKHT_Y
		for k in n:
			var col: Color = CLOTH[(si * 3 + k * 5 + seed) % CLOTH.size()]
			m.use("plastic_moulded", col.darkened(0.05 * (k % 2)))
			var dx := 0.015 * sin(float(k * 3 + si))
			var dz := 0.012 * cos(float(k * 5 + si))
			var t := 0.05 + 0.012 * ((k + si) % 3)
			# (the soft rounded edge on every other fold: the budget of a medium prop is 2,000 triangles)
			m.box(Vector3(st[0] - 0.19 + dx, y, st[1] - 0.15 + dz), Vector3(st[0] + 0.19 + dx, y + t, st[1] + 0.15 + dz), e if k % 2 == 1 or k == n - 1 else 0.0)
			y += t
	if lod > 0:
		return
	var hf := _hf()
	if rack:
		# the rail: a galvanised pipe lashed to the front poles, the kurtas hung on it
		m.use("metal_galvanised")
		var ry := hf - 0.18
		m.tube(PackedVector3Array([Vector3(-HX + 0.03, ry, ZF - 0.07), Vector3(HX - 0.03, ry, ZF - 0.07)]), 0.014, 6, true)
		for i in 7:
			var x := -1.15 + 0.38 * i
			# every other one a hanger's width further back on the rail (side by side, square to the rail: turned, two
			# neighbours cross within 4 mm of one plane and flicker)
			_garment(m, Vector3(x, ry, ZF - 0.07 + float(RACK_BACK[i])), 0.36, 0.95, CLOTH[(i * 3 + seed) % CLOTH.size()], 0.0)
	else:
		# three jackets on hangers from the front beam, every other one further back (their sleeves would meet)
		for i in 3:
			var x := -1.0 + 0.75 * i
			_garment(m, Vector3(x, hf - 0.02, ZF - 0.07 + 0.05 * (i % 2)), 0.46, 0.62, CLOTH[(i * 4 + seed + 1) % CLOTH.size()], 0.0)


## A garment on its hanger under the bar at `top`: a body panel with its sleeves, front and back 1 cm apart, turned
## `turn` on its hook (a jacket 0.6 m long, a kurta near a metre).
static func _garment(m: PM, top: Vector3, w: float, ln: float, col: Color, turn: float) -> void:
	var bs := Basis(Vector3.UP, turn)
	m.use("plastic_moulded", HANGER)
	_cord(m, PackedVector3Array([top + Vector3(0, 0.02, 0), top + Vector3(0, -0.08, 0)]), 0.006)
	m.use("plastic_moulded", col)
	var y0 := -0.08
	for side: float in [-1.0, 1.0]:
		var z := side * 0.012
		var nrm := bs * Vector3(0, 0, side)
		var body := [Vector3(-w * 0.5, y0 - 0.04, z), Vector3(w * 0.5, y0 - 0.04, z), Vector3(w * 0.55, y0 - ln, z), Vector3(-w * 0.55, y0 - ln, z)]
		m.face(_turned(top, bs, body), nrm)
		# the sleeves 6 mm out of the body's plane (P2-301: within 4 mm the two flicker where they overlap)
		var zs := side * 0.018
		for sx: float in [-1.0, 1.0]:
			var sl := [Vector3(sx * w * 0.5, y0 - 0.04, zs), Vector3(sx * (w * 0.5 + 0.16), y0 - 0.12, zs), Vector3(sx * (w * 0.5 + 0.12), y0 - 0.5, zs), Vector3(sx * w * 0.5, y0 - 0.22, zs)]
			if sx < 0.0:
				sl.reverse()
			m.face(_turned(top, bs, sl), nrm)
	# the collar a shade darker
	m.use("plastic_moulded", col.darkened(0.25))
	m.face(_turned(top, bs, [Vector3(-0.08, y0, 0.0), Vector3(0.08, y0, 0.0), Vector3(0.06, y0 - 0.07, -0.016), Vector3(-0.06, y0 - 0.07, -0.016)]), bs * Vector3(0, 0.3, -1).normalized())


static func _turned(top: Vector3, bs: Basis, pts: Array) -> Array:
	var out := []
	for p: Vector3 in pts:
		out.append(top + bs * p)
	return out


## Boxed stock and packets: cartons stacked at the back of the table (brown and white, their flaps taped), a tray of
## bright packets at the front, cartons under the table and the sachet strips on the front beam.
static func _carton_goods(m: PM, lod: int) -> void:
	var seed := int(V.get("seed", 5))
	var e := 0.01 if lod == 0 else 0.0
	var backs := [[-1.0, 0.35, 0.42, 0.3, 0.32], [-0.55, 0.35, 0.36, 0.3, 0.26], [0.05, 0.36, 0.44, 0.32, 0.3], [0.6, 0.34, 0.4, 0.3, 0.36], [1.02, 0.35, 0.36, 0.3, 0.28]]
	for i in backs.size():
		var b: Array = backs[i]
		var levels := 1 + (i + seed) % 2
		var y := TAKHT_Y
		for k in levels:
			m.use("plastic_moulded", CARTON if (i + k + seed) % 3 != 0 else CARTON_WHITE)
			var hx := float(b[2]) * 0.5 - 0.03 * k
			var hz := float(b[3]) * 0.5
			m.box(Vector3(float(b[0]) - hx, y, float(b[1]) - hz), Vector3(float(b[0]) + hx, y + float(b[4]), float(b[1]) + hz), e)
			if lod == 0 and k == levels - 1:
				# the tape over the top carton (6 mm proud: within 4 mm of the lid the finish refuses it)
				m.use("plastic_moulded", Color("#c9a86a"))
				m.box(Vector3(float(b[0]) - 0.03, y + float(b[4]), float(b[1]) - hz - 0.006), Vector3(float(b[0]) + 0.03, y + float(b[4]) + 0.006, float(b[1]) + hz + 0.006))
			y += float(b[4])
	# the packets in the front rows: soap, biscuits, matchboxes, in their colours
	var cols := 10 if lod == 0 else 5
	for j in 2:
		for i in cols:
			var w := 2.3 / cols
			var x0 := -1.15 + i * w
			m.use("plastic_moulded", PACKS[(i * 3 + j * 2 + seed) % PACKS.size()])
			var h := 0.06 + 0.04 * ((i + j) % 3)
			m.box(Vector3(x0 + 0.01, TAKHT_Y, -0.55 + j * 0.2), Vector3(x0 + w - 0.01, TAKHT_Y + h, -0.4 + j * 0.2))
	if lod > 0:
		return
	# two cartons of stock under the table
	m.use("plastic_moulded", CARTON.darkened(0.1))
	m.box(Vector3(-0.35, 0.0, -0.2), Vector3(0.15, 0.36, 0.25), e)
	m.box(Vector3(0.2, 0.0, -0.15), Vector3(0.55, 0.3, 0.2), e)
	# the sachet strips on the front beam, as the produce stall's
	for st: Array in SACHETS:
		var x: float = st[0] - 1.3
		var designs: Array = st[1]
		var y0 := _hf() - 0.05
		m.use("plastic_moulded", ROPE)
		_cord(m, PackedVector3Array([Vector3(x, _hf() + 0.02, ZF - 0.055), Vector3(x, y0 - 0.14 * designs.size(), ZF - 0.055)]), 0.005)
		m.use("print_sign")
		for j in designs.size():
			_pouch(m, Vector3(x, y0 - 0.14 * j - 0.07, ZF - 0.08), 0.3 * sin(float(j) * 2.2 + x * 7.0), int(designs[(j + seed) % designs.size()]))


## Steel ware: stacks of thalis, tumblers and katoris on the bed (the produce stall's steel), pots with their lids, and
## a row of buckets on the paving in front, one inside the other.
static func _steel_goods(m: PM, lod: int) -> void:
	m.use("metal_galvanised", STEEL)
	var sides := 8 if lod == 0 else 6
	var plates := PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.13, 0.0), Vector2(0.156, 0.022), Vector2(0.153, 0.042), Vector2(0.162, 0.062), Vector2(0.0, 0.064)])
	for x: float in [-1.0, -0.6, 0.6]:
		m.push(Transform3D(Basis.IDENTITY, Vector3(x, TAKHT_Y, -0.3)))
		m.lathe(plates, sides, true, 0.0, false)
		m.pop()
	# the pots (patila) in a nest with their lids
	for k in 3:
		var r := 0.17 - 0.035 * k
		m.push(Transform3D(Basis.IDENTITY, Vector3(-0.15 + 0.38 * k, TAKHT_Y, 0.25)))
		m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(r * 0.9, 0.0), Vector2(r, 0.04), Vector2(r, r * 1.1), Vector2(r * 0.97, r * 1.12), Vector2(r * 0.3, r * 1.25), Vector2(0.0, r * 1.25)]), sides, true, 0.0, false)
		m.pop()
	for k in 6:
		m.push(Transform3D(Basis.IDENTITY, Vector3(0.0 + 0.08 * k, TAKHT_Y, -0.36 + 0.06 * (k % 2))))
		m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.03, 0.0), Vector2(0.037, 0.11), Vector2(0.0, 0.11)]), 6, true, 0.0, false)
		m.pop()
	if lod > 0:
		return
	m.push(Transform3D(Basis.IDENTITY, Vector3(1.0, TAKHT_Y, 0.2)))
	m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.05, 0.0), Vector2(0.075, 0.035), Vector2(0.08, 0.07), Vector2(0.0, 0.07)]), 8, true, 0.0, false)
	m.pop()
	# buckets nested in twos on the paving before the bed, a ladle and strainers hung from the front beam
	for k in 3:
		m.push(Transform3D(Basis.IDENTITY, Vector3(-0.8 + 0.55 * k, 0.0, -0.82)))
		m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.12, 0.0), Vector2(0.16, 0.3), Vector2(0.168, 0.31), Vector2(0.0, 0.31)]), 7, true, 0.0, false)
		m.pop()
	for i in 4:
		var x := -0.9 + 0.55 * i
		var top := Vector3(x, _hf() - 0.03, ZF - 0.07)
		m.use("plastic_moulded", ROPE)
		_cord(m, PackedVector3Array([top, top + Vector3(0, -0.22, 0)]), 0.005)
		m.use("metal_galvanised", STEEL)
		m.push(Transform3D(Basis(Vector3.RIGHT, PI * 0.5), top + Vector3(0, -0.36, 0.0)))
		m.lathe(PackedVector2Array([Vector2(0.0, -0.012), Vector2(0.11, -0.012), Vector2(0.12, 0.012), Vector2(0.0, 0.012)]), 8, true, 0.0, false)
		m.pop()


## The night state: the tarp's front flap let down to the paving over the bed and the goods, the sides and back drawn
## down too, the hems weighted with stones and roped round the front poles; the bed's foot shows under the hem.
static func _shut(m: PM, lod: int) -> void:
	var hf := _hf()
	var hb := _hb()
	var nx: int = [8, 4, 1][lod]
	var ny: int = [4, 2, 1][lod]
	var base := _tarp_col().lerp(_faded(), 0.45)
	m.use("plastic_moulded", base)
	# the front: from the front beam down to 6 cm over the paving, bulged out over the bed's edge, its folds vertical
	var zf := ZF - 0.09
	var pts := []
	for j in ny + 1:
		var row := []
		var t := float(j) / ny
		var y := lerpf(hf - 0.02, 0.06, t)
		for i in nx + 1:
			var x := lerpf(-HX, HX, float(i) / nx)
			var fold := 0.035 * sin(float(i) * 2.6 + 0.7) * t if lod < 2 else 0.0
			var belly := -0.05 * sin(PI * t) if lod < 2 else 0.0
			row.append(Vector3(x, y, zf + fold + belly - 0.05 * t * t))
		pts.append(row)
	for j in ny:
		for i in nx:
			var shade := 0.06 * absf(sin(float(i) * 3.1 + float(j) * 1.7))
			m.tint(base.darkened(shade).lerp(HEM, 0.5 if j == ny - 1 and lod == 0 else 0.0))
			m.face([pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i]], Vector3.FORWARD)
	# the sides and the back, each from its beam to the paving
	var sz := [ZF - 0.09, ZB + 0.14]
	var ns: int = [3, 2, 1][lod]
	for sx: float in [-1.0, 1.0]:
		var x := sx * (HX + 0.09)
		var col := base.darkened(0.08)
		m.tint(col)
		for i in ns:
			var za := lerpf(sz[0], sz[1], float(i) / ns)
			var zb := lerpf(sz[0], sz[1], float(i + 1) / ns)
			var ya := lerpf(hf, hb, float(i) / ns) - 0.02
			var yb := lerpf(hf, hb, float(i + 1) / ns) - 0.02
			var kick := sx * 0.03 * float(i % 2)
			m.face([Vector3(x, 0.06, za), Vector3(x + kick, 0.06, zb), Vector3(x + kick, yb, zb), Vector3(x, ya, za)], Vector3(sx, 0, 0))
	m.tint(base.darkened(0.12))
	m.face([Vector3(HX + 0.09, 0.06, ZB + 0.14), Vector3(-HX - 0.09, 0.06, ZB + 0.14), Vector3(-HX - 0.09, hb - 0.02, ZB + 0.14), Vector3(HX + 0.09, hb - 0.02, ZB + 0.14)], Vector3.BACK)
	if lod > 0:
		return
	# the ropes round the front poles that hold the flap down, and the stones on its hem
	m.use("plastic_moulded", ROPE)
	for sx: float in [-1.0, 1.0]:
		for y: float in [0.9, 1.6]:
			_cord(m, PackedVector3Array([Vector3(sx * (HX - 0.25), y, zf - 0.09), Vector3(sx * (HX + 0.09), y + 0.02, zf - 0.02), Vector3(sx * (HX + 0.09), y + 0.02, ZF + 0.05)]), 0.01)
	m.use("concrete_precast")
	for x: float in [-1.0, -0.1, 0.85]:
		m.push(Transform3D(Basis(Vector3.UP, x * 2.0), Vector3(x, 0.0, zf - 0.2)))
		m.box(Vector3(-0.1, 0.0, -0.08), Vector3(0.1, 0.12, 0.08), 0.015)
		m.pop()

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
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const PP := preload("res://world/props/prop_parts.gd")
const SOURCE := "code_model"
const LOD_M := [35.0, 100.0, 250.0]
const SHADOW := [true, true, false]
const OPTS := {
	"wood_plank": {"tone": Color("#8a7754"), "tone2": Color("#6b5a3e"), "piece": [2.6, 0.2], "wear": 0.8, "contact": 1, "age": [3.0, 0.4, 0.4, 0.7], "marks": [0.3, 0.0, 0.62, 0.0]},
	"plastic_moulded": {"tone2": Color("#5a544a"), "wear": 0.4, "contact": 1, "age": [6.0, 0.3, 0.3, 0.6], "cull": false},
	"concrete_precast": {"piece": [3.0, 3.0], "wear": 0.8, "contact": 1, "age": [3.0, 0.3, 0.5, 0.85]},
	"emit_lamp_head": {"body": Color("#e9e4d6")},
	"metal_galvanised": {"tone": Color("#b9bbb8"), "wear": 0.45, "contact": 1, "age": [5.0, 0.0, 0.25, 0.7]},
}
## Baked from itself (the tea stall's method): the tarp's shade on the takht and the goods, occlusion at every joint;
## the tarp, the cloth goods and the ropes (plastic_moulded, two sided: one baked normal cannot light both faces of the
## sheet, and the cloth stays clean) are skipped.
const BAKE := {"lods": [0], "texel": 0.02, "scale": [3], "cage": 0.01, "ao": 0.25, "height": 0.004, "crease": 40, "ground": true, "skip": ["plastic_moulded"]}
## The bulb on the front beam, lit at night (the props street hangs a small warm light under it).
const LIGHTS := [Vector3(-0.08, 1.86, -0.99)]
const LIGHT := {"energy": 1.4, "range": 6.0}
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
## The folded goods (P2-160 round 3; critic of P2-013: "plain coloured boxes, a toy look at 2 m"): stacks of folded
## shirts and trousers, each piece a soft fold (its front edge rounded where the cloth turns, a little narrower or wider
## than the one under it and turned a few degrees), [x, z, width, depth, tints bottom to top]; the steel at the east
## end (a stack of thalis, tumblers), strips of snack and shampoo sachets hung from the front beam, and a white sack of
## stock under the takht, as on the Lal Qila side stalls (Street View 04 of Netaji Subhash Marg, 2025-10).
const STACKS := [
	[-1.0, -0.26, 0.38, 0.3, [Color("#8e3a35"), Color("#cfc6b2"), Color("#34405e"), Color("#8e3a35"), Color("#5d6b4a")]],
	[-0.55, -0.3, 0.34, 0.28, [Color("#46664c"), Color("#bba878"), Color("#7a4a5a"), Color("#bba878")]],
	[-0.1, -0.24, 0.4, 0.32, [Color("#5e4166"), Color("#a86a80"), Color("#d6d0c2"), Color("#4f3134"), Color("#8b8f96")]],
	[-0.78, 0.27, 0.42, 0.34, [Color("#262f45"), Color("#262f45"), Color("#6f7b8a"), Color("#262f45"), Color("#a19a8a")]],
	[-0.22, 0.3, 0.42, 0.34, [Color("#c9c1ad"), Color("#8d7259"), Color("#3d5e48"), Color("#9c4a35"), Color("#c9c1ad")]],
]
## The jackets on the front beam: [x, tint].
const JACKETS := [[-1.0, Color("#3a2a24")], [-0.45, Color("#a32b2b")]]
## The sachet strips on the front beam: [x, tints of the sachets top to bottom].
const SACHETS := [[0.5, [Color("#e0b21f"), Color("#d4462f"), Color("#e0b21f"), Color("#2f6fb3"), Color("#e0b21f"), Color("#d4462f")]],
	[0.92, [Color("#2a8a4f"), Color("#e9e2d0"), Color("#2a8a4f"), Color("#c03a7a"), Color("#2a8a4f"), Color("#e9e2d0")]]]
const STEEL := Color("#c4c6c4")


static func build(lod: int) -> PM:
	return _draw(PM.new(), lod)


## The high build for the bake (BAKE): the game level itself (occlusion under the tarp and at the joints, curvature).
static func high() -> PH:
	return _draw(PH.new(), 0) as PH


static func _draw(m: PM, lod: int) -> PM:
	_frame(m, lod)
	_takht(m, lod)
	_tarp(m, lod)
	if lod < 2:
		_goods(m, lod)
	if lod == 0:
		_stones(m)
		_stool(m)
		_bulb(m)
	return m


static func _frame(m: PM, lod: int) -> void:
	m.use("wood_plank")
	var sides: int = [7, 5, 3][lod]
	for c: Vector3 in [Vector3(-HX, HF, ZF), Vector3(HX, HF, ZF), Vector3(-HX, HB, ZB), Vector3(HX, HB, ZB)]:
		# a bamboo pole, a little bent, set straight on the paving
		var lean := Vector3(0.02 if c.x > 0.0 else -0.015, 0.0, 0.01)
		m.tube(PackedVector3Array([Vector3(c.x, 0.0, c.z), Vector3(c.x, c.y * 0.5, c.z) + lean, Vector3(c.x, c.y + 0.06, c.z)]), 0.035, sides, true)
		if lod == 0:
			# the nodes of the bamboo
			for y: float in [0.7, 1.55]:
				if y < c.y:
					m.push(Transform3D(Basis.IDENTITY, Vector3(c.x, y, c.z) + lean * minf(y / (c.y * 0.5), 1.0)))
					m.prism(sides, 0.039, 0.039, 0.0, 0.025, 0.0, true, 0.0, false)
					m.pop()
	var r := 0.03
	m.tube(PackedVector3Array([Vector3(-HX - 0.15, HF, ZF - 0.04), Vector3(HX + 0.15, HF, ZF - 0.04)]), r, sides, true)
	m.tube(PackedVector3Array([Vector3(-HX - 0.15, HB, ZB + 0.04), Vector3(HX + 0.15, HB, ZB + 0.04)]), r, sides, true)
	if lod < 2:
		for x: float in [-HX - 0.04, HX + 0.04]:
			m.tube(PackedVector3Array([Vector3(x, HF - 0.03, ZF - 0.1), Vector3(x, HB - 0.03, ZB + 0.1)]), r, sides, true)
	if lod == 0:
		# rope lashings at the joints
		m.use("plastic_moulded", ROPE)
		for c: Vector3 in [Vector3(-HX, HF, ZF), Vector3(HX, HF, ZF), Vector3(-HX, HB, ZB), Vector3(HX, HB, ZB)]:
			m.push(Transform3D(Basis.IDENTITY, c + Vector3(0.0, -0.05, 0.0)))
			m.prism(6, 0.042, 0.042, 0.0, 0.08, 0.0, true, 0.0, false)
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
	m.use("plastic_moulded", BLUE)
	var nx: int = [10, 4, 1][lod]
	var nz: int = [6, 3, 1][lod]
	var pts := _tarp_grid(nx, nz, lod)
	for j in nz:
		for i in nx:
			# the torn back corner (east): no tarp there
			if lod == 0 and j == nz - 1 and i == nx - 1:
				continue
			var u := (float(i) + 0.5) / nx
			var v := (float(j) + 0.5) / nz
			var bleach := clampf(sin(PI * u) * sin(PI * v) * 1.2, 0.0, 1.0)
			var col := BLUE.lerp(BLUE_FADED, bleach * 0.85)
			# the dried water stain in the lowest part of the sag
			var low := clampf(1.0 - Vector2((u - 0.5) * 2.4, (v - 0.55) * 2.2).length(), 0.0, 1.0)
			col = col.lerp(STAIN, low * 0.45)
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
			m.tint(BLUE.lerp(BLUE_FADED, 0.3))
			var a1 := a + Vector3(0.0, -da * 0.55, 0.0) + wa
			var b1 := b + Vector3(0.0, -db * 0.55, 0.0) + wb
			m.face([a, b, b1, a1], Vector3.FORWARD)
			m.tint(HEM)
			m.face([a1, b1, b + Vector3(0.0, -db, -0.015) + wb, a + Vector3(0.0, -da, -0.015) + wa], Vector3.FORWARD)
	if lod > 0:
		return
	# the patches, a layer step over the sheet
	for p: Array in PATCHES:
		var c0: Vector2i = p[0]
		var cw: Vector2i = p[1]
		m.tint(p[2])
		var corner := func(fu: float, fv: float) -> Vector3:
			return _bilerp(pts, float(c0.x) + fu * cw.x, float(c0.y) + fv * cw.y) + Vector3(0.0, 0.004, 0.0)
		var k := 2
		for jj in k:
			for ii in k:
				var f0 := 0.08 + 0.84 * float(ii) / k
				var f1 := 0.08 + 0.84 * float(ii + 1) / k
				var g0 := 0.1 + 0.8 * float(jj) / k
				var g1 := 0.1 + 0.8 * float(jj + 1) / k
				_quad(m, corner.call(f0, g0), corner.call(f1, g0), corner.call(f1, g1), corner.call(f0, g1))
	# the ropes: from the front corners down to the poles, ties from the grommets round the front beam, the back
	# corners down to the stones
	m.use("plastic_moulded", ROPE)
	for sx: float in [-1.0, 1.0]:
		var top: Vector3 = pts[0][0 if sx < 0.0 else nx]
		m.tube(PackedVector3Array([top + Vector3(0.0, -0.3, -0.03), Vector3(sx * HX, 1.6, ZF - 0.03)]), 0.005, 3, false)
	for i: int in TIES:
		var g: Vector3 = pts[0][i]
		var bm := Vector3(g.x, HF, ZF - 0.04)
		m.tube(PackedVector3Array([g + Vector3(0.0, -0.02, -0.02), bm + Vector3(0.0, -0.045, -0.035), bm + Vector3(0.0, -0.04, 0.035), bm + Vector3(0.0, 0.035, 0.03), g + Vector3(0.0, 0.01, 0.0)]), 0.0045, 3, false)
	for k in 2:
		var corner: Vector3 = pts[nz][0] if k == 0 else pts[nz - 1][nx]
		var st: Vector3 = STONE_AT[k]
		m.tube(PackedVector3Array([corner + Vector3(0.0, -0.01, 0.0), st + Vector3(0.0, 0.12, 0.0)]), 0.005, 3, false)


## The tarp's points: (nx + 1) by (nz + 1) over the beams, the sag with its creases.
static func _tarp_grid(nx: int, nz: int, lod: int) -> Array:
	var x0 := -HX - 0.2
	var x1 := HX + 0.2
	var z0 := ZF - 0.12
	var z1 := ZB + 0.12
	var pts := []
	for j in nz + 1:
		var row := []
		var v := float(j) / nz
		for i in nx + 1:
			var u := float(i) / nx
			var y := lerpf(HF, HB, v) + 0.045
			# sag between the beams (front and back) and between the side beams, creases running to the ties
			var s := 0.26 * sin(PI * v) * (0.35 + 0.65 * sin(PI * u))
			s += 0.018 * sin(u * 31.0 + v * 7.0) * sin(PI * v)
			if lod == 2:
				s = 0.0
			# the torn corner's neighbours droop
			if lod == 0 and i >= nx - 1 and j >= nz - 1:
				s += 0.08
			row.append(Vector3(lerpf(x0, x1, u), y - s, lerpf(z0, z1, v)))
		pts.append(row)
	return pts


## A point of the grid at fractional cell (i, j).
static func _bilerp(pts: Array, fi: float, fj: float) -> Vector3:
	var i := clampi(int(fi), 0, (pts[0] as Array).size() - 2)
	var j := clampi(int(fj), 0, pts.size() - 2)
	var u := fi - i
	var v := fj - j
	var a: Vector3 = (pts[j][i] as Vector3).lerp(pts[j][i + 1], u)
	var b: Vector3 = (pts[j + 1][i] as Vector3).lerp(pts[j + 1][i + 1], u)
	return a.lerp(b, v)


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
	var c: Vector3 = LIGHTS[0]
	m.use("plastic_moulded", Color("#222222"))
	m.tube(PackedVector3Array([Vector3(c.x, HF + 0.02, ZF - 0.04), Vector3(c.x + 0.01, c.y + 0.12, c.z)]), 0.003, 3, false)
	m.push(Transform3D(Basis.IDENTITY, c + Vector3(0.0, 0.06, 0.0)))
	m.prism(6, 0.016, 0.016, 0.0, 0.05, 0.0, true)
	m.pop()
	m.use("emit_lamp_head")
	m.push(Transform3D(Basis.IDENTITY, c))
	m.lathe(PackedVector2Array([Vector2(0.0, -0.035), Vector2(0.025, -0.02), Vector2(0.03, 0.005), Vector2(0.014, 0.04), Vector2(0.014, 0.06)]), 8, true)
	m.pop()


## The goods: the folded clothes in stacks, the steel, the jackets and the sachet strips on the front beam, the sack.
static func _goods(m: PM, lod: int) -> void:
	m.use("plastic_moulded")
	for s: Array in STACKS:
		var tints: Array = s[4]
		var n := tints.size()
		var w: float = s[2]
		var dp: float = s[3]
		if lod == 1:
			# the far level: one block of the stack's first colour, its front rounded
			m.tint(tints[0])
			_fold(m, Vector3(float(s[0]), TAKHT_Y, float(s[1])), w, dp, 0.045 * n, 0.0)
			continue
		var y := TAKHT_Y
		for k in n:
			var h := 0.04 + 0.012 * sin(float(k) * 2.3 + float(s[0]) * 5.0)
			var dw := 0.025 * sin(float(k) * 1.7 + float(s[1]) * 3.0)
			var off := Vector3(sin(float(k) * 1.9 + float(s[0])) * 0.014, 0.0, cos(float(k) * 2.6) * 0.012)
			m.tint(tints[k])
			_fold(m, Vector3(float(s[0]), y, float(s[1])) + off, w + dw, dp, h - 0.002, 0.05 * sin(float(k) * 3.1 + float(s[0])))
			y += h
	if lod == 1:
		return
	_steel(m)
	m.use("plastic_moulded")
	for j in JACKETS.size():
		var jk: Array = JACKETS[j]
		m.tint(jk[1])
		m.push(Transform3D(Basis.IDENTITY, Vector3(float(jk[0]), HF - 0.08, ZF - 0.06)))
		# a jacket on its hanger: shoulders, sleeves hanging, the body, 0.04 m thick
		var o := PackedVector2Array([Vector2(-0.2, -0.75), Vector2(0.2, -0.75), Vector2(0.21, -0.25), Vector2(0.27, -0.6), Vector2(0.33, -0.58),
			Vector2(0.27, -0.1), Vector2(0.18, -0.03), Vector2(0.05, -0.05), Vector2(-0.05, -0.05), Vector2(-0.18, -0.03), Vector2(-0.27, -0.1),
			Vector2(-0.33, -0.58), Vector2(-0.27, -0.6), Vector2(-0.21, -0.25)])
		m.push(PM.on_face(Vector3.FORWARD, Vector3.ZERO) * Transform3D(Basis.IDENTITY.scaled(Vector3(0.82, 0.86, 1.0)), Vector3.ZERO))
		m.slab(o, -0.015, 0.015, 0.0, true, true)
		m.pop()
		m.tint(Color("#2a2a2a"))
		m.tube(PackedVector3Array([Vector3(0.0, 0.08, 0.02), Vector3(0.0, -0.03, 0.0)]), 0.004, 3, false)
		m.pop()
	# the sachet strips: a string tied round the beam, the sachets (a two sided sheet each) clipped down it, each turned
	# a little on the string
	for st: Array in SACHETS:
		var x: float = st[0]
		var tints: Array = st[1]
		var y0 := HF - 0.05
		m.use("plastic_moulded", ROPE)
		m.tube(PackedVector3Array([Vector3(x, HF + 0.02, ZF - 0.06), Vector3(x, y0 - 0.11 * tints.size(), ZF - 0.07)]), 0.0025, 3, false)
		m.use("plastic_moulded")
		for k in tints.size():
			m.tint(tints[k])
			var yt := y0 - 0.11 * k
			var turn := 0.25 * sin(float(k) * 2.2 + x * 7.0)
			var u := Vector3(cos(turn), 0.0, sin(turn)) * 0.045
			var zc := Vector3(x, 0.0, ZF - 0.075)
			m.face([zc + Vector3(0.0, yt - 0.1, 0.0) - u, zc + Vector3(0.0, yt - 0.1, 0.0) + u, zc + Vector3(0.0, yt - 0.005, 0.0) + u * 0.9, zc + Vector3(0.0, yt - 0.005, 0.0) - u * 0.9],
				Vector3(-sin(turn), 0.0, cos(turn)) * -1.0)
	# the sack of stock under the takht: white woven poly, its mouth tied
	m.use("plastic_moulded", Color("#d8d3c6"))
	m.push(Transform3D(Basis(Vector3.UP, 0.4), Vector3(0.62, 0.0, 0.22)))
	m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.2, 0.01), Vector2(0.25, 0.14), Vector2(0.22, 0.34), Vector2(0.1, 0.44), Vector2(0.0, 0.5)]), 7, true)
	m.pop()


## One folded piece: its middle bottom at p, `w` across (x), `dp` deep (z), `h` tall, turned `turn` radians; its front
## edge (-z) rounded where the cloth folds over, the top dipping a little to the back where the fold is loose.
static func _fold(m: PM, p: Vector3, w: float, dp: float, h: float, turn: float) -> void:
	var r := minf(h * 0.5, 0.025)
	var o := PackedVector2Array([Vector2(-dp * 0.5 + r, 0.0), Vector2(dp * 0.5, 0.0), Vector2(dp * 0.5, h * 0.9), Vector2(-dp * 0.5 + r, h),
		Vector2(-dp * 0.5, h * 0.5)])
	# the outline's x is the piece's depth (world z), its y the height; the slab runs across it (world x)
	m.push(Transform3D(Basis(Vector3.UP, turn) * Basis(Vector3(0, 0, 1), Vector3(0, 1, 0), Vector3(-1, 0, 0)), p))
	m.slab(o, -w * 0.5, w * 0.5, 0.0, true, true)
	m.pop()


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

## Pavement stall under a blue tarp (P2-156, plan PD-01 no. 22; Street View 04 and 05 of Netaji Subhash Marg,
## 2025-10): the clothes stalls along the Lal Qila side of the Chowk. Four bamboo poles (2.15 m at the front, 2.45 m at
## the back) lashed to bamboo beams carry a blue tarp 3.3 by 2.2 m that sags between them and hangs over the front, tied
## down with rope at its corners; it is sun bleached on top, patched with a piece of an older orange sheet and torn at
## one back corner. Under it a wooden takht 2.6 by 1.3 m holds folded clothes in stacks (shirts, sweaters, shawls), and
## four jackets hang on hangers from the front beam. Faces the road (-Z).
## Wear recipe: the bamboo grey and split at its foot, dusty to 0.4 m; the takht's edge polished by hands, its legs
## kicked; the tarp's folds dusty, its bleached top lighter; the goods clean (they are for sale).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PP := preload("res://world/props/prop_parts.gd")
const SOURCE := "code_model"
const LOD_M := [35.0, 100.0, 250.0]
const SHADOW := [true, true, false]
const OPTS := {
	"wood_plank": {"tone": Color("#8a7754"), "tone2": Color("#6b5a3e"), "piece": [2.6, 0.2], "wear": 0.7, "contact": 1, "age": [3.0, 0.4, 0.3, 0.6], "marks": [0.3, 0.0, 0.62, 0.0]},
	"plastic_moulded": {"tone2": Color("#6b6458"), "wear": 0.22, "contact": 1, "age": [6.0, 0.3, 0.1, 0.4], "cull": false},
}
const COLLISION := {"shape": "box", "size": [3.0, 2.45, 2.0], "centre": [0.0, 1.22, 0.0]}
const HX := 1.45
const ZF := -0.95
const ZB := 0.95
const HF := 2.15
const HB := 2.45
const BLUE := Color("#2c5fb5")
const BLUE_FADED := Color("#5b84c2")
const PATCH := Color("#c8732c")
const ROPE := Color("#b9a57a")
const TAKHT_Y := 0.6
## The folded goods: [x, z, width, depth, count, tints...] stacks on the takht.
const STACKS := [
	[-0.95, -0.25, 0.36, 0.3, 6, [Color("#8e3a35"), Color("#cfc6b2"), Color("#34405e"), Color("#8e3a35"), Color("#5d6b4a"), Color("#cfc6b2")]],
	[-0.5, -0.3, 0.34, 0.28, 5, [Color("#46664c"), Color("#bba878"), Color("#46664c"), Color("#7a4a5a"), Color("#bba878")]],
	[-0.05, -0.22, 0.4, 0.32, 6, [Color("#5e4166"), Color("#a86a80"), Color("#d6d0c2"), Color("#4f3134"), Color("#5e4166"), Color("#8b8f96")]],
	[0.42, -0.28, 0.36, 0.3, 5, [Color("#262f45"), Color("#262f45"), Color("#6f7b8a"), Color("#262f45"), Color("#a19a8a")]],
	[0.88, -0.25, 0.38, 0.3, 6, [Color("#b39543"), Color("#8f4a33"), Color("#d4ccb9"), Color("#34587e"), Color("#b39543"), Color("#6a5a4a")]],
	[-0.7, 0.25, 0.42, 0.34, 4, [Color("#7c3330"), Color("#414b5c"), Color("#7c3330"), Color("#c2b8a2")]],
	[0.15, 0.3, 0.42, 0.34, 5, [Color("#c9c1ad"), Color("#8d7259"), Color("#c9c1ad"), Color("#4d5a48"), Color("#8d7259")]],
	[0.85, 0.28, 0.4, 0.32, 4, [Color("#3d5e48"), Color("#9c4a35"), Color("#3d5e48"), Color("#cfc6b2")]],
]
## The jackets on the front beam: [x, tint].
const JACKETS := [[-1.0, Color("#3a2a24")], [-0.45, Color("#a32b2b")], [0.3, Color("#24324f")], [0.85, Color("#6c6f4a")]]


static func build(lod: int) -> PM:
	var m := PM.new()
	_frame(m, lod)
	_takht(m, lod)
	_tarp(m, lod)
	if lod < 2:
		_goods(m, lod)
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
			for y: float in [0.45, 0.95, 1.45, 1.95]:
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


## The tarp: a grid over the beams, sagging between them, hanging 0.3 m over the front; bleached on top (lighter
## towards the middle), a patch of an older sheet, one back corner torn away.
static func _tarp(m: PM, lod: int) -> void:
	m.use("plastic_moulded", BLUE)
	var nx: int = [8, 4, 1][lod]
	var nz: int = [6, 3, 1][lod]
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
			var x := lerpf(x0, x1, u)
			var z := lerpf(z0, z1, v)
			var y := lerpf(HF, HB, v) + 0.045
			# sag between the beams (front and back) and between the side beams
			var s := 0.16 * sin(PI * clampf(v, 0.0, 1.0)) * (0.4 + 0.6 * sin(PI * u))
			if lod == 2:
				s = 0.0
			row.append(Vector3(x, y - s, z))
		pts.append(row)
	for j in nz:
		for i in nx:
			# the torn back corner (east): no tarp there
			if lod == 0 and j == nz - 1 and i == nx - 1:
				continue
			var a: Vector3 = pts[j][i]
			var b: Vector3 = pts[j][i + 1]
			var c: Vector3 = pts[j + 1][i + 1]
			var d: Vector3 = pts[j + 1][i]
			var u := (float(i) + 0.5) / nx
			var v := (float(j) + 0.5) / nz
			var bleach := clampf(sin(PI * u) * sin(PI * v) * 1.2, 0.0, 1.0)
			var col := BLUE.lerp(BLUE_FADED, bleach * 0.8)
			# the sheet's creases and grime: each quad a shade off its neighbours
			col = col.darkened(0.08 * absf(sin(float(i) * 3.7 + float(j) * 5.3)))
			if lod == 0 and i == 2 and j == 2:
				col = PATCH
			m.tint(col)
			var n1 := (c - a).cross(b - a).normalized()
			m.face([a, b, c], n1 if n1.y > 0.0 else -n1)
			var n2 := (d - a).cross(c - a).normalized()
			m.face([a, c, d], n2 if n2.y > 0.0 else -n2)
	if lod < 2:
		# the front flap hanging over the beam, its hem uneven
		m.tint(BLUE)
		for i in nx:
			var a: Vector3 = pts[0][i]
			var b: Vector3 = pts[0][i + 1]
			var da := 0.3 + 0.05 * sin(float(i) * 2.3)
			var db := 0.3 + 0.05 * sin(float(i + 1) * 2.3)
			m.face([a, b, b + Vector3(0.0, -db, -0.03), a + Vector3(0.0, -da, -0.03)], Vector3.FORWARD)
	if lod == 0:
		# the ropes from the front corners of the tarp down to the poles
		m.use("plastic_moulded", ROPE)
		for sx: float in [-1.0, 1.0]:
			var top: Vector3 = pts[0][0 if sx < 0.0 else nx]
			m.tube(PackedVector3Array([top + Vector3(0.0, -0.3, -0.03), Vector3(sx * HX, 1.6, ZF - 0.03)]), 0.005, 3, false)


## The folded clothes in stacks and the jackets on the front beam.
static func _goods(m: PM, lod: int) -> void:
	m.use("plastic_moulded")
	for s: Array in STACKS:
		var tints: Array = s[5]
		var y := TAKHT_Y
		var n: int = s[4] if lod == 0 else 1
		var h := 0.04 if lod == 0 else 0.04 * float(s[4])
		for k in n:
			m.tint(tints[k] if lod == 0 else tints[0])
			# each folded piece a little off the one under it
			var off := Vector2(sin(float(k) * 1.7 + float(s[0])) * 0.015, cos(float(k) * 2.1) * 0.012)
			var w: float = s[2]
			var dp: float = s[3]
			m.box(Vector3(float(s[0]) - w * 0.5 + off.x, y, float(s[1]) - dp * 0.5 + off.y), Vector3(float(s[0]) + w * 0.5 + off.x, y + h - 0.003, float(s[1]) + dp * 0.5 + off.y), 0.012 if lod == 0 and k == n - 1 else 0.0)
			y += h
	if lod == 1:
		return
	for j: Array in JACKETS:
		m.tint(j[1])
		m.push(Transform3D(Basis.IDENTITY, Vector3(float(j[0]), HF - 0.08, ZF - 0.06)))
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

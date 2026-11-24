## Handcart, a thela (P2-156, plan PD-01 no. 24; "22 - Old Delhi Bazaar", Wikimedia Commons, 2026-02-07, and Street
## View 04 of Netaji Subhash Marg, 2025-10): the goods cart of the Chowk's wholesale lanes. A deck of seven planks 2.2 by
## 1.0 m on two long beams painted green that run on as its handles, low side rails, three cross bearers under it, two
## big iron wheels 0.8 m across (a flat iron tyre on a rim, twelve round spokes, a hub on its axle: real round wheels,
## never octagons), a stick prop leg under the handle end that holds it level, and two jute sacks lying on the deck. The
## long side faces the road (-Z).
## Wear recipe: the deck planks bare and grey from loads, black where hands push at the handle ends (hand band 0.8 m),
## the green paint chipped to wood on every arris, mud and dust on the wheels and up the beams to 0.4 m, the iron tyre
## worn bright on its tread and rusty on its sides.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const PF := preload("res://world/props/prop_finish.gd")
const SOURCE := "code_model"
const LOD_M := [30.0, 90.0, 230.0]
const SHADOW := [true, true, false]
const OPTS := {
	"wood_plank": {"tone": Color("#7f6a50"), "tone2": Color("#5d4c3a"), "piece": [2.2, 0.13], "joint": 0.01, "wear": 0.85, "contact": 1, "age": [3.0, 0.4, 0.3, 0.7]},
	"metal_painted": {"wear": 0.85, "contact": 1, "age": [4.0, 0.4, 0.3, 0.7], "marks": [0.3, 0.0, 0.8, 0.0]},
	"metal_painted_dark": {"tone": Color("#2d2a27"), "wear": 0.85, "contact": 1, "age": [3.0, 0.45, 0.4, 0.8]},
	"plastic_moulded": {"wear": 0.6, "contact": 1, "age": [2.0, 0.3, 0.0, 0.5]},
}
const COLLISION := {"shape": "box", "size": [2.8, 0.85, 1.25], "centre": [-0.05, 0.42, 0.0]}
const BAKE := {"lods": [0], "texel": 0.015, "scale": [3], "cage": 0.01, "ao": 0.2, "height": 0.004, "crease": 40, "ground": true}
## The deck: x from DX0 to DX1, 1.0 m across, its top at DECK_Y; the handles run on to HX.
const DX0 := -0.9
const DX1 := 1.3
const HX := -1.4
const DECK_Y := 0.78
const WHEEL_X := 0.3
const WHEEL_R := 0.4
const WHEEL_Z := 0.6
const GREEN := Color("#2f6040")
const YELLOW := Color("#c9a233")
const JUTE := Color("#8f7a58")
const HANDLE_R := 0.028


static func build(lod: int) -> PM:
	return _draw(PM.new(), lod)


## The high build for the bake (BAKE): the game level itself, so the bake gives it its occlusion (the ground, the
## crevices and the parts on each other), its curvature (chips on the arrises) and smooth normals across the chamfers.
static func high() -> PH:
	return _draw(PH.new(), 0) as PH


static func _draw(m: PM, lod: int) -> PM:
	_deck(m, lod)
	for sz: float in [-1.0, 1.0]:
		_wheel(m, Vector3(WHEEL_X, WHEEL_R, sz * WHEEL_Z), sz, lod)
	m.use("metal_painted_dark")
	m.tube(PackedVector3Array([Vector3(WHEEL_X, WHEEL_R, -WHEEL_Z), Vector3(WHEEL_X, WHEEL_R, WHEEL_Z)]), 0.025, [6, 4, 3][lod], false)
	if lod < 2:
		_sacks(m, lod)
	return m


## The handle on side `sz`: the beam's end run on as a pipe, rising a little to the hand.
static func _handle(sz: float) -> PackedVector3Array:
	var z := sz * 0.45
	return PackedVector3Array([Vector3(DX0 + 0.02, DECK_Y - 0.08, z), Vector3(DX0 - 0.25, DECK_Y - 0.07, z * 0.97), Vector3(HX, DECK_Y - 0.04, z * 0.92)])


static func _deck(m: PM, lod: int) -> void:
	var e := 0.006 if lod == 0 else 0.0
	m.use("wood_plank")
	if lod == 2:
		m.box(Vector3(DX0, DECK_Y - 0.035, -0.5), Vector3(DX1, DECK_Y, 0.5))
	else:
		for k in 7:
			var z0 := -0.5 + k * 0.143
			m.box(Vector3(DX0, DECK_Y - 0.035, z0 + 0.004), Vector3(DX1, DECK_Y, z0 + 0.139), e)
	m.use("metal_painted", GREEN)
	# the two long beams under the deck's edges, on as the handles
	for sz: float in [-1.0, 1.0]:
		var z := sz * 0.45
		m.box(Vector3(DX0, DECK_Y - 0.13, z - 0.04), Vector3(DX1, DECK_Y - 0.035, z + 0.04), e)
		var n: int = [6, 4, 3][lod]
		m.tube(_handle(sz), HANDLE_R, n, true)
		if lod < 2:
			# the side rail
			m.box(Vector3(DX0 + 0.02, DECK_Y, z + sz * 0.02), Vector3(DX1 - 0.02, DECK_Y + 0.07, z + sz * 0.05), e)
	if lod < 2:
		# the cross bearers, two layer steps under the beams' tops (P2-301: flush, the two tops flickered through the
		# gaps between the planks, and one step still did in the scan from 20 m)
		for x: float in [DX0 + 0.1, WHEEL_X, DX1 - 0.1]:
			m.box(Vector3(x - 0.04, DECK_Y - 0.12, -0.5), Vector3(x + 0.04, DECK_Y - 0.035 - 2.0 * PF.LIFT, 0.5), e)
	if lod == 0:
		# yellow bands on the handles, where hands go: a sleeve on the handle's own line, a layer step over its pipe
		# (P2-301: on a line of its own, 2 mm over the pipe, the two crossed and flickered)
		m.tint(YELLOW)
		for sz: float in [-1.0, 1.0]:
			var a := _handle(sz)[1]
			var b := _handle(sz)[2]
			m.tube(PackedVector3Array([b.lerp(a, 0.15), b.lerp(a, 0.85)]), HANDLE_R + PF.LIFT / cos(PI / 6.0), 6, true)
		m.tint(GREEN)
	# the prop leg under the handle end: a stick from the beam ends to the paving
	m.use("metal_painted_dark")
	m.tube(PackedVector3Array([Vector3(DX0 + 0.05, DECK_Y - 0.13, 0.0), Vector3(DX0 - 0.05, 0.0, 0.0)]), 0.025, [6, 4, 3][lod], false)
	if lod < 2:
		m.box(Vector3(DX0 + 0.02, DECK_Y - 0.15, -0.45), Vector3(DX0 + 0.08, DECK_Y - 0.12, 0.45), 0.0, true)


## A wheel at c (its axle along Z, `sz` its outer side): a flat iron tyre on a rim, twelve spokes and a hub.
static func _wheel(m: PM, c: Vector3, sz: float, lod: int) -> void:
	var sides: int = [28, 14, 8][lod]
	m.use("metal_painted_dark")
	m.push(Transform3D(Basis(Vector3.RIGHT, PI * 0.5), c))
	# (in this frame the axle is +Y, the wheel's plane XZ)
	var w := 0.03
	m.lathe(PackedVector2Array([Vector2(WHEEL_R - 0.035, -w), Vector2(WHEEL_R - 0.004, -w), Vector2(WHEEL_R, -w + 0.006), Vector2(WHEEL_R, w - 0.006), Vector2(WHEEL_R - 0.004, w), Vector2(WHEEL_R - 0.035, w), Vector2(WHEEL_R - 0.035, -w)]) if lod == 0
		else PackedVector2Array([Vector2(WHEEL_R - 0.035, -w), Vector2(WHEEL_R, -w), Vector2(WHEEL_R, w), Vector2(WHEEL_R - 0.035, w), Vector2(WHEEL_R - 0.035, -w)]), sides, lod > 0, 0.0, lod == 0)
	if lod < 2:
		var spokes: int = 12 if lod == 0 else 6
		for k in spokes:
			var a := TAU * float(k) / spokes + 0.13
			var d := Vector3(cos(a), 0.0, sin(a))
			m.tube(PackedVector3Array([d * 0.07, d * (WHEEL_R - 0.03)]), 0.011, 5 if lod == 0 else 3, false)
		m.lathe(PackedVector2Array([Vector2(0.0, -0.07), Vector2(0.055, -0.07), Vector2(0.075, -0.04), Vector2(0.075, 0.04), Vector2(0.055, 0.07), Vector2(0.0, 0.07)]), 10 if lod == 0 else 6, true)
	m.pop()


## Two jute sacks lying on the deck: soft bolsters, tied at their necks.
static func _sacks(m: PM, lod: int) -> void:
	m.use("plastic_moulded", JUTE)
	for s: Array in [[Vector3(0.65, DECK_Y, -0.12), 0.25], [Vector3(-0.15, DECK_Y, 0.15), -0.35]]:
		m.push(Transform3D(Basis(Vector3.UP, float(s[1])) * Basis(Vector3.BACK, PI * 0.5), (s[0] as Vector3) + Vector3(0.0, 0.11, 0.0)))
		# along the sack (its axis is local +Y, lying along the deck): fat in the middle, flat on the deck by the
		# squash below, tied at one end
		var prof := PackedVector2Array([Vector2(0.0, -0.36), Vector2(0.1, -0.35), Vector2(0.17, -0.3), Vector2(0.2, -0.15), Vector2(0.2, 0.12),
			Vector2(0.17, 0.27), Vector2(0.1, 0.33), Vector2(0.035, 0.35), Vector2(0.045, 0.39), Vector2(0.0, 0.4)])
		if lod == 1:
			prof = PackedVector2Array([Vector2(0.0, -0.36), Vector2(0.2, -0.2), Vector2(0.2, 0.2), Vector2(0.0, 0.38)])
		m.push(Transform3D(Basis.IDENTITY.scaled(Vector3(0.6, 1.0, 1.15)), Vector3.ZERO))
		m.lathe(prof, 10 if lod == 0 else 6, true)
		m.pop()
		m.pop()

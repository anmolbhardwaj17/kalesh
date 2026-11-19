## Traffic cone (P2-156, plan PD-01 no. 26; Street View 06 of Netaji Subhash Marg, 2025-10): the orange PVC cone of
## the Delhi Traffic Police, 0.75 m tall on a square base 0.38 m across with rounded corners, two white reflective
## sleeves (a wide one at the middle, a narrow one above it), the top cut open round a lip. The base is black rubber
## look PVC, the body moulded orange.
## Wear recipe (the water barrier, which passed): moulded orange faded paler on its sunny side, scuffed black where it
## was dragged and knocked by tyres (tyre rub at 0.25 m), dust in the base's step and splash to 0.3 m, the white sleeves
## grey with grime and scratched.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const SOURCE := "code_model"
const LOD_M := [18.0, 50.0, 140.0]
const SHADOW := [true, true, false]
const OPTS := {"plastic_moulded": {"wear": 0.7, "contact": 1, "age": [4.0, 0.3, 0.2, 0.7], "marks": [0.0, 0.0, 0.0, 0.25]}}
const COLLISION := {"shape": "convex"}
const BAKE := {"lods": [0], "texel": 0.008, "scale": [3], "cage": 0.006, "ao": 0.12, "height": 0.004, "crease": 40, "ground": true}
const ORANGE := Color("#e2531f")
const WHITE := Color("#e3e1da")
const BASE := Color("#2a2826")
const H := 0.75


static func build(lod: int) -> PM:
	return _draw(PM.new(), lod)


## The high build for the bake (BAKE): the game level itself, so the bake gives it its occlusion (the ground, the
## crevices and the parts on each other), its curvature (chips on the arrises) and smooth normals across the chamfers.
static func high() -> PH:
	return _draw(PH.new(), 0) as PH


static func _draw(m: PM, lod: int) -> PM:
	var n: int = [18, 10, 5][lod]
	m.use("plastic_moulded", BASE)
	# the square base with its raised step round the cone's foot
	m.box(Vector3(-0.19, 0.0, -0.19), Vector3(0.19, 0.03, 0.19), 0.015 if lod < 2 else 0.0)
	if lod < 2:
		m.lathe(PackedVector2Array([Vector2(0.165, 0.03), Vector2(0.158, 0.05)]), n, true)
	# the body in bands: orange, the wide white sleeve, orange, the narrow sleeve, orange to the lip
	var r := func(y: float) -> float: return lerpf(0.158, 0.034, (y - 0.05) / (H - 0.05))
	var bands := [[0.05, 0.36, ORANGE], [0.36, 0.5, WHITE], [0.5, 0.56, ORANGE], [0.56, 0.62, WHITE], [0.62, H, ORANGE]]
	if lod == 2:
		bands = [[0.05, H, ORANGE]]
	for b: Array in bands:
		m.use("plastic_moulded", b[2])
		var y0: float = b[0]
		var y1: float = b[1]
		var lip := 0.0015 if b[2] == WHITE and lod == 0 else 0.0
		m.lathe(PackedVector2Array([Vector2(r.call(y0) + lip, y0), Vector2(r.call(y1) + lip, y1)]), n, true)
	m.use("plastic_moulded", ORANGE)
	# the lip round the open top, and the hole
	if lod == 0:
		m.lathe(PackedVector2Array([Vector2(0.034, H), Vector2(0.03, H + 0.006), Vector2(0.022, H + 0.004), Vector2(0.02, H - 0.03)]), n, true)
		m.tint(Color("#1a1310"))
		m.lathe(PackedVector2Array([Vector2(0.02, H - 0.03), Vector2(0.0, H - 0.03)]), n, true)
	else:
		m.lathe(PackedVector2Array([Vector2(0.034, H), Vector2(0.0, H + 0.005)]), n, true)
	return m

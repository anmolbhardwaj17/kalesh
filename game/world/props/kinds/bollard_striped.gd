## Red and white striped footpath bollard (P2-155, plan PD-01 no. 9; Street View 03 and 05 of Netaji Subhash Marg,
## 2025-10): a cast concrete post 0.2 m round and 0.75 m tall with a domed top, set in the footpath edge; the paint is
## white with a red dome and a red band, over a bare concrete foot. Chipped to the concrete, dusty and dirty at the
## foot (the library's paint and concrete: chips, dust, contact grime by the mesh height).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [14.0, 40.0, 110.0]
const SHADOW := [true, true, false]
const OPTS := {
	"kit_paint": {"wear": 0.75, "contact": 1, "age": [5.0, 0.3, 0.55, 0.75]},
	"concrete_precast": {"piece": [3.0, 3.0], "wear": 0.75, "contact": 1, "age": [4.0, 0.32, 0.6, 0.7]},
}
const COLLISION := {"shape": "capsule", "radius": 0.11, "height": 0.75}
const WHITE := Color("#d9d6cc")
const RED := Color("#a3322a")
const R := 0.1


static func build(lod: int) -> PM:
	var m := PM.new()
	var n: int = [16, 10, 6][lod]
	if lod == 2:
		m.use("kit_paint", WHITE)
		m.lathe(PackedVector2Array([Vector2(R, 0.0), Vector2(R, 0.6)]), n, true)
		m.tint(RED)
		m.lathe(PackedVector2Array([Vector2(R, 0.6), Vector2(R * 0.7, 0.71), Vector2(0.0, 0.75)]), n, true)
		return m
	m.use("concrete_precast")
	# the unpainted foot, a little wider where it meets the footpath
	m.lathe(PackedVector2Array([Vector2(R + 0.012, 0.0), Vector2(R + 0.004, 0.03), Vector2(R, 0.08)]), n, true, 0.0, false)
	# white shaft, a red band, white again, then the red dome
	var bands := [[0.08, 0.34, WHITE], [0.34, 0.44, RED], [0.44, 0.6, WHITE]]
	for b: Array in bands:
		m.use("kit_paint", b[2])
		m.lathe(PackedVector2Array([Vector2(R, b[0]), Vector2(R, b[1])]), n, true)
	m.tint(RED)
	var dome := PackedVector2Array([Vector2(R, 0.6)])
	var rows := 4 if lod == 0 else 2
	for k in range(1, rows + 1):
		var a := PI * 0.5 * float(k) / rows
		dome.append(Vector2(R * cos(a), 0.6 + 0.15 * sin(a)))
	m.lathe(dome, n, true, 0.0, false)
	return m

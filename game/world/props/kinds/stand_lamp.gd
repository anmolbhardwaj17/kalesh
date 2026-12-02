## The stand lamp of an auto rank (P2-774 round 2; critic 2026-12-02: the rank dim at 22:00, only the road mast lit):
## the light Delhi's TSR stands put up for themselves, a galvanised pipe pole 4.6 m tall in a concrete footing with a
## T of two arms 1.3 m long, one out over the rank and one over the walk behind, and under each end a tube batten in a
## grey hood. At night its warm white tube lights
## the autos in the queue under it (LIGHTS, dressing.gd gives it a real light). The flex runs down the pole to a switch
## box at 1.6 m, tied with wire every metre or so; a stand member's painted number on the pole.
## Wear recipe: the galvanised pole dulled and splashed with mud to 0.35 m, rusted through at its foot (a sleeve a layer
## step off the pole); the hood chalky and stained with rust runs from its screws; the footing chipped at its rim.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PF := preload("res://world/props/prop_finish.gd")
const SOURCE := "code_model"
const LOD_M := [35.0, 110.0, 280.0]
const SHADOW := [true, true, false]
const OPTS := {
	"metal_galvanised": {"wear": 0.85, "contact": 1, "age": [5.0, 0.4, 0.8, 0.7], "marks": [0.0, 0.0, 1.2, 0.0]},
	"metal_painted": {"wear": 0.9, "contact": 1, "age": [6.0, 0.45, 0.9, 0.8]},
	"concrete_precast": {"piece": [0.4, 0.4], "wear": 0.9, "contact": 1, "age": [3.0, 0.4, 0.6, 0.8]},
	"emit_lamp_head": {"body": Color("#e6e4dc")},
}
const COLLISION := {"shape": "capsule", "radius": 0.06, "height": 4.6}
## The tubes' middles under the arms' ends: the front one (-Z) over the rank, the back one over the walk behind it.
const LIGHTS := [Vector3(0.0, 4.36, -1.3), Vector3(0.0, 4.36, 1.3)]
const LIGHT := {"energy": 2.4, "range": 14.0, "color": Color(1.0, 0.93, 0.82)}
const R := 0.038
const TOP := 4.6
const RUST := Color("#6e3f24")


static func build(lod: int) -> PM:
	var m := PM.new()
	var n: int = [10, 6, 4][lod]
	m.use("metal_galvanised")
	m.prism(n, R, R, 0.0, TOP - 0.03 if lod < 2 else TOP, 0.004 if lod == 0 else 0.0, true, 0.0, lod == 2)
	if lod < 2:
		m.lathe(PackedVector2Array([Vector2(R, TOP - 0.035), Vector2(R + 0.007, TOP - 0.03), Vector2(R + 0.007, TOP - 0.005), Vector2(0.025, TOP), Vector2(0.0, TOP + 0.003)]), n, true)
	for c: Vector3 in LIGHTS:
		_arm(m, lod, c)
	if lod == 2:
		return m
	_foot(m, lod, n)
	return m


## One arm off the pole a little under its cap, out and a little up to its hood, the batten and its tube.
static func _arm(m: PM, lod: int, c: Vector3) -> void:
	var sz := signf(c.z)
	m.use("metal_galvanised")
	m.tube(PackedVector3Array([Vector3(0.0, TOP - 0.2, sz * R * 0.5), Vector3(0.0, TOP - 0.16, sz * 0.6), Vector3(0.0, c.y + 0.12, c.z)]), 0.022, 6 if lod == 0 else 4, true)
	# the hood over the batten: a grey channel 1.3 m long across the arm
	m.use("metal_painted", Color("#8d8f8a"))
	m.box(Vector3(c.x - 0.66, c.y + 0.03, c.z - 0.06), Vector3(c.x + 0.66, c.y + 0.1, c.z + 0.06), 0.004 if lod == 0 else 0.0, true)
	if lod < 2:
		m.use("metal_painted", Color("#d9d7cf"))
		m.box(Vector3(c.x - 0.62, c.y + 0.016, c.z - 0.03), Vector3(c.x + 0.62, c.y + 0.03 - PF.LIFT, c.z + 0.03), 0.0, true)
	m.use("emit_lamp_head")
	m.push(Transform3D(Basis(Vector3.FORWARD, PI * 0.5), Vector3(c.x, c.y, c.z)))
	m.lathe(PackedVector2Array([Vector2(0.0, -0.6), Vector2(0.015, -0.6), Vector2(0.015, 0.6), Vector2(0.0, 0.6)]), 8 if lod == 0 else 5, true)
	m.pop()


## The rusted foot, the footing, the flex, its ties, the switch box and the painted band.
static func _foot(m: PM, lod: int, n: int) -> void:
	var c: Vector3 = LIGHTS[0]
	# the foot rusted through and splashed, the concrete footing
	m.use("metal_painted", RUST)
	m.lathe(PackedVector2Array([Vector2(R + 0.006, 0.04), Vector2(R + 0.006, 0.3), Vector2(R + 0.0005, 0.3)]), n, true)
	m.use("concrete_precast")
	m.lathe(PackedVector2Array([Vector2(0.13, -0.02), Vector2(0.13, 0.04), Vector2(0.11, 0.06), Vector2(R + PF.LIFT * 2.0, 0.065)]), [12, 8, 4][lod], false)
	if lod == 0:
		# the flex down the pole's back to the switch box, and its wire ties
		m.use("metal_painted", Color("#202020"))
		m.tube(PackedVector3Array([Vector3(0.0, c.y + 0.12, c.z + 0.02), Vector3(0.0, TOP - 0.24, -0.02), Vector3(0.012, TOP - 0.3, R + 0.006), Vector3(0.012, 1.72, R + 0.006)]), 0.004, 3, false)
		for y: float in [2.6, 3.6]:
			m.lathe(PackedVector2Array([Vector2(R + PF.LIFT * 2.0, y), Vector2(R + PF.LIFT * 2.0, y + 0.012)]), 6, true)
		m.use("metal_painted", Color("#8f8a7c"))
		m.box(Vector3(-0.06, 1.5, R + 0.004), Vector3(0.06, 1.68, R + 0.07), 0.004)
		# the stand's number painted on the pole in yellow, a band 0.12 m high a layer step off it
		m.use("metal_painted", Color("#d9b02c"))
		m.lathe(PackedVector2Array([Vector2(R + 0.006, 2.05), Vector2(R + 0.006, 2.17)]), n, true)

## Terracotta planter bowl of the Chowk (P2-155, plan PD-01 no. 3; owner photos 09 and 05, 2026-11-18 and 14): a wide
## turned bowl 1.09 m across the lip and 0.45 m deep (a rolled lip over a groove, the wall swelling out from a narrow
## waist) on a turned foot, standing on a square red sandstone pedestal; a disc of soil inside, 6 cm under the lip.
## 0.77 m tall. The clay is the library's terracotta (salt bloom with its tide line from the kind's marks, water stains
## as its second tone, rain runs, dust on the rim, chips at the rim, grime at the foot by the mesh height); the pedestal
## the Chowk sandstone; dark damp soil with litter. Its young tree is its own kind
## (veg_planter_sapling) set in the soil.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [22.0, 60.0, 150.0]
const SHADOW := [true, true, false]
## Its wear recipe (round 3, owner photo 09): the pedestal is knocked by feet and brooms to 0.12 m; the clay is watered
## every day, so salts carried through it dry white on the lower bowl up to a ragged line at 0.5 m and its rim is chipped
## (wear); the soil is dark and damp, with dry leaves and a wrapper in it (litter tints).
const OPTS := {
	"kit_stone": {"piece": [3.0, 3.0], "wear": 0.6, "contact": 1, "age": [3.0, 0.14, 0.5, 0.6], "marks": [0.12, 0.0, 0.0, 0.0]},
	"terracotta": {"wear": 0.85, "contact": 1, "age": [3.0, 0.0, 0.7, 0.6], "marks": [0.0, 0.5, 0.0, 0.0]},
	"ground_earth": {"tone": Color("#3e3128"), "tone2": Color("#2c231d"), "contact": 0},
}
## The litter on the soil: [x, z, length, turn, tint] (dry neem and peepal leaves, one silver sweet wrapper).
const LITTER := [[0.18, 0.1, 0.045, 0.4, Color("#6b5434")], [-0.22, 0.16, 0.04, 1.9, Color("#5a4027")],
	[0.05, -0.27, 0.05, 2.6, Color("#7a6440")], [-0.12, -0.08, 0.035, 0.9, Color("#4f3a24")], [0.3, -0.12, 0.03, 2.2, Color("#8f8b80")]]
const COLLISION := {"shape": "convex"}
const STONE := Color("#a96752")
## The soil's height inside the bowl (the sapling's foot).
const SOIL_Y := 0.705
const BOWL := [
	Vector2(0.2, 0.14), Vector2(0.17, 0.19), Vector2(0.155, 0.26), Vector2(0.2, 0.3), Vector2(0.29, 0.335),
	Vector2(0.38, 0.385), Vector2(0.45, 0.455), Vector2(0.495, 0.535), Vector2(0.51, 0.6), Vector2(0.51, 0.64),
	Vector2(0.497, 0.652), Vector2(0.512, 0.666), Vector2(0.535, 0.688), Vector2(0.546, 0.718), Vector2(0.537, 0.748),
	Vector2(0.512, 0.766), Vector2(0.488, 0.765), Vector2(0.468, 0.748), Vector2(0.455, SOIL_Y),
]


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("kit_stone", STONE)
	m.box(Vector3(-0.25, 0.0, -0.25), Vector3(0.25, 0.14, 0.25), 0.015 if lod == 0 else 0.0)
	m.use("terracotta")
	var prof := PackedVector2Array()
	var sides := 28
	if lod == 0:
		prof = PackedVector2Array(BOWL)
	elif lod == 1:
		sides = 16
		for k: int in [0, 2, 4, 6, 7, 9, 12, 13, 15, 18]:
			prof.append(BOWL[k])
	else:
		sides = 8
		for k: int in [0, 3, 7, 13, 18]:
			prof.append(BOWL[k])
	m.lathe(prof, sides, true, 0.0, false)
	m.use("ground_earth")
	m.lathe(PackedVector2Array([Vector2(0.456, SOIL_Y), Vector2(0.0, SOIL_Y + 0.008)]), sides, true)
	if lod == 0:
		# litter: small leaves and a wrapper lying on the soil, each its own tint (5 mm over it, a little tilted; drawn in
		# the stone slot, whose tone is the vertex tint)
		m.use("kit_stone")
		for l: Array in LITTER:
			m.tint(l[4])
			var c := Vector3(l[0], SOIL_Y + 0.008 * (1.0 - Vector2(l[0], l[1]).length() / 0.456) + 0.005, l[1])
			var sz: float = l[2]
			var b := Basis(Vector3.UP, l[3]) * Basis(Vector3.RIGHT, 0.12)
			# a leaf: a pointed oval (tip, two sides, stalk end); the wrapper the same shape, crumpled flatter
			m.face([c + b * Vector3(sz, 0, 0), c + b * Vector3(sz * 0.3, 0, sz * 0.38), c + b * Vector3(-sz * 0.5, 0, sz * 0.3),
				c + b * Vector3(-sz, 0, 0), c + b * Vector3(-sz * 0.5, 0, -sz * 0.3), c + b * Vector3(sz * 0.3, 0, -sz * 0.38)], b * Vector3.UP)
	return m

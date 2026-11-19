## Electric feeder pillar (P2-156, plan PD-01 no. 20; "06 - Old Delhi Bazaar", Wikimedia Commons, 2026-02-07): the
## steel LT feeder pillar of the Old Delhi lanes, 0.8 by 0.4 m and 1.2 m tall, grey green paint, on a concrete plinth
## 0.25 m high; a pair of doors on its street face with their hinges and a hasp, a roof cap that overhangs to shed the
## rain, louvres in its ends, and two service cables that come up out of the ground behind it into its foot. The danger
## plate (खतरा 440 वोल्ट) on the left door, the pillar's stencilled number on the right, and an electrician's
## sticker pasted on its end (tools/assets/prop_faces_street.mjs).
## Wear recipe (painted metal kinds that passed: the striped bollard, the lamp pole): the paint is chalky and chipped
## at the door edges where it is opened (hand band at 1.0 m), kicked at the foot (kick band), rust runs from the cap and
## the hinges, splash and black grime up the plinth, damp at its base.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const SOURCE := "code_model"
const LOD_M := [25.0, 70.0, 180.0]
const SHADOW := [true, true, false]
const OPTS := {
	"metal_painted_grey": {"tone": Color("#68736c"), "tone2": Color("#6a4a36"), "wear": 0.5, "contact": 1, "age": [6.0, 0.45, 0.6, 0.7], "marks": [0.38, 0.0, 1.0, 0.0]},
	"concrete_precast": {"piece": [3.0, 3.0], "wear": 0.8, "contact": 1, "age": [3.0, 0.3, 0.6, 0.8]},
	"print_sign": {"wear": 0.7, "fade": 0.45, "sheen": 0.0, "tone2": Color("#8d8a80")},
	"plastic_moulded": {"wear": 0.5, "contact": 1, "age": [3.0, 0.2, 0.0, 0.7]},
}
const COLLISION := {"shape": "box", "size": [0.92, 1.48, 0.52], "centre": [0.0, 0.74, 0.0]}
const BAKE := {"lods": [0], "texel": 0.01, "scale": [3], "cage": 0.008, "ao": 0.15, "height": 0.004, "crease": 40, "ground": true}
const IMAGES := {"print_sign": "electric_box_face.png"}
## The cabinet: x from -W to W, y from Y0 to Y1, z from -D to D (its doors on -Z, the street).
const W := 0.4
const D := 0.2
const Y0 := 0.25
const Y1 := 1.45
const CABLE := Color("#1c1c1b")


static func build(lod: int) -> PM:
	return _draw(PM.new(), lod)


## The high build for the bake (BAKE): the game level itself, so the bake gives it its occlusion (the ground, the
## crevices and the parts on each other), its curvature (chips on the arrises) and smooth normals across the chamfers.
static func high() -> PH:
	return _draw(PH.new(), 0) as PH


static func _draw(m: PM, lod: int) -> PM:
	m.use("concrete_precast")
	m.box(Vector3(-0.46, 0.0, -0.26), Vector3(0.46, Y0, 0.26), 0.02 if lod < 2 else 0.0)
	m.use("metal_painted_grey")
	m.box(Vector3(-W, Y0, -D), Vector3(W, Y1, D), 0.012 if lod < 2 else 0.0, false, lod == 2)
	if lod == 2:
		return m
	# the roof cap: overhangs 3 cm all round, its top falling to the back
	m.box(Vector3(-W - 0.03, Y1, -D - 0.035), Vector3(W + 0.03, Y1 + 0.035, D + 0.03), 0.01 if lod == 0 else 0.0, true)
	if lod == 1:
		return m
	# the doors, 6 mm proud with a gap between them; hinges on their outer edges, the hasp in the middle
	for sx: float in [-1.0, 1.0]:
		var x0 := 0.006 if sx > 0.0 else -W + 0.035
		var x1 := W - 0.035 if sx > 0.0 else -0.006
		m.box(Vector3(x0, Y0 + 0.06, -D - 0.006), Vector3(x1, Y1 - 0.06, -D), 0.004)
		for y: float in [Y0 + 0.2, Y1 - 0.2]:
			m.box(Vector3(sx * (W - 0.03), y - 0.04, -D - 0.016), Vector3(sx * (W - 0.03) + sx * 0.022, y + 0.04, -D), 0.0)
	m.box(Vector3(-0.03, 0.86, -D - 0.026), Vector3(0.03, 0.94, -D - 0.006), 0.0)
	# louvres in the ends, each a slat leaning out
	for sx: float in [-1.0, 1.0]:
		for k in 2:
			var y := 1.12 + 0.09 * k
			m.box(Vector3(sx * W if sx > 0 else -W - 0.014, y, -0.11), Vector3(sx * W + 0.014 if sx > 0 else -W, y + 0.025, 0.11), 0.0)
	# the plates and the sticker (one step off the door and end faces)
	m.use("print_sign")
	var z := -D - 0.0075
	m.picture(Vector3(-0.08, 1.02, z), Vector3(-0.23, 1.02, z), Vector3(-0.23, 1.17, z), Vector3(-0.08, 1.17, z), Vector3.FORWARD, Rect2(0.0, 0.0, 0.333, 1.0))
	m.picture(Vector3(0.28, 0.98, z), Vector3(0.08, 0.98, z), Vector3(0.08, 1.18, z), Vector3(0.28, 1.18, z), Vector3.FORWARD, Rect2(0.333, 0.0, 0.333, 1.0))
	var x := W + 0.002
	m.picture(Vector3(x, 0.5, -0.1), Vector3(x, 0.5, 0.08), Vector3(x, 0.68, 0.08), Vector3(x, 0.68, -0.1), Vector3.RIGHT, Rect2(0.666, 0.0, 0.334, 1.0))
	# the service cables up out of the ground behind the plinth and into the cabinet's back
	m.use("plastic_moulded", CABLE)
	for cx: float in [-0.12, 0.1]:
		m.tube(PackedVector3Array([Vector3(cx, 0.014, 0.34), Vector3(cx, 0.2, 0.32), Vector3(cx, 0.36, D + 0.02), Vector3(cx, 0.4, D - 0.01)]), 0.016, 4, false)
	return m

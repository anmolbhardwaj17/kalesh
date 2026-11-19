## Terracotta planter bowl of the Chowk (P2-155, plan PD-01 no. 3; owner photos 09 and 05, 2026-11-18 and 14): a wide
## turned bowl 1.09 m across the lip and 0.45 m deep (a rolled lip over a groove, the wall swelling out from a narrow
## waist) on a turned foot, standing on a square red sandstone pedestal; a disc of soil inside, 6 cm under the lip.
## 0.77 m tall. The clay is the library's terracotta (salt bloom with its tide line from the kind's marks, water stains
## as its second tone, rain runs, dust on the rim, chips at the rim, grime at the foot by the mesh height); the pedestal
## the Chowk sandstone; dark damp soil with litter. Its young tree is its own kind
## (veg_planter_sapling) set in the soil.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const SOURCE := "code_model"
const LOD_M := [22.0, 60.0, 150.0]
const SHADOW := [true, true, false]
## Its wear recipe (round 3, owner photo 09): the pedestal is knocked by feet and brooms to 0.12 m; the clay is watered
## every day, so salts carried through it dry white on the lower bowl up to a ragged line at 0.5 m and its rim is chipped
## (wear); the soil is dark and damp, with dry leaves and a wrapper in it (litter tints).
const OPTS := {
	"kit_stone": {"piece": [3.0, 3.0], "wear": 0.6, "contact": 1, "age": [3.0, 0.14, 0.5, 0.6], "marks": [0.12, 0.0, 0.0, 0.0]},
	"terracotta": {"wear": 0.85, "contact": 1, "age": [3.0, 0.0, 0.7, 0.6], "marks": [0.0, 0.45, 0.0, 0.0]},
	"ground_earth": {"tone": Color("#3e3128"), "tone2": Color("#2c231d"), "contact": 0},
}
## The litter on the soil: [x, z, length, turn, tint] (dry neem and peepal leaves, one silver sweet wrapper).
const LITTER := [[0.18, 0.1, 0.045, 0.4, Color("#6b5434")], [-0.22, 0.16, 0.04, 1.9, Color("#5a4027")],
	[0.05, -0.27, 0.05, 2.6, Color("#7a6440")], [-0.12, -0.08, 0.035, 0.9, Color("#4f3a24")], [0.3, -0.12, 0.03, 2.2, Color("#8f8b80")]]
const COLLISION := {"shape": "convex"}
## (P2-264) The game level baked from the high build: the bowl's throwing rings and pits, the chips knocked out of its
## rolled lip, the pedestal's rounded arrises, and the occlusion inside the bowl and under its belly.
const BAKE := {"lods": [0], "texel": 0.01, "scale": [4], "cage": 0.007, "ao": 0.18, "height": 0.004, "crease": 60, "ground": true}
## The chips in the lip: [angle (radians), half width (m), depth (m)].
const CHIPS := [[0.4, 0.022, 0.005], [1.3, 0.012, 0.004], [2.2, 0.03, 0.006], [2.9, 0.015, 0.0035], [3.7, 0.026, 0.005],
	[4.4, 0.01, 0.003], [5.0, 0.02, 0.0055], [5.8, 0.014, 0.004], [6.1, 0.008, 0.003]]
## The Chowk's sandstone: the bollard's (one definition).
const STONE: Color = preload("res://world/props/kinds/cc_bollard_octagonal.gd").STONE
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
	var sides := 48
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
		_litter(m)
	return m


## Litter: small leaves and a wrapper lying on the soil, each its own tint (5 mm over it, a little tilted; drawn in the
## stone slot, whose tone is the vertex tint).
static func _litter(m: PM) -> void:
	m.use("kit_stone")
	for l: Array in LITTER:
		m.tint(l[4])
		var c := Vector3(l[0], SOIL_Y + 0.008 * (1.0 - Vector2(l[0], l[1]).length() / 0.456) + 0.005, l[1])
		var sz: float = l[2]
		var b := Basis(Vector3.UP, l[3]) * Basis(Vector3.RIGHT, 0.12)
		# a leaf: a pointed oval (tip, two sides, stalk end); the wrapper the same shape, crumpled flatter
		m.face([c + b * Vector3(sz, 0, 0), c + b * Vector3(sz * 0.3, 0, sz * 0.38), c + b * Vector3(-sz * 0.5, 0, sz * 0.3),
			c + b * Vector3(-sz, 0, 0), c + b * Vector3(-sz * 0.5, 0, -sz * 0.3), c + b * Vector3(sz * 0.3, 0, -sz * 0.38)], b * Vector3.UP)


## The high-detail build (BAKE): the pedestal as a rounded block, the bowl turned at 160 sides with its throwing
## rings, pits and the chips in its lip pushed in along the surface, the soil and the litter as the game mesh.
static func high() -> PH:
	var m := PH.new()
	m.use("kit_stone", STONE)
	var ped := []
	for p: Array in [[0.25, 0.0], [0.25, 0.126], [0.2485, 0.134], [0.245, 0.1385], [0.238, 0.14], [0.0, 0.14]]:
		ped.append([PH.rounded_poly(4, float(p[0]), 0.012, 4, 0.0) if float(p[0]) > 0.0 else PackedVector2Array([Vector2.ZERO]), float(p[1])])
	m.rings(ped)
	var noise := FastNoiseLite.new()
	noise.seed = 9
	noise.frequency = 1.0
	# the profile, three points a segment
	var prof := PackedVector2Array()
	for k in BOWL.size() - 1:
		for j in 3:
			prof.append((BOWL[k] as Vector2).lerp(BOWL[k + 1], j / 3.0))
	prof.append(BOWL[BOWL.size() - 1])
	var sides := 160
	var pts := PackedVector3Array()
	var ns := PackedVector3Array()
	for j in prof.size():
		var a: Vector2 = prof[maxi(j - 1, 0)]
		var b: Vector2 = prof[mini(j + 1, prof.size() - 1)]
		var pn := Vector2(b.y - a.y, -(b.x - a.x)).normalized()
		var r := prof[j].x
		var y := prof[j].y
		for i in sides:
			var t := TAU * float(i) / sides
			var dirv := Vector3(cos(t), 0.0, sin(t))
			var nrm := Vector3(pn.x * dirv.x, pn.y, pn.x * dirv.z)
			# throwing rings on the belly, the clay's pits, and the chips knocked out of the lip
			var disp := 0.0
			if y < 0.64 and pn.x > 0.0:
				disp += sin(y * TAU / 0.011) * 0.00045
			disp += noise.get_noise_2d(t * r * 120.0, y * 120.0) * 0.00025 - maxf(noise.get_noise_2d(t * r * 300.0 + 7.0, y * 300.0) - 0.5, 0.0) * 0.003
			if y > 0.735:
				for c: Array in CHIPS:
					var arc := absf(wrapf(t - float(c[0]), -PI, PI)) * r
					var w: float = c[1]
					if arc < w:
						disp -= float(c[2]) * (1.0 - (arc / w) * (arc / w)) * smoothstep(0.735, 0.75, y)
			pts.append(Vector3(r * dirv.x, y, r * dirv.z) + nrm * disp)
			ns.append(nrm)
	var idx := PackedInt32Array()
	for j in prof.size() - 1:
		for i in sides:
			var a := j * sides + i
			var b := j * sides + (i + 1) % sides
			idx.append_array([a, b, b + sides, a, b + sides, a + sides])
	m.bulk(pts, ns, idx)
	m.use("ground_earth")
	m.lathe(PackedVector2Array([Vector2(0.456, SOIL_Y), Vector2(0.0, SOIL_Y + 0.008)]), 64, true)
	_litter(m)
	return m

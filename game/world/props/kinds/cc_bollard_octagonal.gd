## Chandni Chowk carved sandstone bollard (P2-155, plan PD-01 no. 1; P2-264 rebuilt from owner photos 05 and 07,
## 2026-11-14 and 18): a square block 0.34 m across and 0.36 m tall whose four arrises are stopped near its top by
## broaches (the pointed triangles of the photos) into an octagon; on it a recessed neck, a tall chamfered octagonal
## tier, a second neck, a lower tier and a round cushion cap with a rounded edge; 0.64 m tall. An eight pointed star of
## two squares is cut into every face of the block as three nested lines 1 cm wide (photo 05). The game mesh keeps the
## silhouette inside the small prop budget; the high build (`high`) has the carving, the rounded arrises, the rounded
## octagons of the tiers and the stone's pitting, baked onto the game mesh (BAKE, tools/assets/prop_bake.mjs): the
## library surface lights it with that normal and puts dust in the cut lines and the necks, chips on the arrises,
## salt bloom at the foot. Red sandstone of the Chowk (kit_stone tinted: the dusty pink grey red of the photos).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const SOURCE := "code_model"
const LOD_M := [14.0, 40.0, 110.0]
const SHADOW := [true, true, false]
const OPTS := {"kit_stone": {"piece": [3.0, 3.0], "joint": 0.0, "wear": 0.55, "contact": 1, "age": [3.0, 0.24, 0.5, 0.55],
	# its wear recipe: kicks and rickshaw wheels knock the block's arrises to 0.3 m, salt blooms white to 0.16 m where
	# the washed paving's water wicks up, the cap is polished darker by hands and by people sitting on it (0.6 m); the
	# carving holds the street's dust (the baked maps)
	"marks": [0.3, 0.16, 0.6, 0.0]}}
const COLLISION := {"shape": "capsule", "radius": 0.18, "height": 0.64}
## The levels baked from the high build: the atlas texel (m) at Godot's unwrap, the bake at `scale` times its size.
const BAKE := {"lods": [0, 1], "texel": 0.008, "scale": [5, 3], "cage": 0.014, "ao": 0.12, "height": 0.004, "crease": 35, "ground": true}
## The Chowk's sandstone (sRGB, as drawn): a dull brick red, pink not orange (photo 05's faces #82523f to #886044 in
## sun, photo 09's #6e3c38; the round 3 #9e6b59 rendered pale salmon orange against the paving, critic 7.38).
const STONE := Color("#87544a")
## Half the block's width, the total height.
const W := 0.17
const H := 0.64
## The block's top, and the broach stops: from the arris at STOP0 to the full chamfer at STOP1.
const TOP := 0.36
const STOP0 := 0.25
const STOP1 := 0.335
## The octagons over the block (photo 05), [apothem, y] from the block's top up: the neck, the tall tier with its
## chamfered top, the second neck, the lower tier, and in under the cap.
const PROFILE := [[0.17, TOP], [0.145, TOP], [0.145, 0.375], [0.162, 0.375], [0.162, 0.463], [0.147, 0.476], [0.147, 0.488],
	[0.16, 0.488], [0.16, 0.572], [0.147, 0.584], [0.14, 0.584]]
## The round cap: [radius, y] (smooth), on the lower tier.
const CAP := [[0.146, 0.582], [0.152, 0.591], [0.152, 0.62], [0.146, 0.633], [0.125, 0.64], [0.0, 0.643]]
## The carved star: its centre over the foot, the half size of its two squares, the three lines (inward offsets from
## the outline), their width and depth.
const STAR_Y := 0.128
const STAR_S := 0.078
const STAR_LINES := [0.0, 0.02, 0.04]
const STAR_W := 0.01
const STAR_D := 0.005
## The round of the block's arrises and of the tiers' corners in the high build.
const ROUND := 0.006


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("kit_stone", STONE)
	var k := 1.0 / cos(deg_to_rad(22.5))
	if lod == 2:
		m.lathe(PackedVector2Array([Vector2(W * k, 0.0), Vector2(W * k, TOP), Vector2(0.155 * k, 0.6), Vector2(0.0, H)]), 8, false, deg_to_rad(22.5))
		return m
	_block(m, W * tan(deg_to_rad(22.5)), STOP0, STOP1, TOP)
	var prof := PackedVector2Array()
	if lod == 0:
		for p: Array in PROFILE:
			prof.append(Vector2(float(p[0]) * k, p[1]))
		m.lathe(prof, 8, false, deg_to_rad(22.5))
		var cap := PackedVector2Array()
		for p: Array in CAP:
			cap.append(Vector2(p[0], p[1]))
		m.lathe(cap, 16, true, 0.0, false)
		return m
	# level 1 (14 to 40 m): the two tiers and their necks as one octagonal run, a flat octagonal cap
	for p: Array in [[0.17, TOP], [0.145, 0.372], [0.162, 0.384], [0.162, 0.463], [0.147, 0.479], [0.16, 0.49], [0.16, 0.6], [0.0, H]]:
		prof.append(Vector2(float(p[0]) * k, p[1]))
	m.lathe(prof, 8, false, deg_to_rad(22.5))
	return m


## The square block with its broach stops: each side a face from the ground to the octagon above, narrowing over the
## stop (y0 to y1) to the octagon's side; each corner a triangle (the stop) and the corner face above it.
static func _block(m: PM, n: float, y0: float, y1: float, top: float, from_y := 0.0) -> void:
	for f in 4:
		var a := PI * 0.5 * f
		var d := Vector3(cos(a), 0.0, sin(a))
		var s := Vector3(-sin(a), 0.0, cos(a))
		var c := d * W
		m.face([c - s * W + Vector3(0, from_y, 0), c + s * W + Vector3(0, from_y, 0), c + s * W + Vector3(0, y0, 0), c + s * n + Vector3(0, y1, 0), c + s * n + Vector3(0, top, 0),
			c - s * n + Vector3(0, top, 0), c - s * n + Vector3(0, y1, 0), c - s * W + Vector3(0, y0, 0)], d)
		# the corner between this face and the next (at +s): the stop, and the chamfer face over it
		var corner := c + s * W
		var d2 := Vector3(cos(a + PI * 0.5), 0.0, sin(a + PI * 0.5))
		var p_a := c + s * n + Vector3(0, y1, 0)
		var p_b := d2 * W + d * n + Vector3(0, y1, 0)
		var cn := (d + d2).normalized()
		m.face([corner + Vector3(0, y0, 0), p_a, p_b], (cn + Vector3(0, 0.6, 0)).normalized())
		m.face([p_a, p_b, p_b + Vector3(0, top - y1, 0), p_a + Vector3(0, top - y1, 0)], cn)


## The high-detail build (BAKE): the faces of the block as relief grids with the carved star and the stone's pits,
## rounded arrises, the stops, the tiers as rounded octagons with rounded chamfers, the cap turned smooth.
static func high() -> PH:
	var m := PH.new()
	m.use("kit_stone", STONE)
	var noise := FastNoiseLite.new()
	noise.seed = 264
	noise.frequency = 1.0
	var n := W * tan(deg_to_rad(22.5))
	for f in 4:
		var a := PI * 0.5 * f
		var d := Vector3(cos(a), 0.0, sin(a))
		var s := Vector3(-sin(a), 0.0, cos(a))
		var c := d * W
		var span := 2.0 * (W - ROUND)
		var h := func(x: float, y: float) -> float:
			return _star(x - span * 0.5, y - STAR_Y) + _pits(noise, x + f * 0.5, y)
		m.relief(c - s * (W - ROUND), s * span, Vector3(0, STOP0, 0), d, 224, 190, h)
		# the arris to the next face, rounded from the foot to the stop
		var d2 := Vector3(cos(a + PI * 0.5), 0.0, sin(a + PI * 0.5))
		m.round_edge(c + s * W, c + s * W + Vector3(0, STOP0, 0), d, d2, ROUND, 4, 8)
		# over the stop: the rest of the face, the stop and the chamfer face (flat, as the game mesh)
		m.use("kit_stone", STONE)
		m.face([c - s * W + Vector3(0, STOP0, 0), c + s * W + Vector3(0, STOP0, 0), c + s * n + Vector3(0, STOP1, 0), c + s * n + Vector3(0, TOP, 0),
			c - s * n + Vector3(0, TOP, 0), c - s * n + Vector3(0, STOP1, 0)], d)
		var p_a := c + s * n + Vector3(0, STOP1, 0)
		var p_b := d2 * W + d * n + Vector3(0, STOP1, 0)
		var cn := (d + d2).normalized()
		m.face([c + s * W + Vector3(0, STOP0, 0), p_a, p_b], (cn + Vector3(0, 0.6, 0)).normalized())
		m.face([p_a, p_b, p_b + Vector3(0, TOP - STOP1, 0), p_a + Vector3(0, TOP - STOP1, 0)], cn)
	# the tiers: rounded octagons with each chamfer and step rounded over a few millimetres
	var tiers := []
	var prof := [[0.17, TOP], [0.148, TOP], [0.145, TOP + 0.003], [0.145, 0.372], [0.148, 0.375], [0.159, 0.375], [0.162, 0.378],
		[0.162, 0.46], [0.1605, 0.465], [0.156, 0.4695], [0.15, 0.474], [0.147, 0.477], [0.147, 0.485], [0.15, 0.488],
		[0.157, 0.488], [0.16, 0.491], [0.16, 0.569], [0.1585, 0.574], [0.154, 0.5785], [0.149, 0.583], [0.14, 0.584]]
	for p: Array in prof:
		tiers.append([PH.rounded_poly(8, float(p[0]), ROUND, 3), float(p[1])])
	m.rings(tiers)
	var cap := []
	for p: Array in [[0.146, 0.582], [0.1495, 0.586], [0.1515, 0.593], [0.152, 0.617], [0.1505, 0.627], [0.1465, 0.634],
		[0.138, 0.6385], [0.12, 0.6408], [0.08, 0.642], [0.04, 0.6428]]:
		cap.append([PH.circle(float(p[0]), 96), float(p[1])])
	cap.append([PackedVector2Array([Vector2.ZERO]), 0.643])
	m.rings(cap)
	return m


## The carved star at a point of a face (metres from its centre): the three lines cut as V grooves.
static func _star(x: float, y: float) -> float:
	var q := Vector2(absf(x), absf(y))
	var r := Vector2(absf(x + y), absf(y - x)) * 0.70710678
	var b1 := q - Vector2(STAR_S, STAR_S)
	var b2 := r - Vector2(STAR_S, STAR_S)
	var sd := minf(maxf(b1.x, b1.y), maxf(b2.x, b2.y))
	var cut := 0.0
	for off: float in STAR_LINES:
		var t := absf(sd + off) / (STAR_W * 0.5)
		if t < 1.0:
			cut = maxf(cut, (1.0 - t * t) * STAR_D)
	return -cut


## The stone's grain: a faint bedding and a few small pits, under a tenth of a millimetre (P2-264 round 2: half a
## millimetre at a 1 cm grain bent the baked curvature past its range everywhere, and the wear read the whole face as
## hollows and arrises: a pale speckled block like concrete).
static func _pits(noise: FastNoiseLite, x: float, y: float) -> float:
	var g := noise.get_noise_2d(x * 60.0, y * 60.0)
	var pit := noise.get_noise_2d(x * 260.0 + 31.0, y * 260.0)
	var bed := noise.get_noise_2d(x * 4.0, y * 55.0 + 9.0)
	return g * 0.00008 + bed * 0.00008 - maxf(pit - 0.55, 0.0) * 0.0025

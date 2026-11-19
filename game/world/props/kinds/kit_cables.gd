## Cables (P2-156, plan PD-01 no. 21; Street View 02 of Netaji Subhash Marg, 2025-10, "Old Delhi Bazaar", Wikimedia
## Commons, 2026-02-07, and "Old delhi", Wikimedia Commons, 2017-06-19): one 8 m bay of the wiring that sags pole to pole
## over every Old Delhi street. Round 2 (critic: "a thin clean single wire"): four twisted bundles of aerial bundled
## cable, 3 to 5 strands each laid round one another as the photo of 2017 shows, each bundle with its own sag (0.5 to
## 0.9 m) and swing; four loose service, TV and phone lines, one of them gone slack to a metre; PVC tape wound round
## the bundles where they were tied or joined (black, red, blue); a coil of spare cable hung from the bundle near the
## west clamp, a slack loop of spare drop taped back to the bundle near the east one; and a torn paper kite caught on a
## bundle with its string wound across to another line. Tied at both ends with a galvanised clamp band round the bundle.
## A parametric kind: the bay is one module (spec.bay), laid by its data from support to support (`SPAN`: the props
## street hangs it between two electric poles at their lower arm). Its ends sit at y TOP (where the clamps are), its
## deepest sag on the module floor, so a bay is placed at the support height minus TOP. No collision: a wire overhead
## stops nothing a player can reach. Never ends in the air (WORLD_LOGIC 2): every line ends in a clamp, the coil and
## the loop are taped to the bundle, the kite string is wound round a second line.
## Wear recipe (baked, P2-264 BAKE): the strands' grooves hold the dust and soot (the bake's cavity), the upper side of
## each bundle grey with dust, the lower black; the tape faded and its end lifting; the clamps rusted; the kite's paper
## sun bleached and torn.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const PP := preload("res://world/props/prop_parts.gd")
const SOURCE := "code_parametric"
const BAY_M := 8.0
const LOD_M := [40.0, 120.0, 260.0]
const SHADOW := [true, false, false]
const OPTS := {
	"plastic_moulded": {"wear": 0.6, "contact": 0, "age": [5.0, 0.0, 0.2, 0.8]},
	"metal_galvanised": {"wear": 0.9, "contact": 0, "age": [5.0, 0.0, 0.9, 0.75]},
}
const COLLISION := {}
## The strands' lay baked onto the game level's bundles (prop_bake.mjs): a 4 mm texel (12 mm unwrap at 3 times).
const BAKE := {"lods": [0], "texel": 0.012, "scale": [3], "cage": 0.007, "ao": 0.05, "height": 0.003, "crease": 50, "ground": false}
## How the props street hangs a bay: between two of these poles, at this height on them, on their road face.
const SPAN := {"pole": "electric_pole", "y": 7.85, "z": -0.08}
const TOP := 1.55
## The bundles: [strands, strand radius, sag, swing z, start offset (y, z), end offset (y, z), lay (m a turn), tint].
const BUNDLES := [
	[4, 0.0075, 0.62, 0.0, Vector2(0.0, 0.0), Vector2(0.0, 0.0), 0.42, Color("#1e1e1d")],
	[3, 0.0062, 0.78, 0.11, Vector2(0.03, 0.04), Vector2(-0.02, 0.035), 0.34, Color("#242422")],
	[3, 0.0055, 0.92, -0.09, Vector2(-0.03, -0.035), Vector2(0.025, -0.04), 0.3, Color("#1b1b1b")],
	[5, 0.0038, 0.5, 0.05, Vector2(0.045, -0.01), Vector2(0.04, 0.015), 0.26, Color("#2b2a27")],
]
## The single lines: [radius, sag, start offset, end offset, swing z, tint] (service drop, TV coax, two phone lines,
## the last gone slack).
const LINES := [
	[0.006, 0.56, Vector2(-0.04, 0.05), Vector2(-0.05, 0.045), 0.15, Color("#202020")],
	[0.0045, 0.7, Vector2(0.05, -0.05), Vector2(0.045, -0.045), -0.13, Color("#3a3a38")],
	[0.004, 0.84, Vector2(-0.05, -0.02), Vector2(-0.04, 0.0), 0.06, Color("#2e2c29")],
	[0.0042, 1.05, Vector2(0.02, 0.055), Vector2(-0.01, 0.05), -0.2, Color("#262624")],
]
## Tape round a bundle: [bundle, where along the bay (0 to 1), length m, tint].
const TAPE := [[0, 0.2, 0.07, Color("#1a1a1a")], [0, 0.55, 0.09, Color("#a8302a")], [1, 0.36, 0.06, Color("#2f4f8a")],
	[1, 0.79, 0.08, Color("#1a1a1a")], [2, 0.66, 0.06, Color("#a8302a")], [3, 0.44, 0.05, Color("#c7b23c")]]
const KITE := Color("#d0508a")
const STRING := Color("#d8d2c0")
const BLACK := Color("#1d1d1c")


static func build(lod: int) -> PM:
	return _draw(PM.new(), lod, false)


## The high build for the bake (BAKE): the same bay with each bundle as its strands laid round one another.
static func high() -> PH:
	return _draw(PH.new(), 0, true) as PH


static func _draw(m: PM, lod: int, hi: bool) -> PM:
	var hx := BAY_M * 0.5
	var segs: int = [16, 8, 4][lod]
	m.use("plastic_moulded", BLACK)
	var nb: int = [BUNDLES.size(), 3, 2][lod]
	for i in nb:
		var b: Array = BUNDLES[i]
		var path := _bundle_path(i, segs if not hi else 220)
		var env := _envelope(b)
		m.tint(b[7])
		if hi:
			PP.laid(m, path, int(b[0]), float(b[1]), float(b[6]))
		elif lod == 0:
			m.tube(path, env, 5, true)
		else:
			m.tube(path, maxf(env, 0.012 if lod == 1 else 0.018), 3, false)
	if lod == 2:
		return m
	var nl: int = LINES.size() if lod == 0 else 1
	for i in nl:
		var l: Array = LINES[i]
		var a0: Vector2 = l[2]
		var a1: Vector2 = l[3]
		m.tint(l[5])
		var pts := PP.sag(Vector3(-hx, TOP + a0.x, a0.y), Vector3(hx, TOP + a1.x, a1.y), float(l[1]), 10 if lod == 0 else 6, Vector3(0.0, 0.0, float(l[4])))
		m.tube(pts, float(l[0]) if lod == 0 else 0.01, 3, lod == 0)
	if lod == 1:
		return m
	_tape(m)
	_clamps(m, hx)
	_coil(m)
	_loop(m)
	_kite(m)
	return m


## The centre line of bundle i in n segments.
static func _bundle_path(i: int, n: int) -> PackedVector3Array:
	var b: Array = BUNDLES[i]
	var hx := BAY_M * 0.5
	var a0: Vector2 = b[4]
	var a1: Vector2 = b[5]
	return PP.sag(Vector3(-hx, TOP + a0.x, a0.y), Vector3(hx, TOP + a1.x, a1.y), float(b[2]), n, Vector3(0.0, 0.0, float(b[3])))


## The radius round a bundle's strands (the game level's tube passes through the strands' crowns).
static func _envelope(b: Array) -> float:
	return PP.bundle_radius(int(b[0]), float(b[1]))


## A point at t (0 to 1) along a path, by its segments.
static func _at(path: PackedVector3Array, t: float) -> Vector3:
	var f := clampf(t, 0.0, 1.0) * (path.size() - 1)
	var k := mini(int(f), path.size() - 2)
	return path[k].lerp(path[k + 1], f - k)


## PVC tape wound round a bundle: a short sleeve a little proud of the strands, its loose end lifting.
static func _tape(m: PM) -> void:
	for t: Array in TAPE:
		var bi: int = t[0]
		var b: Array = BUNDLES[bi]
		var path := _bundle_path(bi, 32)
		var c := _at(path, float(t[1]))
		var tg := (_at(path, float(t[1]) + 0.01) - _at(path, float(t[1]) - 0.01)).normalized()
		var r := _envelope(b) + 0.0035
		var half: float = float(t[2]) * 0.5
		m.tint(t[3])
		m.tube(PackedVector3Array([c - tg * half, c + tg * half]), r, 5, false)
		# the tape's end, lifted off the wind
		var n1 := tg.cross(Vector3.UP).normalized()
		var p := c + tg * half + n1 * r
		m.face([p, p + tg * 0.025 + n1 * 0.012, p + tg * 0.03 + n1 * 0.012 + Vector3(0, -0.018, 0), p + Vector3(0, -0.018, 0)], n1)


## The galvanised clamp bands round the bundles at both ends.
static func _clamps(m: PM, hx: float) -> void:
	m.use("metal_galvanised")
	for x: float in [-hx + 0.06, hx - 0.06]:
		m.push(Transform3D(Basis(Vector3.BACK, PI * 0.5), Vector3(x, TOP, 0.0)))
		m.prism(6, 0.085, 0.085, -0.025, 0.025, 0.0, false, 0.0, false)
		m.pop()
	m.use("plastic_moulded", BLACK)


## A coil of spare cable hung from the main bundle 0.9 m from the west clamp: two loose turns facing the street, 15
## points a turn, taped at the top.
static func _coil(m: PM) -> void:
	var path := _bundle_path(0, 32)
	var hang := _at(path, 0.11)
	m.tint(Color("#232322"))
	var coil := PackedVector3Array()
	var n := 30
	for k in n + 1:
		var a := TAU * 2.0 * float(k) / n
		var rad := 0.2 + 0.02 * sin(a * 1.3)
		# the turns face the street (x, y), drifting a little across the bundle
		coil.append(hang + Vector3(sin(a) * rad * 0.9, -0.02 - rad + cos(a) * rad, sin(a) * rad * 0.2 + float(k) * 0.003))
	m.tube(coil, 0.0055, 4, false)
	m.tint(Color("#1a1a1a"))
	m.tube(PackedVector3Array([hang + Vector3(-0.03, -0.035, 0.0), hang + Vector3(0.05, -0.035, 0.0)]), _envelope(BUNDLES[0]) + 0.004, 6, true)


## A slack loop of spare drop cable hanging 1.1 m under bundle 1 near the east clamp, taped to it at both ends.
static func _loop(m: PM) -> void:
	var path := _bundle_path(1, 32)
	var a := _at(path, 0.78)
	var b := _at(path, 0.9)
	m.tint(Color("#262624"))
	var pts := PackedVector3Array()
	for k in 13:
		var t := float(k) / 12.0
		var bow := sin(PI * t)
		pts.append(a.lerp(b, t) + Vector3(0.04 * sin(t * 5.0), -1.1 * pow(bow, 0.8) - 0.01, 0.06 * bow))
	m.tube(pts, 0.006, 4, false)


## A paper kite caught on bundle 2, hanging by its spine, torn at one corner, its string wound across to the slack
## phone line.
static func _kite(m: PM) -> void:
	var path := _bundle_path(2, 32)
	var top := _at(path, 0.6) + Vector3(0.0, -0.02, 0.0)
	var lines: Array = LINES[3]
	var hx := BAY_M * 0.5
	var a0: Vector2 = lines[2]
	var a1: Vector2 = lines[3]
	var slack := PP.sag(Vector3(-hx, TOP + a0.x, a0.y), Vector3(hx, TOP + a1.x, a1.y), float(lines[1]), 32, Vector3(0.0, 0.0, float(lines[4])))
	# the kite hangs from its top corner, turned a little off the street and tipped by the wind
	var xf := Transform3D(Basis(Vector3.UP, 0.5) * Basis(Vector3.RIGHT, 0.25) * Basis(Vector3.BACK, 0.3), top)
	m.push(xf)
	m.tint(KITE)
	var t := Vector3(0, 0, 0)
	var l := Vector3(-0.21, -0.2, 0)
	var r := Vector3(0.21, -0.2, 0)
	var bt := Vector3(0, -0.5, 0)
	var torn := Vector3(0.1, -0.38, 0)
	m.face([t, r, torn, bt, l], Vector3.BACK)
	m.tint(KITE.darkened(0.15))
	var bk := Vector3(0, 0, -0.0015)
	m.face([t + bk, l + bk, bt + bk, torn + bk, r + bk], Vector3.FORWARD)
	# its bamboo spine and bow
	m.tint(Color("#b59a62"))
	m.tube(PackedVector3Array([t + Vector3(0, 0, 0.004), bt + Vector3(0, 0, 0.004)]), 0.002, 3, false)
	m.tube(PackedVector3Array([l + Vector3(0, 0, 0.004), Vector3(0, -0.12, 0.004), r + Vector3(0, 0, 0.004)]), 0.002, 3, false)
	m.pop()
	# the string from the kite's middle to the slack line, wound round it twice
	m.tint(STRING)
	var mid := xf * Vector3(0, -0.25, 0)
	var end := _at(slack, 0.7)
	var pts := PP.sag(mid, end, 0.25, 8)
	for k in 9:
		var a := TAU * 2.0 * float(k) / 8.0
		pts.append(end + Vector3(float(k) * 0.012, cos(a) * 0.008, sin(a) * 0.008))
	m.tube(pts, 0.0018, 3, false)

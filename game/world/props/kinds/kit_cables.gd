## Cables (P2-156, plan PD-01 no. 21; Street View 02 of Netaji Subhash Marg, 2025-10, and "Old Delhi Bazaar",
## Wikimedia Commons, 2026-02-07): one 8 m bay of the bundles of service and cable TV wires that sag pole to pole over
## every Old Delhi street. Eleven lines of several thicknesses (a 28 mm LT cable, service drops, thin TV and phone lines),
## each with its own sag and a little swing (no wire hangs in a plane), tied together at both ends with a galvanised
## clamp band, and a coil of spare wire hanging from the bundle near one end. A parametric kind: the bay is one module
## (spec.bay), laid by its data from support to support and stretched to the span (`SPAN`: the props street hangs it
## between two electric poles at their lower arm). Its ends sit at y TOP (where the clamps are), its deepest sag on the
## ground line of the module, so a bay is placed at the support height minus TOP. No collision: a wire overhead stops
## nothing a player can reach (TOP is set so the deepest line of the seeded bundle just reaches the module floor). Never ends in the air (WORLD_LOGIC 2): the bay is only laid between supports.
## Wear recipe: black PVC gone grey with dust on the upper side, the clamps rusted.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PP := preload("res://world/props/prop_parts.gd")
const SOURCE := "code_parametric"
const BAY_M := 8.0
const LOD_M := [40.0, 120.0, 260.0]
const SHADOW := [true, false, false]
const OPTS := {
	"plastic_moulded": {"wear": 0.55, "contact": 0, "age": [5.0, 0.0, 0.2, 0.75]},
	"metal_galvanised": {"wear": 0.85, "contact": 0, "age": [5.0, 0.0, 0.8, 0.7]},
}
const COLLISION := {}
## How the props street hangs a bay: between two of these poles, at this height on them, on their road face.
const SPAN := {"pole": "electric_pole", "y": 7.85, "z": -0.08}
const TOP := 0.8
## The lines: [radius, sag, end offset (y, z) at the start, at the end, swing z, tint]; the first is the LT cable, the
## rest service drops and TV and phone lines, made once from a fixed seed (lines).
const RADII := [0.014, 0.009, 0.008, 0.007, 0.006, 0.006, 0.005, 0.0045, 0.004, 0.0045, 0.0035]
const TINTS := [Color("#1b1b1a"), Color("#232322"), Color("#1e1e1e"), Color("#2a2826"), Color("#1a1a1a"), Color("#3a3a38"), Color("#202020"), Color("#2e2c29"), Color("#262624"), Color("#3c3a36"), Color("#191919")]
const BLACK := Color("#1d1d1c")


static func build(lod: int) -> PM:
	var m := PM.new()
	var hx := BAY_M * 0.5
	var all := lines()
	var count: int = [all.size(), 4, 2][lod]
	var segs: int = [14, 8, 4][lod]
	m.use("plastic_moulded", BLACK)
	for i in count:
		var l: Array = all[i]
		var sides: int = (4 if float(l[0]) >= 0.006 else 3) if lod == 0 else 3
		var a0: Vector2 = l[2]
		var a1: Vector2 = l[3]
		var a := Vector3(-hx, TOP + a0.x, a0.y)
		var b := Vector3(hx, TOP + a1.x, a1.y)
		m.tint(l[5])
		var r: float = l[0] if lod == 0 else maxf(float(l[0]), 0.008 if lod == 1 else 0.012)
		m.tube(PP.sag(a, b, float(l[1]), segs, Vector3(0.0, 0.0, float(l[4]))), r, sides, lod == 0)
	if lod > 0:
		return m
	# the clamp bands round the bundle at both ends
	m.use("metal_galvanised")
	for x: float in [-hx + 0.06, hx - 0.06]:
		m.push(Transform3D(Basis(Vector3.BACK, PI * 0.5), Vector3(x, TOP, 0.0)))
		m.prism(6, 0.075, 0.075, -0.02, 0.02, 0.0, false, 0.0, false)
		m.pop()
	# a coil of spare wire hanging from the bundle 1.2 m from the start: two loose turns
	m.use("plastic_moulded", Color("#262624"))
	var hang := PP.sag(Vector3(-hx, TOP, 0.0), Vector3(hx, TOP, 0.0), 0.62, 14)[2]
	var coil := PackedVector3Array()
	for k in 25:
		var t := TAU * 2.0 * float(k) / 24.0
		var r := 0.16 + 0.01 * sin(t * 1.5)
		coil.append(hang + Vector3(sin(t) * r * 0.35 + float(k) * 0.002, -r + cos(t) * r - 0.01, sin(t) * r))
	m.tube(coil, 0.005, 4, false)
	return m


## The bundle's lines from a fixed seed: [radius, sag, start offset, end offset, swing z, tint]; sags 0.45 to 0.8 m,
## ends within 6 cm of the bundle's centre at the clamps, swinging up to 15 cm sideways (the first, the LT cable, at the
## centre).
static func lines() -> Array:
	var rng := RandomNumberGenerator.new()
	rng.seed = 156
	var out := []
	for i in RADII.size():
		var a := Vector2.ZERO if i == 0 else Vector2(rng.randf_range(-0.05, 0.05), rng.randf_range(-0.05, 0.05))
		var b := Vector2.ZERO if i == 0 else Vector2(rng.randf_range(-0.05, 0.05), rng.randf_range(-0.05, 0.05))
		out.append([RADII[i], 0.62 if i == 0 else rng.randf_range(0.45, 0.8), a, b, rng.randf_range(-0.15, 0.15), TINTS[i]])
	return out

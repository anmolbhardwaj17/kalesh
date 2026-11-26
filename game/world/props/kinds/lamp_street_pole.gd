## The road lamp of the area (P2-155, plan PD-01 no. 13; Street View 01 of Netaji Subhash Marg, 2025-10, and the
## Lahori Gate forecourt target frame): a twin-arm mast 9.0 m to the arm root. A tapered octagonal steel pole (0.2 m
## across at the foot, 0.1 m at the top) rising from an octagonal base shroud 0.45 m tall on a square base plate, the
## feeder box (the cable door of every Delhi road lamp) bolted on its road face at 0.8 m, a collar at the top, and two
## arms that rise out of it and curve over to east and west, 1.55 m each, with flat LED heads tilted a little up whose
## lenses face down (the street lamp lens shader: dull by day, lit at night). Galvanised grey gone dull, rust running
## from the collar and the arm roots, road dust and splash up the shroud (library galvanised metal with its age).
## Round 2 (P2-430, the critic 6.69: "paint one clean grey from foot to head ... no door plate, no cable gland, no number
## tag, no foot flange bolts"). Wear recipe, every mark from its cause (lib_surface `stains` and `age`): runs from the
## collar down the pole where the rain carries the zinc salts and the heads' soot; rust on the base plate round the nuts
## and a ragged band of rust and wet grime up the shroud's foot where water stands; the droppings of the birds that sit
## on the arms (splats on the tops, pale drips under the arm roots); road dust splashed up the shroud; the city's grime
## film. Detail: a square base plate with four hex nuts on its foundation bolts, the feeder box's door plate (PWD's
## stencilled lamp number, the danger mark, an electrician's sticker half torn: `mast_door.png`, its lock and hinge),
## the cable's conduit and gland out of the box's foot into the shroud.
## Budget: two street lamps on one pole (FIDELITY_BAR row 2: 300 a lamp), 600 at level 0 (decisions.md 2026-11-26).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [35.0, 110.0, 320.0]
const SHADOW := [true, true, false]
const OPTS := {"metal_galvanised": {"wear": 0.7, "contact": 1, "age": [4.0, 0.4, 0.75, 0.75], "stains": [8.75, 1.0, 0.9, 1.0]},
	"print_sign": {"wear": 0.75, "fade": 0.35, "sheen": 0.1, "tone2": Color("#5f625c")}}
const IMAGES := {"print_sign": "mast_door.png"}
const COLLISION := {"shape": "capsule", "radius": 0.14, "height": 9.4}
## The lens centres: the night lights of a scene, and their energy and reach.
const LIGHTS := [Vector3(-1.75, 9.27, 0.0), Vector3(1.75, 9.27, 0.0)]
const LIGHT := {"energy": 3.0, "range": 18.0}
const WARM := Color(1.0, 0.9, 0.74)
const H := 9.0
## The LED head's side outline (x out along the arm, y up; the lens face at y 0): 0.1 m deep at the arm, 0.05 at the tip.
const HOUSING := [Vector2(-0.33, 0.0), Vector2(0.3, 0.0), Vector2(0.33, 0.025), Vector2(0.3, 0.052), Vector2(-0.18, 0.1), Vector2(-0.33, 0.092)]
## One heat sink fin on the housing's back (a thin slab along x, sunk into the slope).
const FIN := [Vector2(-0.16, 0.08), Vector2(0.2, 0.035), Vector2(0.2, 0.06), Vector2(-0.16, 0.115)]


## The arm on side `sx` (-1 west, 1 east of the pole's frame) from the collar to the head at height `hy`: a smooth
## swan neck at level 0 (a cubic curve, 5 points; the critic: "the arms bend in straight kinks"), fewer points further off.
static func arm(sx: float, hy: float, lod: int) -> PackedVector3Array:
	var p0 := Vector3(0.0, H - 0.2, 0.0)
	var p1 := Vector3(0.0, H + 0.34, 0.0)
	var p2 := Vector3(sx * 0.62, H + 0.4, 0.0)
	var p3 := Vector3(sx * 1.47, hy + 0.06, 0.0)
	var n: int = [5, 3, 2][clampi(lod, 0, 2)]
	var out := PackedVector3Array()
	for i in n:
		var t := float(i) / float(n - 1)
		var u := 1.0 - t
		out.append(p0 * u * u * u + p1 * 3.0 * u * u * t + p2 * 3.0 * u * t * t + p3 * t * t * t)
	return out


## The frame of the head on side `sx` at its lens centre `c`: x out along the arm, tilted 5 degrees up at the outer end.
static func head_frame(sx: float, c: Vector3) -> Transform3D:
	return Transform3D(Basis(Vector3.UP, 0.0 if sx > 0.0 else PI) * Basis(Vector3.BACK, deg_to_rad(5.0)), c)


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("metal_galvanised")
	if lod < 2:
		# the base plate on its foundation bolts and the octagonal shroud over the pole's foot
		m.box(Vector3(-0.22, 0.0, -0.22), Vector3(0.22, 0.028, 0.22), 0.006 if lod == 0 else 0.0)
		m.lathe(PackedVector2Array([Vector2(0.16, 0.028), Vector2(0.115, 0.45)]), 8, false, PI / 8.0)
	if lod == 0:
		# a hex nut on each foundation bolt at the plate's corners
		for c: Vector2 in [Vector2(-0.17, -0.17), Vector2(0.17, -0.17), Vector2(-0.17, 0.17), Vector2(0.17, 0.17)]:
			m.push(Transform3D(Basis(), Vector3(c.x, 0.0, c.y)))
			m.prism(6, 0.026, 0.026, 0.028, 0.056, 0.0, false, 0.3)
			m.pop()
		# the feeder box on the road face (+Z, the side the lamp's road is on in a placement turned to face it)
		m.box(Vector3(-0.08, 0.8, 0.07), Vector3(0.08, 1.22, 0.17), 0.006)
		# its lock boss and the hinge pins on the door's edges, and the cable's gland and conduit down into the shroud
		m.box(Vector3(0.052, 0.98, 0.17), Vector3(0.07, 1.04, 0.188))
		for hy: float in [0.86, 1.15]:
			m.box(Vector3(-0.082, hy, 0.155), Vector3(-0.072, hy + 0.05, 0.172))
		m.push(Transform3D(Basis(), Vector3(0.0, 0.0, 0.115)))
		m.prism(6, 0.019, 0.019, 0.77, 0.8, 0.0, false, 0.0, false)
		m.pop()
		m.tube(PackedVector3Array([Vector3(0.0, 0.775, 0.115), Vector3(0.0, 0.6, 0.112), Vector3(0.0, 0.44, 0.085)]), 0.011, 4, false)
	if lod == 0:
		# the door plate on the box's face, a layer step proud of it (game/world/kits/layers.gd): its print
		m.use("print_sign")
		var z := 0.17 + 0.0045
		m.picture(Vector3(-0.072, 0.81, z), Vector3(0.072, 0.81, z), Vector3(0.072, 1.21, z), Vector3(-0.072, 1.21, z), Vector3.BACK)
		m.use("metal_galvanised")
	var sides := 8 if lod < 2 else 4
	m.lathe(PackedVector2Array([Vector2(0.1, 0.45 if lod < 2 else 0.0), Vector2(0.05, H)]), sides, false, PI / sides)
	if lod == 0:
		m.prism(8, 0.072, 0.072, H - 0.28, H - 0.06, 0.0, false, PI / 8.0, true)
	# the arms and the heads
	for sx: float in [-1.0, 1.0]:
		var c: Vector3 = LIGHTS[0 if sx < 0.0 else 1]
		m.use("metal_galvanised")
		m.tube(arm(sx, c.y, lod), 0.032, 5 if lod == 0 else 3, false)
		if lod < 2:
			# (P2-430, the critic: "the head is a plain flat slab") the LED head: a housing that thins toward its outer
			# end, a clamp spigot round the arm's end, heat sink fins along its back; the head's frame turned so its x
			# runs out along the arm, tilted 5 degrees up at the outer end
			m.push(head_frame(sx, c))
			m.slab(PackedVector2Array(HOUSING), -0.13, 0.13)
			if lod == 0:
				m.tube(PackedVector3Array([Vector3(-0.42, 0.055, 0.0), Vector3(-0.27, 0.06, 0.0)]), 0.045, 4, false)
				for fz: float in [-0.055, 0.055]:
					m.slab(PackedVector2Array(FIN), fz - 0.006, fz + 0.006)
			m.pop()
		m.use("emit_lamp_head", WARM)
		m.push(head_frame(sx, c))
		# two LED modules under a dark bezel (the housing's underside round them)
		for x0: float in [-0.25, 0.02]:
			m.face([Vector3(x0, -0.002, -0.095), Vector3(x0 + 0.23, -0.002, -0.095), Vector3(x0 + 0.23, -0.002, 0.095), Vector3(x0, -0.002, 0.095)], Vector3.DOWN)
		m.pop()
	return m

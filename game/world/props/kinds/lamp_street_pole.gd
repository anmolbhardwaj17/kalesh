## The road lamp of the area (P2-155, plan PD-01 no. 13; Street View 01 of Netaji Subhash Marg, 2025-10, and the
## Lahori Gate forecourt target frame): a twin-arm mast 9.0 m to the arm root. A tapered octagonal steel pole (0.2 m
## across at the foot, 0.1 m at the top) rising from an octagonal base shroud 0.45 m tall on a square base plate, the
## feeder box (the cable door of every Delhi road lamp) bolted on its road face at 0.8 m, a collar at the top, and two
## arms that rise out of it and curve over to east and west, 1.55 m each, with flat LED heads tilted a little up whose
## lenses face down (the street lamp lens shader: dull by day, lit at night). Galvanised grey gone dull, rust running
## from the collar and the arm roots, road dust and splash up the shroud (library galvanised metal with its age).
## Small street lamp budget (FIDELITY_BAR row 2: 300 at level 0).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [35.0, 110.0, 320.0]
const SHADOW := [true, true, false]
const OPTS := {"metal_galvanised": {"wear": 0.7, "contact": 1, "age": [4.0, 0.4, 0.75, 0.65]}}
const COLLISION := {"shape": "capsule", "radius": 0.14, "height": 9.4}
## The lens centres: the night lights of a scene, and their energy and reach.
const LIGHTS := [Vector3(-1.75, 9.27, 0.0), Vector3(1.75, 9.27, 0.0)]
const LIGHT := {"energy": 3.0, "range": 18.0}
const WARM := Color(1.0, 0.9, 0.74)
const H := 9.0


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("metal_galvanised")
	if lod < 2:
		# the base plate and the octagonal shroud over the foundation bolts
		m.box(Vector3(-0.18, 0.0, -0.18), Vector3(0.18, 0.025, 0.18))
		m.lathe(PackedVector2Array([Vector2(0.16, 0.025), Vector2(0.115, 0.45)]), 8, false, PI / 8.0)
	if lod == 0:
		# the feeder box on the road face (+Z, the side the lamp's road is on in a placement turned to face it)
		m.box(Vector3(-0.08, 0.8, 0.07), Vector3(0.08, 1.22, 0.17), 0.006)
	var sides := 8 if lod < 2 else 4
	m.lathe(PackedVector2Array([Vector2(0.1, 0.45 if lod < 2 else 0.0), Vector2(0.05, H)]), sides, false, PI / sides)
	if lod == 0:
		m.prism(8, 0.072, 0.072, H - 0.28, H - 0.06, 0.0, false, PI / 8.0, true)
	# the arms and the heads
	for sx: float in [-1.0, 1.0]:
		var c: Vector3 = LIGHTS[0 if sx < 0.0 else 1]
		var pts := PackedVector3Array([Vector3(0.0, H - 0.2, 0.0), Vector3(sx * 0.28, H + 0.06, 0.0), Vector3(sx * 0.72, H + 0.25, 0.0), Vector3(sx * 1.2, H + 0.32, 0.0), Vector3(sx * 1.55, c.y + 0.02, 0.0)])
		if lod == 1:
			pts = PackedVector3Array([pts[0], pts[2], pts[4]])
		elif lod == 2:
			pts = PackedVector3Array([pts[0], pts[4]])
		m.use("metal_galvanised")
		m.tube(pts, 0.032, 5 if lod == 0 else 3, false)
		if lod < 2:
			# the LED head: a flat housing 0.6 m long, tilted 5 degrees up at its outer end
			m.push(Transform3D(Basis(Vector3.BACK, sx * deg_to_rad(5.0)), c))
			m.box(Vector3(-0.3, 0.0, -0.13), Vector3(0.3, 0.07, 0.13), 0.012 if lod == 0 else 0.0, true)
			m.pop()
		m.use("emit_lamp_head", WARM)
		m.push(Transform3D(Basis(Vector3.BACK, sx * deg_to_rad(5.0)), c))
		m.face([Vector3(-0.26, -0.002, -0.1), Vector3(0.26, -0.002, -0.1), Vector3(0.26, -0.002, 0.1), Vector3(-0.26, -0.002, 0.1)], Vector3.DOWN)
		m.pop()
	return m

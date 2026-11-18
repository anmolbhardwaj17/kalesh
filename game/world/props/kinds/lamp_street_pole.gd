## The road lamp of the area (P2-155, plan PD-01 no. 13; Street View 01 of Netaji Subhash Marg, 2025-10, and the
## Lahori Gate forecourt target frame): a twin-arm mast 9.5 m tall, a tapered octagonal steel pole (0.2 m across at
## the foot, 0.1 m at the top) on a square base plate with four bolts and a door panel at 0.6 m, a collar at the top
## and two arms rising gently out to east and west, 1.4 m each, with flat LED heads whose lenses face down (the street
## lamp lens shader: dull by day, lit at night). Galvanised grey with rust runs from the bolts and the arm joints
## (library galvanised metal). Small street lamp budget (FIDELITY_BAR row 2: 300 at level 0).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [35.0, 110.0, 320.0]
const SHADOW := [true, true, false]
const OPTS := {"metal_galvanised": {"wear": 0.6}}
const COLLISION := {"shape": "capsule", "radius": 0.12, "height": 9.5}
## The lens centres: the night lights of a scene, and their energy and reach.
const LIGHTS := [Vector3(-1.45, 9.27, 0.0), Vector3(1.45, 9.27, 0.0)]
const LIGHT := {"energy": 3.0, "range": 18.0}
const WARM := Color(1.0, 0.9, 0.74)
const H := 9.2


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("metal_galvanised")
	if lod < 2:
		m.box(Vector3(-0.2, 0.0, -0.2), Vector3(0.2, 0.025, 0.2), 0.006 if lod == 0 else 0.0)
	if lod == 0:
		for sx in [-1.0, 1.0]:
			for sz in [-1.0, 1.0]:
				m.push(Transform3D(Basis.IDENTITY, Vector3(sx * 0.15, 0.0, sz * 0.15)))
				m.prism(4, 0.017, 0.017, 0.025, 0.05, 0.0, false, PI * 0.25, true)
				m.pop()
		# the door panel on the pole's south face
		m.box(Vector3(-0.045, 0.45, 0.085), Vector3(0.045, 0.8, 0.1), 0.0)
	var sides := 8 if lod < 2 else 4
	m.prism(sides, 0.105, 0.05, 0.025 if lod < 2 else 0.0, H, 0.0, false, PI / sides, false)
	if lod < 2:
		m.prism(8, 0.075, 0.075, H - 0.25, H - 0.05, 0.0, false, PI / 8.0, true)
	# the arms and the heads
	for sx: float in [-1.0, 1.0]:
		var pts := PackedVector3Array([Vector3(0.0, H - 0.15, 0.0), Vector3(sx * 0.6, H - 0.02, 0.0), Vector3(sx * 1.25, H + 0.1, 0.0)])
		if lod == 2:
			pts = PackedVector3Array([Vector3(0.0, H - 0.15, 0.0), Vector3(sx * 1.25, H + 0.1, 0.0)])
		m.use("metal_galvanised")
		m.tube(pts, 0.03, 4 if lod < 2 else 3, false)
		var c: Vector3 = LIGHTS[0 if sx < 0.0 else 1]
		if lod < 2:
			m.cbox(c + Vector3(0, 0.045, 0), Vector3(0.62, 0.07, 0.26), 0.012 if lod == 0 else 0.0, true)
		m.use("emit_lamp_head", WARM)
		var y := c.y + 0.008
		m.face([Vector3(c.x - 0.27, y, c.z - 0.1), Vector3(c.x + 0.27, y, c.z - 0.1), Vector3(c.x + 0.27, y, c.z + 0.1), Vector3(c.x - 0.27, y, c.z + 0.1)], Vector3.DOWN)
	return m

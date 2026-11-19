## Steel road bollard (P2-155, plan PD-01 no. 10; the access lines of the bake and the auto-wide gap at the Chowk
## mouth): a galvanised steel pipe 0.15 m across and 0.9 m tall with a domed cap, a white reflective band near the top
## and a second under it, welded to a square base plate bolted to the paving with four bolts. Bare zinc with its
## mottle, bloom and rust spots, the bands chipped and dusty (library galvanised metal and paint). The bake keeps
## placing the lines; the mesh comes from this kind once P2-149 moves the tile mesh onto the library.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [14.0, 40.0, 110.0]
const SHADOW := [true, true, false]
const OPTS := {"metal_galvanised": {"wear": 0.7, "contact": 1, "age": [4.0, 0.32, 0.65, 0.65]}, "kit_paint": {"wear": 0.6, "contact": 1, "age": [5.0, 0.0, 0.4, 0.6]}}
const COLLISION := {"shape": "capsule", "radius": 0.09, "height": 0.9}
const BAND := Color("#e9e6dc")
const R := 0.075


static func build(lod: int) -> PM:
	var m := PM.new()
	var n: int = [12, 8, 6][lod]
	m.use("metal_galvanised")
	if lod == 0:
		m.box(Vector3(-0.13, 0.0, -0.13), Vector3(0.13, 0.012, 0.13), 0.004)
		for sx in [-1.0, 1.0]:
			for sz in [-1.0, 1.0]:
				m.push(Transform3D(Basis.IDENTITY, Vector3(sx * 0.095, 0.0, sz * 0.095)))
				m.prism(6, 0.013, 0.013, 0.012, 0.026, 0.003, false, 0.0, true)
				m.pop()
		# the weld fillet: a ring where the pipe meets the plate
		m.lathe(PackedVector2Array([Vector2(R + 0.012, 0.012), Vector2(R, 0.03)]), n, true)
	elif lod == 1:
		m.box(Vector3(-0.13, 0.0, -0.13), Vector3(0.13, 0.012, 0.13))
	if lod == 2:
		m.lathe(PackedVector2Array([Vector2(R, 0.0), Vector2(R, 0.86), Vector2(0.0, 0.9)]), n, true)
		m.use("kit_paint", BAND)
		m.lathe(PackedVector2Array([Vector2(R + 0.002, 0.62), Vector2(R + 0.002, 0.8)]), n, true)
		return m
	var shaft := PackedVector2Array([Vector2(R, 0.012 if lod > 0 else 0.03), Vector2(R, 0.62)])
	m.lathe(shaft, n, true)
	m.use("kit_paint", BAND)
	m.lathe(PackedVector2Array([Vector2(R + 0.001, 0.62), Vector2(R + 0.001, 0.69)]), n, true)
	m.use("metal_galvanised")
	m.lathe(PackedVector2Array([Vector2(R, 0.69), Vector2(R, 0.74)]), n, true)
	m.use("kit_paint", BAND)
	m.lathe(PackedVector2Array([Vector2(R + 0.001, 0.74), Vector2(R + 0.001, 0.8)]), n, true)
	m.use("metal_galvanised")
	var cap := PackedVector2Array([Vector2(R, 0.8), Vector2(R, 0.86)])
	var rows := 3 if lod == 0 else 1
	for k in range(1, rows + 1):
		var a := PI * 0.5 * float(k) / rows
		cap.append(Vector2(R * cos(a), 0.86 + 0.04 * sin(a)))
	m.lathe(cap, n, true, 0.0, false)
	return m

## Road name board (P2-155, plan PD-01 no. 15; Street View 02 of Netaji Subhash Marg, 2025-10): the blue Delhi
## direction board, 1.8 by 0.9 m with its pointed end, on two galvanised posts 2.95 m tall; the board's bottom edge at
## 2.0 m. The face is retroreflective sheeting printed in four scripts as the real board reads (Hindi, English,
## Punjabi, Urdu: Netaji Subhash Marg) inside a white border with the white arrow outline (tools/assets/prop_faces.mjs
## draws it with the shaped fonts of the sign atlas; the library print fades it, settles dust on its lower half and
## chips its rim). The back is the bare galvanised sheet with two rails clamped to the posts.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [40.0, 120.0, 300.0]
const SHADOW := [true, true, false]
const OPTS := {
	"metal_galvanised": {"wear": 0.65, "contact": 1, "age": [4.0, 0.35, 0.65, 0.6]},
	"print_sign": {"wear": 0.55, "fade": 0.35, "sheen": 1.0, "tone2": Color("#8d8f8c")},
}
const COLLISION := {"shape": "convex"}
const IMAGES := {"print_sign": "road_sign_face.png"}
## The board outline in its own frame (x to the reader's right, y up, metres from the board's centre): the point on
## the reader's left.
const OUTLINE := [Vector2(-0.6, -0.45), Vector2(0.9, -0.45), Vector2(0.9, 0.45), Vector2(-0.6, 0.45), Vector2(-0.9, 0.0)]
const CENTRE_Y := 2.45
const POSTS := [-0.35, 0.55]


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("metal_galvanised")
	var n: int = [8, 6, 4][lod]
	# the posts behind the board (the board faces -Z: its reader's right is world -X)
	for px: float in POSTS:
		m.push(Transform3D(Basis.IDENTITY, Vector3(-px, 0.0, 0.076)))
		m.prism(n, 0.03, 0.03, 0.0, 2.95, 0.004 if lod == 0 else 0.0, true, 0.0, true)
		m.pop()
	var frame := PM.on_face(Vector3.FORWARD, Vector3(0.0, CENTRE_Y, 0.0))
	m.push(frame)
	var outline := PackedVector2Array(OUTLINE)
	# the sheet with its folded rim (2.5 cm): sides and back bare metal, the front printed
	m.slab(outline, -0.025, 0.0, 0.006 if lod == 0 else 0.0, true, false)
	if lod < 2:
		for y: float in [-0.25, 0.25]:
			m.box(Vector3(-0.75, y - 0.03, -0.045), Vector3(0.8, y + 0.03, -0.025), 0.0)
	m.use("print_sign")
	var inner := PM.inset(outline, 0.006) if lod == 0 else outline
	m.picture_flat(inner, 0.0 if lod == 0 else 0.0, Rect2(-0.9, -0.45, 1.8, 0.9))
	m.pop()
	return m

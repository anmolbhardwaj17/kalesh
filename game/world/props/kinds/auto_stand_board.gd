## The TSR stand board of the M01 auto stand (P2-774, owner 2026-12-02, RP-160: "the auto stand"): the blue Delhi
## Traffic Police board that marks a three-seater rickshaw rank, on one galvanised post at the rank's head. The mesh is
## sign_post's own build (0.6 by 0.9 m sheet with a folded rim, bottom edge at 2.0 m, one 60 mm post 3.0 m tall); only
## the face differs (tools/assets/prop_faces_street.mjs, auto_stand_board_face.png: "ऑटो रिक्शा स्टैंड", TSR STAND, the
## traffic police line and the 1095 helpline, a rank number stencilled on). Its asset library entry names sign_post as
## the board it is a face of (`variantOf`).
## Wear recipe: sign_post's (it passed): galvanised dulled and splashed to 0.35 m, the print faded and chipped at its rim.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PP := preload("res://world/props/prop_parts.gd")
const PF := preload("res://world/props/prop_finish.gd")
const BOARD := preload("res://world/props/kinds/sign_post.gd")
const SOURCE := "code_model"
const LOD_M := [35.0, 110.0, 280.0]
const SHADOW := [true, true, false]
const OPTS := {
	"metal_galvanised": {"wear": 0.7, "contact": 1, "age": [4.0, 0.35, 0.7, 0.65], "marks": [0.0, 0.0, 1.2, 0.0]},
	"print_sign": {"wear": 0.6, "fade": 0.4, "sheen": 1.0, "tone2": Color("#8d8f8c")},
}
const COLLISION := {"shape": "capsule", "radius": 0.06, "height": 3.0}
const IMAGES := {"print_sign": "auto_stand_board_face.png"}


static func build(lod: int) -> PM:
	var m := PM.new()
	var W: float = BOARD.W
	var H: float = BOARD.H
	var r: float = BOARD.POST_R
	var pz: float = BOARD.POST_Z
	m.use("metal_galvanised")
	var n: int = [10, 6, 4][lod]
	m.push(Transform3D(Basis.IDENTITY, Vector3(0.0, 0.0, pz)))
	m.prism(n, r, r, 0.0, 2.97 if lod < 2 else 3.0, 0.004 if lod == 0 else 0.0, true, 0.0, lod == 2)
	if lod < 2:
		m.lathe(PackedVector2Array([Vector2(r, 2.965), Vector2(r + 0.007, 2.97), Vector2(r + 0.007, 2.995), Vector2(0.02, 3.0), Vector2(0.0, 3.003)]), n, true)
	m.pop()
	m.push(PM.on_face(Vector3.FORWARD, Vector3(0.0, BOARD.CENTRE_Y, 0.0)))
	var outline := PP.rounded_rect(W, H, 0.04 if lod < 2 else 0.0, [3, 1, 1][lod])
	if lod == 2:
		outline = PackedVector2Array([Vector2(-W * 0.5, -H * 0.5), Vector2(W * 0.5, -H * 0.5), Vector2(W * 0.5, H * 0.5), Vector2(-W * 0.5, H * 0.5)])
	m.slab(outline, -0.02, 0.0, 0.005 if lod == 0 else 0.0, true, false)
	if lod < 2:
		# two rails on the back, a layer step off the sheet's back face, and the U bolts round the post
		for y: float in [-0.28, 0.28]:
			m.box(Vector3(-0.22, y - 0.02, -0.036 - PF.LIFT), Vector3(0.22, y + 0.02, -0.02 - PF.LIFT), 0.003 if lod == 0 else 0.0)
			if lod == 0:
				var c := Vector3(0.0, y, -pz)
				m.tube(PackedVector3Array([c + Vector3(-0.036, 0.0, 0.012), c + Vector3(-0.036, 0.0, -0.02), c + Vector3(-0.02, 0.0, -0.04), c + Vector3(0.02, 0.0, -0.04), c + Vector3(0.036, 0.0, -0.02), c + Vector3(0.036, 0.0, 0.012)]), 0.005, 4, false)
	m.use("print_sign")
	m.picture_flat(PM.inset(outline, 0.004) if lod == 0 else outline, 0.0, Rect2(-W * 0.5, -H * 0.5, W, H))
	m.pop()
	return m

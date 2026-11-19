## Small pole sign (P2-156, plan PD-01 no. 16; Street View of Netaji Subhash Marg, 2025-10, and the Lahori Gate target
## frame, 2024-11-06): the blue subway pointer that stands at every Chowk crossing ("To Safely Cross Road Please Use
## Subway" under the Hindi lines and the stair pictogram), a 0.6 by 0.9 m sheet with rounded corners and a folded rim,
## its bottom edge at 2.0 m, clamped by two U bolts to one galvanised post 60 mm round and 3.0 m tall with a plastic cap.
## The face is retroreflective sheeting (tools/assets/prop_faces_street.mjs draws it: the lines in white, a plumber's
## sticker pasted over its corner, the sun's fade and the road's dust on its lower half).
## The back is the bare galvanised sheet with two rails.
## Wear recipe (reused from road_sign, which passed): galvanised dulled and splashed to 0.35 m, rain runs from the
## clamps, the print faded and chipped at its rim.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PP := preload("res://world/props/prop_parts.gd")
const SOURCE := "code_model"
const LOD_M := [35.0, 110.0, 280.0]
const SHADOW := [true, true, false]
const OPTS := {
	"metal_galvanised": {"wear": 0.7, "contact": 1, "age": [4.0, 0.35, 0.7, 0.65], "marks": [0.0, 0.0, 1.2, 0.0]},
	"print_sign": {"wear": 0.6, "fade": 0.4, "sheen": 1.0, "tone2": Color("#8d8f8c")},
}
const COLLISION := {"shape": "capsule", "radius": 0.06, "height": 3.0}
const IMAGES := {"print_sign": "sign_post_face.png"}
const W := 0.6
const H := 0.9
const CENTRE_Y := 2.45
const POST_R := 0.03
const POST_Z := 0.045


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("metal_galvanised")
	var n: int = [10, 6, 4][lod]
	m.push(Transform3D(Basis.IDENTITY, Vector3(0.0, 0.0, POST_Z)))
	m.prism(n, POST_R, POST_R, 0.0, 2.98 if lod < 2 else 3.0, 0.004 if lod == 0 else 0.0, true, 0.0, lod == 2)
	if lod < 2:
		# the plastic cap, as grey as the post after a few summers
		m.lathe(PackedVector2Array([Vector2(POST_R + 0.004, 2.975), Vector2(POST_R + 0.004, 2.995), Vector2(0.02, 3.0), Vector2(0.0, 3.003)]), n, true)
	m.pop()
	var frame := PM.on_face(Vector3.FORWARD, Vector3(0.0, CENTRE_Y, 0.0))
	m.push(frame)
	var outline := PP.rounded_rect(W, H, 0.04 if lod < 2 else 0.0, [3, 1, 1][lod])
	if lod == 2:
		outline = PackedVector2Array([Vector2(-W * 0.5, -H * 0.5), Vector2(W * 0.5, -H * 0.5), Vector2(W * 0.5, H * 0.5), Vector2(-W * 0.5, H * 0.5)])
	# the sheet with its folded rim (2 cm): rim and back bare metal, the front printed
	m.slab(outline, -0.02, 0.0, 0.005 if lod == 0 else 0.0, true, false)
	if lod < 2:
		# two rails on the back, and the U bolts round the post (the post is behind: +Z of the world is -Z here)
		for y: float in [-0.28, 0.28]:
			m.box(Vector3(-0.22, y - 0.02, -0.036), Vector3(0.22, y + 0.02, -0.02), 0.003 if lod == 0 else 0.0)
			if lod == 0:
				var c := Vector3(0.0, y, -POST_Z)
				m.tube(PackedVector3Array([c + Vector3(-0.036, 0.0, 0.016), c + Vector3(-0.036, 0.0, -0.02), c + Vector3(-0.02, 0.0, -0.04), c + Vector3(0.02, 0.0, -0.04), c + Vector3(0.036, 0.0, -0.02), c + Vector3(0.036, 0.0, 0.016)]), 0.005, 4, false)
	m.use("print_sign")
	m.picture_flat(PM.inset(outline, 0.004) if lod == 0 else outline, 0.0, Rect2(-W * 0.5, -H * 0.5, W, H))
	m.pop()
	return m


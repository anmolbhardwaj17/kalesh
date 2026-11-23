## Direction board to the Red Fort (P2-310, owner 2026-11-22 note 1: one correct board per approach, never a row of
## copies; the arrow side is the Red Fort): the same blue Delhi road board as road_sign (1.8 by 0.9 m with its pointed
## end, two galvanised posts 2.95 m tall, the bottom edge at 2.0 m), printed in the four scripts of the Delhi road
## boards with the fort's name (Hindi, English, Punjabi, Urdu: Lal Qila, Red Fort) and the white arrow at the point.
## It stands where the point shows the way to the fort: on the east kerb of the southbound carriageway before the
## crossing, facing the oncoming traffic, so the point (on the reader's left) is east, toward Lahori Gate.
## The mesh is road_sign's own build (one shape for both boards); only the face differs
## (tools/assets/prop_faces.mjs, lal_qila_road_sign_face.png). Its asset library entry names road_sign as the board
## it is a face of (`variantOf`).
## Wear recipe: road_sign's (it passed): galvanised dulled and splashed to 0.35 m, the print faded and chipped at its rim.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const BOARD := preload("res://world/props/kinds/road_sign.gd")
const SOURCE := "code_model"
const LOD_M := [40.0, 120.0, 300.0]
const SHADOW := [true, true, false]
const OPTS := {
	"metal_galvanised": {"wear": 0.65, "contact": 1, "age": [4.0, 0.35, 0.65, 0.6]},
	"print_sign": {"wear": 0.55, "fade": 0.35, "sheen": 1.0, "tone2": Color("#8d8f8c")},
}
const COLLISION := {"shape": "convex"}
const IMAGES := {"print_sign": "lal_qila_road_sign_face.png"}


static func build(lod: int) -> PM:
	return BOARD.build(lod)

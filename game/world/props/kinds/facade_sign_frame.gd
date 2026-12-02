## The fascia sign frame of an old city shop (P2-747 tracer, the "fascia sign frame with brackets and a back" of the shop
## pieces): a steel back plate in an angle frame, two bracket pairs back to the wall (the lower pair resting on the shop's
## lintel band, the upper pair on the floor above), and the board's own print: the owner's painted lettering "Shri Ram
## Hardware Store" with its phone line (decal_shutter_text_01, his delivery; tools/assets/prop_faces.mjs paints it on a
## green tin board), 2.3 by 0.6 m; the shop under it sells steel utensils and hardware. The market kit's atlas carries
## his other boards (Chandni Mithai Ghar is on the next front), so this one is not twice on the street. A light
## cable runs from the board's top corner down the frame into the shop. Module frame of a kit gf_shop bay (3 m by
## 3.2 m), placed by game/world/kits/tracer_front.gd over the shop's opening and shutter drum, which stay the kit's.
## Wear recipe (old city, heavy): the print's own rust and flaking, the frame's rust (library metal wear), soot on the
## wall above it from the decal layer.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
## (P2-776) How it stands: it hangs on a kit bay, its pivot the bay's foot centre on the wall face (prop_kinds.gd
## WALL_BAY_PIVOT, the intake's rule tools/assets/intake_lib.mjs WALL_BAY_PIVOT; asset_library.json spec.pivot), not on
## the ground.
const PIVOT := "bay foot centre, on the wall face"
const LOD_M := [30.0, 80.0, 200.0]
const SHADOW := [true, true, false]
const OPTS := {
	"print_sign": {"wear": 0.5, "fade": 0.2, "sheen": 0.2, "tone2": Color("#8a8070")},
	"metal_painted_dark": {"wear": 0.7},
	"metal_painted_grey": {"wear": 0.6},
}
const IMAGES := {"print_sign": "facade_sign_owner.png"}
const COLLISION := {"shape": "box", "size": [2.6, 0.72, 0.4], "centre": [0.0, 3.26, -0.21]}
const BW := 1.15
const Y0 := 2.92
const Y1 := 3.6
const ZB := -0.37


static func build(lod: int) -> PM:
	var m := PM.new()
	# the board's print, on the face of the back plate
	m.use("print_sign")
	m.picture(Vector3(BW, Y0 + 0.04, ZB - 0.037), Vector3(-BW, Y0 + 0.04, ZB - 0.037), Vector3(-BW, Y1 - 0.04, ZB - 0.037),
		Vector3(BW, Y1 - 0.04, ZB - 0.037), Vector3.FORWARD, Rect2(0.0, 0.0, 1.0, 1.0))
	m.use("metal_painted_grey", Color("#5b5650"))
	m.box(Vector3(-BW - 0.03, Y0, ZB - 0.03), Vector3(BW + 0.03, Y1, ZB), 0.0, true, true)
	if lod == 2:
		return m
	# the angle frame round the print
	m.use("metal_painted_dark", Color("#2e2a26"))
	m.box(Vector3(-BW - 0.04, Y0 - 0.01, ZB - 0.05), Vector3(BW + 0.04, Y0 + 0.04, ZB - 0.009), 0.006, true, true)
	m.box(Vector3(-BW - 0.04, Y1 - 0.04, ZB - 0.05), Vector3(BW + 0.04, Y1 + 0.01, ZB - 0.009), 0.006, true, true)
	for sx: float in [-1.0, 1.0]:
		var x0 := sx * BW - 0.02 if sx > 0 else -BW - 0.04
		m.box(Vector3(x0, Y0 + 0.04, ZB - 0.05), Vector3(x0 + 0.06, Y1 - 0.04, ZB - 0.009), 0.006, false, false)
	if lod == 1:
		return m
	# the brackets: flat bars back over the lintel band to the wall (z -0.055) below and to the floor's wall face (z -0.21) above
	for x: float in [-0.95, 0.95]:
		m.box(Vector3(x - 0.02, Y0 - 0.06, ZB - 0.012), Vector3(x + 0.02, Y0, -0.055), 0.0, true, true)
		m.box(Vector3(x - 0.02, Y1 - 0.12, ZB - 0.012), Vector3(x + 0.02, Y1 - 0.08, -0.21), 0.0, true, true)
	# the light cable: from the board's top corner, a sag along the frame's top, then down its side into the shop
	m.tube(PackedVector3Array([Vector3(-BW - 0.06, Y1 + 0.02, ZB - 0.02), Vector3(-BW - 0.08, Y1 - 0.2, ZB - 0.03),
		Vector3(-BW - 0.1, Y0 + 0.1, ZB - 0.02), Vector3(-BW - 0.12, Y0 - 0.12, -0.33), Vector3(-BW - 0.12, Y0 - 0.3, -0.33)]), 0.007, 5, false)
	return m

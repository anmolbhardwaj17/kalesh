## The TSR stand board of the M01 auto stand (P2-774, owner 2026-12-02, RP-160: "the auto stand"): the blue Delhi
## Traffic Police board that marks a three-seater rickshaw rank, at the rank's head. A 0.75 by 1.0 m sheet with a
## folded rim (bottom edge at 1.9 m) clamped by two U bolts to one galvanised post 60 mm round and 3.4 m tall, set in a
## concrete footing; at the post's top a short arm carries a 1.2 m tube batten over the board, wired down the post, that
## lights the board and the head of the rank at night (LIGHTS, dressing.gd gives it a real light). The face is
## tools/assets/prop_faces_street.mjs auto_stand_board_face.png: "ऑटो रिक्शा स्टैंड", TSR STAND, the traffic police
## line and the 1095 helpline, the rank number painted on by hand, two stickers pasted over its foot. Round 2 (critic
## 2026-12-02: a clean pole, no stickers or dirt, small at 3 m): a bigger sheet, rust and mud at the post's foot.
## Wear recipe: the galvanised post dulled, splashed with mud to 0.35 m and rusted through at its foot (a rust sleeve, a
## layer step off the post); the footing chipped; the print faded, dusty in its lower third, chipped at its rim.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PP := preload("res://world/props/prop_parts.gd")
const PF := preload("res://world/props/prop_finish.gd")
const SOURCE := "code_model"
const LOD_M := [35.0, 110.0, 280.0]
const SHADOW := [true, true, false]
const OPTS := {
	"metal_galvanised": {"wear": 0.85, "contact": 1, "age": [5.0, 0.4, 0.8, 0.7], "marks": [0.0, 0.0, 1.2, 0.0]},
	"metal_painted": {"wear": 0.9, "contact": 1, "age": [6.0, 0.45, 0.9, 0.8]},
	"concrete_precast": {"piece": [0.4, 0.4], "wear": 0.9, "contact": 1, "age": [3.0, 0.4, 0.6, 0.8]},
	"print_sign": {"wear": 0.75, "fade": 0.45, "sheen": 0.8, "tone2": Color("#8d8f8c")},
	"emit_lamp_head": {"body": Color("#e6e4dc")},
}
const COLLISION := {"shape": "capsule", "radius": 0.06, "height": 3.4}
const IMAGES := {"print_sign": "auto_stand_board_face.png"}
## The tube's middle (in front of the board, over its top edge): lit at night.
const LIGHTS := [Vector3(0.0, 3.12, -0.3)]
const LIGHT := {"energy": 1.3, "range": 9.0, "color": Color(0.95, 0.97, 1.0)}
const W := 0.75
const H := 1.0
const CENTRE_Y := 2.4
const POST_R := 0.03
const POST_Z := 0.045
const TOP := 3.4
const RUST := Color("#6e3f24")


static func build(lod: int) -> PM:
	var m := PM.new()
	var n: int = [10, 6, 4][lod]
	var r := POST_R
	m.push(Transform3D(Basis.IDENTITY, Vector3(0.0, 0.0, POST_Z)))
	m.use("metal_galvanised")
	m.prism(n, r, r, 0.0, TOP - 0.03 if lod < 2 else TOP, 0.004 if lod == 0 else 0.0, true, 0.0, lod == 2)
	if lod < 2:
		m.lathe(PackedVector2Array([Vector2(r, TOP - 0.035), Vector2(r + 0.007, TOP - 0.03), Vector2(r + 0.007, TOP - 0.005), Vector2(0.02, TOP), Vector2(0.0, TOP + 0.003)]), n, true)
		# the foot rusted through and splashed: a sleeve a layer step off the post, its top ragged by its own wear
		m.use("metal_painted", RUST)
		m.lathe(PackedVector2Array([Vector2(r + 0.006, 0.04), Vector2(r + 0.006, 0.28), Vector2(r + 0.0005, 0.28)]), n, true)
		# the concrete footing, chipped at its rim
		m.use("concrete_precast")
		m.lathe(PackedVector2Array([Vector2(0.11, -0.02), Vector2(0.11, 0.035), Vector2(0.095, 0.05), Vector2(r + PF.LIFT * 2.0, 0.055)]), [12, 8, 4][lod], false)
	m.pop()
	var outline := PP.rounded_rect(W, H, 0.04 if lod < 2 else 0.0, [3, 1, 1][lod])
	if lod == 2:
		outline = PackedVector2Array([Vector2(-W * 0.5, -H * 0.5), Vector2(W * 0.5, -H * 0.5), Vector2(W * 0.5, H * 0.5), Vector2(-W * 0.5, H * 0.5)])
	m.use("metal_galvanised")
	m.push(PM.on_face(Vector3.FORWARD, Vector3(0.0, CENTRE_Y, 0.0)))
	m.slab(outline, -0.02, 0.0, 0.005 if lod == 0 else 0.0, true, false)
	if lod < 2:
		for y: float in [-0.34, 0.34]:
			m.box(Vector3(-0.26, y - 0.02, -0.036 - PF.LIFT), Vector3(0.26, y + 0.02, -0.02 - PF.LIFT), 0.003 if lod == 0 else 0.0)
			if lod == 0:
				var c := Vector3(0.0, y, -POST_Z)
				m.tube(PackedVector3Array([c + Vector3(-0.036, 0.0, 0.012), c + Vector3(-0.036, 0.0, -0.02), c + Vector3(-0.02, 0.0, -0.04), c + Vector3(0.02, 0.0, -0.04), c + Vector3(0.036, 0.0, -0.02), c + Vector3(0.036, 0.0, 0.012)]), 0.005, 4, false)
	m.use("print_sign")
	m.picture_flat(PM.inset(outline, 0.004) if lod == 0 else outline, 0.0, Rect2(-W * 0.5, -H * 0.5, W, H))
	m.pop()
	if lod < 2:
		_lamp(m, lod)
	return m


## The arm off the post's top over the board's face, the batten under it (a white channel and its milky tube) and the
## flex down the post's back to a switch box at 1.6 m.
static func _lamp(m: PM, lod: int) -> void:
	var c: Vector3 = LIGHTS[0]
	m.use("metal_galvanised")
	m.tube(PackedVector3Array([Vector3(0.0, TOP - 0.12, POST_Z), Vector3(0.0, TOP - 0.12, c.z + 0.02), Vector3(0.0, c.y + 0.05, c.z + 0.02)]), 0.016, 6 if lod == 0 else 4, true)
	m.use("metal_painted", Color("#d9d7cf"))
	m.box(Vector3(c.x - 0.62, c.y + 0.016, c.z - 0.03), Vector3(c.x + 0.62, c.y + 0.05, c.z + 0.03), 0.004 if lod == 0 else 0.0, true)
	m.use("emit_lamp_head")
	m.push(Transform3D(Basis(Vector3.FORWARD, PI * 0.5), Vector3(c.x, c.y, c.z)))
	m.lathe(PackedVector2Array([Vector2(0.0, -0.6), Vector2(0.014, -0.6), Vector2(0.014, 0.6), Vector2(0.0, 0.6)]), 8 if lod == 0 else 5, true)
	m.pop()
	if lod == 0:
		m.use("metal_painted", Color("#202020"))
		m.tube(PackedVector3Array([Vector3(0.012, TOP - 0.14, POST_Z + POST_R + 0.006), Vector3(0.012, 1.72, POST_Z + POST_R + 0.006)]), 0.004, 3, false)
		m.use("metal_painted", Color("#8f8a7c"))
		m.box(Vector3(-0.06, 1.5, POST_Z + POST_R + 0.004), Vector3(0.06, 1.68, POST_Z + POST_R + 0.07), 0.004)


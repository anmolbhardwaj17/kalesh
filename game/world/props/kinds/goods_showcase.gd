## Jeweller's showcase at the shop door (P2-767, door goods by trade: game/world/kits/door_goods.gd; the silver and
## bangle fronts of Dariba Kalan and Kinari Bazaar off Chandni Chowk, owner photos 03 and 04 and the dated area board):
## a teak counter 1.1 m long, 0.5 m deep and 0.95 m high standing on the shop's step, a panelled plinth with a kick
## board, a teak frame over it with glass ends, open at the front and top by day, and on a stepped maroon tray rows
## of gold and glass bangles on stands, silver tumblers, a silver plate on edge and small ring boxes. Faces the road
## (-Z): the jeweller sits behind it in the shop.
## Wear recipe: the teak polished dark where hands rest on the top's front edge, kicked and scuffed along the plinth's
## foot (contact); the end glass carries the room's reflection (kit_glass).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [20.0, 60.0, 140.0]
const SHADOW := [true, true, false]
const OPTS := {
	"wood_plank": {"tone": Color("#5a3a24"), "tone2": Color("#2e1d12"), "piece": [1.1, 0.16], "wear": 0.8, "contact": 1, "age": [3.0, 0.3, 0.5, 0.8], "marks": [0.25, 0.0, 0.6, 0.0]},
	"kit_glass": {"wear": 0.35},
	"metal_painted": {"wear": 0.5, "contact": 0, "age": [4.0, 0.2, 0.4, 0.5]},
	"metal_galvanised": {"tone": Color("#c9c9c4"), "wear": 0.3, "contact": 0, "age": [3.0, 0.0, 0.2, 0.4]},
	"plastic_moulded": {"wear": 0.4, "contact": 0},
}
const COLLISION := {"shape": "box", "size": [1.1, 0.95, 0.5], "centre": [0.0, 0.475, 0.0]}
## the counter: half length, half depth, plinth top, glass top
const HX := 0.55
const HZ := 0.25
const PY := 0.62
const TY := 0.95
const GOLD := Color("#b8923a")
const MAROON := Color("#5a1620")


static func build(lod: int) -> PM:
	return _draw(PM.new(), lod)


static func _draw(m: PM, lod: int) -> PM:
	var e := 0.006 if lod == 0 else 0.0
	m.use("wood_plank")
	# the plinth on a kick board set back 3 cm, then the top rail of the plinth
	m.box(Vector3(-HX + 0.03, 0.0, -HZ + 0.03), Vector3(HX - 0.03, 0.08, HZ - 0.03), e)
	m.box(Vector3(-HX, 0.08, -HZ), Vector3(HX, PY, HZ), e)
	if lod == 0:
		# two raised panels on the front of the plinth
		for sx: float in [-1.0, 1.0]:
			m.box(Vector3(sx * 0.27 - 0.22, 0.17, -HZ - 0.012), Vector3(sx * 0.27 + 0.22, PY - 0.08, -HZ + 0.003), 0.004)
	# the glazed box's frame: four corner posts and the top's rim
	var t := 0.025
	var posts := [Vector2(-HX, -HZ), Vector2(HX - t, -HZ), Vector2(-HX, HZ - t), Vector2(HX - t, HZ - t)]
	for p: Vector2 in posts:
		m.box(Vector3(p.x, PY, p.y), Vector3(p.x + t, TY - 0.02, p.y + t), 0.0)
	if lod < 2:
		m.box(Vector3(-HX, TY - 0.02, -HZ), Vector3(HX, TY, -HZ + t), 0.0)
		m.box(Vector3(-HX, TY - 0.02, HZ - t), Vector3(HX, TY, HZ), 0.0)
	# the goods inside, on a stepped maroon tray (seen through the glass)
	if lod < 2:
		m.use("plastic_moulded", MAROON)
		m.box(Vector3(-HX + t, PY, -HZ + t), Vector3(HX - t, PY + 0.04, HZ - t), 0.0)
		m.box(Vector3(-HX + t, PY + 0.04, 0.0), Vector3(HX - t, PY + 0.12, HZ - t), 0.0)
	if lod == 0:
		_goods(m)
	# the glass: the two end panes only (the bangle seller's tray stays open at the front and top by day: a pane drawn
	# whole read as a white box in the sun at 2 m, P2-767 round 1)
	if lod < 2:
		m.use("kit_glass")
		for sx: float in [-1.0, 1.0]:
			m.box(Vector3(sx * (HX - 0.012) - 0.003, PY + 0.003, -HZ + t - 0.004), Vector3(sx * (HX - 0.012) + 0.003, TY - 0.023, HZ - t + 0.004), 0.0, false, false)
	return m


## Bangles on three cones, silver tumblers, a plate on edge and ring boxes.
static func _goods(m: PM) -> void:
	# bangle stands: a stack of thin gold and coloured rings on an upright cone
	var cols := [GOLD, Color("#7a1f2a"), Color("#1f4d7a"), GOLD, Color("#2f6b3a")]
	for i in 3:
		var x := -0.38 + i * 0.19
		m.use("metal_painted", Color("#d8d0c0"))
		m.push(Transform3D(Basis.IDENTITY, Vector3(x, PY + 0.04, -0.12)))
		m.prism(6, 0.02, 0.008, 0.0, 0.2, 0.0, true)
		m.pop()
		for k in 5:
			m.use("metal_painted", cols[(i + k) % cols.size()])
			m.push(Transform3D(Basis.IDENTITY, Vector3(x, PY + 0.05 + k * 0.022, -0.12)))
			m.prism(8, 0.04, 0.04, 0.0, 0.014, 0.0, true, 0.0, true)
			m.pop()
	# silver: three tumblers on the back step, a plate standing on edge
	m.use("metal_galvanised")
	for i in 3:
		m.push(Transform3D(Basis.IDENTITY, Vector3(0.12 + i * 0.09, PY + 0.12, 0.1)))
		m.prism(8, 0.026, 0.032, 0.0, 0.08, 0.0, true)
		m.pop()
	m.push(Transform3D(Basis(Vector3.RIGHT, -0.25), Vector3(-0.3, PY + 0.12, 0.13)))
	m.push(Transform3D(Basis(Vector3.RIGHT, PI * 0.5), Vector3(0.0, 0.09, 0.0)))
	m.prism(10, 0.09, 0.09, 0.0, 0.006, 0.0, true, 0.0, true)
	m.pop()
	m.pop()
	# ring boxes, red velvet, two open on the front tray
	for i in 3:
		m.use("plastic_moulded", Color("#8a1c24"))
		var x := 0.18 + i * 0.1
		m.box(Vector3(x - 0.03, PY + 0.04, -0.17), Vector3(x + 0.03, PY + 0.075, -0.11), 0.0)
		m.use("metal_painted", GOLD)
		m.box(Vector3(x - 0.008, PY + 0.075, -0.145), Vector3(x + 0.008, PY + 0.085, -0.135), 0.0)

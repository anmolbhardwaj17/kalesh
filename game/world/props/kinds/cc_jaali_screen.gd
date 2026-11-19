## Red sandstone jaali screen of the Chowk (P2-155, plan PD-01 no. 2; P2-264 cut from owner photo 05, 2026-11-14): a
## pierced stone panel 1.06 by 0.82 m and 7 cm thick between two posts with caps, a top rail with a small moulding, a
## bottom rail and a plinth block; 1.3 m wide and 1.25 m tall in all. The panel is a dense floral scroll (photo 05: a
## medallion of eight petals in a ring, braced top corners, and a trellis with a curling tendril in every diamond, a
## few centimetres a hole, mirrored turn by turn): the game mesh is a plain slab and the library surface cuts the
## holes from its cut map (CUT, tools/assets/prop_cut.mjs `chowk_floral`), marching the view through the slab so each
## hole shows its cut wall, dusty and darker the deeper it goes; solid past 60 m. The Chowk's sandstone as the bollards,
## chamfered arrises, salt bloom and knocks on the plinth, the library's edge wear and foot grime.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [22.0, 60.0, 150.0]
const SHADOW := [true, true, false]
## The Chowk's sandstone: the bollard's (one definition).
const STONE: Color = preload("res://world/props/kinds/cc_bollard_octagonal.gd").STONE
const OPTS := {"kit_stone": {"piece": [3.0, 3.0], "joint": 0.0005, "wear": 0.55, "contact": 1, "age": [3.0, 0.25, 0.6, 0.6],
	# its wear recipe (round 3): feet and brooms knock the plinth to 0.18 m, salt blooms on it to 0.15 m
	"marks": [0.18, 0.15, 0.0, 0.0]},
	# the pierced panel: the same stone (its own slot, so it can be cut), dust in the holes from the cut map
	"stone_sandstone_red": {"tone": STONE, "tone2": STONE * 0.91, "piece": [3.0, 3.0], "joint": 0.0005, "wear": 0.55, "contact": 1, "age": [3.0, 0.25, 0.6, 0.6]}}
## The pierced panel (P2-264): its slot, the levels cut, the panel in the model's frame [x0, y0, x1, y1], its thickness,
## the pattern and the map's size, the signed distance range and the round over of the hole edges (metres).
const CUT := {"slot": "stone_sandstone_red", "lods": [0, 1], "rect": [-0.53, 0.24, 0.53, 1.06], "t": 0.07, "pattern": "chowk_floral", "px": [1024, 792], "range": 0.02, "round": 0.004}
const COLLISION := {"shape": "box", "size": [1.3, 1.25, 0.22], "centre": [0.0, 0.625, 0.0]}
const X0 := -0.53
const X1 := 0.53
const Y0 := 0.24
const Y1 := 1.06
const T := 0.07


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("kit_stone", STONE)
	var e := 0.012 if lod == 0 else 0.0
	# plinth, posts with caps, the rails and the moulding
	m.box(Vector3(-0.65, 0.0, -0.11), Vector3(0.65, 0.18, 0.11), e)
	for sx in [-1.0, 1.0]:
		m.box(Vector3(sx * 0.59 - 0.06, 0.18, -0.06), Vector3(sx * 0.59 + 0.06, 1.2, 0.06), e * 0.8)
		m.box(Vector3(sx * 0.59 - 0.075, 1.2, -0.075), Vector3(sx * 0.59 + 0.075, 1.25, 0.075), e * 0.8)
	m.box(Vector3(X0, 0.18, -0.045), Vector3(X1, Y0, 0.045), e * 0.6)
	m.box(Vector3(X0, Y1, -0.045), Vector3(X1, Y1 + 0.07, 0.045), e * 0.6)
	if lod < 2:
		m.box(Vector3(X0 - 0.005, Y1 + 0.07, -0.05), Vector3(X1 + 0.005, Y1 + 0.09, 0.05), e * 0.5)
	if lod == 2:
		m.box(Vector3(X0, Y0, -T * 0.5), Vector3(X1, Y1, T * 0.5))
		return m
	# the panel: a slab whose two faces the library surface cuts (CUT); its edges sit in the posts and rails
	m.use("stone_sandstone_red")
	m.box(Vector3(X0, Y0, -T * 0.5), Vector3(X1, Y1, T * 0.5), 0.0, false, false)
	return m

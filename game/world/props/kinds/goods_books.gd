## Bookseller's table at the shop door (P2-767, door goods by trade: game/world/kits/door_goods.gd; the book fronts of
## Nai Sarak and the market's bookshops, owner photos 03 and 04 and the dated area board): a low teak table 1.2 by 0.6 m
## and 0.6 m high on the shop's step, its top crowded with piles of exam guides and novels (each pile a little off
## square, covers in the faded reds, blues and yellows of Indian paperbacks, cream page edges), two books standing
## open on a stand at the front, and a bundle of new stock tied with jute string on the step beside it. Faces the road
## (-Z): the bookseller stands behind it.
## Wear recipe: the table's top worn pale at its front edge by hands, its legs kicked dark at the foot (contact); the
## covers sun faded on the top book of each pile (lighter tone), the bundle's string fraying.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [20.0, 60.0, 140.0]
const SHADOW := [true, true, false]
const OPTS := {
	"wood_plank": {"tone": Color("#6a4a30"), "tone2": Color("#3a2817"), "piece": [1.2, 0.15], "wear": 0.85, "contact": 1, "age": [3.0, 0.3, 0.5, 0.8], "marks": [0.25, 0.0, 0.6, 0.0]},
	"plastic_moulded": {"wear": 0.5, "contact": 0},
	"metal_painted": {"wear": 0.5, "contact": 0, "age": [4.0, 0.2, 0.4, 0.5]},
}
const COLLISION := {"shape": "box", "size": [1.5, 0.75, 0.62], "centre": [0.0, 0.375, 0.0]}
const HX := 0.6
const HZ := 0.3
const TOP := 0.6
const COVERS := [Color("#9a2a22"), Color("#24497a"), Color("#c9a23a"), Color("#3c6b45"), Color("#7a2f5a"), Color("#d9d2c0"), Color("#b5562a")]
const PAGES := Color("#e6dcc4")


static func build(lod: int) -> PM:
	var m := PM.new()
	# the table and the bundle beside it centred on the pivot (the table's middle 0.15 m to the left of it)
	m.push(Transform3D(Basis.IDENTITY, Vector3(-0.15, 0.0, 0.0)))
	_draw(m, lod)
	m.pop()
	return m


## The pseudo random draw of book `i` (0..1): sizes, turns and covers of the piles.
static func _h(i: int) -> float:
	return fposmod(sin(float(i) * 12.9898 + 7.3) * 43758.5453, 1.0)


static func _draw(m: PM, lod: int) -> PM:
	var e := 0.006 if lod == 0 else 0.0
	m.use("wood_plank")
	m.box(Vector3(-HX, TOP - 0.035, -HZ), Vector3(HX, TOP, HZ), e)
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			m.box(Vector3(sx * (HX - 0.04) - 0.025, 0.0, sz * (HZ - 0.04) - 0.025), Vector3(sx * (HX - 0.04) + 0.025, TOP - 0.035, sz * (HZ - 0.04) + 0.025), 0.0)
	if lod < 2:
		# the apron rail under the top's front and a stretcher low between the legs at each end
		m.box(Vector3(-HX + 0.03, TOP - 0.11, -HZ + 0.02), Vector3(HX - 0.03, TOP - 0.042, -HZ + 0.045), 0.0)
		for sx: float in [-1.0, 1.0]:
			m.box(Vector3(sx * (HX - 0.04) - 0.015, 0.12, -HZ + 0.04), Vector3(sx * (HX - 0.04) + 0.015, 0.16, HZ - 0.04), 0.0)
	# the piles: 4 across, 2 deep, 3 to 6 books each (LOD 1 one block a pile, LOD 2 one block the lot)
	if lod == 2:
		m.use("plastic_moulded", COVERS[1])
		m.box(Vector3(-HX + 0.05, TOP, -HZ + 0.05), Vector3(HX - 0.05, TOP + 0.16, HZ - 0.08), 0.0)
		return m
	var n := 0
	for row in 2:
		for col in 4:
			var cx := -HX + 0.16 + col * 0.29 + (_h(n * 7 + 1) - 0.5) * 0.03
			var cz := -0.13 + row * 0.24
			var books := 3 + int(_h(n * 7 + 2) * 4.0)
			var y := TOP
			if lod == 1:
				var hgt := books * 0.028
				m.use("plastic_moulded", COVERS[n % COVERS.size()])
				m.box(Vector3(cx - 0.1, y, cz - 0.075), Vector3(cx + 0.1, y + hgt, cz + 0.075), 0.0)
				n += 1
				continue
			for k in books:
				var i := n * 11 + k
				var w := 0.18 + _h(i) * 0.05
				var d := 0.13 + _h(i + 3) * 0.04
				var th := 0.018 + _h(i + 5) * 0.022
				var a := (_h(i + 9) - 0.5) * 0.25
				m.push(Transform3D(Basis(Vector3.UP, a), Vector3(cx + (_h(i + 4) - 0.5) * 0.02, y, cz)))
				# the cover boards top and bottom, the page block between them set in at the fore edge
				var c: Color = COVERS[(n + k * 3) % COVERS.size()]
				if k == books - 1:
					c = c.lerp(Color("#e8e0cc"), 0.25)
				m.use("plastic_moulded", c)
				if th > 0.026:
					# boards 5 mm, the page block set in 5 mm between them (open top and bottom: the boards close it)
					m.box(Vector3(-w * 0.5, 0.0, -d * 0.5), Vector3(w * 0.5, 0.005, d * 0.5), 0.0, false, true)
					m.box(Vector3(-w * 0.5, th - 0.005, -d * 0.5), Vector3(w * 0.5, th, d * 0.5), 0.0, false, true)
					m.use("plastic_moulded", PAGES)
					m.box(Vector3(-w * 0.5 + 0.005, 0.005, -d * 0.5 + 0.005), Vector3(w * 0.5 - 0.005, th - 0.005, d * 0.5 - 0.005), 0.0, false, false)
				else:
					m.box(Vector3(-w * 0.5, 0.0, -d * 0.5), Vector3(w * 0.5, th, d * 0.5), 0.0, false, true)
				m.pop()
				y += th
			n += 1
	if lod == 0:
		# two books open on a small wire stand at the front corner
		m.use("metal_painted", Color("#2a2a2a"))
		m.tube(PackedVector3Array([Vector3(0.38, TOP, -HZ + 0.06), Vector3(0.38, TOP + 0.12, -HZ + 0.1)]), 0.004, 4, false)
		for k in 2:
			m.use("plastic_moulded", COVERS[(k * 4 + 2) % COVERS.size()])
			var x0 := 0.26 + k * 0.13
			m.push(Transform3D(Basis(Vector3.RIGHT, 0.35), Vector3(x0, TOP + 0.01, -HZ + 0.06)))
			m.box(Vector3(0.0, 0.0, 0.0), Vector3(0.12, 0.17, 0.008), 0.0)
			m.pop()
	# the tied bundle on the step beside the table (+X end)
	m.use("plastic_moulded", Color("#d8cfb8"))
	m.box(Vector3(HX + 0.04, 0.0, -0.12), Vector3(HX + 0.3, 0.22, 0.12), 0.0)
	if lod == 0:
		m.use("plastic_moulded", Color("#8a7048"))
		m.box(Vector3(HX + 0.165, 0.0, -0.125), Vector3(HX + 0.175, 0.226, 0.125), 0.0)
		m.box(Vector3(HX + 0.035, 0.0, -0.005), Vector3(HX + 0.305, 0.232, 0.005), 0.0)
	return m

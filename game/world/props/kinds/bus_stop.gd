## Bus stop shelter, DTC (P2-156, plan PD-01 no. 28; "Bus Shelter - National Stadium - Mathura Road", Wikimedia
## Commons, 2014-05-13, for its shape only, with the colours of the current green and grey DTC shelters): a cantilever
## shelter 6.2 m long on a concrete platform 0.15 m high. Four square steel posts at the back carry curved ribs and a
## curved roof sheet that leans out over the kerb to 1.1 m in front, a gutter along its lip and the name board on it
## (बस स्टॉप चाँदनी चौक, BUS STOP CHANDNI CHOWK); a back rail; a galvanised steel bench 4 m long on its brackets; an ad
## box at each end on legs (a wedding sale, a coaching centre) and the route list on the middle post. The faces are
## tools/assets/prop_faces_street.mjs. Faces the road (-Z).
## Wear recipe: the green paint chalky, chipped at the posts' feet (kick band 0.3 m) and rubbed where people lean (hand
## band 1.1 m), rust runs from the roof's lip and the rib joints, grime and splash to 0.4 m on the posts and the ad boxes,
## the bench rubbed bright on its seat and dusty under it, the platform stained and chipped at its edge.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PP := preload("res://world/props/prop_parts.gd")
const SOURCE := "code_model"
const LOD_M := [50.0, 150.0, 380.0]
const SHADOW := [true, true, false]
const OPTS := {
	"concrete_precast": {"piece": [1.2, 0.6], "wear": 0.8, "contact": 1, "age": [3.0, 0.3, 0.5, 0.75]},
	"metal_painted": {"wear": 0.42, "contact": 1, "age": [6.0, 0.4, 0.6, 0.6], "marks": [0.45, 0.0, 1.1, 0.0]},
	"metal_galvanised": {"wear": 0.6, "contact": 1, "age": [4.0, 0.3, 0.3, 0.6], "marks": [0.0, 0.0, 0.62, 0.0]},
	"print_sign": {"wear": 0.6, "fade": 0.45, "sheen": 0.6, "tone2": Color("#88867f")},
}
const COLLISION := {"shape": "box", "size": [6.4, 2.9, 2.3], "centre": [0.0, 1.45, 0.0]}
const IMAGES := {"print_sign": "bus_stop_face.png"}
const HX := 3.1
const PZ := 0.85
const PH := 0.15
const POSTS := [-2.8, -0.95, 0.95, 2.8]
const GREEN := Color("#2a6247")
const GREY := Color("#8a8f8c")
## The roof's curve (y, z) from the back to the lip, along its rib.
const ARC := [Vector2(2.86, 0.98), Vector2(2.9, 0.6), Vector2(2.89, 0.2), Vector2(2.85, -0.2), Vector2(2.78, -0.55), Vector2(2.68, -0.85), Vector2(2.56, -1.1)]


static func build(lod: int) -> PM:
	var m := PM.new()
	m.use("concrete_precast")
	m.box(Vector3(-3.2, 0.0, -1.15), Vector3(3.2, PH, 1.15), 0.02 if lod < 2 else 0.0)
	m.use("metal_painted", GREEN)
	for x: float in POSTS:
		m.box(Vector3(x - 0.05, PH, PZ - 0.05), Vector3(x + 0.05, 2.9, PZ + 0.05), 0.006 if lod == 0 else 0.0)
		if lod < 2:
			# the rib: the post's top bent out under the roof
			var rib := PackedVector3Array()
			for p: Vector2 in ARC:
				rib.append(Vector3(x, p.x - 0.06, p.y))
			m.tube(rib if lod == 0 else PackedVector3Array([rib[0], rib[3], rib[6]]), 0.035, 5 if lod == 0 else 3, true)
	_roof(m, lod)
	if lod == 2:
		return m
	# the back rail between the posts
	m.use("metal_painted", GREEN)
	m.tube(PackedVector3Array([Vector3(-2.8, 1.0, PZ), Vector3(2.8, 1.0, PZ)]), 0.025, 6 if lod == 0 else 3, false)
	_bench(m, lod)
	_ads(m, lod)
	return m


## The roof sheet (top and underside, its edges), the gutter, the name board on the lip.
static func _roof(m: PM, lod: int) -> void:
	m.use("metal_painted", GREY)
	var arc := ARC if lod == 0 else [ARC[0], ARC[2], ARC[4], ARC[6]]
	if lod == 2:
		arc = [ARC[0], ARC[3], ARC[6]]
	var t := 0.03
	for k in arc.size() - 1:
		var a: Vector2 = arc[k]
		var b: Vector2 = arc[k + 1]
		var d := (b - a).normalized()
		var up := Vector3(0.0, d.x, -d.y).normalized()
		if up.y < 0.0:
			up = -up
		var pa := Vector3(0.0, a.x, a.y)
		var pb := Vector3(0.0, b.x, b.y)
		m.face([Vector3(-HX, 0, 0) + pa, Vector3(HX, 0, 0) + pa, Vector3(HX, 0, 0) + pb, Vector3(-HX, 0, 0) + pb], up)
		m.face([Vector3(-HX, 0, 0) + pa - up * t, Vector3(-HX, 0, 0) + pb - up * t, Vector3(HX, 0, 0) + pb - up * t, Vector3(HX, 0, 0) + pa - up * t], -up)
		for sx: float in [-1.0, 1.0]:
			m.face([Vector3(sx * HX, 0, 0) + pa, Vector3(sx * HX, 0, 0) + pb, Vector3(sx * HX, 0, 0) + pb - up * t, Vector3(sx * HX, 0, 0) + pa - up * t], Vector3(sx, 0, 0))
	if lod == 2:
		return
	# the gutter along the lip and the back edge
	var lip: Vector2 = ARC[ARC.size() - 1]
	m.use("metal_painted", GREEN)
	m.box(Vector3(-HX, lip.x - 0.1, lip.y - 0.06), Vector3(HX, lip.x + 0.02, lip.y + 0.02), 0.006 if lod == 0 else 0.0, true)
	m.box(Vector3(-HX, ARC[0].x - 0.08, ARC[0].y - 0.02), Vector3(HX, ARC[0].x + 0.02, ARC[0].y + 0.04), 0.006 if lod == 0 else 0.0, true)
	# the name board standing on the lip, on two brackets
	var y0: float = lip.x + 0.02
	m.box(Vector3(-1.14, y0, lip.y + 0.0), Vector3(1.14, y0 + 0.36, lip.y + 0.05), 0.006 if lod == 0 else 0.0, true)
	m.use("print_sign")
	var zf: float = lip.y - 0.004
	m.picture(Vector3(1.1, y0 + 0.02, zf), Vector3(-1.1, y0 + 0.02, zf), Vector3(-1.1, y0 + 0.342, zf), Vector3(1.1, y0 + 0.342, zf), Vector3.FORWARD, Rect2(0.0, 0.0, 1.0, 300.0 / 1024.0))


## The galvanised bench on three brackets from the posts: a seat of slats and a low back rail.
static func _bench(m: PM, lod: int) -> void:
	m.use("metal_galvanised")
	var x0 := -2.0
	var x1 := 2.0
	if lod == 0:
		for k in 4:
			var z := PZ - 0.5 + k * 0.095
			m.box(Vector3(x0, 0.43, z), Vector3(x1, 0.46, z + 0.08), 0.008)
		m.box(Vector3(x0, 0.62, PZ - 0.1), Vector3(x1, 0.72, PZ - 0.07), 0.008)
	else:
		m.box(Vector3(x0, 0.43, PZ - 0.5), Vector3(x1, 0.46, PZ - 0.12), 0.0)
	m.use("metal_painted", GREEN)
	for x: float in [-1.9, 0.0, 1.9]:
		# a leg and the bracket under the seat
		m.box(Vector3(x - 0.03, PH, PZ - 0.45), Vector3(x + 0.03, 0.43, PZ - 0.39), 0.004 if lod == 0 else 0.0)
		m.box(Vector3(x - 0.03, 0.39, PZ - 0.5), Vector3(x + 0.03, 0.43, PZ - 0.05), 0.004 if lod == 0 else 0.0)
		m.box(Vector3(x - 0.02, 0.43, PZ - 0.07), Vector3(x + 0.02, 0.74, PZ - 0.04), 0.0)


## The ad boxes at the ends (on two legs each, the ad on the outside face) and the route list on the middle post.
static func _ads(m: PM, lod: int) -> void:
	var e := 0.008 if lod == 0 else 0.0
	# [x of the box, its outward side, width (along z), height, bottom, uv]
	var boxes := [[-3.02, -1.0, 1.4, 1.07, 0.75, Rect2(1100.0 / 2048.0, 300.0 / 1024.0, 948.0 / 2048.0, 724.0 / 1024.0)],
		[3.02, 1.0, 1.0, 1.256, 0.6, Rect2(0.0, 300.0 / 1024.0, 576.0 / 2048.0, 724.0 / 1024.0)]]
	for b: Array in boxes:
		var x: float = b[0]
		var sx: float = b[1]
		var w: float = b[2]
		var h: float = b[3]
		var y0: float = b[4]
		var zc := 0.05
		m.use("metal_painted", GREEN)
		m.box(Vector3(x - 0.07, y0, zc - w * 0.5 - 0.05), Vector3(x + 0.07, y0 + h + 0.1, zc + w * 0.5 + 0.05), e, true)
		for z: float in [zc - w * 0.5 + 0.05, zc + w * 0.5 - 0.05]:
			m.box(Vector3(x - 0.03, PH, z - 0.03), Vector3(x + 0.03, y0, z + 0.03), e)
		m.use("print_sign")
		var xf := x + sx * 0.074
		# the reader faces -sx: their left is -Z when looking towards +X (sx -1 side), +Z on the +X side
		var zl := zc - w * 0.5 if sx < 0.0 else zc + w * 0.5
		var zr := zc + w * 0.5 if sx < 0.0 else zc - w * 0.5
		m.picture(Vector3(xf, y0 + 0.05, zl), Vector3(xf, y0 + 0.05, zr), Vector3(xf, y0 + 0.05 + h, zr), Vector3(xf, y0 + 0.05 + h, zl), Vector3(sx, 0, 0), b[5])
		# the same ad on its inside face, read from under the shelter
		var xi := x - sx * 0.074
		m.picture(Vector3(xi, y0 + 0.05, zr), Vector3(xi, y0 + 0.05, zl), Vector3(xi, y0 + 0.05 + h, zl), Vector3(xi, y0 + 0.05 + h, zr), Vector3(-sx, 0, 0), b[5])
	# the route list on the front of the post at -0.95
	m.use("metal_painted", GREEN)
	var px := -0.95
	m.box(Vector3(px - 0.34, 1.05, PZ - 0.08), Vector3(px + 0.34, 1.95, PZ - 0.05), e, true)
	m.use("print_sign")
	var zf := PZ - 0.084
	m.picture(Vector3(px + 0.3, 1.09, zf), Vector3(px - 0.3, 1.09, zf), Vector3(px - 0.3, 1.92, zf), Vector3(px + 0.3, 1.92, zf), Vector3.FORWARD, Rect2(576.0 / 2048.0, 300.0 / 1024.0, 524.0 / 2048.0, 724.0 / 1024.0))

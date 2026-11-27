## The Sunehri Masjid of the Chandni Chowk (1721, Roshan-ud-Daula's golden mosque; P2-624), the small mosque beside
## Gurdwara Sis Ganj Sahib, built on the footprint of the map (OSM way/265824671) as the Chowk sees it. Its stand-in
## massing was a flat khaki block at the near right of the first sight of Sis Ganj Sahib (p2371_domes_c7). The mosque
## stands over a row of shops: at the street the shop bays with their rolled shutters and boards and the stair door in
## the middle; over a stone chhajja the prayer hall's front of three pointed arches in cream render with red sandstone
## frames; a red band and a parapet with kanguras; slender corner guldastas; on the roof the three gilded domes that
## give it its name. The sides that face no street are plain party walls.
## A place of worship (respect rule, GAME.md): built with care, nothing on it mocks or breaks; worship flag in the file.
## A stand-in in the signed stylised look.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")

## The shop storey's washed red sandstone, the hall's cream render, the trims, the band and the gilded domes.
const SAND := Color("#b97a5c")
const CREAM := Color("#e4d2b6")
const TRIM := Color("#f1e8da")
const RED := Color("#94452f")
const GOLD := Color("#c9a24a")
const ROOF := Color("#b9a68c")
const SHUTTER := Color("#7b7770")
## The boards over the shops (no lettering at this distance): a few bazaar colours, picked by bay.
const BOARDS := [Color("#a8322a"), Color("#1f5f9a"), Color("#d2a024"), Color("#2f7a4a"), Color("#f1ece2")]
## Heights over the foot (m): the shop storey, the chhajja over it, the hall's arches, the band, the roof, the parapet.
const SHOP_H := 4.2
const CHHAJJA_Y := 4.5
const ARCH_Y := 5.4
const BAND_Y := 9.2
const ROOF_Y := 10.0
const PARAPET_Y := 10.8
## The shop bays (m wide), the hall's three arches (width, spring, rise).
const BAY_M := 3.2
const ARCH_W := 2.6
const ARCH_SPRING := 2.2
const ARCH_RISE := 1.1
## The three domes: back from the front (m; round 1 stood them 5.5 m back and the parapet hid them from the Chowk),
## the side ones' share of the front's half length, radii and heights, the drum they stand on.
const DOME_BACK := 3.4
const DOME_SIDE := 0.58
const DOME_R := [1.5, 1.85, 1.5]
const DOME_H := [2.5, 3.0, 2.5]
const DRUM_H := 1.5


static func build(m: KitMesh, kit: Dictionary, _lm: Dictionary, lod: int) -> Dictionary:
	var ring := _ring(kit)
	m.use("sunehri_masjid")
	if ring.size() < 3:
		return {"heightM": 0.0, "heightPart": "no footprint"}
	m.soft = false
	m.prism(ring, -0.3, SHOP_H, SAND, Color(0, 0, 0, 0), false)
	m.prism(ring, SHOP_H, ROOF_Y, CREAM, ROOF, false)
	_colliders(m, ring)
	var front := _front(kit, ring)
	var top := PARAPET_Y
	if not front.is_empty():
		_push_front(m, front)
		_face(m, float(front.len), lod)
		top = maxf(top, _domes(m, float(front.len), lod))
		m.pop()
	m.use("sunehri_masjid")
	return {"heightM": top, "heightPart": "the finial over the middle gilded dome"}


## The front: the shops at the street, the chhajja, the hall's three arches, the band, the parapet and the guldastas.
static func _face(m: KitMesh, len: float, lod: int) -> void:
	var hl := len * 0.5
	# the shop bays, the stair door in the middle one
	var bays := maxi(3, int(len / BAY_M))
	if bays % 2 == 0:
		bays -= 1
	var bw := len / bays
	for i in bays:
		var x := -hl + (i + 0.5) * bw
		var w := bw - 0.5
		if i == bays >> 1:
			_door(m, x, minf(1.8, w), lod)
			continue
		# the shop's dark inside in the plain surface (round 1: in the lamp-lit niche surface the shops read as flat lit
		# boards at night)
		m.quad(Vector3(x - w * 0.5, 0.15, 0.02), Vector3(x + w * 0.5, 0.15, 0.02), Vector3(x + w * 0.5, 2.9, 0.02), Vector3(x - w * 0.5, 2.9, 0.02), Parts.SHADOW.darkened(0.2))
		if lod <= 1:
			# the shutter rolled up in its box, the board over it
			m.box(Vector3(x, 3.1, 0.14), Vector3(w, 0.4, 0.28), SHUTTER, 0.0, false, false)
			var board: Color = BOARDS[int(_h(x * 0.37 + len) * BOARDS.size()) % BOARDS.size()]
			m.box(Vector3(x, 3.68, 0.06), Vector3(w + 0.2, 0.62, 0.12), board, 0.0, false, false)
			if lod == 0:
				# the shutter's slats as two shades, the board's edge
				m.quad(Vector3(x - w * 0.5, 2.9, 0.022), Vector3(x + w * 0.5, 2.9, 0.022), Vector3(x + w * 0.5, 2.95, 0.022), Vector3(x - w * 0.5, 2.95, 0.022), SHUTTER.darkened(0.3))
				m.box(Vector3(x, 3.36, 0.13), Vector3(w + 0.24, 0.06, 0.16), board.darkened(0.35), 0.0, false, false)
	# the stone chhajja over the shops, the hall's sill
	_chhajja(m, -hl, hl, CHHAJJA_Y, 0.8, TRIM.darkened(0.1), lod)
	# the prayer hall's three arches: a red sandstone frame round a deep shaded field, a white bead at level 0
	for k in 3:
		var x := (k - 1) * len * 0.29
		if lod >= 2:
			m.use("sunehri_masjid", "niche")
			m.quad(Vector3(x - ARCH_W * 0.5, ARCH_Y, 0.02), Vector3(x + ARCH_W * 0.5, ARCH_Y, 0.02), Vector3(x + ARCH_W * 0.5, ARCH_Y + ARCH_SPRING + ARCH_RISE * 0.6, 0.02), Vector3(x - ARCH_W * 0.5, ARCH_Y + ARCH_SPRING + ARCH_RISE * 0.6, 0.02), Parts.SHADOW)
			m.use("sunehri_masjid")
			continue
		m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(x, ARCH_Y, 0.0)))
		Parts.blind_arch(m, 0.0, 0.0, ARCH_W, ARCH_SPRING, ARCH_RISE, lod, RED, Parts.SHADOW, 0.1, "niche")
		m.pop()
		if lod == 0:
			# the cusped sill and the small blind niches either side of each arch
			m.box(Vector3(x, ARCH_Y - 0.08, 0.12), Vector3(ARCH_W + 0.5, 0.14, 0.24), TRIM, 0.0, false, false)
			for side: float in [-1.0, 1.0]:
				m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(x + side * (ARCH_W * 0.5 + 0.75), ARCH_Y + 0.6, 0.0)))
				Parts.blind_arch(m, 0.0, 0.0, 0.6, 1.4, 0.35, lod, TRIM, CREAM.darkened(0.12), 0.05)
				m.pop()
	# the red band under the roof, the eave, the parapet with its kanguras
	m.quad(Vector3(-hl, BAND_Y, 0.03), Vector3(hl, BAND_Y, 0.03), Vector3(hl, ROOF_Y, 0.03), Vector3(-hl, ROOF_Y, 0.03), RED)
	_chhajja(m, -hl, hl, ROOF_Y, 0.5, TRIM.darkened(0.06), lod)
	m.box(Vector3(0.0, (ROOF_Y + PARAPET_Y) * 0.5, -0.12), Vector3(len, PARAPET_Y - ROOF_Y, 0.24), CREAM, 0.0, false, false)
	if lod <= 1:
		Parts.merlons(m, Vector3(-hl + 0.2, PARAPET_Y, -0.12), Vector3(hl - 0.2, PARAPET_Y, -0.12), Vector3(0, 0, 1), 0.5, 0.45, 0.2, lod, TRIM)
	# the guldastas at the front's corners: slender turrets with a small gilded cap
	for side: float in [-1.0, 1.0]:
		var c := Vector3(side * (hl - 0.3), 0.0, -0.3)
		m.cyl(c + Vector3(0, SHOP_H, 0), 0.32, PARAPET_Y + 1.2 - SHOP_H, Parts.seg(lod, 10), TRIM, 0.85)
		m.use("sunehri_masjid_domes", "metal")
		Parts.onion_dome(m, c + Vector3(0, PARAPET_Y + 1.2, 0), 0.34, 0.7, maxi(lod, 2), GOLD, GOLD)
		m.use("sunehri_masjid")


## The stair door to the mosque in the middle shop bay: a pointed arch in red sandstone, the shaded stair inside.
static func _door(m: KitMesh, x: float, w: float, lod: int) -> void:
	if lod >= 2:
		m.use("sunehri_masjid", "niche")
		m.quad(Vector3(x - w * 0.5, 0.15, 0.02), Vector3(x + w * 0.5, 0.15, 0.02), Vector3(x + w * 0.5, 3.4, 0.02), Vector3(x - w * 0.5, 3.4, 0.02), Parts.SHADOW)
		m.use("sunehri_masjid")
		return
	m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(x, 0.15, 0.0)))
	Parts.blind_arch(m, 0.0, 0.0, w, 2.5, 0.8, lod, RED.darkened(0.1), Parts.SHADOW, 0.1, "niche")
	m.pop()
	if lod == 0:
		# two steps up to the door
		for t in 2:
			m.box(Vector3(x, 0.08 + 0.15 * t - 0.4, 0.55 - 0.3 * t), Vector3(w + 0.6 - 0.3 * t, 0.96, 0.3), TRIM.darkened(0.15 + 0.04 * t), 0.0, false, false)


## The three gilded domes on their drums over the prayer hall, DOME_BACK behind the front: the top of the middle one's
## finial (m over the foot).
static func _domes(m: KitMesh, len: float, lod: int) -> float:
	var top := 0.0
	for k in 3:
		var c := Vector3((k - 1) * len * 0.5 * DOME_SIDE, ROOF_Y, -DOME_BACK)
		var r: float = DOME_R[k]
		var h: float = DOME_H[k]
		m.use("sunehri_masjid")
		m.cyl(c, r * 0.9, DRUM_H, Parts.seg(lod, 16), CREAM.lightened(0.05), 1.0, false)
		if lod <= 1:
			m.cyl(c + Vector3(0, DRUM_H - 0.12, 0), r * 0.98, 0.12, Parts.seg(lod, 16), TRIM, 1.0, true)
		m.use("sunehri_masjid_domes", "metal")
		Parts.onion_dome(m, c + Vector3(0, DRUM_H, 0), r, h, lod, GOLD, GOLD)
		top = maxf(top, ROOF_Y + DRUM_H + h + maxf(0.6, r * 0.32) * 2.6 * 0.9)
	m.use("sunehri_masjid")
	return top


## A sloped stone eave along the front from x0 to x1 at `y`, `out` m deep, with brackets at full detail.
static func _chhajja(m: KitMesh, x0: float, x1: float, y: float, out: float, col: Color, lod: int) -> void:
	m.quad(Vector3(x0, y + 0.22, 0.02), Vector3(x0, y - 0.08, out), Vector3(x1, y - 0.08, out), Vector3(x1, y + 0.22, 0.02), col)
	m.quad(Vector3(x0, y - 0.2, out), Vector3(x1, y - 0.2, out), Vector3(x1, y - 0.08, out), Vector3(x0, y - 0.08, out), col.darkened(0.15))
	m.quad(Vector3(x1, y - 0.2, out), Vector3(x0, y - 0.2, out), Vector3(x0, y - 0.2, 0.02), Vector3(x1, y - 0.2, 0.02), col.darkened(0.3))
	if lod == 0:
		var nb := maxi(1, int((x1 - x0) / BAY_M))
		for i in nb:
			var x := x0 + (i + 0.5) * (x1 - x0) / nb
			m.box(Vector3(x, y - 0.42, out * 0.45), Vector3(0.16, 0.36, out * 0.85), col.darkened(0.08), 0.0, false, false)


## The front side: the side of 4 m or more whose outward normal lies nearest the kit's front bearing (compass degrees;
## x east, z south: a bearing b points along (sin b, -cos b)). {} when no side is long enough.
static func _front(kit: Dictionary, ring: PackedVector2Array) -> Dictionary:
	var deg := float((kit.masjid as Dictionary).get("frontDeg", 0.0)) if kit.get("masjid") is Dictionary else 0.0
	var want := Vector2(sin(deg_to_rad(deg)), -cos(deg_to_rad(deg)))
	var best := {}
	var best_dot := -2.0
	for k in ring.size():
		var a := ring[k]
		var b := ring[(k + 1) % ring.size()]
		if a.distance_to(b) < 4.0:
			continue
		var d := (b - a).normalized()
		var n := Vector2(d.y, -d.x)
		if Geometry2D.is_point_in_polygon((a + b) * 0.5 + n * 0.4, ring):
			n = -n
		var dot := n.dot(want)
		if dot > best_dot:
			best_dot = dot
			best = {"a": a, "b": b, "n": n, "len": a.distance_to(b)}
	return best


## The frame of the front: +z out of the wall, +x along it from left to right seen from the street, y up.
static func _push_front(m: KitMesh, f: Dictionary) -> void:
	var n: Vector2 = f.n
	var mid: Vector2 = (f.a + f.b) * 0.5
	m.push(Transform3D(Basis(Vector3.UP, atan2(n.x, n.y)), Vector3(mid.x, 0.0, mid.y)))


static func _ring(kit: Dictionary) -> PackedVector2Array:
	var src: Array = []
	if kit.get("body") is Array and (kit.body as Array).size() > 0 and kit.body[0] is Array:
		src = kit.body[0]
	elif kit.get("footprint") is Array:
		src = kit.footprint
	var out := PackedVector2Array()
	for p in src:
		out.append(Vector2(float(p[0]), float(p[1])))
	if out.size() > 1 and out[0].is_equal_approx(out[out.size() - 1]):
		out.remove_at(out.size() - 1)
	return out


static func _colliders(m: KitMesh, ring: PackedVector2Array) -> void:
	if not m.collide:
		return
	var pieces := Geometry2D.decompose_polygon_in_convex(ring)
	if pieces.is_empty():
		pieces = [ring]
	for piece: PackedVector2Array in pieces:
		var pts := PackedVector3Array()
		for q in piece:
			pts.append(m.xf * Vector3(q.x, -0.3, q.y))
			pts.append(m.xf * Vector3(q.x, PARAPET_Y, q.y))
		m.colliders.append({"kind": "hull", "points": pts})


static func _h(x: float) -> float:
	return fposmod(sin(x * 12.9898) * 43758.5453, 1.0)

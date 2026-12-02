## The Digambar Jain Lal Mandir at the Chandni Chowk end of Netaji Subhash Marg (P2-275, golden street plot M6): the
## red temple on its raised plinth, built on the footprint of the map. Owner's Street View frame 02 (October 2025) and
## the satellite (red roofs over the whole footprint): red-painted walls on a darker plinth, two storeys with a
## chhajja (a stone eave) between them, cusped arches on the ground storey and jharokha windows over them on every
## side that faces a street, the entrance gate on the side nearest the street (the Chowk), a parapet with small
## kanguras and corner chhatris, and the red shikhara spires with their amalaka and kalash over the sanctum, with the
## five-coloured Jain flag. The sides that face no street are plain party walls with the plinth and the bands.
## A place of worship (respect rule, GAME.md): built with care, nothing on it mocks or breaks; worship flag in the file.
## A stand-in in the signed stylised look until a model arrives.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const Fill := preload("res://world/landmarks/parts_fill.gd")
const Roof := preload("res://world/landmarks/recipes/jain_temple_roof.gd")
const StringLights := preload("res://world/landmarks/string_lights.gd")

## The painted red of the walls, the plinth and the trim (sRGB; Street View 02: a brighter red than the fort's stone).
const WALL := Color("#a8432c")
const PLINTH := Color("#76301f")
const TRIM := Color("#c8664a")
const LINE := Color("#dcc8a8")
## The doors (P2-298): dark varnished wood, brass studs and hasp; the jali screens in the cream of the arch lines.
## (round 2: "the doors read as deep black") a lighter, oiled teak
const WOOD := Color("#5c3b26")
const BRASS := Color("#b08a3e")
## How far a wear blob stands off its face (m): over the layer step (game/world/kits/layers.gd), so it never fights.
const BLOB_Z := 0.006
## Heights over the foot (m): the plinth, the chhajja over the ground storey, the parapet's foot and top.
const PLINTH_H := 1.2
const EAVE_Y := 5.4
const ROOF_Y := 9.6
const PARAPET_Y := 10.6
## (P2-773) The temple proper: this deep behind its entrance side (m); a plan deeper by WING_MIN_M or more keeps the rest
## as a one storey wing, its terrace at WING_ROOF_Y (the trim band over it) and its parapet to WING_PARAPET_Y.
const MAIN_DEPTH_M := 20.0
const WING_MIN_M := 6.0
const WING_ROOF_Y := 5.0
const WING_PARAPET_Y := 6.2
## A side faces a street when the street lies within this many metres of it.
const STREET_M := 45.0
## The chamfer cut off every corner of the massing at the near level (m).
const CHAMFER_M := 0.08
## (P2-433 round 2, the critic on round 1: "dusk and night the roof is a dark maroon square ... nothing on it is lit")
## The spires' night wash from the floods at their feet on the terrace (jain_temple_roof_fittings.gd): level 0's stone
## (lib_surface `flood`, strongest low and falling off up the spire) and the far levels' (landmark_haze.gdshader).
## (P2-675, "a flat orange glow" beside the 2023-09-22 night photos) the wash on the spires' red paint (`tint`, lib_surface
## `flood_tint`): the photos' red (hue 4); the albedo (hue 11) under the default amber drew orange, its red clipped.
const SPIRE_FLOOD := {"matte": 0.72, "far": 0.5, "fit": 1.0, "tint": [1.0, 0.4, 0.48]}
## Jain flag: red, yellow, white, green and blue bands.
const FLAG := [Color("#c8262b"), Color("#f2c230"), Color("#f2f0ea"), Color("#2f8a3a"), Color("#1f4fa0")]


static func build(m: KitMesh, kit: Dictionary, lm: Dictionary, lod: int) -> Dictionary:
	var whole := _ring(kit)
	m.use("temple")
	if whole.size() < 3:
		return {"heightM": 0.0, "heightPart": "no footprint"}
	var all_sides := _sides(kit, whole)
	# the entrance: the street side nearest a street, at its middle
	var entry_k := -1
	for k in all_sides.size():
		var sm := float(all_sides[k].street)
		if sm >= 0.0 and sm <= STREET_M and (entry_k < 0 or sm < float(all_sides[entry_k].street)):
			entry_k = k
	# (P2-773, punch rows 11, 17, 20, 27: "a long red arcaded block, the spires behind it") the temple proper, two storeys
	# with its arcade and the spires, stands MAIN_DEPTH_M deep behind the entrance side; the rest of the plan is a one
	# storey wing (the compound's service rooms) that the court and the road see over to the spires (Street View 02)
	var split := _split(whole, all_sides[entry_k] if entry_k >= 0 else {})
	var ring: PackedVector2Array = split.main
	var wing: PackedVector2Array = split.wing
	var sides := _sides_of(ring, all_sides)
	var entry := -1
	for k in sides.size():
		if entry_k >= 0 and (sides[k].a as Vector2).distance_to(all_sides[entry_k].a) < 0.5 and (sides[k].b as Vector2).distance_to(all_sides[entry_k].b) < 0.5:
			entry = k
	var roof := WALL.darkened(0.25)
	# (P2-433) the roof is a terrace inside a parapet with its fittings (jain_temple_roof.gd), never a slab capped at the
	# parapet's top: the trim band caps the terrace, the parapet and its pedestals stand on it
	if lod >= 3:
		m.prism(ring, -0.3, PARAPET_Y, WALL, roof, false)
		if wing.size() >= 3:
			m.prism(wing, -0.3, WING_PARAPET_Y, WALL, roof, false)
	elif lod >= 1:
		for r: PackedVector2Array in [ring, wing]:
			if r.size() < 3:
				continue
			var top_y := ROOF_Y if r == ring else WING_ROOF_Y
			m.prism(r, -0.3, PLINTH_H, PLINTH, Color(0, 0, 0, 0), false)
			m.prism(r, PLINTH_H, minf(EAVE_Y, top_y), WALL, Color(0, 0, 0, 0), false)
			if top_y > EAVE_Y:
				m.prism(r, EAVE_Y, top_y, WALL, Color(0, 0, 0, 0), false)
			m.prism(r, top_y, top_y + 0.35, TRIM, Roof.TERRACE, false)
	else:
		# up close every long edge is softened (P2-275, no razor edges): the corners cut by a chamfer, the plinth a hand
		# proud of the walls with a bevelled top, the parapet's top bevelled; boxes (brackets, sills, the portal) chamfered
		m.soft = true
		for r: PackedVector2Array in [ring, wing]:
			if r.size() < 3:
				continue
			var top_y := ROOF_Y if r == ring else WING_ROOF_Y
			var cr := _chamfer(r, CHAMFER_M)
			var pr := Geometry2D.offset_polygon(r, 0.12)
			_soft_prism(m, _chamfer(pr[0] if pr.size() == 1 else r, CHAMFER_M), -0.3, PLINTH_H, PLINTH, PLINTH.lightened(0.08), 0.05)
			m.prism(cr, PLINTH_H, PLINTH_H + 0.18, TRIM, Color(0, 0, 0, 0), false)
			m.prism(cr, PLINTH_H + 0.18, minf(EAVE_Y, top_y), WALL, Color(0, 0, 0, 0), false)
			if top_y > EAVE_Y:
				m.prism(cr, EAVE_Y, top_y, WALL, Color(0, 0, 0, 0), false)
			m.prism(cr, top_y, top_y + 0.35, TRIM, Roof.TERRACE, false)
	_colliders(m, ring, PARAPET_Y)
	if wing.size() >= 3:
		_colliders(m, wing, WING_PARAPET_Y)
	var wing_sides := _sides_of(wing, all_sides) if wing.size() >= 3 else []
	if lod <= 1:
		for k in sides.size():
			var s: Dictionary = sides[k]
			_side(m, s, lod, float(s.street) >= 0.0 and float(s.street) <= STREET_M, k == entry)
		for s: Dictionary in wing_sides:
			if float(s.street) >= 0.0 and float(s.street) <= STREET_M:
				_wing_side(m, s, lod)
	# the shikharas over the sanctum (Street View 02): two tall spires side by side along the road front and a smaller
	# one before them, so the road, the crossing and the Chowk mouth each see three separate spires
	var spires := _spire_spots(ring, sides, entry, _front_dir(lm))
	# the terrace, the parapet, its wear and the roof fittings with their lamps; the corner chhatris on their pedestals
	var lamps := []
	if lod <= 2:
		var roof_r := Roof.build(m, ring, _chamfer(ring, CHAMFER_M) if lod == 0 else ring, ROOF_Y + 0.35, PARAPET_Y, WALL, TRIM, lod, spires, sides[entry] if entry >= 0 else {}, sides)
		lamps = roof_r.lamps
		if wing.size() >= 3:
			# the wing's own terrace and parapet (its stair room and tanks; no chhatris, no spires)
			var wing_r := Roof.build(m, wing, _chamfer(wing, CHAMFER_M) if lod == 0 else wing, WING_ROOF_Y + 0.35, WING_PARAPET_Y, WALL, TRIM, lod, [], {}, wing_sides)
			lamps.append_array(wing_r.lamps)
		m.use("temple")
		for c: Vector2 in roof_r.corners:
			Parts.chhatri(m, Vector3(c.x, PARAPET_Y, c.y), 1.3, 3.4, maxi(lod, 1), WALL, TRIM, 4, false)
	var top := PARAPET_Y
	# (P2-433 round 2) the spires in a part of their own: the floods on the terrace wash them at night (SPIRE_FLOOD)
	m.use("shikhara")
	for sp: Dictionary in spires:
		var at: Vector2 = sp.c
		var h: float = sp.h
		var w: float = sp.w
		# the spire's own plinth (the mandapa roof it rises from)
		m.prism(_square(at, w * 0.62), ROOF_Y, ROOF_Y + 1.4, TRIM.darkened(0.05), WALL.darkened(0.1))
		Parts.shikhara(m, Vector3(at.x, ROOF_Y + 1.4, at.y), w, h, lod, WALL)
		# (P2-675, night photos 2023-09-22: warm white chains along every ledge and up the ribs) its string lights
		if lod == 0:
			StringLights.shikhara(m, Vector3(at.x, ROOF_Y + 1.4, at.y), w, h)
		top = maxf(top, ROOF_Y + 1.4 + h)
		if bool(sp.get("flag", false)) and lod <= 1:
			_flag(m, Vector3(at.x, ROOF_Y + 1.4 + h * 0.9, at.y), 3.2, 1.6)
	m.use("temple")
	var out := {"heightM": top, "heightPart": "the kalash of the tallest shikhara", "flood": {"shikhara": SPIRE_FLOOD}}
	if not lamps.is_empty():
		out["lamps"] = {"roof_lamp": lamps}
	return out


## The unit vector the landmark's front faces in its frame (x east, z south) from its compass yaw; zero without one.
## The spires as build() places them, [{c, w, h, flag}] in the landmark's frame (P2-675: the beacons placed theirs from
## the whole plan without the front and hung in the air beside the spires); empty without a footprint.
static func spires_of(lm: Dictionary) -> Array:
	var kit: Dictionary = lm.kit
	var whole := _ring(kit)
	if whole.size() < 3:
		return []
	var all_sides := _sides(kit, whole)
	var entry_k := -1
	for k in all_sides.size():
		var sm := float(all_sides[k].street)
		if sm >= 0.0 and sm <= STREET_M and (entry_k < 0 or sm < float(all_sides[entry_k].street)):
			entry_k = k
	var ring: PackedVector2Array = _split(whole, all_sides[entry_k] if entry_k >= 0 else {}).main
	var sides := _sides_of(ring, all_sides)
	var entry := -1
	for k in sides.size():
		if entry_k >= 0 and (sides[k].a as Vector2).distance_to(all_sides[entry_k].a) < 0.5 and (sides[k].b as Vector2).distance_to(all_sides[entry_k].b) < 0.5:
			entry = k
	return _spire_spots(ring, sides, entry, _front_dir(lm))


static func _front_dir(lm: Dictionary) -> Vector2:
	if lm.get("yaw") == null:
		return Vector2.ZERO
	var r := deg_to_rad(float(lm.yaw))
	return Vector2(sin(r), -cos(r))


## The plan split behind the entrance side: {main: the ring within MAIN_DEPTH_M of that side, wing: the rest (empty
## when the plan is not deep enough for a wing of WING_MIN_M)}.
static func _split(ring: PackedVector2Array, entry: Dictionary) -> Dictionary:
	if entry.is_empty():
		return {"main": ring, "wing": PackedVector2Array()}
	var inward := -(entry.n as Vector2)
	var e0 := INF
	var e1 := -INF
	for q in ring:
		e0 = minf(e0, q.dot(inward))
		e1 = maxf(e1, q.dot(inward))
	if e1 - e0 < MAIN_DEPTH_M + WING_MIN_M:
		return {"main": ring, "wing": PackedVector2Array()}
	var along := Vector2(-inward.y, inward.x)
	var cut := e0 + MAIN_DEPTH_M
	var big := 500.0
	var half := PackedVector2Array([along * -big + inward * (e0 - 1.0), along * big + inward * (e0 - 1.0), along * big + inward * cut, along * -big + inward * cut])
	var mains := Geometry2D.intersect_polygons(ring, half)
	var wings := Geometry2D.clip_polygons(ring, half)
	if mains.size() != 1 or wings.size() != 1:
		return {"main": ring, "wing": PackedVector2Array()}
	return {"main": _same_turn(mains[0], ring), "wing": _same_turn(wings[0], ring)}


## A ring turned the same way round as `like` (the Geometry2D results may come back the other way).
static func _same_turn(r: PackedVector2Array, like: PackedVector2Array) -> PackedVector2Array:
	if (KitMesh._area(r) < 0.0) == (KitMesh._area(like) < 0.0):
		return r
	var out := r.duplicate()
	out.reverse()
	return out


## The sides of a part of the plan (4 m or more): each takes the street distance of the side of the whole plan it lies
## on; a side that lies on none (the cut between the temple and its wing) is a party wall.
static func _sides_of(ring: PackedVector2Array, whole: Array) -> Array:
	var out := []
	for k in ring.size():
		var a := ring[k]
		var b := ring[(k + 1) % ring.size()]
		if a.distance_to(b) < 4.0:
			continue
		var street := -1.0
		for s: Dictionary in whole:
			var sa: Vector2 = s.a
			var sb: Vector2 = s.b
			if Geometry2D.get_closest_point_to_segment(a, sa, sb).distance_to(a) < 0.3 and Geometry2D.get_closest_point_to_segment(b, sa, sb).distance_to(b) < 0.3:
				street = float(s.street)
				# keep the whole side's ends where this part runs the whole side (the entrance is matched by them)
				if a.distance_to(sa) < 0.3 and b.distance_to(sb) < 0.3:
					a = sa
					b = sb
		out.append(_side_of(ring, a, b, street))
	return out


## A ring with every corner cut by a chamfer of `e` m along both its sides (corners of sides shorter than 3 e stay).
static func _chamfer(ring: PackedVector2Array, e: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	var n := ring.size()
	for k in n:
		var p := ring[(k - 1 + n) % n]
		var q := ring[k]
		var r := ring[(k + 1) % n]
		if q.distance_to(p) < 3.0 * e or q.distance_to(r) < 3.0 * e:
			out.append(q)
			continue
		out.append(q + (p - q).normalized() * e)
		out.append(q + (r - q).normalized() * e)
	return out


## A prism whose top edge is bevelled `e` m in: the walls to y1 - e, a sloped band in to the top, the top at y1.
static func _soft_prism(m: KitMesh, poly: PackedVector2Array, y0: float, y1: float, col: Color, roof: Color, e: float) -> void:
	var ins := Geometry2D.offset_polygon(poly, -e)
	if ins.size() != 1 or ins[0].size() != poly.size():
		m.prism(poly, y0, y1, col, roof, false)
		return
	m.prism(poly, y0, y1 - e, col, Color(0, 0, 0, 0), false)
	# the inset ring's points in the order of `poly` (offset_polygon may start elsewhere): nearest point each
	var inner := PackedVector2Array()
	for q in poly:
		var best := ins[0][0]
		for t in ins[0]:
			if t.distance_to(q) < best.distance_to(q):
				best = t
		inner.append(best)
	var n := poly.size()
	var ccw := KitMesh._area(poly) < 0.0
	for k in n:
		var a := poly[k]
		var b := poly[(k + 1) % n]
		var ia := inner[k]
		var ib := inner[(k + 1) % n]
		var a3 := Vector3(a.x, y1 - e, a.y)
		var b3 := Vector3(b.x, y1 - e, b.y)
		var ia3 := Vector3(ia.x, y1, ia.y)
		var ib3 := Vector3(ib.x, y1, ib.y)
		if ccw:
			m.quad(a3, b3, ib3, ia3, col)
		else:
			m.quad(b3, a3, ia3, ib3, col)
	m.cap(inner, y1, roof, true)


## The ring the recipe builds on: the body off the roads, else the footprint (m from the foot, x east, z south).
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


## The sides of 4 m or more with their outward normal and the street distance of the bake (kit.temple.sides); without
## that input every side counts as a party wall.
static func _sides(kit: Dictionary, ring: PackedVector2Array) -> Array:
	var out := []
	var given: Array = (kit.temple.get("sides", []) as Array) if kit.get("temple") is Dictionary else []
	if not given.is_empty():
		for s: Dictionary in given:
			var a := Vector2(float(s.a[0]), float(s.a[1]))
			var b := Vector2(float(s.b[0]), float(s.b[1]))
			out.append(_side_of(ring, a, b, float(s.get("streetM", -1.0))))
		return out
	for k in ring.size():
		var a := ring[k]
		var b := ring[(k + 1) % ring.size()]
		if a.distance_to(b) >= 4.0:
			out.append(_side_of(ring, a, b, -1.0))
	return out


static func _side_of(ring: PackedVector2Array, a: Vector2, b: Vector2, street: float) -> Dictionary:
	var d := (b - a).normalized()
	var n := Vector2(d.y, -d.x)
	if Geometry2D.is_point_in_polygon((a + b) * 0.5 + n * 0.4, ring):
		n = -n
	return {"a": a, "b": b, "n": n, "len": a.distance_to(b), "street": street}


## One side: bands on every side; on a street side the ground storey's cusped arches (the entrance gate in the middle
## of the entry side), the chhajja on its brackets and the jharokha windows of the upper storey.
static func _side(m: KitMesh, s: Dictionary, lod: int, street: bool, entry: bool) -> void:
	var a: Vector2 = s.a
	var b: Vector2 = s.b
	var n: Vector2 = s.n
	var len: float = s.len
	var mid := (a + b) * 0.5
	# frame: +z looks out of the wall, +x runs along it (seen from outside, left to right)
	m.push(Transform3D(Basis(Vector3.UP, atan2(n.x, n.y)), Vector3(mid.x, 0.0, mid.y)))
	if not street:
		m.pop()
		return
	# the chhajja: a sloped stone eave, a thin band 0.8 m out, with brackets every 1.6 m at full detail
	m.quad(Vector3(-len * 0.5, EAVE_Y + 0.25, 0.02), Vector3(-len * 0.5, EAVE_Y - 0.1, 0.82), Vector3(len * 0.5, EAVE_Y - 0.1, 0.82), Vector3(len * 0.5, EAVE_Y + 0.25, 0.02), TRIM)
	m.quad(Vector3(-len * 0.5, EAVE_Y - 0.22, 0.82), Vector3(len * 0.5, EAVE_Y - 0.22, 0.82), Vector3(len * 0.5, EAVE_Y - 0.1, 0.82), Vector3(-len * 0.5, EAVE_Y - 0.1, 0.82), TRIM.darkened(0.15))
	m.quad(Vector3(len * 0.5, EAVE_Y - 0.22, 0.82), Vector3(-len * 0.5, EAVE_Y - 0.22, 0.82), Vector3(-len * 0.5, EAVE_Y - 0.22, 0.02), Vector3(len * 0.5, EAVE_Y - 0.22, 0.02), WALL.darkened(0.3))
	if lod == 0:
		var nb := int(len / 1.6)
		for i in nb:
			var x := -len * 0.5 + (i + 0.5) * len / nb
			m.box(Vector3(x, EAVE_Y - 0.45, 0.35), Vector3(0.16, 0.4, 0.66), TRIM.darkened(0.08), 0.0, false, false)
	# the bays of the ground storey: cusped arches every 3.4 m (the openings dark), the gate wider and taller
	var bays := maxi(1, int(len / 3.4))
	var bw := len / bays
	var gate := bays / 2 if entry else -1
	for i in bays:
		var x := -len * 0.5 + (i + 0.5) * bw
		if i == gate:
			continue
		var aw := minf(2.0, bw - 0.9)
		m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(x, PLINTH_H + 0.45, 0.0)))
		Parts.blind_arch(m, 0.0, 0.0, aw, 2.0, 1.0, lod, LINE, Parts.SHADOW, 0.08)
		# (P2-298: the openings were empty black) a door every third bay, the others a stone jali over a low sill
		# (the fills are a part of their own: a long front holds 25 to 30 of them)
		m.use("screens")
		# (round 2, the critic: "a regular square grid") each screen carved in its own pattern
		var pat := int(_h(x * 0.37 + len * 1.3) * 4.0)
		if i % 3 == 1:
			Fill.doors(m, aw, 2.0, 1.0, lod, WOOD.lerp(Color("#3d4a3a"), 0.35 * float(i % 2)), LINE, BRASS, "wood", false, pat)
		else:
			Fill.jali(m, aw, 2.0, 1.0, 0.55, lod, LINE, pat)
			if lod == 0:
				m.box(Vector3(0.0, 0.27, -0.04), Vector3(aw - 0.06, 0.54, 0.06), TRIM.darkened(0.06), 0.0, false, false)
		m.use("temple")
		m.pop()
		# the jharokha over it: a small balcony box on a bracket with a curved roof line, its window a jali
		if lod == 0:
			m.box(Vector3(x, EAVE_Y + 1.0, 0.3), Vector3(1.5, 0.22, 0.6), TRIM, 0.0, false, false)
			m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(x, EAVE_Y + 1.15, 0.0)))
			Parts.blind_arch(m, 0.0, 0.0, 1.1, 1.5, 0.6, lod, LINE, Parts.SHADOW, 0.06)
			m.use("screens")
			Fill.jali(m, 1.1, 1.5, 0.6, 0.0, lod, LINE, int(_h(x * 0.53 + len) * 4.0) + 1)
			m.use("temple")
			m.pop()
			m.box(Vector3(x, EAVE_Y + 3.2, 0.3), Vector3(1.6, 0.18, 0.62), TRIM, 0.0, false, false)
		else:
			m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(x, EAVE_Y + 1.15, 0.0)))
			Parts.blind_arch(m, 0.0, 0.0, 1.1, 1.5, 0.6, lod, LINE, Parts.SHADOW, 0.06)
			m.pop()
	if gate >= 0:
		var gx := -len * 0.5 + (gate + 0.5) * bw
		# the gate: a framed portal 0.6 m proud of the wall, a tall cusped arch, two small chhatris on its top
		var gw := minf(4.6, bw + 1.4)
		m.box(Vector3(gx, 3.15, 0.3), Vector3(gw + 1.2, 6.9, 0.6), TRIM.darkened(0.04), 0.0, false, true)
		m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(gx, PLINTH_H + 0.05, 0.62)))
		Parts.blind_arch(m, 0.0, 0.0, gw - 1.0, 3.2, 1.5, lod, LINE, Parts.SHADOW, 0.1)
		m.use("screens")
		Fill.doors(m, gw - 1.0, 3.2, 1.5, lod, WOOD, LINE, BRASS, "wood", false, 0)
		m.use("temple")
		m.pop()
		# the steps up to the plinth inside the gate (the paving meets the bottom step)
		for st in 4:
			var sy := PLINTH_H * (st + 1) / 4.0
			m.box(Vector3(gx, sy * 0.5 - 0.1, 0.75 + (3 - st) * 0.3), Vector3(gw - 1.0, sy + 0.2, 0.3), Color("#8e5a48"), 0.0, false, false)
		if lod == 0:
			for side in [-1.0, 1.0]:
				Parts.chhatri(m, Vector3(gx + side * (gw * 0.5 - 0.1), 6.6, 0.3), 0.55, 1.9, lod, WALL, TRIM, 4, false)
			_gate_wear(m, gx, gw)
			# the temple's brass name plate on the portal's left pier, under the lamp niche, at eye height
			_plaque(m, gx, gw, len)
	if lod == 0:
		_wear(m, len, bays, bw, gate)
	m.pop()


## A street side of the one storey wing (P2-773): the plinth and bands of the temple, small jali windows every
## WING_BAY_M (no arcade, no jharokhas, no door: the way in is the temple's gate), a thin drip moulding over them.
const WING_BAY_M := 4.6
static func _wing_side(m: KitMesh, s: Dictionary, lod: int) -> void:
	var n: Vector2 = s.n
	var len: float = s.len
	var mid := ((s.a as Vector2) + (s.b as Vector2)) * 0.5
	m.push(Transform3D(Basis(Vector3.UP, atan2(n.x, n.y)), Vector3(mid.x, 0.0, mid.y)))
	# the drip moulding: a thin band 0.25 m out under the trim
	m.box(Vector3(0.0, WING_ROOF_Y - 0.55, 0.12), Vector3(len - 0.4, 0.14, 0.24), TRIM.darkened(0.05), 0.0, false, false)
	var bays := maxi(1, int(len / WING_BAY_M))
	var bw := len / bays
	for i in bays:
		var x := -len * 0.5 + (i + 0.5) * bw
		m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(x, PLINTH_H + 0.9, 0.0)))
		Parts.blind_arch(m, 0.0, 0.0, 1.0, 1.3, 0.45, lod, LINE, Parts.SHADOW, 0.05)
		m.use("screens")
		Fill.jali(m, 1.0, 1.3, 0.45, 0.0, lod, LINE, int(_h(x * 0.41 + len) * 4.0))
		m.use("temple")
		m.pop()
	if lod == 0:
		_wear(m, len, bays, bw, -5, WING_ROOF_Y)
	m.pop()


## The wear of a street side (P2-298; the critic read "no soot, damp or fading on a 2.5 m wall"), each from its cause:
## rain runs hanging from the chhajja down the piers between the arches, sun-faded patches on the upper storey, rising
## damp and splash at the plinth's foot. Blobs on the faces (Fill.blob), their rims the face's own colour; the side's
## frame has +z out of the wall, so each is drawn turned to face it.
static func _wear(m: KitMesh, len: float, bays: int, bw: float, gate: int, roof_y := ROOF_Y) -> void:
	for i in range(0, bays + 1):
		var x := -len * 0.5 + i * bw
		var h := _h(x * 1.7 + len)
		if i > 0 and i < bays and i != gate and i != gate + 1:
			# a run from the eave down the pier: darker where the water ran, longest under a leaking spout
			_blob(m, Vector2(x + (h - 0.5) * 0.3, EAVE_Y - 0.85), 0.3 + 0.12 * h, 0.55, BLOB_Z, WALL.darkened(0.34 + 0.12 * h).lerp(Color("#3a2a24"), 0.15), WALL, h, 2.2 + 1.2 * h)
		if i < bays and h > 0.35 and roof_y > EAVE_Y:
			# the sun-faded paint of the upper storey, between the jharokhas
			var fx := -len * 0.5 + (i + 0.5) * bw + (h - 0.5) * bw * 0.8
			var frx := minf(0.9 + 0.5 * h, (len * 0.5 - absf(fx)) / 1.4)
			if frx > 0.3:
				_blob(m, Vector2(fx, ROOF_Y - 1.4 - h * 0.8), frx, 0.55 + 0.3 * h, BLOB_Z, WALL.lightened(0.1).lerp(Color("#c99a86"), 0.25), WALL, h + 3.0)
	# rising damp and road splash along the plinth (its face 0.12 out), a patch every 2 to 4 m
	var at := -len * 0.5 + 0.8
	while at < len * 0.5 - 0.8:
		var h := _h(at * 2.3 + 11.0)
		# (a blob's wobble reaches 1.34 of its radius: it stays on the face, never past a corner)
		var rx := minf(0.8 + 0.8 * h, (len * 0.5 - absf(at)) / 1.4)
		if rx > 0.3:
			_blob(m, Vector2(at, 0.05), rx, 0.42 + 0.2 * h, 0.12 + BLOB_Z, PLINTH.darkened(0.42).lerp(Color("#3e3a2c"), 0.3), PLINTH, h + 7.0)
		at += 2.0 + 2.0 * h


## Soot from the lamps lit at the gate (a dark plume over each lamp niche beside the arch frame)
## on the portal's face (0.6 m out).
static func _gate_wear(m: KitMesh, gx: float, gw: float) -> void:
	var face := TRIM.darkened(0.04)
	var soot := face.darkened(0.55).lerp(Color("#2b2522"), 0.3)
	for side: float in [-1.0, 1.0]:
		var lx: float = gx + side * (gw * 0.5 + 0.32)
		# the niche: a small dark recess where the diya stands, the soot rising over it
		m.box(Vector3(lx, 2.05, 0.602), Vector3(0.22, 0.28, 0.004), face.darkened(0.5), 0.0, false, false)
		m.box(Vector3(lx, 1.89, 0.64), Vector3(0.3, 0.04, 0.08), face.lightened(0.05), 0.0, false, false)
		_blob(m, Vector2(lx, 2.95), 0.2, 0.55, 0.6 + BLOB_Z, soot, face, 5.0 + side, 0.0)


## The temple's brass name plate (P2-298 round 2, the critic: "no carved lettering or plaque"): on the portal's face
## (0.6 m out), on the pier left of the gate arch under the lamp niche, at eye height.
static func _plaque(m: KitMesh, gx: float, gw: float, seed: float) -> void:
	m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(gx - (gw * 0.5 + 0.34), 1.52, 0.6)))
	Fill.plaque(m, Vector2.ZERO, 0.4, 0.3, 0.0, BRASS.lightened(0.08), seed, 0)
	m.pop()


## A Fill.blob on the side's frame (+z out of the wall): turned to face +z at depth z.
static func _blob(m: KitMesh, c: Vector2, rx: float, ry: float, z: float, core: Color, rim: Color, seed: float, drop := 0.0) -> void:
	m.push(Transform3D(Basis(Vector3.UP, PI), Vector3(c.x, c.y, z)))
	Fill.blob(m, Vector2.ZERO, rx, ry, 0.0, core, rim, seed, drop)
	m.pop()


## A stable hash 0..1 of a number.
static func _h(x: float) -> float:
	return fposmod(sin(x * 12.9898 + 4.1) * 43758.5453, 1.0)


## The spires (P2-773, Street View 02 from the road: two tall red shikharas side by side over the trees and a smaller
## one before them, between). With a front direction `front` (the landmark's yaw) across the entrance side, the two
## tall ones stand in a row parallel to that front, SPIRE_BACK_M behind it, and the small one SPIRE_FRONT_M behind it
## midway; without one (or a front along the entrance), a row along the entrance side a third of the way in.
const SPIRE_BACK_M := 12.0
const SPIRE_FRONT_M := 5.5
static func _spire_spots(ring: PackedVector2Array, sides: Array, entry: int, front := Vector2.ZERO) -> Array:
	var c := Vector2.ZERO
	for q in ring:
		c += q
	c /= float(ring.size())
	var along := Vector2(1, 0)
	var inward := Vector2(0, 1)
	var specs := [[-5.5, 0.0, 6.4, 15.0, true], [5.5, 0.0, 6.4, 15.0, false], [0.0, 2.5, 4.2, 9.5, false]]
	if entry >= 0:
		var s: Dictionary = sides[entry]
		along = ((s.b as Vector2) - (s.a as Vector2)).normalized()
		inward = -(s.n as Vector2)
		var smid := ((s.a as Vector2) + (s.b as Vector2)) * 0.5
		if front != Vector2.ZERO and absf(front.dot(inward)) < 0.5:
			# the row runs into the plan from the entrance, parallel to the front; `along` turned toward the front
			if along.dot(front) < 0.0:
				along = -along
			var e0 := INF
			var e1 := -INF
			var f1 := -INF
			for q in ring:
				e0 = minf(e0, q.dot(inward))
				e1 = maxf(e1, q.dot(inward))
				f1 = maxf(f1, q.dot(along))
			var depth := e1 - e0
			var out := []
			for spec in [[0.3, SPIRE_BACK_M, 6.4, 15.0, true], [0.775, SPIRE_BACK_M, 6.4, 15.0, false], [0.5375, SPIRE_FRONT_M, 4.2, 9.5, false]]:
				var at: Vector2 = inward * (e0 + depth * float(spec[0])) + along * (f1 - float(spec[1]))
				if _clear(ring, at) < float(spec[2]) * 0.45:
					continue
				out.append({"c": at, "w": float(spec[2]), "h": float(spec[3]), "flag": bool(spec[4])})
			if out.size() == 3:
				return out
		# a third of the depth from the entrance side toward the middle
		c = smid + inward * maxf(7.0, (c - smid).dot(inward) * 0.7)
	var out := []
	for spec in specs:
		var at: Vector2 = c + along * float(spec[0]) + inward * float(spec[1])
		if _clear(ring, at) < float(spec[2]) * 0.45:
			continue
		out.append({"c": at, "w": float(spec[2]), "h": float(spec[3]), "flag": bool(spec[4])})
	return out


## The distance from a point to the ring's outline, negative outside.
static func _clear(ring: PackedVector2Array, c: Vector2) -> float:
	var d := INF
	for k in ring.size():
		var q := Geometry2D.get_closest_point_to_segment(c, ring[k], ring[(k + 1) % ring.size()])
		d = minf(d, c.distance_to(q))
	return d if Geometry2D.is_point_in_polygon(c, ring) else -d


static func _square(c: Vector2, h: float) -> PackedVector2Array:
	return PackedVector2Array([c + Vector2(-h, -h), c + Vector2(h, -h), c + Vector2(h, h), c + Vector2(-h, h)])


## The Jain flag on a thin pole from the spire's top: five bands flying to +x.
static func _flag(m: KitMesh, c: Vector3, pole: float, w: float) -> void:
	m.cyl(c, 0.05, pole, 6, Color("#d9d6cf"), 0.6)
	var fh := w * 0.6
	for k in FLAG.size():
		var y0 := c.y + pole - fh + fh * (FLAG.size() - 1 - k) / FLAG.size()
		var y1 := y0 + fh / FLAG.size()
		var a := Vector3(c.x + 0.05, y0, c.z)
		var b := Vector3(c.x + w, y0 - 0.15, c.z)
		var cc := Vector3(c.x + w, y1 - 0.15, c.z)
		var d := Vector3(c.x + 0.05, y1, c.z)
		m.quad(a, b, cc, d, FLAG[k])
		m.quad(b, a, d, cc, FLAG[k])


## Collision: the plan in convex pieces to the parapet's top.
static func _colliders(m: KitMesh, ring: PackedVector2Array, top: float) -> void:
	if not m.collide:
		return
	var pieces := Geometry2D.decompose_polygon_in_convex(ring)
	if pieces.is_empty():
		pieces = [ring]
	for piece: PackedVector2Array in pieces:
		var pts := PackedVector3Array()
		for q in piece:
			pts.append(m.xf * Vector3(q.x, -0.3, q.y))
			pts.append(m.xf * Vector3(q.x, top, q.y))
		m.colliders.append({"kind": "hull", "points": pts})

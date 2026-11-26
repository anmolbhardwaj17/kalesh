## The roof of the Digambar Jain Lal Mandir (P2-433; look-judge PD-01 2026-11-25 v25 to v27: from the top view at
## 320 m "a plain red box ... no parapet, tanks or roof detail"). The recipe used to cap its walls at the parapet's top,
## so from above the temple was one flat red slab with the spires as dark marks. Now, as the satellite shows a Delhi
## flat roof: a terrace one storey band over the walls, in sun-faded red lime worn by what happens on it
## (jain_temple_roof_wear.gd); a parapet round it (a wall 0.3 m thick under a weathered cement coping, small kanguras
## along its top near); the corner chhatris on pedestals at the parapet corners; and what every Delhi roof carries
## (jain_temple_roof_fittings.gd): a stair room (mumty) with its door, lamp, ladder and railing, two black water tanks
## on a steel stand, a dish, and the floods that light the spires at night. A place of worship (respect rule, GAME.md):
## plain service fittings only, nothing on the roof that mocks or crowds it.
## Round 2 (critic on round 1, lm_jain_temple 6.31: light 5, wear 5.5): "a dark maroon square at night, nothing lit",
## "one clean orange", "the parapet only aliased white dashes": a lighter terrace, the parapet a solid dark band (a
## grey coping a hand wider, the damp band at its foot), wear with a cause, lamps and floods with their fittings.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const Geom := preload("res://world/landmarks/recipes/jain_temple_roof_geom.gd")
const Wear := preload("res://world/landmarks/recipes/jain_temple_roof_wear.gd")
const Fittings := preload("res://world/landmarks/recipes/jain_temple_roof_fittings.gd")

## The terrace (jain_temple_roof_geom.gd TERRACE; the recipe's trim band caps the walls with it).
const TERRACE := Geom.TERRACE
## The coping: weathered cement plaster, grey over the red, so the parapet reads as one dark band from above (round 1's
## cream coping was 0.38 m wide and drew as aliased white dashes from the top view).
const COPING := Color("#76665f")
## The black polyethylene tanks (the roof test reads this colour).
const TANK := Color("#26272a")
## The parapet's thickness (m) and how far its coping stands out over both faces (the top 0.45 m wide).
const PARAPET_T := 0.3
const COPING_OUT := 0.075
## How far in from both sides of a corner a chhatri stands (m; the recipe's corner chhatris of radius 1.3).
const CHHATRI_IN := 1.6


## The terrace at `y0` over `ring` (the caller's trim band caps it), the parapet to `y1` along `outline` (the ring as
## the walls below draw it: chamfered at the near level), its wear and fittings. `spires` are the recipe's spire spots
## ({c, w, h}); `entry` the entrance side ({a, b, n}) or empty; `sides` every side ({a, b, n, street}). Returns
## {corners: the points the chhatris stand on, lamps: the roof lamps for the look ([{p, at, range, angle, energy}],
## landmark frame, drawn in the part "roof_lamp" at the near level)}.
static func build(m: KitMesh, ring: PackedVector2Array, outline: PackedVector2Array, y0: float, y1: float, wall: Color, trim: Color, lod: int, spires: Array, entry: Dictionary, sides: Array) -> Dictionary:
	var inner := Geom.inset(outline, PARAPET_T)
	_parapet(m, outline, inner, y0, y1, wall, lod)
	var corners := []
	var keep_out := []
	for q in ring:
		var c := _corner_in(ring, q, CHHATRI_IN)
		if c != Vector2.INF:
			corners.append(c)
			keep_out.append([c, 1.6])
			# the chhatri's pedestal: a square pier on the terrace inside the parapet corner, to the coping's height
			m.prism(Geom.square(c, 1.0), y0, y1, wall, COPING.lightened(0.04), false)
	for sp: Dictionary in spires:
		keep_out.append([sp.c, float(sp.w) * 0.62 * 1.42 + 0.3])
	var lamps := []
	if lod <= 2:
		var fit := Fittings.build(m, ring, y0, y1, lod, spires, entry, wall, trim)
		keep_out.append_array(fit.keep_out)
		lamps = fit.lamps
	if lod <= 1:
		Wear.build(m, ring, Geom.inset(ring, PARAPET_T), y0, y1, lod, keep_out, sides, wall)
	return {"corners": corners, "lamps": lamps}


## The parapet: the outer face carries on the wall below, the inner face looks over the terrace, the coping on top
## stands a little proud of both; small pointed kanguras along it at the near level only (from the middle distance they
## are under a pixel and drew as dashes).
static func _parapet(m: KitMesh, ring: PackedVector2Array, inner: PackedVector2Array, y0: float, y1: float, wall: Color, lod: int) -> void:
	var n := ring.size()
	var ccw := KitMesh._area(ring) < 0.0
	var cy := y1 - 0.1
	var out_r := Geom.inset(ring, -COPING_OUT)
	var in_r := Geom.inset(ring, PARAPET_T + COPING_OUT)
	for k in n:
		var a := ring[k]
		var b := ring[(k + 1) % n]
		var ia := inner[k]
		var ib := inner[(k + 1) % n]
		# outer face (out of the ring) and inner face (into it, in the shade of the parapet), up to the coping's foot
		_wall_quad(m, a, b, y0, cy, wall, ccw)
		_wall_quad(m, ib, ia, y0, cy, wall.darkened(0.18), ccw)
		# the coping: a flat band from just outside the outer face to just inside the inner face, its edges down 10 cm
		var oa := out_r[k]
		var ob := out_r[(k + 1) % n]
		var na := in_r[k]
		var nb := in_r[(k + 1) % n]
		_flat(m, oa, ob, nb, na, y1, COPING)
		_wall_quad(m, oa, ob, cy, y1, COPING.darkened(0.12), ccw)
		_wall_quad(m, nb, na, cy, y1, COPING.darkened(0.18), ccw)
		_flat_down(m, oa, ob, a, b, cy, COPING.darkened(0.35))
		_flat_down(m, ia, ib, na, nb, cy, COPING.darkened(0.35))
		if lod == 0:
			var mid_a := (a + ia) * 0.5
			var mid_b := (b + ib) * 0.5
			var o2 := (a - ia).normalized()
			Parts.merlons(m, Vector3(mid_a.x, y1, mid_a.y), Vector3(mid_b.x, y1, mid_b.y), Vector3(o2.x, 0, o2.y), 0.34, 0.42, 0.2, 0, wall.darkened(0.06))


## A vertical quad from a to b between heights y0 and y1, facing out of a ring that runs `ccw` seen from above.
static func _wall_quad(m: KitMesh, a: Vector2, b: Vector2, y0: float, y1: float, col: Color, ccw: bool) -> void:
	if ccw:
		m.quad(Vector3(a.x, y0, a.y), Vector3(b.x, y0, b.y), Vector3(b.x, y1, b.y), Vector3(a.x, y1, a.y), col)
	else:
		m.quad(Vector3(b.x, y0, b.y), Vector3(a.x, y0, a.y), Vector3(a.x, y1, a.y), Vector3(b.x, y1, b.y), col)


## A flat quad at height y facing up.
static func _flat(m: KitMesh, a: Vector2, b: Vector2, c: Vector2, d: Vector2, y: float, col: Color) -> void:
	m.cap(PackedVector2Array([a, b, c, d]), y, col, true)


## A flat quad at height y facing down (the coping's soffit over each face).
static func _flat_down(m: KitMesh, a: Vector2, b: Vector2, c: Vector2, d: Vector2, y: float, col: Color) -> void:
	m.cap(PackedVector2Array([a, b, d, c]), y, col, false)


## A corner pulled `by` m in along its bisector (the pedestal of a chhatri); INF for a flat corner.
static func _corner_in(ring: PackedVector2Array, q: Vector2, by: float) -> Vector2:
	var k := ring.find(q)
	var p := ring[(k - 1 + ring.size()) % ring.size()]
	var r := ring[(k + 1) % ring.size()]
	var d1 := (p - q).normalized()
	var d2 := (r - q).normalized()
	if absf(d1.dot(d2)) > 0.6:
		return Vector2.INF
	return q + (d1 + d2).normalized() * by * 1.41

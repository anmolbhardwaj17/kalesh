## The wear of the Lal Mandir's terrace (P2-433 round 2; the critic on round 1, lm_jain_temple wear 5.5: "no soot, damp
## streak or fading on the terrace or the parapet, it is one clean orange"). Every mark has its cause, soft and
## uneven, never a stamped pattern:
## - the gola band: along the parapet's foot, where dust settles and rain stands before the spouts take it, a damp band
##   about a metre wide, darkest at the wall, wider in a tongue toward each spout (it is also the dark outline that
##   reads from the top view at 320 m, with the grey coping);
## - the spouts: on the sides that face no street, two spouts through the parapet; under each a dark run down the outer
##   wall (near level);
## - the slab: the brick-tile paving's tar-filled joints every 4.5 m (near level: under a pixel from the top view), and
##   whole bays relaid in fresher tiles or patched in grey cement;
## - the sun: the lime wash bleached pale in the open; the city's dust and soot settled dark in the low spots.
## The marks lie in layers 4 mm apart (game/world/kits/layers.gd), joints under the band under the bays under the
## stains, and marks of one layer never overlap, so nothing fights. Pure.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Fill := preload("res://world/landmarks/parts_fill.gd")
const Geom := preload("res://world/landmarks/recipes/jain_temple_roof_geom.gd")

## sRGB vertex colours: the terrace (jain_temple_roof_geom.gd TERRACE), the damp band, the damp at a spout, the dust, the bleached
## lime, a relaid bay, a cement patch, the tar of a joint.
const TERRACE := Geom.TERRACE
const GOLA := Color("#5c463f")
const DAMP := Color("#45352f")
const DIRT := Color("#7a5b52")
const FADED := Color("#c19486")
const RELAID := Color("#97543f")
const CEMENT := Color("#948a83")
const JOINT := Color("#7c564b")
## The layers over the terrace (m): joints, the band, the bays, the stains.
const L_JOINT := 0.006
const L_GOLA := 0.010
const L_BAY := 0.014
const L_STAIN := 0.018
## The band's width (m): dark to GOLA_CORE from the wall, fading into the terrace by GOLA_W; its tongue toward a spout
## (m more, and its half length along the wall).
const GOLA_CORE := 0.45
const GOLA_W := 1.3
const TONGUE := 1.5
const TONGUE_HALF := 2.2
## The tile bays between the joints (m); a relaid patch is a quarter of one, and the share of quarters relaid.
const BAY := 4.5
const PATCH := 2.25
const RELAID_SHARE := 0.14
## A side faces a street within this many metres (jain_temple.gd STREET_M): its spouts would drain on the street front.
const STREET_M := 45.0


## The wear over `ring` (the parapet's outer line), `inner` its inner face, the terrace at y0, the coping's top y1.
## `keep_out` the discs the fittings, spires and pedestals stand on ([[centre, radius]]); `sides` the recipe's sides.
static func build(m: KitMesh, ring: PackedVector2Array, inner: PackedVector2Array, y0: float, _y1: float, lod: int, keep_out: Array, sides: Array, wall: Color) -> void:
	var dir := _long_side(ring)
	var drains := _drains(ring, inner, sides)
	var field := Geom.inset(inner, GOLA_W + 0.3)
	if lod == 0:
		_joints(m, field, y0 + L_JOINT, dir, Geom.h(ring[0].x * 0.13))
	_gola(m, inner, y0 + L_GOLA, drains, lod)
	var marks := keep_out.duplicate()
	for d: Dictionary in drains:
		marks.append([d.inner + (d.n as Vector2) * (GOLA_W + TONGUE * 0.5), TONGUE_HALF + 0.6])
	# (the sun's patches first: they are the big marks the top view reads; the relaid tiles fill between)
	_sun(m, field, y0 + L_STAIN, marks, 12 if lod == 0 else 8, FADED, 7, 0.0)
	_sun(m, field, y0 + L_STAIN, marks, 12 if lod == 0 else 8, DIRT, 8, 41.0)
	_bays(m, field, y0 + L_BAY, dir, marks)
	if lod == 0:
		for d: Dictionary in drains:
			_spout(m, d, y0, wall)


## The direction of the ring's longest side (the tile courses run along it).
static func _long_side(ring: PackedVector2Array) -> Vector2:
	var best := Vector2.RIGHT
	var len := 0.0
	for k in ring.size():
		var d := ring[(k + 1) % ring.size()] - ring[k]
		if d.length() > len:
			len = d.length()
			best = d.normalized()
	return best


## The spouts: two on each side of 10 m or more that faces no street, a little off its thirds (hashed). Each
## {edge: index in the ring, t: along it 0..1, inner: the point on the parapet's inner face, outer: on its outer face,
## n: the inward normal}.
static func _drains(ring: PackedVector2Array, inner: PackedVector2Array, sides: Array) -> Array:
	var out := []
	var ccw := KitMesh._area(ring) < 0.0
	for k in ring.size():
		var a := ring[k]
		var b := ring[(k + 1) % ring.size()]
		if a.distance_to(b) < 10.0 or _street_side(a, b, sides):
			continue
		for s: float in [0.3, 0.7]:
			var t := s + (Geom.h(a.x * 0.31 + b.y * 0.17 + s) - 0.5) * 0.12
			var ia := inner[k]
			var ib := inner[(k + 1) % inner.size()]
			out.append({"edge": k, "t": t, "inner": ia.lerp(ib, t), "outer": a.lerp(b, t), "n": Geom.normal_in(a, b, ccw)})
	return out


## Whether the ring edge a b lies on a side of the recipe that faces a street.
static func _street_side(a: Vector2, b: Vector2, sides: Array) -> bool:
	var mid := (a + b) * 0.5
	for s: Dictionary in sides:
		var st := float(s.get("street", -1.0))
		if st < 0.0 or st > STREET_M:
			continue
		if Geometry2D.get_closest_point_to_segment(mid, s.a, s.b).distance_to(mid) < 1.0:
			return true
	return false


## The damp band at the parapet's foot: per side, strips about 1.5 m long from the inner face in to the band's edge,
## the wall's edge in the band colour (the damp's at a spout), the inner edge the terrace's, so it fades into the
## terrace with no line; its width wavers a little and swells in a tongue toward each spout.
static func _gola(m: KitMesh, inner: PackedVector2Array, y: float, drains: Array, lod: int) -> void:
	var n := inner.size()
	var ccw := KitMesh._area(inner) < 0.0
	var core_in := Geom.inset(inner, GOLA_CORE)
	var edge_in := Geom.inset(inner, GOLA_W)
	for k in n:
		var a := inner[k]
		var b := inner[(k + 1) % n]
		var len := a.distance_to(b)
		if len < 0.05:
			continue
		var nin := Geom.normal_in(a, b, ccw)
		var steps := maxi(1, int(ceil(len / (1.5 if lod == 0 else 2.5))))
		var prev_o := a
		var prev_m := core_in[k]
		var prev_i := edge_in[k]
		var prev_c := GOLA
		for s in range(1, steps + 1):
			var t := float(s) / steps
			var o := a.lerp(b, t)
			var wet := 0.0
			for d: Dictionary in drains:
				if int(d.edge) == k:
					wet = maxf(wet, exp(-pow((t - float(d.t)) * len / TONGUE_HALF, 2.0)))
			var w := 0.85 + 0.3 * Geom.h(o.x * 0.7 + o.y * 0.37)
			var mm := core_in[(k + 1) % n] if s == steps else o + nin * (GOLA_CORE * w + TONGUE * 0.4 * wet)
			var i := edge_in[(k + 1) % n] if s == steps else o + nin * (GOLA_W * w + TONGUE * wet)
			var c := GOLA.lerp(DAMP, wet) if s < steps else GOLA
			# the dark core at the wall, then its fade into the terrace
			Geom.up_quad(m, prev_o, o, mm, prev_m, y, prev_c, c, c, prev_c)
			Geom.up_quad(m, prev_m, mm, i, prev_i, y, prev_c, c, TERRACE, TERRACE)
			prev_o = o
			prev_m = mm
			prev_i = i
			prev_c = c


## The tar-filled joints of the tile paving: lines every BAY m both ways, along `dir`, cut to `field`; each a soft strip
## 0.3 m wide, the tar in its middle, the terrace at its edges.
static func _joints(m: KitMesh, field: PackedVector2Array, y: float, dir: Vector2, phase: float) -> void:
	var side := Vector2(-dir.y, dir.x)
	var c := Vector2.ZERO
	for q in field:
		c += q
	c /= float(field.size())
	var reach := 0.0
	for q in field:
		reach = maxf(reach, q.distance_to(c))
	for axis: Vector2 in [dir, side]:
		var across := Vector2(-axis.y, axis.x)
		var k := -int(reach / BAY) - 1
		while float(k) * BAY < reach:
			var o := c + across * ((float(k) + phase) * BAY)
			var line := PackedVector2Array([o - axis * reach * 1.2, o + axis * reach * 1.2])
			for piece: PackedVector2Array in Geometry2D.intersect_polyline_with_polygon(line, field):
				if piece.size() < 2:
					continue
				var p := piece[0]
				var q := piece[piece.size() - 1]
				Geom.up_quad(m, p - across * 0.15, q - across * 0.15, q, p, y, TERRACE, TERRACE, JOINT, JOINT)
				Geom.up_quad(m, p, q, q + across * 0.15, p + across * 0.15, y, JOINT, JOINT, TERRACE, TERRACE)
			k += 1


## Tiles relaid a quarter bay at a time (between the joints and their middles): about one quarter in seven of those
## wholly inside `field` and off every mark, in fresher red tiles or a grey cement patch; each added to `marks`.
static func _bays(m: KitMesh, field: PackedVector2Array, y: float, dir: Vector2, marks: Array) -> void:
	var side := Vector2(-dir.y, dir.x)
	var c := Vector2.ZERO
	for q in field:
		c += q
	c /= float(field.size())
	var reach := 0
	for q in field:
		reach = maxi(reach, int(q.distance_to(c) / PATCH) + 1)
	for i in range(-reach, reach + 1):
		for j in range(-reach, reach + 1):
			var at := c + dir * ((float(i) + 0.5) * PATCH) + side * ((float(j) + 0.5) * PATCH)
			var hs := Geom.h(at.x * 0.37 + at.y * 0.71)
			if hs > RELAID_SHARE:
				continue
			var poly := Geom.rect(at, dir, PATCH * 0.5 - 0.06, PATCH * 0.5 - 0.06)
			var inside := true
			for q in poly:
				inside = inside and Geometry2D.is_point_in_polygon(q, field)
			if not inside or not Geom.fits(field, marks, at, PATCH * 0.71, 0.0):
				continue
			var col := CEMENT if hs < RELAID_SHARE * 0.4 else RELAID
			# a relaid bay is not one flat colour: its far corner a little lighter (the new tiles weather unevenly)
			Geom.up_quad(m, poly[0], poly[1], poly[2], poly[3], y, col, col.lightened(0.04), col.lightened(0.07), col.darkened(0.02))
			marks.append([at, PATCH * 0.71])


## Patches over the open terrace: the sun's bleaching (FADED) and the dust and soot of the city settled in its low spots
## (DIRT): up to `most` of them (hashed places by `salt`, the bigger first), each off every mark (and added to it).
static func _sun(m: KitMesh, field: PackedVector2Array, y: float, marks: Array, seg: int, col: Color, most: int, salt: float) -> void:
	var lo := field[0]
	var hi := field[0]
	for q in field:
		lo = Vector2(minf(lo.x, q.x), minf(lo.y, q.y))
		hi = Vector2(maxf(hi.x, q.x), maxf(hi.y, q.y))
	var placed := 0
	for k in 160:
		if placed >= most:
			break
		var hs := Geom.h(float(k) * 2.31 + lo.x * 0.11 + salt)
		var at := Vector2(lerpf(lo.x, hi.x, Geom.h(float(k) * 5.7 + 0.3 + salt)), lerpf(lo.y, hi.y, Geom.h(float(k) * 3.1 + 0.7 + salt)))
		# (the first tries may be big, the later ones smaller: what is left between the fittings is small)
		var big := 1.0 - float(k) / 160.0
		var rx := (1.8 + 2.6 * hs) * (0.6 + 0.4 * big)
		var ry := (1.4 + 1.5 * Geom.h(float(k) * 1.9)) * (0.6 + 0.4 * big)
		var r := maxf(rx, ry) * 1.35
		if not Geom.fits(field, marks, at, r, 0.0):
			continue
		Geom.up_blob(m, at, rx, ry, y, col, TERRACE, hs * 9.0 + 1.0, seg, Geom.h(float(k) * 3.3 + salt) * PI)
		marks.append([at, r])
		placed += 1


## A spout through the parapet at the terrace's level (a cement pipe stub out of the outer face) and the dark run its
## water leaves down the outer wall.
static func _spout(m: KitMesh, d: Dictionary, y0: float, wall: Color) -> void:
	var o: Vector2 = d.outer
	var out := -(d.n as Vector2)
	var p := o + out * 0.17
	m.box(Vector3(p.x, y0 + 0.07, p.y), Vector3(0.14, 0.12, 0.34), Color("#6f6862"), atan2(-out.y, out.x) + PI * 0.5, true, false)
	# the run: a blob on the outer face 4 mm proud of it (local -z out of the wall), hanging from the spout
	var w := o + out * 0.006
	# (from under the trim band at the terrace's edge, 0.35 m, down to well over the chhajja band at the eave)
	m.push(Transform3D(Basis(Vector3.UP, atan2(-out.x, -out.y)), Vector3(w.x, y0 - 0.42, w.y)))
	Fill.blob(m, Vector2(0.0, -1.3), 0.3, 0.95, 0.0, wall.darkened(0.38), wall, Geom.h(o.x + o.y) * 9.0, 0.7, 12)
	m.pop()

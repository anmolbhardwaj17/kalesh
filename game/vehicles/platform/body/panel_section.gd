## The panel grid's section helpers (P2-332, panel_grid.gd): a dense loft section's anchors and the section position w
## (0 the underside lip to 6 the top centre, on the arc between anchors), a fixed row's arc, the turning so far, the
## nearest arc to a point, where the side reaches a height, a row's crossing of an arch outline, and rows kept apart.
## Pure functions. No class_name: loaded by path.
extends RefCounted

## The arc of a fixed row on a section with anchors b.
static func _fixed_arc(r: Dictionary, b: PackedFloat32Array) -> float:
	return clampf(b[int(r.s)] + float(r.f) * (b[int(r.s) + 1] - b[int(r.s)]) + float(r.off), 0.0, b[6])


## The section's turning so far (radians) at an arc.
static func _turn_at(c: Dictionary, a: float) -> float:
	var s: PackedFloat32Array = c.s
	var tu: PackedFloat32Array = c.turn
	for k in range(1, s.size()):
		if s[k] >= a:
			return lerpf(tu[k - 1], tu[k], clampf((a - s[k - 1]) / maxf(s[k] - s[k - 1], 1e-9), 0.0, 1.0))
	return tu[tu.size() - 1]


## A section's anchors b[0..6] on its arc (clamped as loft.gd resample does).
static func _anchors(c: Dictionary) -> PackedFloat32Array:
	var s: PackedFloat32Array = c.s
	var send := s[s.size() - 1]
	var sa: float = c.sa
	var sb: float = c.sb
	var k1 := clampf(float(c.k1), 0.002, sa - 0.01)
	var k4 := clampf(float(c.k4), sb + 0.01, send - 0.02)
	var k5 := clampf(float(c.k5), k4 + 0.01, send - 0.01)
	return PackedFloat32Array([0.0, k1, sa, sb, k4, k5, send])


## The arc of a section position w on a section (w between anchors runs on the arc).
static func arc_of(b: PackedFloat32Array, w: float) -> float:
	var s := clampi(floori(w), 0, 5)
	return lerpf(b[s], b[s + 1], clampf(w - s, 0.0, 1.0))


## The section position w of an arc.
static func w_of(b: PackedFloat32Array, a: float) -> float:
	for s in 6:
		if a <= b[s + 1] or s == 5:
			return s + clampf((a - b[s]) / maxf(b[s + 1] - b[s], 1e-9), 0.0, 1.0)
	return 6.0


## Rows never nearer than `gap` along the arc (where anchors and cut rows crowd at the ends): forward, then back.
static func _spread_apart(ra: PackedFloat32Array, gap: float) -> void:
	if gap <= 0.0:
		return
	var n := ra.size()
	for k in range(1, n - 1):
		ra[k] = maxf(ra[k], ra[k - 1] + gap)
	for k in range(n - 2, 0, -1):
		ra[k] = minf(ra[k], ra[k + 1] - gap)


## The arc of the point of a section nearest p.
static func _nearest_arc(c: Dictionary, p: Vector2) -> float:
	var pts: PackedVector2Array = c.p
	var s: PackedFloat32Array = c.s
	var best := INF
	var at := 0.0
	for k in range(1, pts.size()):
		var q := Geometry2D.get_closest_point_to_segment(p, pts[k - 1], pts[k])
		var d := q.distance_squared_to(p)
		if d < best:
			best = d
			var ln := pts[k - 1].distance_to(pts[k])
			at = s[k - 1] + (q.distance_to(pts[k - 1]) if ln > 1e-12 else 0.0)
	return at


## The arc where a section's side (between the sill corner's apex and the belt corner's) reaches height y; -1 if not.
static func arc_at_y(c: Dictionary, b: PackedFloat32Array, y: float) -> float:
	var p: PackedVector2Array = c.p
	var s: PackedFloat32Array = c.s
	for k in range(1, p.size()):
		if s[k] < b[1]:
			continue
		if s[k - 1] > b[4]:
			break
		if (p[k - 1].y - y) * (p[k].y - y) <= 0.0 and absf(p[k].y - p[k - 1].y) > 1e-9:
			return lerpf(s[k - 1], s[k], (y - p[k - 1].y) / (p[k].y - p[k - 1].y))
	return -1.0


## Where a row's segment from a (outside the circle) to b (inside) crosses it, as the share of the way from a (the
## side view, y over the centre on the circle, below it the widest columns): -1 if it does not.
static func _cross_row(a: Vector3, b: Vector3, zc: float, yc: float, R: float) -> float:
	var inside := func(p: Vector3) -> bool:
		var dz := p.z - zc
		var dy := p.y - yc
		return (dz * dz + dy * dy < R * R) if dy >= 0.0 else absf(dz) < R
	if inside.call(a) or not inside.call(b):
		return -1.0
	var lo := 0.0
	var hi := 1.0
	for it in 30:
		var m := (lo + hi) * 0.5
		if inside.call(a.lerp(b, m)):
			hi = m
		else:
			lo = m
	return hi

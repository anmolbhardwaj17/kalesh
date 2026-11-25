## Smooth 2D lines of the body loft (P2-331, harness/design/VEHICLE_PLATFORM.md section 8): a polyline whose interior
## vertices are replaced by quartic Bezier corners. A corner at vertex B with unit legs a (back along the incoming
## line) and b (along the outgoing line) has the control points B + d a, B + d/2 a, B, B + d/2 b, B + d b: three of them
## lie on each straight line, so the corner meets both lines with zero curvature and the curve has continuous curvature
## everywhere (a stripe test shows no kink where a circle fillet would). d = K_REACH r tan(turn / 2) gives a corner of
## radius r at its apex (exact at 90 degrees: the apex radius of such a corner is d / 2.12).
## Radii per vertex: r > 0 a corner of that radius, 0 a sharp vertex (a crease: the section's feature lines), AUTO as
## round as the legs allow. A corner takes at most half of each leg it shares with another corner and nine tenths of a
## leg that ends at a line end or a sharp vertex (an AUTO corner takes what the fixed corners left), so corners never overlap and the curve stays continuous when points move together.
## `curve(pts, radii)` answers the dense curve {p, tin, tout (unit tangents into and out of each point: they differ only
## at a crease), s (arc length), turn (turning so far, creases left out), crease (dense indices of the sharp vertices),
## mid (dense index of each interior vertex: the middle of its corner, or the vertex itself when sharp)}.
## Units: metres. No class_name: loaded by path.
extends RefCounted

const K_REACH := 2.12
## Samples per corner (CORNER_N + 1 points, t = 0..1 even): fixed, so a curve that moves smoothly samples smoothly.
const CORNER_N := 16
## A fine curve (a body line, built once per body) refines its corners until no step turns more than this.
const FINE_TURN := deg_to_rad(1.0)
const AUTO := -1.0
## The blend of smin when none is given: a share of the smaller value.
const SMIN_K := 0.3
## The share of a leg an AUTO corner may take next to a fixed one (a sliver of straight line stays).
const AUTO_FILL := 0.98
## The quartic Bernstein weights and their derivatives at the CORNER_N + 1 samples (built once).
static var _w: Array[PackedFloat32Array] = []
static var _dw: Array[PackedFloat32Array] = []


static func _weights() -> void:
	if not _w.is_empty():
		return
	for i in CORNER_N + 1:
		var t := float(i) / CORNER_N
		var u := 1.0 - t
		_w.append(PackedFloat32Array([u * u * u * u, 4.0 * t * u * u * u, 6.0 * t * t * u * u, 4.0 * t * t * t * u, t * t * t * t]))
		# B'(t) = 4 sum C(3, i) t^i u^(3 - i) (P[i + 1] - P[i]) as weights on P0..P4
		var b := PackedFloat32Array([u * u * u, 3.0 * t * u * u, 3.0 * t * t * u, t * t * t])
		_dw.append(PackedFloat32Array([-4.0 * b[0], 4.0 * (b[0] - b[1]), 4.0 * (b[1] - b[2]), 4.0 * (b[2] - b[3]), 4.0 * b[3]]))


## The corner reaches of every vertex: x along its incoming leg, y along its outgoing one (0 at the two ends and at
## sharp vertices). `fixed` (optional, one per vertex): reaches given outright (x and y >= 0), for the asymmetric end
## corners of a body's lines (one reach onto the end face, one along the length, so every line's end corner runs over
## the same length and the points of a section move together).
static func reaches(pts: PackedVector2Array, radii: PackedFloat32Array, fixed := PackedVector2Array()) -> PackedVector2Array:
	var n := pts.size()
	var d := PackedVector2Array()
	d.resize(n)
	var auto := PackedByteArray()
	auto.resize(n)
	for i in range(1, n - 1):
		if not fixed.is_empty() and fixed[i].x >= 0.0:
			var la0 := pts[i - 1].distance_to(pts[i])
			var lb0 := pts[i + 1].distance_to(pts[i])
			d[i] = Vector2(minf(fixed[i].x, la0 * 0.9), minf(fixed[i].y, lb0 * 0.9))
			continue
		var a := (pts[i - 1] - pts[i])
		var b := (pts[i + 1] - pts[i])
		var la := a.length()
		var lb := b.length()
		if la < 1e-7 or lb < 1e-7:
			continue
		var turn := PI - acos(clampf(a.dot(b) / (la * lb), -1.0, 1.0))
		var r := radii[i]
		if turn < 1e-5 or r == 0.0:
			continue
		if r < 0.0:
			auto[i] = 1
			continue
		# half of a leg shared with another corner, most of a leg that ends at a line end or a sharp vertex
		var ca := la * (0.9 if i == 1 or radii[i - 1] == 0.0 else 0.5)
		var cb := lb * (0.9 if i == n - 2 or radii[i + 1] == 0.0 else 0.5)
		var w := smin(K_REACH * r * tan(turn * 0.5), smin(ca, cb))
		d[i] = Vector2(w, w)
	for i in range(1, n - 1):
		if auto[i] == 0:
			continue
		var la := pts[i - 1].distance_to(pts[i])
		var lb := pts[i + 1].distance_to(pts[i])
		var ca := (la - d[i - 1].y) * AUTO_FILL if auto[i - 1] == 0 else la * 0.5
		var cb := (lb - d[i + 1].x) * AUTO_FILL if auto[i + 1] == 0 else lb * 0.5
		var w := maxf(0.0, smin(ca, cb))
		d[i] = Vector2(w, w)
	return d


## A smooth minimum (never over the hard one): two limits on a corner's reach hand over without a kink, so the
## corners of a section change smoothly from station to station (a hard min puts a kink across the stripes).
static func smin(a: float, b: float, blend := -1.0) -> float:
	var k := blend if blend > 0.0 else SMIN_K * maxf(minf(absf(a), absf(b)), 1e-6)
	var h := maxf(k - absf(a - b), 0.0) / k
	return minf(a, b) - h * h * k * 0.25


## The dense curve of a polyline with G2 corners (see the header).
static func curve(pts: PackedVector2Array, radii: PackedFloat32Array, fixed := PackedVector2Array(), fine := false) -> Dictionary:
	_weights()
	var n := pts.size()
	var d := reaches(pts, radii, fixed)
	var p := PackedVector2Array()
	var tin := PackedVector2Array()
	var tout := PackedVector2Array()
	var crease := PackedInt32Array()
	var mid := PackedInt32Array()
	mid.resize(n)
	mid.fill(-1)
	var first := (pts[1] - pts[0]).normalized()
	p.append(pts[0])
	tin.append(first)
	tout.append(first)
	for i in range(1, n - 1):
		var b := pts[i]
		var a := (pts[i - 1] - b).normalized()
		var c := (pts[i + 1] - b).normalized()
		if d[i].x <= 0.0 or d[i].y <= 0.0:
			# a sharp vertex (or no turn): one point, its two tangents
			if (-a).dot(c) < 0.99999:
				crease.append(p.size())
			mid[i] = p.size()
			p.append(b)
			tin.append(-a)
			tout.append(c)
			continue
		var q := [b + a * d[i].x, b + a * (d[i].x * 0.5), b, b + c * (d[i].y * 0.5), b + c * d[i].y]
		if fine:
			_fine_corner(q, p, tin, tout)
			mid[i] = p.size() - 1
			continue
		mid[i] = p.size() + CORNER_N / 2
		for k in CORNER_N + 1:
			var w := _w[k]
			var dw := _dw[k]
			p.append(q[0] * w[0] + q[1] * w[1] + q[2] * w[2] + q[3] * w[3] + q[4] * w[4])
			var tg: Vector2 = q[0] * dw[0] + q[1] * dw[1] + q[2] * dw[2] + q[3] * dw[3] + q[4] * dw[4]
			tg = tg.normalized() if tg.length_squared() > 1e-16 else (c - a).normalized()
			tin.append(tg)
			tout.append(tg)
	var last := (pts[n - 1] - pts[n - 2]).normalized()
	p.append(pts[n - 1])
	tin.append(last)
	tout.append(last)
	# arc length and turning (a crease's own turn is left out: the feature strip carries it)
	var s := PackedFloat32Array()
	var turn := PackedFloat32Array()
	s.resize(p.size())
	turn.resize(p.size())
	for k in range(1, p.size()):
		s[k] = s[k - 1] + p[k].distance_to(p[k - 1])
		turn[k] = turn[k - 1] + absf(tout[k - 1].angle_to(tin[k]))
	return {"p": p, "tin": tin, "tout": tout, "s": s, "turn": turn, "crease": crease, "mid": mid}


## A corner sampled at t from 0 to 1, halving every step that turns more than FINE_TURN (the asymmetric end corners
## of a body line turn fast near their short leg).
static func _fine_corner(q: Array, p: PackedVector2Array, tin: PackedVector2Array, tout: PackedVector2Array) -> void:
	var ts := PackedFloat32Array()
	for k in CORNER_N + 1:
		ts.append(float(k) / CORNER_N)
	for depth in 10:
		var nxt := PackedFloat32Array()
		var split := false
		nxt.append(ts[0])
		for k in range(1, ts.size()):
			var a: Vector2 = _bez(q, ts[k - 1])[1]
			var b: Vector2 = _bez(q, ts[k])[1]
			if absf(a.angle_to(b)) > FINE_TURN:
				nxt.append((ts[k - 1] + ts[k]) * 0.5)
				split = true
			nxt.append(ts[k])
		ts = nxt
		if not split:
			break
	for t in ts:
		var r := _bez(q, t)
		p.append(r[0])
		tin.append(r[1])
		tout.append(r[1])


## A quartic Bezier's point and unit tangent at t.
static func _bez(q: Array, t: float) -> Array:
	var u := 1.0 - t
	var pos: Vector2 = q[0] * (u * u * u * u) + q[1] * (4.0 * t * u * u * u) + q[2] * (6.0 * t * t * u * u) + q[3] * (4.0 * t * t * t * u) + q[4] * (t * t * t * t)
	var d: Vector2 = ((q[1] as Vector2) - q[0]) * (u * u * u) + ((q[2] as Vector2) - q[1]) * (3.0 * t * u * u) + ((q[3] as Vector2) - q[2]) * (3.0 * t * t * u) + ((q[4] as Vector2) - q[3]) * (t * t * t)
	if d.length_squared() < 1e-18:
		d = (q[4] as Vector2) - q[0]
	return [pos, d.normalized()]


## The curve with its first and last `cut` points dropped (a line's virtual end legs).
static func trim(c: Dictionary, cut_front: int, cut_back: int) -> Dictionary:
	var n: int = (c.p as PackedVector2Array).size()
	var a := cut_front
	var b := n - cut_back
	var out := {}
	for k: String in ["p", "tin", "tout", "s", "turn"]:
		out[k] = (c[k] as Variant).slice(a, b)
	var s: PackedFloat32Array = out.s
	var tu: PackedFloat32Array = out.turn
	var s0 := s[0]
	var t0 := tu[0]
	for i in s.size():
		s[i] -= s0
		tu[i] -= t0
	out.s = s
	out.turn = tu
	var cr := PackedInt32Array()
	for k: int in c.crease:
		if k >= a and k < b:
			cr.append(k - a)
	out["crease"] = cr
	return out


## Values of a curve that runs forward in x (a line over z): y at each x of `xs` (sorted ascending), a cubic Hermite
## between the dense points on their own tangents (linear would turn the slope in steps of a degree at every dense
## point: a stair in the stripe test along the body); x outside the curve takes its end value.
static func values_at(c: Dictionary, xs: PackedFloat32Array) -> PackedFloat32Array:
	var p: PackedVector2Array = c.p
	var ti: PackedVector2Array = c.tin
	var to: PackedVector2Array = c.tout
	var out := PackedFloat32Array()
	out.resize(xs.size())
	var k := 0
	var n := p.size()
	for i in xs.size():
		var x := xs[i]
		while k < n - 2 and p[k + 1].x < x:
			k += 1
		var a := p[k]
		var b := p[k + 1]
		if x <= a.x and k == 0:
			out[i] = a.y
		elif x >= b.x:
			out[i] = b.y
		else:
			out[i] = _hermite_y(a, b, to[k], ti[k + 1], x)
	return out


## y of the Hermite segment from a to b (unit tangents ta, tb scaled by the chord) where its x is `x` (a <= x <= b in
## x): Newton on x(f) from the linear guess, kept inside the segment.
static func _hermite_y(a: Vector2, b: Vector2, ta: Vector2, tb: Vector2, x: float) -> float:
	var dx := b.x - a.x
	if dx < 1e-7:
		return lerpf(a.y, b.y, 0.5)
	var L := a.distance_to(b)
	var m0 := ta * L
	var m1 := tb * L
	# a tangent that would fold x back (a crease, or a turn too fast for the chord) falls back to the chord
	if m0.x < 0.0 or m1.x < 0.0 or m0.x > 3.0 * dx or m1.x > 3.0 * dx:
		return lerpf(a.y, b.y, (x - a.x) / dx)
	var f := (x - a.x) / dx
	for it in 6:
		var f2 := f * f
		var f3 := f2 * f
		var xf := (2.0 * f3 - 3.0 * f2 + 1.0) * a.x + (f3 - 2.0 * f2 + f) * m0.x + (-2.0 * f3 + 3.0 * f2) * b.x + (f3 - f2) * m1.x
		var dxf := (6.0 * f2 - 6.0 * f) * a.x + (3.0 * f2 - 4.0 * f + 1.0) * m0.x + (-6.0 * f2 + 6.0 * f) * b.x + (3.0 * f2 - 2.0 * f) * m1.x
		if absf(dxf) < 1e-9:
			break
		f = clampf(f - (xf - x) / dxf, 0.0, 1.0)
	var g2 := f * f
	var g3 := g2 * f
	return (2.0 * g3 - 3.0 * g2 + 1.0) * a.y + (g3 - 2.0 * g2 + f) * m0.y + (-2.0 * g3 + 3.0 * g2) * b.y + (g3 - g2) * m1.y


## The position and unit tangent at arc length `at` (clamped to the curve), with a walking hint: answers
## [position, tangent, hint]. On a segment that starts at a crease the tangent is the crease's outgoing one.
static func at_arc(c: Dictionary, at: float, hint: int) -> Array:
	var s: PackedFloat32Array = c.s
	var p: PackedVector2Array = c.p
	var n := s.size()
	var k := clampi(hint, 0, n - 2)
	while k > 0 and s[k] > at:
		k -= 1
	while k < n - 2 and s[k + 1] < at:
		k += 1
	var f := clampf((at - s[k]) / maxf(s[k + 1] - s[k], 1e-9), 0.0, 1.0)
	var t: Vector2 = ((c.tout[k] as Vector2).lerp(c.tin[k + 1], f)).normalized()
	return [p[k].lerp(p[k + 1], f), t, k]

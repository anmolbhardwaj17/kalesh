## Shared parts of the library props (P2-156, docs/ARCHITECTURE.md "Library props"): steel sections, bolts, rounded
## outlines and sagging lines that several kinds draw with prop_mesh.gd (a billboard's angle iron lattice, a pole's
## cross arms, a stall's ropes). Pure helpers on a prop_mesh builder; nothing here is drawn at runtime.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")


## The frame of a member from a to b: +Y along it, +Z towards `hint` (projected square to it), +X the third axis.
static func along(a: Vector3, b: Vector3, hint := Vector3.UP) -> Transform3D:
	var y := (b - a).normalized()
	var h := hint
	if absf(y.dot(h.normalized())) > 0.95:
		h = Vector3.FORWARD if absf(y.dot(Vector3.FORWARD)) < 0.95 else Vector3.RIGHT
	var z := (h - y * y.dot(h)).normalized()
	var x := y.cross(z).normalized()
	return Transform3D(Basis(x, y, z), a)


## An angle iron (L section, legs `leg` wide and `t` thick) from a to b, its heel on the line and its legs along +X and
## +Z of `along(a, b, hint)`: two strips that meet at the heel, never in one plane.
static func angle(m: PM, a: Vector3, b: Vector3, leg: float, t: float, hint := Vector3.UP) -> void:
	var l := a.distance_to(b)
	m.push(along(a, b, hint))
	m.box(Vector3(t, 0.0, 0.0), Vector3(leg, l, t), 0.0, true, true)
	m.box(Vector3(0.0, 0.0, 0.0), Vector3(t, l, leg), 0.0, true, true)
	m.pop()


## A rectangular hollow section or flat bar (w across +X, d across +Z) from a to b, edges chamfered by `e`.
static func bar(m: PM, a: Vector3, b: Vector3, w: float, d: float, e := 0.0, hint := Vector3.UP) -> void:
	var l := a.distance_to(b)
	m.push(along(a, b, hint))
	m.box(Vector3(-w * 0.5, 0.0, -d * 0.5), Vector3(w * 0.5, l, d * 0.5), e, true, true)
	m.pop()


## A rounded rectangle w by h centred on the origin (counter-clockwise, corner radius r in k steps a corner).
static func rounded_rect(w: float, h: float, r: float, k: int) -> PackedVector2Array:
	var out := PackedVector2Array()
	var cs := [Vector2(w * 0.5 - r, -h * 0.5 + r), Vector2(w * 0.5 - r, h * 0.5 - r), Vector2(-w * 0.5 + r, h * 0.5 - r), Vector2(-w * 0.5 + r, -h * 0.5 + r)]
	for c in 4:
		for j in k + 1:
			var a := -PI * 0.5 + PI * 0.5 * (c + float(j) / k)
			out.append((cs[c] as Vector2) + Vector2(cos(a), sin(a)) * r)
	return out


## A line hanging between a and b with a sag of `sag` metres at its middle (a parabola, close to a catenary at these
## spans), in `n` segments; `swing` pushes its middle sideways (a wire never hangs in a perfect plane).
static func sag(a: Vector3, b: Vector3, sag_m: float, n: int, swing := Vector3.ZERO) -> PackedVector3Array:
	var out := PackedVector3Array()
	for k in n + 1:
		var t := float(k) / n
		var bow := 4.0 * t * (1.0 - t)
		out.append(a.lerp(b, t) + Vector3(0.0, -sag_m * bow, 0.0) + swing * bow)
	return out


## A hex bolt head (6 sides) on a face: centre c, the face's outward normal d, across flats s, standing proud by h.
static func bolt(m: PM, c: Vector3, d: Vector3, s: float, h: float) -> void:
	m.push(along(c, c + d, Vector3.UP if absf(d.y) < 0.9 else Vector3.FORWARD))
	m.prism(6, s * 0.577, s * 0.577, 0.0, h, 0.0, false, 0.0, true)
	m.pop()


## The radius round a bundle of k strands of radius r laid round one another (P2-156 round 2): the game level's
## tube passes through the strands' crowns.
static func bundle_radius(k: int, r: float) -> float:
	return r / sin(PI / k) + r


## The k strands (radius r) of an aerial bundled cable laid round its centre line `path`, one turn every `lay`
## metres, each a round tube (a high build for the bake: the game level draws the bundle as one tube of
## bundle_radius()).
static func laid(m: PM, path: PackedVector3Array, k: int, r: float, lay: float) -> void:
	var rr := r / sin(PI / k)
	for s in k:
		var pts := PackedVector3Array()
		var along := 0.0
		for j in path.size():
			if j > 0:
				along += (path[j] - path[j - 1]).length()
			var tg := (path[mini(j + 1, path.size() - 1)] - path[maxi(j - 1, 0)]).normalized()
			var hint := Vector3.UP if absf(tg.y) < 0.9 else Vector3.RIGHT
			var n1 := tg.cross(hint).normalized()
			var n2 := tg.cross(n1).normalized()
			var a := TAU * along / lay + TAU * float(s) / k
			pts.append(path[j] + (n1 * cos(a) + n2 * sin(a)) * rr)
		m.tube(pts, r, 8, true)

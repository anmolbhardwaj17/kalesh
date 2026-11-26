## The shared pieces of the buildings inside the Red Fort (P2-364): a footprint's sides with their outward frame, wall
## panels with real openings (a reveal and a back wall, so a verandah or a window has depth at 2 m), cusped (multifoil)
## Mughal arches, round Victorian ones, parapets, chhajja eaves, pitched and hipped roofs over a footprint cut into
## rectangles, and the ground floods that wash a building at night. Every face frame: x along the side, y up, the
## side's plane at z = 0 and outside towards -z (parts.gd blind_arch). Called by fort_*.gd and red_fort_interior.gd.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const Ground := preload("res://world/landmarks/recipes/red_fort_ground.gd")
const Gate := preload("res://world/landmarks/recipes/red_fort_gate.gd")
const FloodLight := preload("res://world/landmarks/flood_light.gd")

## The sandstone of the fort and the lime, marble and paint of its buildings, from the dated photos
## (harness/design/reference/reality/lm_fort_*). P2-422 (owner 2026-11-26, his shots 28 to 30: "the inner walls also
## have color differences ... Some is very bright orange, some is a little dull"): the inside drew its own brighter
## orange (#9a5341) beside the wall's red-brown; every part of the fort now takes the one stone of red_fort_gate.gd.
const RED := Gate.RED
const RED_DARK := Gate.RED_DARK
const RED_LIGHT := Gate.RED_LIGHT
const LIME := Color("#eee8da")
const LIME_DIRTY := Color("#d8cdb3")
## (round 2: #f6f3ec read cream in the sun; the photos' marble is a cooler white)
const MARBLE := Color("#eeede7")
const MARBLE_SHADE := Color("#dcdad1")
const DADO := Color("#b39a78")
const SHADOW := Color("#3f342e")
const DEEP := Color("#2b2522")

## Sides shorter than this (m) are walls only.
const MIN_SIDE := 2.2


## A footprint (a ring of [x, z]) as a clean polygon: points nearer than 0.6 m merged, nearly straight corners dropped.
static func poly(ring: Array) -> PackedVector2Array:
	var p := PackedVector2Array()
	for q: Array in ring:
		var v := Vector2(float(q[0]), float(q[1]))
		if p.is_empty() or p[p.size() - 1].distance_to(v) > 0.6:
			p.append(v)
	if p.size() > 3 and p[0].distance_to(p[p.size() - 1]) < 0.6:
		p.remove_at(p.size() - 1)
	var changed := true
	while changed and p.size() > 3:
		changed = false
		for i in p.size():
			var a := p[(i - 1 + p.size()) % p.size()]
			var b := p[i]
			var c := p[(i + 1) % p.size()]
			if absf((b - a).normalized().cross((c - b).normalized())) < 0.06 and (b - a).dot(c - b) > 0.0:
				p.remove_at(i)
				changed = true
				break
	return p


## The sides of a polygon: [{a, b, len, o (outward, x z), xf (face frame at a, y 0)}].
static func sides(p: PackedVector2Array) -> Array:
	var out := []
	var area := KitMesh._area(p)
	for k in p.size():
		var a := p[k]
		var b := p[(k + 1) % p.size()]
		var len := a.distance_to(b)
		if len < 0.05:
			continue
		var d := (b - a) / len
		# outward: a positive shoelace area in x, z runs clockwise seen from above (z south), as red_fort.gd _block
		var o := Vector2(d.y, -d.x) if area > 0.0 else Vector2(-d.y, d.x)
		var basis := Basis(Vector3.UP, atan2(-d.y, d.x))
		if (basis * Vector3(0, 0, -1)).dot(Vector3(o.x, 0, o.y)) < 0.0:
			basis = Basis(Vector3.UP, atan2(-d.y, d.x) + PI)
		# x of the frame runs from a to b or from b to a: start the frame at the end where x grows
		var start := a if (basis * Vector3.RIGHT).dot(Vector3(d.x, 0, d.y)) > 0.0 else b
		out.append({"a": a, "b": b, "len": len, "o": o, "xf": Transform3D(basis, Vector3(start.x, 0, start.y))})
	return out


## A pointed arch outline `w` wide (x right, y up, its foot at y 0): straight sides to `spring`, then two arcs that
## meet at the apex `rise` over the springing line. (Parts.pointed_arch puts its last arc point at x = 2 cx, not at the
## apex: with the rise over the half width its arcs cross at the top and the outline cannot be triangulated, so every
## opening cut from a wall vanished; its other users are left as they are, see the task's follow-ups.)
static func pointed(w: float, spring: float, rise: float, n := 8) -> PackedVector2Array:
	var hw := w * 0.5
	var cx := (rise * rise - hw * hw) / (2.0 * hw)
	var R := hw + cx
	var a_end := acos(clampf(-cx / R, -1.0, 1.0))
	var out := PackedVector2Array([Vector2(-hw, 0.0)])
	for k in n:
		var a := PI - (PI - a_end) * k / float(n)
		out.append(Vector2(cx + R * cos(a), spring + R * sin(a)))
	out.append(Vector2(0.0, spring + rise))
	for k in range(n - 1, -1, -1):
		var a := PI - (PI - a_end) * k / float(n)
		out.append(Vector2(-(cx + R * cos(a)), spring + R * sin(a)))
	out.append(Vector2(hw, 0.0))
	return out


## A cusped (multifoil) Mughal arch opening `w` wide, straight sides to `spring`, a pointed head `rise` high, cut into
## `lobes` foils whose cusps reach `depth` in (x right, y up, the opening's foot at y 0).
static func cusped(w: float, spring: float, rise: float, lobes: int, depth: float, n := 2) -> PackedVector2Array:
	var head := pointed(w, spring, rise, maxi(2, lobes * n / 2))
	# the head runs from the left springing (index 1) to the right one (size - 2): push each point towards the
	# middle of the springing line by the foil's depth (none at the foil's top, all at a cusp)
	var out := PackedVector2Array([head[0]])
	var m := head.size() - 2
	var c := Vector2(0, spring)
	for i in range(1, head.size() - 1):
		var t := float(i - 1) / float(maxi(1, m - 1))
		var f := 1.0 - absf(sin(PI * lobes * t))
		var q := head[i]
		out.append(q + (c - q).normalized() * depth * f * (0.0 if i == 1 or i == head.size() - 2 else 1.0))
	out.append(head[head.size() - 1])
	return out


## A round headed opening (Parts.round_arch) or a flat one (a lintel) when `round` is false.
static func opening(w: float, h: float, round: bool, n := 6) -> PackedVector2Array:
	if round:
		return Parts.round_arch(w, h - w * 0.5, n)
	return PackedVector2Array([Vector2(-w * 0.5, 0), Vector2(-w * 0.5, h), Vector2(w * 0.5, h), Vector2(w * 0.5, 0)])


## A wall panel `w` by `h` in the current frame (x from 0, y from 0, plane z = 0) with an opening (its outline from
## `shape`, centred at x = w / 2, its foot at `sill`) of `depth`: the panel round it, the reveal and the back wall. A
## sill of 0 is a doorway or a verandah. `back` colours the back wall (clear: none), `reveal` the reveal.
static func panel(m: KitMesh, w: float, h: float, shape: PackedVector2Array, sill: float, depth: float, wall: Color, reveal: Color, back: Color, lod: int) -> void:
	if lod >= 2 or shape.size() < 3:
		_quad(m, Vector3(0, 0, 0), Vector3(w, 0, 0), Vector3(w, h, 0), Vector3(0, h, 0), wall)
		return
	if lod == 1:
		# (round 1, the cost check) level 1: the wall whole and the opening drawn dark a centimetre in front of it
		_quad(m, Vector3(0, 0, 0), Vector3(w, 0, 0), Vector3(w, h, 0), Vector3(0, h, 0), wall)
		var dark := PackedVector2Array()
		for q in shape:
			dark.append(Vector2(q.x + w * 0.5, q.y + sill))
		m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, -0.01)))
		m.face(dark, back)
		m.pop()
		return
	var o := PackedVector2Array()
	for q in shape:
		o.append(Vector2(q.x + w * 0.5, q.y + sill))
	# the panel: below the sill a strip, then the panel with the opening cut from its foot
	if sill > 0.01:
		_quad(m, Vector3(0, 0, 0), Vector3(w, 0, 0), Vector3(w, sill, 0), Vector3(0, sill, 0), wall)
	var outline := PackedVector2Array([Vector2(0, sill)])
	outline.append_array(o)
	outline.append_array([Vector2(w, sill), Vector2(w, h), Vector2(0, h)])
	m.push(Transform3D(Basis.IDENTITY, Vector3.ZERO))
	m.face(outline, wall)
	m.pop()
	if lod == 1:
		m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, 0.02)))
		m.face(o, back)
		m.pop()
		return
	# the reveal: the opening's outline carried back `depth`, facing in (towards the opening's middle)
	var top := sill
	for q in o:
		top = maxf(top, q.y)
	var mid := Vector2(w * 0.5, sill + (top - sill) * 0.45)
	for k in o.size() - 1:
		var a := o[k]
		var b := o[k + 1]
		var inward := mid - (a + b) * 0.5
		_quad(m, Vector3(b.x, b.y, 0), Vector3(a.x, a.y, 0), Vector3(a.x, a.y, depth), Vector3(b.x, b.y, depth), reveal, Vector3(inward.x, inward.y, 0))
	# the floor of a raised opening (the sill's top) and the back wall
	if sill > 0.01:
		_quad(m, Vector3(o[0].x, sill, 0), Vector3(o[o.size() - 1].x, sill, 0), Vector3(o[o.size() - 1].x, sill, depth), Vector3(o[0].x, sill, depth), reveal.darkened(0.1), Vector3.UP)
	# (P2-364 round 2) a clear `back` (alpha 0): no back wall, a room stands behind the opening (red_fort_fittings.gd)
	if back.a > 0.0:
		m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, depth)))
		m.face(o, back)
		m.pop()


## The colliders of a footprint from y0 to y1: one box per rectangle of `rects` (a cross of wings is its wings, so
## the player walks into the corners between them; a hull would stand an unseen wall there).
static func solids(m: KitMesh, p: PackedVector2Array, y0: float, y1: float) -> void:
	if not m.collide:
		return
	for r: Dictionary in rects(p):
		var u: Vector2 = r.u
		var c: Vector2 = r.c
		m.solid(Vector3(c.x, (y0 + y1) * 0.5, c.y), Vector3(float(r.lu), y1 - y0, float(r.lv)), atan2(-u.y, u.x))


## A quad whose facing is worked out from its corners, or turned to face `want` when one is given.
static func _quad(m: KitMesh, a: Vector3, b: Vector3, c: Vector3, d: Vector3, col: Color, want := Vector3(0, 0, -1)) -> void:
	if want.length_squared() < 1e-6:
		want = Vector3(0, 0, -1)
	if (b - a).cross(c - a).dot(want) >= 0.0:
		m.quad(a, b, c, d, col)
	else:
		m.quad(d, c, b, a, col)


## A band (a string course, a frame round an arch) of the outline `shape` widened by `band`, proud of the face by
## `proud`: drawn as the ring between the outline and the widened one.
static func arch_band(m: KitMesh, x: float, y: float, shape: PackedVector2Array, wide: PackedVector2Array, proud: float, col: Color) -> void:
	var ring := PackedVector2Array(wide)
	for k in range(shape.size() - 1, -1, -1):
		ring.append(shape[k])
	m.push(Transform3D(Basis.IDENTITY, Vector3(x, y, -proud)))
	m.face(ring, col)
	m.pop()


## A string course or a cornice along a polygon at height y: a box per side, `h` tall, `out` proud of the wall.
static func course(m: KitMesh, sides_: Array, y: float, h: float, out: float, col: Color) -> void:
	for s: Dictionary in sides_:
		var len: float = s.len
		if len < 0.5:
			continue
		var o: Vector2 = s.o
		var mid: Vector2 = (s.a + s.b) * 0.5 + o * (out * 0.5)
		var d: Vector2 = (s.b - s.a) / len
		m.box(Vector3(mid.x, y + h * 0.5, mid.y), Vector3(len + out, h, out), col, atan2(-d.y, d.x), true, false)


## A parapet round a flat roof: a low wall per side `h` tall, `t` thick, set in from the wall face.
static func parapet(m: KitMesh, sides_: Array, y: float, h: float, t: float, col: Color) -> void:
	for s: Dictionary in sides_:
		var len: float = s.len
		if len < 0.5:
			continue
		var o: Vector2 = s.o
		var mid: Vector2 = (s.a + s.b) * 0.5 - o * (t * 0.5)
		var d: Vector2 = (s.b - s.a) / len
		m.box(Vector3(mid.x, y + h * 0.5, mid.y), Vector3(maxf(0.1, len - t), h, t), col, atan2(-d.y, d.x), false, false)


## A chhajja: the thin sloped stone eave of a Mughal building round a polygon at height y, `out` proud, its underside
## drawn (it is seen from below).
static func chhajja(m: KitMesh, p: PackedVector2Array, y: float, out: float, col: Color, lod: int) -> void:
	var grown := Geometry2D.offset_polygon(p, out, Geometry2D.JOIN_MITER)
	if grown.size() != 1:
		return
	var g: PackedVector2Array = grown[0]
	var t := 0.22 if lod <= 1 else 0.3
	m.prism(g, y, y + t, col, col.lightened(0.04), false)
	m.cap(g, y, col.darkened(0.25), false)


## The footprint cut into rectangles along its main axis (a scan across it at every corner): [{c (x z), u (axis unit,
## x z), lu (length along u), lv (width)}]. A cross or an L of wings comes out as its wings, each roofed on its own.
static func rects(p: PackedVector2Array) -> Array:
	# the main axis: the longest side's direction
	var best := 0.0
	var u := Vector2.RIGHT
	for k in p.size():
		var e := p[(k + 1) % p.size()] - p[k]
		if e.length() > best:
			best = e.length()
			u = e.normalized()
	var v := Vector2(-u.y, u.x)
	var loc := PackedVector2Array()
	for q in p:
		loc.append(Vector2(q.dot(u), q.dot(v)))
	var us := []
	for q in loc:
		var hit := false
		for x: float in us:
			if absf(x - q.x) < 1.5:
				hit = true
		if not hit:
			us.append(q.x)
	us.sort()
	var raw := []
	for i in us.size() - 1:
		var u0: float = us[i]
		var u1: float = us[i + 1]
		if u1 - u0 < 1.0:
			continue
		var um := (u0 + u1) * 0.5
		# where the line u = um crosses the outline
		var xs := []
		for k in loc.size():
			var a := loc[k]
			var b := loc[(k + 1) % loc.size()]
			if (a.x - um) * (b.x - um) < 0.0:
				xs.append(a.y + (b.y - a.y) * (um - a.x) / (b.x - a.x))
		xs.sort()
		for j in range(0, xs.size() - 1, 2):
			raw.append([u0, u1, float(xs[j]), float(xs[j + 1])])
	# runs of the same width join into one rectangle
	var merged := []
	for r: Array in raw:
		var joined := false
		for q: Array in merged:
			if absf(float(q[1]) - float(r[0])) < 0.05 and absf(float(q[2]) - float(r[2])) < 1.2 and absf(float(q[3]) - float(r[3])) < 1.2:
				q[1] = r[1]
				joined = true
				break
		if not joined:
			merged.append(r.duplicate())
	var out := []
	for q: Array in merged:
		var cu := (float(q[0]) + float(q[1])) * 0.5
		var cv := (float(q[2]) + float(q[3])) * 0.5
		out.append({"c": u * cu + v * cv, "u": u, "lu": float(q[1]) - float(q[0]), "lv": float(q[3]) - float(q[2])})
	return out


## A pitched roof over a rectangle (rects) from eaves at y: the ridge along its long side, `pitch` the slope (rise per
## m), `over` the overhang, hipped ends when `hip` (else gables, drawn in `gable_col`). Faces of the slopes in `col`.
static func roof(m: KitMesh, r: Dictionary, y: float, pitch: float, over: float, hip: bool, col: Color, gable_col: Color) -> void:
	var u: Vector2 = r.u
	var lu: float = r.lu
	var lv: float = r.lv
	if lv > lu:
		u = Vector2(-u.y, u.x)
		var t := lu
		lu = lv
		lv = t
	var v := Vector2(-u.y, u.x)
	var c: Vector2 = r.c
	var hu := lu * 0.5 + over
	var hv := lv * 0.5 + over
	var rise := lv * 0.5 * pitch
	var ridge := hu - (hv if hip else 0.0)
	# the slope passes through the wall's top line: the eaves hang `over` out and that much lower
	var drop := over * pitch
	var P := func(a: float, b: float, h: float) -> Vector3:
		var q := c + u * a + v * b
		return Vector3(q.x, y + h, q.y)
	var e00: Vector3 = P.call(-hu, -hv, -drop)
	var e10: Vector3 = P.call(hu, -hv, -drop)
	var e11: Vector3 = P.call(hu, hv, -drop)
	var e01: Vector3 = P.call(-hu, hv, -drop)
	var r0: Vector3 = P.call(-ridge, 0.0, rise)
	var r1: Vector3 = P.call(ridge, 0.0, rise)
	_quad(m, e00, e10, r1, r0, col, Vector3(-v.x, 1.0, -v.y))
	_quad(m, e11, e01, r0, r1, col, Vector3(v.x, 1.0, v.y))
	if hip:
		_tri(m, e10, e11, r1, col, Vector3(u.x, 1, u.y))
		_tri(m, e01, e00, r0, col, Vector3(-u.x, 1, -u.y))
	else:
		# the gable walls stand in the wall plane (no overhang): from the eaves line up to the ridge
		var g0: Vector3 = P.call(-lu * 0.5, -lv * 0.5, 0.0)
		var g1: Vector3 = P.call(-lu * 0.5, lv * 0.5, 0.0)
		var g2: Vector3 = P.call(-lu * 0.5, 0.0, rise)
		var h0: Vector3 = P.call(lu * 0.5, -lv * 0.5, 0.0)
		var h1: Vector3 = P.call(lu * 0.5, lv * 0.5, 0.0)
		var h2: Vector3 = P.call(lu * 0.5, 0.0, rise)
		_tri(m, g0, g1, g2, gable_col, Vector3(-u.x, 0, -u.y))
		_tri(m, h0, h1, h2, gable_col, Vector3(u.x, 0, u.y))


## A triangle turned to face `want`.
static func _tri(m: KitMesh, a: Vector3, b: Vector3, c: Vector3, col: Color, want: Vector3) -> void:
	if (b - a).cross(c - a).dot(want) >= 0.0:
		m.tri(a, b, c, col)
	else:
		m.tri(a, c, b, col)


## Ground floods along the front of a building at night (the look washes its part, landmarks.gd `flood`): one every
## `every` m along the side, `out` m in front of it, aimed at the face `up` m high. Lens in the glow material.
static func floods(m: KitMesh, s: Dictionary, y: float, every: float, out: float, up: float) -> void:
	var len: float = s.len
	var n := maxi(1, int(len / every))
	var o: Vector2 = s.o
	for i in n:
		var p: Vector2 = s.a.lerp(s.b, (i + 0.5) / float(n))
		var foot := Vector3(p.x + o.x * out, y, p.y + o.y * out)
		Ground.wall_flood(m, foot, Vector3(p.x, y + up, p.y))


## (P2-441, owner walk 2026-11-26: "some buildings are just lit up, you don't know where the light source is") Ground
## floods round every side of a washed building's footprint `ring` (floods()), not only its front: every side `min_len`
## m or longer gets one every `every` m, `out` m out, aimed `up` m up the face; each side noted as washed
## (flood_light.gd). The footprint's corners in the landmark's frame.
static func floods_round(m: KitMesh, ring: Array, y: float, every: float, out: float, up: float, min_len := 8.0) -> void:
	var pl := poly(ring)
	if pl.size() < 3:
		return
	# the outward normal of each side: the ring's turn (clockwise or not, in x and z)
	var turn := 1.0 if Geometry2D.is_polygon_clockwise(pl) else -1.0
	for k in pl.size():
		var a := pl[k]
		var b := pl[(k + 1) % pl.size()]
		var len := a.distance_to(b)
		if len < min_len:
			continue
		var d := (b - a) / len
		var o := Vector2(-d.y, d.x) * turn
		# (the outward side is the one away from the footprint's middle)
		var mid := (a + b) * 0.5
		var c := Vector2.ZERO
		for q in pl:
			c += q
		c /= float(pl.size())
		if o.dot(mid - c) < 0.0:
			o = -o
		floods(m, {"a": a, "b": b, "len": len, "o": o}, y, every, out, up)
		FloodLight.note_face(m, Vector3(a.x, y, a.y), Vector3(b.x, y, b.y))

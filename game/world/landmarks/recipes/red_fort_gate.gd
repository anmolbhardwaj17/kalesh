## The Red Fort's gates and what stands in front of them (P2-311; owner note 2026-11-22, inbox mmwqts63j: "the way it
## looks from front is not correct"). Read against the dated photos of the front: target board pd01_day_p2 (the
## forecourt, 2023-11-29), pd01_day_p1 (from the Chowk, 2024-11-06) and the area sheet's C11 and C13
## (harness/design/areas/red_fort_surroundings.md). From the forecourt the Lahori Gate shows over its barbican: a long
## crenellated screen wall with a round bastion and a red domed chhatri at each front corner, a grass bank behind its
## parapet, then the gate: two octagonal towers with tiers of blind arches crowned by domed chhatris, between them the
## face with its tall iwan and a row of arch panels, over it the gallery of seven small white domes on an arcade with
## a slender minaret at each end, and the national flag.
## - A gate stands on its own footprint (the Lahori Gate's is the registry pad, harness/data/landmarks/red_fort.json
##   `pad`): its front on the footprint's outer edge, as wide as that edge. It was placed on the wall point nearest its
##   middle, which for the Lahori Gate was a corner of the barbican's courtyard, 16 m off its pad.
## - The barbican (a fort block standing in front of a gate) is a block of its own height, half the city wall's (the
##   photo's ratio), never a wall run at the city wall's 33 m, which hid the whole gate from the forecourt.
## - The fort's small buildings out on the forecourt and the Lal Qila ground (ticket and security rooms) are low
##   sandstone lodges, never 11 m crenellated rampart blocks.
## Gate frames: x along the wall, -z the outward normal, y up from the gate's ground.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")

## The barbican's crest over its ground as a share of the city wall's: 11 to 12 m against the 21 m the wall shows
## over the forecourt in pd01_day_p2. The game's wall keeps the registry's 33 m (the moat is not cut), so the barbican
## follows the ratio and the gate shows over it as in the photo.
const BARBICAN_SHARE := 0.5
## A wall run or block stands in front of a gate when no point lies more than this far behind its front line (m) and
## all lie within its half width plus REACH_M of the front's middle.
const FRONT_SLACK_M := 4.0
const REACH_M := 80.0
## A block in front of a gate is its barbican from this footprint area (m2); smaller ones are its guard rooms.
const BARBICAN_MIN_M2 := 1000.0
## A block this far out past the nearest wall line (m) stands on the open ground outside the fort.
const OUTSIDE_M := 12.0
## The lodges on the open ground: walls over the plinth (m), a single storey and its parapet.
const LODGE_H := 3.6
const LODGE := Color("#855246")
const LODGE_DARK := Color("#683b2e")
const LODGE_LIGHT := Color("#956353")
const GRASS := Color("#6c7642")
const GRASS_DRY := Color("#857f50")
const EARTH := Color("#76604a")


## The gates of the kit, each read from its own footprint: {front (the middle of its outer edge), c (its middle), at
## (= front, what the wall runs keep clear of), dir (along the wall), out (outward normal), w, d, h (the city wall's
## height there), y (its ground), scale, half (wall pieces this near `at` are left to the gate), name, ring}.
static func frames(kit: Dictionary) -> Array:
	var out := []
	for g: Dictionary in kit.get("gates", []):
		var ring := _poly(g.get("ring", []))
		if ring.size() < 3:
			continue
		var c := Vector2.ZERO
		for p in ring:
			c += p
		c /= float(ring.size())
		# the front: the edge whose outward normal looks most away from the fort's middle (the kit's origin)
		var away := c.normalized()
		var best := -INF
		var fa := Vector2.ZERO
		var fb := Vector2.ZERO
		var n := Vector2.ZERO
		for i in ring.size():
			var a := ring[i]
			var b := ring[(i + 1) % ring.size()]
			if a.distance_to(b) < 2.0:
				continue
			var e := (b - a).normalized()
			var en := Vector2(e.y, -e.x)
			if en.dot((a + b) * 0.5 - c) < 0.0:
				en = -en
			if en.dot(away) > best:
				best = en.dot(away)
				fa = a
				fb = b
				n = en
		if best == -INF:
			continue
		var front := (fa + fb) * 0.5
		var depth := 0.0
		for p in ring:
			depth = maxf(depth, (front - p).dot(n))
		var name := str(g.get("name", ""))
		var s := 1.0 if name.contains("Lahori") else 0.85
		var w := maxf(30.0 * s, fa.distance_to(fb))
		var d := maxf(18.0 * s, depth)
		out.append({"front": front, "c": front - n * d * 0.5, "at": front, "dir": (fb - fa).normalized(), "out": n, "w": w, "d": d,
			"h": _wall_h(kit, front), "y": float(g.get("base", 0.0)), "scale": s, "half": maxf(w * 0.5 + 2.0, 17.0 * s + 2.0), "name": name, "ring": ring})
	return out


## The city wall's height at p: the nearest wall piece's (33 m on the city side when none is near).
static func _wall_h(kit: Dictionary, p: Vector2) -> float:
	var best := 60.0
	var h := 33.0
	for run: Dictionary in kit.get("walls", []):
		var pts: Array = run.pts
		for i in pts.size() - 1:
			var a := Vector2(float(pts[i][0]), float(pts[i][2]))
			var b := Vector2(float(pts[i + 1][0]), float(pts[i + 1][2]))
			var dd := Geometry2D.get_closest_point_to_segment(p, a, b).distance_to(p)
			if dd < best:
				best = dd
				h = maxf(float(run.h[i]), float(run.h[i + 1]))
	return h


static func _poly(ring: Array) -> PackedVector2Array:
	var out := PackedVector2Array()
	for q: Array in ring:
		out.append(Vector2(float(q[0]), float(q[1])))
	return out


## The gate whose front these points all stand in front of (the barbican), or -1.
static func _in_front(pts: PackedVector2Array, gates: Array) -> int:
	if pts.is_empty():
		return -1
	for k in gates.size():
		var g: Dictionary = gates[k]
		var f: Vector2 = g.front
		var n: Vector2 = g.out
		var ok := true
		for p in pts:
			if (p - f).dot(n) < -FRONT_SLACK_M or p.distance_to(f) > float(g.w) * 0.5 + REACH_M:
				ok = false
				break
		if ok:
			return k
	return -1


## The gate a wall run is the barbican of (every point in front of its front line), or -1.
static func barbican_run(run: Dictionary, gates: Array) -> int:
	var pts := PackedVector2Array()
	for q: Array in run.get("pts", []):
		pts.append(Vector2(float(q[0]), float(q[2])))
	return _in_front(pts, gates)


## The gate a block is the barbican of (in front of its front line, at least BARBICAN_MIN_M2), or -1.
static func barbican_of(b: Dictionary, gates: Array) -> int:
	if str(b.get("kind", "")) != "rampart":
		return -1
	var poly := _poly(b.get("ring", []))
	if poly.size() < 3 or absf(KitMesh._area(poly)) < BARBICAN_MIN_M2:
		return -1
	return _in_front(poly, gates)


## True when a rampart block stands on the open ground outside the fort: its middle more than OUTSIDE_M out past the
## nearest piece of the city wall (`runs`, the barbicans left out) and clear of every gate.
static func outside(b: Dictionary, runs: Array, gates: Array) -> bool:
	if str(b.get("kind", "")) != "rampart":
		return false
	var poly := _poly(b.get("ring", []))
	if poly.size() < 3:
		return false
	var c := Vector2.ZERO
	for p in poly:
		c += p
	c /= float(poly.size())
	for g: Dictionary in gates:
		if c.distance_to(g.front) < float(g.w) * 0.5 + OUTSIDE_M:
			return false
	var best := INF
	var side := 0.0
	for run: Dictionary in runs:
		var pts: Array = run.pts
		for i in pts.size() - 1:
			var a := Vector2(float(pts[i][0]), float(pts[i][2]))
			var b2 := Vector2(float(pts[i + 1][0]), float(pts[i + 1][2]))
			if a.distance_to(b2) < 0.01:
				continue
			var q := Geometry2D.get_closest_point_to_segment(c, a, b2)
			var dd := q.distance_to(c)
			if dd < best:
				best = dd
				# outward as the wall pieces take it (red_fort.gd _run): away from the fort's middle
				var e := (b2 - a).normalized()
				var o := Vector2(e.y, -e.x)
				if o.dot((a + b2) * 0.5) < 0.0:
					o = -o
				side = (c - q).dot(o)
	return side > OUTSIDE_M


## A quad a b c d drawn to face `n` (the corners in either order round it).
static func _q(m: KitMesh, a: Vector3, b: Vector3, c: Vector3, d: Vector3, n: Vector3, col: Color) -> void:
	if (b - a).cross(c - a).dot(n) >= 0.0:
		m.quad(a, b, c, d, col)
	else:
		m.quad(d, c, b, a, col)


## A quad with a colour per corner drawn to face `n`.
static func _qc(m: KitMesh, a: Vector3, b: Vector3, c: Vector3, d: Vector3, n: Vector3, ca: Color, cb: Color, cc: Color, cd: Color) -> void:
	var z := Vector2.ZERO
	if (b - a).cross(c - a).dot(n) >= 0.0:
		m.quad_uv(a, b, c, d, z, z, z, z, ca, cb, cc, cd)
	else:
		m.quad_uv(d, c, b, a, z, z, z, z, cd, cc, cb, ca)


## The gate: the block with the passage, the iwan and arch panels on its face, two octagonal towers with chhatris,
## the gallery of seven white domes between its minarets, and the flag on the Lahori Gate.
static func gate(m: KitMesh, g: Dictionary, lod: int) -> void:
	var s: float = g.scale
	var out: Vector2 = g.out
	var c: Vector2 = g.c
	m.push(Transform3D(Basis(Vector3.UP, atan2(-out.x, -out.y)), Vector3(c.x, float(g.y), c.y)))
	var W: float = g.w
	var D: float = g.d
	var wall: float = g.h
	var red := Parts.RED
	var tr := 7.0 * s
	var tx := W * 0.5 - tr * 0.92
	# the towers' fronts on the footprint's outer edge, the face between them set back half a tower (pd01_day_p1)
	var fz := -D * 0.5
	var cz := fz + tr * 0.5
	# the face 8 m over the wall's crest, the towers 10 m: pd01_day_p2 shows them 5.5 and 7 m over a wall that stands
	# 21 m over the forecourt; the game's wall stands its full 33 m (the moat is not cut), so the gate keeps the photo's
	# proportion to it (times 1.45)
	var H := wall + 8.0 * s
	var passage := Parts.pointed_arch(7.0 * s, 8.0 * s, 4.0 * s, 8 if lod <= 1 else 4)
	var was := m.collide
	m.collide = false
	m.push(Transform3D(Basis.IDENTITY, Vector3(0, -0.6, cz)))
	m.extrude(Parts.wall_with_opening(W - tr, H + 0.6, passage), D * 0.5 - cz, red)
	m.pop()
	m.collide = was
	var bz := (cz + D * 0.5) * 0.5
	for xs in [-1.0, 1.0]:
		m.solid(Vector3(xs * (W * 0.25 + 1.75 * s), H * 0.5, bz), Vector3(W * 0.5 - 3.5 * s, H, D * 0.5 - cz))
	m.solid(Vector3(0, (H + 12.0 * s) * 0.5, bz), Vector3(7.0 * s, H - 12.0 * s, D * 0.5 - cz))
	# the face between the towers (the towers' sides cut it at about this half width)
	var face_x := tx - tr * 0.85
	if lod <= 2:
		# the iwan: a tall recessed pointed arch round the passage with a white marble edge, the passage dark
		m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, cz)))
		Parts.blind_arch(m, 0.0, 0.0, 14.0 * s, 17.0 * s, 7.5 * s, mini(lod, 1), Parts.MARBLE_SHADE, Parts.RED_DARK, 0.25)
		m.pop()
		m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, cz - 0.06)))
		m.extrude(passage, 0.02, Color("#2a1f1a"), true)
		m.pop()
	if lod <= 1:
		m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, cz)))
		# a row of arch panels over the iwan (the face's upper tier, pd01_day_p1)
		var k := -2
		while k <= 2:
			Parts.blind_arch(m, k * 4.2 * s, H - 10.0 * s, 3.0 * s, 4.0 * s, 1.5 * s, lod, Parts.RED_LIGHT, Parts.RED_DARK, 0.1)
			k += 1
		m.pop()
		# the string course and the merlons along the face's top between the towers
		m.box(Vector3(0, H - 3.0 * s, cz - 0.2), Vector3(face_x * 2.0, 0.45, 0.4), Parts.RED_LIGHT, 0.0, false, false)
		Parts.merlons(m, Vector3(-face_x, H, cz + 0.6), Vector3(face_x, H, cz + 0.6), Vector3(0, 0, -1), 1.3, 1.9, 0.8, lod, red)
	# the two octagonal towers, standing forward of the face, each crowned with a domed chhatri
	var th := wall + 10.0 * s
	for xs in [-1.0, 1.0]:
		var tc := Vector3(xs * tx, 0, fz + tr * 0.9)
		m.ngon(tc + Vector3(0, -0.6, 0), tr, 8, 0.0, 3.6, Parts.RED_DARK, PI / 8.0)
		m.ngon(tc + Vector3(0, -0.6, 0), tr * 0.97, 8, 3.6, th + 0.6, red, PI / 8.0)
		if m.collide:
			m.solid(tc + Vector3(0, th * 0.5, 0), Vector3(tr * 1.6, th, tr * 1.6))
		if lod <= 1:
			for yy: float in [th * 0.45, th - 9.0 * s, th - 1.6 * s]:
				m.ngon(tc + Vector3(0, yy, 0), tr * 1.0, 8, 0.0, 0.45, Parts.RED_LIGHT, PI / 8.0)
			for k in 3:
				# two tiers of blind arches on the three faces that look out
				var a := -PI * 0.5 + (k - 1) * PI / 4.0
				var fp := tc + Vector3(cos(a), 0, sin(a)) * tr * 0.92
				m.push(Transform3D(Basis(Vector3.UP, -a - PI * 0.5), fp))
				Parts.blind_arch(m, 0.0, th - 8.4 * s, 3.0 * s, 4.4 * s, 1.7 * s, lod, Parts.RED_LIGHT, Parts.RED_DARK, 0.12)
				Parts.blind_arch(m, 0.0, th * 0.5, 3.0 * s, 6.0 * s, 1.9 * s, lod, Parts.RED_LIGHT, Parts.RED_DARK, 0.12)
				m.pop()
			# the parapet's merlons round the tower's top
			var ring := KitMesh.ngon_poly(tc, tr * 0.9, 8, PI / 8.0)
			for k in 8:
				var pa := ring[k]
				var pb := ring[(k + 1) % 8]
				var mid := (pa + pb) * 0.5 - Vector2(tc.x, tc.z)
				Parts.merlons(m, Vector3(pa.x, th, pa.y), Vector3(pb.x, th, pb.y), Vector3(mid.x, 0, mid.y).normalized(), 1.3, 1.7, 0.7, lod, red)
		Parts.chhatri(m, tc + Vector3(0, th, 0), 5.4 * s, 11.0 * s, lod, red, Parts.RED_LIGHT, 8, true)
	_gallery(m, H, cz, s, lod)
	if str(g.name).contains("Lahori"):
		# the mast on the gate's roof just behind the gallery, the flag flying over its domes
		Parts.flag(m, Vector3(0, H, cz + 6.4 * s), 14.0, 4.5, lod, PI * 0.5)
	m.pop()


## The gallery over the face between the towers: an arcade of seven white-edged arches under a marble eave, seven
## small white domes on drums, a slender minaret at each end with a white kiosk on top. Gate frame (see gate()).
static func _gallery(m: KitMesh, H: float, fz: float, s: float, lod: int) -> void:
	var gw := 16.0 * s
	var gd := 4.6 * s
	var gz := fz + 3.3 * s
	var ah := 3.9 * s
	m.box(Vector3(0, H + 0.4 * s, gz), Vector3(gw + 1.2 * s, 0.8 * s, gd + 1.0 * s), Parts.RED)
	m.box(Vector3(0, H + 0.8 * s + ah * 0.5, gz), Vector3(gw, ah, gd), Parts.RED_LIGHT)
	var count := 7 if lod <= 1 else (4 if lod == 2 else 0)
	if lod <= 1:
		m.push(Transform3D(Basis.IDENTITY, Vector3(0, H + 1.05 * s, gz - gd * 0.5)))
		for k in count:
			Parts.blind_arch(m, -gw * 0.5 + gw * (k + 0.5) / count, 0.0, 1.45 * s, 1.95 * s, 0.8 * s, lod, Parts.MARBLE, Parts.SHADOW, 0.06)
		m.pop()
	var ey := H + 0.8 * s + ah
	m.box(Vector3(0, ey + 0.15 * s, gz), Vector3(gw + 0.8 * s, 0.3 * s, gd + 0.9 * s), Parts.MARBLE_SHADE)
	var dy := ey + 0.3 * s
	for k in count:
		var x := -gw * 0.5 + gw * (k + 0.5) / count
		m.cyl(Vector3(x, dy, gz), 0.9 * s, 0.4 * s, Parts.seg(lod, 12), Parts.MARBLE_SHADE, 1.0, false)
		# (the far profile: under a metre across, the full one cost the gate part 1,500 triangles)
		Parts.onion_dome(m, Vector3(x, dy + 0.4 * s, gz), 1.05 * s, 2.2 * s, maxi(lod, 2), Parts.MARBLE)
	if lod >= 3:
		return
	for xs in [-1.0, 1.0]:
		var pc := Vector3(xs * (gw * 0.5 + 0.9 * s), H, gz)
		var mh := 12.5 * s
		m.cyl(pc, 0.75 * s, mh * 0.8, Parts.seg(lod, 12), Parts.RED_LIGHT, 0.8)
		if lod <= 1:
			for f: float in [0.36, 0.62]:
				m.cyl(pc + Vector3(0, mh * f, 0), 0.75 * s * (1.0 - 0.2 * f) + 0.08, 0.3 * s, Parts.seg(lod, 12), Parts.MARBLE_SHADE, 1.0)
		Parts.chhatri(m, pc + Vector3(0, mh * 0.8, 0), 0.9 * s, mh * 0.2 + 0.6, lod, Parts.MARBLE_SHADE, Parts.MARBLE, 6, true)


## The barbican: the block in the fort's stone to half the city wall's height, its soot-dark foot, a string course,
## merlons along every edge, blind arches on the long faces, a round bastion with a red domed chhatri where its
## outline rounds a corner (the front corners), and on the Lahori Gate's the grass bank behind its front parapet
## (pd01_day_p1, p2).
static func barbican(m: KitMesh, b: Dictionary, g: Dictionary, lod: int) -> void:
	var poly := _poly(b.ring)
	if poly.size() < 3:
		return
	var y0 := float(b.base) - 0.6
	var top := float(b.top) + float(g.h) * BARBICAN_SHARE
	var foot := float(b.base) + 3.0
	if lod <= 1:
		m.prism(poly, y0, foot, Parts.RED_DARK, Color(0, 0, 0, 0), false)
		m.prism(poly, foot, top, Parts.RED, Parts.RED_LIGHT.darkened(0.12))
	else:
		m.prism(poly, y0, top, Parts.RED, Parts.RED_LIGHT.darkened(0.12))
	if lod >= 3:
		return
	var area := KitMesh._area(poly)
	for k in poly.size():
		var a2 := poly[k]
		var b2 := poly[(k + 1) % poly.size()]
		var len := a2.distance_to(b2)
		if len < 3.0:
			continue
		var d := (b2 - a2) / len
		var o2 := Vector2(d.y, -d.x) if area > 0.0 else Vector2(-d.y, d.x)
		var o := Vector3(o2.x, 0, o2.y)
		Parts.merlons(m, Vector3(a2.x, top, a2.y) - o * 0.45, Vector3(b2.x, top, b2.y) - o * 0.45, o, 1.4, 2.0, 0.8, lod, Parts.RED)
		if lod <= 1:
			m.box(Vector3((a2.x + b2.x) * 0.5, top - 4.0, (a2.y + b2.y) * 0.5) + o * 0.12, Vector3(len, 0.4, 0.3), Parts.RED_LIGHT, atan2(-d.y, d.x), false, false)
		if lod == 0 and len > 8.0:
			var basis := Basis(Vector3.UP, atan2(-d.y, d.x))
			if (basis * Vector3(0, 0, -1)).dot(o) < 0.0:
				basis = Basis(Vector3.UP, atan2(-d.y, d.x) + PI)
			var n := int(len / 6.5)
			for i in n:
				var p := a2.lerp(b2, (i + 0.5) / float(n))
				m.push(Transform3D(basis, Vector3(p.x, top - 7.5, p.y)))
				Parts.blind_arch(m, 0.0, 0.0, 2.4, 2.4, 1.4, lod, Parts.RED_LIGHT, Parts.RED_DARK, 0.08)
				m.pop()
	for arc: Dictionary in arcs(poly):
		_bastion(m, arc.c, clampf(float(arc.r) * 1.15, 4.5, 7.0), float(b.base), top + 1.2, lod)
	# (the bank only where a dated photo shows it: the Lahori Gate's barbican)
	if str(g.name).contains("Lahori"):
		_bank(m, poly, g, top, lod)


## The rounded corners of an outline: runs of three or more edges shorter than 3.5 m, each as {c: middle, r: radius}.
static func arcs(poly: PackedVector2Array) -> Array:
	var n := poly.size()
	var out := []
	var start := -1
	for i in n:
		if poly[i].distance_to(poly[(i + 1) % n]) >= 3.5:
			start = i
			break
	if start < 0:
		return out
	var run := PackedVector2Array()
	for k in range(1, n + 1):
		var i := (start + k) % n
		var j := (i + 1) % n
		if k < n and poly[i].distance_to(poly[j]) < 3.5:
			if run.is_empty():
				run.append(poly[i])
			run.append(poly[j])
			continue
		if run.size() >= 4:
			var c := Vector2.ZERO
			for p in run:
				c += p
			c /= float(run.size())
			var r := 0.0
			for p in run:
				r += p.distance_to(c)
			out.append({"c": c, "r": r / float(run.size())})
		run = PackedVector2Array()
	return out


## A round bastion at c (x, z) from the ground to `top`, merlons round its crest and a domed chhatri on it.
static func _bastion(m: KitMesh, c2: Vector2, r: float, base: float, top: float, lod: int) -> void:
	var c := Vector3(c2.x, base, c2.y)
	var h := top - base
	var s := Parts.seg(lod, 20)
	m.lathe(PackedVector2Array([Vector2(r, -0.6), Vector2(r, 3.0), Vector2(r, 3.0), Vector2(r * 0.92, h), Vector2(r * 0.92, h), Vector2(0, h)]), s, c,
		Parts.RED, PackedColorArray([Parts.RED_DARK, Parts.RED_DARK, Parts.RED, Parts.RED, Parts.RED_LIGHT.darkened(0.12), Parts.RED_LIGHT.darkened(0.12)]))
	if m.collide:
		m.solid(c + Vector3(0, h * 0.5 - 0.3, 0), Vector3(r * 1.6, h + 0.6, r * 1.6))
	if lod <= 1:
		m.cyl(c + Vector3(0, h - 4.0, 0), r * 0.98, 0.4, s, Parts.RED_LIGHT, 1.0, false)
	var count := 12
	for k in count:
		var a0 := TAU * k / count
		var a1 := TAU * (k + 0.55) / count
		var pa := c + Vector3(cos(a0) * r * 0.84, h, sin(a0) * r * 0.84)
		var pb := c + Vector3(cos(a1) * r * 0.84, h, sin(a1) * r * 0.84)
		var o := Vector3(cos((a0 + a1) * 0.5), 0, sin((a0 + a1) * 0.5))
		Parts.merlons(m, pa, pb, o, minf(1.3, pa.distance_to(pb)), 1.8, 0.7, maxi(lod, 1), Parts.RED)
	Parts.chhatri(m, c + Vector3(0, h, 0), r * 0.62, r * 1.5, lod, Parts.RED, Parts.RED_LIGHT, 8, true)


## The grass bank behind the barbican's front parapet, across the middle half of the gate's width: it rises from the
## roof at the front to 6 m at its back, where the courtyard in front of the gate begins (the green band the photos
## show between the barbican's crest and the gate). On the first 10 m strip of solid barbican past the courtyard.
static func _bank(m: KitMesh, poly: PackedVector2Array, g: Dictionary, top: float, lod: int) -> void:
	if lod >= 3:
		return
	var f: Vector2 = g.front
	var n: Vector2 = g.out
	var along := Vector2(-n.y, n.x)
	var half := float(g.w) * 0.25
	var d0 := -1.0
	var d := 2.0
	while d < 60.0 and d0 < 0.0:
		var ok := true
		for dd: float in [0.0, 5.0, 10.5]:
			for t: float in [-1.0, 0.0, 1.0]:
				if not Geometry2D.is_point_in_polygon(f + n * (d + dd) + along * half * t, poly):
					ok = false
		if ok:
			d0 = d
		d += 1.0
	if d0 < 0.0:
		return
	var rise := 6.0
	var db := d0 + 0.5
	var df := d0 + 10.0
	var up := Vector3(n.x, 2.0, n.y).normalized()
	# the slope on a grid whose corners take their own shade of grass, dry grass or worn earth (patches that blend,
	# never stripes); its back an earth face down to the roof
	var cols := 4 if lod <= 1 else 1
	var rows := 2 if lod <= 1 else 1
	var grid := []
	for j in rows + 1:
		var line := []
		for i in cols + 1:
			var t := -1.0 + 2.0 * i / cols
			var r := float(j) / rows
			var p := f + n * lerpf(df, db, r) + along * half * t
			var hh := fposmod(sin(float(i) * 12.9898 + float(j) * 78.233) * 43758.5453, 1.0)
			var col := GRASS.lerp(GRASS_DRY, hh)
			if j == 0:
				col = col.lerp(EARTH, 0.35)
			line.append({"p": Vector3(p.x, top + 0.05 + (rise - 0.05) * r, p.y), "c": col})
		grid.append(line)
	for j in rows:
		for i in cols:
			var q := [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
			_qc(m, q[0].p, q[1].p, q[2].p, q[3].p, up, q[0].c, q[1].c, q[2].c, q[3].c)
	for i in cols:
		var p0: Vector3 = grid[rows][i].p
		var p1: Vector3 = grid[rows][i + 1].p
		_q(m, p0, p1, Vector3(p1.x, top, p1.z), Vector3(p0.x, top, p0.z), Vector3(-n.x, 0, -n.y), EARTH)
	for t: float in [-1.0, 1.0]:
		var a := f + n * df + along * half * t
		var b := f + n * db + along * half * t
		var side := Vector3(along.x, 0, along.y) * t
		var p := [Vector3(a.x, top + 0.05, a.y), Vector3(b.x, top + rise, b.y), Vector3(b.x, top, b.y)]
		if (p[1] - p[0]).cross(p[2] - p[0]).dot(side) >= 0.0:
			m.tri(p[0], p[1], p[2], EARTH)
		else:
			m.tri(p[0], p[2], p[1], EARTH)


## A lodge on the open ground outside the fort (a ticket or security room): a single storey of worn sandstone on a
## plinth, a chhajja band, a plain parapet with its coping and blind arch bays on the long faces. Not drawn far off (level 2 on).
static func lodge(m: KitMesh, b: Dictionary, lod: int) -> void:
	if lod >= 2:
		return
	var poly := _poly(b.ring)
	if poly.size() < 3:
		return
	var keep := m.part
	m.use(keep, "lodge")
	var y0 := float(b.base) - 1.0
	var foot := float(b.top) + 0.5
	var top := foot + LODGE_H
	var plinth := Geometry2D.offset_polygon(poly, 0.25)
	if plinth.size() == 1:
		m.prism(plinth[0], y0, foot, LODGE_DARK, LODGE_LIGHT.darkened(0.05))
	else:
		m.prism(poly, y0, foot, LODGE_DARK, Color(0, 0, 0, 0))
	m.prism(poly, foot, top, LODGE, LODGE_LIGHT.darkened(0.12))
	var area := KitMesh._area(poly)
	for k in poly.size():
		var a2 := poly[k]
		var b2 := poly[(k + 1) % poly.size()]
		var len := a2.distance_to(b2)
		if len < 2.5:
			continue
		var d := (b2 - a2) / len
		var o2 := Vector2(d.y, -d.x) if area > 0.0 else Vector2(-d.y, d.x)
		var o := Vector3(o2.x, 0, o2.y)
		# a plain parapet with its coping (kanguras on 47 small rooms cost the fort's parts 27,000 triangles)
		var yaw := atan2(-d.y, d.x)
		var mid := Vector3((a2.x + b2.x) * 0.5, top, (a2.y + b2.y) * 0.5)
		m.box(mid + Vector3(0, 0.35, 0) - o * 0.12, Vector3(len, 0.7, 0.24), LODGE, yaw, false, false)
		m.box(mid + Vector3(0, 0.74, 0) - o * 0.12, Vector3(len + 0.08, 0.08, 0.34), LODGE_LIGHT, yaw, false, false)
		m.box(Vector3((a2.x + b2.x) * 0.5, top - 0.9, (a2.y + b2.y) * 0.5) + o * 0.3, Vector3(len, 0.22, 0.6), LODGE_LIGHT, atan2(-d.y, d.x), false, false)
		if lod == 0 and len > 6.0:
			var lb := Basis(Vector3.UP, atan2(-d.y, d.x))
			if (lb * Vector3(0, 0, -1)).dot(o) < 0.0:
				lb = Basis(Vector3.UP, atan2(-d.y, d.x) + PI)
			var na := maxi(1, int(len / 3.6))
			for i in na:
				var pa := a2.lerp(b2, (i + 0.5) / float(na))
				m.push(Transform3D(lb, Vector3(pa.x, foot + 0.15, pa.y)))
				Parts.blind_arch(m, 0.0, 0.0, 1.8, 1.9, 0.8, lod, LODGE_LIGHT, Parts.SHADOW, 0.07)
				m.pop()
	m.use(keep)

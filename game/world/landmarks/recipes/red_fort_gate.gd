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
## - The barbican (a fort block standing in front of a gate) is a block of its own height, about 10 m over the forecourt
##   (round 2: the photo's crest under half the wall's 21 m, so the gate's face and the top of its iwan show over it from
##   the forecourt), never a wall run at the city wall's height, which hid the whole gate.
## - The city wall rises out of the dry moat (round 2, tools/bake/landmarks/moat.ts): its crest stands about 21 m over the
##   forecourt, and the gate rises over that crest as in the photo (its face 8.5 m, its towers 10 m).
## - The fort's small buildings out on the forecourt and the Lal Qila ground (ticket and security rooms) are low
##   sandstone lodges, never 11 m crenellated rampart blocks.
## Gate frames: x along the wall, -z the outward normal, y up from the gate's ground.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")
const Fill := preload("res://world/landmarks/parts_fill.gd")

## The fort's sandstone (P2-316; round 2's albedo was tuned by a hue read at 45 m through haze and still drew a
## saturated terracotta at 2 to 30 m, hue 15 to 18 and saturation 0.58 to 0.76 on screen). Tuned instead by a patch check
## of the dated photos' stone at walking range (2025-02-15 walls at 10 to 30 m, 2022-12-25 and 2026-04-03: hue 5 to 19,
## median about 12, saturation 0.34 to 0.49, value 0.35 to 0.62) against the game's stone at 2, 10 and 30 m at 15:00:
## the afternoon sun and the grade warm the albedo about 10 degrees and raise its saturation by two thirds, so the
## albedo sits cooler and greyer than the photo (a dusty mauve red-brown; first try #805e5a read hue 16.5, sat 0.48). Its dressed trim a shade lighter; RED_DARK is the
## dark of a recess (the foot's damp is the stone's weathering: material_library.gd LANDMARK_STONE_OPTS red_fort).
## Round 2 (the verifier: value 0.2 too bright and 8 degrees too orange, hue 5 to 8, value 0.35 to 0.42 in the photo):
## matched by hue, saturation and value at 2, 10 and 30 m (rf_barbican_2m, _10m, _30m at 15:00), a dark mauve albedo
## that the warm sun and grade turn red-brown: 2 m hue 6, sat 0.44, value 0.41; 10 m hue 9, sat 0.43, value 0.43. At
## 30 m the afternoon haze (fog 0.0026, a buff fog colour) adds about 8 degrees of hue (fog off: 30 m reads as 2 m).
## P2-364 (owner 2026-11-25: "too dark in daytime ... that's not the color of it, its almost dark purple"): the mauve
## albedo (blue over green) read dull maroon purple wherever the sun was off the face, the plaza's west faces all
## morning (fi_gate_plaza at 11:00: value 0.38 against the 2022-12-25 photo's 0.59). The stone is now a warm red-brown
## with no blue over its green (a first try at hue 14, #644a42, drew 16:00 at hue 23 to 25 and saturation 0.47 against the
## photo's 17 to 19 and 0.36), its luminance 1.45 times: 11:00 and 16:00 against the photo in the task's report.
## The night wash and the gate lamps were cut by the same factor so the night reads as before (red_fort.gd FLOOD,
## red_fort_ground.gd gate_lamps).
## P2-422 (owner 2026-11-26, shots 28 to 30: one stone for the whole fort, the wall "a little dull" beside the inside's
## orange): this is now the one sandstone of every part (wall, gates, barbicans, and the buildings inside through
## red_fort_facade.gd). The red-brown read dull at 11:00 (plaza face hue 20, value 0.40) against the dated photos
## (2025-02-15 09:37 forecourt, the same faces in morning shade: hue 11.5, value 0.52; 2022-12-25 14:48: hue 16.5, value
## 0.60): its red raised and its green and blue lowered (sat 0.30 to 0.42, luminance about the same), so the sun's and
## the haze's warmth land on a redder stone and it reads red, never purple (still no blue over green). At walking range
## the stone reads more saturated than the photos (sat 0.58 to 0.66 at 3 to 11 m against 0.30 to 0.49), but a greyer try
## (#6a4744, sat 0.36) took that down only 0.04 and put the far faces back over 5 degrees of the photo's hue: the near
## saturation is the light's and the grade's, not the stone's. The shade's lift is the sunlit ground's bounce
## (material_library.gd LANDMARK_STONE_OPTS red_fort `bounce`).
const RED := Color("#6f4440")
const RED_DARK := Color("#52322f")
const RED_LIGHT := Color("#7c4c48")
## How much brighter the stone was made in P2-364 (its luminance, linear): the night's lights are divided by it.
const LIFT := 1.45
## How much redder the stone was made in P2-422 (its red channel, linear: 0.159 against 0.127): the wall's amber night
## wash (red_fort.gd FLOOD) and the gate lamps (red_fort_ground.gd gate_lamps) are divided by it too, so the wall's night
## value holds.
const RED_UP := 1.25
## The colour of a face's foot (its first 3 to 4 m): on level 0 the stone itself, whose weathering draws the rising
## damp; on the far levels (no weathering there) a shade toward RED_DARK, so the foot still reads darker from afar.
static func foot_col(lod: int) -> Color:
	return RED if lod == 0 else RED.lerp(RED_DARK, 0.5)


## The barbican's crest over its own ground (m): pd01_day_p2 shows it a little over half the city wall's 21 m from
## 110 m out; a crest of 10 m lets the gate's face and the head of its iwan show over it from the forecourt as there.
const BARBICAN_H := 10.0
## The grass bank behind the barbican's front parapet rises this far over its roof (m): a low green band in the photos.
const BANK_RISE := 2.5
## The gate's face and its towers over the city wall's crest (m), read from pd01_day_p2 against the wall's 21 m.
const FACE_OVER := 8.5
const TOWER_OVER := 10.0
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


## The gates of the kit, each read from its own footprint: {front (the middle of its outer edge), c (its middle), at
## (= front, what the wall runs keep clear of), dir (along the wall), out (outward normal), w, d, h (the city wall's
## crest over the gate's ground), y (its ground), scale, half (wall pieces this near `at` are left to the gate), name, ring}.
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
			"h": _crest(kit, front, {"front": front, "out": n, "w": w}) - float(g.get("base", 0.0)), "y": float(g.get("base", 0.0)), "scale": s, "half": maxf(w * 0.5 + 2.0, 17.0 * s + 2.0), "name": name, "ring": ring})
	return out


## The city wall's crest at p (landmark frame): the nearest city wall piece's ground plus its height there (21 m over
## the ground outside the moat on the city side when none is near; the bake gives a piece in the moat its depth on top).
static func _crest(kit: Dictionary, p: Vector2, gate: Dictionary) -> float:
	var best := 60.0
	var top := 21.0
	for run: Dictionary in kit.get("walls", []):
		# (not the gate's own barbican: it stands on the forecourt in front of the gate)
		if barbican_run(run, [gate]) >= 0:
			continue
		var pts: Array = run.pts
		for i in pts.size() - 1:
			var a := Vector2(float(pts[i][0]), float(pts[i][2]))
			var b := Vector2(float(pts[i + 1][0]), float(pts[i + 1][2]))
			var dd := Geometry2D.get_closest_point_to_segment(p, a, b).distance_to(p)
			if dd < best:
				best = dd
				top = maxf(float(pts[i][1]) + float(run.h[i]), float(pts[i + 1][1]) + float(run.h[i + 1]))
	return top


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
	var red := RED
	var tr := 7.0 * s
	var tx := W * 0.5 - tr * 0.92
	# the towers' fronts on the footprint's outer edge, the face between them set back half a tower (pd01_day_p1)
	var fz := -D * 0.5
	var cz := fz + tr * 0.5
	# the face and the towers over the wall's crest as pd01_day_p2 shows them (the wall about 21 m over the forecourt
	# since the moat is cut, round 2)
	var H := wall + FACE_OVER * s
	var passage := Parts.pointed_arch(7.0 * s, 8.0 * s, 4.0 * s, 8 if lod <= 1 else 4)
	var was := m.collide
	m.collide = false
	# (P2-316: the face and the towers give the stone their foot and crest, for its weathering by cause)
	m._foot = (m.xf * Vector3.ZERO).y
	m._top = (m.xf * Vector3(0, H, 0)).y
	m.push(Transform3D(Basis.IDENTITY, Vector3(0, -0.6, cz)))
	m.extrude(Parts.wall_with_opening(W - tr, H + 0.6, passage), D * 0.5 - cz, red)
	m.pop()
	m._foot = NAN
	m._top = NAN
	m.collide = was
	var bz := (cz + D * 0.5) * 0.5
	for xs in [-1.0, 1.0]:
		m.solid(Vector3(xs * (W * 0.25 + 1.75 * s), H * 0.5, bz), Vector3(W * 0.5 - 3.5 * s, H, D * 0.5 - cz))
	m.solid(Vector3(0, (H + 12.0 * s) * 0.5, bz), Vector3(7.0 * s, H - 12.0 * s, D * 0.5 - cz))
	# the face between the towers (the towers' sides cut it at about this half width)
	var face_x := tx - tr * 0.85
	if lod <= 2:
		# the iwan: a tall recessed pointed arch round the passage, the passage dark
		m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, cz)))
		# (its head about 20 m up, a row of arch panels between it and the string course: the face over a 21 m wall)
		# (its ring in the dressed red trim, P2-316: in marble it read as a pale ring from 60 to 110 m and lit up as a
		# bright ring at night; the dated photos show the face's arch in the red stone)
		Parts.blind_arch(m, 0.0, 0.0, 12.5 * s, 14.5 * s, 6.0 * s, mini(lod, 1), RED_LIGHT, RED_DARK, 0.25)
		m.pop()
		m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, cz - 0.06)))
		m.extrude(passage, 0.02, Color("#2a1f1a"), true)
		m.pop()
	if lod <= 1:
		_leaves(m, 7.0 * s, 7.8 * s, cz, lod)
		m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, cz)))
		# a row of arch panels over the iwan (the face's upper tier, pd01_day_p1)
		var k := -2
		while k <= 2:
			# (P2-430, night photo C17 2023-05-08: the gate's arches lit by lamps inside them) lamp-lit niches
			Parts.blind_arch(m, k * 4.2 * s, H - 8.2 * s, 3.0 * s, 3.2 * s, 1.4 * s, lod, RED_LIGHT, RED_DARK, 0.1, "niche")
			k += 1
		m.pop()
		# the string course and the merlons along the face's top between the towers (trim in the plain dressed stone:
		# in the wall's coursed stone its joints ran on through it and it read as a ghost band, round 1)
		m.use(m.part, "lodge")
		m.box(Vector3(0, H - 3.0 * s, cz - 0.2), Vector3(face_x * 2.0, 0.45, 0.4), RED_LIGHT, 0.0, false, false)
		m.use(m.part)
		Parts.merlons(m, Vector3(-face_x, H, cz + 0.6), Vector3(face_x, H, cz + 0.6), Vector3(0, 0, -1), 1.3, 1.9, 0.8, lod, red)
	# the two octagonal towers, standing forward of the face, each crowned with a domed chhatri
	var th := wall + TOWER_OVER * s
	for xs in [-1.0, 1.0]:
		var tc := Vector3(xs * tx, 0, fz + tr * 0.9)
		m._foot = (m.xf * Vector3.ZERO).y
		m._top = (m.xf * Vector3(0, th, 0)).y
		m.ngon(tc + Vector3(0, -0.6, 0), tr, 8, 0.0, 3.6, foot_col(lod), PI / 8.0)
		m.ngon(tc + Vector3(0, -0.6, 0), tr * 0.97, 8, 3.6, th + 0.6, red, PI / 8.0)
		m._foot = NAN
		m._top = NAN
		if m.collide:
			m.solid(tc + Vector3(0, th * 0.5, 0), Vector3(tr * 1.6, th, tr * 1.6))
		if lod <= 1:
			for yy: float in [th * 0.45, th - 9.0 * s, th - 1.6 * s]:
				m.ngon(tc + Vector3(0, yy, 0), tr * 1.0, 8, 0.0, 0.45, RED_LIGHT, PI / 8.0)
			for k in 3:
				# two tiers of blind arches on the three faces that look out
				var a := -PI * 0.5 + (k - 1) * PI / 4.0
				var fp := tc + Vector3(cos(a), 0, sin(a)) * tr * 0.92
				m.push(Transform3D(Basis(Vector3.UP, -a - PI * 0.5), fp))
				Parts.blind_arch(m, 0.0, th - 8.4 * s, 3.0 * s, 4.4 * s, 1.7 * s, lod, RED_LIGHT, RED_DARK, 0.12, "niche")
				Parts.blind_arch(m, 0.0, th * 0.45 + 0.6, 3.0 * s, 5.0 * s, 1.8 * s, lod, RED_LIGHT, RED_DARK, 0.12, "niche")
				m.pop()
			# the parapet's merlons round the tower's top
			var ring := KitMesh.ngon_poly(tc, tr * 0.9, 8, PI / 8.0)
			for k in 8:
				var pa := ring[k]
				var pb := ring[(k + 1) % 8]
				var mid := (pa + pb) * 0.5 - Vector2(tc.x, tc.z)
				Parts.merlons(m, Vector3(pa.x, th, pa.y), Vector3(pb.x, th, pb.y), Vector3(mid.x, 0, mid.y).normalized(), 1.3, 1.7, 0.7, lod, red)
		Parts.chhatri(m, tc + Vector3(0, th, 0), 5.4 * s, 11.0 * s, lod, red, RED_LIGHT, 8, true)
	_gallery(m, H, cz, s, lod)
	if str(g.name).contains("Lahori"):
		# the mast on the gate's roof just behind the gallery, the flag flying over its domes. (P2-364, owner 2026-11-25:
		# "flag should be facing the street") its face to the street and the Chowk (the gate's -z), flying south along the
		# gate's face: flying west it showed the Chowk its edge
		_flag(m, Vector3(0, H, cz + 6.4 * s), 14.0, 4.5, lod, PI)
	m.pop()


## The gate's two leaves standing open against the sides of the passage (round 1: "no door leaves in the gate"):
## heavy boards in the dark oiled teak of old fort doors, battens across them and iron bosses. Gate frame; `w` the
## passage's width, `h` the leaves' height, `z0` where the passage starts.
static func _leaves(m: KitMesh, w: float, h: float, z0: float, lod: int) -> void:
	var keep := m.part
	var lw := w * 0.5 - 0.1
	for xs: float in [-1.0, 1.0]:
		var x := xs * (w * 0.5 - 0.2)
		m.use(keep, "wood")
		m.box(Vector3(x, h * 0.5, z0 + 0.8 + lw * 0.5), Vector3(0.22, h, lw), Color("#5a4232"), 0.0, false, false)
		if lod > 0:
			continue
		for k in 5:
			m.box(Vector3(x - xs * 0.13, 0.6 + (h - 1.2) * k / 4.0, z0 + 0.8 + lw * 0.5), Vector3(0.05, 0.2, lw - 0.2), Color("#4a3628"), 0.0, false, false)
		m.use(keep, "metal")
		for r in 4:
			for c in 3:
				m.box(Vector3(x - xs * 0.135, 1.1 + (h - 2.2) * r / 3.0, z0 + 1.2 + (lw - 0.8) * c / 2.0), Vector3(0.04, 0.09, 0.09), Color("#2d2a27"), 0.0, false, false)
	m.use(keep)


## The national flag on its mast (round 1: "accept a static flag only if it reads as cloth"; P2-058, punch row 46 "Flag
## on the gate is a stiff card"): the cloth is drawn flat with its sag in the "flag" material (flag_cloth.gdshader),
## which flies it in the city's one wind, folds running from the hoist to the fly. Its three bands and the chakra on
## both faces carry their place on the cloth in UV (x along the fly, y up; the back face y plus 2) so the shader moves
## both faces and the chakra as one sheet. `c` the mast's foot, `h` its height, `w` the flag's length; `yaw` turns the fly.
static func _flag(m: KitMesh, c: Vector3, h: float, w: float, lod: int, yaw := 0.0) -> void:
	m.cyl(c, maxf(0.08, h * 0.006), h, Parts.seg(lod, 8), Color("#d9d6cf"), 0.6)
	if lod >= 3:
		return
	var fh := w * 2.0 / 3.0
	var cols := [Color("#f08a2c"), Color("#eeebe3"), Color("#1d7a1a")]
	# (the folds need about 12 columns a wave to read as cloth near)
	var nx := 16 if lod <= 1 else 8
	var keep_mat := m.mat
	m.use(m.part, "flag")
	m.push(Transform3D(Basis(Vector3.UP, yaw), c + Vector3(0, h - fh, 0)))
	var at := func(u: float, v: float) -> Vector3:
		# along the fly; the cloth sags a little toward the fly (the shader adds the folds)
		return Vector3(0.1 + u * w * 0.97, v * fh - 0.35 * u * u * fh * (1.0 - v * 0.4), 0.0)
	var back := Vector2(0.0, 2.0)
	for k in 3:
		var v0 := (2 - k) / 3.0
		var v1 := (3 - k) / 3.0
		for i in nx:
			var u0 := float(i) / nx
			var u1 := float(i + 1) / nx
			var a: Vector3 = at.call(u0, v0)
			var b: Vector3 = at.call(u1, v0)
			var cc: Vector3 = at.call(u1, v1)
			var d: Vector3 = at.call(u0, v1)
			var col: Color = cols[k]
			var ua := Vector2(u0, v0)
			var ub := Vector2(u1, v0)
			var uc := Vector2(u1, v1)
			var ud := Vector2(u0, v1)
			m.quad_uv(a, b, cc, d, ua, ub, uc, ud, col, col, col, col)
			m.quad_uv(b, a, d, cc, ub + back, ua + back, ud + back, uc + back, col, col, col, col)
	if lod == 0:
		var mid: Vector3 = at.call(0.5, 0.5)
		var nb: Vector3 = (at.call(0.53, 0.5) - at.call(0.47, 0.5)).normalized()
		var navy := Color("#1f3a8a")
		# a point's place on the cloth (the inverse of `at`), for the chakra's UV
		var uv_of := func(p: Vector3, off: Vector2) -> Vector2:
			var u := clampf((p.x - 0.1) / (w * 0.97), 0.0, 1.0)
			var v := (p.y / fh + 0.35 * u * u) / (1.0 + 0.14 * u * u)
			return Vector2(u, v) + off
		for side: float in [-1.0, 1.0]:
			var nrm := Vector3(-nb.z, 0, nb.x) * side
			var off := Vector2.ZERO if side > 0.0 else back
			var ring := []
			for k in 16:
				var an := TAU * k / 16.0
				ring.append(mid + nb * cos(an) * fh * 0.13 + Vector3(0, sin(an) * fh * 0.13, 0) + nrm * 0.012)
			var cm: Vector3 = mid + nrm * 0.012
			for k in 16:
				var p0: Vector3 = ring[k]
				var p1: Vector3 = ring[(k + 1) % 16]
				if (p0 - mid).cross(p1 - mid).dot(nrm) >= 0.0:
					m.tri_uv(cm, p0, p1, uv_of.call(cm, off), uv_of.call(p0, off), uv_of.call(p1, off), navy)
				else:
					m.tri_uv(cm, p1, p0, uv_of.call(cm, off), uv_of.call(p1, off), uv_of.call(p0, off), navy)
	m.pop()
	m.use(m.part, keep_mat)


## The gallery over the face between the towers: an arcade of seven white-edged arches under a marble eave, seven
## small white domes on drums, a slender minaret at each end with a white kiosk on top. Gate frame (see gate()).
static func _gallery(m: KitMesh, H: float, fz: float, s: float, lod: int) -> void:
	var gw := 16.0 * s
	var gd := 4.6 * s
	var gz := fz + 3.3 * s
	var ah := 3.9 * s
	m.box(Vector3(0, H + 0.4 * s, gz), Vector3(gw + 1.2 * s, 0.8 * s, gd + 1.0 * s), RED)
	m.box(Vector3(0, H + 0.8 * s + ah * 0.5, gz), Vector3(gw, ah, gd), RED_LIGHT)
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
		m.cyl(pc, 0.75 * s, mh * 0.8, Parts.seg(lod, 12), RED_LIGHT, 0.8)
		if lod <= 1:
			for f: float in [0.36, 0.62]:
				m.cyl(pc + Vector3(0, mh * f, 0), 0.75 * s * (1.0 - 0.2 * f) + 0.08, 0.3 * s, Parts.seg(lod, 12), Parts.MARBLE_SHADE, 1.0)
		Parts.chhatri(m, pc + Vector3(0, mh * 0.8, 0), 0.9 * s, mh * 0.2 + 0.6, lod, Parts.MARBLE_SHADE, Parts.MARBLE, 6, true)

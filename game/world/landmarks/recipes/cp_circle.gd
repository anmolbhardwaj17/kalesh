## The Connaught Place circle (hero, P2-007): the uniform two storey white Georgian colonnade ring (DELHI_WORLD.md
## "Area blueprints", the owner's rule: whatever OSM draws). The blocks are the ring sectors the bake read off the map
## (tools/bake/landmarks/kit.ts cpSectors): an upper storey over an open colonnade of Tuscan columns on the Inner and Outer Circle faces (the Middle Circle
## faces are plain backs, BACK_R0..BACK_R1), the
## shopfronts set back under it, tall windows above, a cornice and a parapet, 11.5 m in all (registry edit lm_0001,
## the hero road spec cp_inner_circle). In the middle of Central Park the national flag on its 63 m pole (en.wikipedia
## 'Connaught Place, New Delhi': a 90 by 60 ft flag on a 207 ft pole). Parts: seven wedges of the ring and the flag.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Parts := preload("res://world/landmarks/parts.gd")

const WEDGES := 7
## The colonnade: its depth under the upper floor, the column height and spacing (area sheet cp_inner_circle: 6 m
## cream stone walk under the colonnade; board photos 3 to 5, 21 and 23).
const WALK_M := 4.5
const GROUND_M := 5.4
const BAY_M := 4.0
const FLAG_POLE_M := 63.0
## The Middle Circle faces are the backs of both block rings (owner 2026-11-15, P2-038): a curved face whose radius lies
## in this band (the inner blocks' outer faces at about 195 to 230 m, the outer blocks' inner faces at about 242 to
## 246 m) has no colonnade: a plain rear wall with service doors, back stairs, small back shops and eateries, kitchen
## ducts, AC units, pipes and wiring. The colonnades stay on the Inner Circle face of the inner blocks and the Outer
## Circle face of the outer blocks.
const BACK_R0 := 188.0
const BACK_R1 := 262.0
const FLAG_W_M := 27.0
## On a back face the walk's ring stands this far inside the shops (more than an arc's chord sag at lod 1, P2-076).
const WALK_BACK_M := 0.15
## CP whitewash as the area board shows it (P2-010 fix round: game/world/kits/kits.json colonnade walls, sampled from
## harness/design/areas/cp_inner_circle_board.jpg): bright but under 0.83, so the columns and arches keep their
## shading in the afternoon sun instead of blowing out
const CREAM := Color("#c9c1ae")
const RENDER := Color("#d0cfc7")
const SHOP := Color("#2f3a40")
const ROOF := Color("#a7a39a")


static func build(m: KitMesh, kit: Dictionary, lm: Dictionary, lod: int) -> Dictionary:
	var H := float(lm.height) if lm.get("height") != null else 11.5
	var tops := -INF
	# the blocks go into WEDGES parts of about the same size, in order round the ring (each under 25,000 triangles)
	var blocks: Array = kit.get("sectors", []).duplicate()
	blocks.sort_custom(func(p: Dictionary, q: Dictionary) -> bool: return fposmod(float(p.a0), 360.0) < fposmod(float(q.a0), 360.0))
	var total := 0.0
	for s: Dictionary in blocks:
		total += _weight(s)
	var acc := 0.0
	for s: Dictionary in blocks:
		var a0 := float(s.a0)
		var a1 := float(s.a1)
		m.use("wedge%d" % mini(WEDGES - 1, int(floor((acc + _weight(s) * 0.5) / maxf(1.0, total) * WEDGES))))
		acc += _weight(s)
		# each block stands on the lowest ground under it; its height is measured from there
		var before := m.top
		m.top = -INF
		m.push(Transform3D(Basis.IDENTITY, Vector3(0, float(s.base), 0)))
		_block(m, float(s.r0), float(s.r1), a0, a1, 0.0, H, lod)
		m.pop()
		tops = maxf(tops, m.top - float(s.base))
		m.top = maxf(before, m.top)
	m.use("flag")
	Parts.flag(m, Vector3.ZERO, FLAG_POLE_M, FLAG_W_M, lod)
	return {"heightM": tops, "heightPart": "the parapet of the colonnade blocks"}


## How much a block costs to draw: the length of its faces (columns and windows run along them).
static func _weight(s: Dictionary) -> float:
	var span := deg_to_rad(float(s.a1) - float(s.a0))
	return span * (float(s.r0) + float(s.r1)) + 2.0 * (float(s.r1) - float(s.r0))


## A point at radius r and compass bearing a (deg) at height y, in metres from the middle of the rings.
static func _p(r: float, a: float, y: float) -> Vector3:
	var t := deg_to_rad(a)
	return Vector3(r * sin(t), y, -r * cos(t))


## An annular sector as a footprint (x, z), the arcs in steps of at most `step` degrees.
static func _sector(r0: float, r1: float, a0: float, a1: float, step: float) -> PackedVector2Array:
	var n := maxi(1, int(ceil((a1 - a0) / step)))
	var out := PackedVector2Array()
	for k in n + 1:
		var p := _p(r1, a0 + (a1 - a0) * k / n, 0.0)
		out.append(Vector2(p.x, p.z))
	for k in range(n, -1, -1):
		var p := _p(r0, a0 + (a1 - a0) * k / n, 0.0)
		out.append(Vector2(p.x, p.z))
	return out


static func _block(m: KitMesh, r0: float, r1: float, a0: float, a1: float, base: float, H: float, lod: int) -> void:
	var step := 1.5 if lod == 0 else (3.0 if lod == 1 else (6.0 if lod == 2 else 12.0))
	var foot := base - 0.4
	var cornice := H - 1.2
	var outer := _sector(r0, r1, a0, a1, step)
	if lod >= 3:
		# the far silhouette: the block as one solid, the colonnade's shadow as its lower band
		m.prism(outer, foot, GROUND_M, SHOP.lerp(CREAM, 0.3), CREAM, false)
		m.prism(outer, GROUND_M, H, CREAM, ROOF, false)
		return
	# the upper storey over the whole block, its ceiling over the walk, the cornice and the parapet
	m.prism(outer, GROUND_M, cornice, CREAM, ROOF)
	m.cap(outer, GROUND_M, CREAM.darkened(0.12), false)
	if lod <= 2:
		var lip := _sector(r0 - 0.45, r1 + 0.45, a0 - 0.45 / r1 * 57.3, a1 + 0.45 / r1 * 57.3, step)
		m.prism(lip, cornice, cornice + 0.35, RENDER, RENDER, false)
	m.prism(_sector(r0, r1, a0, a1, step), cornice + 0.35, H, RENDER, ROOF, false)
	# the shops set back under the colonnade; a back face (the Middle Circle) stands flush with the storey above
	var back0 := is_back(r0)
	var back1 := is_back(r1)
	var da := rad_to_deg(WALK_M / ((r0 + r1) * 0.5))
	var inner_a0 := a0 + da
	var inner_a1 := a1 - da
	var s0 := r0 + (0.0 if back0 else WALK_M)
	var s1 := r1 - (0.0 if back1 else WALK_M)
	if inner_a1 - inner_a0 < 1.0 or s1 - s0 < 2.0:
		return
	var shops := _sector(s0, s1, inner_a0, inner_a1, step)
	m.prism(shops, foot, GROUND_M, CREAM.darkened(0.06), Color(0, 0, 0, 0), false)
	if m.collide:
		_hulls(m, r0, r1, a0, a1, GROUND_M, H)
		_hulls(m, s0, s1, inner_a0, inner_a1, foot, GROUND_M)
	# the walk under the colonnade (cream stone) at the foot
	# (on a back face the shops stand flush with the storey and reach down to the foot: there the walk's ring stands
	# back inside them, past the arcs' chord sag, so its side never lies in the shop wall's plane, P2-076)
	if lod <= 1:
		var walk := _sector(r0 + (WALK_BACK_M if back0 else 0.0), r1 - (WALK_BACK_M if back1 else 0.0), a0, a1, step)
		m.prism(walk, foot, base + 0.05, Color("#c4baa6"), Color("#c4baa6"), false)
	# shopfront glass and sign band on the curved faces under the colonnade; the backs get their own clutter
	if lod <= 1:
		for r in [s0, s1]:
			var face_out := 1.0 if r > (r0 + r1) * 0.5 else -1.0
			if (face_out < 0.0 and back0) or (face_out > 0.0 and back1):
				_back_face(m, r, inner_a0, inner_a1, base, face_out, lod)
				continue
			var n := maxi(1, int(ceil((inner_a1 - inner_a0) / step)))
			for k in n:
				var t0 := inner_a0 + (inner_a1 - inner_a0) * k / n
				var t1 := inner_a0 + (inner_a1 - inner_a0) * (k + 1) / n
				_arc_quad(m, r + face_out * 0.03, t0, t1, base + 0.3, base + 3.6, SHOP, face_out)
				_arc_quad(m, r + face_out * 0.03, t0, t1, base + 3.9, base + 4.7, Color("#1f2a33") if k % 3 else Color("#7a1e1e"), face_out)
	# the columns on every colonnade face and the windows above them (a back face: windows only)
	for side in [0, 1]:
		var r: float = r0 + 0.55 if side == 0 else r1 - 0.55
		var out := -1.0 if side == 0 else 1.0
		var back := back0 if side == 0 else back1
		var arc := deg_to_rad(a1 - a0) * r
		var n := maxi(2, int(round(arc / BAY_M)))
		for k in n + 1:
			var a := a0 + (a1 - a0) * k / n
			var at := _p(r, a, base - 0.05)
			if back:
				if k < n:
					_window(m, r1 + 0.02 if side == 1 else r0 - 0.02, a0 + (a1 - a0) * (k + 0.5) / n, out, lod)
				continue
			if lod == 0:
				Parts.tuscan_column(m, at, GROUND_M - base + 0.05, 0.36, 0, RENDER)
			else:
				m.box(at + Vector3(0, (GROUND_M - base) * 0.5, 0), Vector3(0.7, GROUND_M - base, 0.7), RENDER, deg_to_rad(-a))
			if m.collide:
				m.solid(at + Vector3(0, (GROUND_M - base) * 0.5, 0), Vector3(0.7, GROUND_M - base, 0.7), deg_to_rad(-a))
			if k < n:
				var am := a0 + (a1 - a0) * (k + 0.5) / n
				_window(m, r1 + 0.02 if side == 1 else r0 - 0.02, am, out, lod)
	# the radial ends: columns across the end and a window over each bay
	for end in [0, 1]:
		var a := a0 if end == 0 else a1
		var n := maxi(2, int(round((r1 - r0) / BAY_M)))
		for k in range(1, n):
			var r := r0 + (r1 - r0) * k / n
			var at := _p(r, a + (0.55 / r * 57.3 if end == 0 else -0.55 / r * 57.3), base - 0.05)
			if lod == 0:
				Parts.tuscan_column(m, at, GROUND_M - base + 0.05, 0.36, 0, RENDER)
			else:
				m.box(at + Vector3(0, (GROUND_M - base) * 0.5, 0), Vector3(0.7, GROUND_M - base, 0.7), RENDER, deg_to_rad(-a))
			if m.collide:
				m.solid(at + Vector3(0, (GROUND_M - base) * 0.5, 0), Vector3(0.7, GROUND_M - base, 0.7), deg_to_rad(-a))


## Is a curved face at radius r a back (the Middle Circle side of a block)?
static func is_back(r: float) -> bool:
	return r >= BACK_R0 and r <= BACK_R1


## The back of a block at radius r from bearing t0 to t1 (out: +1 the face looks away from the middle): per 4 m bay a
## service door, a small back shop or eatery with its board, a plain stretch or a back stair; AC units under the
## upper windows, kitchen ducts and pipes up the wall, cables sagging along it. Drawn as thin pieces on the face.
static func _back_face(m: KitMesh, r: float, t0: float, t1: float, base: float, out: float, lod: int) -> void:
	var n := maxi(1, int(round(deg_to_rad(t1 - t0) * r / BAY_M)))
	var plaster := CREAM.darkened(0.1)
	_arc_quad(m, r + out * 0.02, t0, t1, base - 0.3, base + 0.6, plaster.darkened(0.3), out)
	for k in n:
		var am := t0 + (t1 - t0) * (k + 0.5) / n
		var h := fposmod(sin(am * 12.9898 + r * 78.233) * 43758.5453, 1.0)
		var t := deg_to_rad(am)
		var radial := Vector3(sin(t), 0, -cos(t)) * out
		var tangent := Vector3(cos(t), 0, sin(t))
		var yaw := atan2(-tangent.z, tangent.x)
		var at := _p(r, am, base)
		if h < 0.3:
			# a service door: a steel door in a frame, a step
			m.box(at + radial * 0.05 + Vector3(0, 1.1, 0), Vector3(1.2, 2.2, 0.08), Color("#4a4440"), yaw, false, false)
			m.box(at + radial * 0.3 + Vector3(0, 0.08, 0), Vector3(1.6, 0.16, 0.6), Color("#9a958c"), yaw, false, false)
		elif h < 0.62:
			# a small back shop or eatery: a shutter half up, a lit counter, a flex board over it
			var open := h < 0.46
			m.box(at + radial * 0.05 + Vector3(0, 1.4, 0), Vector3(2.8, 2.8, 0.06), Color("#2b3236") if open else Color("#7a7d7e"), yaw, false, false)
			if open:
				m.box(at + radial * 0.35 + Vector3(0, 0.5, 0), Vector3(2.4, 1.0, 0.5), Color("#8a6a4a"), yaw, false, false)
			var boards := [Color("#b8292c"), Color("#e2b43a"), Color("#1f5fa8"), Color("#2e8b57")]
			m.box(at + radial * 0.08 + Vector3(0, 3.25, 0), Vector3(3.0, 0.7, 0.06), boards[int(h * 97.0) % 4], yaw, false, false)
		elif h < 0.72 and lod == 0:
			# a back stair: a steel stair up the wall to the first floor door
			for st in 12:
				var f := float(st) / 12.0
				m.box(at + radial * 0.55 + tangent * (-1.4 + f * 2.8) + Vector3(0, 0.25 + f * GROUND_M * 0.95, 0), Vector3(0.35, 0.06, 0.9), Color("#3b3b3b"), yaw, false, false)
			m.rod(at + radial * 1.0 + tangent * -1.4 + Vector3(0, 1.0, 0), at + radial * 1.0 + tangent * 1.4 + Vector3(0, GROUND_M + 0.9, 0), 0.03, 6, Color("#3b3b3b"))
		# an AC unit under most upper windows, a kitchen duct or a pipe now and then, all on lod 0 and 1
		if fposmod(h * 7.31, 1.0) < 0.7:
			m.box(at + radial * 0.25 + tangent * 0.9 + Vector3(0, GROUND_M + 0.6, 0), Vector3(0.85, 0.55, 0.45), Color("#c9c7c1"), yaw, false, false)
		if fposmod(h * 3.17, 1.0) < 0.22:
			m.box(at + radial * 0.25 + tangent * -1.7 + Vector3(0, (GROUND_M + 6.0) * 0.5 + 0.5, 0), Vector3(0.45, GROUND_M + 5.0, 0.45), Color("#8e9093"), yaw, false, false)
		elif fposmod(h * 5.03, 1.0) < 0.35:
			m.rod(at + radial * 0.12 + tangent * -1.9 + Vector3(0, 0.2, 0), at + radial * 0.12 + tangent * -1.9 + Vector3(0, 11.0, 0), 0.05, 6, Color("#5f5a52"))
	# cables sagging along the wall under the cornice
	if lod == 0:
		var steps := maxi(2, n)
		for k in steps:
			var pa := _p(r + out * 0.3, t0 + (t1 - t0) * k / steps, base + GROUND_M - 0.4)
			var pb := _p(r + out * 0.3, t0 + (t1 - t0) * (k + 1) / steps, base + GROUND_M - 0.4)
			var mid := (pa + pb) * 0.5 - Vector3(0, 0.35, 0)
			m.rod(pa, mid, 0.012, 4, Color("#1a1a1a"))
			m.rod(mid, pb, 0.012, 4, Color("#1a1a1a"))


## A tall window on the upper storey at radius r, bearing a, on the face whose outward side is `out` (+1 away from
## the middle): the dark pane and its white surround.
static func _window(m: KitMesh, r: float, a: float, out: float, lod: int) -> void:
	var p := _p(r, a, 0.0)
	var t := deg_to_rad(a)
	var radial := Vector3(sin(t), 0, -cos(t)) * out
	# the box's x along the tangent of the ring
	var tangent := Vector3(cos(t), 0, sin(t))
	var yaw := atan2(-tangent.z, tangent.x)
	var y := GROUND_M + 1.1
	# the surround and the pane as flat inlays on the face (their edges are never seen at this depth)
	m.push(Transform3D(Basis(Vector3.UP, yaw + (PI if out < 0.0 else 0.0)) , p + Vector3(0, y, 0)))
	m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, 0.0)))
	m.face(PackedVector2Array([Vector2(-0.85, -0.1), Vector2(0.85, -0.1), Vector2(0.85, 2.8), Vector2(-0.85, 2.8)]), RENDER)
	m.pop()
	m.push(Transform3D(Basis.IDENTITY, Vector3(0, 0, -0.04)))
	m.face(PackedVector2Array([Vector2(-0.6, 0.15), Vector2(0.6, 0.15), Vector2(0.6, 2.55), Vector2(-0.6, 2.55)]), Color("#334049"))
	m.pop()
	m.pop()



## A curved strip of a face at radius r from bearing t0 to t1, from y0 to y1, facing out (+1) or in (-1).
static func _arc_quad(m: KitMesh, r: float, t0: float, t1: float, y0: float, y1: float, col: Color, out: float) -> void:
	var a := _p(r, t0, y0)
	var b := _p(r, t1, y0)
	var c := _p(r, t1, y1)
	var d := _p(r, t0, y1)
	# bearings grow clockwise seen from above: seen from outside the ring a to b runs right to left
	if out > 0.0:
		m.quad(b, a, d, c, col)
	else:
		m.quad(a, b, c, d, col)


## Convex hull colliders of a sector in pieces of at most 6 degrees.
static func _hulls(m: KitMesh, r0: float, r1: float, a0: float, a1: float, y0: float, y1: float) -> void:
	var n := maxi(1, int(ceil((a1 - a0) / 6.0)))
	for k in n:
		var t0 := a0 + (a1 - a0) * k / n
		var t1 := a0 + (a1 - a0) * (k + 1) / n
		var pts := PackedVector3Array()
		for r in [r0, r1]:
			for t in [t0, (t0 + t1) * 0.5, t1]:
				for y in [y0, y1]:
					pts.append(m.xf * _p(r, t, y))
		m.colliders.append({"kind": "hull", "points": pts})

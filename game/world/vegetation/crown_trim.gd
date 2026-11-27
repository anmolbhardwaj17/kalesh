## The trees kept clear of the street lamp heads (P2-430; split from game/world/systems/vegetation.gd by P2-517, which
## calls it with its attached parts and crowns): a tree's crown is kept CLEAR_M off every head, cut back at the sides or
## kept lower (TRIM_MARGIN more, for the wind sway), never under MIN_KEEP of its width or height; a tree that cannot keep
## clear that way is left out. A tile cell is trimmed again only when the heads within its reach change (P2-517).
extends RefCounted

const Meshes := preload("res://world/vegetation/plant_meshes.gd")
const CLEAR_M := 1.0
const TRIM_MARGIN := 0.35
const MIN_KEEP := 0.55
## How far round a head a tree is looked at (m).
const CLEAR_NEAR_M := 16.0


## Trims the trees of one tile's part round the heads (from each group's planted buffer; the shadow stand-in of the
## same cell takes the same buffer; answers [trimmed, left out]). (P2-517) A group is trimmed only by the heads within CLEAR_NEAR_M of its trees'
## box, and again only when those heads change: the lamp rig names its zone's heads again on every placement (every
## 60 m of a drive), and trimming every tree of every attached tile against every head each time took 32 to 49 ms
## in one frame at the golden street; a head further than CLEAR_NEAR_M from every tree of a group changes nothing.
static func trim_part(part: Dictionary, heads: PackedVector3Array, crowns: Array[Vector3]) -> Vector2i:
	var cut := Vector2i.ZERO
	var origin: Vector3 = part.get("origin", Vector3.ZERO)
	var shadows := {}
	for g: Dictionary in part.groups:
		if int(g.slot) == 3:
			shadows[int(g.cell) * 8 + int(g.get("build", 0))] = g
	for g: Dictionary in part.groups:
		if int(g.slot) != 0:
			continue
		var orig: PackedFloat32Array = g.orig
		if not g.has("reach"):
			g["reach"] = reach_of(orig)
			g["near"] = PackedVector3Array()
			g["cut"] = Vector2i.ZERO
		var reach: Rect2 = g.reach
		var near := PackedVector3Array()
		for h in heads:
			var q := h - origin
			if reach.has_point(Vector2(q.x, q.z)):
				near.append(q)
		if near == (g.near as PackedVector3Array):
			cut += g.cut as Vector2i
			continue
		g.near = near
		var sk := int(g.cell) * 8 + int(g.get("build", 0))
		var out := trim_buffer(orig, near, crowns[int(g.get("build", 0))])
		var buf: PackedFloat32Array = out.buf
		g.cut = Vector2i(int(out.trimmed), int(out.dropped))
		cut += g.cut as Vector2i
		if (g.mm as MultiMesh).buffer != buf:
			(g.mm as MultiMesh).buffer = buf
			if shadows.has(sk):
				(shadows[sk].mm as MultiMesh).buffer = buf
	return cut


## (P2-517) The box (x, z in the buffer's frame) of a planted buffer's trees grown by CLEAR_NEAR_M: a head outside it is
## CLEAR_NEAR_M or more from every tree, which trim_buffer passes by.
static func reach_of(orig: PackedFloat32Array) -> Rect2:
	if orig.size() < 20:
		return Rect2()
	var lo := Vector2(orig[3], orig[11])
	var hi := lo
	for i in orig.size() / 20:
		var k := i * 20
		lo = lo.min(Vector2(orig[k + 3], orig[k + 11]))
		hi = hi.max(Vector2(orig[k + 3], orig[k + 11]))
	return Rect2(lo, hi - lo).grow(CLEAR_NEAR_M)


## The crown of one tree instance (a buffer of 20 floats an instance from `i`, `ext` the mesh's crown_extent): {c (the
## middle of its crown, the buffer's frame), rh (the horizontal radius), rv (half its height), base (the foot's y)}. The
## species deform of foliage.gdshader: the crown's xz times custom.x, its height over the trunk top times custom.y.
static func crown_of(buf: PackedFloat32Array, i: int, ext: Vector3) -> Dictionary:
	var k := i * 20
	var s := Vector3(buf[k], buf[k + 4], buf[k + 8]).length()
	var cx := maxf(buf[k + 16], 0.2)
	var cy := maxf(buf[k + 17], 0.2)
	var foot := Meshes.TRUNK_TOP
	var lo := foot + (ext.y - foot) * cy
	var hi := foot + (ext.z - foot) * cy
	var o := Vector3(buf[k + 3], buf[k + 7], buf[k + 11])
	return {"c": o + Vector3.UP * (lo + hi) * 0.5 * s, "rh": ext.x * cx * s, "rv": (hi - lo) * 0.5 * s, "base": o.y, "s": s}


## True when the point `p` lies within `clear` metres of the crown `cr` (crown_of: an ellipsoid grown by `clear`).
static func within(cr: Dictionary, p: Vector3, clear: float) -> bool:
	var c: Vector3 = cr.c
	var dh := Vector2(p.x - c.x, p.z - c.z).length() / (float(cr.rh) + clear)
	var dv := (p.y - c.y) / (float(cr.rv) + clear)
	return dh * dh + dv * dv < 1.0


## The trees of a buffer trimmed clear of the heads `heads` (the buffer's frame): {buf, trimmed, dropped}. A tree a head
## comes within CLEAR_M + TRIM_MARGIN of is cut back at the sides (custom.x) or kept lower (its scale, the crown's width
## in metres kept), whichever keeps more of it, at least MIN_KEEP of either; failing both it is left out (scale 0).
static func trim_buffer(orig: PackedFloat32Array, heads: PackedVector3Array, ext: Vector3) -> Dictionary:
	var out := {"buf": orig, "trimmed": 0, "dropped": 0}
	if heads.is_empty() or orig.is_empty():
		return out
	var buf := orig.duplicate()
	var clear := CLEAR_M + TRIM_MARGIN
	var changed := false
	for i in orig.size() / 20:
		var k := i * 20
		var cr := crown_of(buf, i, ext)
		var near: Array[Vector3] = []
		for h in heads:
			if Vector2(h.x - buf[k + 3], h.z - buf[k + 11]).length() < CLEAR_NEAR_M:
				near.append(h)
		if near.is_empty():
			continue
		var hit := false
		for h in near:
			if within(cr, h, clear):
				hit = true
		if not hit:
			continue
		# the side cut: the widest crown no head comes into
		var kx := 1.0
		for h in near:
			var dv := (h.y - (cr.c as Vector3).y) / (float(cr.rv) + clear)
			if absf(dv) >= 1.0:
				continue
			var dh := Vector2(h.x - (cr.c as Vector3).x, h.z - (cr.c as Vector3).z).length()
			kx = minf(kx, maxf(dh / sqrt(1.0 - dv * dv) - clear, 0.0) / maxf(float(cr.rh), 0.01))
		# the lower tree: its crown top `clear` under every head over it, every head it would still reach kept under it
		var ks := 1.0
		var top := (cr.c as Vector3).y + float(cr.rv) - float(cr.base)
		for h in near:
			if within(cr, h, clear):
				ks = minf(ks, (h.y - clear - float(cr.base)) / maxf(top, 0.01))
		changed = true
		if kx >= MIN_KEEP and kx >= ks:
			buf[k + 16] = buf[k + 16] * kx
		elif ks >= MIN_KEEP:
			# scale the instance's basis; its crown's width in metres kept (custom.x over the scale)
			for j in [0, 1, 2, 4, 5, 6, 8, 9, 10]:
				buf[k + j] = buf[k + j] * ks
			buf[k + 16] = buf[k + 16] / ks
		else:
			for j in [0, 1, 2, 4, 5, 6, 8, 9, 10]:
				buf[k + j] = 0.0
			out.dropped = int(out.dropped) + 1
			continue
		# a head the first cut left inside (one cut for one head, the other for another): left out
		var cr2 := crown_of(buf, i, ext)
		for h in near:
			if within(cr2, h, CLEAR_M + TRIM_MARGIN * 0.5):
				for j in [0, 1, 2, 4, 5, 6, 8, 9, 10]:
					buf[k + j] = 0.0
				out.dropped = int(out.dropped) + 1
				break
		out.trimmed = int(out.trimmed) + 1
	if changed:
		out.buf = buf
	return out


## (P2-430, the lamp probe) For each point (world metres) the nearest crown's grown-ellipsoid test: [inside CLEAR_M of a
## crown (bool), the tree's crown middle] of the trees now drawn (the trimmed buffers).
static func near_crowns(parts: Array, crowns: Array[Vector3], points: Array) -> Array:
	var out: Array = []
	for p: Vector3 in points:
		var hit := false
		var at := Vector3.INF
		for part: Dictionary in parts:
			var origin: Vector3 = part.get("origin", Vector3.ZERO)
			for g: Dictionary in part.groups:
				if int(g.slot) != 0:
					continue
				var buf: PackedFloat32Array = (g.mm as MultiMesh).buffer
				var q := p - origin
				for i in buf.size() / 20:
					var k := i * 20
					if absf(buf[k + 3] - q.x) > 20.0 or absf(buf[k + 11] - q.z) > 20.0 or buf[k] == 0.0 and buf[k + 2] == 0.0:
						continue
					var cr := crown_of(buf, i, crowns[int(g.get("build", 0))])
					if within(cr, q, CLEAR_M):
						hit = true
						at = (cr.c as Vector3) + origin
		out.append([hit, at])
	return out

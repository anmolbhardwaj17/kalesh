## The panel cutter's checks (P2-332, harness/design/VEHICLE_PLATFORM.md section 8 table "Panel gaps"), on the parts of
## a body pack (pack space or the loft frame, either): the audit (tools/vehicles/audit.mjs --panels, through
## vehicles/tools/panel_dump.gd), the unit test (tests/test_panels.gd) and the hook car('open') read them.
## - gaps(parts): every panel border chain whose other side is another part, paired with that part's chain across the
##   cut (the nearest roll end within 2 cm): the gap's width (the two roll ends, where the flanges face each other) and
##   depth (the shallower flange under its skin); bumper gaps where a bumper is either side.
## - rolled(parts): every chain's two roll rows stand apart from the skin edge and each other.
## - custom(parts): CUSTOM0 per vertex: the part id, dent weight 0 on glass and within 3 cm of a hinge line, edge
##   nearness 1 on every border vertex and 0 past 4 cm from the borders.
## - edge_mm(part): the least depth of a part's borders under its skin (an open part's edge thickness).
## - swing(parts, id, deg): a hinged part (and the parts on it) turned by deg about its hinge: the deepest any of its
##   vertices sits behind the skin of the parts that stay (a triangle crossing the body), mm.
## No class_name: loaded by path.
extends RefCounted

const CLS_DARK := 2
const NEAR_REACH := 0.04
const HINGE_ZERO := 0.03
## Triangles flagged 2 are borders (rolls, flanges, hems, rubber, pocket walls): not the skin a swing is checked on.
const BORDER := 2


static func report(r: Dictionary) -> Dictionary:
	var parts: Dictionary = r.parts
	var out := {"gaps": gaps(parts), "rolled": rolled(parts), "custom": custom(parts), "edges": {}, "swing": {}, "lip": lip(parts)}
	for id: String in parts:
		var m: Dictionary = parts[id].mount
		if str(m.get("kind", "")) == "hinge":
			out.edges[id] = edge_mm(parts[id])
			var rows := []
			var lim: Array = m.limits_deg
			var prev := float(lim[0])
			for a: float in [0.2, 0.4, 0.6, 0.8, 1.0]:
				var deg := lerpf(float(lim[0]), float(lim[1]), a)
				rows.append(swing(parts, id, deg, prev))
				prev = deg
			out.swing[id] = rows
	return out


static func gaps(parts: Dictionary) -> Dictionary:
	var stats := {"panel": {"n": 0, "minMm": INF, "maxMm": 0.0, "minDepthMm": INF}, "bumper": {"n": 0, "minMm": INF, "maxMm": 0.0, "minDepthMm": INF}}
	var unpaired := 0
	var corners := 0
	var samples := []
	var odd := []
	var by_part := {}
	for id: String in parts:
		by_part[id] = parts[id].get("chains", [])
	for id: String in parts:
		for ch: Dictionary in by_part[id]:
			var across := str(ch.get("across", ""))
			if str(ch.kind) != "panel" or across == "" or across == "under" or across.begins_with("glass_") or not by_part.has(across):
				continue
			var ta: Vector3 = ch.T
			# a corner's chain (its miter longer than 1.05) sits where two cuts meet: measured along the runs only
			if ta.length() > 1.05:
				corners += 1
				continue
			var a2: Vector3 = (ch.pts as Array)[2]
			var best := INF
			var other: Dictionary = {}
			for c2: Dictionary in by_part[across]:
				if str(c2.kind) != "panel" or (c2.T as Vector3).normalized().dot(ta.normalized()) > -0.8:
					continue
				var d := a2.distance_to((c2.pts as Array)[2])
				if d < best:
					best = d
					other = c2
			if best > 0.02:
				# where cuts meet (a T junction, a concave corner) the chain across turns the corner: no straight partner
				var near_any := INF
				for c2: Dictionary in by_part[across]:
					near_any = minf(near_any, a2.distance_to((c2.pts as Array)[2]))
				if across == id or near_any < 0.03:
					corners += 1
					continue
				unpaired += 1
				if samples.size() < 6:
					samples.append({"part": id, "across": across, "at": _v(a2), "nearestMm": snappedf(best * 1000.0, 0.01)})
				continue
			# a partner on its own part's corner (its miter longer than 1.05: where its run turns onto the end face) is
			# a corner pair too: measured along the runs only, as for this side's corners
			if (other.T as Vector3).length() > 1.05:
				corners += 1
				continue
			# the width across the slot: the two flange faces apart along this side's outward direction
			best = absf(((other.pts as Array)[2] as Vector3 - a2).dot(ta.normalized()))
			var depth := minf(_depth(ch), _depth(other))
			var cls := "bumper" if id.begins_with("bumper") or across.begins_with("bumper") else "panel"
			var s: Dictionary = stats[cls]
			var lo := 3.0 if cls == "panel" else 5.0
			if (best * 1000.0 < lo or best * 1000.0 > lo + 2.0) and odd.size() < 12:
				odd.append({"part": id, "across": across, "at": _v(a2), "mm": snappedf(best * 1000.0, 0.01)})
			s.n = int(s.n) + 1
			s.minMm = minf(float(s.minMm), best * 1000.0)
			s.maxMm = maxf(float(s.maxMm), best * 1000.0)
			s.minDepthMm = minf(float(s.minDepthMm), depth * 1000.0)
	for k: String in stats:
		for f: String in ["minMm", "maxMm", "minDepthMm"]:
			stats[k][f] = snappedf(float(stats[k][f]), 0.01) if is_finite(float(stats[k][f])) else null
	return {"panel": stats.panel, "bumper": stats.bumper, "unpaired": unpaired, "corners": corners, "unpairedSample": samples, "outside": odd}


static func _depth(ch: Dictionary) -> float:
	var pts: Array = ch.pts
	return ((pts[0] as Vector3) - (pts[4] as Vector3)).dot(ch.N as Vector3)


static func rolled(parts: Dictionary) -> Dictionary:
	var n := 0
	var bad := 0
	var under := 0
	for id: String in parts:
		for ch: Dictionary in parts[id].get("chains", []):
			if str(ch.kind) == "under":
				under += 1
				continue
			n += 1
			var p: Array = ch.pts
			if (p[0] as Vector3).distance_to(p[1]) < 0.001 or (p[1] as Vector3).distance_to(p[2]) < 0.001:
				bad += 1
	return {"chains": n, "rows": 2, "notRolled": bad, "underside": under}


static func lip(parts: Dictionary) -> Dictionary:
	var lo := INF
	var hi := 0.0
	var n := 0
	for id: String in parts:
		for ch: Dictionary in parts[id].get("chains", []):
			if str(ch.kind) == "lip" and bool(ch.get("crown", false)):
				lo = minf(lo, float(ch.flare))
				hi = maxf(hi, float(ch.flare))
				n += 1
	return {"chains": n, "proudMinMm": snappedf(lo * 1000.0, 0.01) if n > 0 else null, "proudMaxMm": snappedf(hi * 1000.0, 0.01)}


static func edge_mm(part: Dictionary) -> float:
	var least := INF
	for ch: Dictionary in part.get("chains", []):
		if str(ch.kind) == "panel":
			least = minf(least, _depth(ch))
	return snappedf(least * 1000.0, 0.01) if is_finite(least) else 0.0


## CUSTOM0 per vertex of the player level.
static func custom(parts: Dictionary) -> Dictionary:
	var bad_id := 0
	var glass_dent := 0
	var hinge_dent := 0
	var border_not_one := 0
	var far_not_zero := 0
	var near_checked := 0
	var verts := 0
	for id: String in parts:
		var p: Dictionary = parts[id]
		var l0: Dictionary = p.levels[0]
		var vs: PackedVector3Array = l0.verts
		var cu: PackedByteArray = l0.custom
		var cl: PackedVector2Array = l0.uv2s
		var ix := int(p.idx)
		var m: Dictionary = p.mount
		var hinge := str(m.get("kind", "")) == "hinge"
		var segs := _border_segments(p)
		var border := {}
		for ch: Dictionary in p.get("chains", []):
			for q: Vector3 in ch.pts:
				border[Vector3i((q * 1e5).round())] = true
		var hash := _hash(segs, NEAR_REACH)
		for i in vs.size():
			verts += 1
			if cu[i * 4] != ix:
				bad_id += 1
			var dent := cu[i * 4 + 1]
			if bool(p.get("glass", false)) and dent != 0:
				glass_dent += 1
			if hinge and dent != 0:
				var q: Vector3 = vs[i] - (m.pivot as Vector3)
				var ax: Vector3 = m.axis
				if (q - ax * q.dot(ax)).length() < HINGE_ZERO:
					hinge_dent += 1
			var e := cu[i * 4 + 2]
			if border.has(Vector3i((vs[i] * 1e5).round())):
				if e != 255:
					border_not_one += 1
			elif not segs.is_empty():
				var d := _near(hash, segs, vs[i], NEAR_REACH)
				if d > NEAR_REACH + 0.0005 and e != 0:
					far_not_zero += 1
				near_checked += 1
	return {"verts": verts, "badPartId": bad_id, "glassDent": glass_dent, "hingeDent": hinge_dent, "borderNotOne": border_not_one,
		"farNotZero": far_not_zero, "nearChecked": near_checked}


## A part's border lines: consecutive chains of one loop.
static func _border_segments(p: Dictionary) -> Array:
	var out := []
	var chains: Array = p.get("chains", [])
	for i in chains.size():
		var a: Dictionary = chains[i]
		var nxt: Dictionary = {}
		for j in range(i + 1, chains.size()):
			if int((chains[j] as Dictionary).get("loop", -1)) == int(a.get("loop", -2)):
				nxt = chains[j]
				break
		if nxt.is_empty():
			for j in i:
				if int((chains[j] as Dictionary).get("loop", -1)) == int(a.get("loop", -2)):
					nxt = chains[j]
					break
		if not nxt.is_empty():
			out.append([(a.pts as Array)[0], (nxt.pts as Array)[0]])
	return out


static func _hash(segs: Array, cell: float) -> Dictionary:
	var g := {}
	for si in segs.size():
		var s: Array = segs[si]
		var lo := ((s[0] as Vector3).min(s[1]) / cell).floor()
		var hi := ((s[0] as Vector3).max(s[1]) / cell).floor()
		for x in range(int(lo.x), int(hi.x) + 1):
			for y in range(int(lo.y), int(hi.y) + 1):
				for z in range(int(lo.z), int(hi.z) + 1):
					var k := Vector3i(x, y, z)
					if not g.has(k):
						g[k] = []
					(g[k] as Array).append(si)
	return g


static func _near(g: Dictionary, segs: Array, p: Vector3, cell: float) -> float:
	var c := Vector3i((p / cell).floor())
	var best := INF
	for dx in range(-1, 2):
		for dy in range(-1, 2):
			for dz in range(-1, 2):
				for si: int in g.get(c + Vector3i(dx, dy, dz), []):
					var s: Array = segs[si]
					best = minf(best, p.distance_to(Geometry3D.get_closest_point_to_segment(p, s[0], s[1])))
	return best


## The swing check: part `id` and the parts mounted on it turned from `from_deg` to deg about its hinge (in 4 steps):
## every vertex's path tested against the skin of the parts that stay; a vertex whose path crosses a skin triangle
## and ends behind it crosses the body by that depth. {deg, maxCrossMm, crossings, at, tested}.
static func swing(parts: Dictionary, id: String, deg: float, from_deg := 0.0) -> Dictionary:
	var m: Dictionary = parts[id].mount
	var moving := [id]
	for c: String in parts:
		var cm: Dictionary = parts[c].mount
		if str(cm.get("parent", "")) == id:
			moving.append(c)
	var tris := []
	for c: String in parts:
		if c in moving or c.begins_with("arch_liner") or bool(parts[c].get("glass", false)):
			continue
		var l0: Dictionary = parts[c].levels[0]
		var vs: PackedVector3Array = l0.verts
		var ix: PackedInt32Array = l0.idx
		var st: PackedByteArray = l0.get("strip", PackedByteArray())
		for t in ix.size() / 3:
			if t < st.size() and st[t] == BORDER:
				continue
			tris.append([vs[ix[t * 3]], vs[ix[t * 3 + 1]], vs[ix[t * 3 + 2]]])
	var cell := 0.03
	var g := {}
	for ti in tris.size():
		var t: Array = tris[ti]
		var lo := ((t[0] as Vector3).min(t[1]).min(t[2]) / cell).floor()
		var hi := ((t[0] as Vector3).max(t[1]).max(t[2]) / cell).floor()
		for x in range(int(lo.x), int(hi.x) + 1):
			for y in range(int(lo.y), int(hi.y) + 1):
				for z in range(int(lo.z), int(hi.z) + 1):
					var k := Vector3i(x, y, z)
					if not g.has(k):
						g[k] = []
					(g[k] as Array).append(ti)
	var piv: Vector3 = m.pivot
	var ax: Vector3 = m.axis
	var worst := 0.0
	var at := []
	var crossings := 0
	var tested := 0
	for c: String in moving:
		var vs: PackedVector3Array = (parts[c].levels[0] as Dictionary).verts
		for p0: Vector3 in vs:
			tested += 1
			var prev := piv + Basis(ax, deg_to_rad(from_deg)) * (p0 - piv)
			for s in range(1, 5):
				var p := piv + Basis(ax, deg_to_rad(lerpf(from_deg, deg, s / 4.0))) * (p0 - piv)
				var lo := (prev.min(p) / cell).floor()
				var hi := (prev.max(p) / cell).floor()
				var seen := {}
				for x in range(int(lo.x), int(hi.x) + 1):
					for y in range(int(lo.y), int(hi.y) + 1):
						for z in range(int(lo.z), int(hi.z) + 1):
							for ti: int in g.get(Vector3i(x, y, z), []):
								if seen.has(ti):
									continue
								seen[ti] = true
								var t: Array = tris[ti]
								if Geometry3D.segment_intersects_triangle(prev, p, t[0], t[1], t[2]) == null:
									continue
								var q := _closest_interior(p, t[0], t[1], t[2])
								var depth: float = -float(q[1]) if not q.is_empty() else 0.0
								crossings += 1
								if depth > worst:
									worst = depth
									at = _v(p)
				prev = p
	return {"deg": snappedf(deg, 0.01), "maxCrossMm": snappedf(worst * 1000.0, 0.01), "crossings": crossings, "at": at, "tested": tested}


## [distance, signed distance along the face's outward normal] when p projects inside triangle a b c (front faces
## clockwise: the outward normal is the reversed cross), else [].
static func _closest_interior(p: Vector3, a: Vector3, b: Vector3, c: Vector3) -> Array:
	var n := (b - a).cross(c - a)
	var l := n.length()
	if l < 1e-12:
		return []
	n = -n / l
	var h := (p - a).dot(n)
	var q := p - n * h
	var v0 := b - a
	var v1 := c - a
	var v2 := q - a
	var d00 := v0.dot(v0)
	var d01 := v0.dot(v1)
	var d11 := v1.dot(v1)
	var d20 := v2.dot(v0)
	var d21 := v2.dot(v1)
	var den := d00 * d11 - d01 * d01
	if absf(den) < 1e-18:
		return []
	var v := (d11 * d20 - d01 * d21) / den
	var w := (d00 * d21 - d01 * d20) / den
	var u := 1.0 - v - w
	if u < 0.0 or v < 0.0 or w < 0.0:
		return []
	return [absf(h), h]


static func _v(p: Vector3) -> Array:
	return [snappedf(p.x, 0.0001), snappedf(p.y, 0.0001), snappedf(p.z, 0.0001)]

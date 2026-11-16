## The Pragati Maidan tunnel's paint (P2-032, TUN-T1 of game/world/infra/kit_tunnel.gd, from the owner's photos in
## harness/design/reference/owner/pragati_maidan_tunnel/): the inside wave band, the ramps' river scene and the wide
## section's painted pillars. The art itself is drawn by tunnel_mural.gdshader (materials "mural_wave", "mural_ramp",
## "mural_pillar" of game/world/systems/infra.gd), so it stays sharp at driving distance; this file lays the quads with
## UV = (metres along the run, metres over the road). Pure.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const K := preload("res://world/infra/infra_kit.gd")
const T := preload("res://world/infra/kit_tunnel.gd")

const PILLAR_EVERY_M := 2.4
const PILLAR_W_M := 1.1
## A pillar's shaft and plinth stand on the kerb in front of the wall (the kerb is 0.3 m deep): never over the road.
const SHAFT_D_M := 0.27
const PLINTH_D_M := 0.29
const PLINTH_W_M := 1.5
const PLINTH_H_M := 0.9
const PILLAR_GAP := Color("#8a877e")
const PILLAR_BAND := Color("#5b2f86")
const PILLAR_COLS := [Color("#f07a2a"), Color("#7b3f9e"), Color("#1f8f8f"), Color("#f2b51c")]
## The road finish inside a roofed stretch: mid grey-olive asphalt (its wear is drawn by tunnel_lit.gdshader).
const ROAD := Color("#62615d")
## A raised walkway's top: worn concrete.
const WALKWAY := Color("#a29f95")
## The inside walls' base coats (tunnel_mural.gdshaderinc M_YELLOW and M_GREEN): the dado under each takes its wall's.
const WALL_YELLOW := Color("#d6b033")
const WALL_GREEN := Color("#33733b")
## The bake's kerb and footpath top over the road, and the kerb's width (m).
const KERB_H_M := 0.15
const KERB_W_M := 0.3
## The ramp shader reads the height left to the wall top from the colour's red channel, over this many metres.
const LEFT_SCALE_M := 16.0


## The mural of one wall segment from the dado to its top: inside (roofed) the wave band from 1.0 m, on a ramp the
## river scene from 0.7 m. a and b are the road edge at the lane top (offset off the wall), ta and tb the wall top.
## Cut into bands up the wall (`T.heights`) so the strip light, worked out per vertex, falls off down the wall.
static func band(m: KitMesh, a: Vector3, b: Vector3, ta: float, tb: float, sa: float, sb: float, want: Vector3, roofed: bool, scheme := 0.0) -> void:
	var y0 := 1.0 if roofed else 0.7
	if ta - a.y <= y0 + 0.02 and tb - b.y <= y0 + 0.02:
		return
	m.use("main", "mural_wave" if roofed else "mural_ramp")
	var hp := T.heights_pair(a.y + y0, maxf(ta, a.y + y0), b.y + y0, maxf(tb, b.y + y0))
	var ya: PackedFloat32Array = hp[0]
	var yb: PackedFloat32Array = hp[1]
	var la := maxf(ta, a.y + y0) - a.y - y0
	var lb := maxf(tb, b.y + y0) - b.y - y0
	for k in ya.size() - 1:
		# the shader reads the height left to the wall top from the red channel, the wall's palette from the green
		var c0 := Color((la - (ya[k] - a.y - y0)) / LEFT_SCALE_M, scheme, 0)
		var c1 := Color((lb - (yb[k] - b.y - y0)) / LEFT_SCALE_M, scheme, 0)
		var c2 := Color((lb - (yb[k + 1] - b.y - y0)) / LEFT_SCALE_M, scheme, 0)
		var c3 := Color((la - (ya[k + 1] - a.y - y0)) / LEFT_SCALE_M, scheme, 0)
		_oquad_uv(m, _at(a, ya[k]), _at(b, yb[k]), _at(b, yb[k + 1]), _at(a, ya[k + 1]), Vector2(sa, ya[k] - a.y), Vector2(sb, yb[k] - b.y), Vector2(sb, yb[k + 1] - b.y), Vector2(sa, ya[k + 1] - a.y), c0, c1, c2, c3, want)
	m.use("main", "matte")


## The wall behind the wide section's pillars (owner photo 03): the other carriageway shows between them, so the wall
## there is painted as that lit space, a soft grey over a dark foot, from the plinths up.
static func gap(m: KitMesh, a: Vector3, b: Vector3, ta: float, tb: float, sa: float, sb: float, want: Vector3) -> void:
	m.use("main", "tunnel_wall")
	var hp := T.heights_pair(a.y + 0.3, ta, b.y + 0.3, tb)
	var ya: PackedFloat32Array = hp[0]
	var yb: PackedFloat32Array = hp[1]
	for k in ya.size() - 1:
		T._wall_quad(m, a, b, ya[k], yb[k], ya[k + 1], yb[k + 1], sa, sb, a.y, b.y, ta, tb, want, PILLAR_GAP)
	m.use("main", "matte")


## One pillar of the wide section's central line (owner photo 03), standing on the kerb in front of the wall between
## the two carriageways: a white plinth with orange flame panels and an uplight, a square shaft painted on its front
## and sides (the mandala of tunnel_mural.gdshaderinc, colour by k) up into the soffit's curve, a purple and saffron
## band under the top. `foot` is the wall's foot at the kerb top, `inw` into the road, `d` along the wall (plan).
static func pillar(m: KitMesh, foot: Vector3, top: float, inw: Vector3, d: Vector2, k: int) -> void:
	var along := Vector3(d.x, 0, d.y)
	var hw := PILLAR_W_M * 0.5
	var col: Color = PILLAR_COLS[posmod(k, 4)]
	var h := top - foot.y
	if h < 2.5:
		return
	m.use("main", "tunnel_lit")
	# the plinth and its flame panels
	K.post(m, foot + inw * (PLINTH_D_M * 0.5), Vector3(PLINTH_D_M, PLINTH_H_M, PLINTH_W_M), d, T.WHITE)
	var fr := foot + inw * (PLINTH_D_M + 0.006)
	for j in 3:
		var x := (float(j) - 1.0) * PLINTH_W_M / 3.0
		var w := PLINTH_W_M / 3.0 * 0.48
		_otri(m, fr + along * (x - w), fr + along * (x + w), fr + along * (x + w * 0.35) + Vector3(0, PLINTH_H_M * 0.92, 0), inw, T.ORANGE if j != 1 else T.T1_YELLOW)
		_otri(m, fr + along * (x - w), fr + along * (x - w * 0.2) + Vector3(0, PLINTH_H_M * 0.7, 0), fr + along * (x + w * 0.35) + Vector3(0, PLINTH_H_M * 0.92, 0), inw, T.ORANGE)
	# the uplight on the plinth, black with a lens
	var lamp := foot + inw * (PLINTH_D_M - 0.1) + Vector3(0, PLINTH_H_M, 0)
	m.lathe(PackedVector2Array([Vector2(0.05, 0.0), Vector2(0.06, 0.03), Vector2(0.085, 0.13), Vector2(0.085, 0.13), Vector2(0.07, 0.13)]), 8, lamp, T.BLACK)
	m.use("main", "tunnel_glow")
	m.lathe(PackedVector2Array([Vector2(0.07, 0.125), Vector2(0.0, 0.125)]), 8, lamp, Color(T.WARM_LED, 0.45))
	# the shaft: front and both sides painted, from the plinth up
	var y0 := foot.y + PLINTH_H_M
	var ys := T.heights(y0, top)
	var f0 := foot + inw * SHAFT_D_M
	m.use("main", "mural_pillar")
	for q in ys.size() - 1:
		var lo := ys[q]
		var hi := ys[q + 1]
		var ul := lo - foot.y
		var uh := hi - foot.y
		_oquad_uv(m, _at(f0 - along * hw, lo), _at(f0 + along * hw, lo), _at(f0 + along * hw, hi), _at(f0 - along * hw, hi), Vector2(0, ul), Vector2(PILLAR_W_M, ul), Vector2(PILLAR_W_M, uh), Vector2(0, uh), col, col, col, col, inw)
		for sg in [-1.0, 1.0]:
			var e: Vector3 = along * (hw * sg)
			_oquad_uv(m, _at(foot + e, lo), _at(f0 + e, lo), _at(f0 + e, hi), _at(foot + e, hi), Vector2(3.0, ul), Vector2(3.0 + SHAFT_D_M, ul), Vector2(3.0 + SHAFT_D_M, uh), Vector2(3.0, uh), col, col, col, col, along * sg)
	# the band under the top: purple, a saffron line over it
	m.use("main", "tunnel_lit")
	var bt := minf(top - 0.75, y0 + h * 0.85)
	var fb := f0 + inw * 0.006
	K.oquad(m, _at(fb - along * hw, bt - 0.45), _at(fb + along * hw, bt - 0.45), _at(fb + along * hw, bt), _at(fb - along * hw, bt), inw, PILLAR_BAND)
	K.oquad(m, _at(fb - along * hw, bt), _at(fb + along * hw, bt), _at(fb + along * hw, bt + 0.14), _at(fb - along * hw, bt + 0.14), inw, T.T1_SAFFRON)
	m.use("main", "matte")


## The road inside a roofed stretch (owner photos 02 and 03): light grey concrete instead of the city's dark asphalt,
## a finish laid 8 mm over the drawn road between the walls under one ceiling run, its height at each corner read from
## the lane lines of the tile (tlines: the road at its stations, level across). Where an edge line runs over 0.5 m off
## a wall there is a raised walkway (the bake's footpath and kerb, 0.15 m): it gets the same finish on its top and a
## black and white striped kerb. Lit by the strips like the walls.
## `index` is line_index(lines), made once per tile by the caller (empty: made here).
static func road(m: KitMesh, c: Dictionary, lines: Array, mouths := PackedVector2Array(), index := {}) -> void:
	var pts := K.points(c.p, 6)
	var n := pts.size()
	if n < 2 or lines.is_empty():
		return
	var petals: bool = T.finish(str(c.v)).get("marigold", false)
	if index.is_empty():
		index = line_index(lines)
	var segs: Array = index.segs
	var edges: Array = index.edges
	var sgrid: Dictionary = index.sgrid
	var egrid: Dictionary = index.egrid
	var none := PackedInt32Array()
	var L: Array[Vector3] = []
	var R: Array[Vector3] = []
	var WL := PackedFloat32Array()
	var WR := PackedFloat32Array()
	var S := PackedFloat32Array()
	var s := float(c.get("s0", 0.0))
	for i in n:
		var q: Array = pts[i]
		var l := Vector3(float(q[0]), float(q[1]), float(q[2]))
		var r := Vector3(float(q[3]), float(q[4]), float(q[5]))
		var inset := (r - l).normalized() * 0.02
		L.append(Vector3(l.x + inset.x, _road_y(segs, l.x, l.z, l.y, sgrid.get(_cell(l.x, l.z), none)), l.z + inset.z))
		R.append(Vector3(r.x - inset.x, _road_y(segs, r.x, r.z, r.y, sgrid.get(_cell(r.x, r.z), none)), r.z - inset.z))
		WL.append(_walkway(edges, l, l.y, egrid.get(_cell(l.x, l.z), none)))
		WR.append(_walkway(edges, r, r.y, egrid.get(_cell(r.x, r.z), none)))
		if i > 0:
			s += Vector2((L[i] + R[i]).x - (L[i - 1] + R[i - 1]).x, (L[i] + R[i]).z - (L[i - 1] + R[i - 1]).z).length() * 0.5
		S.append(s)
	m.use("main", "tunnel_lit")
	for i in n - 1:
		if is_nan(L[i].y) or is_nan(R[i].y) or is_nan(L[i + 1].y) or is_nan(R[i + 1].y):
			continue
		var up := Vector3(0, 0.008, 0)
		# the asphalt (tunnel_road: UV metres along the run and across from the left kerb line, the alpha the metres
		# to the nearest kerb line over 4 m), cut across at the kerb lines and near them
		# petals only where the inauguration garlands hang (near the main tunnel's mouths, kit_tunnel.gd)
		var mid := (L[i] + R[i]) * 0.5
		var near_mouth := T.mouth_distance(Vector2(mid.x, mid.z), mouths) < T.GARLAND_REACH_M
		m.use("main", "tunnel_road_petals" if petals and near_mouth else "tunnel_road")
		var rw0 := Vector2(R[i].x - L[i].x, R[i].z - L[i].z).length()
		var rw1 := Vector2(R[i + 1].x - L[i + 1].x, R[i + 1].z - L[i + 1].z).length()
		var q0 := _road_cuts(rw0, WL[i], WR[i])
		var q1 := _road_cuts(rw1, WL[i + 1], WR[i + 1])
		for k in q0.size() - 1:
			var a0: Vector3 = q0[k]
			var a1: Vector3 = q1[k]
			var b0: Vector3 = q0[k + 1]
			var b1: Vector3 = q1[k + 1]
			_oquad_uv(m, L[i].lerp(R[i], a0.x / rw0) + up, L[i + 1].lerp(R[i + 1], a1.x / rw1) + up, L[i + 1].lerp(R[i + 1], b1.x / rw1) + up, L[i].lerp(R[i], b0.x / rw0) + up,
				Vector2(S[i], a0.y), Vector2(S[i + 1], a1.y), Vector2(S[i + 1], b1.y), Vector2(S[i], b0.y),
				T._shade(ROAD, a0.z / 4.0), T._shade(ROAD, a1.z / 4.0), T._shade(ROAD, b1.z / 4.0), T._shade(ROAD, b0.z / 4.0), Vector3.UP)
		m.use("main", "tunnel_lit")
		# the walkways: their top in the finish, the kerb at the road side striped black and white
		for side in 2:
			var w0 := WL[i] if side == 0 else WR[i]
			var w1 := WL[i + 1] if side == 0 else WR[i + 1]
			if is_nan(w0) or is_nan(w1):
				continue
			var a0 := L[i] if side == 0 else R[i]
			var a1 := L[i + 1] if side == 0 else R[i + 1]
			var d0 := ((R[i] - L[i]) if side == 0 else (L[i] - R[i]))
			var d1 := ((R[i + 1] - L[i + 1]) if side == 0 else (L[i + 1] - R[i + 1]))
			d0 = Vector3(d0.x, 0, d0.z).normalized()
			d1 = Vector3(d1.x, 0, d1.z).normalized()
			var top := Vector3(0, KERB_H_M + 0.008, 0)
			var k0 := a0 + d0 * maxf(w0 - KERB_W_M, 0.0) + top
			var k1 := a1 + d1 * maxf(w1 - KERB_W_M, 0.0) + top
			K.oquad(m, a0 + top, a1 + top, k1, k0, Vector3.UP, WALKWAY)
			var e0 := a0 + d0 * w0
			var e1 := a1 + d1 * w1
			m.use("main", "tunnel_wall")
			_kerb(m, k0, k1, e0 + top, e1 + top, e0 + Vector3(0, 0.008, 0), e1 + Vector3(0, 0.008, 0), S[i], S[i + 1], -d0)
			m.use("main", "tunnel_lit")
	m.use("main", "matte")


## Where a road `rw` wide is cut across, with walkways wl and wr wide at its sides (NAN: none): per cut
## Vector3(metres from the left wall, metres from the left kerb line, metres to the nearest kerb line).
static func _road_cuts(rw: float, wl: float, wr: float) -> Array:
	var l := 0.0 if is_nan(wl) else minf(wl, rw * 0.4)
	var r := 0.0 if is_nan(wr) else minf(wr, rw * 0.4)
	var half := (rw - l - r) * 0.5
	var out := []
	for e: float in [-l, 0.0, 0.6, 2.0]:
		var x := minf(e, half)
		out.append(Vector3(l + x, x, maxf(x, 0.0)))
	out.append(Vector3(l + half, half, half))
	for e: float in [2.0, 0.6, 0.0, -r]:
		var x := minf(e, half)
		out.append(Vector3(rw - r - x, rw - r - x - l, maxf(x, 0.0)))
	return out


## A kerb's top (from k to e, both at its top) and its face (from e's top down to the road), in 0.5 m black and white
## stripes by the run's metres sa to sb; `want` points from the road into the walkway (the face looks the other way).
static func _kerb(m: KitMesh, k0: Vector3, k1: Vector3, e0: Vector3, e1: Vector3, f0: Vector3, f1: Vector3, sa: float, sb: float, want: Vector3) -> void:
	var j0 := floori(sa / 0.5)
	var j1 := floori(sb / 0.5)
	for j in range(j0, j1 + 1):
		var u0 := clampf((j * 0.5 - sa) / maxf(1e-3, sb - sa), 0.0, 1.0)
		var u1 := clampf(((j + 1) * 0.5 - sa) / maxf(1e-3, sb - sa), 0.0, 1.0)
		if u1 - u0 < 1e-3:
			continue
		# worn paint like the kerb bands on the walls (tunnel_wall's kerb band: UV metres along, -1 less the height
		# over the road; the top as if 0.2 to 0.4 m up; the alpha the neighbouring stripes' paint, P2-074)
		var col := Color(T.WHITE if j % 2 == 0 else T.BLACK, 0.0 if j % 2 == 0 else 0.5)
		var s0 := lerpf(sa, sb, u0)
		var s1 := lerpf(sa, sb, u1)
		var kh := e0.y - f0.y
		_oquad_uv(m, k0.lerp(k1, u0), k0.lerp(k1, u1), e0.lerp(e1, u1), e0.lerp(e1, u0), Vector2(s0, -1.4), Vector2(s1, -1.4), Vector2(s1, -1.2), Vector2(s0, -1.2), col, col, col, col, Vector3.UP)
		_oquad_uv(m, f0.lerp(f1, u0), f0.lerp(f1, u1), e0.lerp(e1, u1), e0.lerp(e1, u0), Vector2(s0, -1.0), Vector2(s1, -1.0), Vector2(s1, -1.0 - kh), Vector2(s0, -1.0 - kh), col, col, col, col, -want)


## Plan cell of line_index's grids (m), and how far they reach: _road_y looks 12 m, _walkway 4 m.
const LINE_CELL := 8.0
const ROAD_REACH_M := 12.0
const WALK_REACH_M := 4.0


## The lane line segments of a tile's tlines, made once per tile (P2-189: road() made them again for every ceiling run
## and looked through all of them for every corner): {segs, edges (the edge lines, m 3), sgrid and egrid (plan cell ->
## indices of the segments that may come within ROAD_REACH_M and WALK_REACH_M of a point of the cell, in order)}.
static func line_index(lines: Array) -> Dictionary:
	var segs := []
	var edges := []
	for l: Dictionary in lines:
		var q := K.points(l.p, 3)
		for i in q.size() - 1:
			var sg := [Vector3(float(q[i][0]), float(q[i][1]), float(q[i][2])), Vector3(float(q[i + 1][0]), float(q[i + 1][1]), float(q[i + 1][2]))]
			segs.append(sg)
			if int(l.get("m", 0)) == 3:
				edges.append(sg)
	return {"segs": segs, "edges": edges, "sgrid": _seg_grid(segs, ROAD_REACH_M), "egrid": _seg_grid(edges, WALK_REACH_M)}


static func _seg_grid(segs: Array, reach: float) -> Dictionary:
	var out := {}
	for k in segs.size():
		var a: Vector3 = segs[k][0]
		var b: Vector3 = segs[k][1]
		# a point within `reach` of the segment in plan lies inside its box grown by `reach`
		var x0 := floori((minf(a.x, b.x) - reach) / LINE_CELL)
		var x1 := floori((maxf(a.x, b.x) + reach) / LINE_CELL)
		var z0 := floori((minf(a.z, b.z) - reach) / LINE_CELL)
		var z1 := floori((maxf(a.z, b.z) + reach) / LINE_CELL)
		for cz in range(z0, z1 + 1):
			for cx in range(x0, x1 + 1):
				var key := Vector2i(cx, cz)
				if not out.has(key):
					out[key] = PackedInt32Array()
				var lst: PackedInt32Array = out[key]
				lst.append(k)
				out[key] = lst
	return out


static func _cell(x: float, z: float) -> Vector2i:
	return Vector2i(floori(x / LINE_CELL), floori(z / LINE_CELL))


## The width of a walkway or kerb beside a wall corner p (plan metres to the nearest edge line, the kerb's road side),
## or NAN when the edge line runs within 0.15 m of the wall (no kerb) or none is within 4 m at the road's level.
## `cand` are the indices of `edges` that may lie within 4 m of p (line_index's egrid), in order.
static func _walkway(edges: Array, p: Vector3, ceil_y: float, cand: PackedInt32Array) -> float:
	var best := INF
	for e in cand:
		var sg: Array = edges[e]
		var a: Vector3 = sg[0]
		var b: Vector3 = sg[1]
		var dx := b.x - a.x
		var dz := b.z - a.z
		var l2 := dx * dx + dz * dz
		var t := 0.0 if l2 < 1e-8 else clampf(((p.x - a.x) * dx + (p.z - a.z) * dz) / l2, 0.0, 1.0)
		var py := lerpf(a.y, b.y, t)
		if py > ceil_y - 3.5 or py < ceil_y - 9.0:
			continue
		best = minf(best, Vector2(p.x - a.x - dx * t, p.z - a.z - dz * t).length())
	return best if best >= 0.15 and best <= 4.0 else NAN


## The road under a ceiling corner: the nearest lane line in plan between 3.5 and 9 m under the ceiling, read where
## the corner projects on it; NAN when there is none within 12 m.
## `cand` are the indices of `segs` that may lie within 12 m of (x, z) (line_index's sgrid), in order.
static func _road_y(segs: Array, x: float, z: float, ceil_y: float, cand: PackedInt32Array) -> float:
	var best := INF
	var y := NAN
	for e in cand:
		var sg: Array = segs[e]
		var a: Vector3 = sg[0]
		var b: Vector3 = sg[1]
		var dx := b.x - a.x
		var dz := b.z - a.z
		var l2 := dx * dx + dz * dz
		var t := 0.0 if l2 < 1e-8 else clampf(((x - a.x) * dx + (z - a.z) * dz) / l2, 0.0, 1.0)
		var py := lerpf(a.y, b.y, t)
		if py > ceil_y - 3.5 or py < ceil_y - 9.0:
			continue
		var d := Vector2(x - a.x - dx * t, z - a.z - dz * t).length()
		if d < best:
			best = d
			y = py
	return y if best < 12.0 else NAN


static func _at(p: Vector3, y: float) -> Vector3:
	return Vector3(p.x, y, p.z)


## A triangle turned to face `want`.
static func _otri(m: KitMesh, a: Vector3, b: Vector3, c: Vector3, want: Vector3, col: Color) -> void:
	if (b - a).cross(c - a).dot(want) >= 0.0:
		m.tri(a, b, c, col)
	else:
		m.tri(a, c, b, col)


static func _up(p: Vector3, y: float) -> Vector3:
	return Vector3(p.x, p.y + y, p.z)


## A UV quad turned to face `want` (whatever the order of its corners), the UVs and colours following their corners.
static func _oquad_uv(m: KitMesh, a: Vector3, b: Vector3, c: Vector3, d: Vector3, ua: Vector2, ub: Vector2, uc: Vector2, ud: Vector2, ca: Color, cb: Color, cc: Color, cd: Color, want: Vector3) -> void:
	var nrm := (b - a).cross(c - a) + (c - a).cross(d - a)
	if nrm.dot(want) >= 0.0:
		m.quad_uv(a, b, c, d, ua, ub, uc, ud, ca, cb, cc, cd)
	else:
		m.quad_uv(a, d, c, b, ua, ud, uc, ub, ca, cd, cc, cb)


## Per wall run of a tile (twalls), per point: true where a roofed TUN-T1 wall faces another roofed wall across a gap
## under 3.5 m (the two carriageways side by side: the wide section's central line of pillars, owner photo 03).
static func median_flags(walls: Array) -> Array:
	var pts := []
	var grid := {}
	for wi in walls.size():
		var w: Dictionary = walls[wi]
		if int(w.get("r", 0)) != 1:
			continue
		var q := K.points(w.p, 7)
		for k in q.size():
			var e := {"x": float(q[k][0]), "z": float(q[k][2]), "ox": float(q[k][5]), "oz": float(q[k][6]), "w": wi}
			pts.append(e)
			var cell := Vector2i(floori(e.x / 4.0), floori(e.z / 4.0))
			if not grid.has(cell):
				grid[cell] = []
			grid[cell].append(e)
	var out := []
	for wi in walls.size():
		var w: Dictionary = walls[wi]
		var q := K.points(w.p, 7)
		var flags := []
		for k in q.size():
			var hit := false
			if str(w.v) == "TUN-T1" and int(w.get("r", 0)) == 1:
				var x := float(q[k][0])
				var z := float(q[k][2])
				var ox := float(q[k][5])
				var oz := float(q[k][6])
				var c := Vector2i(floori(x / 4.0), floori(z / 4.0))
				for dz in range(-1, 2):
					for dx in range(-1, 2):
						for e: Dictionary in grid.get(c + Vector2i(dx, dz), []):
							if int(e.w) == wi:
								continue
							var ddx: float = e.x - x
							var ddz: float = e.z - z
							var along := ddx * ox + ddz * oz
							var side := absf(ddx * oz - ddz * ox)
							if along > 0.05 and along < 3.5 and side < 3.0 and ox * float(e.ox) + oz * float(e.oz) < -0.5:
								hit = true
								break
						if hit:
							break
					if hit:
						break
			flags.append(hit)
		out.append(flags)
	return out

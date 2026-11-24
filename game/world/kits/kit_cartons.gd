## The cartons a shop stacks at its step (kit_goods.gd `goods` "cartons"; P2-313 round 2, split out of kit_goods.gd by
## P2-348 for the module size limit): kraft board boxes in the module frame and paint codes of module_mesh.gd, shaded
## by goods_b.gdshaderinc goods_carton from their UV.
extends RefCounted

const M := preload("res://world/kits/module_mesh.gd")


## A hash of an integer, 0..1 (the same draws as kit_goods.gd `_h`).
static func _h(i: int) -> float:
	return fposmod(sin(float(i) * 12.9898 + 4.1) * 43758.5453, 1.0)


## (P2-313 round 2, P2-348) A carton (critic P2-313 round 1, 5.94: plain bright cubes with razor edges; round 2, 6.81:
## chamfered soft blobs, one uniform bevel, no crush): its front, ends and top as grids of thirds that bulge softly (a
## full carton), the edges round the front and the top rounded off 5 to 11 mm (each box its own), a pressed top front
## corner on some (`sh` [crush 0 none, 1 left, 2 right; the dent's u, v on the front and its depth]) and a dent in the
## front of others. Tape over the flaps' seam (front to back) and down the front with its torn end curling off the
## board, a plastic strap over some, a paper label on some; `open` leaves the top open, its flaps standing up, the
## goods inside under newspaper. UV for the kit shader's board (goods_b.gdshaderinc goods_carton: 400 + box * 8 + face *
## 2 + u, v; faces 0 front, 1 the ends, 2 the top, 3 a label). The back and the bottom stand against the shop front and
## the step: not drawn.
static func carton(m: M, lo: Vector3, hi: Vector3, bid: int, c: Color, sh: Array, tape: bool, strap: bool, label: bool, open := false) -> void:
	var e := 0.005 + 0.006 * _h(bid * 7 + 3)
	var X := [lo.x, lo.x + e, lerpf(lo.x, hi.x, 1.0 / 3.0), lerpf(lo.x, hi.x, 2.0 / 3.0), hi.x - e, hi.x]
	var Y := [lo.y, lerpf(lo.y, hi.y, 1.0 / 3.0), lerpf(lo.y, hi.y, 2.0 / 3.0), hi.y - e]
	var Z := [lo.z, (lo.z + hi.z) * 0.5, hi.z - e]
	m.paint(M.INTERIOR, M.OWN, c)
	# the front (+z): columns X (the outer two on the rounds to the ends), rows Y and the top edge
	var g := []
	for i in X.size():
		var cl := []
		for j in Y.size() + 1:
			var x: float = X[i]
			var top := j == Y.size()
			var outer := i == 0 or i == X.size() - 1
			if top:
				x = clampf(x, lo.x + e, hi.x - e)
			cl.append(Vector3(x, hi.y if top else float(Y[j]), hi.z - e if (outer or top) else hi.z))
		g.append(cl)
	_carton_grid(m, g, 0, lo, hi, bid, sh, true)
	# the top (+y): columns X (the outer two on the rounds), rows back to the front edge
	if not open:
		g = []
		for i in X.size():
			var cl := []
			for zz: float in Z:
				cl.append(Vector3(X[i], hi.y - e if (i == 0 or i == X.size() - 1) else hi.y, zz))
			g.append(cl)
		_carton_grid(m, g, 2, lo, hi, bid, sh, false)
	# the two ends
	for side in 2:
		g = []
		var x: float = lo.x if side == 0 else hi.x
		for zz: float in Z:
			var cl := []
			for yy: float in Y:
				cl.append(Vector3(x, yy, zz))
			g.append(cl)
		_carton_grid(m, g, 1, lo, hi, bid, sh, side == 0)
	if open:
		_carton_open(m, lo, hi, e, bid, c, sh)
	m.fine = true
	if tape:
		# brown packing tape along the flaps' seam, front to back over the top, round the edge and down the front, its
		# torn end curling off the board
		m.paint(M.IRON, M.OWN, Color(0.45, 0.35, 0.22))
		var path := [[2, 0.5, 0.0], [2, 0.5, 0.5], [2, 0.5, (hi.z - e - lo.z) / (hi.z - lo.z)], [0, 0.5, (hi.y - e - lo.y) / (hi.y - lo.y)],
			[0, 0.5, (hi.y - e - 0.1 - lo.y) / (hi.y - lo.y)]]
		var end := _carton_strip(m, path, 0.03, lo, hi, sh, Vector3.RIGHT)
		var a0: Vector3 = end[0]
		var a1: Vector3 = end[1]
		var b0 := a0 + Vector3(0.003, -0.026, 0.012)
		var b1 := a1 + Vector3(-0.002, -0.024, 0.01)
		m.both(a0, a1, b1, b0)
		m.both(b0, b1, b1 + Vector3(0.0, -0.01, 0.026), b0 + Vector3(0.004, -0.014, 0.024))
	if strap:
		# a blue plastic strap over the top and down the front to the step
		m.paint(M.IRON, M.OWN, Color(0.12, 0.26, 0.5))
		var su := 0.28
		var path2 := [[2, su, 0.0], [2, su, (hi.z - e - lo.z) / (hi.z - lo.z)], [0, su, (hi.y - e - lo.y) / (hi.y - lo.y)], [0, su, 0.5], [0, su, 0.0]]
		_carton_strip(m, path2, 0.008, lo, hi, sh, Vector3.RIGHT)
	if label:
		# a paper label low on the front (its print the kit shader's: face 3)
		m.paint(M.INTERIOR, M.OWN, Color(0.85, 0.84, 0.8))
		var pts := []
		for k in 4:
			var u: float = [0.08, 0.36, 0.36, 0.08][k]
			var v: float = [0.12, 0.12, 0.4, 0.4][k]
			pts.append(_carton_pt(0, u, v, lo, hi, sh) + Vector3(0, 0, 0.006))
		var uv := PackedVector2Array()
		for k in 4:
			uv.append(Vector2(400.0 + bid * 8 + 6.0 + [0.0, 1.0, 1.0, 0.0][k], [0.0, 0.0, 1.0, 1.0][k]))
		m.quad(pts[0], pts[1], pts[2], pts[3], uv)
	m.fine = false


## (P2-348) An opened carton's top: the board's inner walls down to the goods packed under newspaper, the two long flaps
## standing up and leaning out from the ends, one short flap folded out over the front.
static func _carton_open(m: M, lo: Vector3, hi: Vector3, e: float, bid: int, c: Color, sh: Array) -> void:
	var t := 0.006
	var fill := hi.y - 0.09
	var ub := 400.0 + bid * 8 + 2.0
	m.paint(M.INTERIOR, M.OWN, c.darkened(0.2))
	var a := Vector3(lo.x + t, hi.y - e, lo.z + t)
	var b := Vector3(hi.x - t, hi.y - e, hi.z - e - t)
	# the inner walls (facing in) from the rim down to the fill: the back one faces the street, the front one away
	var wuv := PackedVector2Array([Vector2(ub, 0.0), Vector2(ub + 1.0, 0.0), Vector2(ub + 1.0, 0.3), Vector2(ub, 0.3)])
	m.quad(Vector3(a.x, fill, a.z), Vector3(b.x, fill, a.z), Vector3(b.x, b.y, a.z), Vector3(a.x, a.y, a.z), wuv)
	m.quad(Vector3(b.x, fill, b.z), Vector3(a.x, fill, b.z), Vector3(a.x, a.y, b.z), Vector3(b.x, b.y, b.z), wuv)
	m.quad(Vector3(b.x, fill, a.z), Vector3(b.x, fill, b.z), Vector3(b.x, b.y, b.z), Vector3(b.x, b.y, a.z), wuv)
	m.quad(Vector3(a.x, fill, b.z), Vector3(a.x, fill, a.z), Vector3(a.x, a.y, a.z), Vector3(a.x, a.y, b.z), wuv)
	# the goods under a sheet of newsprint, crumpled
	m.paint(M.CLOTH, M.OWN, Color(0.62, 0.6, 0.55))
	var mx := (a.x + b.x) * 0.5
	var mz := (a.z + b.z) * 0.5
	var hump := Vector3(mx + 0.03, fill + 0.035, mz - 0.02)
	var cs := [Vector3(a.x, fill, a.z), Vector3(b.x, fill + 0.01, a.z), Vector3(b.x, fill, b.z), Vector3(a.x, fill + 0.015, b.z)]
	for k in 4:
		var p0: Vector3 = cs[k]
		var p1: Vector3 = cs[(k + 1) % 4]
		m.quad(p1, p0, hump, hump)
	# the long flaps: hinged on the top of each end, standing up and leaning out; board both sides
	m.paint(M.INTERIOR, M.OWN, c)
	var half := (hi.x - lo.x) * 0.5 - 0.01
	for side in 2:
		var hx: float = lo.x if side == 0 else hi.x
		var out := -1.0 if side == 0 else 1.0
		var ang := 0.35 + 0.35 * _h(bid * 3 + side)
		var tip := Vector3(hx + out * half * sin(ang), hi.y + half * cos(ang), 0.0)
		var p0 := Vector3(hx, hi.y, lo.z + 0.01)
		var p1 := Vector3(hx, hi.y, hi.z - e - 0.005)
		var p2 := Vector3(tip.x, tip.y, hi.z - e - 0.012)
		var p3 := Vector3(tip.x, tip.y - 0.01, lo.z + 0.015)
		var fu := 400.0 + bid * 8 + 2.0
		m.both(p0, p1, p2, p3, PackedVector2Array([Vector2(fu, 0.0), Vector2(fu, 1.0), Vector2(fu + 0.5, 1.0), Vector2(fu + 0.5, 0.0)]))
	# the short front flap folded out and down over the front, a little open
	var fz := hi.z - e
	var fh := 0.1
	m.both(Vector3(lo.x + 0.03, hi.y, fz), Vector3(hi.x - 0.03, hi.y, fz), Vector3(hi.x - 0.035, hi.y + fh * 0.35, fz + fh * 0.94),
		Vector3(lo.x + 0.04, hi.y + fh * 0.3, fz + fh * 0.95),
		PackedVector2Array([Vector2(400.0 + bid * 8 + 4.0, 0.0), Vector2(400.0 + bid * 8 + 5.0, 0.0), Vector2(400.0 + bid * 8 + 5.0, 0.2), Vector2(400.0 + bid * 8 + 4.0, 0.2)]))


## A point on a carton's face at (u, v) across it (0..1), with the face's bulge, the dent and the pressed corner: faces
## 0 front, 1 the left end (u along z), 2 the top (v along z).
static func _carton_pt(face: int, u: float, v: float, lo: Vector3, hi: Vector3, sh: Array) -> Vector3:
	var d := hi - lo
	var p: Vector3
	if face == 0:
		p = Vector3(lo.x + u * d.x, lo.y + v * d.y, hi.z)
	elif face == 2:
		p = Vector3(lo.x + u * d.x, hi.y, lo.z + v * d.z)
	else:
		p = Vector3(lo.x, lo.y + v * d.y, lo.z + u * d.z)
	return _carton_warp(p, lo, hi, sh)


## The carton's shape from its box: each face bulges softly (a full carton); a pressed top front corner sags and its
## board buckles out round the press (`sh`[0] 1 left, 2 right); a dent pushes the front in at (`sh`[1], `sh`[2]) by
## `sh`[3]. A pure function of the position, so the faces, rounds, tape and label that share a point move it alike.
static func _carton_warp(p: Vector3, lo: Vector3, hi: Vector3, sh: Array) -> Vector3:
	var d := hi - lo
	var f := (p - lo) / d
	var q := p
	var bz := sin(PI * clampf(f.x, 0.0, 1.0)) * sin(PI * clampf(f.y, 0.0, 1.0))
	var by := sin(PI * clampf(f.x, 0.0, 1.0)) * sin(PI * clampf(f.z, 0.0, 1.0))
	var bx := sin(PI * clampf(f.z, 0.0, 1.0)) * sin(PI * clampf(f.y, 0.0, 1.0))
	q.z += 0.007 * bz * smoothstep(0.9, 1.0, f.z)
	q.y += 0.005 * by * smoothstep(0.9, 1.0, f.y)
	q.x += 0.005 * bx * (smoothstep(0.9, 1.0, f.x) - smoothstep(0.9, 1.0, 1.0 - f.x))
	var crush: int = sh[0]
	if crush > 0:
		var cc := Vector3(lo.x if crush == 1 else hi.x, hi.y, hi.z)
		var r := minf(0.26, 0.66 * minf(d.x, d.z))
		var w := clampf(1.0 - p.distance_to(cc) / r, 0.0, 1.0)
		var w2 := w * w * (3.0 - 2.0 * w)
		q.y -= 0.075 * w2
		q.x += (0.018 if crush == 1 else -0.018) * w2
		q.z -= 0.016 * w2
		# the buckle: the board pushed out in a ring round the press
		q.z += 0.014 * sin(PI * w) * smoothstep(0.85, 1.0, f.z)
	var dd: float = sh[3]
	if dd > 0.0:
		var dc := Vector2(lerpf(lo.x, hi.x, sh[1]), lerpf(lo.y, hi.y, sh[2]))
		var w := clampf(1.0 - Vector2(p.x, p.y).distance_to(dc) / 0.15, 0.0, 1.0)
		q.z -= dd * w * w * smoothstep(0.9, 1.0, f.z)
	return q


## One face grid of a carton (columns of rows of box points), warped, with the board's UV; `flip` keeps the grid's own
## winding (the front and the -x end face out that way; the top and the +x end the other way round).
static func _carton_grid(m: M, g: Array, face: int, lo: Vector3, hi: Vector3, bid: int, sh: Array, flip: bool) -> void:
	var d := hi - lo
	var nc := g.size()
	var nr: int = (g[0] as Array).size()
	for i in nc - 1:
		for j in nr - 1:
			var ps := [g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]]
			var q := []
			var uv := PackedVector2Array()
			for p: Vector3 in ps:
				q.append(_carton_warp(p, lo, hi, sh))
				var f := (p - lo) / d
				var fu := f.x if face != 1 else f.z
				var fv := f.y if face != 2 else f.z
				uv.append(Vector2(400.0 + bid * 8 + face * 2 + clampf(fu, 0.0, 1.0), clampf(fv, 0.0, 1.0)))
			if flip:
				m.quad(q[0], q[1], q[2], q[3], uv)
			else:
				m.quad(q[0], q[3], q[2], q[1], PackedVector2Array([uv[0], uv[3], uv[2], uv[1]]))


## A strip laid over a carton along `path` ([face, u, v] points), `hw` half wide across `side`, a layer off the board;
## answers the two corners of its last end.
static func _carton_strip(m: M, path: Array, hw: float, lo: Vector3, hi: Vector3, sh: Array, side: Vector3) -> Array:
	var pts := []
	var nrm := []
	for p: Array in path:
		var c := _carton_pt(int(p[0]), float(p[1]), float(p[2]), lo, hi, sh)
		var n := Vector3.UP if int(p[0]) == 2 else Vector3.BACK
		pts.append(c)
		nrm.append(n)
	var off := 0.007
	var last := []
	for k in pts.size() - 1:
		var a: Vector3 = pts[k]
		var b: Vector3 = pts[k + 1]
		var na: Vector3 = nrm[k]
		var nb: Vector3 = nrm[k + 1]
		var a0 := a - side * hw + na * off
		var a1 := a + side * hw + na * off
		var b0 := b - side * hw + nb * off
		var b1 := b + side * hw + nb * off
		var face_n := (a1 - a0).cross(b1 - a0)
		if face_n.dot(na + nb) >= 0.0:
			m.quad(a0, a1, b1, b0)
		else:
			m.quad(a0, b0, b1, a1)
		last = [b0, b1]
	return last

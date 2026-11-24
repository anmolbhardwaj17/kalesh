## Goods stacked in front of a shop (P2-048 fix round 3; kit_modules.gd PIECES, slot "spill"): drums, pipe racks, taped
## cartons and jute sacks as real shapes with their own shading, in the module frame and paint codes of module_mesh.gd.
extends RefCounted

const M := preload("res://world/kits/module_mesh.gd")
## (P2-348) the cartons, in their own file (module size limit)
const Cartons := preload("res://world/kits/kit_cartons.gd")


## An upright drum or a lying pipe: n sides.
static func _cyl(m: M, c: Vector3, r: float, h: float, n: int, lid := true) -> void:
	for i in n:
		var a0 := TAU * float(i) / n
		var a1 := TAU * float(i + 1) / n
		var p0 := Vector3(c.x + cos(a0) * r, c.y, c.z + sin(a0) * r)
		var p1 := Vector3(c.x + cos(a1) * r, c.y, c.z + sin(a1) * r)
		m.quad(p1, p0, p0 + Vector3(0, h, 0), p1 + Vector3(0, h, 0))
		if lid:
			m.quad(Vector3(c.x, c.y + h, c.z), Vector3(c.x, c.y + h, c.z), p1 + Vector3(0, h, 0), p0 + Vector3(0, h, 0))


static func _pipe(m: M, x0: float, x1: float, y: float, z: float, r: float, n := 6) -> void:
	for i in n:
		var a0 := TAU * float(i) / n
		var a1 := TAU * float(i + 1) / n
		var d0 := Vector3(0, cos(a0) * r, sin(a0) * r)
		var d1 := Vector3(0, cos(a1) * r, sin(a1) * r)
		m.quad(Vector3(x0, y, z) + d0, Vector3(x1, y, z) + d0, Vector3(x1, y, z) + d1, Vector3(x0, y, z) + d1)
		# the open ends: a dark bore
		m.quad(Vector3(x0, y, z), Vector3(x0, y, z), Vector3(x0, y, z) + d0, Vector3(x0, y, z) + d1)
		m.quad(Vector3(x1, y, z), Vector3(x1, y, z), Vector3(x1, y, z) + d1, Vector3(x1, y, z) + d0)


## Goods stacked on the shop step and the pavement edge in front of a shop (fix round 3: the plain cubes read as toys):
## real shapes with their own shading. `kind`: drums (oil and grease drums, a bucket stack), pipes (a rack of pipe
## lengths on two bearers, coils leaning on it), cartons (taped cartons stacked off square), sacks (jute sacks lying
## in a pile, one standing open).
## (P2-313) Everything stands on the shop's own step (y 0.18, z 0 to 0.55, kit_modules.gd _shop): the walk outside sits
## 0.1 to 0.3 m off the module's ground, so goods laid on the pavement past the step floated or sank. The stacks below
## were drawn 0.48 m further out and are moved back onto the step as a whole (shapes kept).
const STEP_BACK := 0.48


static func goods(m: M, kind: String) -> void:
	var first := m.v.size()
	match kind:
		"drums":
			m.paint(M.IRON, M.OWN, Color(0.1, 0.27, 0.5))
			_cyl(m, Vector3(-0.98, 0.18, 0.72), 0.29, 0.88, 10)
			m.paint(M.IRON, M.OWN, Color(0.5, 0.12, 0.09))
			_cyl(m, Vector3(-0.4, 0.18, 0.76), 0.29, 0.88, 10)
			# rolled hoops round each drum, a bung on the lid (fine detail: gone past 80 m)
			m.fine = true
			m.paint(M.IRON, M.OWN, Color(0.07, 0.17, 0.33))
			for y in [0.47, 0.76]:
				_cyl(m, Vector3(-0.98, y, 0.72), 0.3, 0.035, 10, false)
			m.paint(M.IRON, M.OWN, Color(0.33, 0.08, 0.06))
			for y in [0.47, 0.76]:
				_cyl(m, Vector3(-0.4, y, 0.76), 0.3, 0.035, 10, false)
			m.paint(M.IRON, M.OWN, Color(0.75, 0.72, 0.62))
			_cyl(m, Vector3(-1.08, 1.06, 0.66), 0.045, 0.03, 6)
			_cyl(m, Vector3(-0.5, 1.06, 0.7), 0.045, 0.03, 6)
			m.fine = false
			# a stack of buckets and a small grease tin on the red drum
			m.paint(M.IRON, M.OWN, Color(0.78, 0.6, 0.12))
			_cyl(m, Vector3(0.82, 0.18, 0.74), 0.17, 0.3, 8)
			_cyl(m, Vector3(0.82, 0.48, 0.74), 0.175, 0.1, 8)
			_cyl(m, Vector3(0.82, 0.58, 0.74), 0.18, 0.1, 8)
			m.paint(M.IRON, M.OWN, Color(0.62, 0.64, 0.66))
			_cyl(m, Vector3(-0.36, 1.06, 0.82), 0.1, 0.14, 8)
		"pipes":
			# two timber bearers, then pipe lengths laid in rows: grey GI, white and blue PVC
			m.paint(M.WOOD, M.OWN, Color(0.75, 0.7, 0.62))
			m.box(Vector3(-0.95, 0.18, 0.42), Vector3(-0.85, 0.26, 0.98), false, false)
			m.box(Vector3(0.75, 0.18, 0.42), Vector3(0.85, 0.26, 0.98), false, false)
			var cols := [Color(0.5, 0.52, 0.54), Color(0.8, 0.8, 0.77), Color(0.2, 0.36, 0.6), Color(0.74, 0.7, 0.5)]
			var k := 0
			for row in 3:
				var n := 5 - row
				for i in n:
					m.paint(M.IRON, M.OWN, cols[(k * 3 + row) % 4])
					var z := 0.5 + (float(i) + float(row) * 0.5) * 0.105
					var jut := 0.06 * float((k * 5) % 4)
					_pipe(m, -1.25 + jut, 1.15 + jut * 0.6, 0.31 + float(row) * 0.092, z, 0.05)
					k += 1
			# a coil of hose standing against the rack
			m.fine = true
			m.paint(M.IRON, M.OWN, Color(0.08, 0.08, 0.09))
			for x in [1.02]:
				for i in 8:
					var a0 := TAU * float(i) / 8.0
					var a1 := TAU * float(i + 1) / 8.0
					var c := Vector3(x, 0.52, 0.95)
					var p0 := c + Vector3(0, cos(a0), sin(a0)) * 0.3
					var p1 := c + Vector3(0, cos(a1), sin(a1)) * 0.3
					var q0 := c + Vector3(0, cos(a0), sin(a0)) * 0.2
					var q1 := c + Vector3(0, cos(a1), sin(a1)) * 0.2
					m.both(p0 + Vector3(0.03, 0, 0), p1 + Vector3(0.03, 0, 0), q1 + Vector3(0.03, 0, 0), q0 + Vector3(0.03, 0, 0))
					m.quad(p0 - Vector3(0.03, 0, 0), p0 + Vector3(0.03, 0, 0), p1 + Vector3(0.03, 0, 0), p1 - Vector3(0.03, 0, 0))
			m.fine = false
		"cartons":
			# (round 2) cartons of kraft board stacked a little off square, a white printed one among them, one strapped,
			# three with a pressed corner, two dented, the top one of the left stack opened (P2-348): [x, y, z, w, h, d,
			# colour, crush (0 none, 1 left, 2 right), tape, strap, label, dent u, dent v, dent depth, open]
			var kraft := [Color(0.5, 0.43, 0.35), Color(0.54, 0.47, 0.38), Color(0.47, 0.42, 0.37), Color(0.72, 0.7, 0.66)]
			var boxes := [[-1.2, 0.18, 0.5, 0.62, 0.42, 0.44, 0, 0, true, false, true, 0.68, 0.36, 0.022, false],
				[-1.16, 0.6, 0.53, 0.52, 0.36, 0.4, 3, 1, true, false, false, 0.0, 0.0, 0.0, false],
				[-1.22, 0.96, 0.5, 0.44, 0.3, 0.36, 2, 0, false, false, false, 0.0, 0.0, 0.0, true],
				[-0.54, 0.18, 0.56, 0.5, 0.36, 0.4, 1, 0, true, true, true, 0.0, 0.0, 0.0, false],
				[-0.5, 0.54, 0.6, 0.44, 0.3, 0.34, 2, 2, true, false, false, 0.0, 0.0, 0.0, false],
				[0.62, 0.18, 0.62, 0.56, 0.4, 0.36, 0, 2, true, false, true, 0.33, 0.62, 0.018, false]]
			var bi := 0
			for b: Array in boxes:
				var lo := Vector3(b[0], b[1], b[2])
				var hi := lo + Vector3(b[3], b[4], b[5])
				Cartons.carton(m, lo, hi, bi, kraft[int(b[6])], [int(b[7]), float(b[11]), float(b[12]), float(b[13])], bool(b[8]), bool(b[9]), bool(b[10]), bool(b[14]))
				bi += 1
		"sacks":
			# jute sacks lying flat in a pile, each sagging at its ends, and one standing with its mouth rolled down
			var lay := [[-1.22, 0.18, 0.46, 0.8], [-0.4, 0.18, 0.5, 0.76], [-0.84, 0.39, 0.5, 0.8], [-0.02, 0.39, 0.52, 0.7], [-0.46, 0.6, 0.52, 0.78]]
			var si := 0
			for sk: Array in lay:
				var j := Color(0.66, 0.55, 0.38) if si % 2 == 0 else Color(0.6, 0.5, 0.35)
				m.paint(M.CLOTH, M.OWN, j)
				var x0: float = sk[0]
				var y0: float = sk[1]
				var z0: float = sk[2]
				var ln: float = sk[3]
				m.box(Vector3(x0 + 0.1, y0, z0), Vector3(x0 + ln - 0.1, y0 + 0.21, z0 + 0.44), false, false)
				# the sagging ends: lower and narrower
				m.box(Vector3(x0, y0, z0 + 0.04), Vector3(x0 + 0.1, y0 + 0.15, z0 + 0.4), false, false)
				m.box(Vector3(x0 + ln - 0.1, y0, z0 + 0.04), Vector3(x0 + ln, y0 + 0.15, z0 + 0.4), false, false)
				# the stitched seam
				m.paint(M.IRON, M.OWN, Color(0.42, 0.34, 0.22))
				m.front(x0 + 0.1, y0 + 0.1, x0 + ln - 0.1, y0 + 0.115, z0 + 0.443)
				si += 1
			m.paint(M.CLOTH, M.OWN, Color(0.64, 0.53, 0.36))
			_cyl(m, Vector3(0.95, 0.18, 0.72), 0.24, 0.5, 8, false)
			m.paint(M.CLOTH, M.OWN, Color(0.72, 0.62, 0.44))
			_cyl(m, Vector3(0.95, 0.62, 0.72), 0.27, 0.07, 8, false)
			# what it holds: a heap of red chillies or turmeric
			m.paint(M.IRON, M.OWN, Color(0.6, 0.14, 0.08))
			_cyl(m, Vector3(0.95, 0.6, 0.72), 0.23, 0.1, 8)
		"rack":
			_rack(m)
	if kind != "rack":
		for i in range(first, m.v.size()):
			var q: Vector3 = m.v[i]
			q.z -= STEP_BACK
			m.v[i] = q




## A hash of an integer, 0..1 (the goods' own draws: the module is one mesh for every shop, so these never vary by bay;
## the kit shader varies colour and print per bay).
static func _h(i: int) -> float:
	return fposmod(sin(float(i) * 12.9898 + 4.1) * 43758.5453, 1.0)


## A square rod from a to b at any slope (`M.bar` is axis aligned): four sides, `t` across, fine detail.
static func _rod(m: M, a: Vector3, b: Vector3, t: float) -> void:
	var d := (b - a).normalized()
	var s := d.cross(Vector3.UP if absf(d.y) < 0.9 else Vector3.RIGHT).normalized() * (t * 0.5)
	var u := s.cross(d).normalized() * (t * 0.5)
	var was := m.fine
	m.fine = true
	var c := [s + u, -s + u, -s - u, s - u]
	for k in 4:
		var p0: Vector3 = c[k]
		var p1: Vector3 = c[(k + 1) % 4]
		m.quad(a + p1, a + p0, b + p0, b + p1)
	m.fine = was


## (P2-348) Turns the vertices from `first` on about the vertical through `pivot` by `a` radians (a garment twisted on its
## hook; the critic at P2-313: flat plates all square to the street).
static func _turn(m: M, first: int, pivot: Vector3, a: float) -> void:
	var b := Basis(Vector3.UP, a)
	for i in range(first, m.v.size()):
		var q: Vector3 = m.v[i]
		var d := Vector3(q.x - pivot.x, 0.0, q.z - pivot.z)
		var r := b * d
		m.v[i] = Vector3(pivot.x + r.x, q.y, pivot.z + r.z)
		m.n[i] = b * (m.n[i] as Vector3)


# ------------------------------------------------------------------ the cloth shop's display


## (P2-313 round 2) A cloth or tailor's shop's display at its step (critic round 1, 5.56: flat saturated slabs, stepped
## hems, no drape, hanger, print, dust or fade; the same rack at every shop). Owner photos 01 to 05 and the layout study:
## suits, kurtas and saris shown at the shop mouth. Left of the entry a garment stand with two waterfall arms sloping
## down toward the street, four kurtas on each on hangers, one behind the other facing the street (the front one whole,
## the others' yokes and shoulders above it); right of the entry saris and dupattas in gathered falls from a rod under
## the shutter drum. Print, border, the colours (turned per shop), dust and fade are the kit shader's
## (goods_b.gdshaderinc goods_cloth). Everything stands on the step (y 0.18, z 0 to 0.55, kit_modules.gd _shop).
static func _rack(m: M) -> void:
	var y0 := 0.18
	# the stand: an upright on a cross foot with castors and a head bar, two arms sloping down toward the street (dull
	# galvanised steel; the foot's paint scuffed to rust)
	var steel := Color(0.46, 0.47, 0.48)
	var ux := -0.76
	var uz := 0.1
	var top := 2.0
	m.paint(M.IRON, M.OWN, steel)
	m.bar(Vector3(ux, y0 + 0.05, uz), Vector3(ux, top, uz), 0.032)
	m.bar(Vector3(ux - 0.27, top - 0.02, uz), Vector3(ux + 0.27, top - 0.02, uz), 0.026)
	m.paint(M.IRON, M.OWN, Color(0.34, 0.3, 0.27))
	m.bar(Vector3(ux - 0.44, y0 + 0.05, uz), Vector3(ux + 0.44, y0 + 0.05, uz), 0.03)
	m.bar(Vector3(ux, y0 + 0.05, uz), Vector3(ux, y0 + 0.05, uz + 0.4), 0.03)
	m.paint(M.IRON, M.OWN, Color(0.07, 0.07, 0.08))
	m.fine = true
	for p: Vector3 in [Vector3(ux - 0.42, y0, uz), Vector3(ux + 0.42, y0, uz), Vector3(ux, y0, uz + 0.38)]:
		m.box(p + Vector3(-0.016, 0.0, -0.026), p + Vector3(0.016, 0.034, 0.026), false, false)
	m.fine = false
	m.paint(M.IRON, M.OWN, steel)
	var arms := [ux - 0.245, ux + 0.245]
	var arm_end := 0.5
	var drop := 0.24
	for ax: float in arms:
		_rod(m, Vector3(ax, top - 0.02, uz), Vector3(ax, top - 0.02 - drop, arm_end), 0.022)
	# the kurtas (dyed cloth of the Chowk's suit shops: deep, never toy bright) and their woven or embroidered trims
	var cols := [Color(0.42, 0.11, 0.15), Color(0.64, 0.47, 0.18), Color(0.1, 0.28, 0.24), Color(0.76, 0.71, 0.62),
		Color(0.16, 0.19, 0.36), Color(0.56, 0.3, 0.36), Color(0.27, 0.33, 0.18), Color(0.5, 0.2, 0.12)]
	var trims := [Color(0.72, 0.58, 0.3), Color(0.45, 0.1, 0.1), Color(0.74, 0.62, 0.34), Color(0.5, 0.14, 0.2)]
	var gid := 0
	for k in 2:
		var ax: float = arms[k]
		for i in 4:
			# i 0 the front one; each 9 cm further back and higher up the arm
			var z := arm_end - 0.03 - 0.09 * float(i)
			var ya := top - 0.02 - drop * (z - uz) / (arm_end - uz)
			var ln := (1.02 if k == 0 else 0.86) + 0.05 * (_h(gid * 3 + 1) - 0.5)
			# (P2-348) the ones behind a shade deeper (the stack shades itself), each turned a little on its hook
			var first := m.v.size()
			_kurta(m, ax, ya, z, gid, ln, (cols[(gid * 3 + k) % cols.size()] as Color).darkened(0.07 * float(i)), trims[gid % trims.size()], i == 0)
			_turn(m, first, Vector3(ax, 0.0, z), (_h(gid * 17 + 5) - 0.5) * 0.2)
			gid += 1
	# saris and dupattas from a rod on two hooks under the drum, across the right of the opening: gathered at the rod,
	# falling in pleats of different lengths, a woven border down each edge and the pallu's broad decorated end at the
	# foot, the cloth's turn over the rod behind
	var yr := 2.22
	m.paint(M.IRON, M.OWN, Color(0.38, 0.38, 0.39))
	m.bar(Vector3(0.28, yr, 0.44), Vector3(1.24, yr, 0.44), 0.02)
	for x: float in [0.3, 1.22]:
		m.bar(Vector3(x, yr, 0.33), Vector3(x, yr, 0.45), 0.012)
	var falls := [[0.33, 0.15, 0.98, Color(0.5, 0.1, 0.17), Color(0.7, 0.56, 0.26)], [0.5, 0.17, 1.3, Color(0.66, 0.44, 0.12), Color(0.45, 0.08, 0.08)],
		[0.69, 0.15, 0.86, Color(0.08, 0.3, 0.25), Color(0.7, 0.58, 0.3)], [0.86, 0.16, 1.16, Color(0.3, 0.13, 0.36), Color(0.74, 0.66, 0.5)],
		[1.04, 0.15, 1.04, Color(0.78, 0.56, 0.46), Color(0.42, 0.1, 0.14)]]
	var fi := 0
	for f: Array in falls:
		var x0: float = f[0]
		var w: float = f[1]
		var ln: float = f[2]
		var z := 0.452 + 0.016 * float(fi % 2)
		var spread := 0.035 + 0.02 * _h(fi * 7 + 2)
		_cloth(m, x0, x0 + w, x0 - spread, x0 + w + spread, yr + 0.012, yr - ln, z, 3, 0.03, f[3], f[4], gid, 0.17, true, fi * 11 + 5, true, 0.025)
		# the cloth's turn over the rod, falling a little way behind it, a shade darker
		m.paint(M.CLOTH, M.OWN, (f[3] as Color).darkened(0.3))
		m.both(Vector3(x0, yr - 0.07, z - 0.03), Vector3(x0 + w, yr - 0.07, z - 0.03), Vector3(x0 + w, yr + 0.012, z), Vector3(x0, yr + 0.012, z),
			PackedVector2Array([Vector2(100.0 + gid * 4, 0.1), Vector2(100.0 + gid * 4 + w, 0.1), Vector2(100.0 + gid * 4 + w, 0.0), Vector2(100.0 + gid * 4, 0.0)]))
		gid += 1
		fi += 1


## A kurta on its hanger facing the street (+z) at depth z, its hanger's neck under the arm at (cx, ya): the hook, the
## hanger's shoulders showing along the cloth's shoulder line, a yoke of embroidery (the woven border's pattern), the
## body in soft folds flaring to an uneven hem with its border, the sleeves at its sides; the front one of a stack has a
## price tag on its sleeve. Front faces only: nobody stands behind a display.
static func _kurta(m: M, cx: float, ya: float, z: float, gid: int, ln: float, body: Color, trim: Color, front: bool) -> void:
	var sh := 0.2
	var neck := 0.06
	var ys := ya - 0.06
	var u0 := 100.0 + gid * 4
	# the hook and the hanger (black plastic or varnished wood by garment): a chromed wire hook curled over the arm, the
	# hanger's arms under the cloth's shoulders and its middle showing in the open neck (P2-348: the critic could not
	# see the hangers at 1 m)
	m.fine = true
	m.paint(M.IRON, M.OWN, Color(0.62, 0.62, 0.6))
	var hk := [Vector3(cx, ys + 0.004, z), Vector3(cx + 0.015, ya - 0.012, z), Vector3(cx + 0.017, ya + 0.014, z), Vector3(cx, ya + 0.03, z), Vector3(cx - 0.016, ya + 0.016, z)]
	for h in hk.size() - 1:
		_rod(m, hk[h], hk[h + 1], 0.005)
	var hanger := Color(0.06, 0.06, 0.06) if _h(gid * 5) < 0.5 else Color(0.45, 0.28, 0.14)
	m.paint(M.WOOD, M.OWN, hanger)
	for sd: float in [-1.0, 1.0]:
		_rod(m, Vector3(cx, ys + 0.008, z - 0.006), Vector3(cx + sd * (sh - 0.012), ys - 0.062, z - 0.006), 0.016)
	m.box(Vector3(cx - 0.034, ys - 0.012, z - 0.016), Vector3(cx + 0.034, ys + 0.012, z - 0.005), false, false)
	m.fine = false
	# the shoulders: from the neck out to the shoulder points, the neck opening cut in a V
	m.paint(M.CLOTH, M.OWN, body)
	var sl := ys - 0.07
	m.quad(Vector3(cx - sh, sl, z), Vector3(cx - 0.02, sl, z), Vector3(cx - 0.012, ys - 0.03, z), Vector3(cx - neck, ys, z),
		PackedVector2Array([Vector2(u0, 0.07), Vector2(u0 + sh - 0.02, 0.07), Vector2(u0 + sh - 0.012, 0.03), Vector2(u0 + sh - neck, 0.0)]))
	m.quad(Vector3(cx + 0.02, sl, z), Vector3(cx + sh, sl, z), Vector3(cx + neck, ys, z), Vector3(cx + 0.012, ys - 0.03, z),
		PackedVector2Array([Vector2(u0 + sh + 0.02, 0.07), Vector2(u0 + sh * 2.0, 0.07), Vector2(u0 + sh + neck, 0.0), Vector2(u0 + sh + 0.012, 0.03)]))
	m.quad(Vector3(cx - 0.02, sl, z), Vector3(cx + 0.02, sl, z), Vector3(cx + 0.012, ys - 0.03, z), Vector3(cx - 0.012, ys - 0.03, z),
		PackedVector2Array([Vector2(u0 + sh - 0.02, 0.07), Vector2(u0 + sh + 0.02, 0.07), Vector2(u0 + sh + 0.012, 0.03), Vector2(u0 + sh - 0.012, 0.03)]))
	# the placket down from the neck, its edge piped and embroidered in the trim (a layer in front)
	m.paint(M.CLOTH, M.OWN, trim)
	var yz := z + M.LAYER.PAINT
	var ub := 200.0 + gid * 4
	m.quad(Vector3(cx - 0.016, ys - 0.21, yz), Vector3(cx + 0.016, ys - 0.21, yz), Vector3(cx + 0.016, ys - 0.032, yz), Vector3(cx - 0.016, ys - 0.032, yz),
		PackedVector2Array([Vector2(ub, 0.0), Vector2(ub, 0.032), Vector2(ub + 0.18, 0.032), Vector2(ub + 0.18, 0.0)]))
	# the body
	_cloth(m, cx - sh, cx + sh, cx - sh - 0.035, cx + sh + 0.035, sl, ys - ln, z, 2 if front else 1, 0.024, body, trim, gid, 0.07, false, gid * 13 + 1, false, 0.0)
	# the sleeves: set in at the shoulder seam (the top edge slopes from the shoulder point down into the armpit), hanging
	# a little in front of the body and out from it, tapering to the cuff; folded once down the middle
	for sd: float in [-1.0, 1.0]:
		var so := cx + sd * (sh + 0.006)
		var si := cx + sd * (sh - 0.11)
		var sz := z + 0.028
		var sy := sl - 0.55 - 0.03 * _h(gid * 7 + int(sd))
		var co := cx + sd * (sh + 0.03)
		var ci := cx + sd * (sh - 0.045)
		var cm := (co + ci) * 0.5
		var tm := (so + si) * 0.5
		var tmy := sl - 0.085
		m.paint(M.CLOTH, M.OWN, body.darkened(0.1))
		var uvs := PackedVector2Array([Vector2(u0, sl - sy + 0.07), Vector2(u0 + 0.05, sl - sy + 0.07), Vector2(u0 + 0.05, 0.1), Vector2(u0, 0.07)])
		_face(m, Vector3(co, sy, sz), Vector3(cm, sy, sz + 0.012), Vector3(tm, tmy, sz + 0.008), Vector3(so, sl + 0.004, sz), uvs, sd > 0.0)
		_face(m, Vector3(cm, sy, sz + 0.012), Vector3(ci, sy, sz), Vector3(si, sl - 0.17, sz), Vector3(tm, tmy, sz + 0.008), uvs, sd > 0.0)
	if front:
		# a price tag on a thread from the right sleeve
		m.fine = true
		var tx := cx + sh - 0.035
		var ty := sl - 0.4
		m.paint(M.IRON, M.OWN, Color(0.82, 0.8, 0.74))
		m.quad(Vector3(tx - 0.02, ty - 0.06, z + 0.048), Vector3(tx + 0.02, ty - 0.06, z + 0.048), Vector3(tx + 0.02, ty, z + 0.048), Vector3(tx - 0.02, ty, z + 0.048))
		m.paint(M.IRON, M.OWN, Color(0.3, 0.28, 0.25))
		m.bar(Vector3(tx, ty, z + 0.044), Vector3(tx, ty + 0.06, z + 0.044), 0.002)
		m.fine = false


## A quad a b c d facing the street (+z); `mirror` when its points run right to left (the right hand sleeve).
static func _face(m: M, a: Vector3, b: Vector3, c: Vector3, d: Vector3, uv: PackedVector2Array, mirror: bool) -> void:
	if mirror:
		m.quad(b, a, d, c, PackedVector2Array([uv[1], uv[0], uv[3], uv[2]]))
	else:
		m.quad(a, b, c, d, uv)


## (P2-313 round 2) A hanging cloth: its top from xa0 to xa1 at y1, its foot from xb0 to xb1 at about y0, in `folds` soft
## folds of three facets each (a rounded wave `depth` deep at the foot, a third of it at the top where it is gathered),
## its hem wandering softly and its corners drooping, swaying `sway` forward at the foot. A woven border `hem_b`
## high along the hem, and down both long edges when `side_b` (the outer facets). UV for goods_cloth: the body 100 + gid
## * 4 + metres across, metres down from the top; the border 200 + gid * 4 + metres along it, metres in from the edge.
## `both` draws the back too (a sari falls free of anything behind it).
static func _cloth(m: M, xa0: float, xa1: float, xb0: float, xb1: float, y1: float, y0: float, z: float, folds: int, depth: float,
		body: Color, trim: Color, gid: int, hem_b: float, side_b: bool, seed: int, both: bool, sway: float) -> void:
	var first := m.v.size()
	var n := folds * 3
	var w := ((xa1 - xa0) + (xb1 - xb0)) * 0.5
	var ub := 100.0 + gid * 4
	var bb := 200.0 + gid * 4
	# the rows at each column edge: the top, the top of the hem border, the foot
	var pts := []
	var feet := PackedFloat32Array()
	for k in n + 1:
		var t := float(k) / n
		# (a smooth hem: the cloth's own sag and a slow wander, never a saw edge column by column)
		var foot := y0 + 0.014 * sin(t * 5.3 + float(seed)) + 0.008 * sin(t * 11.0 + float(seed) * 1.7) - 0.02 * pow(absf(t * 2.0 - 1.0), 3.0)
		feet.append(foot)
		var prof := 0.5 - 0.5 * cos(TAU * float(k) / 3.0)
		var col := []
		for yv: float in [y1, foot + hem_b, foot]:
			var s := clampf((y1 - yv) / maxf(y1 - foot, 0.01), 0.0, 1.0)
			var x := lerpf(lerpf(xa0, xa1, t), lerpf(xb0, xb1, t), s)
			col.append(Vector3(x, yv, z + depth * prof * lerpf(0.3, 1.0, s) + sway * s * s))
		pts.append(col)
	for c in n:
		var t0 := float(c) / n
		var t1 := float(c + 1) / n
		var edge := side_b and (c == 0 or c == n - 1)
		for r in 2:
			var a: Vector3 = pts[c][r + 1]
			var b: Vector3 = pts[c + 1][r + 1]
			var cc: Vector3 = pts[c + 1][r]
			var d: Vector3 = pts[c][r]
			var uv: PackedVector2Array
			if r == 1:
				# the hem border: along the hem, in from the foot
				m.paint(M.CLOTH, M.OWN, trim)
				uv = PackedVector2Array([Vector2(bb + t0 * w, 0.0), Vector2(bb + t1 * w, 0.0), Vector2(bb + t1 * w, hem_b), Vector2(bb + t0 * w, hem_b)])
			elif edge:
				# a long edge's border: along it from the top, in from the outer edge
				m.paint(M.CLOTH, M.OWN, trim)
				var fw := w / n
				var ia := 0.0 if c == 0 else fw
				var ib := fw if c == 0 else 0.0
				uv = PackedVector2Array([Vector2(bb + y1 - a.y, ia), Vector2(bb + y1 - b.y, ib), Vector2(bb + y1 - cc.y, ib), Vector2(bb + y1 - d.y, ia)])
			else:
				m.paint(M.CLOTH, M.OWN, body)
				uv = PackedVector2Array([Vector2(ub + t0 * w, y1 - a.y), Vector2(ub + t1 * w, y1 - b.y), Vector2(ub + t1 * w, y1 - cc.y), Vector2(ub + t0 * w, y1 - d.y)])
			if both:
				m.both(a, b, cc, d, uv)
			else:
				m.quad(a, b, cc, d, uv)
	_smooth(m, first)


## (P2-348) Soft cloth: the normals of the vertices from `first` on averaged where they meet (front and back faces
## apart), so the folds shade as one drape instead of flat facets (the critic at P2-313: faceted drape at 1 m).
static func _smooth(m: M, first: int) -> void:
	var acc := {}
	for i in range(first, m.v.size()):
		var nv: Vector3 = m.n[i]
		var key := (m.v[i] * 2000.0).round()
		var k := str(key) + ("f" if nv.z >= 0.0 else "b")
		acc[k] = (acc.get(k, Vector3.ZERO) as Vector3) + nv
	for i in range(first, m.v.size()):
		var nv: Vector3 = m.n[i]
		var key := (m.v[i] * 2000.0).round()
		var k := str(key) + ("f" if nv.z >= 0.0 else "b")
		m.n[i] = (acc[k] as Vector3).normalized()

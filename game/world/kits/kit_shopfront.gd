## The shop front shell pieces of the area kits (P2-082, split from kit_pieces.gd): cloth awnings with sag, stitched panels
## and a scalloped valance, tin awnings of the owner's ribbed sheet, the stall in front of a shop (a tarp on a pole
## frame over a wooden counter with folded goods) and the electricity meter with its conduit on a shop's pilaster. In
## the module frame and paint codes of module_mesh.gd; kit_modules.gd _shop and the "awning" piece call them.
extends RefCounted

const M := preload("res://world/kits/module_mesh.gd")
const Surf := preload("res://world/kits/kit_surfaces.gd")


static func _awning(m: M, _o: Dictionary, _kit := "") -> void:
	# (P2-082) a stall in front of the shop (Janpath, Sarojini): a tarp on a frame of two poles, a front bar and braces
	# back to the wall, tied with rope; under it a wooden table with legs, an apron and a bevelled top, a cloth spread on
	# it and hanging over the front, the goods folded in stacks on it
	var zf := 2.15
	m.paint(M.IRON, M.OWN, Color(0.3, 0.29, 0.27))
	for x: float in [-1.4, 1.4]:
		m.bar(Vector3(x, 0.0, zf), Vector3(x, 2.3, zf), 0.045)
		# the brace from the pole head back to the wall, and a foot plate
		m.bar(Vector3(x, 2.3, zf), Vector3(x, 2.72, 0.06), 0.03)
		m.box(Vector3(x - 0.08, 0.0, zf - 0.08), Vector3(x + 0.08, 0.015, zf + 0.08), false, false)
	m.bar(Vector3(-1.45, 2.3, zf), Vector3(1.45, 2.3, zf), 0.035)
	cloth_awning(m, -1.5, 1.5, 2.74, 0.45, zf - 0.45, 0.42, false)
	# rope ties at the pole heads
	m.paint(M.CLOTH, M.OWN, Color(0.7, 0.62, 0.45))
	for x: float in [-1.4, 1.4]:
		m.box(Vector3(x - 0.035, 2.24, zf - 0.035), Vector3(x + 0.035, 2.33, zf + 0.035), false, true)
	# the table: four legs, an apron and a top with its edges bevelled, in worn timber
	m.paint(M.WOOD, M.OWN, Color(0.9, 0.86, 0.8))
	for x: float in [-1.15, 1.09]:
		for z: float in [0.74, 1.5]:
			m.box(Vector3(x, 0.0, z), Vector3(x + 0.06, 0.66, z + 0.06), false, false)
	m.bevel_box(Vector3(-1.2, 0.56, 0.7), Vector3(1.2, 0.66, 1.6), 0.015, 0.0, false, true)
	m.bevel_box(Vector3(-1.24, 0.66, 0.66), Vector3(1.24, 0.71, 1.64), 0.012, 0.0, true, true)
	# the cloth spread: over the top and hanging down the front in loose pleats, a little short of the floor
	m.paint(M.CLOTH, M.ACCENT, Color(0.8, 0.8, 0.8))
	m.both(Vector3(-1.22, 0.716, 0.68), Vector3(1.22, 0.716, 0.68), Vector3(1.22, 0.716, 1.66), Vector3(-1.22, 0.716, 1.66))
	var np := 10
	for i in np:
		var xa := lerpf(-1.23, 1.23, float(i) / np)
		var xb := lerpf(-1.23, 1.23, float(i + 1) / np)
		var za := 1.665 + (0.022 if i % 2 == 0 else 0.0)
		var zb := 1.665 + (0.0 if i % 2 == 0 else 0.022)
		var ya := 0.4 + 0.03 * sin(float(i) * 1.9)
		var yb := 0.4 + 0.03 * sin(float(i + 1) * 1.9)
		m.quad(Vector3(xa, ya, za + 0.01), Vector3(xb, yb, zb + 0.01), Vector3(xb, 0.716, 1.665), Vector3(xa, 0.716, 1.665))
	# the goods: folded garments in stacks of three to six, each fold its own colour and a little out of line (a
	# cloth market reads by its colour stacks)
	var cols := [Color(0.55, 0.14, 0.13), Color(0.16, 0.22, 0.38), Color(0.8, 0.77, 0.68), Color(0.22, 0.34, 0.26),
		Color(0.7, 0.52, 0.18), Color(0.13, 0.13, 0.14), Color(0.48, 0.33, 0.43), Color(0.42, 0.52, 0.6), Color(0.62, 0.6, 0.55)]
	var k := 0
	m.fine = true
	for sx in 5:
		var x0 := -1.1 + sx * 0.45
		for sz in 2:
			var z0 := 0.8 + sz * 0.4
			var n := 3 + (sx * 5 + sz * 3) % 4
			var y0 := 0.72
			for i in n:
				m.paint(M.CLOTH, M.OWN, cols[(k * 4 + sx) % cols.size()])
				k += 1
				var jx := 0.014 * float((i * 7 + sx * 3 + sz) % 3 - 1)
				var jz := 0.01 * float((i * 5 + sz) % 3 - 1)
				# (P2-100: each fold a little its own size, its folded edges rolled: the front and sides bulge out at mid
				# height, so a stack reads as folded cloth, not a pile of thin boards)
				var dw := 0.025 * float((i * 3 + sx + sz * 2) % 3 - 1)
				var lo := Vector3(x0 + jx - dw, y0, z0 + jz)
				var hi := Vector3(x0 + 0.34 + jx + dw, y0 + 0.033, z0 + 0.3 + jz - absf(dw))
				var ym := (lo.y + hi.y) * 0.5
				var b := 0.008
				# front (+z), back (-z), left (-x), right (+x): the rolled ones in two strips with the middle pushed out
				m.quad(Vector3(lo.x, lo.y, hi.z), Vector3(hi.x, lo.y, hi.z), Vector3(hi.x + b, ym, hi.z + b), Vector3(lo.x - b, ym, hi.z + b))
				m.quad(Vector3(lo.x - b, ym, hi.z + b), Vector3(hi.x + b, ym, hi.z + b), Vector3(hi.x, hi.y, hi.z - 0.004), Vector3(lo.x, hi.y, hi.z - 0.004))
				m.quad(Vector3(hi.x, lo.y, lo.z), Vector3(lo.x, lo.y, lo.z), Vector3(lo.x, hi.y, lo.z), Vector3(hi.x, hi.y, lo.z))
				m.quad(Vector3(lo.x, lo.y, lo.z), Vector3(lo.x, lo.y, hi.z), Vector3(lo.x - b, ym, hi.z + b), Vector3(lo.x - b, ym, lo.z))
				m.quad(Vector3(lo.x - b, ym, lo.z), Vector3(lo.x - b, ym, hi.z + b), Vector3(lo.x, hi.y, hi.z - 0.004), Vector3(lo.x, hi.y, lo.z))
				m.quad(Vector3(hi.x, lo.y, hi.z), Vector3(hi.x, lo.y, lo.z), Vector3(hi.x + b, ym, lo.z), Vector3(hi.x + b, ym, hi.z + b))
				m.quad(Vector3(hi.x + b, ym, hi.z + b), Vector3(hi.x + b, ym, lo.z), Vector3(hi.x, hi.y, lo.z), Vector3(hi.x, hi.y, hi.z - 0.004))
				if i == n - 1:
					m.quad(Vector3(lo.x, hi.y, hi.z - 0.004), Vector3(hi.x, hi.y, hi.z - 0.004), Vector3(hi.x, hi.y, lo.z), Vector3(lo.x, hi.y, lo.z))
				y0 += 0.034
	m.fine = false


## A cloth awning over a shop front (P2-082: the owner's "plain red box with stripes" bar): a pipe frame (two arms from
## the wall and a front bar) with the cloth sagging between them in a grid of panels, a scalloped valance with a frayed,
## uneven hem hanging from the front bar. `y` the back edge on the wall at depth `z0`, `z1` the front bar, `drop` how
## far the front sits below the back. UV runs in metres over the cloth (kit shader: seams, stripes, stains, fading).
static func cloth_awning(m: M, x0: float, x1: float, y: float, z0: float, z1: float, drop: float, arms := true) -> void:
	var nx := 6
	var nz := 3
	var sag := 0.07
	var yf := y - drop
	var depth := Vector2(z1 - z0, drop).length()
	m.paint(M.CLOTH, M.ACCENT2, Color(1, 1, 1))
	for i in nx:
		for j in nz:
			var pts := []
			var uvs := PackedVector2Array()
			for c: Vector2i in [Vector2i(0, 0), Vector2i(1, 0), Vector2i(1, 1), Vector2i(0, 1)]:
				var u := float(i + c.x) / nx
				var t := float(j + c.y) / nz
				var x := lerpf(x0, x1, u)
				# the cloth hangs between the arms and the front bar: a sag across and along it
				var s := sag * sin(PI * fmod(u * 2.0, 1.0001)) * sin(PI * t) if arms else sag * sin(PI * u) * sin(PI * t)
				pts.append(Vector3(x, lerpf(y, yf, t) - s, lerpf(z0, z1, t)))
				uvs.append(Vector2(x, t * depth))
			m.both(pts[0], pts[1], pts[2], pts[3], uvs)
	# the valance: a vertical strip under the front bar, its hem cut in scallops and frayed (each run its own length)
	var nv := 12
	m.paint(M.CLOTH, M.ACCENT2, Color(0.86, 0.86, 0.86))
	for i in nv:
		var xa := lerpf(x0, x1, float(i) / nv)
		var xb := lerpf(x0, x1, float(i + 1) / nv)
		var ha := 0.17 + 0.025 * sin(float(i) * 2.3)
		var hb := 0.17 + 0.025 * sin(float(i + 1) * 2.3)
		var hm := 0.2 + 0.02 * sin(float(i) * 5.1)
		var xm := (xa + xb) * 0.5
		var uv := PackedVector2Array([Vector2(xa, depth + ha), Vector2(xm, depth + hm), Vector2(xm, depth), Vector2(xa, depth)])
		m.both(Vector3(xa, yf - ha, z1), Vector3(xm, yf - hm, z1), Vector3(xm, yf, z1), Vector3(xa, yf, z1), uv)
		uv = PackedVector2Array([Vector2(xm, depth + hm), Vector2(xb, depth + hb), Vector2(xb, depth), Vector2(xm, depth)])
		m.both(Vector3(xm, yf - hm, z1), Vector3(xb, yf - hb, z1), Vector3(xb, yf, z1), Vector3(xm, yf, z1), uv)
	# (P2-320) the end cheeks: a cloth triangle at each end from the back edge down to the valance's hem, inset a
	# little so two neighbours' cheeks never share a plane; from the side and below an awning reads as a closed
	# cloth hood on its frame, not a bare sheet edge (owner 2026-11-24 "top looks too weird from angles")
	m.paint(M.CLOTH, M.ACCENT2, Color(0.9, 0.9, 0.9))
	for x: float in [x0 + 0.012, x1 - 0.012]:
		var hem := 0.17
		var cheek := PackedVector2Array([Vector2(0.0, 0.0), Vector2(z1 - z0, depth), Vector2(z1 - z0, depth + hem), Vector2(0.0, 0.0)])
		m.both(Vector3(x, y, z0), Vector3(x, yf, z1), Vector3(x, yf - hem, z1), Vector3(x, y, z0), cheek)
	# the frame: a pipe along the front edge, a rail on the wall brackets the cloth is laced to, and (on a shop front)
	# three arms back to brackets on the wall (P2-320: real round section tubes along the slope, module_mesh bar)
	m.paint(M.IRON, M.OWN, Color(0.28, 0.27, 0.25))
	m.bar(Vector3(x0 + 0.04, yf + 0.01, z1), Vector3(x1 - 0.04, yf + 0.01, z1), 0.035)
	if arms:
		m.bar(Vector3(x0 + 0.04, y + 0.02, z0), Vector3(x1 - 0.04, y + 0.02, z0), 0.03)
		for x: float in [x0 + 0.06, (x0 + x1) * 0.5, x1 - 0.06]:
			m.bar(Vector3(x, y + 0.02, z0), Vector3(x, yf + 0.01, z1), 0.028)
			m.box(Vector3(x - 0.05, y - 0.04, 0.04), Vector3(x + 0.05, y + 0.08, z0), false, true)


## A tin awning (hardware and trade rows): corrugated galvanised sheet (the owner's ribbed shutter image as the sheet,
## its ribs running from the wall to the front edge) on two angle iron arms, a little rust at the drip edge.
static func tin_awning(m: M, x0: float, x1: float, y: float, z0: float, z1: float, drop: float) -> void:
	var yf := y - drop
	var depth := Vector2(z1 - z0, drop).length()
	m.paint(M.SURF, M.OWN, Surf.paint(Surf.SHUTTER_SHUT, Surf.NONE, 0.0, true))
	var n := 3
	for i in n:
		var xa := lerpf(x0, x1, float(i) / n)
		var xb := lerpf(x0, x1, float(i + 1) / n)
		# each sheet a little out of line with the next (lapped sheets)
		var dy := 0.012 * float(i % 2)
		var uv := PackedVector2Array([Vector2(0.0, xa / 1.4), Vector2(0.0, xb / 1.4), Vector2(depth / 2.1, xb / 1.4), Vector2(depth / 2.1, xa / 1.4)])
		m.both(Vector3(xa, y + dy, z0), Vector3(xb, y + dy, z0), Vector3(xb, yf + dy, z1), Vector3(xa, yf + dy, z1), uv)
	# the drip edge: a turned down lip along the front
	var uvl := PackedVector2Array([Vector2(0.0, x0 / 1.4), Vector2(0.0, x1 / 1.4), Vector2(0.05, x1 / 1.4), Vector2(0.05, x0 / 1.4)])
	m.both(Vector3(x0, yf, z1), Vector3(x1, yf, z1), Vector3(x1, yf - 0.06, z1 + 0.01), Vector3(x0, yf - 0.06, z1 + 0.01), uvl)
	# (P2-320) the barge flashing: a turned down strip along each end, so the sheet has an edge from the side
	for x: float in [x0 + 0.01, x1 - 0.01]:
		var uve := PackedVector2Array([Vector2(0.0, 0.0), Vector2(depth / 2.1, 0.0), Vector2(depth / 2.1, 0.05), Vector2(0.0, 0.05)])
		m.both(Vector3(x, y + 0.012, z0), Vector3(x, yf + 0.012, z1), Vector3(x, yf - 0.06, z1), Vector3(x, y - 0.06, z0), uve)
	m.paint(M.IRON, M.OWN, Color(0.24, 0.22, 0.2))
	for x: float in [x0 + 0.08, x1 - 0.08]:
		m.bar(Vector3(x, y - 0.03, z0), Vector3(x, yf - 0.03, z1), 0.03)
		m.bar(Vector3(x, y - 0.6, 0.05), Vector3(x, lerpf(y, yf, 0.6) - 0.03, lerpf(z0, z1, 0.6)), 0.022)


## The electricity meter of a shop on its pilaster (P2-082, cables): a grey box with a glass window, a fuse box under
## it and a conduit up the pilaster's face into the lintel at `y_top`; `z` the pilaster face.
static func meter(m: M, x: float, y: float, y_top: float, z: float) -> void:
	m.paint(M.IRON, M.OWN, Color(0.55, 0.56, 0.54))
	m.bevel_box(Vector3(x - 0.08, y, z), Vector3(x + 0.08, y + 0.26, z + 0.1), 0.01)
	m.paint(M.GLASS, M.OWN, Color(0.3, 0.33, 0.34))
	m.front(x - 0.05, y + 0.13, x + 0.05, y + 0.22, z + 0.1 + M.LAYER.PAINT)
	m.paint(M.IRON, M.OWN, Color(0.2, 0.2, 0.21))
	m.box(Vector3(x - 0.06, y - 0.2, z), Vector3(x + 0.06, y - 0.05, z + 0.07), false, true)
	m.fine = true
	m.box(Vector3(x - 0.015, y + 0.26, z), Vector3(x + 0.015, y_top, z + 0.03), false, false)
	m.box(Vector3(x + 0.03, y - 0.05, z), Vector3(x + 0.05, y, z + 0.02), false, false)
	m.fine = false

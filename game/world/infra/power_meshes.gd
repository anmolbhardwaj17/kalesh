## The meshes of the high-voltage pylons, telecom towers and rooftop poles (P2-658), built in code from the kinds of
## game/data/power_telecom.json (tools/infra/power.ts PYLONS, TELECOM). A lattice is a list of members [a, b, width,
## colour]; the near mesh is a thin box per member, the far card is the same members drawn into an image (two crossed
## cards, mipmapped, so a tower far off fades to a soft grey silhouette and never shimmers).
extends RefCounted

const STEEL := Color(0.47, 0.49, 0.50)
const STEEL_DARK := Color(0.42, 0.44, 0.45)
const GLASS := Color(0.30, 0.38, 0.36)
const RED := Color(0.72, 0.12, 0.08)
const WHITE := Color(0.88, 0.88, 0.86)
const PANEL := Color(0.86, 0.86, 0.84)
## the card image height (px)
const CARD_H := 384


## The half width of a pylon body at height y.
static func _hw(k: Dictionary, y: float) -> float:
	var base := float(k.base) * 0.5
	var waist := float(k.waist) * 0.5
	var wy := float(k.waistY)
	var arms: Array = k.arms
	var top_y := float(arms[arms.size() - 1][0]) + 2.0
	if y <= wy:
		return lerpf(base, waist, y / wy)
	if y <= top_y:
		return lerpf(waist, waist * 0.7, (y - wy) / maxf(top_y - wy, 0.1))
	return lerpf(waist * 0.7, 0.25, clampf((y - top_y) / maxf(float(k.h) - top_y, 0.1), 0.0, 1.0))


## The members of a lattice body from the given levels: legs, belts and X bracing on the four faces.
static func _body(out: Array, levels: Array, hw: Callable, leg_w: float, brace_w: float, col: Callable) -> void:
	for i in range(1, levels.size()):
		var y0 := float(levels[i - 1])
		var y1 := float(levels[i])
		var w0: float = hw.call(y0)
		var w1: float = hw.call(y1)
		var c: Color = col.call((y0 + y1) * 0.5)
		var c0 := [Vector3(-w0, y0, -w0), Vector3(w0, y0, -w0), Vector3(w0, y0, w0), Vector3(-w0, y0, w0)]
		var c1 := [Vector3(-w1, y1, -w1), Vector3(w1, y1, -w1), Vector3(w1, y1, w1), Vector3(-w1, y1, w1)]
		for k in 4:
			out.append([c0[k], c1[k], leg_w, c])
			out.append([c1[k], c1[(k + 1) % 4], brace_w, c])
			out.append([c0[k], c1[(k + 1) % 4], brace_w, c])
			out.append([c0[(k + 1) % 4], c1[k], brace_w, c])


## The members of a pylon kind (local: foot at y 0, arms along X, the line along Z).
static func pylon_members(k: Dictionary) -> Array:
	var out := []
	var h := float(k.h)
	var big := float(k.kv) >= 300.0
	var leg_w := 0.30 if big else 0.22
	var brace_w := 0.10 if big else 0.08
	var arms: Array = k.arms
	var wy := float(k.waistY)
	var levels := []
	var n_low := 6
	for i in n_low + 1:
		# panels shorter toward the waist, as the real bracing runs
		levels.append(wy * (1.0 - pow(1.0 - float(i) / n_low, 1.25)))
	for a: Array in arms:
		var ay := float(a[0])
		if ay - float(levels[levels.size() - 1]) > 3.0:
			levels.append((ay + float(levels[levels.size() - 1])) * 0.5)
		levels.append(ay)
	var top_y := float(arms[arms.size() - 1][0]) + 2.0
	levels.append(top_y)
	var hw := func(y: float) -> float: return _hw(k, y)
	var steel := func(_y: float) -> Color: return STEEL
	_body(out, levels, hw, leg_w, brace_w, steel)
	# the earth peak: the four corners to the tip
	var wt := _hw(k, top_y)
	var tip := Vector3(0.0, h, 0.0)
	for c: Vector3 in [Vector3(-wt, top_y, -wt), Vector3(wt, top_y, -wt), Vector3(wt, top_y, wt), Vector3(-wt, top_y, wt)]:
		out.append([c, tip, brace_w * 1.4, STEEL])
	# the arms: two bottom chords and a top chord to the tip, lacing between, the insulator string from the tip
	for a: Array in arms:
		var ay := float(a[0])
		var half := float(a[1])
		var w := _hw(k, ay)
		var rise := 2.4 if big else 1.9
		for s: float in [-1.0, 1.0]:
			var t := Vector3(s * half, ay, 0.0)
			var r0 := Vector3(s * w, ay, -w)
			var r1 := Vector3(s * w, ay, w)
			var top := Vector3(s * _hw(k, ay + rise), ay + rise, 0.0)
			out.append([r0, t, brace_w * 1.3, STEEL])
			out.append([r1, t, brace_w * 1.3, STEEL])
			out.append([top, t, brace_w * 1.2, STEEL])
			for f: float in [0.33, 0.66]:
				var m := r0.lerp(t, f)
				var m1 := r1.lerp(t, f)
				var mt := top.lerp(t, f)
				out.append([m, m1, brace_w * 0.8, STEEL])
				out.append([m, mt, brace_w * 0.8, STEEL])
				out.append([m1, mt, brace_w * 0.8, STEEL])
			# the insulator string hanging from the arm tip, and its yoke for a bundle
			var bot := t - Vector3(0.0, float(k.string), 0.0)
			out.append([t, bot, 0.26 if big else 0.22, GLASS])
			if int(k.bundle) > 1:
				var bm := float(k.bundleM) * 0.5
				out.append([bot + Vector3(-bm - 0.05, 0.0, 0.0), bot + Vector3(bm + 0.05, 0.0, 0.0), 0.07, STEEL_DARK])
	# the earth wire clamp at the peak
	out.append([tip - Vector3(0.0, 0.5, 0.0), tip + Vector3(0.0, 0.25, 0.0), 0.12, STEEL_DARK])
	return out


## The local ends of the conductors of a pylon kind: [Vector3] in a fixed order (phases by arm and side, each bundle
## sub-conductor; then the earth wires), at the insulator bottoms (the earth wires at the peak).
static func pylon_attach(k: Dictionary) -> PackedVector3Array:
	var out := PackedVector3Array()
	var n := int(k.bundle)
	var bm := float(k.bundleM)
	for a: Array in k.arms:
		for s: float in [-1.0, 1.0]:
			var bot := Vector3(s * float(a[1]), float(a[0]) - float(k.string), 0.0)
			for j in n:
				var dx := 0.0 if n == 1 else (float(j) / (n - 1) - 0.5) * bm
				out.append(bot + Vector3(dx, 0.0, 0.0))
	for e: Array in k.earth:
		out.append(Vector3(float(e[0]), float(e[1]), 0.0))
	return out


## The members of a ground telecom tower: a four-legged lattice tapering from base to top in seven red and white
## bands (ICAO marking), a platform at the top, three sectors of two panel antennas and three microwave dishes.
## Returns [members, dishes [[centre, facing, radius]]].
static func telecom_members(k: Dictionary) -> Array:
	var out := []
	var h := float(k.h)
	var b := float(k.base) * 0.5
	var t := float(k.top) * 0.5
	var hw := func(y: float) -> float: return lerpf(b, t, clampf(y / h, 0.0, 1.0))
	var band := func(y: float) -> Color: return RED if int(floor(y / h * 7.0)) % 2 == 0 else WHITE
	var levels := []
	var n := int(round(h / 3.0))
	for i in n + 1:
		levels.append(h * float(i) / n)
	_body(out, levels, hw, 0.16, 0.06, band)
	# the platform ring and the mast over it
	var w := t + 0.6
	var ring := [Vector3(-w, h, -w), Vector3(w, h, -w), Vector3(w, h, w), Vector3(-w, h, w)]
	for i in 4:
		out.append([ring[i], ring[(i + 1) % 4], 0.08, STEEL_DARK])
		out.append([ring[i], ring[i] + Vector3(0.0, 1.1, 0.0), 0.05, STEEL_DARK])
	out.append([Vector3(0.0, h, 0.0), Vector3(0.0, h + 3.0, 0.0), 0.12, RED])
	# three sectors of two panels, on poles at the platform's sides
	for s in 3:
		var ang := TAU * float(s) / 3.0
		var dir := Vector3(sin(ang), 0.0, cos(ang))
		var side := Vector3(dir.z, 0.0, -dir.x)
		for j: float in [-1.0, 1.0]:
			var c := dir * (w + 0.15) + side * j * 0.45 + Vector3(0.0, h + 1.6, 0.0)
			out.append([c - Vector3(0.0, 0.7, 0.0), c + Vector3(0.0, 0.7, 0.0), 0.32, PANEL])
	var dishes := []
	for s in 3:
		var ang := TAU * (float(s) + 0.5) / 3.0 + 0.3
		var dir := Vector3(sin(ang), 0.0, cos(ang))
		var y := h * (0.72 + 0.09 * s)
		dishes.append([dir * (float(hw.call(y)) + 0.45) + Vector3(0.0, y, 0.0), dir, 0.6 + 0.15 * (s % 2)])
	return [out, dishes]


## The rooftop pole (h m): a pole on a tripod, three panel antennas on short arms near the top, a small dish.
static func roof_members(h: float) -> Array:
	var out := []
	var top := Vector3(0.0, h, 0.0)
	out.append([Vector3.ZERO, top, 0.14, STEEL])
	for s in 3:
		var ang := TAU * float(s) / 3.0
		var dir := Vector3(sin(ang), 0.0, cos(ang))
		out.append([dir * 1.3, Vector3(0.0, 1.6, 0.0), 0.06, STEEL])
		out.append([Vector3(0.0, h - 0.9, 0.0), Vector3(0.0, h - 0.9, 0.0) + dir * 0.55, 0.06, STEEL])
		var c := dir * 0.62 + Vector3(0.0, h - 0.9, 0.0)
		out.append([c - Vector3(0.0, 0.65, 0.0), c + Vector3(0.0, 0.65, 0.0), 0.28, PANEL])
	var dishes := [[Vector3(0.0, h * 0.6, 0.0) + Vector3(0.42, 0.0, 0.0), Vector3(1.0, 0.0, 0.0), 0.32]]
	return [out, dishes]


## A box per member (four sides; flat normals) and a shallow dish per dish, as one mesh with vertex colours.
static func near_mesh(members: Array, dishes: Array = []) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for m: Array in members:
		var a: Vector3 = m[0]
		var b: Vector3 = m[1]
		var w := float(m[2]) * 0.5
		var d := b - a
		if d.length() < 0.001:
			continue
		d = d.normalized()
		var u := d.cross(Vector3.UP if absf(d.y) < 0.95 else Vector3.RIGHT).normalized() * w
		var v := d.cross(u).normalized() * w
		var q := [u + v, -u + v, -u - v, u - v]
		st.set_color(m[3])
		for i in 4:
			var p0: Vector3 = q[i]
			var p1: Vector3 = q[(i + 1) % 4]
			var nrm := (p0 + p1).normalized()
			st.set_normal(nrm)
			st.add_vertex(a + p0)
			st.add_vertex(b + p0)
			st.add_vertex(b + p1)
			st.add_vertex(a + p0)
			st.add_vertex(b + p1)
			st.add_vertex(a + p1)
	for dsh: Array in dishes:
		_dish(st, dsh[0], dsh[1], float(dsh[2]))
	return st.commit()


static func _dish(st: SurfaceTool, c: Vector3, n: Vector3, r: float) -> void:
	var u := n.cross(Vector3.UP).normalized()
	if u.length() < 0.5:
		u = Vector3.RIGHT
	var v := n.cross(u).normalized()
	var seg := 10
	var apex := c - n * r * 0.35
	st.set_color(PANEL)
	for i in seg:
		var a0 := TAU * float(i) / seg
		var a1 := TAU * float(i + 1) / seg
		var p0 := c + (u * cos(a0) + v * sin(a0)) * r
		var p1 := c + (u * cos(a1) + v * sin(a1)) * r
		# the front (concave, toward n) and the back
		st.set_normal(n)
		st.add_vertex(apex + n * 0.02)
		st.add_vertex(p1)
		st.add_vertex(p0)
		st.set_normal(-n)
		st.add_vertex(apex)
		st.add_vertex(p0)
		st.add_vertex(p1)


## Two crossed cards (the front in local XY, the side in local ZY) carrying the lattice drawn into one image (front
## left half, side right half): [mesh, texture]. h: the height the cards cover; half: the half width.
static func far_card(members: Array, h: float, half: float) -> Array:
	var ppm := float(CARD_H) / (h + 1.0)
	var w := int(nearest_po2(int(ceil(2.0 * (half + 0.5) * ppm))))
	var W := w * 2
	var px := PackedByteArray()
	px.resize(W * CARD_H * 4)
	for i in W * CARD_H:
		px[i * 4] = int(STEEL.r * 255.0)
		px[i * 4 + 1] = int(STEEL.g * 255.0)
		px[i * 4 + 2] = int(STEEL.b * 255.0)
	for m: Array in members:
		var a: Vector3 = m[0]
		var b: Vector3 = m[1]
		var r := maxf(0.6, float(m[2]) * ppm * 0.5)
		var col: Color = m[3]
		_line(px, W, Vector2(w * 0.5 + a.x * ppm, CARD_H - a.y * ppm), Vector2(w * 0.5 + b.x * ppm, CARD_H - b.y * ppm), r, col, 0, w)
		_line(px, W, Vector2(w * 1.5 + a.z * ppm, CARD_H - a.y * ppm), Vector2(w * 1.5 + b.z * ppm, CARD_H - b.y * ppm), r, col, w, W)
	var img := Image.create_from_data(W, CARD_H, false, Image.FORMAT_RGBA8, px)
	img.generate_mipmaps()
	var tex := ImageTexture.create_from_image(img)
	var hx := float(w) * 0.5 / ppm
	var hy := float(CARD_H) / ppm
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_normal(Vector3.UP)
	for side in 2:
		var u0 := 0.5 * side
		var quad := [[-1.0, 0.0, u0, 1.0], [1.0, 0.0, u0 + 0.5, 1.0], [1.0, 1.0, u0 + 0.5, 0.0], [-1.0, 1.0, u0, 0.0]]
		for i in [0, 1, 2, 0, 2, 3]:
			var q: Array = quad[i]
			st.set_uv(Vector2(q[2], q[3]))
			var s := float(q[0])
			var t := float(q[1])
			st.add_vertex(Vector3(s * hx, t * hy, 0.0) if side == 0 else Vector3(0.0, t * hy, s * hx))
	return [st.commit(), tex]


## A member drawn into the RGBA buffer (W wide) between columns x0 and x1, with a soft edge (alpha the coverage).
static func _line(px: PackedByteArray, W: int, a: Vector2, b: Vector2, r: float, col: Color, x0: int, x1: int) -> void:
	var H := px.size() / (W * 4)
	var L := a.distance_to(b)
	var n := int(ceil(L)) + 1
	var ri := int(ceil(r))
	var cr := int(col.r * 255.0)
	var cg := int(col.g * 255.0)
	var cb := int(col.b * 255.0)
	for i in n + 1:
		var p := a.lerp(b, float(i) / n)
		for dy in range(-ri, ri + 1):
			var y := int(p.y) + dy
			if y < 0 or y >= H:
				continue
			for dx in range(-ri, ri + 1):
				var x := int(p.x) + dx
				if x < x0 or x >= x1:
					continue
				var cov := clampf(r + 0.5 - Vector2(float(x) + 0.5 - p.x, float(y) + 0.5 - p.y).length(), 0.0, 1.0)
				var o := (y * W + x) * 4
				var al := int(cov * 255.0)
				if al > px[o + 3]:
					px[o] = cr
					px[o + 1] = cg
					px[o + 2] = cb
					px[o + 3] = al

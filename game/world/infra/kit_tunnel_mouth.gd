## The mouths of the tunnel and underpass kits (P2-032, game/world/infra/kit_tunnel.gd): the headwall across every
## mouth with its lip, name band and floodlights, the name label's place, and the drain gratings. Kit inputs are world
## metres. Pure.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const K := preload("res://world/infra/infra_kit.gd")
const T := preload("res://world/infra/kit_tunnel.gd")
const Paint := preload("res://world/infra/kit_tunnel_paint.gd")


## A headwall (theads): the face across the mouth from the ceiling up, a protruding lip, the name band, lights at the
## mouth, and the cap and back over the ground. The name itself is a label the system adds (infra.gd).
static func head(base: KitMesh, near: KitMesh, h: Dictionary) -> void:
	var f: Dictionary = T.finish(str(h.v))
	var a := Vector3(float(h.a[0]), float(h.y0), float(h.a[1]))
	var b := Vector3(float(h.b[0]), float(h.y0), float(h.b[1]))
	var nrm := Vector3(float(h.n[0]), 0.0, float(h.n[1]))
	var y1 := float(h.y1)
	var top := Vector3(0, y1 - float(h.y0), 0)
	var d := (b - a)
	var along := Vector3(d.x, 0, d.z).normalized()
	base.use("main", "matte")
	K.oquad(base, a, b, b + top, a + top, nrm, f.wall)
	var road := int(h.get("road", 0)) == 1
	if not road:
		K.oquad(base, a + top, b + top, b + top - nrm * 0.25, a + top - nrm * 0.25, Vector3.UP, T.PALE)
	# the lip: a frame band over the opening, 0.35 m proud of the face, and the name band on it
	var lip := minf(1.4, y1 - float(h.y0) - 0.05)
	if lip > 0.2:
		var o := nrm * 0.35
		var ext := along * 0.3
		K.oquad(base, a - ext + o, b + ext + o, b + ext + o + Vector3(0, lip, 0), a - ext + o + Vector3(0, lip, 0), nrm, T.PALE)
		K.oquad(base, a - ext, b + ext, b + ext + o, a - ext + o, Vector3.DOWN, T.PALE)
		K.oquad(base, a - ext + Vector3(0, lip, 0), b + ext + Vector3(0, lip, 0), b + ext + o + Vector3(0, lip, 0), a - ext + o + Vector3(0, lip, 0), Vector3.UP, T.PALE)
		var band: Color = T.TEAL if str(h.v) == "TUN-T1" else (T.NAVY if str(h.v) == "TUN-T2" else (T.YELLOW if str(h.v) == "TUN-T3" else T.GREY_DARK))
		base.use("main", "paint")
		var bo := o + nrm * 0.02
		K.oquad(base, a + bo + Vector3(0, lip * 0.18, 0), b + bo + Vector3(0, lip * 0.18, 0), b + bo + Vector3(0, lip * 0.82, 0), a + bo + Vector3(0, lip * 0.82, 0), nrm, band)
		if str(h.v) == "TUN-T1":
			# the knot panel colours at the mouth: a pink and green border over the teal band
			K.oquad(base, a + bo + Vector3(0, lip * 0.82, 0), b + bo + Vector3(0, lip * 0.82, 0), b + bo + Vector3(0, lip * 0.92, 0), a + bo + Vector3(0, lip * 0.92, 0), nrm, T.PINK)
			K.oquad(base, a + bo + Vector3(0, lip * 0.08, 0), b + bo + Vector3(0, lip * 0.08, 0), b + bo + Vector3(0, lip * 0.18, 0), a + bo + Vector3(0, lip * 0.18, 0), nrm, T.LEAF)
		# floodlights under the lip, facing down the ramp, every 3 m
		base.use("main", "glow")
		var w := d.length()
		var k := maxi(2, int(w / 3.0))
		for i in k:
			var p := a.lerp(b, (i + 0.5) / k) + o * 0.6 - Vector3(0, 0.12, 0)
			K.post(base, p, Vector3(0.6, 0.1, 0.3), Vector2(along.x, along.z), f.lamp)
		base.use("main", "matte")
	# the back of the headwall over the slab, under the ground
	if not road:
		K.oquad(base, a + top - nrm * 0.25, b + top - nrm * 0.25, b - nrm * 0.25 + Vector3(0, 0.4, 0), a - nrm * 0.25 + Vector3(0, 0.4, 0), -nrm, f.wall)


## Where a headwall's name label goes: {text, xf} (a Label3D on the lip, facing out of the mouth), or {} when none.
static func head_label(h: Dictionary) -> Dictionary:
	var name := str(h.get("name", ""))
	if name == "":
		return {}
	var a := Vector3(float(h.a[0]), float(h.y0), float(h.a[1]))
	var b := Vector3(float(h.b[0]), float(h.y0), float(h.b[1]))
	var nrm := Vector3(float(h.n[0]), 0.0, float(h.n[1]))
	var lip := minf(1.4, float(h.y1) - float(h.y0) - 0.05)
	if lip < 0.5:
		return {}
	var c := (a + b) * 0.5 + nrm * 0.4 + Vector3(0, lip * 0.5, 0)
	# the label reads from its +Z side: turn +Z onto the mouth's outward normal (the side a driver comes from)
	var basis := Basis(Vector3.UP, atan2(nrm.x, nrm.z) + PI)
	return {"text": name.to_upper(), "xf": Transform3D(basis, c), "size": lip * 0.6}


## A drain grating across the carriageway (tdrains): a dark frame and bars, flush with the road, 1.2 cm over it under
## a roof (over the tunnel's road finish).
static func drain(base: KitMesh, d: Dictionary, roofed := false) -> void:
	var a := Vector3(float(d.a[0]), float(d.a[1]), float(d.a[2]))
	var b := Vector3(float(d.b[0]), float(d.b[1]), float(d.b[2]))
	var across := Vector3(b.x - a.x, 0, b.z - a.z)
	var w := across.length()
	if w < 0.5:
		return
	across /= w
	var t := Vector3(-across.z, 0, across.x) * 0.3
	# (under a roof: lit by the tunnel's strips, not by the sky)
	base.use("main", "tunnel_lit" if roofed else "metal")
	if roofed:
		a.y += 0.012
		b.y += 0.012
	K.oquad(base, a - t, b - t, b + t, a + t, Vector3.UP, Color("#2a2a2c"))
	var k := int(w / 0.25)
	for i in k:
		var p := a.lerp(b, (i + 0.5) / k) + Vector3(0, 0.004, 0)
		K.oquad(base, p - t * 0.9 - across * 0.03, p + t * 0.9 - across * 0.03, p + t * 0.9 + across * 0.03, p - t * 0.9 + across * 0.03, Vector3.UP, T.GALV)
	base.use("main", "matte")


## A lane line along a lowered stretch (tlines; m 1 dashed 3 m on, 4.5 m off; 2 centre and 3 edge solid), 12 cm wide,
## 2 cm over the road. The game has no road shader for the lane UV's codes yet, so the tunnels carry their own paint.
## `under` (a point -> bool) says where a roof is over the line: there it is lit by the tunnel's strips like the road
## (over the tunnel's road finish, 8 mm), on an open ramp it is road paint under the sky.
static func line(base: KitMesh, l: Dictionary, under := Callable()) -> void:
	var pts := K.points(l.p, 3)
	var n := pts.size()
	if n < 2:
		return
	var dashed := int(l.get("m", 3)) == 1
	var s := float(l.get("s0", 0.0))
	# the across offset (plan, per metre of half width) at each point: the mitre of its two pieces, so the quads of
	# two pieces meet on one edge at a bend instead of overlapping in a fan in one plane (P2-076)
	var miter := mitres(pts)
	for i in n - 1:
		var a := Vector3(float(pts[i][0]), float(pts[i][1]) + 0.02, float(pts[i][2]))
		var b := Vector3(float(pts[i + 1][0]), float(pts[i + 1][1]) + 0.02, float(pts[i + 1][2]))
		var roofed: bool = under.is_valid() and under.call((a + b) * 0.5)
		base.use("main", "tunnel_line" if roofed else "paint")
		var d := Vector3(b.x - a.x, 0, b.z - a.z)
		var len := d.length()
		if len < 1e-3:
			continue
		var un := Vector3(-d.z, 0, d.x) / len
		var ma: Vector3 = miter[i]
		var mb: Vector3 = miter[i + 1]
		# the offset at a place u (0 to 1) along this piece: the mitre at its ends, the piece's own normal between
		var off := func(u: float, half: float) -> Vector3:
			return (ma if u <= 0.0 else (mb if u >= 1.0 else un)) * half
		if roofed:
			# worn paint (P2-074, tunnel_lit.gdshader surface 5): a quad a little wider than the line, the shader cuts
			# its ragged edges and dash ends, fades, chips and dirties it (UV metres along, metres across; the alpha
			# 1 for a solid line, 0.5 for a dash with UV.x from the dash's start)
			var hw := T.LINE_QUAD_M
			if not dashed:
				var wa: Vector3 = off.call(0.0, hw)
				var wb: Vector3 = off.call(1.0, hw)
				Paint._oquad_uv(base, a - wa, b - wb, b + wb, a + wa, Vector2(s, -T.LINE_QUAD_M), Vector2(s + len, -T.LINE_QUAD_M), Vector2(s + len, T.LINE_QUAD_M), Vector2(s, T.LINE_QUAD_M), Color(T.WHITE, 1.0), Color(T.WHITE, 1.0), Color(T.WHITE, 1.0), Color(T.WHITE, 1.0), Vector3.UP)
			else:
				var j0 := floori(s / 7.5)
				var j1 := floori((s + len) / 7.5)
				for k in range(j0, j1 + 1):
					var d0 := k * 7.5 - 0.06
					var d1 := k * 7.5 + 3.06
					var u0 := clampf((d0 - s) / len, 0.0, 1.0)
					var u1 := clampf((d1 - s) / len, 0.0, 1.0)
					if u1 - u0 < 1e-3:
						continue
					var p := a.lerp(b, u0)
					var q := a.lerp(b, u1)
					var wp: Vector3 = off.call(u0, hw)
					var wq: Vector3 = off.call(u1, hw)
					var x0 := s + u0 * len - k * 7.5
					var x1 := s + u1 * len - k * 7.5
					var cd := Color(T.WHITE, 0.5)
					Paint._oquad_uv(base, p - wp, q - wq, q + wq, p + wp, Vector2(x0, -T.LINE_QUAD_M), Vector2(x1, -T.LINE_QUAD_M), Vector2(x1, T.LINE_QUAD_M), Vector2(x0, T.LINE_QUAD_M), cd, cd, cd, cd, Vector3.UP)
			s += len
			continue
		if not dashed:
			var ua: Vector3 = off.call(0.0, 0.06)
			var ub: Vector3 = off.call(1.0, 0.06)
			K.oquad(base, a - ua, b - ub, b + ub, a + ua, Vector3.UP, T.WHITE)
		else:
			# dashes by the run's metres: 3 m on in every 7.5 m
			var k0 := floori(s / 7.5)
			var k1 := floori((s + len) / 7.5)
			for k in range(k0, k1 + 1):
				var u0 := clampf((k * 7.5 - s) / len, 0.0, 1.0)
				var u1 := clampf((k * 7.5 + 3.0 - s) / len, 0.0, 1.0)
				if u1 - u0 < 1e-3:
					continue
				var p := a.lerp(b, u0)
				var q := a.lerp(b, u1)
				var up: Vector3 = off.call(u0, 0.06)
				var uq: Vector3 = off.call(u1, 0.06)
				K.oquad(base, p - up, q - uq, q + uq, p + up, Vector3.UP, T.WHITE)
		s += len
	base.use("main", "matte")


## The plan offset per metre of half width at each point of a line (x, z; y 0): the unit normal at its ends, the mitre
## of its two pieces between, at most twice as long (a hairpin is cut short). Points closer than 1 mm share a normal.
static func mitres(pts: Array) -> Array:
	var n := pts.size()
	var nrm := []
	for i in n - 1:
		var d := Vector3(float(pts[i + 1][0]) - float(pts[i][0]), 0, float(pts[i + 1][2]) - float(pts[i][2]))
		var len := d.length()
		nrm.append(Vector3(-d.z, 0, d.x) / len if len >= 1e-3 else Vector3.ZERO)
	# a piece too short to have a normal takes its neighbour's
	for i in nrm.size():
		if nrm[i] == Vector3.ZERO:
			for j in range(1, nrm.size()):
				if i - j >= 0 and nrm[i - j] != Vector3.ZERO:
					nrm[i] = nrm[i - j]
					break
				if i + j < nrm.size() and nrm[i + j] != Vector3.ZERO:
					nrm[i] = nrm[i + j]
					break
	var out := []
	for i in n:
		var n0: Vector3 = nrm[maxi(0, i - 1)]
		var n1: Vector3 = nrm[mini(nrm.size() - 1, i)]
		var m := n0 + n1
		if m.length() < 1e-6:
			out.append(n1)
			continue
		m = m.normalized()
		out.append(m * minf(2.0, 1.0 / maxf(1e-3, m.dot(n1))))
	return out

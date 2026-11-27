## The exhaust of the visible running gear (P2-328, harness/design/VEHICLE_PLATFORM.md sections 4 and 5): the route
## of the pipe from the engine lump to the tip at the body's exit mount, its parts, and their clearance to the frame and
## to the moving parts. Lean frame (rig_layout.gd: x right, y up over the ground at ride, z back), metres.
## The route on the exit's side (s = +1 right, -1 left; the left one is the right one with x negated, built that way, never
## mirrored): a log manifold on the side of the block; the down pipe behind the block, above the front rail and inboard of
## it; down past the bell housing to run under the cross members and the tank, the catalyst can between the two middle
## cross members; a kick up in front of the rear axle and over it with the room of the axle's full bump, down again behind
## it to the silencer, low and toward the exit's side; the tail pipe out to the tip. It hangs from the frame (it does not move
## with the wheels), so it is part of the frame's static mesh: no draw call and no pose cost of its own.
## Pure maths and mesh building, unit tested (game/tests/test_exhaust.gd). No class_name: loaded by path.
extends RefCounted

const Geo := preload("res://vehicles/platform/rig/rig_geo.gd")
const Layout := preload("res://vehicles/platform/rig/rig_layout.gd")
const Parts := preload("res://vehicles/platform/rig/rig_parts.gd")

const PIPE_R := 0.022
## The pipe runs this far in from the wheel's centre line under the car (and the manifold's outlet stands there).
const RUN_X := 0.30
## Under the frame: the pipe's centre this far below the frame rails' bottom (it passes under the cross members).
const UNDER := 0.04
## Over the rear axle: the pipe's bottom clears the axle tube at full bump by this much.
const OVER_AXLE := 0.024
const CAT_R := 0.055
const SILENCER_R := 0.085
## The silencer: its axis this far out from the centre line and over the ground, from SIL_Z0 to SIL_Z1 behind the axle.
const SILENCER_X := 0.40
const SILENCER_Y := 0.27
const SIL_Z0 := 0.26
const SIL_Z1 := 0.56
const TIP_LEN := 0.10
const PIPE := Color(0.33, 0.3, 0.27)
const MANIFOLD := Color(0.36, 0.24, 0.18)
const CAN := Color(0.13, 0.125, 0.12)
const TIP := Color(0.5, 0.5, 0.52)
const RUBBER := Color(0.05, 0.05, 0.05)


## The exhaust's parts from a layout ({} when the layout has no exhaust): pipe (manifold to silencer), tail (silencer
## to tip), manifold [lo, hi], cat and silencer [a, b, r], tip [a, b, r], hangers [[lo, hi], ...], exit, side.
static func route(L: Dictionary) -> Dictionary:
	var ex: Dictionary = L.get("exhaust", {})
	if ex.is_empty():
		return {}
	var e: Array = ex.exit
	var exit := Vector3(float(e[0]), float(e[1]), float(e[2]))
	var s := signf(exit.x) if exit.x != 0.0 else 1.0
	var zf: float = L.zf
	var zr: float = L.zr
	var r: float = L.r
	var bot: float = L.bottom
	var x := s * RUN_X
	var low := bot - UNDER
	var bump := 0.0
	for i: int in L.rear:
		bump = maxf(bump, float(L.up[i]))
	var over := r + 0.04 + bump + OVER_AXLE + PIPE_R
	# the silencer low behind the axle, toward the exit's side (inboard of the rear tyre, behind its full reach)
	var sx := s * SILENCER_X
	# a monocoque car (P2-527, rig_mono.gd): the down pipe leaves the engine's rear face (engineZ: across the front, or
	# under the front seats on the van), the pipe passes over the twist beam at its full bump, the van's silencer sits
	# inboard of its leaf spring
	var k: Dictionary = L.get("kinds", {})
	var ez := zf + 0.0
	var cat_z := zf + 1.0
	var cat_len := 0.38
	if str(k.get("frame", "ladder")) == "monocoque":
		ez = float(L.engineZ)
		cat_z = maxf(zf + 1.0, ez + 0.66)
		cat_len = clampf(zr - 0.62 - cat_z, 0.15, 0.38)
		if str(k.rear) == "twist_beam":
			# the beam's top (its section 0.032 over its axis) at full bump, where it rides: TB_FRAC of the hub's travel
			over = r + 0.03 + 0.032 + bump * 0.72 + OVER_AXLE + PIPE_R + 0.03
		elif str(k.rear) == "leaf_axle":
			sx = s * 0.17
	# the manifold's span along the car: on the block's side (ladder: the block over the front axle), or ending at the
	# monocoque engine's rear face (ez), where the down pipe leaves it
	var mz := [zf - 0.22, zf + 0.22]
	var p0 := ez + 0.2
	if str(k.get("frame", "ladder")) == "monocoque":
		mz = [ez - 0.30, ez + 0.04]
		p0 = ez + 0.02
	var pipe := [
		Vector3(x, 0.60, p0), Vector3(x, 0.52, p0 + 0.27), Vector3(x, 0.30, p0 + 0.42), Vector3(x, low, p0 + 0.60),
		Vector3(x, low, zr - 0.55), Vector3(x, low + 0.03, zr - 0.45), Vector3(x, over - 0.06, zr - 0.24),
		Vector3(x, over, zr - 0.12), Vector3(x, over, zr + 0.08), Vector3(lerpf(x, sx, 0.3), SILENCER_Y + 0.15, zr + 0.18),
		Vector3(lerpf(x, sx, 0.8), SILENCER_Y + 0.02, zr + 0.26), Vector3(sx, SILENCER_Y, zr + SIL_Z0 + 0.04),
	]
	var sil_a := Vector3(sx, SILENCER_Y, zr + SIL_Z0)
	var sil_b := Vector3(sx, SILENCER_Y, zr + SIL_Z1)
	var tip_a := exit - Vector3(0, 0, TIP_LEN)
	var t1 := Vector3(lerpf(sx, exit.x, 0.4), lerpf(SILENCER_Y, exit.y, 0.5), lerpf(sil_b.z, tip_a.z, 0.55))
	var tail := [Vector3(sx, SILENCER_Y - 0.005, sil_b.z - 0.02), t1, tip_a + Vector3(0, 0, 0.02)]
	var mx := s * (0.26 if mz[0] == zf - 0.22 else 0.20)
	return {
		"side": s, "exit": exit, "pipe": pipe, "tail": tail,
		"manifold": [Vector3(minf(mx, s * (RUN_X + 0.03)), 0.55, mz[0]), Vector3(maxf(mx, s * (RUN_X + 0.03)), 0.66, mz[1])],
		"cat": [Vector3(x, low + 0.01, cat_z), Vector3(x, low + 0.01, cat_z + cat_len), CAT_R],
		"silencer": [sil_a, sil_b, SILENCER_R],
		"tip": [tip_a, exit, float(ex.get("tipM", 0.06)) * 0.5],
		"hangers": [
			[Vector3(x - 0.012, low + PIPE_R - 0.004, zf + 1.475), Vector3(x + 0.012, bot + 0.004, zf + 1.505)],
			# the silencer's hanger rod up to the rear rail (its corner over the axle's back)
			[Vector3(minf(s * 0.455, s * 0.475), SILENCER_Y + 0.05, zr + 0.39), Vector3(maxf(s * 0.455, s * 0.475), r + Layout.BEAM_SEAT + Layout.REAR_COIL_LEN + 0.002, zr + 0.41)],
		],
	}


## Draws the exhaust into the frame's builder (one mesh with the frame).
static func add(g: Geo, L: Dictionary) -> void:
	var R := route(L)
	if R.is_empty():
		return
	var old := g.xf
	g.set_paint(MANIFOLD, Geo.CLS_METAL, 0.6)
	var m: Array = R.manifold
	g.box(m[0], m[1])
	# four runners from the head to the log
	var s: float = R.side
	var m0: float = (m[0] as Vector3).z
	for k in 4:
		var z := m0 + 0.055 + (0.11 if (m[1] as Vector3).z - m0 > 0.4 else 0.075) * k
		g.box(Vector3(minf(s * 0.255, s * 0.3), 0.62, z - 0.025), Vector3(maxf(s * 0.255, s * 0.3), 0.71, z + 0.025))
	g.set_paint(PIPE, Geo.CLS_METAL, 0.65)
	g.pipe(R.pipe, PIPE_R, 8)
	g.pipe(R.tail, PIPE_R, 8)
	# the cans in their dull black heat paint, not bare metal
	g.set_paint(CAN, Geo.CLS_DARK, 0.6)
	_can(g, R.cat, 10)
	_can(g, R.silencer, 12)
	# the tip: a short wider pipe with a rolled lip and a dark inside
	var tp: Array = R.tip
	var a: Vector3 = tp[0]
	var b: Vector3 = tp[1]
	var tr: float = tp[2]
	var len := a.distance_to(b)
	g.xf = old * Transform3D(Geo._frame_x((b - a).normalized()), a)
	g.set_paint(TIP, Geo.CLS_METAL, 0.8)
	g.lathe([Vector2(0.0, PIPE_R), Vector2(0.025, tr), Vector2(len - 0.006, tr), Vector2(len, tr - 0.003), Vector2(len - 0.002, tr - 0.006), Vector2(len - 0.04, tr - 0.006)], 10, Vector3.ZERO, 50.0)
	g.set_paint(Color(0.02, 0.02, 0.02), Geo.CLS_DARK, 0.1)
	g.disc(Vector3(len - 0.04, 0, 0), 0.0, tr - 0.005, 10, 1.0)
	g.xf = old
	g.set_paint(RUBBER, Geo.CLS_DARK, 0.5)
	for h: Array in R.hangers:
		g.box(h[0], h[1])


static func _can(g: Geo, c: Array, sides: int) -> void:
	var a: Vector3 = c[0]
	var b: Vector3 = c[1]
	var r: float = c[2]
	var len := a.distance_to(b)
	var old := g.xf
	g.xf = old * Transform3D(Geo._frame_x((b - a).normalized()), a)
	g.lathe([Vector2(0.0, 0.0), Vector2(0.0, PIPE_R + 0.004), Vector2(0.03, r * 0.82), Vector2(0.05, r), Vector2(len - 0.05, r), Vector2(len - 0.03, r * 0.82),
		Vector2(len, PIPE_R + 0.004), Vector2(len, 0.0)], sides, Vector3.ZERO, 35.0)
	g.xf = old


## The exhaust as capsules [a, b, radius, name]: every pipe segment, the cans and the tip (the clearance checks).
static func capsules(L: Dictionary) -> Array:
	var R := route(L)
	if R.is_empty():
		return []
	var out := []
	for key: String in ["pipe", "tail"]:
		var pts: Array = R[key]
		for i in pts.size() - 1:
			out.append([pts[i], pts[i + 1], PIPE_R, "%s%d" % [key, i]])
	for key: String in ["cat", "silencer", "tip"]:
		var c: Array = R[key]
		out.append([c[0], c[1], float(c[2]), key])
	return out


## The clearance (metres, negative when they cross) from the exhaust to the parts that move with the wheels, posed from
## the four wheel centres `pos` (Lean): the rear axle tubes, the differential and its pinion nose, the rear spring
## seats and coils, the prop shaft and the rear tyres. {minM, worst: "<exhaust part> to <part>", parts: {part: m}}.
static func moving_clearance(L: Dictionary, pos: Array) -> Dictionary:
	var caps := capsules(L)
	if caps.is_empty():
		return {}
	var rl: Array = L.rear
	var bf := Layout.beam_frame(pos[rl[0]], pos[rl[1]])
	var hr: float = L.hr
	var parts := []
	for sx: float in [-1.0, 1.0]:
		parts.append([bf * Vector3(sx * 0.11, 0, 0), bf * Vector3(sx * (hr - 0.012), 0, 0), 0.04, "axle tube"])
		parts.append([bf * Vector3(sx * (hr - Layout.REAR_COIL_IN), 0.025, -0.05), bf * Vector3(sx * (hr - Layout.REAR_COIL_IN), 0.025, 0.05), 0.04, "spring seat"])
	parts.append([bf * Vector3(0, 0, -0.1), bf * Vector3(0, 0, 0.085), 0.13, "differential"])
	parts.append([bf * Vector3(0, 0.02, -0.1), bf * Layout.PINION, 0.055, "pinion"])
	parts.append([L.gearboxOut, bf * Layout.PINION, 0.034, "prop shaft"])
	for i: int in rl:
		var p := Layout.rear_pose(L.rearSprings[i], bf)
		parts.append([p.seat, p.top, Parts.COIL_R + Parts.WIRE_R + 0.006, "rear coil"])
	var best := INF
	var worst := ""
	var by := {}
	for c: Array in caps:
		for p: Array in parts:
			var d := seg_seg(c[0], c[1], p[0], p[1]) - float(c[2]) - float(p[2])
			by[p[3]] = minf(float(by.get(p[3], INF)), d)
			if d < best:
				best = d
				worst = "%s to %s" % [c[3], p[3]]
		for i: int in rl:
			var d := _tyre(L, c[0], c[1], pos[i]) - float(c[2])
			by["rear tyre"] = minf(float(by.get("rear tyre", INF)), d)
			if d < best:
				best = d
				worst = "%s to rear tyre %d" % [c[3], i]
	for k: String in by:
		by[k] = snappedf(float(by[k]), 0.0001)
	return {"minM": snappedf(best, 0.0001), "worst": worst, "parts": by}


## The clearance to the frame (fixed parts): the cross members, the tank, the engine and gearbox lump, the front
## towers and the frame rails (as capsules along their upper and lower halves). Same shape as moving_clearance.
static func frame_clearance(L: Dictionary) -> Dictionary:
	var caps := capsules(L)
	if caps.is_empty():
		return {}
	var boxes := []
	var zf: float = L.zf
	var zr: float = L.zr
	var r: float = L.r
	var bot: float = L.bottom
	var hl: float = L.halfLen
	var cross := [
		[-hl + 0.15, -hl + 0.21, Layout.RAIL_FRONT_Y + 0.01, Layout.RAIL_FRONT_Y + 0.12], [zf - 0.42, zf - 0.36, Layout.RAIL_FRONT_Y, Layout.RAIL_FRONT_Y + 0.1],
		[zf + 0.85, zf + 0.93, bot + 0.02, bot + 0.09], [zf + 1.45, zf + 1.53, bot + 0.002, bot + 0.085], [zr - 0.04, zr + 0.04, r + 0.29, r + 0.37],
		[hl - 0.21, hl - 0.15, r + 0.21, r + 0.31],
	]
	for c: Array in cross:
		var xx := minf(Layout.rail_at(L, float(c[0])).x, Layout.rail_at(L, float(c[1])).x)
		boxes.append([Vector3(-xx, c[2], c[0]), Vector3(xx, c[3], c[1]), "cross member"])
	var tx := Layout.rail_at(L, zr - 1.1).x - Layout.RAIL_W * 0.5 + 0.005
	boxes.append([Vector3(0.06, bot + 0.06, zr - 1.1), Vector3(tx, bot + 0.25, zr - 0.6), "tank"])
	boxes.append([Vector3(-0.26, 0.36, zf - 0.3), Vector3(0.26, 0.76, zf + 0.4), "engine"])
	boxes.append([Vector3(-0.17, 0.285, zf - 0.2), Vector3(0.17, 0.37, zf + 0.18), "sump"])
	var hf: float = L.hf
	var x_rail := hf - Layout.RAIL_FRONT_IN
	for s: float in [-1.0, 1.0]:
		var t0 := x_rail - 0.01
		var t1 := hf - Layout.TOWER_IN
		boxes.append([Vector3(minf(s * t0, s * t1), Layout.RAIL_FRONT_Y + Layout.RAIL_H - 0.01, zf - 0.275), Vector3(maxf(s * t0, s * t1), r + Layout.COIL_TOP_DY + 0.022, zf + 0.275), "tower"])
	boxes.append([Vector3(-(x_rail + 0.025), r - 0.185, zf + 0.2), Vector3(x_rail + 0.025, r - 0.135, zf + 0.28), "front cross member"])
	var best := INF
	var worst := ""
	var by := {}
	for c: Array in caps:
		var skip_engine := str(c[3]) == "pipe0"
		for b: Array in boxes:
			if skip_engine and str(b[2]) == "engine":
				# the first pipe leaves the manifold, which stands on the block
				continue
			var d := seg_box(c[0], c[1], b[0], b[1]) - float(c[2])
			by[b[2]] = minf(float(by.get(b[2], INF)), d)
			if d < best:
				best = d
				worst = "%s to %s" % [c[3], b[2]]
		for s: float in [-1.0, 1.0]:
			var pts: Array = L.rail
			for j in pts.size() - 1:
				var a: Vector3 = pts[j]
				var b2: Vector3 = pts[j + 1]
				for dy: float in [Layout.RAIL_W * 0.5, Layout.RAIL_H - Layout.RAIL_W * 0.5]:
					var d := seg_seg(c[0], c[1], Vector3(s * a.x, a.y + dy, a.z), Vector3(s * b2.x, b2.y + dy, b2.z)) - float(c[2]) - Layout.RAIL_W * 0.5
					by["rail"] = minf(float(by.get("rail", INF)), d)
					if d < best:
						best = d
						worst = "%s to rail %d" % [c[3], j]
	for k: String in by:
		by[k] = snappedf(float(by[k]), 0.0001)
	return {"minM": snappedf(best, 0.0001), "worst": worst, "parts": by}


## The shortest distance between two segments.
static func seg_seg(p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3) -> float:
	var d1 := q1 - p1
	var d2 := q2 - p2
	var r := p1 - p2
	var a := d1.dot(d1)
	var e := d2.dot(d2)
	var f := d2.dot(r)
	var s := 0.0
	var t := 0.0
	if a <= 1e-12 and e <= 1e-12:
		return p1.distance_to(p2)
	if a <= 1e-12:
		t = clampf(f / e, 0.0, 1.0)
	else:
		var c := d1.dot(r)
		if e <= 1e-12:
			s = clampf(-c / a, 0.0, 1.0)
		else:
			var b := d1.dot(d2)
			var den := a * e - b * b
			s = clampf((b * f - c * e) / den, 0.0, 1.0) if den > 1e-12 else 0.0
			t = (b * s + f) / e
			if t < 0.0:
				t = 0.0
				s = clampf(-c / a, 0.0, 1.0)
			elif t > 1.0:
				t = 1.0
				s = clampf((b - c) / a, 0.0, 1.0)
	return (p1 + d1 * s).distance_to(p2 + d2 * t)


## The shortest distance from a segment to an axis aligned box (sampled along the segment; 0 inside).
static func seg_box(a: Vector3, b: Vector3, lo: Vector3, hi: Vector3) -> float:
	var best := INF
	for k in 41:
		var p := a.lerp(b, float(k) / 40.0)
		var q := p.clamp(lo, hi)
		best = minf(best, p.distance_to(q))
	return best


## The distance from a segment to a rear tyre (centre c, axle along x): the tyre as its width band and radius.
static func _tyre(L: Dictionary, a: Vector3, b: Vector3, c: Vector3) -> float:
	var best := INF
	var hw := float(L.w) * 0.5 + 0.006
	var rr := float(L.r) + 0.002
	for k in 21:
		var q := a.lerp(b, float(k) / 20.0) - c
		var dx := absf(q.x) - hw
		var dr := Vector2(q.y, q.z).length() - rr
		var d := maxf(dx, dr) if dx < 0.0 and dr < 0.0 else Vector2(maxf(dx, 0.0), maxf(dr, 0.0)).length()
		best = minf(best, d)
	return best

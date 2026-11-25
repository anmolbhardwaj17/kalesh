## The fitter's trim half (P2-334, harness/design/VEHICLE_PLATFORM.md section 8 step 6): from the body file's
## `fittings` it puts on a panelled body the door mirrors (on the front doors, folding about their stalk's foot), the
## door handles, the wipers on the screen's foot, the cladding (arch flares round each arch, a strip along each door,
## a footstep under each sill), the roof rails and the interior tub with its door cards, and gives their mounts: the
## handles, the five seats, the steering wheel and the driver's eye (from the seated figure, seat_pose.gd).
## Every point comes from the built skin (sweep.gd lookups), so the parts sit on it whatever the body's shape.
## fittings: mirrors {y_below_top, z_from_front, fold_deg}, handles {y, z_from_rear}, wipers [{pivot_x, blade: [x0,
## x1]}], clad {arches {r_off, w, t, from_deg, to_deg}, doors {y, w, t, inset}, steps {y, w, t, z: [lo, hi]}}, rails
## {x, z: [lo, hi]}, interior (interior.gd). Loft frame z in the file, moved by ctx.off. No class_name.
extends RefCounted

const Geo := preload("res://vehicles/platform/pack_geo.gd")
const Sweep := preload("res://vehicles/platform/body/parts/sweep.gd")
const Trim := preload("res://vehicles/platform/body/parts/trim.gd")
const Interior := preload("res://vehicles/platform/body/parts/interior.gd")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")

const DOORS := ["door_fl", "door_fr", "door_rl", "door_rr"]
const SIDE_PARTS := ["wing_fl", "wing_fr", "door_fl", "door_fr", "door_rl", "door_rr", "quarter_l", "quarter_r", "sill_l", "sill_r"]
const COL_CLAD := Color(0.16, 0.16, 0.17)


static func fit(ctx: Dictionary, f: Dictionary, errs: Array, stats: Dictionary) -> void:
	var Fit: GDScript = load("res://vehicles/platform/body/parts/fit.gd")
	var paint := Color(0.7, 0.7, 0.7)
	if f.has("mirrors"):
		_mirrors(ctx, Fit, f.mirrors, paint, errs, stats)
	if f.has("handles"):
		_handles(ctx, Fit, f.handles, paint, errs, stats)
	for i in (f.get("wipers", []) as Array).size():
		_wiper(ctx, Fit, f.wipers[i], i, errs, stats)
	if f.has("clad"):
		_clad(ctx, Fit, f.clad, errs, stats)
	if f.has("rails"):
		_rails(ctx, Fit, f.rails, errs, stats)
	if f.has("interior"):
		_interior(ctx, Fit, f.interior, errs, stats)


static func _levels(build: Callable, n := 4) -> Array:
	var out := []
	for lv in n:
		var g := Geo.new()
		build.call(g, lv)
		out.append(g.arrays())
	return out


static func _tris(levels: Array) -> int:
	return (levels[0].idx as PackedInt32Array).size() / 3


static func _mirrors(ctx: Dictionary, Fit: GDScript, M: Dictionary, paint: Color, errs: Array, stats: Dictionary) -> void:
	for d: String in ["door_fl", "door_fr"]:
		if not (ctx.parts as Dictionary).has(d):
			continue
		var side := -1.0 if d.ends_with("l") else 1.0
		var ab := BodyPack.part_aabb(ctx.parts[d])
		var z := ab.position.z + float(M.get("z_from_front", 0.08))
		var y := ab.end.y - float(M.get("y_below_top", 0.035))
		var sp := Sweep.side_hit(ctx.parts, [d], z, y, side)
		if sp.is_empty():
			errs.append("fit_mirror_skin:%s" % d)
			continue
		var pid := "mirror_" + ("l" if side < 0.0 else "r")
		var idx := (ctx.order as Array).size() + 1
		var mount := {}
		var levels := _levels(func(g: Geo, lv: int) -> void:
			g.set_part(idx, 0.0, 0)
			var m: Dictionary = Trim.mirror(g, sp.pos, sp.nrm, lv, paint)
			mount.merge(m, true))
		Fit.add(ctx, pid, levels, {"kind": "hinge", "parent": d, "pivot": mount.pivot, "axis": mount.axis,
			"limits_deg": [0.0, float(M.get("fold_deg", 70.0))], "edge": "stalk"}, "mirror")
		(ctx.mounts as Dictionary)[pid] = {"pos": mount.pivot, "dir": sp.nrm}
		Fit._stat(stats, "mirror", _tris(levels))


static func _handles(ctx: Dictionary, Fit: GDScript, H: Dictionary, paint: Color, errs: Array, stats: Dictionary) -> void:
	for d: String in DOORS:
		if not (ctx.parts as Dictionary).has(d):
			continue
		var side := -1.0 if d.ends_with("l") else 1.0
		var ab := BodyPack.part_aabb(ctx.parts[d])
		var sp := Sweep.side_hit(ctx.parts, [d], ab.end.z - float(H.get("z_from_rear", 0.15)), float(H.get("y", 0.8)), side)
		if sp.is_empty():
			errs.append("fit_handle_skin:%s" % d)
			continue
		var idx := (ctx.order as Array).size() + 1
		var at := [Vector3.ZERO]
		var levels := _levels(func(g: Geo, lv: int) -> void:
			g.set_part(idx, 0.0, 0)
			if lv <= 1:
				at[0] = Trim.handle(g, sp.pos, sp.nrm, lv, paint))
		Fit.add(ctx, "handle_" + d, levels, {"kind": "in", "parent": d}, "handle")
		(ctx.mounts as Dictionary)["handle_" + d] = {"pos": at[0], "dir": Vector3(side, 0.0, 0.0)}
		Fit._stat(stats, "handle", _tris(levels))


## The screen's foot at x: rays back along the body onto the glass, from its lowest height up in 5 mm steps; the first
## hit and the glass's normal there (facing up and out).
static func _screen_foot(glass: Dictionary, x: float) -> Dictionary:
	var ab := BodyPack.part_aabb(glass)
	var y := ab.position.y + 0.004
	while y < ab.position.y + 0.2:
		var h := Sweep.ray_hit(glass, Vector3(x, y, ab.position.z - 1.0), Vector3.BACK)
		if not h.is_empty():
			var n: Vector3 = h.nrm
			if n.y < 0.0:
				n = -n
			return {"pos": h.pos, "nrm": n}
		y += 0.005
	return {}


## The screen's half width at its foot: the widest of its vertices within 3 cm of its lowest.
static func _screen_half(glass: Dictionary) -> float:
	var vv: PackedVector3Array = (glass.levels[0] as Dictionary).verts
	var ymin := INF
	for p: Vector3 in vv:
		ymin = minf(ymin, p.y)
	var w := 0.0
	for p: Vector3 in vv:
		if p.y < ymin + 0.03:
			w = maxf(w, absf(p.x))
	return w


static func _wiper(ctx: Dictionary, Fit: GDScript, W: Dictionary, i: int, errs: Array, stats: Dictionary) -> void:
	var glass: Dictionary = (ctx.parts as Dictionary).get("glass_screen", {})
	if glass.is_empty():
		errs.append("fit_wiper_no_screen")
		return
	# the blade and the pivot in shares of the screen's half width at its foot
	var hw := _screen_half(glass)
	var b: Array = [float(W.blade[0]) * hw, float(W.blade[1]) * hw]
	var pts := []
	var nsum := Vector3.ZERO
	for k in 4:
		var x := lerpf(float(b[0]), float(b[1]), k / 3.0)
		var ft := _screen_foot(glass, x)
		if ft.is_empty():
			errs.append("fit_wiper_foot:%d" % i)
			return
		pts.append(ft.pos)
		nsum += ft.nrm
	var n := nsum.normalized()
	var px := float(W.pivot_x) * hw
	var pf := _screen_foot(glass, px)
	if pf.is_empty():
		errs.append("fit_wiper_pivot:%d" % i)
		return
	# the pivot at the glass's foot (its cap stands clear of the glass and of the scuttle's skin)
	var pivot: Vector3 = pf.pos
	var idx := (ctx.order as Array).size() + 1
	var levels := _levels(func(g: Geo, lv: int) -> void:
		g.set_part(idx, 0.0, 0)
		if lv <= 1:
			Trim.wiper(g, pivot, pts, n, lv))
	var pid := "wipers" if i == 0 else "wipers_%d" % (i + 1)
	Fit.add(ctx, pid, levels, {"kind": "fixed"}, "wipers")
	Fit._stat(stats, "wiper", _tris(levels))


static func _clad(ctx: Dictionary, Fit: GDScript, C: Dictionary, errs: Array, stats: Dictionary) -> void:
	var parts: Dictionary = ctx.parts
	var off: Vector3 = ctx.get("off", Vector3.ZERO)
	var A: Dictionary = C.get("arches", {})
	var arches: Array = ctx.get("arches", [])
	if not A.is_empty():
		var names := [["clad_arch_fl", "clad_arch_fr"], ["clad_arch_rl", "clad_arch_rr"]]
		for ai in arches.size():
			var arc: Dictionary = arches[ai]
			var R := float(arc.r) + float(A.get("r_off", 0.035))
			for s in 2:
				var side := -1.0 if s == 0 else 1.0
				var pid: String = names[ai][s]
				var idx := (ctx.order as Array).size() + 1
				# under y_max (clear of the bonnet's and boot's side edges above the arch): the arc squashed to an ellipse
				var Ry := minf(R, float(A.get("y_max", 99.0)) - float(arc.y))
				var line := _arc_line(parts, float(arc.z) + off.z, float(arc.y), R, float(A.get("from_deg", -10.0)), float(A.get("to_deg", 190.0)), side, Ry)
				if line.pts.size() < 3:
					errs.append("fit_clad_arch:%s" % pid)
					continue
				var levels := _levels(func(g: Geo, lv: int) -> void:
					g.set_part(idx, 0.0, 0)
					if lv <= 2:
						var L := _thin(line, [1, 3, 7][lv])
						Trim.clad(g, L.pts, L.us, L.vs, float(A.get("w", 0.04)), float(A.get("t", 0.006)), lv, COL_CLAD))
				Fit.add(ctx, pid, levels, {"kind": "clips", "count": 5}, "clad")
				Fit._stat(stats, "clad_arch", _tris(levels))
	var Dd: Dictionary = C.get("doors", {})
	if not Dd.is_empty():
		for d: String in DOORS:
			if not parts.has(d):
				continue
			var side := -1.0 if d.ends_with("l") else 1.0
			var ab := BodyPack.part_aabb(parts[d])
			var inset := float(Dd.get("inset", 0.03))
			var line := {"pts": [], "us": [], "vs": []}
			var n := 6
			for k in n:
				var z := lerpf(ab.position.z + inset, ab.end.z - inset, k / float(n - 1))
				var sp := Sweep.side_hit(parts, [d], z, float(Dd.y), side)
				if sp.is_empty():
					continue
				var nrm: Vector3 = sp.nrm
				line.pts.append(sp.pos)
				line.us.append((Vector3.UP - nrm * nrm.y).normalized())
				line.vs.append(nrm)
			var idx := (ctx.order as Array).size() + 1
			var levels := _levels(func(g: Geo, lv: int) -> void:
				g.set_part(idx, 0.0, 0)
				if lv <= 1:
					var L := _thin(line, [1, 4][lv])
					Trim.clad(g, L.pts, L.us, L.vs, float(Dd.get("w", 0.03)), float(Dd.get("t", 0.004)), lv, COL_CLAD))
			Fit.add(ctx, "clad_" + d, levels, {"kind": "clips", "count": 4, "parent": d}, "clad")
			Fit._stat(stats, "clad_door", _tris(levels))
	var S: Dictionary = C.get("steps", {})
	if not S.is_empty():
		for s in 2:
			var side := -1.0 if s == 0 else 1.0
			var sill := "sill_l" if s == 0 else "sill_r"
			if not parts.has(sill):
				continue
			var zr: Array = S.z
			var line := {"pts": [], "us": [], "vs": []}
			for k in 7:
				var z := lerpf(float(zr[0]), float(zr[1]), k / 6.0) + off.z
				var sp := Sweep.side_point(parts[sill], z, float(S.y), side, 0.2)
				if sp.is_empty():
					continue
				var ox := Vector3(side, 0.0, 0.0)
				line.pts.append((sp.pos as Vector3) + ox * float(S.get("out", 0.03)))
				line.us.append(ox)
				line.vs.append(Vector3.UP)
			var idx := (ctx.order as Array).size() + 1
			var levels := _levels(func(g: Geo, lv: int) -> void:
				g.set_part(idx, 0.0, 0)
				if lv <= 2:
					var L := _thin(line, [1, 3, 6][lv])
					Trim.clad(g, L.pts, L.us, L.vs, float(S.get("w", 0.09)), float(S.get("t", 0.012)), lv, COL_CLAD))
			Fit.add(ctx, "clad_step_" + ("l" if s == 0 else "r"), levels, {"kind": "clips", "count": 4}, "clad")
			Fit._stat(stats, "clad_step", _tris(levels))


## Points round an arch (side view circle at z, y, radius R, from..to degrees, 0 toward the rear, 90 up) on the skin.
static func _arc_line(parts: Dictionary, zc: float, yc: float, R: float, a0: float, a1: float, side: float, Ry := -1.0) -> Dictionary:
	if Ry <= 0.0:
		Ry = R
	var out := {"pts": [], "us": [], "vs": []}
	var n := 15
	for k in n:
		var a := deg_to_rad(lerpf(a0, a1, k / float(n - 1)))
		var z := zc + R * cos(a)
		var y := yc + Ry * sin(a)
		var sp := Sweep.side_hit(parts, SIDE_PARTS, z, y, side)
		if sp.is_empty():
			continue
		var nrm: Vector3 = sp.nrm
		var rad := Vector3(0.0, sin(a), cos(a))
		out.pts.append(sp.pos)
		out.us.append((rad - nrm * rad.dot(nrm)).normalized())
		out.vs.append(nrm)
	return out


## Every k-th point of a line (its last kept).
static func _thin(line: Dictionary, k: int) -> Dictionary:
	if k <= 1:
		return line
	var out := {"pts": [], "us": [], "vs": []}
	var n: int = (line.pts as Array).size()
	for i in n:
		if i % k == 0 or i == n - 1:
			out.pts.append(line.pts[i])
			out.us.append(line.us[i])
			out.vs.append(line.vs[i])
	return out


static func _rails(ctx: Dictionary, Fit: GDScript, Rr: Dictionary, errs: Array, stats: Dictionary) -> void:
	var roof: Dictionary = (ctx.parts as Dictionary).get("roof", {})
	if roof.is_empty():
		return
	var off: Vector3 = ctx.get("off", Vector3.ZERO)
	var zr: Array = Rr.z
	var lines := []
	for s: float in [-1.0, 1.0]:
		var pts := []
		for k in 7:
			var z := lerpf(float(zr[0]), float(zr[1]), k / 6.0) + off.z
			var x := float(Rr.x) * s
			var y := Sweep.top_y(roof, x, z, 0.07)
			if is_nan(y):
				errs.append("fit_rail_roof")
				return
			pts.append(Vector3(x, y, z))
		lines.append(pts)
	var idx := (ctx.order as Array).size() + 1
	var levels := _levels(func(g: Geo, lv: int) -> void:
		g.set_part(idx, 0.0, 0)
		if lv <= 2:
			for pts: Array in lines:
				var p2 := []
				for i in pts.size():
					if i % [1, 2, 3][lv] == 0 or i == pts.size() - 1:
						p2.append(pts[i])
				Trim.rail(g, p2, lv))
	Fit.add(ctx, "roof_rails", levels, {"kind": "fixed", "parent": "roof"}, "roof_rails")
	Fit._stat(stats, "roof_rails", _tris(levels))


static func _interior(ctx: Dictionary, Fit: GDScript, I: Dictionary, errs: Array, stats: Dictionary) -> void:
	var off: Vector3 = ctx.get("off", Vector3.ZERO)
	var idx := (ctx.order as Array).size() + 1
	var r := Interior.build(I, idx, off)
	Fit.add(ctx, "interior", r.levels, {"kind": "fixed"}, "interior")
	for k: String in r.mounts:
		(ctx.mounts as Dictionary)[k] = r.mounts[k]
	ctx["interior"] = {"wheel": r.wheel, "pose": r.pose, "tris": r.tris}
	Fit._stat(stats, "interior", int(r.tris[0]))
	Fit._stat(stats, "interior_traffic", int(r.tris[1]))
	# the door cards, one a door, on its door
	var cd: Dictionary = I.get("door_cards", {})
	var ylo := float((cd.get("y", [0.36, 0.88]) as Array)[0])
	var yhi := float((cd.get("y", [0.36, 0.88]) as Array)[1])
	var inm := float(cd.get("in_m", 0.06))
	for d: String in DOORS:
		if not (ctx.parts as Dictionary).has(d):
			continue
		var side := -1.0 if d.ends_with("l") else 1.0
		var ab := BodyPack.part_aabb(ctx.parts[d])
		var ym := (ylo + yhi) * 0.5
		var a := Sweep.side_point(ctx.parts[d], ab.position.z + 0.06, yhi, side)
		var b := Sweep.side_point(ctx.parts[d], ab.end.z - 0.06, yhi, side)
		if a.is_empty() or b.is_empty():
			errs.append("fit_card:%s" % d)
			continue
		var xa := minf(absf((a.pos as Vector3).x), absf((b.pos as Vector3).x)) - inm
		var pa := Vector3(xa * side, ym, (a.pos as Vector3).z)
		var pb := Vector3(xa * side, ym, (b.pos as Vector3).z)
		var cidx := (ctx.order as Array).size() + 1
		var levels := _levels(func(g: Geo, lv: int) -> void:
			g.set_part(cidx, 0.0, 0)
			Interior.card(g, pa, pb, ylo, yhi, side, lv))
		Fit.add(ctx, "interior_" + d, levels, {"kind": "in", "parent": d}, "interior")
		Fit._stat(stats, "door_card", _tris(levels))

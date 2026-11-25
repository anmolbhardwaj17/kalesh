## The fitter of the shared part builders (P2-333 and P2-334, harness/design/VEHICLE_PLATFORM.md section 8 step 6): it
## reads a body file's `fittings` block and puts every add-on part on a panelled body (panels.gd output in pack space):
## lamp units in their recesses, the grille, the plates and the badge (this file); mirrors, handles, wipers, cladding,
## roof rails and the interior tub (fit_trim.gd). Each part gets its CUSTOM0 id (the next in the pack order), its
## mount, damage and hull, and the mounts the builders give (lamps, plates, handles, seats, wheel, eye) are collected.
## `fit(ctx)`: ctx {parts, order, body (the body file), F, R (the nose and tail face z, pack space), mounts (filled)}.
## Answers {errors, stats: {<builder>: {parts, tris}}}. No class_name: loaded by path.
extends RefCounted

const Lamp := preload("res://vehicles/platform/body/parts/lamp.gd")
const Grille := preload("res://vehicles/platform/body/parts/grille.gd")
const Plate := preload("res://vehicles/platform/body/parts/plate.gd")
const Trim := preload("res://vehicles/platform/body/parts/fit_trim.gd")
const Mule := preload("res://vehicles/platform/packs/mule_suv.gd")

const LAMP_COLOUR := {1: Color(1.0, 0.95, 0.85), 2: Color(1.0, 0.95, 0.85), 3: Color(1.0, 0.08, 0.04), 4: Color(1.0, 0.97, 0.92),
	5: Color(1.0, 0.45, 0.05), 6: Color(1.0, 0.95, 0.8)}


static func fit(ctx: Dictionary) -> Dictionary:
	var f: Dictionary = (ctx.body as Dictionary).get("fittings", {})
	var errs := []
	var stats := {}
	for l: Dictionary in f.get("lamps", []):
		_lamp(ctx, l, errs, stats)
	if f.has("grille"):
		_grille(ctx, f.grille, errs, stats)
	for p: Dictionary in f.get("plates", []):
		_plate(ctx, p, errs, stats)
	Trim.fit(ctx, f, errs, stats)
	return {"errors": errs, "stats": stats}


## A part into the pack: the next CUSTOM0 id, levels, mount, damage by kind, hull.
static func add(ctx: Dictionary, pid: String, levels: Array, mount: Dictionary, kind: String, glass := false, hull := "") -> int:
	var order: Array = ctx.order
	var idx := order.size() + 1
	var dm: Array = Mule.DAMAGE.get(kind, [0.0, "none", 9000, 1.0])
	(ctx.parts as Dictionary)[pid] = {"idx": idx, "glass": glass, "levels": levels, "mount": mount, "hull": hull, "kind": kind,
		"damage": {"dent_m": float(dm[0]), "breaks": str(dm[1]), "hold_n": float(dm[2]), "mass_kg": float(dm[3])}}
	order.append(pid)
	return idx


static func _stat(stats: Dictionary, k: String, tris: int) -> void:
	if not stats.has(k):
		stats[k] = {"parts": 0, "tris": 0, "max": 0}
	stats[k].parts = int(stats[k].parts) + 1
	stats[k].tris = int(stats[k].tris) + tris
	stats[k].max = maxi(int(stats[k].max), tris)


## The rect of a recess (an end face pocket, or a pocket of a lofted bumper) on the right side.
static func recess(body: Dictionary, id: String) -> Dictionary:
	for rc: Dictionary in (body.get("panels", {}) as Dictionary).get("recesses", []):
		if str(rc.id) == id:
			return rc
	for r: Dictionary in (body.get("panels", {}) as Dictionary).get("rects", []):
		if r.has("loft"):
			for h: Dictionary in (r.loft as Dictionary).get("holes", []):
				if str(h.id) == id:
					var out := h.duplicate()
					out["end"] = "nose" if float(r.z[0]) < 0.0 else "tail"
					out["on"] = str(r.part)
					return out
	return {}


## The face z of a part's level 0 at (x, y): the mean z of its outward facing vertices within `r` of it (the end
## face's plane, or a bumper's sloped face). NAN when none.
static func face_z(part: Dictionary, x: float, y: float, end: String, r := 0.03) -> float:
	var l0: Dictionary = part.levels[0]
	var vv: PackedVector3Array = l0.verts
	var nn: PackedVector3Array = l0.norms
	var s := 0.0
	var n := 0
	var want := -1.0 if end == "nose" else 1.0
	for i in vv.size():
		var p := vv[i]
		if absf(p.x - x) <= r and absf(p.y - y) <= r and nn[i].z * want > 0.8:
			s += p.z
			n += 1
	return s / n if n > 0 else NAN


static func _lamp(ctx: Dictionary, l: Dictionary, errs: Array, stats: Dictionary) -> void:
	var body: Dictionary = ctx.body
	var rc := recess(body, str(l.get("recess", l.id)))
	if rc.is_empty():
		errs.append("fit_no_recess:%s" % l.id)
		return
	var end := str(rc.end)
	var names: Array = l.get("names", ["%s_l" % l.id, "%s_r" % l.id])
	# a unit may take part of its recess (sub_u, across from the inner side): two units share one pocket
	var su: Array = l.get("sub_u", [0.0, 1.0])
	var parent := str(l.get("parent", rc.get("on", "")))
	for side in 2:
		var sx := -1.0 if side == 0 else 1.0
		var rx0 := float(rc.x[0])
		var rx1 := float(rc.x[1])
		var x0 := lerpf(rx0, rx1, float(su[0])) * sx
		var x1 := lerpf(rx0, rx1, float(su[1])) * sx
		var cells := []
		for c: Dictionary in l.cells:
			var cc := c.duplicate()
			if side == 0:
				var u: Array = c.get("u", [0.0, 1.0])
				cc["u"] = [1.0 - float(u[1]), 1.0 - float(u[0])]
			cells.append(cc)
		var lo := minf(x0, x1)
		var hi := maxf(x0, x1)
		var fz: float
		if rc.has("on"):
			fz = face_z(ctx.parts[str(rc.on)], (lo + hi) * 0.5, (float(rc.y[0]) + float(rc.y[1])) * 0.5, end, 0.06)
			if is_nan(fz):
				errs.append("fit_no_face:%s" % l.id)
				return
		else:
			fz = float(ctx.F) if end == "nose" else float(ctx.R)
		var pid: String = names[side]
		var order: Array = ctx.order
		var spec := {"pid": pid, "idx": order.size() + 1, "lens_idx": order.size() + 2, "x": [lo, hi], "y": rc.y,
			"depth": float(rc.depth_m), "end": end, "face_z": fz, "cells": cells, "seg": int(l.get("seg", 12)),
			# in a pocket of a sloped face (a bumper's) the walls lean with the face: the bowls keep further off them
			"wall_clear": 0.008 if rc.has("on") else 0.003}
		if l.has("shell"):
			# the swept outer shell (lamp_shell.gd) laid on the parent's skin; the pocket under it is its hole
			var shp: Dictionary = (l.shell as Dictionary).duplicate(true)
			if not shp.has("hole"):
				shp["hole"] = {"x": [rx0, rx1], "y": rc.y}
			spec["shell"] = shp
			spec["sx"] = sx
			var over: Array = [parent]
			for q: String in shp.get("skin", []):
				over.append(q.replace("{s}", "l" if side == 0 else "r"))
			spec["skin"] = skin(ctx, over, end)
		var r := Lamp.build(spec)
		var kind := "ind" if pid.begins_with("ind") else "lamp"
		add(ctx, pid, r.lamp, {"kind": "in", "parent": parent} if parent != "" else {"kind": "fixed"}, kind)
		add(ctx, "lens_" + pid, r.lens, {"kind": "in", "parent": pid}, "none", true)
		var role := 1 if cells.any(func(c: Dictionary) -> bool: return int(c.get("role", 0)) == 1) else int((cells[0] as Dictionary).get("role", 1))
		(ctx.mounts as Dictionary)[pid] = {"pos": r.mount.pos, "dir": r.mount.dir, "colour": LAMP_COLOUR.get(role, Color.WHITE),
			"depth_m": r.depth, "role": role}
		_stat(stats, str(l.id), int(r.tris.lamp))
		_stat(stats, "lens", int(r.tris.lens))


## A sampler of the skin of some parts for the lamp shells: Callable(x, y) -> the most outward point of their level 0
## along z at (x, y) (z NAN on a miss), over the outward facing triangles only. A point in a recess of that end face (12 mm round
## it) samples the nearest point outside it, so a shell bridges its pocket on the face's plane. Cached in ctx.
static func skin(ctx: Dictionary, pids: Array, end: String) -> Callable:
	var key := "_skin_%s_%s" % ["+".join(pids), end]
	if ctx.has(key):
		return ctx[key]
	var want := -1.0 if end == "nose" else 1.0
	var vv := PackedVector3Array()
	var ix := PackedInt32Array()
	for pid: String in pids:
		if not (ctx.parts as Dictionary).has(pid):
			continue
		var l0: Dictionary = ctx.parts[pid].levels[0]
		var base := vv.size()
		vv.append_array(l0.verts)
		for i: int in l0.idx:
			ix.append(base + i)
	var bins := {}
	for t in ix.size() / 3:
		var a := vv[ix[t * 3]]
		var b := vv[ix[t * 3 + 1]]
		var c := vv[ix[t * 3 + 2]]
		var n := (b - a).cross(c - a)
		if n.length_squared() < 1e-14 or absf(n.normalized().z) < 0.05:
			continue
		var lo := Vector2(minf(a.x, minf(b.x, c.x)), minf(a.y, minf(b.y, c.y)))
		var hi := Vector2(maxf(a.x, maxf(b.x, c.x)), maxf(a.y, maxf(b.y, c.y)))
		for bx in range(floori(lo.x / SKIN_BIN), floori(hi.x / SKIN_BIN) + 1):
			for by in range(floori(lo.y / SKIN_BIN), floori(hi.y / SKIN_BIN) + 1):
				var k := Vector2i(bx, by)
				if not bins.has(k):
					bins[k] = []
				(bins[k] as Array).append(t)
	var holes: Array[Rect2] = []
	for rc: Dictionary in ((ctx.body as Dictionary).get("panels", {}) as Dictionary).get("recesses", []):
		if str(rc.end) == end:
			for sx: float in [-1.0, 1.0]:
				var x0 := float(rc.x[0]) * sx
				var x1 := float(rc.x[1]) * sx
				holes.append(Rect2(minf(x0, x1), float(rc.y[0]), absf(x1 - x0), float(rc.y[1]) - float(rc.y[0])).grow(0.012))
	var f := func(x: float, y: float) -> Vector3:
		var q := Vector2(x, y)
		for h: Rect2 in holes:
			if h.has_point(q):
				var d := [q.x - h.position.x, h.end.x - q.x, q.y - h.position.y, h.end.y - q.y]
				var m := d.find(d.min())
				q = [Vector2(h.position.x - 1e-4, q.y), Vector2(h.end.x + 1e-4, q.y), Vector2(q.x, h.position.y - 1e-4), Vector2(q.x, h.end.y + 1e-4)][m]
		var k := Vector2i(floori(q.x / SKIN_BIN), floori(q.y / SKIN_BIN))
		var best := NAN
		if bins.has(k):
			var o := Vector3(q.x, q.y, 50.0 * want)
			for t: int in bins[k]:
				var hit: Variant = Geometry3D.ray_intersects_triangle(o, Vector3(0.0, 0.0, -want), vv[ix[t * 3]], vv[ix[t * 3 + 1]], vv[ix[t * 3 + 2]])
				if hit is Vector3 and (is_nan(best) or (hit as Vector3).z * want > best * want):
					best = (hit as Vector3).z
		return Vector3(q.x, q.y, best) if q == Vector2(x, y) or is_nan(best) else Vector3(x, y, best)
	ctx[key] = f
	return f


const SKIN_BIN := 0.02


static func _grille(ctx: Dictionary, gspec: Dictionary, errs: Array, stats: Dictionary) -> void:
	var rc := recess(ctx.body, str(gspec.get("recess", "grille")))
	if rc.is_empty():
		errs.append("fit_no_recess:grille")
		return
	var end := str(rc.end)
	var spec := gspec.duplicate()
	var order: Array = ctx.order
	spec["idx"] = order.size() + 1
	spec["x"] = [float(rc.x[0]), float(rc.x[1])]
	spec["y"] = rc.y
	spec["depth"] = float(rc.depth_m)
	spec["end"] = end
	spec["face_z"] = float(ctx.F) if end == "nose" else float(ctx.R)
	spec["colour"] = Color(str(gspec.get("colour", "#1e1f21")))
	var r := Grille.build(spec)
	add(ctx, str(gspec.get("id", "grille")), r.levels, {"kind": "clips", "count": 6, "parent": str(gspec.get("parent", ""))} if gspec.has("parent") else {"kind": "clips", "count": 6}, "grille", false, "lower")
	_stat(stats, "grille", int(r.tris))


## A plate or the badge on a face: flat against the part's face, tilted to its slope over the plate's height, its back
## STAND_OFF clear of the most forward point under it.
const STAND_OFF := 0.006


static func _plate(ctx: Dictionary, p: Dictionary, errs: Array, stats: Dictionary) -> void:
	var on := str(p.on)
	if not (ctx.parts as Dictionary).has(on):
		errs.append("fit_plate_on:%s" % p.id)
		return
	var part: Dictionary = ctx.parts[on]
	var end := str(p.end)
	var want := -1.0 if end == "nose" else 1.0
	var y: Array = p.y
	var x := float(p.get("x", 0.0))
	var hw := float(p.w) * 0.5
	# the face's z along the plate's top and bottom edges (the most forward point there)
	var flat := bool(p.get("flat", false))
	var ztop := (float(ctx.F) if end == "nose" else float(ctx.R)) if flat else _front_z(part, x, hw, float(y[1]), want)
	var zbot := ztop if flat else _front_z(part, x, hw, float(y[0]), want)
	if is_nan(ztop) or is_nan(zbot):
		errs.append("fit_plate_face:%s" % p.id)
		return
	var h := float(y[1]) - float(y[0])
	var t := float(p.get("thick", 0.004))
	var tilt := atan2((ztop - zbot) * want, h)
	var cz := (ztop + zbot) * 0.5 + want * (STAND_OFF + t)
	var centre := Vector3(x, (float(y[0]) + float(y[1])) * 0.5, cz)
	var dir := Vector3(0.0, -sin(tilt) * 1.0, want * cos(tilt)).normalized()
	var badge := str(p.get("kind", "plate")) == "badge"
	var order: Array = ctx.order
	var r := Plate.build({"idx": order.size() + 1, "centre": centre, "dir": dir, "size": [float(p.w), h], "thick": t, "kind": "badge" if badge else "plate"})
	add(ctx, str(p.id), r.levels, {"kind": "screws", "count": 2, "parent": on} if not badge else {"kind": "in", "parent": on}, "plate" if not badge else "none", false, "")
	(ctx.mounts as Dictionary)[str(p.id)] = {"pos": centre, "dir": dir}
	_stat(stats, "badge" if badge else "plate", int(r.tris))


## The most forward z (along want) of a part's surface at height y across x +- hw: rays along z against its level 0
## triangles at five points across.
static func _front_z(part: Dictionary, x: float, hw: float, y: float, want: float) -> float:
	var l0: Dictionary = part.levels[0]
	var vv: PackedVector3Array = l0.verts
	var ix: PackedInt32Array = l0.idx
	var best := NAN
	for k in 5:
		var o := Vector3(x + hw * (k / 2.0 - 1.0) * 0.95, y, 0.0)
		o.z = 50.0 * want
		for t in ix.size() / 3:
			var hit: Variant = Geometry3D.ray_intersects_triangle(o, Vector3(0.0, 0.0, -want), vv[ix[t * 3]], vv[ix[t * 3 + 1]], vv[ix[t * 3 + 2]])
			if hit is Vector3 and (is_nan(best) or (hit as Vector3).z * want > best * want):
				best = (hit as Vector3).z
	return best

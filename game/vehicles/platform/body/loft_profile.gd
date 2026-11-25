## The body loft's profile (P2-331, harness/design/VEHICLE_PLATFORM.md section 8 "Profile schema"): the JSON profile
## of a body read into smooth lines and per station values. Frame: metres, front -Z, origin on the ground at mid
## wheelbase on the centre line, y up (the frame of the traced Bichhoo profile, P2-339).
##   side   [z, y] or [z, y, r] polylines front to rear: top (the centre top line: bonnet, screen, roof, back screen,
##          boot deck), bottom (the lower edge), belt (where the side rolls into the glass or onto the bonnet and boot
##          deck), shoulder and swage (the upper and lower side lines; creases when named in `features`), nose and tail
##          (the end faces, top to bottom; vertical in this version, within END_TOL).
##   top    [z, half width] or [z, hw, r] polylines: sill, shoulder, roof (the roof edge).
##   front  number or [[z, value], ...] per station: lean_deg (the side above the shoulder leans in), side_lean_deg (the
##          side between swage and shoulder leans in), crown_m (the roof and deck crown), bow_m (the side bulge between
##          swage and shoulder), lip_m (the underside lip inside the sill corner).
##   radii  number or [[z, r], ...]: sill_m, belt_m, roof_edge_m, swage_m, shoulder_m (corners of the section; a
##          feature line is sharp), nose_plan_m, tail_plan_m, nose_top_m, nose_bottom_m, tail_top_m, tail_bottom_m (the
##          ends: plan corners and the corners where top and bottom meet the end faces, each reaching K_REACH r onto the
##          face; along the body too unless nose_len_m or tail_len_m gives one length for every end corner).
##   features  the side lines drawn as creases: two rows 8 mm apart ("shoulder", "swage").
## A vertex radius r in a polyline: a corner of that radius; none: as round as its legs allow (loft_curve.gd AUTO).
## Values between the keys of a per station table follow a monotone cubic (no kink along the length, no overshoot).
## `read(profile)` answers {errors, prof}: prof holds zf, zr (the end faces), the dense lines (loft_curve.gd curves over
## z) and the tables. Errors are named `loft_<what>:<field>`.
## No class_name: loaded by path.
extends RefCounted

const Curve2 := preload("res://vehicles/platform/body/loft_curve.gd")

const SIDE_LINES := ["top", "bottom", "belt", "shoulder"]
const PLAN_LINES := ["sill", "shoulder", "roof"]
const FRONT := {"lean_deg": 14.0, "side_lean_deg": 3.0, "crown_m": 0.04, "bow_m": 0.0, "lip_m": 0.1}
const RADII := {"sill_m": 0.05, "belt_m": 0.05, "roof_edge_m": 0.1, "swage_m": -1.0, "shoulder_m": -1.0,
	"nose_plan_m": 0.3, "tail_plan_m": 0.3, "nose_top_m": 0.1, "nose_bottom_m": 0.06, "tail_top_m": 0.1, "tail_bottom_m": 0.06,
	"nose_len_m": -1.0, "tail_len_m": -1.0}
const FEATURES := ["shoulder", "swage"]
## An end face may lean this much (top to bottom, metres) and still count as vertical.
const END_TOL := 0.01
## A virtual end leg (the end face direction of a line with an end corner).
const LEG := 2.0
## The swage line under the shoulder when the profile has none (metres).
const SWAGE_DROP := 0.3


static func read(profile: Variant) -> Dictionary:
	var errs: Array[String] = []
	if not (profile is Dictionary):
		return {"errors": ["loft_profile:not_an_object"], "prof": {}}
	var side: Variant = profile.get("side")
	var top: Variant = profile.get("top")
	if not (side is Dictionary):
		errs.append("loft_side:missing")
	if not (top is Dictionary):
		errs.append("loft_top:missing")
	if not errs.is_empty():
		return {"errors": errs, "prof": {}}
	var lines := {}
	for k: String in SIDE_LINES:
		lines["side_" + k] = _poly(side.get(k), "side." + k, errs)
	lines["side_swage"] = _poly(side.get("swage"), "side.swage", errs) if side.has("swage") else null
	for k: String in PLAN_LINES:
		lines["top_" + k] = _poly(top.get(k), "top." + k, errs)
	if not errs.is_empty():
		return {"errors": errs, "prof": {}}
	# the end faces: the nose and tail polylines, else the ends of the side lines
	var zf := INF
	var zr := -INF
	for k: String in lines:
		if lines[k] == null:
			continue
		var pts: PackedVector2Array = lines[k].pts
		zf = minf(zf, pts[0].x)
		zr = maxf(zr, pts[pts.size() - 1].x)
	for e: Array in [["nose", true], ["tail", false]]:
		var ev: Variant = side.get(e[0])
		if ev == null:
			continue
		var ep: Variant = _poly(ev, "side." + str(e[0]), errs)
		if ep == null:
			continue
		var lo := INF
		var hi := -INF
		for q: Vector2 in ep.pts:
			lo = minf(lo, q.x)
			hi = maxf(hi, q.x)
		if hi - lo > END_TOL:
			errs.append("loft_raked_end:side.%s leans %.3f m (vertical end faces only in this version)" % [e[0], hi - lo])
		if bool(e[1]):
			zf = (lo + hi) * 0.5
		else:
			zr = (lo + hi) * 0.5
	if not (zr - zf > 1.0):
		errs.append("loft_length:%.3f" % (zr - zf))
	var tables := {}
	var fr: Dictionary = profile.get("front", {}) if profile.get("front") is Dictionary else {}
	var ra: Dictionary = profile.get("radii", {}) if profile.get("radii") is Dictionary else {}
	for k: String in FRONT:
		tables[k] = _table(fr.get(k, FRONT[k]), "front." + k, errs)
	for k: String in RADII:
		tables[k] = _table(ra.get(k, RADII[k]), "radii." + k, errs)
	var feats: Array = profile.get("features", []) if profile.get("features") is Array else []
	for f: Variant in feats:
		if not (str(f) in FEATURES):
			errs.append("loft_feature:%s" % f)
	if not errs.is_empty():
		return {"errors": errs, "prof": {}}
	var r := func(k: String, at_front: bool) -> float:
		return value(tables[k], zf if at_front else zr)
	var nl: float = r.call("nose_len_m", true)
	var tl: float = r.call("tail_len_m", false)
	var dense := {}
	dense.top = _line(lines.side_top, zf, zr, Vector2(0.0, -1.0), r.call("nose_top_m", true), r.call("tail_top_m", false), nl, tl)
	dense.bottom = _line(lines.side_bottom, zf, zr, Vector2(0.0, 1.0), r.call("nose_bottom_m", true), r.call("tail_bottom_m", false), nl, tl)
	dense.belt = _line(lines.side_belt, zf, zr, Vector2.ZERO, 0.0, 0.0, 0.0, 0.0)
	dense.shoulder_y = _line(lines.side_shoulder, zf, zr, Vector2.ZERO, 0.0, 0.0, 0.0, 0.0)
	if lines.side_swage != null:
		dense.swage_y = _line(lines.side_swage, zf, zr, Vector2.ZERO, 0.0, 0.0, 0.0, 0.0)
	for k: String in PLAN_LINES:
		dense["w_" + k] = _line(lines["top_" + k], zf, zr, Vector2(0.0, -1.0), r.call("nose_plan_m", true), r.call("tail_plan_m", false), nl, tl)
	var prof := {"zf": zf, "zr": zr, "lines": dense, "tables": tables, "features": {"shoulder": "shoulder" in feats, "swage": "swage" in feats}}
	_sanity(prof, errs)
	return {"errors": errs, "prof": prof if errs.is_empty() else {}}


## A polyline field: {pts, radii} (z strictly forward), or null with an error.
static func _poly(v: Variant, name: String, errs: Array[String]) -> Variant:
	if not (v is Array) or (v as Array).size() < 2:
		errs.append("loft_line:%s needs two points or more" % name)
		return null
	var pts := PackedVector2Array()
	var radii := PackedFloat32Array()
	for q: Variant in v:
		if not (q is Array) or (q as Array).size() < 2:
			errs.append("loft_line:%s has a point that is not [z, v] or [z, v, r]" % name)
			return null
		var p := Vector2(float(q[0]), float(q[1]))
		if pts.size() > 0 and p.x <= pts[pts.size() - 1].x and name != "side.nose" and name != "side.tail":
			errs.append("loft_line:%s runs back at z %.3f" % [name, p.x])
			return null
		pts.append(p)
		radii.append(float(q[2]) if (q as Array).size() > 2 else Curve2.AUTO)
	return {"pts": pts, "radii": radii}


## A per station value: a number or [[z, v], ...] (z forward).
static func _table(v: Variant, name: String, errs: Array[String]) -> PackedVector2Array:
	if v is float or v is int:
		return PackedVector2Array([Vector2(0.0, float(v))])
	var out := PackedVector2Array()
	if v is Array:
		for q: Variant in v:
			if q is Array and (q as Array).size() == 2 and (out.is_empty() or float(q[0]) > out[out.size() - 1].x):
				out.append(Vector2(float(q[0]), float(q[1])))
			else:
				errs.append("loft_table:%s" % name)
				return PackedVector2Array([Vector2.ZERO])
	if out.is_empty():
		errs.append("loft_table:%s" % name)
		out.append(Vector2.ZERO)
	return out


## The value of a table at z: a monotone cubic through the keys (flat at the two end keys and where the values turn,
## the harmonic mean of the neighbouring slopes elsewhere: no kink, no overshoot, and no stop at every key as
## smootherstep makes, which bends the stripes at each key), the end value outside.
static func value(t: PackedVector2Array, z: float) -> float:
	var n := t.size()
	if n == 1 or z <= t[0].x:
		return t[0].y
	if z >= t[n - 1].x:
		return t[n - 1].y
	var k := 0
	while t[k + 1].x < z:
		k += 1
	var h := t[k + 1].x - t[k].x
	var f := (z - t[k].x) / h
	var m0 := _slope(t, k) * h
	var m1 := _slope(t, k + 1) * h
	var f2 := f * f
	var f3 := f2 * f
	return t[k].y * (2.0 * f3 - 3.0 * f2 + 1.0) + m0 * (f3 - 2.0 * f2 + f) + t[k + 1].y * (-2.0 * f3 + 3.0 * f2) + m1 * (f3 - f2)


## The slope of a table at key k (Fritsch and Carlson): 0 at the end keys and where the neighbouring secants change
## sign, their weighted harmonic mean between.
static func _slope(t: PackedVector2Array, k: int) -> float:
	if k == 0 or k == t.size() - 1:
		return 0.0
	var h0 := t[k].x - t[k - 1].x
	var h1 := t[k + 1].x - t[k].x
	var d0 := (t[k].y - t[k - 1].y) / h0
	var d1 := (t[k + 1].y - t[k].y) / h1
	if d0 * d1 <= 0.0:
		return 0.0
	var w0 := 2.0 * h1 + h0
	var w1 := h1 + 2.0 * h0
	return (w0 + w1) / (w0 / d0 + w1 / d1)


## A line over [zf, zr] as a dense curve: held flat past its own ends; with an end leg direction (into the body from
## the line, e.g. down from the top line) its ends turn onto the end faces: corners reaching K_REACH r onto the face
## (rf, rr) and lf, lr along the length.
static func _line(l: Dictionary, zf: float, zr: float, leg: Vector2, rf: float, rr: float, lf: float, lr: float) -> Dictionary:
	var pts := PackedVector2Array()
	var radii := PackedFloat32Array()
	var src: PackedVector2Array = l.pts
	var sr: PackedFloat32Array = l.radii
	for i in src.size():
		var p := src[i]
		if p.x <= zf + 1e-4 or p.x >= zr - 1e-4:
			continue
		pts.append(p)
		radii.append(sr[i])
	var y0 := _y_at(src, zf)
	var y1 := _y_at(src, zr)
	pts.insert(0, Vector2(zf, y0))
	radii.insert(0, 0.0)
	pts.append(Vector2(zr, y1))
	radii.append(0.0)
	if leg == Vector2.ZERO:
		return Curve2.curve(pts, radii, PackedVector2Array(), true)
	pts.insert(0, Vector2(zf, y0) + leg * LEG)
	radii.insert(0, 0.0)
	pts.append(Vector2(zr, y1) + leg * LEG)
	radii.append(0.0)
	var fixed := PackedVector2Array()
	fixed.resize(pts.size())
	fixed.fill(Vector2(-1.0, -1.0))
	fixed[1] = Vector2(Curve2.K_REACH * rf, lf if lf > 0.0 else Curve2.K_REACH * rf)
	fixed[pts.size() - 2] = Vector2(lr if lr > 0.0 else Curve2.K_REACH * rr, Curve2.K_REACH * rr)
	return Curve2.trim(Curve2.curve(pts, radii, fixed, true), 1, 1)


## A polyline's height at z (its end values outside it).
static func _y_at(p: PackedVector2Array, z: float) -> float:
	if z <= p[0].x:
		return p[0].y
	for k in range(1, p.size()):
		if p[k].x >= z:
			return lerpf(p[k - 1].y, p[k].y, (z - p[k - 1].x) / maxf(p[k].x - p[k - 1].x, 1e-9))
	return p[p.size() - 1].y


## The lines must nest: bottom under swage under shoulder under belt under top; sill and roof inside the shoulder.
static func _sanity(prof: Dictionary, errs: Array[String]) -> void:
	var zs := PackedFloat32Array()
	var zf: float = prof.zf
	var zr: float = prof.zr
	for i in 41:
		zs.append(lerpf(zf, zr, i / 40.0))
	var L: Dictionary = prof.lines
	var yb := Curve2.values_at(L.bottom, zs)
	var yt := Curve2.values_at(L.top, zs)
	var ybelt := Curve2.values_at(L.belt, zs)
	var ysh := Curve2.values_at(L.shoulder_y, zs)
	var wsh := Curve2.values_at(L.w_shoulder, zs)
	var ws := Curve2.values_at(L.w_sill, zs)
	for i in zs.size():
		var z := zs[i]
		if not (yb[i] < ysh[i] - 0.05 and ysh[i] < ybelt[i] - 0.03 and ybelt[i] < yt[i] - 0.02):
			errs.append("loft_nesting:heights at z %.2f (bottom %.3f, shoulder %.3f, belt %.3f, top %.3f)" % [z, yb[i], ysh[i], ybelt[i], yt[i]])
			return
		if not (ws[i] > 0.1 and ws[i] <= wsh[i] + 0.05):
			errs.append("loft_nesting:sill at z %.2f (sill %.3f, shoulder %.3f)" % [z, ws[i], wsh[i]])
			return

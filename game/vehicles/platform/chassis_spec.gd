## A chassis spec of the vehicle platform (harness/design/VEHICLE_PLATFORM.md section 2, P2-324): one JSON file per
## chassis family in game/data/vehicles/platform/chassis/<id>.json, numbers in real units (metres, kilograms, newtons,
## seconds, rpm). `load_id` reads and validates one; `validate` lists what is wrong with a parsed spec as named errors
## (`chassis_missing:<field path>`, `chassis_bad:<field path>`), empty when it is good. Pure apart from the file read,
## unit tested (game/tests/test_chassis_fit.gd). No class_name: loaded by path.
extends RefCounted

const DIR := "res://data/vehicles/platform/chassis/"
## Numbers every chassis must give (dot paths), all at or above 0.
const NUMBERS := [
	"mass.kg", "mass.centre_height_m", "mass.front_share", "mass.unsprung_corner_kg",
	"front.ride_hz", "front.damping_bump", "front.damping_rebound", "front.travel_bump_m", "front.travel_droop_m",
	"rear.ride_hz", "rear.damping_bump", "rear.damping_rebound", "rear.travel_bump_m", "rear.travel_droop_m",
	"front.anti_roll_n_per_m", "rear.anti_roll_n_per_m", "roll.deg_per_g", "roll.axis_height_m", "wheels.mass_kg",
	"steering.turning_circle_m", "steering.ackermann", "steering.rate_rad_s", "steering.return_rad_s",
	"gearbox.reverse", "gearbox.final_drive", "gearbox.efficiency", "gearbox.shift_up_rpm", "gearbox.shift_down_rpm",
	"gearbox.shift_time_s", "wheels.radius_m", "wheels.width_m",
	"brakes.stop_from_100_m", "brakes.front_share", "brakes.handbrake_share_of_rear", "drag.rolling",
]
## Numbers that must be above 0 (a zero there would divide or stop the car).
const POSITIVE := [
	"mass.kg", "front.ride_hz", "rear.ride_hz", "steering.turning_circle_m", "gearbox.final_drive", "gearbox.efficiency",
	"gearbox.shift_up_rpm", "wheels.radius_m", "wheels.width_m", "brakes.stop_from_100_m",
]
## Shares between 0 and 1.
const SHARES := ["mass.front_share", "steering.ackermann", "brakes.front_share", "brakes.handbrake_share_of_rear", "gearbox.efficiency"]
## The ranges a body may stretch the chassis to: [low, high].
const RANGES := ["fit.wheelbase_m", "fit.track_front_m", "fit.track_rear_m", "fit.ground_clearance_m", "fit.tyre_radius_m"]
const LAYOUTS := ["front", "rear", "all"]
## The numbers of an engine's own gearbox (P2-447), all above 0.
const GEARBOX_NUMBERS := ["reverse", "final_drive", "efficiency", "shift_up_rpm", "shift_down_rpm", "shift_time_s"]


## {spec, errors}: the parsed file and what is wrong with it (empty when it is good).
static func load_id(id: String, dir := DIR) -> Dictionary:
	if not id.is_valid_filename() or id == "":
		return {"spec": {}, "errors": ["chassis_bad_id:%s" % id]}
	var path := dir + id + ".json"
	if not FileAccess.file_exists(path):
		return {"spec": {}, "errors": ["chassis_not_found:%s" % path]}
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not (data is Dictionary):
		return {"spec": {}, "errors": ["chassis_not_json:%s" % path]}
	return {"spec": data, "errors": validate(data)}


## The named errors of a parsed spec, in file order; [] when it is good.
static func validate(d: Dictionary) -> Array[String]:
	var errs: Array[String] = []
	for p: String in NUMBERS:
		var v: Variant = at(d, p)
		if v == null:
			errs.append("chassis_missing:" + p)
		elif not _is_num(v) or float(v) < 0.0:
			errs.append("chassis_bad:" + p)
	for p: String in POSITIVE:
		var v: Variant = at(d, p)
		if _is_num(v) and float(v) <= 0.0:
			errs.append("chassis_bad:" + p)
	for p: String in SHARES:
		var v: Variant = at(d, p)
		if _is_num(v) and float(v) > 1.0:
			errs.append("chassis_bad:" + p)
	for p: String in RANGES:
		var v: Variant = at(d, p)
		if v == null:
			errs.append("chassis_missing:" + p)
		elif not (v is Array) or (v as Array).size() != 2 or not _is_num(v[0]) or not _is_num(v[1]) or float(v[0]) > float(v[1]):
			errs.append("chassis_bad:" + p)
	var ratios: Variant = at(d, "gearbox.ratios")
	if ratios == null:
		errs.append("chassis_missing:gearbox.ratios")
	elif not (ratios is Array) or (ratios as Array).is_empty():
		errs.append("chassis_bad:gearbox.ratios")
	else:
		var last := INF
		for r: Variant in ratios:
			if not _is_num(r) or float(r) <= 0.0 or float(r) >= last:
				errs.append("chassis_bad:gearbox.ratios")
				break
			last = float(r)
	var layout: Variant = at(d, "drive.layout")
	if layout == null:
		errs.append("chassis_missing:drive.layout")
	elif not (str(layout) in LAYOUTS):
		errs.append("chassis_bad:drive.layout")
	var eid: Variant = d.get("engine")
	var engines: Variant = d.get("engines")
	if eid == null or engines == null:
		errs.append("chassis_missing:" + ("engine" if eid == null else "engines"))
	elif not (engines is Dictionary) or not (engines as Dictionary).has(str(eid)):
		errs.append("chassis_bad:engine")
	else:
		for k: String in engines:
			errs.append_array(engine_errors(engines[k], "engines." + k))
	var r_tyre: Variant = at(d, "wheels.radius_m")
	var rg: Variant = at(d, "fit.tyre_radius_m")
	if _is_num(r_tyre) and rg is Array and (rg as Array).size() == 2 and _is_num(rg[0]) and _is_num(rg[1]):
		if float(r_tyre) < float(rg[0]) or float(r_tyre) > float(rg[1]):
			errs.append("chassis_bad:wheels.radius_m")
	return errs


## The named errors of one engine: idle under the redline, a torque curve of [rpm, N m] points with rising rpm.
static func engine_errors(e: Variant, p: String) -> Array[String]:
	var errs: Array[String] = []
	if not (e is Dictionary):
		errs.append("chassis_bad:" + p)
		return errs
	for k: String in ["idle_rpm", "redline_rpm"]:
		if not _is_num(e.get(k)):
			errs.append("chassis_missing:%s.%s" % [p, k])
	if errs.is_empty() and float(e.idle_rpm) >= float(e.redline_rpm):
		errs.append("chassis_bad:%s.redline_rpm" % p)
	# an engine's own gearbox (P2-447): the same fields as the chassis's
	if e.has("gearbox"):
		errs.append_array(gearbox_errors(e.gearbox, p + ".gearbox"))
	var curve: Variant = e.get("torque_nm")
	if not (curve is Array) or (curve as Array).size() < 2:
		errs.append("chassis_bad:%s.torque_nm" % p)
		return errs
	var last := -INF
	for pt: Variant in curve:
		if not (pt is Array) or (pt as Array).size() != 2 or not _is_num(pt[0]) or not _is_num(pt[1]) or float(pt[0]) <= last:
			errs.append("chassis_bad:%s.torque_nm" % p)
			break
		last = float(pt[0])
	return errs


## The named errors of an engine's own gearbox block (P2-447): every number of the chassis gearbox, ratios falling.
static func gearbox_errors(g: Variant, p: String) -> Array[String]:
	var errs: Array[String] = []
	if not (g is Dictionary):
		errs.append("chassis_bad:" + p)
		return errs
	for k: String in GEARBOX_NUMBERS:
		var v: Variant = g.get(k)
		if v == null:
			errs.append("chassis_missing:%s.%s" % [p, k])
		elif not _is_num(v) or float(v) <= 0.0 or (k == "efficiency" and float(v) > 1.0):
			errs.append("chassis_bad:%s.%s" % [p, k])
	var ratios: Variant = g.get("ratios")
	var last := INF
	if not (ratios is Array) or (ratios as Array).is_empty():
		errs.append("chassis_bad:%s.ratios" % p)
	else:
		for r: Variant in ratios:
			if not _is_num(r) or float(r) <= 0.0 or float(r) >= last:
				errs.append("chassis_bad:%s.ratios" % p)
				break
			last = float(r)
	return errs


## The torque of a curve of [rpm, N m] points at an rpm (linear between points, held flat past the ends).
static func torque_at(curve: Array, rpm: float) -> float:
	if rpm <= float(curve[0][0]):
		return float(curve[0][1])
	for i in range(1, curve.size()):
		var a: Array = curve[i - 1]
		var b: Array = curve[i]
		if rpm <= float(b[0]):
			return lerpf(float(a[1]), float(b[1]), (rpm - float(a[0])) / (float(b[0]) - float(a[0])))
	return float(curve[-1][1])


## The value at a dot path ("front.ride_hz"), or null.
static func at(d: Dictionary, path: String) -> Variant:
	var cur: Variant = d
	for part in path.split("."):
		if not (cur is Dictionary) or not (cur as Dictionary).has(part):
			return null
		cur = cur[part]
	return cur


static func _is_num(v: Variant) -> bool:
	return v is float or v is int

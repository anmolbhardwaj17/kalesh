## The platform cars (harness/design/VEHICLE_PLATFORM.md section 1, P2-324): a build sheet in
## game/data/vehicles/platform/cars/<id>.json names a chassis (chassis_spec.gd) and a body (body_needs.gd); `build`
## fits them (chassis_fit.gd) into the tune the vehicle steps with. `tune_at(path)` is how a vehicle loads its tune: a
## .tres path loads as before, a build sheet path is fitted (the fit report rides on the tune as the meta
## `platform_fit`). `path_of(id)` resolves a car id for --vehicle and vehicle('use'). No class_name: loaded by path.
extends RefCounted

const Tune := preload("res://vehicles/vehicle_tune.gd")
const ChassisSpec := preload("res://vehicles/platform/chassis_spec.gd")
const BodyNeeds := preload("res://vehicles/platform/body_needs.gd")
const ChassisFit := preload("res://vehicles/platform/chassis_fit.gd")

const DIR := "res://data/vehicles/platform/cars/"
## What a vehicle drives when its build sheet does not fit (the error is reported).
const FALLBACK := "res://data/vehicles/car.tres"


## The build sheet path of a platform car id, or "" when there is none.
static func path_of(id: String) -> String:
	if id == "" or not id.is_valid_filename():
		return ""
	var p := DIR + id + ".json"
	return p if FileAccess.file_exists(p) else ""


static func is_sheet(path: String) -> bool:
	return path.begins_with(DIR) and path.ends_with(".json")


## The ids of every build sheet.
static func ids() -> Array[String]:
	var out: Array[String] = []
	for f in DirAccess.get_files_at(DIR):
		if f.ends_with(".json"):
			out.append(f.get_basename())
	out.sort()
	return out


## Fits a platform car from its id or build sheet path: {ok, error, errors, tune, report} (chassis_fit.gd fit).
static func build(id_or_path: String) -> Dictionary:
	var path := id_or_path if is_sheet(id_or_path) else path_of(id_or_path)
	if path == "" or not FileAccess.file_exists(path):
		return _fail("car_not_found:%s" % id_or_path)
	var sheet: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not (sheet is Dictionary):
		return _fail("car_not_json:%s" % path)
	var ch := ChassisSpec.load_id(str(sheet.get("chassis", "")))
	if not (ch.errors as Array).is_empty():
		return _fail(ch.errors[0], ch.errors)
	var body := BodyNeeds.load_id(str(sheet.get("body", "")))
	if not (body.errors as Array).is_empty():
		return _fail(body.errors[0], body.errors)
	var s: Dictionary = (sheet as Dictionary).duplicate()
	if not s.has("id"):
		s["id"] = path.get_file().get_basename()
	var needs: Dictionary = (body.needs as Dictionary).duplicate()
	needs["id"] = str((body.body as Dictionary).get("id", sheet.get("body", "")))
	var r := ChassisFit.fit(ch.spec, needs, s)
	# the body's pack (P2-329, body_pack.gd): the vehicle's assembler builds the drawn body and its hulls from it
	if r.ok and str((body.body as Dictionary).get("pack", "")) != "":
		(r.tune as Resource).set_meta("body_pack", str(body.body.pack))
	# the body's camera hints (P2-342): the chase rigs over its own roof (game/camera/chase_camera.gd)
	if r.ok and (body.body as Dictionary).has("camera"):
		var rigs := camera_rigs(body.body.camera, float(r.report.mass.comHeightM))
		if not rigs.is_empty():
			(r.tune as Resource).set_meta("camera_rigs", rigs)
			r.report["camera"] = {"wide": [rigs.wide.x, snappedf(rigs.wide.y, 0.001), rigs.wide.z],
				"close": [rigs.close.x, snappedf(rigs.close.y, 0.001), rigs.close.z]}
	return r


## The chase rigs of a body's camera hints: {top_m (the body's highest point over the ground, roof rails included),
## over_top_m [wide, close] (the camera over that top), back_m [wide, close], ahead_m [wide, close] (the look-ahead)}.
## The chase camera measures from the vehicle origin, the centre of mass (com_height over the ground at ride), so each
## view is Vector3(back, top - com_height + over_top, ahead). Empty for a hint block that is not whole.
static func camera_rigs(hints: Dictionary, com_height: float) -> Dictionary:
	for k: String in ["top_m", "over_top_m", "back_m", "ahead_m"]:
		if not hints.has(k):
			return {}
	for k: String in ["over_top_m", "back_m", "ahead_m"]:
		if not (hints[k] is Array) or (hints[k] as Array).size() != 2:
			return {}
	var top := float(hints.top_m) - com_height
	var out := {}
	for i in 2:
		out["wide" if i == 0 else "close"] = Vector3(float(hints.back_m[i]), top + float(hints.over_top_m[i]), float(hints.ahead_m[i]))
	return out


## The tune at a path: a .tres loads, a build sheet is fitted. A sheet that does not fit is an error and the vehicle
## drives the fallback car instead.
static func tune_at(path: String) -> Tune:
	if not is_sheet(path):
		return load(path) as Tune
	var r := build(path)
	if not r.ok:
		push_error("platform car %s does not fit: %s %s" % [path, r.error, r.errors])
		return load(FALLBACK) as Tune
	return r.tune


static func _fail(err: String, details: Array = []) -> Dictionary:
	return {"ok": false, "error": err, "errors": details if not details.is_empty() else [err], "tune": null, "report": {"ok": false, "error": err}}

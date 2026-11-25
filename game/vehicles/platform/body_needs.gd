## The reader of a body's `needs` block (harness/design/VEHICLE_PLATFORM.md section 3, P2-324): what a body asks of
## the chassis under it. A body file is game/data/vehicles/platform/bodies/<id>.json with {id, name, draw, needs}.
## `read(needs)` checks one block and answers it with the optional fields filled ({needs, errors}; the errors are named
## `needs_missing:<field>` and `needs_bad:<field>`). Units: metres, kilograms, m2. Pure apart from the file read, unit
## tested (game/tests/test_chassis_fit.gd). No class_name: loaded by path.
extends RefCounted

const DIR := "res://data/vehicles/platform/bodies/"
## Numbers every needs block gives, all above 0.
const REQUIRED := [
	"wheelbase_m", "track_front_m", "track_rear_m", "sill_clearance_m", "mass_kg", "drag_area_m2", "arch_radius_m",
]
## Optional fields and their value when left out (NAN: the chassis decides; "": the chassis's default engine).
const OPTIONAL := {
	"arch_centre_up_m": NAN, "tyre_radius_m": NAN, "tyre_width_m": NAN, "engine": "", "camera_height_m": NAN,
	"camera_distance_m": NAN,
}


## {body, needs, errors}: the parsed body file and its read needs block.
static func load_id(id: String, dir := DIR) -> Dictionary:
	if not id.is_valid_filename() or id == "":
		return {"body": {}, "needs": {}, "errors": ["body_bad_id:%s" % id]}
	var path := dir + id + ".json"
	if not FileAccess.file_exists(path):
		return {"body": {}, "needs": {}, "errors": ["body_not_found:%s" % path]}
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not (data is Dictionary):
		return {"body": {}, "needs": {}, "errors": ["body_not_json:%s" % path]}
	var nb: Variant = (data as Dictionary).get("needs")
	if not (nb is Dictionary):
		return {"body": data, "needs": {}, "errors": ["needs_missing:needs"]}
	var r := read(nb)
	r["body"] = data
	return r


## {needs, errors}: a copy of the block with the optional fields filled. mass_centre is {height_m, behind_front_axle_m}
## (the body's own centre of mass over the ground at the ride position and behind the front axle); box_m is width,
## height, length.
static func read(nb: Dictionary) -> Dictionary:
	var errs: Array[String] = []
	var out := nb.duplicate(true)
	for k: String in REQUIRED:
		if not nb.has(k):
			errs.append("needs_missing:" + k)
		elif not _pos(nb[k]):
			errs.append("needs_bad:" + k)
	var mc: Variant = nb.get("mass_centre")
	if mc == null:
		errs.append("needs_missing:mass_centre")
	elif not (mc is Dictionary) or not _pos(mc.get("height_m")) or not _num(mc.get("behind_front_axle_m")):
		errs.append("needs_bad:mass_centre")
	var box: Variant = nb.get("box_m")
	if box == null:
		errs.append("needs_missing:box_m")
	elif not (box is Array) or (box as Array).size() != 3 or not (_pos(box[0]) and _pos(box[1]) and _pos(box[2])):
		errs.append("needs_bad:box_m")
	# the body's exhaust exit mount (P2-328): [right of the centre, height over the ground at ride, out past the body's
	# rear face], metres; [] when the body gives none (the chassis's exhaust side decides)
	var ex: Variant = nb.get("exhaust_exit_m")
	if ex == null:
		out["exhaust_exit_m"] = []
	elif not (ex is Array) or (ex as Array).size() != 3 or not (_num(ex[0]) and _pos(ex[1]) and _num(ex[2])):
		errs.append("needs_bad:exhaust_exit_m")
	for k: String in OPTIONAL:
		var v: Variant = nb.get(k)
		if v == null or (v is float and is_nan(v)):
			out[k] = OPTIONAL[k]
		elif (OPTIONAL[k] is String and not (v is String)) or (OPTIONAL[k] is float and not _pos(v)):
			errs.append("needs_bad:" + k)
	return {"needs": out, "errors": errs}


## The box of the needs as a Vector3 (width, height, length).
static func box(needs: Dictionary) -> Vector3:
	var b: Array = needs.box_m
	return Vector3(float(b[0]), float(b[1]), float(b[2]))


static func _num(v: Variant) -> bool:
	return v is float or v is int


static func _pos(v: Variant) -> bool:
	return _num(v) and float(v) > 0.0

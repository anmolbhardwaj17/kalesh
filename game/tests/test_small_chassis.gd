## The small car chassis (P2-447, harness/design/VEHICLE_PLATFORM.md sections 2, 3 and 5): mono_fwd (monocoque, front
## engine, front drive) and van_rwd (the engine under the front seats, rear drive) pass the chassis check; the fit
## table of the six P2-446 sheets (wheelbase, tracks, tyre radius, sill clearance against each range, with the 3
## percent spare) is printed and every number is inside its range; the car file picks the engine (and the engine its
## own gearbox); an unknown engine and a car outside the chassis range are refused with named reasons; hatch_mule and
## van_mule fit and drive the axle their chassis names.
extends RefCounted

const ChassisSpec := preload("res://vehicles/platform/chassis_spec.gd")
const BodyNeeds := preload("res://vehicles/platform/body_needs.gd")
const ChassisFit := preload("res://vehicles/platform/chassis_fit.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")

const BODIES := "res://data/vehicles/platform/bodies/"
## The six sheets and the chassis each sits on.
const SHEETS := [
	["hatch_aalu", "mono_fwd"], ["sedan_desire", "mono_fwd"], ["hatch_balloono", "mono_fwd"], ["mpv_tribe", "mono_fwd"],
	["mpv_yatriga", "mono_fwd"], ["van_ekko", "van_rwd"], ["sedan_sultan", "sedan_rwd"], ["suv_rangeela", "suv_awd"],
]
## [fit range, sheet field, sheet sub key or ""]
const ROWS := [
	["wheelbase_m", "wheelbase_m", ""], ["track_front_m", "track_front_m", ""], ["track_rear_m", "track_rear_m", ""],
	["tyre_radius_m", "tyre", "radius_m"], ["ground_clearance_m", "ground_clearance_m", ""],
]
const SPARE := 0.03

var t
var tree: SceneTree


func _spec(id: String) -> Dictionary:
	return ChassisSpec.load_id(id).spec


func _sheet(id: String) -> Dictionary:
	return JSON.parse_string(FileAccess.get_file_as_string(BODIES + id + ".json")).sheet


func test_chassis_check() -> void:
	for id: String in ["mono_fwd", "van_rwd", "sedan_rwd", "suv_awd"]:
		var ch := ChassisSpec.load_id(id)
		t.ok((ch.errors as Array).is_empty(), "%s passes the chassis check (%s)" % [id, ch.errors])
	var mono := _spec("mono_fwd")
	t.ok(str(mono.drive.layout) == "front" and str(_spec("van_rwd").drive.layout) == "rear", "mono_fwd drives the front axle, van_rwd the rear")
	t.ok(float(mono.fit.tyre_radius_m[0]) <= 0.268, "mono_fwd takes the Alto 800's 145/80 R12 (radius 0.268 m)")
	# an engine's own gearbox is checked like the chassis's
	var bad := mono.duplicate(true)
	bad.engines.k12n_88.gearbox.ratios = [3.5, 3.9]
	bad.engines.k12n_88.gearbox.erase("final_drive")
	var errs := ChassisSpec.validate(bad)
	t.ok("chassis_bad:engines.k12n_88.gearbox.ratios" in errs and "chassis_missing:engines.k12n_88.gearbox.final_drive" in errs,
		"an engine's gearbox errors are named (%s)" % [errs])


## Acceptance 1: the fit table of the six sheets, every number inside its range with 3 percent to spare.
func test_fit_table_of_the_six_sheets() -> void:
	print("  fit table (P2-447): value [range] spare low/high percent; ok when the value +-3 percent stays inside")
	for row: Array in SHEETS:
		var sh := _sheet(row[0])
		var fit: Dictionary = _spec(row[1]).fit
		var cells := []
		var all_in := true
		for r: Array in ROWS:
			var v := float(sh[r[1]].radius_m) if r[2] != "" else float(sh[r[1]].value)
			var rg: Array = fit[r[0]]
			var lo := (v - float(rg[0])) / v
			var hi := (float(rg[1]) - v) / v
			var ok := lo >= SPARE - 1e-9 and hi >= SPARE - 1e-9
			all_in = all_in and ok
			cells.append("%s %.3f [%.3f, %.3f] %.1f/%.1f %s" % [r[0].trim_suffix("_m"), v, rg[0], rg[1], lo * 100.0, hi * 100.0, "ok" if ok else "OUT"])
		print("  %-15s %-9s %s" % [row[0], row[1], " | ".join(cells)])
		t.ok(all_in, "%s fits %s with 3 percent to spare" % [row[0], row[1]])


## Acceptance 3: the car file picks the engine; an unknown engine and a car outside the range are named.
func test_car_file_picks_the_engine() -> void:
	var mono := _spec("mono_fwd")
	var needs: Dictionary = BodyNeeds.load_id("mule_hatch").needs
	var base := ChassisFit.fit(mono, needs, {"id": "x"})
	t.ok(base.ok and str(base.report.engine) == "k12n_88", "no engine named: the chassis's default (%s)" % base.report.get("engine"))
	var picked := ChassisFit.fit(mono, needs, {"id": "x", "engine": "k15c_103"})
	t.ok(picked.ok and str(picked.report.engine) == "k15c_103", "the car file's engine k15c_103 is fitted (%s)" % picked.report.get("engine"))
	if picked.ok:
		t.near(float(picked.tune.drivetrain.final_drive), 4.353, 1e-6, "with its own gearbox (final drive 4.353)")
		t.ok(picked.tune.drivetrain.ratios == [3.909, 2.043, 1.407, 1.065, 0.769], "and its own ratios")
		t.near(float(picked.report.engineFit.peakPowerKw), 75.8, 0.6, "peak power from its curve (%s kW)" % picked.report.engineFit.peakPowerKw)
	var nb := needs.duplicate()
	nb.engine = "k12n_eeco"
	var over := ChassisFit.fit(mono, nb, {"id": "x", "engine": "f8d_48"})
	t.ok(over.ok and str(over.report.engine) == "f8d_48", "the car file wins over the body's engine")
	var unknown := ChassisFit.fit(mono, needs, {"id": "x", "engine": "v8_nope"})
	t.ok(unknown.error == "fit_engine_unknown" and "v8_nope" in str(unknown.errors), "an unknown engine is refused by name (%s)" % [unknown.errors])
	var long := needs.duplicate()
	long.wheelbase_m = 2.95
	var r := ChassisFit.fit(mono, long, {"id": "x"})
	t.ok(r.error == "fit_wheelbase_out_of_range" and "2.950" in str(r.errors), "a 2.95 m wheelbase is refused (%s)" % [r.errors])
	var wide := needs.duplicate()
	wide.track_front_m = 1.70
	t.ok(ChassisFit.fit(mono, wide).error == "fit_track_front_out_of_range", "a 1.70 m front track is refused")
	var big := needs.duplicate()
	big.tyre_radius_m = 0.37
	t.ok(ChassisFit.fit(mono, big).error == "fit_tyre_radius_out_of_range", "an SUV tyre is refused")
	var suv: Dictionary = BodyNeeds.load_id("mule_suv").needs
	t.ok(ChassisFit.fit(_spec("van_rwd"), suv).error == "fit_wheelbase_out_of_range", "the SUV mule does not fit the van chassis")


## The two mules fit and drive the axle their chassis names; the ladder_suv mule keeps its engine and box.
func test_mules_fit() -> void:
	for row: Array in [["hatch_mule", "front", "k12n_88", 1030.0], ["van_mule", "rear", "k12n_eeco", 1045.0]]:
		var b := PlatformCars.build(row[0])
		t.ok(b.ok, "%s fits (%s %s)" % [row[0], b.error, b.errors])
		if not b.ok:
			continue
		t.ok(str(b.report.engine) == row[2], "%s drives engine %s" % [row[0], b.report.engine])
		t.near(float(b.tune.mass), row[3], 0.5, "%s weighs %.0f kg" % [row[0], b.tune.mass])
		var front := 0
		var rear := 0
		for w: Array in b.tune.wheels:
			if w[4]:
				if float(w[2]) < 0.0:
					front += 1
				else:
					rear += 1
		var want := [2, 0] if row[1] == "front" else [0, 2]
		t.ok(front == want[0] and rear == want[1], "%s drives the %s wheels (front %d, rear %d)" % [row[0], row[1], front, rear])
		t.near(float(b.tune.drivetrain.front_share), 1.0 if row[1] == "front" else 0.0, 0.0, "%s front share" % row[0])
		print("  %s: %.0f kg, front share %.3f, top %s km/h, engine %s, gears %s" % [row[0], b.tune.mass, b.report.mass.frontShare,
			b.report.drivetrain.topSpeedKmh, b.report.engine, b.tune.drivetrain.ratios])
	var suv := PlatformCars.build("suv_mule")
	t.ok(suv.ok and str(suv.report.engine) == "d22_130" and not suv.report.gearboxOwn, "suv_mule keeps d22_130 and the chassis gearbox")
	if suv.ok:
		t.near(float(suv.tune.drivetrain.final_drive), 3.91, 0.0, "ladder_suv final drive unchanged")

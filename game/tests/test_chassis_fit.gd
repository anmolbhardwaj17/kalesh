## The vehicle platform's fit (P2-324, harness/design/VEHICLE_PLATFORM.md sections 2 and 3): the ladder_suv chassis
## spec and the mule_suv needs block load and validate; the fit puts the hardpoints at the body's numbers and works out
## mass, centre of mass, axle shares, spring rates and the steering lock; a body swap moves the hardpoints and keeps
## the ride, raises the brake force with the mass; a wheelbase outside the chassis range fails with a named error; the
## suv_mule build sheet resolves as a car id and fits into a tune the vehicle can step.
extends RefCounted

const Tune := preload("res://vehicles/vehicle_tune.gd")
const ChassisSpec := preload("res://vehicles/platform/chassis_spec.gd")
const BodyNeeds := preload("res://vehicles/platform/body_needs.gd")
const ChassisFit := preload("res://vehicles/platform/chassis_fit.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const SpawnPins := preload("res://world/spawn_pins.gd")

var t
var tree: SceneTree


func _chassis() -> Dictionary:
	return ChassisSpec.load_id("ladder_suv").spec


func _mule() -> Dictionary:
	return BodyNeeds.load_id("mule_suv").needs


func test_spec_and_needs_load_and_validate() -> void:
	var ch := ChassisSpec.load_id("ladder_suv")
	t.ok((ch.errors as Array).is_empty(), "ladder_suv validates (%s)" % [ch.errors])
	t.near(float(ch.spec.mass.kg), 1050.0, 0.0, "chassis mass 1,050 kg")
	t.ok(ch.spec.gearbox.ratios.size() == 6, "six forward ratios")
	var b := BodyNeeds.load_id("mule_suv")
	t.ok((b.errors as Array).is_empty(), "mule_suv needs read (%s)" % [b.errors])
	t.ok(is_nan(float(b.needs.arch_centre_up_m)) and str(b.needs.engine) == "", "left out fields filled (arch centre NAN, engine the chassis's)")
	var bad := (ch.spec as Dictionary).duplicate(true)
	bad.mass.erase("kg")
	bad.gearbox.ratios = [4.1, 4.5]
	var errs := ChassisSpec.validate(bad)
	t.ok("chassis_missing:mass.kg" in errs, "a missing field is a named error (%s)" % [errs])
	t.ok("chassis_bad:gearbox.ratios" in errs, "ratios must fall gear by gear")
	var nb := _mule()
	nb.erase("wheelbase_m")
	nb.box_m = [1.8, 1.2]
	var ne: Array = BodyNeeds.read(nb).errors
	t.ok("needs_missing:wheelbase_m" in ne and "needs_bad:box_m" in ne, "needs errors are named (%s)" % [ne])
	t.near(ChassisSpec.torque_at(ch.spec.engines.d22_130.torque_nm, 2000.0), 300.0, 0.001, "torque curve: 300 N m on the plateau")
	t.near(ChassisSpec.torque_at(ch.spec.engines.d22_130.torque_nm, 1000.0), 215.0, 0.001, "torque curve: linear between points")


## Acceptance 1: ladder_suv with mule_suv.
func test_fit_ladder_suv_with_mule() -> void:
	var r := ChassisFit.fit(_chassis(), _mule(), {"id": "suv_mule"})
	t.ok(r.ok, "the mule fits (%s %s)" % [r.error, r.errors])
	if not r.ok:
		return
	var rep: Dictionary = r.report
	var tune: Tune = r.tune
	var hp: Dictionary = rep.hardpoints
	t.near(float(hp.wheelbaseM), 2.680, 0.001, "wheelbase 2.680 m")
	t.near(tune.wheelbase(), 2.680, 0.001, "the tune's wheels are 2.680 m apart")
	var w: Array = tune.wheels
	t.near(float(w[1][0]) - float(w[0][0]), 1.450, 0.001, "front track 1.450 m")
	t.near(float(w[3][0]) - float(w[2][0]), 1.450, 0.001, "rear track 1.450 m")
	t.ok(float(w[0][2]) < 0.0 and float(w[2][2]) > 0.0 and w[0][3] and not w[2][3] and w[2][4] and not w[0][4], "front at -Z steers, rear at +Z drives")
	t.near(float(rep.mass.totalKg), 1870.0, 1.0, "total mass 1,870 kg")
	t.near(tune.mass, 1870.0, 1.0, "the tune's mass")
	var com := float(rep.mass.comHeightM)
	t.ok(com >= 0.66 and com <= 0.72, "centre of mass %.3f m up (0.66 to 0.72)" % com)
	var fs := float(rep.mass.frontShare)
	t.ok(fs >= 0.52 and fs <= 0.56, "front axle share %.3f (0.52 to 0.56)" % fs)
	var kf := float(rep.springs.front.rateNPerM)
	var kr := float(rep.springs.rear.rateNPerM)
	t.ok(kf >= 27000.0 and kf <= 29500.0, "front spring %.0f N/m (27 to 29.5 kN/m)" % kf)
	t.ok(kr >= 31000.0 and kr <= 34000.0, "rear spring %.0f N/m (31 to 34 kN/m)" % kr)
	var lock := float(rep.steering.lockOuterRad)
	# the outer front tyre's centre runs on the circle less half a tyre width: asin(wheelbase / that radius)
	var circle := float(_chassis().steering.turning_circle_m)
	var want := asin(2.680 / (circle * 0.5 - float(rep.ride.tyreWidthM) * 0.5))
	t.near(lock, want, 0.001, "outer wheel lock %.4f rad from the %.1f m circle (want %.4f)" % [lock, circle, want])
	t.ok(float(rep.steering.lockInnerRad) > lock, "the inner wheel turns more (Ackermann)")
	# the old single spring numbers stay in the tune for the report; the body level and on its sill at rest
	t.near(tune.stiffness * tune.mass, (kf + kr) * 0.5, 2.0, "one stiffness from the mean rate")
	t.near(tune.ride_height(), com, 0.0005, "the tune's ride height is the centre of mass height")
	t.near(tune.box_y - tune.box_half.y + tune.ride_height(), 0.200, 0.0005, "the box bottom sits on the 0.200 m sill clearance")
	for i in 4:
		# P2-325 preloaded springs: at rest each wheel sits at its ride position, `rest` under its hardpoint (no sag)
		t.near(float(w[i][1]) - tune.rest + tune.ride_height(), tune.radius, 0.0005, "wheel %d centre at the tyre radius at rest" % i)
		t.ok(float(tune.travel_up[i]) > 0.0 and float(tune.travel_down[i]) > 0.0, "wheel %d has bump and droop travel from its ride position" % i)
	t.ok(float(tune.travel_up[0]) >= 0.10 - 1e-6 and float(tune.travel_up[2]) >= 0.11 - 1e-6, "the spec's bump travel from the ride position")
	t.ok(tune.rest > float(tune.travel_up[2]), "the hardpoint sits above the wheel at full bump")
	t.ok(tune.shift_at <= 1.0 - tune.fade_share + 1e-6, "shifts before the fade starts")
	t.ok(tune.gears.size() == 6 and tune.gear_force.size() == 6, "a gear table of six from the ratios")
	t.near(float(tune.gear_force[1]), 2.25 / 4.10, 0.0001, "second gear's force share is its ratio over first's")
	t.ok(float(tune.gears[0]) > 38.0 and float(tune.gears[0]) < 44.0, "first gear's redline speed %.1f km/h" % tune.gears[0])
	t.ok(tune.body == "box" and tune.body_lift == 0.0 and tune.model == "", "the plain box body, on its sill")
	t.ok((rep.arch.front.bumpCutM as float) == 0.0, "the tyre clears the arch at full bump (no cut)")
	t.ok(tune.get_meta("platform_fit", {}).get("car", "") == "suv_mule", "the report rides on the tune")


## Acceptance 2: the same chassis under a second needs block, and a wheelbase out of range.
func test_swap_body_moves_hardpoints_and_keeps_ride() -> void:
	var a := ChassisFit.fit(_chassis(), _mule())
	var nb := _mule()
	nb.wheelbase_m = 2.750
	nb.track_front_m = 1.520
	nb.track_rear_m = 1.520
	nb.mass_kg = 970
	var b := ChassisFit.fit(_chassis(), nb)
	t.ok(a.ok and b.ok, "both fit")
	if not (a.ok and b.ok):
		return
	var tb: Tune = b.tune
	var w: Array = tb.wheels
	t.near(tb.wheelbase(), 2.750, 0.001, "the hardpoints move to the 2.750 m wheelbase")
	t.near(float(w[1][0]) - float(w[0][0]), 1.520, 0.001, "front track 1.520 m")
	t.near(float(w[3][0]) - float(w[2][0]), 1.520, 0.001, "rear track 1.520 m")
	t.near(float(b.report.mass.totalKg), 2020.0, 1.0, "the heavier body: 2,020 kg")
	for axle: String in ["front", "rear"]:
		var fa := float(a.report.springs[axle].rideHz)
		var fb := float(b.report.springs[axle].rideHz)
		t.ok(absf(fb / fa - 1.0) <= 0.03, "%s ride frequency %.4f Hz against %.4f Hz (within 3 percent)" % [axle, fb, fa])
		var ta := float(a.report.springs[axle].tuneRideHz)
		var tbz := float(b.report.springs[axle].tuneRideHz)
		t.ok(absf(tbz / ta - 1.0) <= 0.03, "%s ride on the stepped tune %.4f Hz against %.4f Hz (within 3 percent)" % [axle, tbz, ta])
	t.ok(float(b.report.springs.front.rateNPerM) > float(a.report.springs.front.rateNPerM), "the springs stiffen with the mass")
	var force_ratio := float(b.report.brakes.forceN) / float(a.report.brakes.forceN)
	var mass_ratio := float(b.report.mass.totalKg) / float(a.report.mass.totalKg)
	t.ok(force_ratio > 1.0 and absf(force_ratio / mass_ratio - 1.0) <= 0.02, "brake force rises with the mass (x%.4f against x%.4f)" % [force_ratio, mass_ratio])
	t.ok(tb.brake > (a.tune as Tune).brake, "the brake cap per wheel rises too")
	var nc := _mule()
	nc.wheelbase_m = 3.10
	var c := ChassisFit.fit(_chassis(), nc)
	t.ok(not c.ok and c.error == "fit_wheelbase_out_of_range", "a 3.10 m wheelbase fails with fit_wheelbase_out_of_range (%s)" % c.error)
	t.ok(c.tune == null, "and gives no tune")
	var nd := _mule()
	nd.track_rear_m = 1.70
	t.ok(ChassisFit.fit(_chassis(), nd).error == "fit_track_rear_out_of_range", "a rear track out of range is named")
	var ne := _mule()
	ne.sill_clearance_m = 0.10
	t.ok(ChassisFit.fit(_chassis(), ne).error == "fit_clearance_out_of_range", "a sill clearance out of range is named")
	var nf := _mule()
	nf.engine = "v8_nope"
	t.ok(ChassisFit.fit(_chassis(), nf).error == "fit_engine_unknown", "an engine the chassis does not list is named")


## A body whose arch sits low cuts the bump travel and says so (25 mm spare at full bump).
func test_arch_cuts_bump_travel() -> void:
	var nb := _mule()
	nb.arch_centre_up_m = 0.04
	# the cut itself, on an axle with no wheelhouse behind the lip (P2-563 gave ladder_suv wheelhouse_m)
	var ch := _chassis().duplicate(true)
	(ch.front as Dictionary).erase("wheelhouse_m")
	var with_house := ChassisFit.fit(_chassis(), nb)
	t.ok(with_house.ok and float(with_house.report.arch.front.bumpCutM) == 0.0, "a 0.10 m wheelhouse keeps the bump travel (P2-563)")
	var r := ChassisFit.fit(ch, nb)
	t.ok(r.ok, "fits with a cut")
	var cut := float(r.report.arch.front.bumpCutM)
	# spare = 0.42 - (0.369 + 0.10 - 0.04) = -0.009: cut 0.034 m
	t.near(cut, 0.034, 0.0005, "front bump cut %.4f m" % cut)
	t.near(float(r.report.arch.front.spareAtBumpM), 0.025, 0.0005, "25 mm left at full bump")
	t.ok((r.report.notes as Array).size() >= 1, "the cut is in the notes")


## The build sheet: a car id for --vehicle and vehicle('use'), fitted into a tune.
func test_suv_mule_sheet_resolves() -> void:
	var p := PlatformCars.path_of("suv_mule")
	t.ok(p == "res://data/vehicles/platform/cars/suv_mule.json", "suv_mule resolves to its build sheet")
	t.ok(PlatformCars.path_of("nope") == "" and PlatformCars.path_of("../x") == "", "unknown or bad ids resolve to nothing")
	t.ok("suv_mule" in PlatformCars.ids(), "listed among the platform cars")
	t.ok(SpawnPins.vehicle_tune("suv_mule") == p, "--vehicle=suv_mule resolves through SpawnPins")
	t.ok(SpawnPins.vehicle_tune("car") == "res://data/vehicles/car.tres", "--vehicle=car still the car tune")
	var tune := PlatformCars.tune_at(p)
	t.ok(tune != null and tune.id == "suv_mule", "tune_at fits the sheet (id %s)" % (tune.id if tune != null else "none"))
	t.near(tune.mass, 1870.0, 1.0, "the fitted car weighs 1,870 kg")
	t.ok(tune.paint.is_equal_approx(Color.html("#5d6166")), "the sheet's paint")
	var car := PlatformCars.tune_at("res://data/vehicles/car.tres")
	t.ok(car != null and car.id == "car", "a .tres path still loads as before")

## The build sheet's mod hooks (P2-343, harness/design/VEHICLE_PLATFORM.md section 12; build_sheet.gd): a sheet round
## trips through JSON and the save dictionary; six refusals carry their named reasons; the fit reads the sheet after the
## body (ride height, springs, engine stage, the bull bar's mass) and the three Bichhoo presets fit and say what changed.
extends RefCounted

const BuildSheet := preload("res://vehicles/platform/build_sheet.gd")
const BodyNeeds := preload("res://vehicles/platform/body_needs.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")

var t
var tree: SceneTree


func _ctx() -> Dictionary:
	var b := BodyNeeds.load_id("suv_bichhoo")
	var n: Dictionary = (b.needs as Dictionary).duplicate()
	n["mods"] = b.body.mods
	return BuildSheet.ctx_of(n)


func _full() -> Dictionary:
	return BuildSheet.read({"paint": {"main": "#1b1c1e", "second": "#151617", "finish": "matt", "glass_tint": 0.6},
		"rims": {"design": "steel_8", "colour": "#43464b", "size_in": 18}, "tyres": {"profile": 60, "width_mm": 255},
		"parts": {"bumper_f": "bull_bar"}, "ride_height_mm": 50, "springs": "firm", "engine_stage": 2,
		"exhaust": {"tip": "wide"}, "plate": "DL 3C BH 4040"})


func test_round_trips() -> void:
	var s := _full()
	t.ok(BuildSheet.validate(s, _ctx()).is_empty(), "the full sheet builds (%s)" % [BuildSheet.validate(s, _ctx())])
	var j := BuildSheet.to_json(s)
	var back := BuildSheet.from_json(j)
	t.ok(BuildSheet.same(s, back), "a sheet round trips through JSON")
	t.ok(typeof(back.ride_height_mm) == TYPE_INT and typeof(back.engine_stage) == TYPE_INT, "whole numbers come back as integers")
	var sv := BuildSheet.to_save(s)
	t.ok(sv.v == BuildSheet.SAVE_V and sv.rh == 50 and sv.es == 2 and sv.pt.bumper_f == "bull_bar", "the save dictionary holds the sheet in short keys")
	var sback := BuildSheet.from_save(JSON.parse_string(JSON.stringify(sv)))
	t.ok(BuildSheet.same(s, sback), "a sheet round trips through the save dictionary (also after the save's own JSON)")
	t.ok(BuildSheet.same(BuildSheet.from_save(BuildSheet.to_save({})), BuildSheet.defaults()), "an empty sheet saves and loads as stock")


func _refuses(change: Dictionary, name: String) -> void:
	var s := _full()
	for k: String in change:
		if s.get(k) is Dictionary and change[k] is Dictionary:
			for kk: String in change[k]:
				s[k][kk] = change[k][kk]
		else:
			s[k] = change[k]
	var e := BuildSheet.validate(BuildSheet.read(s), _ctx())
	t.ok(e.size() >= 1 and e.any(func(x: String) -> bool: return x.begins_with(name + ":")), "%s refused as %s (%s)" % [change, name, e])


func test_six_refusals() -> void:
	_refuses({"ride_height_mm": 80}, "sheet_ride_height_out_of_range")
	_refuses({"engine_stage": 4}, "sheet_engine_stage_out_of_range")
	_refuses({"ride_height_mm": 0, "rims": {"size_in": 20}, "tyres": {"profile": 70, "width_mm": 285}}, "sheet_tyre_too_big_for_arch")
	_refuses({"parts": {"bumper_f": "sport_lip"}}, "sheet_part_variant_unknown")
	_refuses({"rims": {"design": "chrome_spinner"}}, "sheet_rim_unknown")
	_refuses({"paint": {"main": "shiny"}}, "sheet_paint_not_colour")
	_refuses({"paint": {"second": 12}}, "sheet_paint_not_colour")
	# and the edges stay open: 60 mm either way on a tyre that fits, stage 3
	var s := _full()
	s.ride_height_mm = 60
	s.engine_stage = 3
	t.ok(BuildSheet.validate(s, _ctx()).is_empty(), "plus 60 mm and stage 3 build")


func test_fit_reads_the_sheet() -> void:
	var st := PlatformCars.build("suv_bichhoo")
	var li := PlatformCars.build("suv_bichhoo_lifted")
	var lo := PlatformCars.build("suv_bichhoo_lowered")
	var sk := PlatformCars.build("suv_bichhoo_stock")
	t.ok(st.ok and li.ok and lo.ok and sk.ok, "the three presets fit (%s %s %s)" % [li.error, lo.error, sk.error])
	if not (li.ok and lo.ok and sk.ok):
		return
	var sill0 := float(st.report.ride.sillClearanceM)
	t.near(float(sk.report.ride.sillClearanceM), sill0, 1e-6, "stock keeps the pack's sill")
	t.near(float(li.report.ride.sillClearanceM), sill0 + 0.05, 1e-6, "lifted sill plus 50 mm")
	t.near(float(lo.report.ride.sillClearanceM), sill0 - 0.05, 1e-6, "lowered sill minus 50 mm")
	t.near(float(sk.report.mass.totalKg), float(st.report.mass.totalKg), 1e-6, "stock mass unchanged")
	t.near(float(li.report.mass.totalKg), float(st.report.mass.totalKg) + 28.0, 1e-6, "the bull bar adds 28 kg")
	t.ok(float(li.report.mass.frontShare) > float(st.report.mass.frontShare), "the bull bar moves weight to the front")
	t.ok(float(li.report.axles.front.wheelRateNPerM) < float(st.report.axles.front.wheelRateNPerM), "soft springs: lower rates")
	t.ok(float(lo.report.axles.front.wheelRateNPerM) > float(st.report.axles.front.wheelRateNPerM), "firm springs: higher rates")
	t.near(float(lo.report.engineFit.meanTorqueNm), float(st.report.engineFit.meanTorqueNm) * 1.12, 0.2, "stage 1: torque times 1.12")
	var ch: Dictionary = li.report.build.changed
	for k: String in ["massKg", "sillClearanceM", "wheelRateFrontNPerM", "rim"]:
		t.ok(ch.has(k), "the lifted fit report lists %s changed (%s)" % [k, ch.keys()])
	t.ok((lo.report.build.changed as Dictionary).has("meanTorqueNm"), "the lowered fit report lists the torque changed")
	t.ok(sk.report.build.changed.is_empty(), "the stock preset changes nothing (%s)" % [sk.report.build.changed])
	t.ok(str(li.report.rig.rim) == "steel_8" and li.report.rig.ownWheels == false and float(li.report.rig.rimIn) == 18.0, "steel rims are the code wheel at 18 in")
	# stage 2 on the stock car: torque 1.25, louder by 3.5 dB
	var s2 := {"id": "s2", "chassis": "ladder_suv", "body": "suv_bichhoo", "build": {"engine_stage": 2}}
	var b := BodyNeeds.load_id("suv_bichhoo")
	var n: Dictionary = (b.needs as Dictionary).duplicate()
	n["mods"] = b.body.mods
	var f2: Dictionary = (load("res://vehicles/platform/chassis_fit.gd") as GDScript).call("fit", load("res://vehicles/platform/chassis_spec.gd").call("load_id", "ladder_suv").spec, n, s2)
	t.ok(f2.ok and float(f2.report.build.exhaustDb) == 3.5, "stage 2 is 3.5 dB louder")
	t.near(float(f2.report.engineFit.meanTorqueNm), float(st.report.engineFit.meanTorqueNm) * 1.25, 0.2, "stage 2: torque times 1.25")
	# a refused sheet fails the fit with its name
	s2.build = {"ride_height_mm": 80}
	var bad: Dictionary = (load("res://vehicles/platform/chassis_fit.gd") as GDScript).call("fit", load("res://vehicles/platform/chassis_spec.gd").call("load_id", "ladder_suv").spec, n, s2)
	t.ok(not bad.ok and str(bad.error) == "sheet_ride_height_out_of_range", "a refused sheet fails the fit by name (%s)" % bad.error)

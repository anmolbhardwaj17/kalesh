## The Bichhoo's drive feel data (P2-342, harness/design/VEHICLE_PLATFORM.md sections 2, 3 and 13): the build sheet fits
## at the dimension sheet's 2,000 kg kerb mass; the body's camera hints become the chase rigs over its 1.857 m roof
## rails (platform_cars.gd camera_rigs) and ride on the tune; a hint block that is not whole gives no rigs; the fit's
## computed top speed sits in GAME.md's SUV row (150 to 170 km/h).
extends RefCounted

const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const BodyNeeds := preload("res://vehicles/platform/body_needs.gd")

var t
var tree: SceneTree


func test_bichhoo_mass_is_the_sheet_kerb_mass() -> void:
	var r := PlatformCars.build("suv_bichhoo")
	t.ok(r.ok, "suv_bichhoo fits (%s)" % [r.error])
	var body: Dictionary = BodyNeeds.load_id("suv_bichhoo").body
	var kerb := float(body.sheet.kerb_mass_kg.value)
	t.near(kerb, 2000.0, 0.0, "the dimension sheet's kerb mass is 2,000 kg")
	t.near(float(r.report.mass.totalKg), kerb, 1.0, "chassis 1,050 kg plus the body's 950 kg is the kerb mass")
	t.near(float((r.tune as Resource).get("mass")), kerb, 1.0, "the tune steps with the kerb mass")


func test_camera_rigs_from_hints() -> void:
	var hints := {"top_m": 1.857, "over_top_m": [1.4, 1.0], "back_m": [6.9, 4.8], "ahead_m": [4.4, 3.4]}
	var rigs := PlatformCars.camera_rigs(hints, 0.70)
	t.ok(rigs.has("wide") and rigs.has("close"), "two views")
	t.near((rigs.wide as Vector3).x, 6.9, 1e-6, "wide back 6.9 m")
	t.near((rigs.wide as Vector3).y, 1.857 - 0.70 + 1.4, 1e-6, "wide up: the roof rails over the centre of mass plus 1.4 m")
	t.near((rigs.close as Vector3).y, 1.857 - 0.70 + 1.0, 1e-6, "close up: plus 1.0 m")
	t.near((rigs.close as Vector3).z, 3.4, 1e-6, "close look-ahead 3.4 m")
	t.ok(PlatformCars.camera_rigs({"top_m": 1.8, "over_top_m": [1.4], "back_m": [6.9, 4.8], "ahead_m": [4.4, 3.4]}, 0.7).is_empty(), "a hint of one view is no rig")
	t.ok(PlatformCars.camera_rigs({"over_top_m": [1.4, 1.0], "back_m": [6.9, 4.8], "ahead_m": [4.4, 3.4]}, 0.7).is_empty(), "no top, no rig")


func test_bichhoo_tune_carries_its_rigs() -> void:
	var r := PlatformCars.build("suv_bichhoo")
	var tune: Resource = r.tune
	t.ok(tune.has_meta("camera_rigs"), "the tune carries the body's chase rigs")
	var rigs: Dictionary = tune.get_meta("camera_rigs")
	var com := float(r.report.mass.comHeightM)
	t.near((rigs.wide as Vector3).y + com, 1.857 + 0.8, 1e-4, "the far camera sits 0.8 m over the roof rails (P2-543, was 1.4)")
	t.ok((rigs.wide as Vector3).y >= 1.9, "no lower than the ordinary car's far chase (1.9 m over the vehicle origin)")
	# the mule body has no hints: the chase camera keeps its own rigs
	t.ok(not (PlatformCars.build("suv_mule").tune as Resource).has_meta("camera_rigs"), "a body without hints carries none")


func test_bichhoo_computed_top_speed_in_the_suv_row() -> void:
	var r := PlatformCars.build("suv_bichhoo")
	var top := float((r.report.get("drivetrain", {}) as Dictionary).get("topSpeedKmh", 0.0))
	t.ok(top >= 150.0 and top <= 170.0, "computed top speed %.1f km/h (150 to 170, GAME.md SUV row)" % top)

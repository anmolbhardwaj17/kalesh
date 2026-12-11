## The front seats of physics cars (P2-1150): the pure logic of game/vehicles/car_seats.gd (the seat table's check,
## the estimate from a car's size, which look a body is, the clip a seat plays, the drift measure) and its data
## (game/data/vehicles/car_seats.json: the two mission cars' models are there and sound).
extends RefCounted

const Seats := preload("res://vehicles/car_seats.gd")
const Leads := preload("res://characters/leads.gd")

var t


func test_the_seat_table_is_sound_and_has_the_mission_cars() -> void:
	var d := Seats.data()
	var bad := Seats.validate(d)
	t.ok(bad.is_empty(), "car_seats.json is sound (%s)" % [bad])
	var models: Dictionary = d.get("models", {})
	for id in ["model_veh_ertiga", "model_veh_innova"]:
		t.ok(models.has(id), "%s (the chaser's car, the patrol car) has a seat row" % id)
	# the tunes the mission cars use name those models
	for pair in [["res://data/vehicles/car.tres", "model_veh_ertiga"], ["res://data/vehicles/patrol_car.tres", "model_veh_innova"]]:
		var tune: Resource = load(pair[0])
		t.ok(str(tune.get("model")) == pair[1], "%s draws %s (%s)" % [pair[0], pair[1], tune.get("model")])


func test_a_bad_seat_table_is_refused() -> void:
	t.ok(not Seats.validate({}).is_empty(), "no models is refused")
	var left_driver := {"models": {"x": {"driver": [-0.4, 0.7, 0.0], "front": [0.4, 0.7, 0.0]}}}
	var bad := Seats.validate(left_driver)
	t.ok(bad.size() >= 2, "a driver on the left (and a passenger on the right) is refused (%s)" % [bad])
	var apart := {"models": {"x": {"driver": [0.4, 0.7, 0.0], "front": [-0.4, 0.9, 0.5]}}}
	t.ok(Seats.validate(apart).size() == 1, "front seats at two heights and places are refused")
	var short := {"models": {"x": {"driver": [0.4, 0.7], "front": [-0.4, 0.7, 0.0]}}}
	t.ok(Seats.validate(short).size() == 1, "a seat without three numbers is refused")
	var roof := {"models": {"x": {"driver": [0.4, 1.6, 0.0], "front": [-0.4, 1.6, 0.0]}}}
	t.ok(Seats.validate(roof).size() == 2, "hips on the roof are refused")


func test_the_estimate_puts_the_driver_on_the_right_under_the_roof() -> void:
	var d := Seats.estimate("driver", -1.4, 1.3, 0.95, 1.65)
	var f := Seats.estimate("front", -1.4, 1.3, 0.95, 1.65)
	t.ok(d.x > 0.3 and f.x < -0.3 and is_equal_approx(d.x, -f.x), "driver right, passenger left, mirrored (%s, %s)" % [d, f])
	t.ok(absf(d.z - (-0.05)) < 1e-4, "half way along the wheelbase (%s)" % d.z)
	t.ok(absf(d.y - 0.7) < 1e-4, "0.95 m under the roof (%s)" % d.y)
	var low := Seats.estimate("driver", -1.0, 1.0, 0.6, 1.1)
	t.ok(low.y >= 0.449 and low.x >= 0.299, "a low small car keeps a seat height and a seat width (%s)" % low)
	var n := Node.new()
	t.ok(is_nan(Seats.seat_of(n, "back").x), "a seat that is not a front seat is NAN")
	n.free()


func test_the_look_kind_names_leads_and_crowd_rows() -> void:
	var bodies := {"bodies": [{"id": "mh_male_thin_o3m"}, {"id": "mh_female_o1f"}]}
	t.ok(Seats.look_kind("meera", Leads.LOOKS, bodies) == "lead", "meera is a lead")
	t.ok(Seats.look_kind("mh_male_thin_o3m", Leads.LOOKS, bodies) == "crowd", "a bodies.json row is a crowd look")
	t.ok(Seats.look_kind("nobody", Leads.LOOKS, bodies) == "", "an unknown look is neither")
	var real: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://data/people/bodies.json"))
	for row in ["mh_male_thin_o3m", "mh_male_middle_o5m", "mh_male_thin_o8m"]:
		t.ok(Seats.look_kind(row, Leads.LOOKS, real) == "crowd", "%s is a row of bodies.json" % row)


func test_the_clip_for_a_seat() -> void:
	t.ok(Seats.clip_for("driver", false, ["walk_b", "sit_a", "drive"]) == "drive", "a crowd driver plays the drive clip")
	t.ok(Seats.clip_for("driver", false, ["walk_b", "sit_a"]) == "sit_a", "a row without it holds the sitting pose")
	t.ok(Seats.clip_for("front", false, ["sit_a", "drive"]) == "sit_a", "the passenger sits")
	t.ok(Seats.clip_for("driver", false, ["walk_b"]) == "", "a row with no sitting clip has none")
	t.ok(Seats.clip_for("driver", true, ["Idle", "Sitting_Idle", "Driving"]) == "Driving", "a lead drives on Driving")
	t.ok(Seats.clip_for("driver", true, ["Idle", "Sitting_Idle"]) == "Sitting_Idle", "a lead library without it sits")


func test_the_offset_measure() -> void:
	var a := Transform3D(Basis(Vector3.UP, 0.3), Vector3(1, 2, 3))
	t.ok(Seats.offset_m(a, a) < 1e-6, "no drift is 0")
	var b := Transform3D(a.basis, a.origin + Vector3(0.01, 0.0, 0.0))
	t.ok(absf(Seats.offset_m(b, a) - 0.01) < 1e-5, "1 cm along x is 0.01 (%s)" % Seats.offset_m(b, a))
	var c := Transform3D(Basis(Vector3.UP, 0.32), a.origin)
	var turned := Seats.offset_m(c, a)
	t.ok(turned > 0.019 and turned < 0.021, "a 0.02 rad turn moves an axis tip 2 cm (%s)" % turned)
	var scaled := Transform3D(a.basis.scaled(Vector3(0.9, 0.9, 0.9)), a.origin)
	t.ok(Seats.offset_m(scaled, a) < 1e-5, "the body's scale is not a drift")


func test_the_wheel_row_is_checked() -> void:
	var good := {"models": {"x": {"driver": [0.37, 0.68, 0.0], "front": [-0.37, 0.68, 0.0], "wheel": [0.37, 0.98, -0.7]}}}
	t.ok(Seats.validate(good).is_empty(), "a wheel ahead of the driver's chest is sound (%s)" % [Seats.validate(good)])
	var behind := {"models": {"x": {"driver": [0.37, 0.68, 0.0], "front": [-0.37, 0.68, 0.0], "wheel": [0.37, 0.98, 0.2]}}}
	t.ok(Seats.validate(behind).size() == 1, "a wheel behind the driver is refused")
	var aside := {"models": {"x": {"driver": [0.37, 0.68, 0.0], "front": [-0.37, 0.68, 0.0], "wheel": [-0.37, 0.98, -0.7]}}}
	t.ok(Seats.validate(aside).size() == 1, "a wheel in front of the passenger is refused")
	var low := {"models": {"x": {"driver": [0.37, 0.68, 0.0], "front": [-0.37, 0.68, 0.0], "wheel": [0.37, 0.7, -0.7]}}}
	t.ok(Seats.validate(low).size() == 1, "a wheel at the hips is refused")
	var two := {"models": {"x": {"driver": [0.37, 0.68, 0.0], "front": [-0.37, 0.68, 0.0], "wheel": [0.37, 0.98]}}}
	t.ok(Seats.validate(two).size() == 1, "a wheel without three numbers is refused")


func test_the_reach_shift_brings_short_hands_to_the_rim() -> void:
	var s := Seats.reach_shift(-0.36, -0.7)
	t.ok(absf(s - (-0.7 + Seats.RIM_NEAR_M + 0.36)) < 1e-5 and s < 0.0, "hands 0.36 m ahead move forward to the near rim (%s)" % s)
	t.ok(absf(Seats.reach_shift(-0.36, -1.5) + Seats.MAX_REACH_M) < 1e-5, "never more than the reach limit")
	t.ok(Seats.reach_shift(-0.65, -0.7) == 0.0, "hands already at the rim do not move")
	t.ok(Seats.reach_shift(-0.9, -0.7) == 0.0, "hands past the rim never push the body back")

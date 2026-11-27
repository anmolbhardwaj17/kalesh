## Wheel and engine damage (P2-338, game/vehicles/platform/damage/wheel_damage.gd): a 50 km/h kerb strike bends a
## front wheel's toe 1 to 2 degrees (the rear beam keeps its line), a hard one punctures; the bent wheel turns the tyre
## step to its own side; engine health takes hits on the nose 1.5 times, smokes grey under 300 and black under 150 with
## 0.6 of the power, stops at 0; on a built Bichhoo the state round trips through damage_state() and repair() puts
## every number of the vehicle's step back to stock.
extends RefCounted

const WheelDamage := preload("res://vehicles/platform/damage/wheel_damage.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const PackImport := preload("res://vehicles/platform/pack_import.gd")
const Vehicle := preload("res://vehicles/vehicle.gd")

var t
var tree: SceneTree


func _four() -> WheelDamage:
	var w := WheelDamage.new()
	w.setup(4, PackedVector3Array([Vector3(-0.8, 0.37, -1.3), Vector3(0.8, 0.37, -1.3), Vector3(-0.8, 0.37, 1.45), Vector3(0.8, 0.37, 1.45)]),
		PackedByteArray([1, 1, 0, 0]), -2.2)
	return w


func test_kerb_strike() -> void:
	var toe := WheelDamage.strike_toe(50.0, 0.15)
	t.ok(toe >= 1.0 and toe <= 2.0, "a 50 km/h strike on a 15 cm kerb bends 1 to 2 degrees (%.2f)" % toe)
	var w := _four()
	var xs := PackedFloat32Array([0.0, 0.0, 0.0, 0.0])
	var kmh := PackedFloat64Array([50.0, 50.0, 50.0, 50.0])
	var touch := PackedByteArray([1, 1, 1, 1])
	w.read(xs, kmh, touch)
	xs[0] = 0.15
	xs[2] = 0.15
	var s := w.read(xs, kmh, touch)
	t.ok(s.size() == 2 and w.toe[0] > 1.0 and w.toe[2] == 0.0, "the front left bends, the rear beam keeps its line (%.2f, %.2f)" % [w.toe[0], w.toe[2]])
	t.ok(w.camber[0] > w.toe[0], "and leans out (camber %.2f)" % w.camber[0])
	t.ok(w.flat[0] == 0, "no puncture at 50 km/h")
	t.ok(w.toe_rad(0) < 0.0, "the left wheel points left (the steer's sign: %.4f)" % w.toe_rad(0))
	xs[1] = 0.15
	kmh[1] = 72.0
	w.read(xs, kmh, touch)
	t.ok(w.flat[1] == 1, "a 72 km/h strike punctures")
	w.hush()
	xs.fill(0.4)
	t.ok(w.read(xs, kmh, touch).is_empty(), "a staged car's jump reads no strike")
	for i in 20:
		w.strike(0, 90.0, 0.2)
	t.ok(w.toe[0] <= WheelDamage.TOE_MAX and w.camber[0] <= WheelDamage.CAMBER_MAX, "toe and camber stop at 3 and 6 degrees")


func test_engine() -> void:
	var w := _four()
	var l := w.engine_hit(100.0, Vector3(0.0, 0.5, -2.0))
	t.near(l, 150.0, 1e-6, "a hit on the nose takes 1.5 times the loss")
	t.near(w.engine_hit(100.0, Vector3(0.9, 0.5, 0.0)), 100.0, 1e-6, "a hit on the side takes it once")
	t.ok(w.smoke() == 0 and w.power() == 1.0, "750: no smoke, full power")
	w.engine = 299.0
	t.ok(w.smoke() == 1 and w.power() == 1.0, "under 300: grey smoke")
	w.engine = 149.0
	t.ok(w.smoke() == 2 and w.power() == 0.6, "under 150: black smoke, 0.6 of the power")
	w.engine = 0.0
	t.ok(w.dead() and w.power() == 0.0, "at 0 the engine stops")
	w.engine = 500.0
	t.ok(w.dead(0.0), "a car at 0 health stops too")


func test_pack_round_trip() -> void:
	var w := _four()
	w.strike(0, 55.0, 0.15)
	w.flat[1] = 1
	w.sag[3] = 1
	w.engine = 123.0
	w.snap()
	var b := w.pack()
	var w2 := _four()
	t.ok(w2.unpack(b), "the bytes unpack")
	t.ok(_state(w.report()) == _state(w2.report()), "every wheel and the engine come back (%d bytes)" % b.size())


func test_on_the_bichhoo() -> void:
	var r := PlatformCars.build("suv_bichhoo")
	if not r.ok or not PackImport.exists("suv_bichhoo"):
		t.ok(true, "suv_bichhoo: no pack (skipped)")
		return
	var v: RigidBody3D = Vehicle.new()
	v.tune_path = PlatformCars.path_of("suv_bichhoo")
	v.is_player = true
	tree.root.add_child(v)
	var d: RefCounted = v.get("damage")
	var pre0 := (v.get("_pre") as PackedFloat64Array).duplicate()
	var w: RefCounted = d.wheels
	# a hard hit by the front left wheel: bent, punctured; the rear right spring bent; the engine low
	var hub: Vector3 = w.hubs[0]
	d.hit({"local": true, "point": hub + Vector3(-0.1, 0.1, 0.0), "normal": Vector3.RIGHT, "kmh": 70.0, "event": -1})
	w.sag[3] = 1
	w.engine = 120.0
	w.version += 1
	d.before(1.0 / 60.0)
	t.ok(bool(v.get("_dmg_on")), "the damaged step is on")
	t.ok(w.camber[0] >= 5.9, "a 70 km/h hit at the wheel bends its camber to 6 degrees (%.2f)" % w.camber[0])
	t.ok(w.flat[0] == 1 and (v.get("_flatm") as PackedFloat64Array)[0] == WheelDamage.FLAT_M, "and flattens its tyre")
	t.ok((v.get("_pre") as PackedFloat64Array)[3] < pre0[3], "the bent spring holds less")
	t.ok(float(v.get("_power")) == 0.6, "the engine gives 0.6 of its power")
	t.ok(absf(float((v.rig.lean as PackedFloat64Array)[0]) - deg_to_rad(6.0)) < 1e-6, "the rig leans the bent wheel 6 degrees")
	var st: Dictionary = d.damage_state()
	var rep := _state(w.report(float(v.get("health"))))
	d.repair()
	var toe: PackedFloat64Array = v.get("_toe")
	var stock: bool = not bool(v.get("_dmg_on")) and toe.count(0.0) == toe.size() and (v.get("_gripk") as PackedFloat64Array).count(1.0) == 4 \
		and (v.get("_flatm") as PackedFloat64Array).count(0.0) == 4 and v.get("_pre") == pre0 and float(v.get("_power")) == 1.0 \
		and not bool(v.get("engine_dead")) and float(v.get("health")) == float(d.health_max) and float(w.engine) == WheelDamage.ENGINE_MAX
	t.ok(stock, "repair puts every number back to stock (toe %s, grip %s, flat %s, power %s)" % [toe, v.get("_gripk"), v.get("_flatm"), v.get("_power")])
	t.ok(v.rig.lean.is_empty(), "and the rig's wheels upright")
	t.ok(d.apply_damage_state(st), "the saved state applies")
	t.ok(_state(w.report(float(v.get("health")))) == rep, "and the wheels and engine come back the same")
	v.free()


## A report less its strike log (the log is not saved).
static func _state(r: Dictionary) -> String:
	var c := r.duplicate(true)
	c.erase("strikes")
	return JSON.stringify(c)

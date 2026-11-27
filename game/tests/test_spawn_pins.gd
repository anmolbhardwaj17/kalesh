## Spawn pins (split from test_streaming.gd, P2-524, the 600 line rule): spawn_pins.json parses, named and unknown
## pins, heading in compass radians, every pin in Delhi with a vehicle, and the test block keeps the city's own car.
extends RefCounted

const SpawnPins := preload("res://world/spawn_pins.gd")
const PlayScene := preload("res://scenes/play_scene.gd")

var t


func test_spawn_pins() -> void:
	var all := SpawnPins.load_all()
	t.ok(not all.is_empty() and (all.pins as Dictionary).has(str(all.default)), "spawn_pins.json parses and names its default")
	var d := SpawnPins.pick("")
	t.ok(d.id == str(all.default) and d.tune == SpawnPins.VEHICLES.auto, "no --spawn takes the default pin, in the auto")
	t.ok(SpawnPins.pick("ito_flyover_south").id == "ito_flyover_south", "a named pin")
	t.ok(SpawnPins.pick("no_such_pin").id == str(all.default), "an unknown pin falls back to the default")
	t.ok(absf(SpawnPins.pick("rajpath_india_gate").heading - deg_to_rad(63.0)) < 1e-6, "headingDeg turns into compass radians")
	for id: String in all.pins:
		var p := SpawnPins.pick(id)
		t.ok(p.lat > 28.4 and p.lat < 28.8 and p.lon > 76.9 and p.lon < 77.5 and p.tune != "", "pin %s is in Delhi and names a vehicle" % id)
	t.ok(PlayScene.start_tune({"tiles": "test", "spawn": ""}) == "", "the test block has no Janpath: the city keeps its own car there")

## Times a platform car's cold model (P2-345: the boot's parked warm): the build without the baked store (the pack read,
## the levels and bands), then pack_models.model through the store (a miss writes it, a hit reads it):
## node harness/bin/godot.mjs run -- --headless --path game -s res://vehicles/tools/time_pack.gd [-- --car=suv_bichhoo]
extends SceneTree

const PackModels := preload("res://vehicles/platform/pack_models.gd")
const Baked := preload("res://world/baked/baked_libs.gd")


func _initialize() -> void:
	var car := "suv_bichhoo"
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--car="):
			car = a.trim_prefix("--car=")
	Baked.set_enabled(0)
	var t0 := Time.get_ticks_usec()
	var m0 := PackModels.model(car)
	print("time_pack: %s with no store %d ms (%d tris level 0)" % [car, (Time.get_ticks_usec() - t0) / 1000, int(m0.meta.levelTris[0])])
	Baked.set_enabled(-1)
	for round in 3:
		PackModels.clear()
		load("res://vehicles/platform/pack_import.gd").clear()
		var t1 := Time.get_ticks_usec()
		var m := PackModels.model(car)
		print("time_pack: %s through the store, round %d: %d ms (%s; %d tris level 0)" % [car, round, (Time.get_ticks_usec() - t1) / 1000, JSON.stringify(Baked.info().get(PackModels.BAKE_LIB, {})), int(m.meta.levelTris[0])])
	quit(0)

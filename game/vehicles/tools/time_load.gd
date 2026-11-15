## Times vehicle_models.gd loading per delivered model (P2-096 boot check):
## godot --headless --path game -s res://vehicles/tools/time_load.gd
extends SceneTree

const VehicleModels := preload("res://vehicles/vehicle_models.gd")
const VehicleSet := preload("res://vehicles/vehicle_set.gd")


func _initialize() -> void:
	var total := 0
	for id: String in (VehicleSet.data().models as Dictionary):
		var t0 := Time.get_ticks_usec()
		var m := VehicleModels.model(id)
		var t1 := Time.get_ticks_usec()
		if not m.is_empty():
			VehicleModels.parked_bands(m)
		var t2 := Time.get_ticks_usec()
		total += t2 - t0
		var at: Variant = m.get("atlas")
		var fmt := (at as ImageTexture).get_format() if at is ImageTexture else -1
		print("time_load: %s load %d ms, bands %d ms, atlas format %d (DXT1 %d, DXT5 %d)" % [id, (t1 - t0) / 1000, (t2 - t1) / 1000, fmt, Image.FORMAT_DXT1, Image.FORMAT_DXT5])
	print("time_load: total %d ms" % (total / 1000))
	quit(0)

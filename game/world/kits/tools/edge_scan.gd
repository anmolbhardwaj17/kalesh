## Dev tool (P2-083): the hard edge share of every kit module mesh, by design (the measure of the material audit,
## game/debug/material_edges.gd edges): metres of long right-angle edges with no chamfer over metres of long edges.
##   node harness/bin/godot.mjs run -- --headless --path game -s res://world/kits/tools/edge_scan.gd
extends SceneTree
func _init() -> void:
	var lib: RefCounted = load("res://world/kits/module_library.gd").new(false)
	var probe: RefCounted = load("res://debug/material_edges.gd").new()
	var by := {}
	for id: String in lib.meshes:
		var m: Mesh = lib.meshes[id]
		if not (m is ArrayMesh):
			continue
		var e: Dictionary = probe.edges(m)
		if float(e.long_m) >= 2.0:
			var design := id.get_slice(".", 1)
			var key := "%s %.1f/%.1f" % [design, e.hard_m, e.long_m]
			if not by.has(key):
				by[key] = [float(e.hard_m) / float(e.long_m), key, []]
			(by[key][2] as Array).append(id.get_slice(".", 0))
	var rows := by.values()
	rows.sort_custom(func(a: Array, b: Array) -> bool: return a[0] > b[0])
	for r: Array in rows:
		print("%3.0f%%  %-34s %s" % [r[0] * 100.0, r[1], ",".join((r[2] as Array).slice(0, 4))])
	quit()

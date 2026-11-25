## The fused fixture of the body intake (P2-335): a code-built body pack at the player level, every part merged into
## one mesh with no part names (what an AI 3D model of a car arrives as), grouped only by class, written as JSON for
## tools/vehicles/body/fused.mjs, which turns it into the .glb the intake cuts again with its parts map
## (tools/vehicles/bodies/test_saloon_fused.parts.json). Lens classes in glass parts are kept apart (lens_<class>).
## Pack space (the origin on the ground under the front axle). Also writes each part's box (for the map author).
##   godot --headless --path game -s res://vehicles/tools/pack_fused.gd -- <car id> <out.json>
extends SceneTree

const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")


func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() < 2:
		print("pack_fused: usage -- <car id> <out.json>")
		quit(2)
		return
	var r := PlatformCars.build(args[0])
	if not r.ok:
		print("pack_fused: %s does not fit: %s" % [args[0], r.error])
		quit(1)
		return
	var t: Resource = r.tune
	var rep: Dictionary = t.get_meta("platform_fit")
	var ctx := {"frontAxleZ": float(rep.hardpoints.frontAxleZ), "tyreR": float(rep.ride.tyreRadiusM),
		"archUpF": float(rep.arch.front.centreUpM), "archUpR": float(rep.arch.rear.centreUpM)}
	var pk := BodyPack.load_id(str(t.get_meta("body_pack")), ctx)
	var groups := {}
	var boxes := {}
	for pid: String in pk.order:
		var p: Dictionary = pk.parts[pid]
		var l0: Dictionary = p.levels[0]
		var vs: PackedVector3Array = l0.verts
		if vs.is_empty():
			continue
		var ab := BodyPack.part_aabb(p)
		boxes[pid] = [[ab.position.x, ab.position.y, ab.position.z], [ab.end.x, ab.end.y, ab.end.z]]
		var idx: PackedInt32Array = l0.idx
		for tt in idx.size() / 3:
			var cls := int(fposmod((l0.uv2s as PackedVector2Array)[idx[tt * 3]].x, 16.0) + 0.01)
			var key := ("lens_%d" % cls) if bool(p.glass) and cls >= 5 and cls <= 7 else ("glass" if bool(p.glass) else "cls_%d" % cls)
			if not groups.has(key):
				groups[key] = {"verts": [], "norms": [], "cols": []}
			var g: Dictionary = groups[key]
			for k in 3:
				var i := idx[tt * 3 + k]
				var q: Vector3 = vs[i]
				var n: Vector3 = (l0.norms as PackedVector3Array)[i]
				var c: Color = (l0.cols as PackedColorArray)[i]
				(g.verts as Array).append_array([snappedf(q.x, 0.00001), snappedf(q.y, 0.00001), snappedf(q.z, 0.00001)])
				(g.norms as Array).append_array([snappedf(n.x, 0.0001), snappedf(n.y, 0.0001), snappedf(n.z, 0.0001)])
				(g.cols as Array).append_array([snappedf(c.r, 0.001), snappedf(c.g, 0.001), snappedf(c.b, 0.001)])
	var f := FileAccess.open(args[1], FileAccess.WRITE)
	f.store_string(JSON.stringify({"car": args[0], "pack": pk.id, "groups": groups, "boxes": boxes, "wheelbase": float(pk.needs.wheelbase_m), "tracks": [float(pk.needs.track_front_m), float(pk.needs.track_rear_m)], "tyreR": float(rep.ride.tyreRadiusM), "tyreW": float(rep.ride.get("tyreWidthM", 0.235))}))
	f.close()
	print("pack_fused: %s groups %s" % [args[1], groups.keys()])
	quit(0)

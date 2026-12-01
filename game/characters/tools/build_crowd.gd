## Offline build of the crowd bodies (P2-162), run by tools/characters/crowd_build.mjs (never by the game):
##   godot --headless --path game -s res://characters/tools/build_crowd.gd [-- <body id> ...]
## Reads game/data/people/bodies.json and bakes every body (or the ids named) with characters/crowd/crowd_bake.gd into
## rig/crowd/<id>.res: a Resource whose metadata "crowd" holds {meshes, bones (Image), clips, binds, rest_height,
## lod_tris, lod_to, paint, sex, stand_in, source}. A new character model is a row of bodies.json and one run of this
## build; nothing else changes (docs/ARCHITECTURE.md "People (P2-162)").
extends SceneTree

const Bake := preload("res://characters/crowd/crowd_bake.gd")
const Looks := preload("res://characters/crowd/crowd_looks.gd")
const DATA := "res://data/people/bodies.json"

var _ran := false


func _process(_d: float) -> bool:
	if _ran:
		return false
	_ran = true
	var err := _build()
	if err != "":
		printerr("build_crowd: ", err)
		quit(1)
	else:
		print("build_crowd: ok")
		quit(0)
	return false


func _build() -> String:
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA))
	if not (data is Dictionary):
		return "%s does not parse" % DATA
	var only := OS.get_cmdline_user_args()
	var out_dir := str(data.get("out", "res://characters/rig/crowd/"))
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(out_dir))
	for b: Dictionary in data.get("bodies", []):
		var id := str(b.id)
		if not only.is_empty() and not only.has(id):
			continue
		var ps := load(str(b.scene)) as PackedScene
		if ps == null:
			return "body %s: no scene %s" % [id, b.scene]
		var t0 := Time.get_ticks_msec()
		var scene := ps.instantiate()
		# P2-650: a body painted from looks gets the near detail (crowd_parts.gd) at the looks' eye line
		var opts := {}
		if str(b.get("paint", "look")) == "look" and bool(b.get("parts", true)):
			var hl: Dictionary = (Looks.data().get("hairline", {}) as Dictionary).get(str(b.get("sex", "m")), {})
			opts = {"parts": true, "sex": str(b.get("sex", "m")), "eye": float(hl.get("eye", 1.69))}
		# P2-701: a row may add clips of its own (`clips`, merged over the shared table) and its own `lods`, whose
		# triangles are then a ceiling per level
		var clips: Dictionary = (data.clips as Dictionary).duplicate()
		clips.merge(b.get("clips", {}), true)
		var lods: Array = b.get("lods", data.lods)
		if b.has("lods"):
			opts["cap"] = true
		opts["hands"] = bool(b.get("aimHands", false))
		opts["shoulders"] = bool(b.get("aimShoulders", false))
		var r := Bake.bake(scene, clips, lods, bool(b.get("retarget", false)), opts)
		scene.free()
		if not r.ok:
			return "body %s: %s" % [id, r.error]
		var res := Resource.new()
		res.set_meta("crowd", {
			"id": id, "meshes": r.meshes, "bones": r.bones, "clips": r.clips, "binds": r.binds, "rest_height": r.rest_height,
			"lod_tris": r.lod_tris, "lod_to": r.lod_to, "paint": str(b.get("paint", "look")), "sex": str(b.get("sex", "m")),
			"stand_in": bool(b.get("standIn", false)), "weight": float(b.get("weight", 1.0)), "has_uv": r.has_uv, "albedo": str(b.get("albedo", "")), "tailor": b.get("tailor", {}), "axes": r.axes,
			"source": "Built by characters/tools/build_crowd.gd from %s" % b.scene,
		})
		var e := ResourceSaver.save(res, out_dir + id + ".res", ResourceSaver.FLAG_COMPRESS)
		if e != OK:
			return "body %s: save failed (%d)" % [id, e]
		var img: Image = r.bones
		print("body %s: %d vertices, levels %s triangles, %d binds, bone image %d x %d, height %.3f m, %d ms" % [id, r.vertices,
			str(r.lod_tris), r.binds, img.get_width(), img.get_height(), r.rest_height, Time.get_ticks_msec() - t0])
		print("body %s: parts %s" % [id, str(r.get("parts", {}))])
		for c: String in r.clips:
			var k: Dictionary = r.clips[c]
			print("clip %s/%s: %s rows %d+%d, %.2f s, ground %.3f, speed %.2f, seat %.2f, slide %.1f%%, feet %s, palm to the thigh %s deg" % [id, c, k.kind, k.row, k.frames, k.len, k.ground, k.speed, k.seat,
				float(k.slide) * 100.0, str(k.feet), str(k.get("palm_in", []))])
	return ""

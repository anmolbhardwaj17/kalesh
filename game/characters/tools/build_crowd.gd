## Offline build of the crowd bodies (P2-162), run by tools/characters/crowd_build.mjs (never by the game):
##   godot --headless --path game -s res://characters/tools/build_crowd.gd [-- <body id> ...]
##   ... -s res://characters/tools/build_crowd.gd -- --list   (P2-735: one line `crowd_file {json}` per built file of
##   rig/crowd: its body and every clip id it carries; crowd_build.mjs --clips checks them against bodies.json)
## Reads game/data/people/bodies.json and bakes every body (or the ids named) with characters/crowd/crowd_bake.gd into
## rig/crowd/<id>.res: a Resource whose metadata "crowd" holds {meshes, bones (Image), clips, binds, rest_height,
## lod_tris, lod_to, paint, sex, stand_in, source}. A new character model is a row of bodies.json and one run of this
## build; nothing else changes (docs/ARCHITECTURE.md "People (P2-162)").
extends SceneTree

const Bake := preload("res://characters/crowd/crowd_bake.gd")
const Looks := preload("res://characters/crowd/crowd_looks.gd")
const Blend := preload("res://characters/crowd/crowd_blend.gd")
const Files := preload("res://characters/crowd/crowd_files.gd")
const DATA := "res://data/people/bodies.json"
const MH_SRC := "res://characters/mh_src/"

var _ran := false
var _clips_done := {}


func _process(_d: float) -> bool:
	if _ran:
		return false
	_ran = true
	if OS.get_cmdline_user_args().has("--relocate"):
		var re := _relocate()
		if re == "":
			print("build_crowd: ok")
		else:
			printerr("build_crowd: ", re)
		quit(0 if re == "" else 1)
		return false
	if OS.get_cmdline_user_args().has("--list"):
		var le := _list()
		if le == "":
			print("build_crowd: ok")
		else:
			printerr("build_crowd: ", le)
		quit(0 if le == "" else 1)
		return false
	var err := _build()
	if err != "":
		printerr("build_crowd: ", err)
		quit(1)
	else:
		print("build_crowd: ok")
		quit(0)
	return false


## P2-735: every built file of the crowd folder with the clip ids it carries (a row file of the old format keeps its
## clips; a MakeHuman row names its clip file, which carries them).
func _list() -> String:
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA))
	if not (data is Dictionary):
		return "%s does not parse" % DATA
	# P2-943: the street folder and the bench folder (weight 0 rows)
	for out_dir: String in _dirs(data):
		var files := Array(DirAccess.get_files_at(out_dir)).filter(func(f: String) -> bool: return f.ends_with(".res"))
		files.sort()
		for f: String in files:
			var r := ResourceLoader.load(out_dir + f, "", ResourceLoader.CACHE_MODE_IGNORE)
			if r == null:
				return "%s does not load" % f
			var m: Dictionary = r.get_meta("crowd_clips", r.get_meta("crowd", {}))
			var clips: Array = (m.get("clips", {}) as Dictionary).keys()
			clips.sort()
			print("crowd_file ", JSON.stringify({"file": f, "dir": out_dir, "id": str(m.get("id", "")), "body": str(m.get("body", m.get("id", ""))),
				"clipsFile": str(m.get("clips_file", "")).get_file(), "clips": clips}))
	return ""


## P2-943: the crowd's folders, the street's first (bodies.json `out`, then `benchOut`).
static func _dirs(data: Dictionary) -> Array[String]:
	var out: Array[String] = [str(data.get("out", "res://characters/rig/crowd/"))]
	var bench := str(data.get("benchOut", ""))
	if bench != "" and not out.has(bench):
		out.append(bench)
	return out


## P2-943: moves every built file to its folder (crowd_files.gd row_path and clips_path: a weight 0 row and the clip
## file of a body no street row uses go to the bench folder) without a rebuild. A clip file is renamed as it is; a row
## file whose clip file moved is loaded, names the new clip file and is saved at its place (the old one removed).
func _relocate() -> String:
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA))
	if not (data is Dictionary):
		return "%s does not parse" % DATA
	var dirs := _dirs(data)
	for d: String in dirs:
		DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(d))
	var moved := 0
	var bodies := {}
	for b: Dictionary in data.get("bodies", []):
		bodies[str(b.get("body", b.id))] = true
	for body: String in bodies:
		var want := Files.clips_path(data, body)
		for d: String in dirs:
			var have := d + body + "_clips.res"
			if have != want and FileAccess.file_exists(have):
				if FileAccess.file_exists(want):
					return "clip file %s is in both %s and %s" % [body, have, want]
				var e := DirAccess.rename_absolute(ProjectSettings.globalize_path(have), ProjectSettings.globalize_path(want))
				if e != OK:
					return "clip file %s: rename failed (%d)" % [have, e]
				print("relocate %s -> %s" % [have, want])
				moved += 1
	for b: Dictionary in data.get("bodies", []):
		var want := Files.row_path(data, b)
		var clips := Files.clips_path(data, str(b.get("body", b.id)))
		for d: String in dirs:
			var have := d + str(b.id) + ".res"
			if not FileAccess.file_exists(have):
				continue
			var r := ResourceLoader.load(have, "", ResourceLoader.CACHE_MODE_IGNORE)
			var m: Dictionary = r.get_meta("crowd", {}) if r != null else {}
			if m.is_empty():
				return "%s has no crowd data" % have
			var stale := m.has("clips_file") and str(m.clips_file) != clips
			if have == want and not stale:
				continue
			if have != want and FileAccess.file_exists(want):
				return "row %s is in both %s and %s" % [b.id, have, want]
			if stale:
				m["clips_file"] = clips
				r.set_meta("crowd", m)
				var e := ResourceSaver.save(r, want, ResourceSaver.FLAG_COMPRESS)
				if e != OK:
					return "row %s: save failed (%d)" % [b.id, e]
				if have != want:
					DirAccess.remove_absolute(ProjectSettings.globalize_path(have))
			else:
				var e := DirAccess.rename_absolute(ProjectSettings.globalize_path(have), ProjectSettings.globalize_path(want))
				if e != OK:
					return "row %s: rename failed (%d)" % [have, e]
			print("relocate %s -> %s%s" % [have, want, " (names %s)" % clips if stale else ""])
			moved += 1
	print("relocate: %d files moved" % moved)
	return ""


func _build() -> String:
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA))
	if not (data is Dictionary):
		return "%s does not parse" % DATA
	var only := OS.get_cmdline_user_args()
	for d: String in _dirs(data):
		DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(d))
	for b: Dictionary in data.get("bodies", []):
		var id := str(b.id)
		if not only.is_empty() and not only.has(id):
			continue
		var t0 := Time.get_ticks_msec()
		var scene := _scene(b)
		if scene == null:
			return "body %s: no scene %s" % [id, _scene_path(b, "a")]
		# P2-702: a blend of two delivered MakeHuman bodies and a row height (a teen or a kid made Delhi tall), made in
		# the rest pose before the bake (crowd_blend.gd)
		var blend: Dictionary = b.get("blend", {})
		if not blend.is_empty() or float(b.get("height", 0.0)) > 0.0:
			var other: Node = null
			if not blend.is_empty():
				var pb := load(_scene_path(b, "b")) as PackedScene
				if pb == null:
					scene.free()
					return "body %s: no scene %s" % [id, _scene_path(b, "b")]
				other = pb.instantiate()
			var br := Blend.apply(scene, other, float(blend.get("w", 0.0)), float(b.get("height", 0.0)))
			if other != null:
				other.free()
			if not br.ok:
				scene.free()
				return "body %s: blend: %s" % [id, br.error]
			var worst := 0.0
			for bone: String in br.heads:
				worst = maxf(worst, ((br.heads[bone] as Array)[0] as Vector3).distance_to((br.heads[bone] as Array)[1]))
			print("blend %s: %s, scale %.4f, height %.3f m (sources %s m); hand and foot heads off the sources' mean %.2f mm at most" % [id,
				("%s + %s at %.2f" % [blend.a, blend.b, float(blend.w)]) if not blend.is_empty() else "no blend", br.scale, br.height, str(br.from), worst * 1000.0])
		# P2-650: a body painted from looks gets the near detail (crowd_parts.gd) at the looks' eye line
		var opts := {}
		if str(b.get("paint", "look")) == "look" and bool(b.get("parts", true)):
			var hl: Dictionary = (Looks.data().get("hairline", {}) as Dictionary).get(str(b.get("sex", "m")), {})
			opts = {"parts": true, "sex": str(b.get("sex", "m")), "eye": float(hl.get("eye", 1.69))}
		# P2-701: a row may add clips of its own (`clips`, merged over the shared table) and its own `lods`, whose
		# triangles are then a ceiling per level
		var clips: Dictionary = (data.clips as Dictionary).duplicate()
		# P2-702: a row with `mixamo` plays the Mixamo clips only (mh_clips)
		if bool(b.get("mixamo", false)):
			clips = mh_clips(data, b)
		clips.merge(b.get("clips", {}), true)
		var lods: Array = b.get("lods", data.lods)
		if b.has("lods"):
			opts["cap"] = true
		opts["hands"] = bool(b.get("aimHands", false))
		opts["shoulders"] = bool(b.get("aimShoulders", false))
		# P2-702: a MakeHuman row stores its poses as quaternions and its mesh lean (crowd_bake.gd opts quat and lean, packed by crowd_pack.gd)
		if b.has("src") or b.has("blend") or b.has("outfit"):
			opts["quat"] = true
			opts["lean"] = not bool(opts.get("parts", false))
		var r := Bake.bake(scene, clips, lods, bool(b.get("retarget", false)), opts)
		scene.free()
		if not r.ok:
			return "body %s: %s" % [id, r.error]
		# P2-702: the clips (bone image and table) go to <body>_clips.res once per body, shared by that body's outfit rows;
		# the row's file keeps its meshes and names the clip file
		var body := str(b.get("body", id))
		# P2-943: in the street folder when a street row uses the body, else in the bench folder (crowd_files.gd clips_path)
		var clips_file := Files.clips_path(data, body)
		# P2-703: an outfit row (mh_dress.mjs) shares its body's clip file; one already built is kept when its binds
		# match (the dressed body has the same skeleton and skin binds), so the repo does not grow per outfit
		if body != id and not _clips_done.has(body) and ResourceLoader.exists(clips_file):
			var have := ResourceLoader.load(clips_file, "", ResourceLoader.CACHE_MODE_IGNORE)
			var hm: Dictionary = have.get_meta("crowd_clips", {}) if have != null else {}
			if int(hm.get("binds", -1)) != int(r.binds):
				return "body %s: its body's clip file %s has %d binds, the outfit %d (rebuild %s first)" % [id, clips_file, int(hm.get("binds", -1)), r.binds, body]
			_clips_done[body] = true
		if not _clips_done.has(body):
			var cr := Resource.new()
			cr.set_meta("crowd_clips", {"body": body, "bones": r.bones, "clips": r.clips, "binds": r.binds, "bone_texels": r.bone_texels,
				"source": "Built by characters/tools/build_crowd.gd from %s" % _scene_path(b, "a")})
			var ce := ResourceSaver.save(cr, clips_file, ResourceSaver.FLAG_COMPRESS)
			if ce != OK:
				return "body %s: clip save failed (%d)" % [id, ce]
			_clips_done[body] = true
		var res := Resource.new()
		res.set_meta("crowd", {
			"id": id, "meshes": r.meshes, "clips_file": clips_file, "body": body, "binds": r.binds, "bone_texels": r.bone_texels, "rest_height": r.rest_height,
			"lod_tris": r.lod_tris, "hair_tris": r.get("hair_tris", PackedInt32Array()), "head_top": float(r.get("head_top", 0.0)), "lod_to": r.lod_to, "paint": str(b.get("paint", "look")), "sex": str(b.get("sex", "m")),
			"stand_in": bool(b.get("standIn", false)), "weight": float(b.get("weight", 1.0)), "has_uv": r.has_uv, "albedo": str(b.get("albedo", "")), "tailor": b.get("tailor", {}), "axes": r.axes,
			# P2-712 run 3: the outfit's cloth layer offset (bodies.json clothBase, crowd_skin.gd cloth_base)
			"clothBase": int(b.get("clothBase", 0)),
			"source": "Built by characters/tools/build_crowd.gd from %s" % _scene_path(b, "a"),
		})
		var e := ResourceSaver.save(res, Files.row_path(data, b), ResourceSaver.FLAG_COMPRESS)
		if e != OK:
			return "body %s: save failed (%d)" % [id, e]
		var img: Image = r.bones
		print("body %s: %d vertices, levels %s triangles, %d binds, bone image %d x %d, height %.3f m, %d ms" % [id, r.vertices,
			str(r.lod_tris), r.binds, img.get_width(), img.get_height(), r.rest_height, Time.get_ticks_msec() - t0])
		print("body %s: hair triangles by level %s" % [id, str(r.get("hair_tris", PackedInt32Array()))])
		print("body %s: parts %s, %d texels a bind, worst non-rigid %.5f" % [id, str(r.get("parts", {})), r.bone_texels, r.rigid_err])
		for c: String in r.clips:
			var k: Dictionary = r.clips[c]
			print("clip %s/%s: %s rows %d+%d, %.2f s, ground %.3f, speed %.2f, seat %.2f, slide %.1f%%, feet %s, palm to the thigh %s deg" % [id, c, k.kind, k.row, k.frames, k.len, k.ground, k.speed, k.seat,
				float(k.slide) * 100.0, str(k.feet), str(k.get("palm_in", []))])
	return ""


## The model scene of a row: its `scene`, or (a blend, P2-702) the MakeHuman FBX `a` or `b` of its `blend`.
static func _scene_path(b: Dictionary, which: String) -> String:
	var blend: Dictionary = b.get("blend", {})
	if not blend.is_empty():
		return MH_SRC + str(blend[which])
	return str(b.get("scene", ""))


static func _scene(b: Dictionary) -> Node:
	var ps := load(_scene_path(b, "a")) as PackedScene
	return ps.instantiate() if ps != null else null


## P2-702: the clip table of a MakeHuman row: the shared clips, Mixamo only (owner 2026-11-29: one motion library; a
## clip of another library is taken out or replaced by `mhClips`), each at most `mhFps` keys a second for its kind
## (the shader blends between keys; it keeps one clip file a body within the size budget).
static func mh_clips(data: Dictionary, b: Dictionary) -> Dictionary:
	var out := {}
	var shared: Dictionary = data.get("clips", {})
	var mh: Dictionary = data.get("mhClips", {})
	var cap: Dictionary = data.get("mhFps", {})
	for id: String in shared:
		if str((shared[id] as Dictionary).get("src", "")).begins_with("mx:"):
			out[id] = (shared[id] as Dictionary).duplicate()
	for id: String in mh:
		out[id] = (mh[id] as Dictionary).duplicate()
	for id: String in out:
		var c: Dictionary = out[id]
		if cap.has(str(c.get("kind", "stand"))):
			c["fps"] = mini(int(c.get("fps", 24)), int(cap[str(c.kind)]))
	return out

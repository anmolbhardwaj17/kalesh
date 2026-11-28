## Offline build of the CMU motion test library (P2-727), run by tools/characters/motion/cmu_build.mjs (never by the game):
##   godot --headless --path game -s res://characters/tools/build_cmu.gd
## Every pick of characters/cmu_src/list.json (game/data/people/motion_test.json), imported through the Mixamo bone
## map, is cleaned like a Mixamo clip (build_mixamo.gd clean()), then cut (cmu_clip.gd): a walk to its best gait cycle
## and turned so it travels toward +Z; a sit to its seated span; a stand faced to +Z by its hips' mean facing. Writes
## rig/cmu/cmu.res (one AnimationLibrary, clips by pick id) and data/cmu_clips.json (per clip the cut, length, loop,
## travel speed in hip heights a second, and the source skeleton for the limb aims, as mixamo_clips.json).
extends SceneTree

const MixBuild := preload("res://characters/tools/build_mixamo.gd")
const Clip := preload("res://characters/tools/cmu_clip.gd")
const LIST := "res://characters/cmu_src/list.json"
const OUT := "res://characters/rig/cmu/cmu.res"
const INDEX := "res://data/cmu_clips.json"
const P := "%GeneralSkeleton:"

var _ran := false


func _process(_d: float) -> bool:
	if _ran:
		return false
	_ran = true
	var err := _build()
	if err != "":
		printerr("build_cmu: ", err)
		quit(1)
	else:
		print("build_cmu: ok")
		quit(0)
	return false


func _build() -> String:
	var f := FileAccess.open(LIST, FileAccess.READ)
	if f == null:
		return "no %s (run tools/characters/motion/cmu_build.mjs)" % LIST
	var picks: Array = JSON.parse_string(f.get_as_text())
	var lib := AnimationLibrary.new()
	var rows := []
	var source := {}
	for pk: Dictionary in picks:
		var path := "res://characters/cmu_src/%s.fbx" % pk.id
		var ps := load(path) as PackedScene
		if ps == null:
			return "cannot load " + path
		var scene := ps.instantiate()
		var ap := scene.find_child("AnimationPlayer", true, false) as AnimationPlayer
		var sk := scene.find_child("GeneralSkeleton", true, false) as Skeleton3D
		if ap == null or sk == null:
			scene.free()
			return "%s: no AnimationPlayer or GeneralSkeleton (bone map not applied?)" % path
		var src_info := MixBuild._source(sk)
		if source.is_empty():
			source = src_info
		var src: Animation = null
		for ln in ap.get_animation_library_list():
			var l := ap.get_animation_library(ln)
			for an in l.get_animation_list():
				if src == null and an != "RESET":
					src = l.get_animation(an)
		scene.free()
		if src == null:
			return "%s: no animation" % path
		var a: Animation = MixBuild.clean(src).anim
		var row := _shape(a, pk)
		if row.has("error"):
			return "%s: %s" % [pk.id, row.error]
		var clip: Animation = row.anim
		row.erase("anim")
		lib.add_animation(StringName(pk.id), clip)
		row.merge({"id": pk.id, "bvh": pk.bvh, "mode": pk.mode, "performer": pk.get("performer", ""), "what": pk.get("what", ""),
			"motionScale": src_info.motion_scale}, true)
		rows.append(row)
		print("clip %s (%s, %s): %.2f s from %.2f, loop %s, travel %.3f hip heights/s, facing turned %.0f deg, cost %.3f" % [pk.id, pk.bvh, pk.mode,
			clip.length, row.from, str(row.loop), row.speedHips, row.turnDeg, row.cost])
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path("res://characters/rig/cmu"))
	lib.set_meta("source", "CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), cgspeed BVH conversion (B. Hahne, 2010); converted by tools/characters/motion/cmu_build.mjs")
	var e := ResourceSaver.save(lib, OUT, ResourceSaver.FLAG_COMPRESS)
	if e != OK:
		return "save %s: %d" % [OUT, e]
	var idx := {"source": source, "count": rows.size(), "clips": rows,
		"note": "P2-727 CMU motion test clips (tools/characters/motion/cmu_build.mjs). Raw BVH stay in assets_inbox/motion_libs (gitignored)."}
	var o := FileAccess.open(INDEX, FileAccess.WRITE)
	o.store_string(JSON.stringify(idx, " ", false) + "\n")
	o.close()
	print("build_cmu: %d clips, %.2f MB" % [rows.size(), FileAccess.get_file_as_bytes(OUT).size() / 1e6])
	return ""


## Cuts and faces one cleaned clip by its pick's mode. Answers {anim, from, loop, speedHips, turnDeg, cost} or {error}.
func _shape(a: Animation, pk: Dictionary) -> Dictionary:
	var dt := 1.0 / Clip.FPS
	var n := floori(a.length / dt) + 1
	var hp := a.find_track(NodePath(P + "Hips"), Animation.TYPE_POSITION_3D)
	var hr := a.find_track(NodePath(P + "Hips"), Animation.TYPE_ROTATION_3D)
	var rp := a.find_track(NodePath(P + "Root"), Animation.TYPE_POSITION_3D)
	if hp < 0 or hr < 0:
		return {"error": "no hips tracks"}
	var t0 := 0.0
	var t1 := a.length
	var cost := 0.0
	var loop := true
	if str(pk.mode) == "walk":
		var tracks := []
		for b: String in Clip.GAIT_BONES:
			tracks.append(a.find_track(NodePath(P + b), Animation.TYPE_ROTATION_3D))
		var places := []
		var poses := []
		for i in n:
			places.append((a.position_track_interpolate(rp, i * dt) if rp >= 0 else Vector3.ZERO) + a.position_track_interpolate(hp, i * dt))
			var row := []
			for t: int in tracks:
				row.append(a.rotation_track_interpolate(t, i * dt) if t >= 0 else Quaternion.IDENTITY)
			row.append(a.position_track_interpolate(hp, i * dt).y)
			poses.append(row)
		var c := func(i: int, j: int) -> float:
			var s := 0.0
			var x: Array = poses[i]
			var y: Array = poses[j]
			# a cycle that walks: the hips travel at least `minSpeed` hip heights a second (a standing start is no gait)
			var go: Vector3 = (places[j] as Vector3) - (places[i] as Vector3)
			if Vector2(go.x, go.z).length() / ((j - i) * dt) < float(pk.get("minSpeed", 0.6)):
				return INF
			for k in tracks.size():
				s += rad_to_deg((x[k] as Quaternion).angle_to(y[k]))
			return s + absf(float(x[-1]) - float(y[-1])) * 200.0
		var per: Array = pk.period
		var best := Clip.best_cycle(n, dt, float(per[0]), float(per[1]), c)
		if int(best[0]) < 0:
			return {"error": "no gait cycle of %s s inside the cut" % str(per)}
		t0 = int(best[0]) * dt
		t1 = int(best[1]) * dt
		cost = float(best[2])
	elif str(pk.mode) == "sit":
		var hs := PackedFloat32Array()
		for i in n:
			hs.append(a.position_track_interpolate(hp, i * dt).y)
		var span := Clip.low_span(hs, 0.06)
		# the seated span, less a quarter second at each end (the settle and the lean to stand)
		t0 = int(span[0]) * dt + 0.15
		t1 = int(span[1]) * dt - 0.15
		if t1 - t0 < 0.8:
			return {"error": "seated span too short (%.2f s)" % (t1 - t0)}
	# the level direction to face: a walk's travel (Root, else the hips), a stand's mean hips facing
	var d := Vector3.ZERO
	var travel := Vector3.ZERO
	if str(pk.mode) == "walk":
		var p0: Vector3 = (a.position_track_interpolate(rp, t0) if rp >= 0 else Vector3.ZERO) + a.position_track_interpolate(hp, t0)
		var p1: Vector3 = (a.position_track_interpolate(rp, t1) if rp >= 0 else Vector3.ZERO) + a.position_track_interpolate(hp, t1)
		travel = Vector3(p1.x - p0.x, 0.0, p1.z - p0.z)
		d = travel
	else:
		var i := 0
		var tm := t0
		while tm <= t1:
			var fw := Basis(a.rotation_track_interpolate(hr, tm)) * Vector3.BACK
			d += Vector3(fw.x, 0.0, fw.z)
			tm += dt
			i += 1
	var yaw := Clip.turn_to_front(d)
	var out := Clip.cut(a, t0, t1, yaw, loop, str(pk.mode) == "walk")
	return {"anim": out, "from": snappedf(t0, 0.001), "loop": loop, "speedHips": snappedf(travel.length() / maxf(t1 - t0, 1e-3), 0.001),
		"turnDeg": snappedf(rad_to_deg(yaw), 0.1), "cost": snappedf(cost, 0.001), "length": snappedf(t1 - t0, 0.001)}

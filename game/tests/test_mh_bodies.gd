## The first MakeHuman body in the crowd (P2-701, plan P2-697 step 2): the bone map of the MakeHuman game_engine rig
## (game/characters/rig/mh_bone_map.tres) against the 53 bones of game/data/people/mh_bodies.json and Godot's
## SkeletonProfileHumanoid; the built crowd body rig/crowd_bench/mh_male.res (a weight 0 row, P2-943) (tools/characters/crowd_build.mjs): its levels,
## a walk that holds its planted foot, soles on the ground in the stand, and hands laid as the mannequin's in the six
## lineup poses (the palm normal against the mannequin's on the same clip and frame; a MakeHuman hand aimed by the
## forearm alone hung palm up with the fingers curled forward); and the pure measures of crowd_bake.gd.
extends RefCounted

const Bake := preload("res://characters/crowd/crowd_bake.gd")
const Measure := preload("res://characters/crowd/crowd_measure.gd")
const CrowdBodies := preload("res://characters/crowd/crowd_bodies.gd")
const BuildCrowd := preload("res://characters/tools/build_crowd.gd")
const MAP := "res://characters/rig/mh_bone_map.tres"
const TABLE := "res://data/people/mh_bodies.json"
## P2-943: the plain row (weight 0) is built on the bench, rig/crowd_bench
const BUILT := "res://characters/rig/crowd_bench/mh_male.res"
const MANNEQUIN := "res://characters/rig/mannequin_m.scn"
## P2-735: Mixamo only (owner 2026-11-29): the walk is walk_b, the jog and squat Mixamo's (bodies.json mhClips).
const POSES := ["walk_b", "jog", "idle_a", "sit_a", "squat", "wave"]
## Degrees a MakeHuman palm may lie off the mannequin's on the same clip and frame (the bodies' arms differ a little).
const PALM_TOL_DEG := 35.0

var t


func _crowd() -> Dictionary:
	if not ResourceLoader.exists(BUILT):
		return {}
	# P2-702: the clips live in the body's clip file (rig/crowd/mh_male_clips.res)
	return CrowdBodies.with_clips((load(BUILT) as Resource).get_meta("crowd", {}))


func test_bone_map_names_every_game_engine_bone_and_every_required_profile_bone() -> void:
	var map := load(MAP) as BoneMap
	t.ok(map != null and map.profile is SkeletonProfileHumanoid, "mh_bone_map.tres is a BoneMap on SkeletonProfileHumanoid")
	if map == null:
		return
	var table: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(TABLE))
	var names: Array = table.get("boneNames", [])
	t.ok(names.size() == 53, "mh_bodies.json lists 53 game_engine bones (%d)" % names.size())
	var prof := map.profile
	var mapped := {}
	var missing_req := []
	for i in prof.bone_size:
		var pb := prof.get_bone_name(i)
		var sb := map.get_skeleton_bone_name(pb)
		if sb != &"":
			t.ok(not mapped.has(sb), "%s is mapped once (%s)" % [sb, pb])
			mapped[String(sb)] = String(pb)
		elif prof.is_required(i):
			missing_req.append(String(pb))
	var unnamed := names.filter(func(n: String) -> bool: return not mapped.has(n))
	t.ok(unnamed.is_empty(), "53 of 53 game_engine bones named (%d unnamed: %s)" % [unnamed.size(), str(unnamed)])
	t.ok(missing_req.is_empty(), "every required profile bone mapped (%d missing: %s)" % [missing_req.size(), str(missing_req)])
	t.ok(mapped.size() == 53, "the map names 53 bones (%d)" % mapped.size())
	# the profile's parents hold on the rig: a mapped bone's profile parent is the mapped game_engine parent
	var parents: Array = table.get("boneParents", [])
	var by_name := {}
	for k in names.size():
		by_name[str(names[k])] = parents[k]
	for sb: String in mapped:
		var pp: StringName = prof.get_bone_parent(prof.find_bone(StringName(mapped[sb])))
		if pp == &"" or pp == &"Root":
			continue
		var want := String(map.get_skeleton_bone_name(pp))
		var got := str(by_name.get(sb, ""))
		t.ok(want == got, "%s: profile parent %s is %s on the rig (rig parent %s)" % [sb, pp, want, got])


func test_built_body_levels_walk_and_stand() -> void:
	var c := _crowd()
	t.ok(not c.is_empty(), "rig/crowd_bench/mh_male.res is built (node tools/characters/crowd_build.mjs mh_male)")
	if c.is_empty():
		return
	var tris: PackedInt32Array = c.lod_tris
	t.ok(tris.size() == 3 and tris[0] <= 26756 and tris[1] <= 3500 and tris[2] <= 1000, "levels %s triangles (26,756 / 3,500 / 1,000 or less)" % str(tris))
	t.ok(Array(c.lod_to as PackedFloat32Array) == [8.0, 40.0, 135.0], "levels drawn to 8, 40 and 135 m (%s)" % str(c.lod_to))
	t.ok(float(c.weight) == 0.0 and not CrowdBodies.on_street({"weight": c.weight}), "weight 0: the street never draws it")
	t.ok(not bool(c.stand_in) and str(c.paint) == "look" and str(c.sex) == "m", "a real body, painted from looks, male")
	var clips: Dictionary = c.clips
	for id: String in POSES:
		t.ok(clips.has(id), "clip %s is built" % id)
	var walk: Dictionary = clips.get("walk_b", {})
	t.less(float(walk.get("slide", 1.0)), 0.05, "walk_b slides %.1f%% at the planted ball (under 5)" % (float(walk.get("slide", 1.0)) * 100.0))
	t.ok(float(walk.get("speed", 0.0)) > 1.0, "walk_b has its own speed (%.2f m/s)" % float(walk.get("speed", 0.0)))
	var feet: Array = (clips.get("idle_a", {}) as Dictionary).get("feet", [])
	t.ok(feet.size() == 2 and absf(float(feet[0])) <= 0.02 and absf(float(feet[1])) <= 0.02, "both soles within 2 cm of the ground in the stand (%s m)" % str(feet))
	t.near(float(c.rest_height), 1.729, 0.01, "rest height is the manifest's 1.729 m")


func test_hands_lie_as_the_mannequins_in_the_six_poses() -> void:
	var c := _crowd()
	if c.is_empty():
		t.ok(false, "rig/crowd_bench/mh_male.res is built")
		return
	var data: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://data/people/bodies.json"))
	# the table the build bakes for the row (a Mixamo row: build_crowd.gd mh_clips, keys capped by mhFps)
	var table := {}
	for b: Dictionary in data.bodies:
		if str(b.id) == "mh_male":
			table = BuildCrowd.mh_clips(data, b) if bool(b.get("mixamo", false)) else (data.clips as Dictionary).duplicate()
			table.merge(b.get("clips", {}), true)
	var want := {}
	for id: String in POSES:
		want[id] = table[id]
	var top := (load(MANNEQUIN) as PackedScene).instantiate()
	var sk := Bake._skeleton(top)
	var anims := Bake._clips_for(sk, want, false)
	var order := Bake._order(sk)
	var root_xf := Bake._to_root(sk, top)
	for id: String in POSES:
		var a: Animation = anims[id]
		var w: Dictionary = want[id]
		var from := float(w.get("from", 0.0))
		var span := minf(float(w.get("to", a.length)), a.length) - from
		var frames := maxi(2, roundi(span * float(w.get("fps", 24.0))))
		var palms: Array = (c.clips[id] as Dictionary).get("palms", [])
		t.ok(palms.size() == 4, "%s: palms measured at the four quarters (%d)" % [id, palms.size()])
		for at: Dictionary in palms:
			# the frame's time as the bake reads it (cut clips fade their end; the quarters fall before the fade)
			var g := Bake._globals(sk, order, Bake._pose(a, Bake._tracks(a, sk), sk, from + span * float(at.f) / float(frames)))
			for side in ["Left", "Right"]:
				var v: Array = at.l if side == "Left" else at.r
				var man := Measure.palm_normal(sk, g, root_xf, side)
				var deg := rad_to_deg(man.angle_to(Vector3(float(v[0]), float(v[1]), float(v[2]))))
				t.less(deg, PALM_TOL_DEG, "%s frame %d %s palm lies %.0f deg off the mannequin's (under %.0f)" % [id, int(at.f), side, deg, PALM_TOL_DEG])
	var stand: Array = (c.clips.idle_a as Dictionary).get("palm_in", [])
	t.ok(stand.size() == 2 and float(stand[0]) < 45.0 and float(stand[1]) < 45.0, "stand: both palms face the thighs (%s deg off the inward line, under 45)" % str(stand))
	top.free()


func test_walk_slide_and_palm_maths() -> void:
	# a foot planted for half the cycle that moves back exactly at the walk's speed holds still: no slide
	var n := 20
	var dt := 0.05
	var speed := 1.2
	var l := PackedVector3Array()
	var r := PackedVector3Array()
	for f in n:
		# each foot planted for its half (moving back), swinging forward in the other
		var back := 0.3 - speed * dt * float(f % 10)
		var swing := -0.3 + 0.6 * float(f % 10) / 10.0
		l.append(Vector3(0.1, 0.0, back) if f < 10 else Vector3(0.1, 0.1, swing))
		r.append(Vector3(-0.1, 0.0, back) if f >= 10 else Vector3(-0.1, 0.1, swing))
	t.less(Measure.walk_slide(l, r, dt, speed), 0.001, "a foot that moves back at the walk's speed does not slide")
	t.near(Measure.walk_slide(l, r, dt, speed * 2.0), 0.5, 0.15, "played twice as fast the planted foot slips half the way")
	t.ok(Measure.walk_slide(l, r, dt, 0.0) == 0.0, "no speed, no slide")
	# palms: a left hand hanging at +X with the fingers down, the thumb (index side) forward, faces the thigh (-X)
	var nl := Measure.palm_from(Vector3(0.3, 0.8, 0), Vector3(0.3, 0.7, 0), Vector3(0.3, 0.7, 0.03), Vector3(0.3, 0.7, -0.03), "Left")
	t.ok(nl.distance_to(Vector3(-1, 0, 0)) < 1e-4, "left palm faces -X (%s)" % str(nl))
	t.near(Measure.palm_in_deg(nl, "Left"), 0.0, 0.1, "left palm 0 deg off the inward line")
	var nr := Measure.palm_from(Vector3(-0.3, 0.8, 0), Vector3(-0.3, 0.7, 0), Vector3(-0.3, 0.7, 0.03), Vector3(-0.3, 0.7, -0.03), "Right")
	t.ok(nr.distance_to(Vector3(1, 0, 0)) < 1e-4, "right palm faces +X (%s)" % str(nr))
	# palm up (the fault the owner saw) reads 90 deg
	t.near(Measure.palm_in_deg(Vector3(0, 1, 0), "Left"), 90.0, 0.1, "a palm up reads 90 deg")

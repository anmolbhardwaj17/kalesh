## P2-731: the MakeHuman body's shoulders under the Mixamo clips. Owner 2026-11-29 after the motion test video: "mixamo
## seems best but shoulders feel lowered". mh_male rests in an A-pose (upper arms 49 degrees down) with its shoulders
## modelled settled as arms hang; the Mixamo source rests in a T-pose. A clip turns the clavicle from the profile's
## T-pose rest, so played as it is the MakeHuman shoulder settled twice. Here, for the five poses stand, walk, idle,
## talk and wave as the crowd bakes them (crowd_bake.gd _clips_for with the body row's flags), at the clip's quarters:
## the clavicle's lift from the body's own rest against the source's lift from its own clavicle at the same arm hang
## (Mixamo.clavicle_at, the median over every clip), and the shoulder joint's rise from rest against the rise that
## lift gives the body's own clavicle.
extends RefCounted

const Bake := preload("res://characters/crowd/crowd_bake.gd")
const Measure := preload("res://characters/crowd/crowd_measure.gd")
const Mixamo := preload("res://characters/mixamo.gd")
const Retarget := preload("res://characters/tools/lead_retarget.gd")
const MhSources := preload("res://tests/mh_sources.gd")
const SCENE := "res://characters/mh_src/male.fbx"
const BODIES := "res://data/people/bodies.json"
## The five poses of the task and the crowd clip that plays each (bodies.json; the motion test's Mixamo column).
const POSES := {"stand": "idle_c", "walk": "walk_b", "idle": "idle_a", "talk": "talk_a", "wave": "wave"}
const HEIGHT_TOL_M := 0.015
const CLAV_TOL_DEG := 4.0

var t


func _row() -> Dictionary:
	var data: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(BODIES))
	for b: Dictionary in data.bodies:
		if str(b.id) == "mh_male":
			var clips: Dictionary = (data.clips as Dictionary).duplicate()
			clips.merge(b.get("clips", {}), true)
			return {"row": b, "clips": clips}
	return {}


func _rest_globals(sk: Skeleton3D) -> Array:
	var g := []
	for b in sk.get_bone_count():
		g.append(sk.get_bone_global_rest(b))
	return g


func test_shoulders_settle_as_the_mixamo_source_in_five_poses() -> void:
	if MhSources.skip(t, [SCENE], "test_mh_shoulders five poses", "%s is imported (node tools/characters/crowd_build.mjs mh_male, main checkout)" % SCENE):
		return
	var r := _row()
	var row: Dictionary = r.row
	t.ok(bool(row.get("aimShoulders", false)), "mh_male lifts its clavicles in the Mixamo clips (bodies.json aimShoulders)")
	var top := (load(SCENE) as PackedScene).instantiate()
	var sk := Bake._skeleton(top)
	var src := Retarget.source_skeleton(sk, Mixamo.index().get("source", {}).get("offsets", {}))
	var want := {}
	for pose: String in POSES:
		want[POSES[pose]] = r.clips[POSES[pose]]
	var fitted := Bake._clips_for(sk, want, bool(row.get("retarget", false)), bool(row.get("aimHands", false)), bool(row.get("aimShoulders", false)))
	var h := sk.get_bone_rest(sk.find_bone("Hips")).origin.y
	var rest := {}
	var settled := {}
	for side in ["Left", "Right"]:
		rest[side] = Measure.shoulder(sk, _rest_globals(sk), side)
		settled[side] = Mixamo.clavicle_at(Retarget.rest_arm_drop(sk, side), sk)
		print("P2-731 %s: rest arm %.1f deg down, clavicle %.1f deg; source clavicle at that arm %.1f deg, at its T rest %.1f deg; lift %s" % [side, Retarget.rest_arm_drop(sk, side), float(rest[side].elev), float(settled[side]), float(Measure.shoulder(src, _rest_globals(src), side).elev), str(Mixamo.shoulder_lift(sk))])
	var worst_h := 0.0
	var worst_a := 0.0
	for pose: String in POSES:
		var id: String = POSES[pose]
		var w: Dictionary = want[id]
		var a: Animation = fitted[id]
		var raw := Mixamo.clip(str(w.src).trim_prefix("mx:")).duplicate(true) as Animation
		Mixamo.scale_positions(raw, h)
		var from := float(w.get("from", 0.0))
		var span := minf(float(w.get("to", a.length)), a.length) - from
		var line := []
		for f: float in [0.0, 0.25, 0.5, 0.75]:
			var at: float = from + span * f
			var gm := Bake._globals(sk, Bake._order(sk), Bake._pose(a, Bake._tracks(a, sk), sk, at))
			var gs := Bake._globals(src, Bake._order(src), Bake._pose(raw, Bake._tracks(raw, src), src, at))
			for side in ["Left", "Right"]:
				var m := Measure.shoulder(sk, gm, side)
				var s := Measure.shoulder(src, gs, side)
				var r0: Dictionary = rest[side]
				# the clavicle's lift from rest: the body's own against the source's from its settled clavicle
				var lift_mh := float(m.elev) - float(r0.elev)
				var lift_src := float(s.elev) - float(settled[side])
				var da := lift_mh - lift_src
				# the shoulder joint's rise from rest against the rise the source's lift gives the body's own clavicle
				var len_mh := sk.get_bone_rest(sk.find_bone(side + "UpperArm")).origin.length()
				var rise_mh := float(m.rise) - float(r0.rise)
				var rise_want := len_mh * (sin(deg_to_rad(float(r0.elev) + lift_src)) - sin(deg_to_rad(float(r0.elev))))
				var dh := rise_mh - rise_want
				var du := rad_to_deg((m.upper as Vector3).angle_to(s.upper))
				worst_h = maxf(worst_h, absf(dh))
				worst_a = maxf(worst_a, absf(da))
				line.append("%s%.2f %s clavicle lift %.1f/%.1f deg shoulder rise %.1f/%.1f cm (below neck %.1f cm) upper arm %.1f deg" % [pose, f, side[0], lift_mh, lift_src, rise_mh * 100.0, rise_want * 100.0, float(m.neck) * 100.0, du])
				t.less(absf(dh), HEIGHT_TOL_M, "%s at %.2f %s shoulder %.1f cm off the source's (under 1.5)" % [pose, f, side, dh * 100.0])
				t.less(absf(da), CLAV_TOL_DEG, "%s at %.2f %s clavicle %.1f deg off the source's (under 4)" % [pose, f, side, da])
				t.less(du, 1.0, "%s at %.2f %s upper arm %.1f deg off the source's (under 1)" % [pose, f, side, du])
		print("P2-731 shoulders: " + " | ".join(line))
	print("P2-731 shoulders worst: height %.2f cm, clavicle %.2f deg" % [worst_h * 100.0, worst_a])
	src.free()
	top.free()


func test_shoulder_lift_turns_the_clavicle_up_about_the_level_line() -> void:
	# a T-posed left clavicle along +X: a lift of 10 degrees raises its tip, the length stays
	var sk := Skeleton3D.new()
	for n in ["UpperChest", "LeftShoulder", "LeftUpperArm"]:
		sk.add_bone(n)
	sk.set_bone_parent(1, 0)
	sk.set_bone_parent(2, 1)
	sk.set_bone_rest(1, Transform3D(Basis(), Vector3(0.02, 0.1, 0)))
	sk.set_bone_rest(2, Transform3D(Basis(), Vector3(0.15, 0.0, 0)))
	var q: Quaternion = Retarget.shoulder_lifts(sk, {"Left": 10.0}).q["LeftShoulder"]
	var tip := Basis(q) * Vector3(0.15, 0.0, 0)
	t.near(rad_to_deg(asin(tip.normalized().y)), 10.0, 0.01, "the tip rises 10 degrees (%.2f)" % rad_to_deg(asin(tip.normalized().y)))
	t.near(tip.length(), 0.15, 1e-5, "the clavicle keeps its length")
	t.ok(Retarget.shoulder_lifts(sk, {"Left": 0.0}).q.is_empty(), "no lift, no turn")
	sk.free()

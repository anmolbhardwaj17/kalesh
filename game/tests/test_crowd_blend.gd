## The crowd body set (P2-702, plan P2-697 step 3): build-time blends of two MakeHuman bodies and row heights
## (characters/crowd/crowd_blend.gd), the quaternion pose format of crowd_pack.gd (2 texels a bind), the clip file a
## body shares with its outfit rows (crowd_bodies.gd with_clips), and the built set of game/data/people/bodies.json:
## every MakeHuman row's height in its Delhi range, its walk holding the planted foot, its soles on the ground, one
## clip file a body and the size budget of rig/crowd.
extends RefCounted

const Blend := preload("res://characters/crowd/crowd_blend.gd")
const Pack := preload("res://characters/crowd/crowd_pack.gd")
const CrowdBodies := preload("res://characters/crowd/crowd_bodies.gd")
const MhSources := preload("res://tests/mh_sources.gd")
const DATA := "res://data/people/bodies.json"
const MH_SRC := "res://characters/mh_src/"
## rig/crowd may hold this many bytes: 40 MB (P2-702), 55 MB since the outfit rows (P2-703, decisions.md 2026-12-01
## 'rig/crowd budget'; back under 40 when the plain grey rows retire at the swap, plan P2-697 step 10), 68 MB while the
## pack tees are fitted whole (decisions.md 2026-12-02 'P2-707 round 5 budgets', until P2-712's authored garments), 75 MB
## with the kurta rows of the men (P2-712) and the women (P2-777; decisions.md 2026-12-02 'P2-777 rig budget'), 65 MB
## again since P2-778 retired ten rows nothing draws or reads (decisions.md 2026-12-02 'P2-778 rig/crowd back to 65 MB'),
## 68 MB (P2-768 hair mid 0.5 on men's cuts) since the street rows' far level is their middle mesh (P2-768; decisions.md 2026-12-02 'P2-768 far level'),
## 50 MB since the weight 0 rows and the clip files of bodies only they use live in rig/crowd_bench (P2-943; decisions.md
## 2026-12-04 'P2-943 crowd bench folder'): rig/crowd holds only what the street loads.
const BUDGET := 50000000
const Files := preload("res://characters/crowd/crowd_files.gd")

var t


func _data() -> Dictionary:
	return JSON.parse_string(FileAccess.get_file_as_string(DATA))


func test_blend_maths_lerps_rests_and_points_and_keeps_the_parents() -> void:
	var a: Array = [Transform3D(Basis.IDENTITY, Vector3(0, 1, 0)), Transform3D(Basis(Vector3.UP, 0.4), Vector3(0.2, 1.5, 0))]
	var b: Array = [Transform3D(Basis.IDENTITY, Vector3(0, 1.2, 0)), Transform3D(Basis(Vector3.UP, 0.8), Vector3(0.4, 1.9, 0.1))]
	var g := Blend.blend_globals(a, b, 0.5)
	t.ok(g[1].origin.is_equal_approx(Vector3(0.3, 1.7, 0.05)), "a blended head is the mean of the two (%s)" % str(g[1].origin))
	t.near(g[1].basis.get_euler().y, 0.6, 0.0001, "a blended rotation is the slerp")
	var g2 := Blend.blend_globals(a, b, 0.0, 1.1)
	t.ok(g2[0].origin.is_equal_approx(Vector3(0, 1.1, 0)), "a scale moves the heads about the origin, the feet stay on it")
	var loc := Blend.locals(g, PackedInt32Array([-1, 0]))
	t.ok((g[0] * loc[1]).is_equal_approx(g[1]), "a local rest composes back to its global one under its parent")
	var p := Blend.blend_points(PackedVector3Array([Vector3(0, 0, 0), Vector3(1, 2, 0)]), PackedVector3Array([Vector3(2, 0, 0), Vector3(1, 4, 0)]), 0.25, 2.0)
	t.ok(p[0].is_equal_approx(Vector3(1, 0, 0)) and p[1].is_equal_approx(Vector3(2, 5, 0)), "points lerp then scale (%s)" % str(p))
	t.near(Blend.scale_for(1.3766, 1.54), 1.1187, 0.0001, "teen_girl 1.377 m scales 1.119 to 1.54 m")
	t.ok(Blend.scale_for(1.7, 0.0) == 1.0, "no row height keeps the body's own")


func test_vertex_order_is_matched_by_uv_and_a_resplit_quad_passes() -> void:
	# a quad 0 1 2 3 split along 0-2 in A; B lists the same vertices in another order and splits along 1-3
	var uv_a := PackedVector2Array([Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)])
	var idx_a := PackedInt32Array([0, 1, 2, 0, 2, 3])
	var uv_b := PackedVector2Array([Vector2(1, 1), Vector2(0, 1), Vector2(0, 0), Vector2(1, 0)])
	# B's vertex k is A's vertex (k + 2) % 4; triangles 1 2 3 and 1 3 0 of A as B indices
	var idx_b := PackedInt32Array([3, 0, 1, 3, 1, 2])
	var m := Blend.match_order(uv_a, idx_a, uv_b, idx_b)
	t.ok(m.has("perm") and Array(m.perm as PackedInt32Array) == [2, 3, 0, 1], "B's vertices map to A's by UV (%s)" % str(m))
	t.ok(int(m.get("resplit", -1)) == 2, "both of B's triangles are the quad split the other way")
	var off := Blend.match_order(uv_a, idx_a, PackedVector2Array([Vector2(1, 1), Vector2(0, 1), Vector2(0, 0), Vector2(0.5, 0)]), idx_b)
	t.ok(off.has("error"), "a UV A lacks is refused: %s" % str(off.get("error", "")))
	var torn := Blend.match_order(PackedVector2Array([Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1), Vector2(2, 0), Vector2(2, 1)]),
		PackedInt32Array([0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2]),
		PackedVector2Array([Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1), Vector2(2, 0), Vector2(2, 1)]),
		PackedInt32Array([0, 4, 3, 0, 2, 3, 1, 4, 5, 1, 5, 2]))
	t.ok(torn.has("error"), "a triangle across two quads (another topology) is refused: %s" % str(torn.get("error", "")))


func test_quaternion_rows_rebuild_the_matrices_and_follow_on_in_sign() -> void:
	var mats: Array[Transform3D] = [Transform3D(Basis(Vector3(0.3, 1, 0.2).normalized(), 2.1).scaled(Vector3.ONE * 0.98), Vector3(0.1, 1.2, -0.3)),
		Transform3D(Basis.IDENTITY, Vector3(0, 0.9, 0))]
	var data := PackedFloat32Array()
	data.resize(2 * 2 * 4 * 2)
	var last: Array[Quaternion] = [Quaternion.IDENTITY, Quaternion.IDENTITY]
	var err := Pack.write_quat(data, 4, 0, mats, last)
	t.less(err, 0.0001, "a rotation with one scale is rigid for the format (%.6f)" % err)
	var q := Quaternion(data[0], data[1], data[2], data[3])
	var back := Transform3D(Basis(q).scaled(Vector3.ONE * data[7]), Vector3(data[4], data[5], data[6]))
	t.ok(back.is_equal_approx(mats[0]), "the quaternion, translation and scale give the matrix back")
	# the same pose again, its quaternion negated: the next row keeps the sign of the last
	var before := -last[0]
	var neg: Array[Quaternion] = [before, last[1]]
	Pack.write_quat(data, 4, 1, mats, neg)
	t.ok(Quaternion(data[16], data[17], data[18], data[19]).dot(before) > 0.99, "a row's quaternion lies on the side of the row before (no flip between keys)")
	var sheared: Array[Transform3D] = [Transform3D(Basis(Vector3(1, 0, 0), Vector3(0.3, 1, 0), Vector3(0, 0, 1)), Vector3.ZERO)]
	var d2 := PackedFloat32Array()
	d2.resize(8)
	var l2: Array[Quaternion] = [Quaternion.IDENTITY]
	t.ok(Pack.write_quat(d2, 2, 0, sheared, l2) > 0.002, "a sheared matrix is reported (the format cannot hold it)")


func test_a_row_takes_its_clips_from_its_bodys_clip_file() -> void:
	t.ok(CrowdBodies.with_clips({"id": "x", "bones": 1}) == {"id": "x", "bones": 1}, "a row with its clips inline is kept")
	t.ok(not CrowdBodies.with_clips({"id": "x", "clips_file": "res://nowhere_clips.res"}).has("bones"), "a missing clip file gives no clips (the loader reports it)")
	var path := Files.path_of("mh_female")
	if not ResourceLoader.exists(path):
		t.ok(false, "%s is built (node tools/characters/crowd_build.mjs)" % path)
		return
	var c := CrowdBodies.with_clips((load(path) as Resource).get_meta("crowd", {}))
	t.ok(str(c.clips_file).ends_with("mh_female_clips.res") and c.has("bones") and (c.clips as Dictionary).has("idle_a"), "mh_female reads its clips from mh_female_clips.res")
	t.ok(int(c.bone_texels) == 2 and (c.bones as Image).get_width() == int(c.binds) * 2, "a MakeHuman body's poses are 2 texels a bind")


func test_the_male_and_male_heavy_blend_puts_hands_and_feet_on_the_mean() -> void:
	var pa := MH_SRC + "male.fbx"
	var pb := MH_SRC + "male_heavy.fbx"
	if MhSources.skip(t, [pa, pb], "test_crowd_blend male and male_heavy blend", "the MakeHuman sources are imported (node tools/characters/crowd_build.mjs; main checkout only)"):
		return
	var a := (load(pa) as PackedScene).instantiate()
	var b := (load(pb) as PackedScene).instantiate()
	var ska := a.find_child("GeneralSkeleton", true, false) as Skeleton3D
	var skb := b.find_child("GeneralSkeleton", true, false) as Skeleton3D
	var want := {}
	for bone: String in ["LeftHand", "RightHand", "LeftFoot", "RightFoot"]:
		want[bone] = ska.get_bone_global_rest(ska.find_bone(bone)).origin.lerp(skb.get_bone_global_rest(skb.find_bone(bone)).origin, 0.5)
	var r := Blend.apply(a, b, 0.5)
	t.ok(bool(r.ok), "male and male_heavy blend: %s" % str(r.get("error", "")))
	if r.ok:
		for bone: String in want:
			var got := ska.get_bone_global_rest(ska.find_bone(bone)).origin
			t.less(got.distance_to(want[bone]), 0.01, "%s head within 1 cm of the two sources' mean (%.2f mm)" % [bone, got.distance_to(want[bone]) * 1000.0])
		t.near(float(r.height), 1.729, 0.005, "the blend stands 1.729 m like both sources")
	a.free()
	b.free()


func test_every_makehuman_row_is_built_delhi_tall_and_walks_planted() -> void:
	var data := _data()
	var heights: Dictionary = data.get("heights", {})
	# the plain rows (P2-703's outfit rows share their body's clip file: test_mh_dress.gd)
	var rows := (data.bodies as Array).filter(func(b: Dictionary) -> bool: return (b.has("src") or b.has("blend")) and not b.has("outfit"))
	# P2-778: the kid and the muscle woman (no outfit row, nothing reads them) left the 17 delivered bodies' rows, the
	# 75 percent female and the old thin female blend the blends' (decisions.md 2026-12-02 'P2-778 rig/crowd back to 65 MB')
	t.ok(rows.filter(func(b: Dictionary) -> bool: return b.has("src")).size() == 15, "15 delivered bodies are rows")
	t.ok(rows.filter(func(b: Dictionary) -> bool: return b.has("blend")).size() >= 4, "4 or more blends are rows")
	var clip_files := {}
	for b: Dictionary in rows:
		t.ok(float(b.get("weight", 1.0)) == 0.0, "%s keeps weight 0 until the swap (step 10)" % b.id)
		var path := Files.row_path(data, b)
		if not ResourceLoader.exists(path):
			t.ok(false, "%s is built" % path)
			continue
		var c := CrowdBodies.with_clips((load(path) as Resource).get_meta("crowd", {}))
		clip_files[str(c.clips_file)] = true
		var range: Array = heights.get(str(b.get("group", "")), [])
		t.ok(range.size() == 2 and float(c.rest_height) >= float(range[0]) and float(c.rest_height) <= float(range[1]),
			"%s stands %.3f m, in its %s range %s" % [b.id, c.rest_height, b.get("group", "?"), str(range)])
		var walk: Dictionary = (c.clips as Dictionary).get("walk_b", {})
		t.less(float(walk.get("slide", 1.0)), 0.05, "%s: walk_b slides %.1f%% (under 5)" % [b.id, float(walk.get("slide", 1.0)) * 100.0])
		var feet: Array = ((c.clips as Dictionary).get("idle_a", {}) as Dictionary).get("feet", [])
		t.ok(feet.size() == 2 and absf(float(feet[0])) <= 0.02 and absf(float(feet[1])) <= 0.02, "%s: both soles within 2 cm in the stand (%s)" % [b.id, str(feet)])
	t.ok(clip_files.size() == rows.size(), "one clip file a body (%d for %d rows)" % [clip_files.size(), rows.size()])
	var dir := DirAccess.open(str(data.out))
	var total := 0
	if dir != null:
		for f in dir.get_files():
			if f.ends_with(".res"):
				total += FileAccess.open(str(data.out) + f, FileAccess.READ).get_length()
	t.ok(total > 0 and total <= BUDGET, "rig/crowd holds %.2f MB (%.0f or less)" % [total / 1e6, BUDGET / 1e6])


## P2-943: a row's folder and its body's clip file follow its weight: what the street may draw in `out`, a weight 0 row
## and the clip file of a body no street row uses in `benchOut`.
func test_a_weight_0_row_and_a_body_only_it_uses_live_on_the_bench() -> void:
	var d := {"out": "res://s/", "benchOut": "res://b/", "bodies": [{"id": "plain", "weight": 0}, {"id": "plain_o1", "body": "plain"},
		{"id": "lone", "weight": 0}, {"id": "lone_o1", "body": "lone", "weight": 0}, {"id": "old"}]}
	var rows: Array = d.bodies
	t.ok(Files.row_path(d, rows[0]) == "res://b/plain.res", "a weight 0 row is built on the bench (%s)" % Files.row_path(d, rows[0]))
	t.ok(Files.row_path(d, rows[1]) == "res://s/plain_o1.res" and Files.row_path(d, rows[4]) == "res://s/old.res", "a street row (weight 1 or none) is in the street folder")
	t.ok(Files.clips_path(d, "plain") == "res://s/plain_clips.res", "a body a street row wears keeps its clip file in the street folder")
	t.ok(Files.clips_path(d, "lone") == "res://b/lone_clips.res", "a body only weight 0 rows use keeps its clip file on the bench")
	t.ok(Files.files_of(d, rows[2])[0] == "res://b/lone.res", "files_of loads a bench row from the bench")
	var no_bench := {"out": "res://s/", "bodies": [{"id": "x", "weight": 0}]}
	t.ok(Files.row_path(no_bench, no_bench.bodies[0]) == "res://s/x.res", "with no benchOut every row stays in out")


## P2-943: every built file of the two folders is where its row puts it (node tools/characters/crowd_build.mjs --relocate
## moves a row whose weight changed), and every row of bodies.json is built.
func test_every_built_file_lives_in_its_folder() -> void:
	var data := _data()
	t.ok(str(data.get("benchOut", "")) == "res://characters/rig/crowd_bench/", "bodies.json names the bench folder")
	var home := {}
	for b: Dictionary in data.bodies:
		home[Files.row_path(data, b)] = true
		home[Files.clips_path(data, str(b.get("body", b.id)))] = true
		t.ok(ResourceLoader.exists(Files.row_path(data, b)), "%s is built in its folder (%s)" % [b.id, Files.row_path(data, b)])
	var stray: Array[String] = []
	var bench := 0
	for dir: String in [str(data.out), str(data.benchOut)]:
		for f: String in DirAccess.get_files_at(dir):
			if f.ends_with(".res") and not home.has(dir + f):
				stray.append(dir + f)
			if dir == str(data.benchOut) and f.ends_with(".res"):
				bench += FileAccess.open(dir + f, FileAccess.READ).get_length()
	t.ok(stray.is_empty(), "no built file outside its row's folder or of no row: %s" % str(stray))
	t.ok(bench > 0, "rig/crowd_bench holds %.2f MB (weight 0 rows, not loaded on the street)" % (bench / 1e6))

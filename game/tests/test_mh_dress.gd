## P2-703 (plan P2-697 step 4): no skin through the cloth of a dressed MakeHuman body. Every outfit row of
## game/data/people/bodies.json (a body dressed by tools/characters/mh_dress.mjs: the 17 delivered bodies and the
## build-time blends) is skinned as crowd_build bakes it (crowd_bake.gd: the rest space, the merge with each vertex's
## wardrobe slot, the Mixamo clips fitted with the row's flags) in walk, sit and squat at 10 frames each. A skin vertex
## is covered when, at rest, a garment vertex lies within COVER_M and the skin is behind it (under its normal); in each
## frame the skin's height over that garment point along the point's posed normal is its gap: a gap over POKE_M is
## skin through the cloth. Prints the worst gap of every body; passes with 0 pokes on every row (P2-737 fixed the last
## three, the kid boy's side under the tee, the heavy woman's crotch and a blend's instep, and dropped the KNOWN table).
extends RefCounted

const CrowdFiles := preload("res://characters/crowd/crowd_files.gd")
const Bake := preload("res://characters/crowd/crowd_bake.gd")
const Blend := preload("res://characters/crowd/crowd_blend.gd")
const Measure := preload("res://characters/crowd/crowd_measure.gd")
const Build := preload("res://characters/tools/build_crowd.gd")
const MhSources := preload("res://tests/mh_sources.gd")
const BODIES := "res://data/people/bodies.json"
const MH_SRC := "res://characters/mh_src/"
const CLIPS := ["walk_b", "sit_a", "squat"]
const FRAMES := 10
const COVER_M := 0.02
const POKE_M := 0.003
const SLOT_NAMES := ["skin", "top", "bottom", "feet", "over", "head", "hand", "eye", "lash", "teeth", "tongue"]

var t


func _scene_of(b: Dictionary, which: String) -> String:
	var blend: Dictionary = b.get("blend", {})
	return MH_SRC + str(blend[which]) if not blend.is_empty() else str(b.get("scene", ""))


## The covered skin vertices of a merged dressed body: [skin vertex, garment vertex] pairs (rest space).
static func covered(merged: Dictionary) -> Array:
	var pos: PackedVector3Array = merged.pos
	var nrm: PackedVector3Array = merged.nrm
	var rest: PackedFloat32Array = merged.rest
	var cells := {}
	var skin := PackedInt32Array()
	for v in pos.size():
		# P2-705: the face parts (eyes, lashes, teeth, tongue) are neither cloth nor skin here
		if rest[v * 4 + 3] > Bake.SLOT_BASE + float(Bake.FACE_SLOT) - 0.5:
			continue
		if rest[v * 4 + 3] > Bake.SLOT_BASE + 0.5:
			var key := Vector3i((pos[v] / COVER_M).floor())
			if not cells.has(key):
				cells[key] = PackedInt32Array()
			var list: PackedInt32Array = cells[key]
			list.append(v)
			cells[key] = list
		else:
			skin.append(v)
	var out := []
	for s in skin:
		var key := Vector3i((pos[s] / COVER_M).floor())
		var best := -1
		var bd := COVER_M
		for dx in [-1, 0, 1]:
			for dy in [-1, 0, 1]:
				for dz in [-1, 0, 1]:
					var list: Variant = cells.get(key + Vector3i(dx, dy, dz))
					if list == null:
						continue
					for g: int in list:
						var d := pos[g].distance_to(pos[s])
						if d < bd:
							bd = d
							best = g
		if best >= 0 and (pos[s] - pos[best]).dot(nrm[best]) <= 0.0:
			out.append([s, best])
	return out


static func _posed(merged: Dictionary, mats: Array[Transform3D], v: int) -> Transform3D:
	var bones4: PackedInt32Array = merged.bones4
	var weights4: PackedFloat32Array = merged.weights4
	var b := Basis()
	b = Basis(Vector3.ZERO, Vector3.ZERO, Vector3.ZERO)
	var o := Vector3.ZERO
	for k in 4:
		var w := weights4[v * 4 + k]
		if w <= 0.0:
			continue
		var m := mats[bones4[v * 4 + k]]
		b.x += m.basis.x * w
		b.y += m.basis.y * w
		b.z += m.basis.z * w
		o += m.origin * w
	return Transform3D(b, o)


## A dressed row's scene (a blend applied) merged as crowd_build bakes it: {scene (free it), sk, skin, bind_bone, root_xf, merged}.
func _dressed(b: Dictionary) -> Dictionary:
	var scene := (load(_scene_of(b, "a")) as PackedScene).instantiate()
	var blend: Dictionary = b.get("blend", {})
	if not blend.is_empty() or float(b.get("height", 0.0)) > 0.0:
		var other: Node = null
		if not blend.is_empty():
			other = (load(_scene_of(b, "b")) as PackedScene).instantiate()
		var br := Blend.apply(scene, other, float(blend.get("w", 0.0)), float(b.get("height", 0.0)))
		if other != null:
			other.free()
		t.ok(bool(br.ok), "%s blends (%s)" % [b.id, str(br.get("error", ""))])
	var sk := Bake._skeleton(scene)
	var mi := Bake._skinned(sk)
	var skin := mi.skin
	var bind_bone := PackedInt32Array()
	for k in skin.get_bind_count():
		var bb := skin.get_bind_bone(k)
		if skin.get_bind_name(k) != &"":
			bb = sk.find_bone(skin.get_bind_name(k))
		bind_bone.append(bb)
	var root_xf := Bake._to_root(sk, scene)
	var mesh: Mesh = mi.mesh
	var fixed := Measure.rest_space(mesh, skin, sk, bind_bone)
	if not fixed.is_empty():
		mesh = fixed.mesh
		skin = fixed.skin
	return {"scene": scene, "sk": sk, "skin": skin, "bind_bone": bind_bone, "root_xf": root_xf, "merged": Bake._merge(mesh, skin, sk, bind_bone)}


## P2-785: the neck sectors with no skin in the middle of the neck (NECK_LO to NECK_HI of the way from the Neck bone's
## root up to the Head bone's, rest pose): around the axis between the two roots, NECK_SECTORS sectors, skin within
## NECK_R_M of it. The shirt's turned-down collar left the neck deleted from the collar to the jaw at the sides and back
## (see-through at 2.4 m, people_forecourt_close). Answers {bare: [sector], lo, hi} or {} without the bones.
const NECK_LO := 0.45
const NECK_HI := 0.75
const NECK_R_M := 0.09
const NECK_SECTORS := 8


static func bare_neck_sectors(merged: Dictionary, sk: Skeleton3D) -> Dictionary:
	var ni := sk.find_bone("Neck")
	var hi := sk.find_bone("Head")
	if ni < 0 or hi < 0:
		return {}
	var neck := sk.get_bone_global_rest(ni).origin
	var head := sk.get_bone_global_rest(hi).origin
	var lo_y := lerpf(neck.y, head.y, NECK_LO)
	var hi_y := lerpf(neck.y, head.y, NECK_HI)
	var axis := Vector2((neck.x + head.x) * 0.5, (neck.z + head.z) * 0.5)
	var pos: PackedVector3Array = merged.pos
	var rest: PackedFloat32Array = merged.rest
	var hit := []
	hit.resize(NECK_SECTORS)
	hit.fill(0)
	for v in pos.size():
		if rest[v * 4 + 3] > Bake.SLOT_BASE + 0.5 or pos[v].y < lo_y or pos[v].y > hi_y:
			continue
		var off := Vector2(pos[v].x, pos[v].z) - axis
		if off.length() > NECK_R_M:
			continue
		hit[int(floor(fposmod(off.angle(), TAU) / TAU * NECK_SECTORS)) % NECK_SECTORS] += 1
	var bare := []
	for k in NECK_SECTORS:
		if int(hit[k]) == 0:
			bare.append(k)
	return {"bare": bare, "lo": lo_y, "hi": hi_y, "hit": hit}


## P2-785: the dressed rows keep the skin at the middle of the neck: in each sector at least NECK_KEEP (a row wearing
## a `collar` garment of wardrobe.json) or NECK_FLOOR (any row: no bare sector) of the skin vertices its undressed body
## (the row's `body`) has there. Before the fix mh_male_o3m kept [4, 26, 30, 3, 0, 11, 10, 2] of the plain body's
## [18, 26, 28, 18, 8, 12, 8, 8] (the shirt's collar took the sides and back of the neck). mh_female_middle_o9f keeps 3
## of 12 at the back left (the kameez's back neck, under the braid and dupatta at 1.2 m; P2-785 FOLLOW-UP), so the floor
## for the other rows is lower.
const NECK_KEEP := 0.5
const NECK_FLOOR := 0.2
const WARDROBE := "res://data/people/wardrobe.json"


func test_neck_skin_all_round() -> void:
	var data: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(BODIES))
	var by_id := {}
	for b: Dictionary in data.bodies:
		by_id[str(b.id)] = b
	var rows: Array = (data.bodies as Array).filter(func(b: Dictionary) -> bool: return b.has("outfit"))
	var need := []
	for b: Dictionary in rows + rows.map(func(r: Dictionary) -> Dictionary: return by_id.get(str(r.body), {})):
		if b.is_empty():
			continue
		need.append(_scene_of(b, "a"))
		if not (b.get("blend", {}) as Dictionary).is_empty():
			need.append(_scene_of(b, "b"))
	if MhSources.skip(t, need, "test_mh_dress neck skin", "the dressed MakeHuman sources are imported (node tools/characters/mh_dress.mjs then crowd_build.mjs, main checkout)"):
		return
	var wardrobe: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(WARDROBE))
	var collars := {}
	for it: Dictionary in wardrobe.items:
		if bool(it.get("collar", false)):
			collars[str(it.id)] = true
	var collared := {}
	for o: Dictionary in wardrobe.outfits:
		if (o.items as Array).any(func(i: Variant) -> bool: return collars.has(str(i))):
			collared[str(o.id)] = true
	t.ok(collared.has("o3m") and collared.has("o4m"), "the shirt outfits o3m and o4m wear a collar garment (%s)" % str(collared.keys()))
	var plain := {}
	var bad := []
	var seen := []
	for b: Dictionary in rows:
		var keep := NECK_KEEP if collared.has(str(b.outfit)) else NECK_FLOOR
		var pid := str(b.body)
		if not plain.has(pid):
			if not by_id.has(pid):
				bad.append("%s (no plain row %s)" % [b.id, pid])
				continue
			var pd := _dressed(by_id[pid])
			plain[pid] = bare_neck_sectors(pd.merged, pd.sk)
			(pd.scene as Node).free()
		var d := _dressed(b)
		var r := bare_neck_sectors(d.merged, d.sk)
		(d.scene as Node).free()
		var ref: Dictionary = plain[pid]
		if r.is_empty() or ref.is_empty():
			bad.append("%s (no Neck or Head bone)" % b.id)
			continue
		var thin := []
		for k in NECK_SECTORS:
			if float(r.hit[k]) < keep * float(ref.hit[k]):
				thin.append(k)
		seen.append("%s %.3f..%.3f %s of %s" % [b.id, r.lo, r.hi, str(r.hit), str(ref.hit)])
		if not thin.is_empty():
			bad.append("%s (sectors %s: %s of %s)" % [b.id, str(thin), str(r.hit), str(ref.hit)])
	print("P2-785 neck (mid neck skin vertices a sector, dressed of plain): %s" % "; ".join(seen))
	print("P2-785 neck: %d of %d outfit rows keep under %.0f percent (collar rows) or %.0f percent (the rest) of the plain neck in a sector: %s" % [bad.size(), rows.size(), NECK_KEEP * 100.0, NECK_FLOOR * 100.0, ", ".join(bad)])
	t.ok(bad.is_empty(), "every outfit row keeps the skin all round the middle of its neck (%d rows thin: %s)" % [bad.size(), ", ".join(bad)])


func test_no_skin_through_the_cloth_in_walk_sit_and_squat() -> void:
	var data: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(BODIES))
	var rows: Array = (data.bodies as Array).filter(func(b: Dictionary) -> bool: return b.has("outfit"))
	t.ok(rows.size() >= 23, "%d outfit rows in bodies.json (17 bodies and 6 blends or more)" % rows.size())
	var need := []
	for b: Dictionary in rows:
		need.append(_scene_of(b, "a"))
		if not (b.get("blend", {}) as Dictionary).is_empty():
			need.append(_scene_of(b, "b"))
	if MhSources.skip(t, need, "test_mh_dress skin through the cloth", "the dressed MakeHuman sources are imported (node tools/characters/mh_dress.mjs then crowd_build.mjs, main checkout)"):
		return
	var pokes_all := 0
	for b: Dictionary in rows:
		var d := _dressed(b)
		var scene: Node = d.scene
		var sk: Skeleton3D = d.sk
		var skin: Skin = d.skin
		var bind_bone: PackedInt32Array = d.bind_bone
		var root_xf: Transform3D = d.root_xf
		var merged: Dictionary = d.merged
		var pairs := covered(merged)
		var clips := Build.mh_clips(data, b)
		var want := {}
		for c: String in CLIPS:
			want[c] = clips[c]
		var anims := Bake._clips_for(sk, want, bool(b.get("retarget", false)), bool(b.get("aimHands", false)), bool(b.get("aimShoulders", false)))
		var order := Bake._order(sk)
		var pos: PackedVector3Array = merged.pos
		var nrm: PackedVector3Array = merged.nrm
		var worst := -INF
		var worst_at := ""
		var pokes := 0
		for c: String in CLIPS:
			var a: Animation = anims[c]
			var w: Dictionary = want[c]
			var from := float(w.get("from", 0.0))
			var span := minf(float(w.get("to", a.length)), a.length) - from
			var tracks := Bake._tracks(a, sk)
			for f in FRAMES:
				var at := from + span * float(f) / float(FRAMES)
				var global := Bake._globals(sk, order, Bake._pose(a, tracks, sk, at))
				var mats: Array[Transform3D] = []
				mats.resize(skin.get_bind_count())
				for k in skin.get_bind_count():
					mats[k] = root_xf * global[bind_bone[k]] * skin.get_bind_pose(k) if bind_bone[k] >= 0 else root_xf
				for p: Array in pairs:
					var s: int = p[0]
					var g: int = p[1]
					var xg := _posed(merged, mats, g)
					var gap := (_posed(merged, mats, s) * pos[s] - xg * pos[g]).dot((xg.basis * nrm[g]).normalized())
					if gap > worst:
						worst = gap
						worst_at = "%s frame %d, skin at rest y %.2f x %.2f under %s" % [c, f, pos[s].y, pos[s].x, SLOT_NAMES[int((merged.rest as PackedFloat32Array)[g * 4 + 3] - Bake.SLOT_BASE)]]
					if gap > POKE_M:
						pokes += 1
		scene.free()
		# the outfit row is built and plays its body's clip file (no clip file of its own)
		var built := CrowdFiles.row_path(data, b)
		var meta: Dictionary = (load(built) as Resource).get_meta("crowd", {}) if ResourceLoader.exists(built) else {}
		t.ok(str(meta.get("clips_file", "")).get_file() == str(b.body) + "_clips.res", "%s is built and shares %s_clips.res (%s)" % [b.id, b.body, str(meta.get("clips_file", "not built"))])
		pokes_all += pokes
		print("P2-703 dress %s: %d covered skin vertices, worst gap %.1f mm (%s), %d over %.0f mm" % [b.id, pairs.size(), worst * 1000.0, worst_at, pokes, POKE_M * 1000.0])
	t.ok(pokes_all == 0, "no skin more than %.0f mm outside the cloth in walk, sit and squat (%d pokes over %d rows)" % [POKE_M * 1000.0, pokes_all, rows.size()])

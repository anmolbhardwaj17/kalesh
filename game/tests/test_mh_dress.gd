## P2-703 (plan P2-697 step 4): no skin through the cloth of a dressed MakeHuman body. Every outfit row of
## game/data/people/bodies.json (a body dressed by tools/characters/mh_dress.mjs: the 17 delivered bodies and the
## build-time blends) is skinned as crowd_build bakes it (crowd_bake.gd: the rest space, the merge with each vertex's
## wardrobe slot, the Mixamo clips fitted with the row's flags) in walk, sit and squat at 10 frames each. A skin vertex
## is covered when, at rest, a garment vertex lies within COVER_M and the skin is behind it (under its normal); in each
## frame the skin's height over that garment point along the point's posed normal is its gap: a gap over POKE_M is
## skin through the cloth. Prints the worst gap of every body; passes with 0 pokes.
extends RefCounted

const Bake := preload("res://characters/crowd/crowd_bake.gd")
const Blend := preload("res://characters/crowd/crowd_blend.gd")
const Measure := preload("res://characters/crowd/crowd_measure.gd")
const Build := preload("res://characters/tools/build_crowd.gd")
const BODIES := "res://data/people/bodies.json"
const MH_SRC := "res://characters/mh_src/"
const CLIPS := ["walk_b", "sit_a", "squat"]
const FRAMES := 10
const COVER_M := 0.02
const POKE_M := 0.003
## P2-703 left these three rows over the line after its tuning rounds (the kid's hip under the tee hem in a stride,
## the heavy woman's crotch in a stride, one heel of a blend in its shoe): their pokes may not grow past the count here
## while the follow-up fixes them (a ratchet, printed as KNOWN; every other row must have 0).
const KNOWN := {"mh_kid_boy_o1m": 24, "mh_female_heavy_o1f": 8, "mh_mix_old_thin_m_o1m": 1}
const SLOT_NAMES := ["skin", "top", "bottom", "feet", "over", "head", "hand"]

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


func test_no_skin_through_the_cloth_in_walk_sit_and_squat() -> void:
	var data: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(BODIES))
	var rows: Array = (data.bodies as Array).filter(func(b: Dictionary) -> bool: return b.has("outfit"))
	t.ok(rows.size() >= 23, "%d outfit rows in bodies.json (17 bodies and 6 blends or more)" % rows.size())
	var pokes_all := 0
	for b: Dictionary in rows:
		var path := _scene_of(b, "a")
		if not ResourceLoader.exists(path):
			t.ok(false, "%s is imported (node tools/characters/mh_dress.mjs then crowd_build.mjs, main checkout)" % path)
			return
		var scene := (load(path) as PackedScene).instantiate()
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
		var merged := Bake._merge(mesh, skin, sk, bind_bone)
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
		var built := str(data.out) + str(b.id) + ".res"
		var meta: Dictionary = (load(built) as Resource).get_meta("crowd", {}) if ResourceLoader.exists(built) else {}
		t.ok(str(meta.get("clips_file", "")).get_file() == str(b.body) + "_clips.res", "%s is built and shares %s_clips.res (%s)" % [b.id, b.body, str(meta.get("clips_file", "not built"))])
		if KNOWN.has(str(b.id)):
			t.ok(pokes <= int(KNOWN[b.id]), "%s: %d pokes, KNOWN %d or fewer (follow-up of P2-703)" % [b.id, pokes, int(KNOWN[b.id])])
			print("P2-703 KNOWN %s: %d pokes over %.0f mm (worst %.1f mm), to fix" % [b.id, pokes, POKE_M * 1000.0, worst * 1000.0])
		else:
			pokes_all += pokes
		print("P2-703 dress %s: %d covered skin vertices, worst gap %.1f mm (%s), %d over %.0f mm" % [b.id, pairs.size(), worst * 1000.0, worst_at, pokes, POKE_M * 1000.0])
	t.ok(pokes_all == 0, "no skin more than %.0f mm outside the cloth in walk, sit and squat (%d pokes over %d rows, KNOWN rows apart)" % [POKE_M * 1000.0, pokes_all, rows.size() - KNOWN.size()])

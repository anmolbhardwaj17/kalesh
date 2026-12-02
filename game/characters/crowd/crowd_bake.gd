## The bake of a crowd body (P2-162, offline: run by characters/tools/build_crowd.gd and by the tests, never by the
## game). A body is a skinned humanoid on the profile bone names (game/data/people/bodies.json). The bake turns it into
## what crowd_body.gdshader draws for every person of that body in one call:
##   meshes   the body at the detail levels of `lods`, one surface each: VERTEX, NORMAL, UV when the model has one,
##            CUSTOM0 the rest position and the arm share (the clothes painter's inputs, as rig/lead_look.gdshader),
##            CUSTOM1 the four skin bind indices (RGBA8), CUSTOM2 three bone weights and the body region / 8 (RGBA8;
##            the fourth weight is the rest to 1). No vertex colour: the instance colour carries clip data.
##   bones    an RGBAH image, one row a pose: texel (bind * 3 + r) holds row r of that bind's 3 x 4 skinning matrix
##            (bone pose times bind pose, in the model's root space). Each clip is `frames` rows from its `row`, plus
##            one more row equal to its first, so the shader's linear filter loops without a seam.
##   clips    id -> {row, frames, fps, len, kind, tags, ground (m: the lowest sole over the clip, the model is lowered
##            by it), speed (m/s at scale 1: a walk's own ground speed, read from the planted ball of the foot), seat (m: a sit's
##            hip underside over its soles; P2-701: slide, a walk's planted ball slip as a share of the distance; feet,
##            each sole over the ground in the first pose; palms, [{f, l, r}] the palm normals at the clip's quarters;
##            palm_in, each palm's degrees off the line to the body's middle in the first pose)}
## Poses are read from the clips' tracks directly (no AnimationPlayer); the Root bone is left at rest, so a clip that
## travels is baked in place.
extends RefCounted

const Mixamo := preload("res://characters/mixamo.gd")
const Retarget := preload("res://characters/tools/lead_retarget.gd")
const Parts := preload("res://characters/crowd/crowd_parts.gd")
const Measure := preload("res://characters/crowd/crowd_measure.gd")
## How the poses and meshes are packed for crowd_body.gdshader (P2-702 split out of this file).
const Pack := preload("res://characters/crowd/crowd_pack.gd")
const P := "%GeneralSkeleton:"
const UAL := "res://characters/rig/ual_clips.res"
const LOCO := "res://characters/rig/loco_clips.res"
## P2-727: the CMU motion test library (cmu_clip.gd for_skeleton).
const Cmu := preload("res://characters/tools/cmu_clip.gd")
const MANNEQUIN := "res://characters/rig/mannequin_m.scn"
## Seconds of a cut's end that fade into the pose before its start, so the cut loops.
const CUT_FADE_S := 0.5
## Body regions by the bone a vertex follows most (the same table as tools/build_humanoid.gd).
const REGIONS := {"head": 0, "torso": 1, "hips": 2, "arm": 3, "hand": 4, "leg": 5, "foot": 6}
## P2-703: the rest w of a dressed body's vertex is SLOT_BASE plus its wardrobe slot (crowd_body.gdshader, wardrobe.json slots).
const SLOT_BASE := 10.0
## P2-705: a dressed body's colour red holds its slot / SLOT_SCALE (mh_dress_blender.py); slots from FACE_SLOT on are
## the face parts (7 eye, 8 lash, 9 teeth, 10 tongue), drawn only by the first (near) level.
const SLOT_SCALE := 16.0
const FACE_SLOT := 7
## P2-706: the hair styles' slot (mh_dress_blender.py) and the share of a slot their style index takes in the rest's w;
## hair is its own surface of the near and mid levels (crowd_hair.gdshader, alpha scissor), never of the body's
const HAIR_SLOT := 11
const HAIR_STYLE_K := 32.0
## the mid level's hair shell: this share of the near level's hair triangles (the engine's simplifier); a style's own
## hair.json `mid` wins (P2-768: the men's cuts at 0.3 read as spikes over skin and jumped at the 8 m line)
const HAIR_MID := 0.3


## The body of `scene` (an instantiated model) baked with `clips` (bodies.json `clips`) and `lods`
## ([{tris, to}]). Answers {ok, error, meshes: [ArrayMesh], bones: Image, clips: {}, binds, rest_height, lod_tris,
## lod_to}. `retarget`: the model keeps its own rest (a lead, an owner model): its limbs are aimed at the clips' source.
## `opts` (P2-650, stand-in bodies painted from looks): {parts: true, eye, sex} smooths the mannequin's cloth normals and
## adds the near detail of crowd_parts.gd (a long top's skirt, bun, braid, nose, ears).
static func bake(scene: Node, clips: Dictionary, lods: Array, retarget := false, opts := {}) -> Dictionary:
	var sk := _skeleton(scene)
	if sk == null:
		return {"ok": false, "error": "no Skeleton3D named GeneralSkeleton in the model"}
	var mi := _skinned(sk)
	if mi == null or mi.skin == null or mi.mesh == null:
		return {"ok": false, "error": "no skinned MeshInstance3D under the skeleton"}
	var skin := mi.skin
	var binds := skin.get_bind_count()
	var bind_bone := PackedInt32Array()
	for k in binds:
		var b := skin.get_bind_bone(k)
		var bname := skin.get_bind_name(k)
		if bname != &"":
			b = sk.find_bone(bname)
		bind_bone.append(b)
	var root_xf := _to_root(sk, scene)
	var src_mesh: Mesh = mi.mesh
	# P2-701: a model whose mesh is not stored in its skeleton's rest space (the MakeHuman FBX keeps centimetres and
	# Z up in the vertices and the turn in the bind poses) is first skinned into it, so the painter's rest inputs,
	# the regions and the heights read metres with Y up like the mannequin's
	var fixed := Measure.rest_space(src_mesh, skin, sk, bind_bone)
	if not fixed.is_empty():
		src_mesh = fixed.mesh
		skin = fixed.skin
	var merged := _merge(src_mesh, skin, sk, bind_bone)
	if not merged.ok:
		return merged
	var anims := _clips_for(sk, clips, retarget, bool(opts.get("hands", false)), bool(opts.get("shoulders", false)))
	if anims.has("error"):
		return {"ok": false, "error": anims.error}
	# rows of every clip
	var rows := 0
	var table := {}
	for id: String in clips:
		var c: Dictionary = clips[id]
		var a: Animation = anims[id]
		var from := float(c.get("from", 0.0))
		var to := minf(float(c.get("to", a.length)), a.length)
		var fps := float(c.get("fps", 24.0))
		var frames := maxi(2, roundi((to - from) * fps))
		table[id] = {"row": rows, "frames": frames, "fps": fps, "len": to - from, "from": from, "kind": str(c.get("kind", "stand")),
			"tags": c.get("tags", []), "cut": c.has("from") or c.has("to"), "src": str(c.src)}
		rows += frames + 1
	# P2-702: `quat` (a MakeHuman row) stores each bind's matrix as a rotation quaternion and its translation with the
	# uniform scale in w (2 texels a bind, not 3: the clip files of 24 bodies fit the size budget); crowd_body.gdshader
	# rebuilds the matrix (uniform bone_quat). The signs of a bind's quaternions follow on along a clip, so the linear
	# filter between keys is a normalised lerp.
	var quat := bool(opts.get("quat", false))
	var texels := 2 if quat else 3
	var width := binds * texels
	var rigid_err := 0.0
	var data := PackedFloat32Array()
	data.resize(width * rows * 4)
	var order := _order(sk)
	var foot: PackedInt32Array = merged.by_region[REGIONS.foot]
	var hips: PackedInt32Array = merged.by_region[REGIONS.hips]
	# the ball of each foot (the toes bone; the ankle where a model has none): what stays put while a foot is planted
	# P2-701: each foot's own sole (a rest x left or right of the middle: the models face +Z, their left is +X)
	var pos_all: PackedVector3Array = merged.pos
	var sole_l := PackedInt32Array()
	var sole_r := PackedInt32Array()
	for v in foot:
		if pos_all[v].x >= 0.0:
			sole_l.append(v)
		else:
			sole_r.append(v)
	var lf := sk.find_bone("LeftToes") if sk.find_bone("LeftToes") >= 0 else sk.find_bone("LeftFoot")
	var rf := sk.find_bone("RightToes") if sk.find_bone("RightToes") >= 0 else sk.find_bone("RightFoot")
	for id: String in table:
		var e: Dictionary = table[id]
		var a: Animation = anims[id]
		var tracks := _tracks(a, sk)
		var last_q: Array[Quaternion] = []
		last_q.resize(binds)
		last_q.fill(Quaternion.IDENTITY)
		var first: Array[Transform3D] = []
		var lows := PackedFloat32Array()
		var seat := INF
		var feet_l := PackedVector3Array()
		var feet_r := PackedVector3Array()
		var soles := Vector2(-INF, -INF)
		for f in int(e.frames):
			var t := float(e.from) + float(e.len) * float(f) / float(e.frames)
			var pose := _pose(a, tracks, sk, t)
			if bool(e.cut):
				# the cut's end fades into what played before its start (or into its first pose), so it loops
				var left := float(e.len) * (1.0 - float(f) / float(e.frames))
				if left < CUT_FADE_S:
					var before := maxf(0.0, float(e.from) - left)
					pose = _mix(pose, _pose(a, tracks, sk, before), 1.0 - left / CUT_FADE_S)
			var global := _globals(sk, order, pose)
			var mats: Array[Transform3D] = []
			mats.resize(binds)
			for k in binds:
				mats[k] = root_xf * global[bind_bone[k]] * skin.get_bind_pose(k) if bind_bone[k] >= 0 else root_xf
			if quat:
				rigid_err = maxf(rigid_err, Pack.write_quat(data, width, int(e.row) + f, mats, last_q))
				if f == 0:
					first = mats.duplicate()
			else:
				Pack.write(data, width, int(e.row) + f, mats)
				if f == 0:
					Pack.write(data, width, int(e.row) + int(e.frames), mats)
			lows.append(_lowest(merged, mats, foot))
			if f == 0 and not sole_l.is_empty() and not sole_r.is_empty():
				soles = Vector2(_lowest(merged, mats, sole_l), _lowest(merged, mats, sole_r))
			# P2-701: the palms at the quarters of the clip (frames 0, n/4, n/2, 3n/4), checked against the mannequin's
			if f % maxi(1, int(e.frames) / 4) == 0 and f / maxi(1, int(e.frames) / 4) < 4:
				var pl := Measure.palm_normal(sk, global, root_xf, "Left")
				var pr := Measure.palm_normal(sk, global, root_xf, "Right")
				if f == 0:
					e["palms"] = []
					e["palm_in"] = [Measure.palm_in_deg(pl, "Left"), Measure.palm_in_deg(pr, "Right")]
				(e.palms as Array).append({"f": f, "l": [snappedf(pl.x, 0.001), snappedf(pl.y, 0.001), snappedf(pl.z, 0.001)],
					"r": [snappedf(pr.x, 0.001), snappedf(pr.y, 0.001), snappedf(pr.z, 0.001)]})
			if str(e.kind) in ["sit", "squat"]:
				seat = minf(seat, _lowest(merged, mats, hips))
			if lf >= 0 and rf >= 0:
				feet_l.append((root_xf * global[lf]).origin)
				feet_r.append((root_xf * global[rf]).origin)
		# the loop row (the first pose again) with its signs following on from the last frame's
		if quat and not first.is_empty():
			Pack.write_quat(data, width, int(e.row) + int(e.frames), first, last_q)
		# the ground of a clip is where its soles stand most of the time (the median of the lowest sole point a frame:
		# a toe that dips at push off does not lift the whole walk)
		lows.sort()
		var low := lows[lows.size() / 2]
		e["ground"] = snappedf(low, 0.0001)
		e["speed"] = snappedf(Measure.walk_speed(feet_l, feet_r, float(e.len) / float(e.frames)), 0.001) if str(e.kind) == "walk" else 0.0
		# P2-701: how far the planted ball of the foot slips (a share of the distance walked) and each sole's height over
		# the clip's ground in its first pose (m)
		e["slide"] = snappedf(Measure.walk_slide(feet_l, feet_r, float(e.len) / float(e.frames), float(e.speed)), 0.0001) if str(e.kind) == "walk" else 0.0
		e["feet"] = [snappedf(soles.x - low, 0.0001), snappedf(soles.y - low, 0.0001)] if soles.x > -INF else []
		e["seat"] = snappedf(seat - low, 0.001) if seat < INF else 0.0
		e.erase("cut")
		e.erase("from")
	if quat and rigid_err > 0.002:
		return {"ok": false, "error": "a skinning matrix is not a rotation with one scale (error %.4f): the quaternion format cannot hold it" % rigid_err}
	var img := Image.create_from_data(width, rows, false, Image.FORMAT_RGBAF, data.to_byte_array())
	img.convert(Image.FORMAT_RGBAH)
	var meshes: Array[ArrayMesh] = []
	var lod_tris := PackedInt32Array()
	var lod_to := PackedFloat32Array()
	var parts := {}
	if bool(opts.get("parts", false)):
		_smooth_cloth(merged)
	var levels := _lods(merged, lods, bool(opts.get("cap", false)))
	if bool(opts.get("parts", false)):
		parts = Parts.add(merged, levels, sk, bind_bone, opts).parts
	# P2-706: the hair styles' triangles, the near level's whole and the mid level's lighter shell
	var hair_levels := _hair_lods(merged, levels.size())
	var hair_tris := PackedInt32Array()
	for i in levels.size():
		var hl: PackedInt32Array = hair_levels[i]
		meshes.append(Pack.mesh(merged, levels[i], bool(opts.get("lean", false)), hl))
		lod_tris.append((levels[i] as PackedInt32Array).size() / 3)
		hair_tris.append(hl.size() / 3)
		lod_to.append(float((lods[i] as Dictionary).get("to", 100.0)))
	# where the tailor of crowd_body.gdshader works: the arm axis' height and depth, the leg axis' distance from the
	# middle, the chest's middle depth (rest pose, model metres)
	var axes := [1.441, -0.066, 0.089, -0.02]
	var ua := sk.find_bone("LeftUpperArm")
	var ul := sk.find_bone("LeftUpperLeg")
	if ua >= 0 and ul >= 0:
		var arm := root_xf * sk.get_bone_global_rest(ua)
		axes = [arm.origin.y, arm.origin.z, absf((root_xf * sk.get_bone_global_rest(ul)).origin.x), -0.02]
	return {"ok": true, "error": "", "meshes": meshes, "bones": img, "clips": table, "binds": binds, "axes": axes,
		"rest_height": snappedf(float(merged.top) - float(merged.bottom), 0.001), "lod_tris": lod_tris, "lod_to": lod_to,
		"hair_tris": hair_tris, "head_top": _head_top(merged), "vertices": (merged.pos as PackedVector3Array).size(), "has_uv": not (merged.uv as PackedVector2Array).is_empty(), "parts": parts,
		"bone_texels": texels, "rigid_err": rigid_err}


## P2-650: the library mannequin is cut into hard shells at the joints and carved into plates on the chest and back,
## which read through painted cloth as armour. Each clothed vertex (torso, hips, arms, legs) takes the mean normal of
## every clothed vertex within SMOOTH_M, so cloth shades as one soft surface; the head, hands and feet keep theirs.
const SMOOTH_M := 0.022


static func _smooth_cloth(merged: Dictionary) -> void:
	var pos: PackedVector3Array = merged.pos
	var nrm: PackedVector3Array = merged.nrm
	var bw: PackedByteArray = merged.bw
	var cells := {}
	var cloth := PackedInt32Array()
	for v in pos.size():
		var r := roundi(float(bw[v * 4 + 3]) * 8.0 / 255.0)
		if r in [REGIONS.torso, REGIONS.hips, REGIONS.arm, REGIONS.leg]:
			cloth.append(v)
			var key := Vector3i((pos[v] / SMOOTH_M).floor())
			if not cells.has(key):
				cells[key] = PackedInt32Array()
			var list: PackedInt32Array = cells[key]
			list.append(v)
			cells[key] = list
	var out := nrm.duplicate()
	for v in cloth:
		var key := Vector3i((pos[v] / SMOOTH_M).floor())
		var sum := Vector3.ZERO
		for dx in [-1, 0, 1]:
			for dy in [-1, 0, 1]:
				for dz in [-1, 0, 1]:
					var list: Variant = cells.get(key + Vector3i(dx, dy, dz))
					if list == null:
						continue
					for u: int in list:
						var d := pos[u].distance_to(pos[v])
						if d < SMOOTH_M and nrm[u].dot(nrm[v]) > -0.2:
							sum += nrm[u] * (1.0 - d / SMOOTH_M)
		if sum.length() > 1e-5:
			out[v] = sum.normalized()
	merged.nrm = out


static func _skeleton(scene: Node) -> Skeleton3D:
	if scene is Skeleton3D:
		return scene as Skeleton3D
	return scene.find_child("GeneralSkeleton", true, false) as Skeleton3D


static func _skinned(sk: Skeleton3D) -> MeshInstance3D:
	for c in sk.get_children():
		if c is MeshInstance3D and (c as MeshInstance3D).skin != null:
			return c as MeshInstance3D
	return null


## The skeleton's transform in the model root's space (a built lead keeps a scale or a turn above its skeleton).
static func _to_root(sk: Skeleton3D, scene: Node) -> Transform3D:
	var xf := Transform3D.IDENTITY
	var n: Node = sk
	while n != null and n != scene:
		if n is Node3D:
			xf = (n as Node3D).transform * xf
		n = n.get_parent()
	return xf


## The animation of every clip id, fitted to the skeleton: {id: Animation} or {error}.
## `hands` (P2-701, a MakeHuman body): the hands are laid as the mannequin's too (Retarget.hand_aims). `shoulders`
## (P2-731, an A-pose body): the Mixamo clips lift its clavicles from the source's T-pose shoulder (Mixamo.shoulder_lift).
static func _clips_for(sk: Skeleton3D, clips: Dictionary, retarget: bool, hands := false, shoulders := false) -> Dictionary:
	var out := {}
	var libs := {}
	var man: Skeleton3D = null
	var hand_q := {}
	if retarget and hands:
		man = _skeleton((load(MANNEQUIN) as PackedScene).instantiate())
		hand_q = Retarget.hand_aims(sk, man).q
	for id: String in clips:
		var src := str((clips[id] as Dictionary).get("src", ""))
		var parts := src.split(":")
		if parts.size() != 2:
			return {"error": "clip %s: src must be ual:<clip>, loco:<clip>, mx:<clip> or cmu:<clip>" % id}
		var key := parts[0]
		var name := parts[1]
		if key == "mx":
			var info := Mixamo.info(name)
			if info.is_empty():
				return {"error": "clip %s: no Mixamo clip %s" % [id, name]}
			key = "mx/" + str(info.category)
			if not libs.has(key):
				var lib := Mixamo.library(str(info.category))
				if lib != null and (not hand_q.is_empty() or shoulders):
					var q: Dictionary = Mixamo.aims(sk).q.duplicate()
					q.merge(hand_q, true)
					if shoulders:
						# (P2-731) an A-pose body's clavicles turned from its settled shoulders, not the T-pose's
						q.merge(Retarget.shoulder_lifts(sk, Mixamo.shoulder_lift(sk)).q, true)
					lib = Retarget.retarget(lib, sk, q)
					for n in lib.get_animation_list():
						Mixamo.scale_positions(lib.get_animation(n), sk.get_bone_rest(sk.find_bone("Hips")).origin.y)
					libs[key] = lib
				else:
					libs[key] = Mixamo.for_skeleton(lib, sk) if lib != null else null
		elif key == "cmu":
			if not libs.has(key):
				libs[key] = Cmu.for_skeleton(sk, hand_q)
		elif not libs.has(key):
			var path := UAL if key == "ual" else LOCO
			var lib: AnimationLibrary = load(path) if key in ["ual", "loco"] and ResourceLoader.exists(path) else null
			if lib != null and retarget:
				if man == null:
					man = _skeleton((load(MANNEQUIN) as PackedScene).instantiate())
				var q: Dictionary = Retarget.aims(sk, man).q.duplicate()
				q.merge(hand_q, true)
				lib = Retarget.retarget(lib, sk, q)
			libs[key] = lib
		var from: AnimationLibrary = libs[key]
		if from == null or not from.has_animation(name):
			return {"error": "clip %s: %s is not in its library" % [id, src]}
		out[id] = from.get_animation(name)
	if man != null:
		var top: Node = man
		while top.get_parent() != null:
			top = top.get_parent()
		top.free()
	return out


## Bone index -> [rotation track, position track] of `a` (-1: none). Root keeps its rest (a baked clip stays in place).
static func _tracks(a: Animation, sk: Skeleton3D) -> Array:
	var out := []
	out.resize(sk.get_bone_count())
	for b in sk.get_bone_count():
		out[b] = [-1, -1]
	for t in a.get_track_count():
		var bone := String(a.track_get_path(t)).trim_prefix(P)
		var b := sk.find_bone(bone)
		if b < 0 or bone == "Root":
			continue
		match a.track_get_type(t):
			Animation.TYPE_ROTATION_3D:
				out[b][0] = t
			Animation.TYPE_POSITION_3D:
				out[b][1] = t
	return out


## The local pose of every bone at time `t`: [[Quaternion, Vector3], ...].
static func _pose(a: Animation, tracks: Array, sk: Skeleton3D, t: float) -> Array:
	var out := []
	out.resize(sk.get_bone_count())
	for b in sk.get_bone_count():
		var rest := sk.get_bone_rest(b)
		var tr: Array = tracks[b]
		var q: Quaternion = a.rotation_track_interpolate(int(tr[0]), t) if int(tr[0]) >= 0 else rest.basis.get_rotation_quaternion()
		var p: Vector3 = a.position_track_interpolate(int(tr[1]), t) if int(tr[1]) >= 0 else rest.origin
		out[b] = [q, p]
	return out


static func _mix(x: Array, y: Array, w: float) -> Array:
	var out := []
	out.resize(x.size())
	for b in x.size():
		out[b] = [(x[b][0] as Quaternion).slerp(y[b][0] as Quaternion, w), (x[b][1] as Vector3).lerp(y[b][1] as Vector3, w)]
	return out


## Bone indices with every parent before its children.
static func _order(sk: Skeleton3D) -> PackedInt32Array:
	var out := PackedInt32Array()
	var done := {}
	while out.size() < sk.get_bone_count():
		for b in sk.get_bone_count():
			if done.has(b):
				continue
			var p := sk.get_bone_parent(b)
			if p < 0 or done.has(p):
				out.append(b)
				done[b] = true
	return out


static func _globals(sk: Skeleton3D, order: PackedInt32Array, pose: Array) -> Array[Transform3D]:
	var out: Array[Transform3D] = []
	out.resize(sk.get_bone_count())
	for b in order:
		var rest := sk.get_bone_rest(b)
		var local := Transform3D(Basis(pose[b][0] as Quaternion).scaled_local(rest.basis.get_scale()), pose[b][1] as Vector3)
		var p := sk.get_bone_parent(b)
		out[b] = out[p] * local if p >= 0 else local
	return out


## Every surface of the model as one set of arrays, with the painter's and the skinning's inputs per vertex.
static func _merge(mesh: Mesh, skin: Skin, sk: Skeleton3D, bind_bone: PackedInt32Array) -> Dictionary:
	var pos := PackedVector3Array()
	var nrm := PackedVector3Array()
	var uv := PackedVector2Array()
	var rest := PackedFloat32Array()
	var bidx := PackedByteArray()
	var bw := PackedByteArray()
	var bones4 := PackedInt32Array()
	var weights4 := PackedFloat32Array()
	var idx := PackedInt32Array()
	var region := PackedByteArray()
	var has_uv := true
	var lu := sk.find_bone("LeftUpperArm")
	var lh := sk.find_bone("LeftHand")
	var sh := absf(sk.get_bone_global_rest(lu).origin.x) if lu >= 0 else 0.2
	var wr := absf(sk.get_bone_global_rest(lh).origin.x) if lh >= 0 else 0.7
	for s in mesh.get_surface_count():
		var arr := mesh.surface_get_arrays(s)
		var p: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
		var n: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
		var b: PackedInt32Array = arr[Mesh.ARRAY_BONES]
		var w: PackedFloat32Array = arr[Mesh.ARRAY_WEIGHTS]
		var ind: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
		if p.is_empty() or b.is_empty() or n.is_empty():
			return {"ok": false, "error": "surface %d has no vertices, normals or bone weights" % s}
		var u: PackedVector2Array = arr[Mesh.ARRAY_TEX_UV] if arr[Mesh.ARRAY_TEX_UV] != null else PackedVector2Array()
		# P2-703: a dressed MakeHuman body (tools/characters/mh_dress.mjs) carries each vertex's wardrobe slot in its
		# colour's red (slot / 16 linear, P2-705: 0 skin, 1 top, 2 bottom, 3 feet, ..., 7 to 10 the face parts; the import hands it over as sRGB); it rides in the rest's w as 10 + slot, which
		# crowd_body.gdshader paints by (no arm share is needed: a dressed body is never tailored)
		var col: PackedColorArray = arr[Mesh.ARRAY_COLOR] if arr[Mesh.ARRAY_COLOR] != null else PackedColorArray()
		var slotted := col.size() == p.size()
		if u.size() != p.size():
			has_uv = false
		var per := b.size() / p.size()
		var base := pos.size()
		for v in p.size():
			# the four heaviest bones of the vertex, weights summing to 1
			var pick: Array = []
			for k in per:
				pick.append([w[v * per + k], b[v * per + k]])
			pick.sort_custom(func(x: Array, y: Array) -> bool: return float(x[0]) > float(y[0]))
			var sum := 0.0
			for k in 4:
				sum += float(pick[k][0]) if k < pick.size() else 0.0
			sum = maxf(sum, 1e-6)
			var bytes := [0, 0, 0]
			for k in 4:
				var wk := (float(pick[k][0]) / sum) if k < pick.size() else 0.0
				var bk := int(pick[k][1]) if k < pick.size() else 0
				bidx.append(bk)
				bones4.append(bk)
				weights4.append(wk)
				if k < 3:
					bytes[k] = roundi(wk * 255.0)
			# keep the three stored weights within 255 so the fourth (the rest) is never negative
			while bytes[0] + bytes[1] + bytes[2] > 255:
				bytes[0] -= 1
			var bone := bind_bone[int(pick[0][1])]
			var r := _region(String(sk.get_bone_name(bone))) if bone >= 0 else REGIONS.torso
			bw.append(bytes[0])
			bw.append(bytes[1])
			bw.append(bytes[2])
			bw.append(roundi(float(r) / 8.0 * 255.0))
			region.append(r)
			pos.append(p[v])
			nrm.append(n[v])
			rest.append(p[v].x)
			rest.append(p[v].y)
			rest.append(p[v].z)
			if slotted:
				var slot := roundi(col[v].srgb_to_linear().r * SLOT_SCALE)
				# P2-706: a hair vertex (slot HAIR_SLOT) carries its style (game/data/people/hair.json) in the green, kept in
				# the rest's w as style / HAIR_STYLE_K over its slot (crowd_body.gdshader hair_style)
				# P2-707 round 2: a garment (slots 1 to 4) carries its cloth texture layer (wardrobe order + 1) the same way
				var style := float(roundi(col[v].srgb_to_linear().g * SLOT_SCALE)) / HAIR_STYLE_K if slot == HAIR_SLOT or (slot >= 1 and slot <= 4) else 0.0
				rest.append(SLOT_BASE + float(slot) + style)
			else:
				rest.append(clampf((absf(p[v].x) - sh) / maxf(wr - sh, 1e-3), 0.0, 1.5) if r in [REGIONS.arm, REGIONS.hand] else 0.0)
		if has_uv:
			uv.append_array(u)
		for i in ind:
			idx.append(i + base)
	if not has_uv:
		uv = PackedVector2Array()
	var by_region := []
	for r in 8:
		by_region.append(PackedInt32Array())
	var top := -INF
	var bottom := INF
	for v in pos.size():
		var list: PackedInt32Array = by_region[region[v]]
		list.append(v)
		by_region[region[v]] = list
		# P2-706 round 2: the hair cards are no part of a body's height (a bun or a topknot drew its wearer shorter)
		if rest[v * 4 + 3] < SLOT_BASE + float(HAIR_SLOT) - 0.5:
			top = maxf(top, pos[v].y)
		bottom = minf(bottom, pos[v].y)
	return {"ok": true, "pos": pos, "nrm": nrm, "uv": uv, "rest": rest, "bidx": bidx, "bw": bw, "bones4": bones4,
		"weights4": weights4, "idx": idx, "by_region": by_region, "top": top, "bottom": bottom}


static func _region(bone: String) -> int:
	if bone in ["Head", "Neck", "Jaw", "LeftEye", "RightEye"] or bone.contains("HeadTop"):
		return REGIONS.head
	if bone == "Hips":
		return REGIONS.hips
	if bone.ends_with("UpperArm") or bone.ends_with("LowerArm"):
		return REGIONS.arm
	if bone.ends_with("UpperLeg") or bone.ends_with("LowerLeg"):
		return REGIONS.leg
	if bone.ends_with("Foot") or bone.ends_with("Toes") or bone.begins_with("ball") or bone.contains("Toe"):
		return REGIONS.foot
	for k in ["Hand", "Thumb", "Index", "Middle", "Ring", "Little", "thumb", "index", "middle", "ring", "pinky"]:
		if bone.contains(k):
			return REGIONS.hand
	return REGIONS.torso


## The lowest skinned height of the vertices `list` in the pose `mats` (every fourth vertex is enough for a sole).
static func _lowest(merged: Dictionary, mats: Array[Transform3D], list: PackedInt32Array) -> float:
	var pos: PackedVector3Array = merged.pos
	var bones4: PackedInt32Array = merged.bones4
	var weights4: PackedFloat32Array = merged.weights4
	var low := INF
	for i in range(0, list.size(), 4):
		var v := list[i]
		var y := 0.0
		for k in 4:
			var w := weights4[v * 4 + k]
			if w > 0.0:
				y += w * (mats[bones4[v * 4 + k]] * pos[v]).y
		low = minf(low, y)
	return low


## The index list of each detail level: the full mesh when it is already under a level's triangle count, else the
## engine's simplifier (ImporterMesh.generate_lods, meshoptimizer) and the level nearest the count.
static func _lods(merged: Dictionary, lods: Array, cap := false) -> Array:
	var full: PackedInt32Array = merged.idx
	# P2-705: the face parts (slots FACE_SLOT on) belong to the near level only: every level is chosen from the body
	# without them, and the first level gets them back whole (mid and far add no triangle)
	var parts := Pack.face_split(merged, SLOT_BASE + float(FACE_SLOT) - 0.5)
	# P2-706: the hair (slot HAIR_SLOT) is no level's body surface (_hair_lods)
	var face: PackedInt32Array = Pack.face_split({"rest": merged.rest, "idx": parts[1]}, SLOT_BASE + float(HAIR_SLOT) - 0.5)[0]
	if not face.is_empty():
		full = parts[0]
	# P2-706 round 2: the simplifier sees only the body's own vertices (_simplified), and when its steps jump past a
	# level's ceiling (a man's 1,432 to 176: the far level lost its tee) the nearest larger step is simplified again
	var cands: Array = _simplified(merged, full)
	for l: Dictionary in lods:
		var want := int(l.get("tris", 1000))
		var under := 0
		var above: PackedInt32Array = full
		for c: PackedInt32Array in cands:
			if c.size() / 3 <= want:
				under = maxi(under, c.size() / 3)
			elif c.size() < above.size():
				above = c
		if under * 2 < want and above.size() / 3 > want:
			cands.append_array(_simplified(merged, above).slice(1))
	var out := []
	for l: Dictionary in lods:
		var want := int(l.get("tris", 1000))
		var best: PackedInt32Array = full
		for c: PackedInt32Array in cands:
			if cap:
				# P2-701: a level's triangles are a ceiling: the largest candidate not over it
				if c.size() / 3 <= want and (best.size() / 3 > want or c.size() > best.size()):
					best = c
			elif absi(c.size() / 3 - want) < absi(best.size() / 3 - want):
				best = c
		if out.is_empty() and not face.is_empty():
			best = best.duplicate()
			best.append_array(face)
		out.append(best)
	return out


## (P2-706 round 2) The top of a dressed MakeHuman body's head in its rest (m): the highest skin vertex (slot 0), so
## crowd_body.gdshaderinc paints the scalp under the hair from it; 0 when the body has no slots (no MakeHuman row).
static func _head_top(merged: Dictionary) -> float:
	var rest: PackedFloat32Array = merged.rest
	var top := 0.0
	for i in rest.size() / 4:
		var w := rest[i * 4 + 3]
		if w > SLOT_BASE - 0.5 and w < SLOT_BASE + 0.5:
			top = maxf(top, rest[i * 4 + 1])
	return snappedf(top, 0.001)


## (P2-706) `idx` and the simplifier's steps of it (Godot's generate_lods, each about half the last), as index lists of
## `merged`; the simplifier is given only the vertices `idx` uses, so other parts' vertices do not move its scale.
static func _simplified(merged: Dictionary, idx: PackedInt32Array) -> Array:
	var src: PackedVector3Array = merged.pos
	var srn: PackedVector3Array = merged.nrm
	var back := PackedInt32Array()
	var to := {}
	var cpos := PackedVector3Array()
	var cnrm := PackedVector3Array()
	var cidx := PackedInt32Array()
	cidx.resize(idx.size())
	for k in idx.size():
		var v := idx[k]
		if not to.has(v):
			to[v] = back.size()
			back.append(v)
			cpos.append(src[v])
			cnrm.append(srn[v])
		cidx[k] = int(to[v])
	var im := ImporterMesh.new()
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = cpos
	arr[Mesh.ARRAY_NORMAL] = cnrm
	arr[Mesh.ARRAY_INDEX] = cidx
	im.add_surface(Mesh.PRIMITIVE_TRIANGLES, arr)
	im.generate_lods(60.0, 25.0, [])
	var out: Array = [idx]
	for i in im.get_surface_lod_count(0):
		var c := im.get_surface_lod_indices(0, i)
		for k in c.size():
			c[k] = back[c[k]]
		out.append(c)
	return out


## One detail level as a mesh: only the vertices its triangles use.


## (P2-706) The hair surface's index list of each of `n` levels: the near level every style whole, the mid level each
## style simplified to about HAIR_MID of it (one style at a time, so no style borrows another's vertices), the rest none.
static func _hair_lods(merged: Dictionary, n: int) -> Array:
	var hair: PackedInt32Array = Pack.face_split(merged, SLOT_BASE + float(HAIR_SLOT) - 0.5)[1]
	var out := []
	for i in n:
		out.append(PackedInt32Array())
	if hair.is_empty() or n == 0:
		return out
	out[0] = hair
	if n < 2:
		return out
	var rest: PackedFloat32Array = merged.rest
	var by_style := {}
	for t in range(0, hair.size(), 3):
		var st := roundi((rest[hair[t] * 4 + 3] - SLOT_BASE - float(HAIR_SLOT)) * HAIR_STYLE_K)
		if not by_style.has(st):
			by_style[st] = PackedInt32Array()
		var l: PackedInt32Array = by_style[st]
		l.append(hair[t])
		l.append(hair[t + 1])
		l.append(hair[t + 2])
		by_style[st] = l
	var mid := PackedInt32Array()
	var styles: Array = (JSON.parse_string(FileAccess.get_file_as_string("res://data/people/hair.json")) as Dictionary).get("styles", [])
	for st: int in by_style:
		var full: PackedInt32Array = by_style[st]
		var im := ImporterMesh.new()
		var arr := []
		arr.resize(Mesh.ARRAY_MAX)
		arr[Mesh.ARRAY_VERTEX] = merged.pos
		arr[Mesh.ARRAY_NORMAL] = merged.nrm
		arr[Mesh.ARRAY_INDEX] = full
		im.add_surface(Mesh.PRIMITIVE_TRIANGLES, arr)
		im.generate_lods(60.0, 25.0, [])
		var want := int(float(full.size() / 3) * float((styles[st] as Dictionary).get("mid", HAIR_MID) if st >= 0 and st < styles.size() else HAIR_MID))
		var best := full
		for k in im.get_surface_lod_count(0):
			var c := im.get_surface_lod_indices(0, k)
			if absi(c.size() / 3 - want) < absi(best.size() / 3 - want):
				best = c
		mid.append_array(best)
	out[1] = mid
	return out

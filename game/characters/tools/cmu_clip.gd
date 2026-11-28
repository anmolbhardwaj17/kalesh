## P2-727: the pure steps that turn one cleaned CMU capture (build_mixamo.gd clean(): rotation tracks, the hips place in
## hip heights, root motion on Root) into a game clip: one gait cycle of a walk, the seated span of a sit, the clip
## faced to +Z and centred. Offline (build_cmu.gd); the maths is tested in game/tests/test_cmu_clip.gd.
extends RefCounted

const P := "%GeneralSkeleton:"
const Retarget := preload("res://characters/tools/lead_retarget.gd")
const Mixamo := preload("res://characters/mixamo.gd")
## The built library (tools/characters/motion/cmu_build.mjs) and its index (the source skeleton's offsets).
const LIB := "res://characters/rig/cmu/cmu.res"
const INDEX := "res://data/cmu_clips.json"
## Bones whose turns judge how alike two poses of a gait are.
const GAIT_BONES := ["Hips", "LeftUpperLeg", "LeftLowerLeg", "RightUpperLeg", "RightLowerLeg", "LeftUpperArm", "RightUpperArm"]
## Keys a second the cut clip is sampled at.
const FPS := 30.0


## The best loop of a gait in poses sampled every `dt` seconds: [a, b] key indices with (b - a) dt inside
## [pmin, pmax] whose poses differ least. `cost(i, j)` is a Callable answering how unlike poses i and j are. Searches
## starts in the first half of the samples. Answers [a, b, cost] ([-1, -1, INF] when nothing fits). Pure.
static func best_cycle(n: int, dt: float, pmin: float, pmax: float, cost: Callable) -> Array:
	var best := [-1, -1, INF]
	var lo := maxi(1, ceili(pmin / dt))
	var hi := floori(pmax / dt)
	for a in range(0, maxi(1, n / 2)):
		for span in range(lo, hi + 1):
			var b := a + span
			if b >= n:
				break
			var c: float = cost.call(a, b)
			if c < float(best[2]):
				best = [a, b, c]
	return best


## The longest run of samples whose height is within `tol` of the lowest (a seated span): [first, last] (pure).
static func low_span(heights: PackedFloat32Array, tol: float) -> Array:
	if heights.is_empty():
		return [-1, -1]
	var low := INF
	for h in heights:
		low = minf(low, h)
	var best := [-1, -1]
	var start := -1
	for i in heights.size() + 1:
		var inside := i < heights.size() and heights[i] <= low + tol
		if inside and start < 0:
			start = i
		elif not inside and start >= 0:
			if i - 1 - start > int(best[1]) - int(best[0]) or int(best[0]) < 0:
				best = [start, i - 1]
			start = -1
	return best


## The turn about up (radians) that brings level direction `d` onto +Z (pure).
static func turn_to_front(d: Vector3) -> float:
	if Vector2(d.x, d.z).length() < 1e-6:
		return 0.0
	return -atan2(d.x, d.z)


## A new clip of `a` from `t0` to `t1` seconds, sampled at FPS, turned about up by `yaw`. The body's true place over
## the ground (the hips plus Root, as clean() split them over the whole capture) is split again over the cut alone:
## `travel` (a gait cycle) puts the straight line from its place at t0 to its place at t1 on Root and keeps only the
## sway about that line on the hips, so the cycle plays in place and its loop closes; a stand keeps the hips' whole
## wander about the place at t0 and Root stays at 0. `loop`: the loop flag. Every rotation track is kept.
static func cut(a: Animation, t0: float, t1: float, yaw: float, loop: bool, travel := false) -> Animation:
	var out := Animation.new()
	var n := maxi(2, roundi((t1 - t0) * FPS) + 1)
	out.length = t1 - t0
	var turn := Quaternion(Vector3.UP, yaw)
	var hp := a.find_track(NodePath(P + "Hips"), Animation.TYPE_POSITION_3D)
	var rp := a.find_track(NodePath(P + "Root"), Animation.TYPE_POSITION_3D)
	var p0 := place(a, hp, rp, t0)
	var go := place(a, hp, rp, t1) - p0
	go.y = 0.0
	if not travel:
		go = Vector3.ZERO
	var hk := -1
	var rk := -1
	if hp >= 0:
		hk = out.add_track(Animation.TYPE_POSITION_3D)
		out.track_set_path(hk, NodePath(P + "Hips"))
		rk = out.add_track(Animation.TYPE_POSITION_3D)
		out.track_set_path(rk, NodePath(P + "Root"))
	for t in a.get_track_count():
		if a.track_get_type(t) != Animation.TYPE_ROTATION_3D:
			continue
		var path := a.track_get_path(t)
		var k := out.add_track(Animation.TYPE_ROTATION_3D)
		out.track_set_path(k, path)
		var is_hips := String(path) == P + "Hips"
		for i in n:
			var tm := minf(t1, t0 + float(i) / FPS)
			var at := tm - t0 if i < n - 1 else out.length
			var q := a.rotation_track_interpolate(t, tm)
			out.rotation_track_insert_key(k, at, (turn * q).normalized() if is_hips else q.normalized())
	if hk >= 0:
		for i in n:
			var tm := minf(t1, t0 + float(i) / FPS)
			var at := tm - t0 if i < n - 1 else out.length
			var r := go * (at / maxf(out.length, 1e-6))
			var p := place(a, hp, rp, tm) - p0 - r
			out.position_track_insert_key(hk, at, turn * Vector3(p.x, place(a, hp, -1, tm).y, p.z))
			out.position_track_insert_key(rk, at, turn * r)
	if loop:
		out.loop_mode = Animation.LOOP_LINEAR
	return out


## The body's place at `t`: the hips' position plus Root's travel (`rp` -1: the hips alone).
static func place(a: Animation, hp: int, rp: int, t: float) -> Vector3:
	var p: Vector3 = a.position_track_interpolate(hp, t) if hp >= 0 else Vector3.ZERO
	if rp >= 0:
		p += a.position_track_interpolate(rp, t)
	return p


## The CMU library fitted to `sk` like a Mixamo library (crowd_bake.gd `cmu:<id>` clips): the limbs aimed at the CMU
## skeleton's rest directions (its T-pose), the hands laid as the mannequin's (`hand_q`, aimHands bodies), the hips'
## travel from hip heights to metres. null when the library is not built.
static func for_skeleton(sk: Skeleton3D, hand_q: Dictionary) -> AnimationLibrary:
	if not ResourceLoader.exists(LIB) or not FileAccess.file_exists(INDEX):
		return null
	var idx: Variant = JSON.parse_string(FileAccess.get_file_as_string(INDEX))
	var off: Dictionary = (idx as Dictionary).get("source", {}).get("offsets", {}) if idx is Dictionary else {}
	var q: Dictionary = Retarget.source_aims(sk, off).q.duplicate()
	q.merge(hand_q, true)
	var lib := Retarget.retarget(load(LIB) as AnimationLibrary, sk, q)
	for n in lib.get_animation_list():
		Mixamo.scale_positions(lib.get_animation(n), sk.get_bone_rest(sk.find_bone("Hips")).origin.y)
	return lib

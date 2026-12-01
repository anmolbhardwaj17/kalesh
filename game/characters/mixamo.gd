## The Mixamo clips of the leads (P2-072): every clip the owner downloaded, by name, converted by
## tools/characters/mixamo_build.mjs into rig/mixamo/<category>.res, with data/mixamo_clips.json listing them (category,
## length, loop, root motion, turn). The leads are rigged by Mixamo and share the profile frames of the import, so a
## clip turns each bone from its rest as Mixamo plays it; only a lead's limbs are aimed at the source skeleton's
## directions (lead_library(): a model's legs and arms stand a few degrees off the source's at rest, and a clip played
## as it is then straddles with the elbows out). Root motion, where a clip has it, is on the Root bone (the hips keep
## their first ground position). The leads' everyday set (idle, gaits, picks) is built offline into rig/mx_<id>.res
## (characters/tools/mixamo_lead.gd); this file serves the rest by category for later systems (combat, climbing,
## swimming, driving, injured, actions).
extends RefCounted

const Retarget := preload("res://characters/tools/lead_retarget.gd")
const INDEX := "res://data/mixamo_clips.json"
const LIB := "res://characters/rig/mixamo/%s.res"
const P := "%GeneralSkeleton:"

static var _index := {}
static var _by_name := {}
static var _libs := {}
static var _lead_libs := {}


## data/mixamo_clips.json: {source, count, clips: [{name, category, file, length, loop, root_m, turn_deg}]}.
static func index() -> Dictionary:
	if _index.is_empty() and FileAccess.file_exists(INDEX):
		_index = JSON.parse_string(FileAccess.get_file_as_string(INDEX))
		for c in _index.get("clips", []):
			_by_name[c.name] = c
	return _index


## Every clip name, in the order of the index (category, then file name).
static func names() -> PackedStringArray:
	var out := PackedStringArray()
	for c in index().get("clips", []):
		out.append(c.name)
	return out


static func categories() -> PackedStringArray:
	var out := PackedStringArray()
	for c in index().get("clips", []):
		if not out.has(c.category):
			out.append(c.category)
	return out


## The index entry of a clip ({} when there is none).
static func info(name: String) -> Dictionary:
	index()
	return _by_name.get(name, {})


## The shared library of a category (the clips as the source skeleton plays them).
static func library(category: String) -> AnimationLibrary:
	if not _libs.has(category):
		var p := LIB % category
		_libs[category] = load(p) if ResourceLoader.exists(p) else null
	return _libs[category]


## One clip as the source skeleton plays it (null when there is none).
static func clip(name: String) -> Animation:
	var c := info(name)
	if c.is_empty():
		return null
	var lib := library(str(c.category))
	return lib.get_animation(name) if lib != null and lib.has_animation(name) else null


## The turn of each limb of skeleton `sk` onto the source skeleton's direction (lead_retarget.gd's limbs), and the
## degrees: {q: {bone: Quaternion}, deg: {bone: float}}.
static func aims(sk: Skeleton3D) -> Dictionary:
	return Retarget.source_aims(sk, index().get("source", {}).get("offsets", {}))


## A library of clips for a lead's skeleton: the limbs aimed (aims()) and the hips' travel scaled from hip heights to
## the lead's own hip height. Cached per lead and category (the first call of a category costs a few ms per clip).
static func lead_library(id: String, category: String, sk: Skeleton3D) -> AnimationLibrary:
	var key := id + "/" + category
	if not _lead_libs.has(key):
		var lib := library(category)
		_lead_libs[key] = for_skeleton(lib, sk) if lib != null else null
	return _lead_libs[key]


## `lib` fitted to skeleton `sk` (see lead_library()).
static func for_skeleton(lib: AnimationLibrary, sk: Skeleton3D) -> AnimationLibrary:
	var out := Retarget.retarget(lib, sk, aims(sk).q)
	var h := sk.get_bone_rest(sk.find_bone("Hips")).origin.y
	for n in out.get_animation_list():
		scale_positions(out.get_animation(n), h)
	return out


## Scales the position tracks (hips and root, in hip heights) of `a` to metres of a skeleton whose hips stand `h` high.
static func scale_positions(a: Animation, h: float) -> void:
	for t in a.get_track_count():
		if a.track_get_type(t) != Animation.TYPE_POSITION_3D:
			continue
		for k in a.track_get_key_count(t):
			a.track_set_key_value(t, k, (a.track_get_key_value(t, k) as Vector3) * h)


## (P2-731) The clavicle lift of an A-pose body (side -> degrees, lead_retarget.gd shoulder_lifts): how far the
## source's own clavicle sits below its T-pose rest when its arm hangs as the body's rest arm hangs (the median over
## every clip, shoulder_rhythm()). A clip then turns the body's shoulder from that settled place, not from the T-pose.
static func shoulder_lift(sk: Skeleton3D) -> Dictionary:
	var src := Retarget.source_skeleton(sk, index().get("source", {}).get("offsets", {}))
	var rest_elev := _clav_elev(src, "Left")
	src.free()
	var out := {}
	for side in ["Left", "Right"]:
		var at := clavicle_at(Retarget.rest_arm_drop(sk, side), sk)
		if not is_nan(at):
			out[side] = snappedf(rest_elev - at, 0.1)
	return out


## (P2-731) The median elevation (degrees above level) of the source's clavicles over every clip frame (each 0.5 s,
## both sides) whose upper arm hangs within 7.5 degrees of `drop` below level: Mixamo's shoulder rhythm (about -24
## with the arms down to 45 degrees, -6 at a T, +40 with the arm up). NAN without samples.
static func clavicle_at(drop: float, sk: Skeleton3D) -> float:
	var vals := []
	for s: Vector2 in shoulder_rhythm(sk):
		if absf(s.x - drop) <= 7.5:
			vals.append(s.y)
	if vals.is_empty():
		return NAN
	vals.sort()
	return float(vals[vals.size() / 2])


static var _rhythm: Array[Vector2] = []


## (P2-731) Every clip frame (each 0.5 s, both sides) on the source skeleton as (arm drop below level, clavicle
## elevation), degrees; cached (the source and the profile frames are the same for every skeleton of the profile).
static func shoulder_rhythm(sk: Skeleton3D) -> Array[Vector2]:
	if not _rhythm.is_empty():
		return _rhythm
	var src := Retarget.source_skeleton(sk, index().get("source", {}).get("offsets", {}))
	for n in names():
		var a := clip(n)
		if a == null:
			continue
		var k := 0.0
		while k < a.length:
			for side in ["Left", "Right"]:
				var g := _chain(src, side, a, k)
				var c: Vector3 = g[1].origin - g[0].origin
				var u: Vector3 = g[2].origin - g[1].origin
				_rhythm.append(Vector2(-rad_to_deg(asin(clampf(u.normalized().y, -1.0, 1.0))), rad_to_deg(asin(clampf(c.normalized().y, -1.0, 1.0)))))
			k += 0.5
	src.free()
	return _rhythm


## The source's clavicle elevation at rest (`a` null) in degrees.
static func _clav_elev(src: Skeleton3D, side: String) -> float:
	var g := _chain(src, side, null, 0.0)
	var c: Vector3 = g[1].origin - g[0].origin
	return rad_to_deg(asin(clampf(c.normalized().y, -1.0, 1.0)))


## Globals of the clavicle, upper arm and lower arm of `side` with clip `a` at time `t` (rest where `a` is null or has
## no key), from the root down their parent chain.
static func _chain(sk: Skeleton3D, side: String, a: Animation, t: float) -> Array[Transform3D]:
	var chain: Array[int] = []
	var b := sk.find_bone(side + "LowerArm")
	while b >= 0:
		chain.push_front(b)
		b = sk.get_bone_parent(b)
	var g := Transform3D.IDENTITY
	var out: Array[Transform3D] = []
	for i in chain:
		var rest := sk.get_bone_rest(i)
		var name := String(sk.get_bone_name(i))
		var q := rest.basis.get_rotation_quaternion()
		var o := rest.origin
		if a != null and name != "Root":
			var rt := a.find_track(NodePath(P + name), Animation.TYPE_ROTATION_3D)
			if rt >= 0:
				q = a.rotation_track_interpolate(rt, t)
		g = g * Transform3D(Basis(q), o)
		if name in [side + "Shoulder", side + "UpperArm", side + "LowerArm"]:
			out.append(g)
	return out

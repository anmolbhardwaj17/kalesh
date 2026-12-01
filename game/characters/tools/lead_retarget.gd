## Library clips retargeted onto a lead model whose rest stays as Mixamo delivered it (P2-068, offline: run by
## build_locomotion.gd -- lead <id>, which writes rig/clips_<id>.res; humanoid_anim.gd plays that file for the lead).
## Both skeletons share the profile's bone frames, so a clip played as it is turns each bone from the model's own rest
## by the clip's turn (rotation relative to rest in global space): the model keeps its own shoulders, spine and neck.
## Only the limbs are aimed: an image to 3D model stands with its legs apart and its knees a little in (Danny's thighs
## 7.6 degrees and shins 8.5 degrees off the mannequin's), and the clips' idle then straddles. For each limb bone b the
## turn Q(b) takes the model's bone direction (to its child, in b's rest frame) onto the mannequin's, and every key
## becomes T_local(b) = Q(parent)^-1 * S_local(b) * Q(b): the limb points where the mannequin's does and every bone
## frame below it is the mannequin's again (the foot lands flat, the hand turns as authored). Clavicles, spine and
## neck are never aimed: aiming the clavicles 38 to 47 degrees onto the mannequin's bulged the shoulders (P2-063).
## (P2-731) An A-pose body may lift its clavicles in the clips (shoulder_lifts, a few degrees from the source's own
## shoulder rhythm), never by aiming them at another skeleton's.
extends RefCounted

## Limb bones aimed at the mannequin's direction, each with the child it points at.
const AIMED := [["LeftUpperLeg", "LeftLowerLeg"], ["LeftLowerLeg", "LeftFoot"], ["RightUpperLeg", "RightLowerLeg"],
	["RightLowerLeg", "RightFoot"], ["LeftUpperArm", "LeftLowerArm"], ["LeftLowerArm", "LeftHand"],
	["RightUpperArm", "RightLowerArm"], ["RightLowerArm", "RightHand"]]
const PREFIX := "%GeneralSkeleton:"


## The turn of each aimed bone (bone name -> Quaternion in its rest frame) and the degrees, from the model's
## skeleton `sk` and the mannequin's `man`.
static func aims(sk: Skeleton3D, man: Skeleton3D) -> Dictionary:
	var q := {}
	var deg := {}
	for pair in AIMED:
		var b := sk.find_bone(pair[0])
		var c := sk.find_bone(pair[1])
		var mc := man.find_bone(pair[1])
		if b < 0 or c < 0 or mc < 0:
			continue
		var d_lead := sk.get_bone_rest(c).origin.normalized()
		var d_man := man.get_bone_rest(mc).origin.normalized()
		if d_lead.angle_to(d_man) < 1e-4:
			continue
		q[pair[0]] = Quaternion(d_lead, d_man)
		deg[pair[0]] = snappedf(rad_to_deg(d_lead.angle_to(d_man)), 0.1)
	return {"q": q, "deg": deg}


## The turn of each limb of skeleton `sk` onto a clip library's source skeleton (`off`: bone -> its rest offset from
## its parent, in the shared profile frames, as mixamo_clips.json and cmu_clips.json record it), and the degrees:
## {q: {bone: Quaternion}, deg: {bone: float}} (Mixamo P2-072, CMU P2-727).
static func source_aims(sk: Skeleton3D, off: Dictionary) -> Dictionary:
	var q := {}
	var deg := {}
	for pair in AIMED:
		var b := sk.find_bone(pair[0])
		var c := sk.find_bone(pair[1])
		if b < 0 or c < 0 or not off.has(pair[1]):
			continue
		var o: Array = off[pair[1]]
		var d_src := Vector3(o[0], o[1], o[2]).normalized()
		var d_lead := sk.get_bone_rest(c).origin.normalized()
		if d_lead.angle_to(d_src) < 1e-4:
			continue
		q[pair[0]] = Quaternion(d_lead, d_src)
		deg[pair[0]] = snappedf(rad_to_deg(d_lead.angle_to(d_src)), 0.1)
	return {"q": q, "deg": deg}


## (P2-701) The turn of each hand (bone name -> Quaternion in its rest frame) that lays the model's hand as the
## mannequin's lies: the finger direction (hand to the middle finger's root) and the palm (across the knuckles, index
## to little) both, not only one direction; and each finger joint aimed at the mannequin's like a limb. A MakeHuman hand rests bent forward at the wrist with the palm turned down
## and back; aimed by the forearm only, it hung palm up with the fingers curled forward in every clip. {q, deg}.
static func hand_aims(sk: Skeleton3D, man: Skeleton3D) -> Dictionary:
	var q := {}
	var deg := {}
	for side in ["Left", "Right"]:
		var a := hand_frame(sk, side)
		var b := hand_frame(man, side)
		if a == Basis() or b == Basis():
			continue
		var r := (b * a.inverse()).orthonormalized().get_rotation_quaternion()
		q[side + "Hand"] = r
		deg[side + "Hand"] = snappedf(rad_to_deg(r.get_angle()), 0.1)
		# each finger joint aimed at the mannequin's (its child's direction): a MakeHuman finger rests curled and its
		# thumb spread, and the clips' curls on top of that closed the hand into a claw with the thumb out sideways
		var chains := [["ThumbMetacarpal", "ThumbProximal"], ["ThumbProximal", "ThumbDistal"]]
		for f in ["Index", "Middle", "Ring", "Little"]:
			chains.append([f + "Proximal", f + "Intermediate"])
			chains.append([f + "Intermediate", f + "Distal"])
		for pair: Array in chains:
			var fb := sk.find_bone(side + str(pair[0]))
			var fc := sk.find_bone(side + str(pair[1]))
			var mc := man.find_bone(side + str(pair[1]))
			if fb < 0 or fc < 0 or mc < 0:
				continue
			var d_lead := sk.get_bone_rest(fc).origin.normalized()
			var d_man := man.get_bone_rest(mc).origin.normalized()
			if d_lead.angle_to(d_man) < 1e-4:
				continue
			q[side + str(pair[0])] = Quaternion(d_lead, d_man)
			deg[side + str(pair[0])] = snappedf(rad_to_deg(d_lead.angle_to(d_man)), 0.1)
	return {"q": q, "deg": deg}


## The hand's layout in its own rest frame: columns finger direction, palm normal, their cross (Basis() when a finger
## root is missing).
static func hand_frame(sk: Skeleton3D, side: String) -> Basis:
	var h := sk.find_bone(side + "Hand")
	var m := sk.find_bone(side + "MiddleProximal")
	var i := sk.find_bone(side + "IndexProximal")
	var l := sk.find_bone(side + "LittleProximal")
	if h < 0 or m < 0 or i < 0 or l < 0:
		return Basis()
	var inv := sk.get_bone_global_rest(h).basis.orthonormalized().inverse()
	var o := sk.get_bone_global_rest(h).origin
	var f := (inv * (sk.get_bone_global_rest(m).origin - o)).normalized()
	var across := inv * (sk.get_bone_global_rest(i).origin - sk.get_bone_global_rest(l).origin)
	var n := f.cross(across).normalized()
	var x := n.cross(f).normalized()
	return Basis(f, n, x)


## (P2-731) The lift of each clavicle (bone name -> Quaternion in its rest frame), `lift`: side -> degrees. A body
## whose rest is an A-pose (MakeHuman: the upper arms 49 degrees down) was modelled with its shoulders already
## settled as arms hang; a clip turns the clavicle from the profile's T-pose rest as the source's T-posed shoulder
## turns, so on top of the A-pose the shoulder settled twice (the owner's "shoulders feel lowered"). The turn raises
## the clavicle about the level line across its rest direction (positive lifts the shoulder); with the retarget's
## T_local = Q(parent)^-1 * S * Q(b) the upper arm under it keeps its own aim. {q, deg}.
static func shoulder_lifts(sk: Skeleton3D, lift: Dictionary) -> Dictionary:
	var q := {}
	var deg := {}
	for side: String in lift:
		var c := sk.find_bone(side + "Shoulder")
		var u := sk.find_bone(side + "UpperArm")
		if c < 0 or u < 0 or absf(float(lift[side])) < 0.05:
			continue
		var g := sk.get_bone_global_rest(c)
		var d := (sk.get_bone_global_rest(u).origin - g.origin).normalized()
		var axis := g.basis.orthonormalized().inverse() * d.cross(Vector3.UP).normalized()
		q[side + "Shoulder"] = Quaternion(axis.normalized(), deg_to_rad(float(lift[side])))
		deg[side + "Shoulder"] = snappedf(float(lift[side]), 0.1)
	return {"q": q, "deg": deg}


## (P2-731) The degrees the upper arm `side` of `sk` hangs below level at rest (49 on the MakeHuman male, 0 in a
## T-pose).
static func rest_arm_drop(sk: Skeleton3D, side: String) -> float:
	var u := sk.find_bone(side + "UpperArm")
	var l := sk.find_bone(side + "LowerArm")
	if u < 0 or l < 0:
		return 0.0
	var d := (sk.get_bone_global_rest(l).origin - sk.get_bone_global_rest(u).origin).normalized()
	return -rad_to_deg(asin(clampf(d.y, -1.0, 1.0)))


## (P2-731) A skeleton with `sk`'s bones and local rest frames (the shared profile frames) and a clip library's source
## offsets (`off`: bone -> [x, y, z] from its parent, in the source's units, data/mixamo_clips.json), scaled so its
## hips stand as high as `sk`'s: the source skeleton at the body's size, for playing a clip raw. The caller frees it.
static func source_skeleton(sk: Skeleton3D, off: Dictionary) -> Skeleton3D:
	var out := Skeleton3D.new()
	var hips: Array = off.get("Hips", [0.0, 1.0, 0.0])
	var s := sk.get_bone_rest(sk.find_bone("Hips")).origin.y / float(hips[1])
	for b in sk.get_bone_count():
		out.add_bone(sk.get_bone_name(b))
	for b in sk.get_bone_count():
		out.set_bone_parent(b, sk.get_bone_parent(b))
		var rest := sk.get_bone_rest(b)
		var name := String(sk.get_bone_name(b))
		if off.has(name):
			var o: Array = off[name]
			rest.origin = Vector3(float(o[0]), float(o[1]), float(o[2])) * s
		out.set_bone_rest(b, rest)
	out.reset_bone_poses()
	return out


## A copy of `lib` with every key of the aimed bones and their children turned (see above). Bones the clip leaves at
## rest but whose parent or self is aimed get a one key track, so they follow too.
static func retarget(lib: AnimationLibrary, sk: Skeleton3D, q: Dictionary) -> AnimationLibrary:
	var touched := {}
	for n in q:
		touched[n] = true
	for i in sk.get_bone_count():
		var p := sk.get_bone_parent(i)
		if p >= 0 and q.has(String(sk.get_bone_name(p))):
			touched[String(sk.get_bone_name(i))] = true
	var out := AnimationLibrary.new()
	for name in lib.get_animation_list():
		var a := lib.get_animation(name).duplicate(true) as Animation
		var has := {}
		for t in a.get_track_count():
			if a.track_get_type(t) != Animation.TYPE_ROTATION_3D:
				continue
			var bone := String(a.track_get_path(t)).trim_prefix(PREFIX)
			if not touched.has(bone):
				continue
			has[bone] = true
			var qb: Quaternion = q.get(bone, Quaternion.IDENTITY)
			var qp: Quaternion = q.get(_parent(sk, bone), Quaternion.IDENTITY)
			for k in a.track_get_key_count(t):
				var v: Quaternion = a.track_get_key_value(t, k)
				a.track_set_key_value(t, k, (qp.inverse() * v * qb).normalized())
		for bone in touched:
			if has.has(bone) or sk.find_bone(bone) < 0:
				continue
			var t := a.add_track(Animation.TYPE_ROTATION_3D)
			a.track_set_path(t, NodePath(PREFIX + bone))
			var rest := sk.get_bone_rest(sk.find_bone(bone)).basis.get_rotation_quaternion()
			var qb: Quaternion = q.get(bone, Quaternion.IDENTITY)
			var qp: Quaternion = q.get(_parent(sk, bone), Quaternion.IDENTITY)
			a.rotation_track_insert_key(t, 0.0, (qp.inverse() * rest * qb).normalized())
		out.add_animation(name, a)
	return out


static func _parent(sk: Skeleton3D, bone: String) -> String:
	var p := sk.get_bone_parent(sk.find_bone(bone))
	return String(sk.get_bone_name(p)) if p >= 0 else ""

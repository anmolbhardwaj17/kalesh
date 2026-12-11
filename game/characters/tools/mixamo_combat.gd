## Offline build of a lead's combat set (P2-1160), run by build_mixamo.gd -- leads combat [ids]
## (tools/characters/mixamo_build.mjs --combat): writes rig/combat_<id>.res, the clips of the full body action slot
## (characters/anim_actions.gd), from the "combat" block of data/mixamo_picks.json. Every clip goes through
## mixamo.gd for_skeleton (the limbs aimed at the source skeleton's, the hips scaled to the lead's), never raw, and is
## raised onto the lead's locomotion ground (the lift of rig/mx_<id>.res). No root motion: the Root track is dropped,
## so a move plays where the capsule stands.
##   attacks    (jab, cross, hook, each lead's takedown) cut from the moment the striking hand or foot starts forward
##              (less ANTICIPATION) to its return (plus SETTLE). The striking limb is the hand or foot that goes
##              furthest forward from where it starts (or the row's `limb`). The contact tick is the 60 Hz tick of the
##              cut clip where that limb is furthest forward (skeleton +Z, the model's forward).
##   reactions  (hits, dodges, the knockdown, the victim's side of a takedown) cut from the first move off the clip's
##              first pose to where the body settles again; `down` holds the lowest point (the knockdown lies on);
##              a victim holds its first pose until REACT_LEAD ticks before the attacker's contact tick.
##              A `slip` (the dodges) is the lean up to the tick before a foot leaves the ground, played there and back:
##              the source hops 1.8 m aside, which in place slides the feet.
##   held       (block) the clip's furthest pose from its start, held.
##   stance     (guard) one pose of a clip (`at` seconds), held: the fight stance the slot comes back to after a move.
##   mirror     (dodge_l) another move mirrored left to right (clip_ops.gd mirror), its change laid on the guard (onto).
## A planted foot of a standing move is pinned where it stands (leg IK; Mixamo's boxing feet creep a few centimetres
## on the leads' longer legs). The library's meta `moves` holds per move: source clip, kind, limb, contact tick, length
## in ticks, reach (the limb's forward reach at contact, skeleton metres), hold. The build prints one line
## `combat_contacts <id> <json>` per lead, which mixamo_build.mjs writes into data/combat.json.
extends RefCounted

const Mixamo := preload("res://characters/mixamo.gd")
const Kit := preload("res://characters/tools/loco_kit.gd")
const ClipOps := preload("res://characters/tools/clip_ops.gd")
const LegIK := preload("res://characters/leg_ik.gd")
const LeadLooks := preload("res://characters/leads.gd")
const PICKS := "res://data/mixamo_picks.json"
const MX := "res://characters/rig/mx_%s.res"
const MODEL := "res://characters/rig/lead_%s.scn"
const OUT := "res://characters/rig/combat_%s.res"
const P := "%GeneralSkeleton:"
## The sim's ticks a second (contact ticks and lengths), and the keys a second of the built clips (the source's rate).
const HZ := 60.0
const FPS := 30.0
const LIMBS := ["LeftHand", "RightHand", "LeftFoot", "RightFoot"]
## Seconds kept before a strike starts forward, and after the limb is back.
const ANTICIPATION := 0.05
const SETTLE := 0.2
## A strike starts (and ends) where the limb is within this share of its travel from its rest before the strike.
const ONSET_SHARE := 0.12
## A reaction starts where some body bone turns this far (degrees) off the clip's first pose and ends where every one
## is back within SETTLE_DEG.
const ONSET_DEG := 6.0
const SETTLE_DEG := 5.0
## A victim's reaction starts this many ticks before the attacker's contact (a blow is felt as it lands).
const REACT_LEAD := 2
## Pose bones compared for a reaction's onset and settle.
const POSE_BONES := ["Hips", "Spine", "Chest", "UpperChest", "Neck", "Head", "LeftUpperArm", "RightUpperArm", "LeftLowerArm",
	"RightLowerArm", "LeftUpperLeg", "RightUpperLeg", "LeftLowerLeg", "RightLowerLeg"]
## A ball within this of the clip's lowest for at least PIN_MIN ticks is a planted foot (pinned).
const PIN_TOL := 0.025
const PIN_MIN := 4
## A move that hands back to the guard eases into the guard's pose between these times before its end (anim_actions.gd
## starts the guard CHAIN = 0.1 s before the end, so the cross fade runs between two like poses and the feet stay put).
const HOME_FROM := 0.22
const HOME_TO := 0.1


static func build_all(root: Node, ids: Array) -> String:
	var picks: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(PICKS))
	var spec: Dictionary = picks.get("combat", {})
	if spec.is_empty():
		return "no combat block in " + PICKS
	var leads: Dictionary = picks.get("leads", {})
	for id in (ids if not ids.is_empty() else (spec.takedowns as Dictionary).keys()):
		var err := build(root, str(id), spec, str((leads.get(id, {}) as Dictionary).get("idle", "idle")))
		if err != "":
			return "%s: %s" % [id, err]
	return ""


static func build(root: Node, id: String, spec: Dictionary, idle: String) -> String:
	var mx := load(MX % id) as AnimationLibrary
	var ps := load(MODEL % id) as PackedScene
	if mx == null or ps == null:
		return "missing %s or %s" % [MX % id, MODEL % id]
	var lift := float((mx.get_meta("mixamo", {}) as Dictionary).get("lift", 0.0))
	var body := ps.instantiate() as Node3D
	var sk := body.get_node("GeneralSkeleton") as Skeleton3D
	var scale := LeadLooks.model_scale(id, body.get_meta("lead", {}))
	# every source clip fitted to this skeleton, without its root motion
	var rows := {}
	for m in spec.moves:
		rows[m] = spec.moves[m]
	for lead in spec.takedowns:
		var td: Dictionary = spec.takedowns[lead]
		rows["takedown_" + lead] = {"clip": td.clip, "kind": "attack", "limb": td.get("limb", ""), "from": td.get("from", -1.0), "to": td.get("to", -1.0)}
		rows["takedown_%s_victim" % lead] = {"clip": td.victim, "kind": "victim", "of": "takedown_" + lead, "down": true}
	var work := AnimationLibrary.new()
	work.add_animation("Idle", _fit(idle, sk))
	for m in rows:
		var c := str((rows[m] as Dictionary).get("clip", ""))
		if c != "" and not work.has_animation(c):
			var f := _fit(c, sk, bool((rows[m] as Dictionary).get("slip", false)))
			if f == null:
				return "no clip " + c
			work.add_animation(c, f)
	var k := Kit.new()
	k.setup(root, body, work)
	var out := AnimationLibrary.new()
	var meta := {}
	# the stance first (its feet are every standing move's), then the attacks (a victim's lead-in waits for its
	# attacker's contact)
	var spots := {}
	var guard := ""
	var order: Array = []
	for kd in ["stance", "attack"]:
		for m in rows:
			if str(rows[m].get("kind", "")) == kd:
				order.append(m)
	for m in rows:
		if not order.has(m):
			order.append(m)
	for m in order:
		var row: Dictionary = rows[m]
		var kind := str(row.get("kind", "reaction"))
		var info := {"kind": kind, "clip": str(row.get("clip", row.get("mirror", "")))}
		var clip: Animation
		if row.has("mirror"):
			var src := str(row.mirror)
			if not out.has_animation(src):
				return "%s mirrors %s, which is not built yet" % [m, src]
			clip = ClipOps.mirror(out.get_animation(src), sk)
			if guard != "":
				# a boxing guard is not symmetric: the mirrored move's change, laid on the guard itself
				clip = onto(clip, out.get_animation(guard))
			clip.loop_mode = Animation.LOOP_NONE
			info.merge(meta[src], false)
			info["mirror"] = src
		else:
			var c := str(row.clip)
			var a := work.get_animation(c)
			match kind:
				"attack":
					var s := _strike(k, c, str(row.get("limb", "")), float(row.get("from", -1.0)), float(row.get("to", -1.0)))
					clip = cut(a, s.t0, s.t1, lift)
					info.merge({"limb": s.limb, "srcContactS": snappedf(s.tc, 0.001)})
				"held", "stance":
					var pk := _peak(k, c) if kind == "held" else float(row.get("at", 0.0))
					clip = ClipOps.still(cut(a, 0.0, a.length, lift), pk)
					clip.loop_mode = Animation.LOOP_LINEAR
					info["atS"] = snappedf(pk, 0.001)
					info["hold"] = true
				_:
					var r := _reaction(k, c, bool(row.get("down", false)), float(row.get("from", -1.0)), float(row.get("to", -1.0)), bool(row.get("slip", false)))
					var pre := 0.0
					if kind == "victim":
						var of: Dictionary = meta[str(row.of)]
						pre = maxf(0.0, float(int(of.contact) - REACT_LEAD) / HZ - (r.onset - r.t0))
					clip = cut(a, r.t0, r.t1, lift, pre)
					if bool(row.get("slip", false)):
						clip = there_and_back(clip)
					info.merge({"onsetS": snappedf(r.onset - r.t0 + pre, 0.001)})
					if bool(row.get("down", false)):
						info["hold"] = true
		var standing := kind in ["attack", "reaction", "held"] and not bool(row.get("down", false)) and not bool(row.get("rise", false))
		if guard != "" and kind in ["attack", "reaction"] and not bool(row.get("down", false)):
			clip = home(clip, out.get_animation(guard))
		work.add_animation("_" + m, clip)
		if kind == "stance":
			guard = m
			# the guard's balls: where every standing move starts and ends
			k.pose("_" + m, 0.0)
			for side in Kit.SIDES:
				spots[side] = k.sole_points(side, k.sk.get_bone_global_pose(k.legs[side][2]))[1]
		if standing:
			info["slideRawCm"] = snappedf(slide(k, "_" + m) * 100.0, 0.1)
			info["offGuardCm"] = snappedf(_off_guard(k, "_" + m, spots) * 100.0, 0.1)
			clip = _pin(k, "_" + m, spots)
			work.add_animation("_" + m, clip)
		out.add_animation(m, clip)
		info["ticks"] = int(round(clip.length * HZ))
		info["hold"] = bool(info.get("hold", false))
		if kind == "attack":
			var ct := contact(k, "_" + m, str(info.limb))
			info["contact"] = int(ct.tick)
			info["reach"] = snappedf(float(ct.reach), 0.001)
		info["standing"] = standing or kind == "stance"
		if info.standing:
			info["slideCm"] = snappedf(slide(k, "_" + m) * 100.0, 0.1)
		meta[m] = info
		print("combat %s %s: %s" % [id, m, JSON.stringify(info)])
	out.set_meta("moves", meta)
	out.set_meta("scale", snappedf(scale, 0.0001))
	out.set_meta("source", "Mixamo combat clips (owner's account) fitted to %s by characters/tools/mixamo_combat.gd (P2-1160)" % id)
	var e := ResourceSaver.save(out, OUT % id, ResourceSaver.FLAG_COMPRESS)
	if e != OK:
		return "save %s: %d" % [OUT % id, e]
	var contacts := {}
	for m in meta:
		if meta[m].kind == "attack":
			contacts[m] = {"contact": meta[m].contact, "ticks": meta[m].ticks, "reachM": snappedf(float(meta[m].reach) * scale, 0.001), "limb": meta[m].limb}
	print("combat_contacts %s %s" % [id, JSON.stringify(contacts)])
	print("lead %s: %s, %d clips, %.2f MB" % [id, OUT % id, out.get_animation_list().size(), FileAccess.get_file_as_bytes(OUT % id).size() / 1e6])
	body.queue_free()
	return ""


## A source clip fitted to `sk` (mixamo.gd for_skeleton) without its Root track, or null. With `fold` the Root's travel
## is put back into the hips (the body moves as it really did; a slip keeps its planted feet still).
static func _fit(name: String, sk: Skeleton3D, fold := false) -> Animation:
	var a := Mixamo.clip(name)
	if a == null:
		return null
	var one := AnimationLibrary.new()
	one.add_animation("c", a)
	var f := Mixamo.for_skeleton(one, sk).get_animation("c").duplicate(true) as Animation
	var t := f.find_track(NodePath(P + "Root"), Animation.TYPE_POSITION_3D)
	if t >= 0:
		var h := f.find_track(NodePath(P + "Hips"), Animation.TYPE_POSITION_3D)
		if fold and h >= 0:
			var keys := []
			var n := int(ceil(f.length * FPS))
			for i in n + 1:
				var tm := minf(i / FPS, f.length)
				keys.append([tm, f.position_track_interpolate(h, tm) + f.position_track_interpolate(t, tm)])
			while f.track_get_key_count(h) > 0:
				f.track_remove_key(h, 0)
			for kv in keys:
				f.position_track_insert_key(h, float(kv[0]), kv[1])
		f.remove_track(t)
	f.loop_mode = Animation.LOOP_NONE
	return f


## The point of a striking limb in skeleton space: a hand's knuckles (the middle finger's first joint), a foot's ankle.
static func limb_point(sk: Skeleton3D, limb: String) -> Vector3:
	if limb.ends_with("Hand"):
		var kn := sk.find_bone(limb.trim_suffix("Hand") + "MiddleProximal")
		if kn >= 0:
			return sk.get_bone_global_pose(kn).origin
	return sk.get_bone_global_pose(sk.find_bone(limb)).origin


## Samples `f(k)` at 60 Hz over clip `c` (k posed at each tick): an Array of values, one per tick from 0.
static func _samples(k: Kit, c: String, f: Callable) -> Array:
	var a := k.lib.get_animation(c)
	var n := int(round(a.length * HZ))
	var out := []
	for i in n + 1:
		k.pose(c, minf(float(i) / HZ, a.length))
		out.append(f.call())
	return out


## A strike in clip `c`: the limb (given, or the hand or foot that goes furthest forward from its start), the contact
## time tc (furthest forward), and the cut [t0, t1]: from where the limb starts forward (less ANTICIPATION) to where it
## is back (plus SETTLE). `from` and `to` (seconds, -1 for the search) override the cut.
static func _strike(k: Kit, c: String, limb: String, from: float, to: float) -> Dictionary:
	var z := {}
	for l in LIMBS:
		if limb != "" and l != limb:
			continue
		z[l] = _samples(k, c, func() -> float: return limb_point(k.sk, l).z)
	var best := ""
	var rise := -1e9
	for l in z:
		var v: Array = z[l]
		var r := float(v.max()) - float(v[0])
		if r > rise:
			rise = r
			best = l
	var zs: Array = z[best]
	var ic := zs.find(zs.max())
	# the limb's place before the strike: its lowest forward in the 0.6 s before contact
	var i_lo := maxi(0, ic - int(0.6 * HZ))
	var lo := 1e9
	for i in range(i_lo, ic + 1):
		lo = minf(lo, float(zs[i]))
	var gate := lo + ONSET_SHARE * (float(zs[ic]) - lo)
	var i0 := ic
	while i0 > i_lo and float(zs[i0 - 1]) > gate:
		i0 -= 1
	var i1 := ic
	while i1 < zs.size() - 1 and float(zs[i1 + 1]) > gate:
		i1 += 1
	var L := k.lib.get_animation(c).length
	var t0 := maxf(0.0, i0 / HZ - ANTICIPATION) if from < 0.0 else from
	var t1 := minf(L, i1 / HZ + SETTLE) if to < 0.0 else to
	print("  strike %s: limb %s rise %.3f, contact %.3f s, onset %.3f, back %.3f, cut %.3f to %.3f" % [c, best, rise, ic / HZ, i0 / HZ, i1 / HZ, t0, t1])
	return {"limb": best, "tc": ic / HZ, "t0": t0, "t1": t1}


## The largest bone turn (degrees) of the pose bones between the clip's pose at `t` and its first pose.
static func _pose_off(a: Animation, t: float, first := 0.0) -> float:
	var worst := 0.0
	for b in POSE_BONES:
		var tr := a.find_track(NodePath(P + b), Animation.TYPE_ROTATION_3D)
		if tr < 0:
			continue
		var q0 := a.rotation_track_interpolate(tr, first)
		var q := a.rotation_track_interpolate(tr, t)
		worst = maxf(worst, rad_to_deg(q0.angle_to(q)))
	return worst


## A reaction in clip `c`: onset (the first move off the first pose), the cut [t0, t1] to where the body settles again,
## or with `down` to just after the hips reach their lowest (the body lies on).
static func _reaction(k: Kit, c: String, down: bool, from: float, to: float, slip := false) -> Dictionary:
	var a := k.lib.get_animation(c)
	var n := int(round(a.length * HZ))
	var i_on := 0
	while i_on < n and _pose_off(a, i_on / HZ) < ONSET_DEG:
		i_on += 1
	var t0 := maxf(0.0, i_on / HZ - ANTICIPATION) if from < 0.0 else from
	var t1 := a.length
	if slip:
		# the lean away up to the tick before a foot leaves the ground (the clip's hop travels, the slot plays in place)
		var soles := _samples(k, c, func() -> float:
			return maxf(k.sole_points("Left", k.sk.get_bone_global_pose(k.legs.Left[2]))[1].y, k.sole_points("Right", k.sk.get_bone_global_pose(k.legs.Right[2]))[1].y))
		var g := float(soles[0])
		var i := i_on
		while i + 1 < soles.size() and float(soles[i + 1]) <= g + PIN_TOL:
			i += 1
		t1 = i / HZ
	elif down:
		var hy := _samples(k, c, func() -> float: return k.sk.get_bone_global_pose(k.hips).origin.y)
		var lo := float(hy.min())
		var i := i_on
		while i < hy.size() and float(hy[i]) > lo + 0.03:
			i += 1
		t1 = minf(a.length, i / HZ + 0.25)
	else:
		var peak := i_on
		var worst := 0.0
		for i in range(i_on, n + 1):
			var d := _pose_off(a, i / HZ)
			if d > worst:
				worst = d
				peak = i
		var i := peak
		while i < n and _pose_off(a, i / HZ) > SETTLE_DEG:
			i += 1
		t1 = minf(a.length, i / HZ + 0.1)
	if to >= 0.0:
		t1 = to
	print("  reaction %s: onset %.3f, cut %.3f to %.3f%s" % [c, i_on / HZ, t0, t1, " (down)" if down else ""])
	return {"onset": maxf(t0, i_on / HZ), "t0": t0, "t1": t1}


## `a` played to its end and back again (a slip: lean away from the blow and come back to the guard), its length doubled.
static func there_and_back(a: Animation) -> Animation:
	var out := Animation.new()
	out.length = a.length * 2.0
	out.loop_mode = Animation.LOOP_NONE
	for t in a.get_track_count():
		var ty := a.track_get_type(t)
		var o := out.add_track(ty)
		out.track_set_path(o, a.track_get_path(t))
		var n := a.track_get_key_count(t)
		for i in n:
			out.track_insert_key(o, a.track_get_key_time(t, i), a.track_get_key_value(t, i))
		for i in range(n - 2, -1, -1):
			out.track_insert_key(o, out.length - a.track_get_key_time(t, i), a.track_get_key_value(t, i))
	return out


## How far (m) a ball of clip `c` stands off the guard's at the clip's start and end (the most of the four).
static func _off_guard(k: Kit, c: String, spots: Dictionary) -> float:
	if spots.is_empty():
		return 0.0
	var worst := 0.0
	for tm in [0.0, k.lib.get_animation(c).length]:
		k.pose(c, tm)
		for side in Kit.SIDES:
			var b: Vector3 = k.sole_points(side, k.sk.get_bone_global_pose(k.legs[side][2]))[1]
			worst = maxf(worst, Vector2(b.x - (spots[side] as Vector3).x, b.z - (spots[side] as Vector3).z).length())
	return worst


## The time of the pose furthest from the clip's first (a block's guard up).
static func _peak(k: Kit, c: String) -> float:
	var a := k.lib.get_animation(c)
	var best := 0.0
	var at := 0.0
	var t := 0.0
	while t <= a.length:
		var d := _pose_off(a, t)
		if d > best:
			best = d
			at = t
		t += 1.0 / HZ
	return at


## `a` from t0 to t1 with keys at FPS (one shot), the hips raised by `lift`, no Root track; `pre` seconds of the first
## pose held before it (a victim waiting for the blow).
static func cut(a: Animation, t0: float, t1: float, lift: float, pre := 0.0) -> Animation:
	var out := Animation.new()
	var L := t1 - t0 + pre
	out.length = L
	out.loop_mode = Animation.LOOP_NONE
	var nk := int(ceil(L * FPS))
	for t in a.get_track_count():
		var path := String(a.track_get_path(t))
		var ty := a.track_get_type(t)
		if path == P + "Root" or (ty != Animation.TYPE_ROTATION_3D and ty != Animation.TYPE_POSITION_3D):
			continue
		var o := out.add_track(ty)
		out.track_set_path(o, NodePath(path))
		var still := a.track_get_key_count(t) <= 1
		for i in (1 if still else nk + 1):
			var tm := minf(float(i) / FPS, L)
			var at := clampf(t0 + tm - pre, t0, t1)
			if ty == Animation.TYPE_ROTATION_3D:
				out.rotation_track_insert_key(o, tm, a.rotation_track_interpolate(t, at).normalized())
			else:
				var v := a.position_track_interpolate(t, at)
				if path == P + "Hips":
					v.y += lift
				out.position_track_insert_key(o, tm, v)
	return out


## The 60 Hz tick of clip `c` at which the limb is furthest forward, and its forward reach there (skeleton metres).
static func contact(k: Kit, c: String, limb: String) -> Dictionary:
	var zs := _samples(k, c, func() -> float: return limb_point(k.sk, limb).z)
	var i := zs.find(zs.max())
	return {"tick": i, "reach": float(zs[i])}


## The most a planted sole moves over the ground (skeleton metres) in clip `c`: per foot, over each run of ticks with
## the ball within PIN_TOL of the clip's lowest, the largest flat distance from where the run began.
static func slide(k: Kit, c: String) -> float:
	var pts := _samples(k, c, func() -> Array:
		return [k.sole_points("Left", k.sk.get_bone_global_pose(k.legs.Left[2]))[1], k.sole_points("Right", k.sk.get_bone_global_pose(k.legs.Right[2]))[1]])
	var worst := 0.0
	for s in 2:
		var lo := 1e9
		for p in pts:
			lo = minf(lo, (p[s] as Vector3).y)
		var start := Vector3.INF
		for p in pts:
			var b: Vector3 = p[s]
			if b.y > lo + PIN_TOL:
				start = Vector3.INF
				continue
			if start == Vector3.INF:
				start = b
			worst = maxf(worst, Vector2(b.x - start.x, b.z - start.z).length())
	return worst


## Clip `c` (in the kit's library) with each planted foot held: over every run of at least PIN_MIN ticks where the
## ball is within PIN_TOL of the clip's lowest the ball stands still, on the guard's spot (`spots`: side -> the guard's
## ball, the stance every standing move starts and ends in) or, without spots, where the run began; in the air between
## two runs the foot follows the clip shifted from where it left to where it lands (eased), so a step becomes a lift
## and a set down on the stance and the moves flow into each other and back to the guard without a foot skating. The
## ankle is moved by leg IK, the foot keeping its turn; only the leg bones change (60 keys a second).
## Clip `a` easing into the first pose of `base` (the guard) from HOME_FROM to HOME_TO before its end, keyed at FPS.
static func home(a: Animation, base: Animation) -> Animation:
	var out := Animation.new()
	out.length = a.length
	out.loop_mode = a.loop_mode
	var at := {}
	for t in base.get_track_count():
		at[str(base.track_get_path(t)) + str(base.track_get_type(t))] = t
	var nk := int(ceil(a.length * FPS))
	for t in a.get_track_count():
		var ty := a.track_get_type(t)
		if ty != Animation.TYPE_ROTATION_3D and ty != Animation.TYPE_POSITION_3D:
			continue
		var o := out.add_track(ty)
		out.track_set_path(o, a.track_get_path(t))
		var bt: int = at.get(str(a.track_get_path(t)) + str(ty), -1)
		for kk in nk + 1:
			var tm := minf(kk / FPS, a.length)
			var w := smoothstep(a.length - HOME_FROM, a.length - HOME_TO, tm) if bt >= 0 else 0.0
			if ty == Animation.TYPE_ROTATION_3D:
				var q := a.rotation_track_interpolate(t, tm)
				out.rotation_track_insert_key(o, tm, q.slerp(base.rotation_track_interpolate(bt, 0.0), w) if w > 0.0 else q)
			else:
				var v := a.position_track_interpolate(t, tm)
				out.position_track_insert_key(o, tm, v.lerp(base.position_track_interpolate(bt, 0.0), w) if w > 0.0 else v)
	return out


## Clip `a` laid on the first pose of `base`: each bone turns from base's pose by what it turns in `a` since a's first
## tick, and the hips move by what they move since then; a's own start pose is dropped.
static func onto(a: Animation, base: Animation) -> Animation:
	var out := Animation.new()
	out.length = a.length
	out.loop_mode = a.loop_mode
	var at := {}
	for t in base.get_track_count():
		at[str(base.track_get_path(t)) + str(base.track_get_type(t))] = t
	for t in a.get_track_count():
		var ty := a.track_get_type(t)
		if ty != Animation.TYPE_ROTATION_3D and ty != Animation.TYPE_POSITION_3D:
			continue
		var o := out.add_track(ty)
		out.track_set_path(o, a.track_get_path(t))
		var bt: int = at.get(str(a.track_get_path(t)) + str(ty), -1)
		if ty == Animation.TYPE_ROTATION_3D:
			var q0 := a.rotation_track_interpolate(t, 0.0)
			var b := base.rotation_track_interpolate(bt, 0.0) if bt >= 0 else q0
			for kk in a.track_get_key_count(t):
				var q: Quaternion = a.track_get_key_value(t, kk)
				out.rotation_track_insert_key(o, a.track_get_key_time(t, kk), (b * (q0.inverse() * q)).normalized())
		else:
			var p0 := a.position_track_interpolate(t, 0.0)
			var bp := base.position_track_interpolate(bt, 0.0) if bt >= 0 else p0
			for kk in a.track_get_key_count(t):
				out.position_track_insert_key(o, a.track_get_key_time(t, kk), bp + (a.track_get_key_value(t, kk) as Vector3) - p0)
	return out


static func _pin(k: Kit, c: String, spots := {}) -> Animation:
	var a := k.lib.get_animation(c)
	var n := int(round(a.length * HZ))
	var balls := []
	for i in n + 1:
		k.pose(c, minf(i / HZ, a.length))
		var row := {}
		for side in Kit.SIDES:
			row[side] = k.sole_points(side, k.sk.get_bone_global_pose(k.legs[side][2]))[1]
		balls.append(row)
	var hold := {"Left": {}, "Right": {}}
	for side in Kit.SIDES:
		var lo := 1e9
		for r in balls:
			lo = minf(lo, (r[side] as Vector3).y)
		var runs := []
		var i := 0
		while i <= n:
			if (balls[i][side] as Vector3).y > lo + PIN_TOL:
				i += 1
				continue
			var j := i
			while j + 1 <= n and (balls[j + 1][side] as Vector3).y <= lo + PIN_TOL:
				j += 1
			if j - i + 1 >= PIN_MIN or i == 0 or j == n:
				runs.append([i, j])
			i = j + 1
		# anchors [from, to, spot]: the planted runs, and with spots the clip's first and last tick too, so a
		# standing move starts and ends with both feet on the guard's spots whether the foot is down there or not
		var anchors := []
		for r in runs:
			anchors.append([r[0], r[1], spots[side] if spots.has(side) else balls[r[0]][side]])
		if spots.has(side):
			if anchors.is_empty() or int(anchors[0][0]) > 0:
				anchors.push_front([0, 0, spots[side]])
			if int(anchors[-1][1]) < n:
				anchors.append([n, n, spots[side]])
		if anchors.is_empty():
			continue
		var at := 0
		for q in n + 1:
			while at < anchors.size() - 1 and q > int(anchors[at][1]):
				at += 1
			var r0: int = anchors[at][0]
			var r1: int = anchors[at][1]
			var src: Vector3 = balls[q][side]
			var target: Vector3
			if q >= r0 and q <= r1:
				target = anchors[at][2]
			elif q < r0 and at > 0:
				# in the air between two anchors: the shift from where the foot left to where it lands, eased
				var a0: int = anchors[at - 1][1]
				var off_a: Vector3 = (anchors[at - 1][2] as Vector3) - (balls[a0][side] as Vector3)
				var off_b: Vector3 = (anchors[at][2] as Vector3) - (balls[r0][side] as Vector3)
				target = src + off_a.lerp(off_b, smoothstep(0.0, 1.0, float(q - a0) / float(r0 - a0)))
			elif q < r0:
				target = src + (anchors[0][2] as Vector3) - (balls[r0][side] as Vector3)
			else:
				target = src + (anchors[at][2] as Vector3) - (balls[r1][side] as Vector3)
			hold[side][q] = [1.0, target]
	var keys := {}
	for side in Kit.SIDES:
		for b in k.legs[side]:
			keys[b] = []
	for i in n + 1:
		k.pose(c, minf(i / HZ, a.length))
		for side in Kit.SIDES:
			if hold[side].has(i):
				var hv: Array = hold[side][i]
				var f := k.sk.get_bone_global_pose(k.legs[side][2])
				var ball := f * (k.ball[side] as Vector3)
				var at: Vector3 = hv[1]
				var target := f.origin + Vector3(at.x - ball.x, 0.0, at.z - ball.z)
				LegIK.solve(k.sk, k.legs[side], f.origin.lerp(target, float(hv[0])), f.basis.orthonormalized(), true, true)
			for b in k.legs[side]:
				keys[b].append(k.sk.get_bone_pose_rotation(b))
	var out := a.duplicate(true) as Animation
	for b in keys:
		var path := NodePath(P + String(k.sk.get_bone_name(b)))
		var t := out.find_track(path, Animation.TYPE_ROTATION_3D)
		if t < 0:
			t = out.add_track(Animation.TYPE_ROTATION_3D)
			out.track_set_path(t, path)
		while out.track_get_key_count(t) > 0:
			out.track_remove_key(t, 0)
		for i in n + 1:
			out.rotation_track_insert_key(t, minf(i / HZ, a.length), (keys[b][i] as Quaternion).normalized())
	return out

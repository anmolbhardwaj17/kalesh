## The playback life of the crowd (P2-730; docs/ARCHITECTURE.md "People (P2-162)"): what makes the people of
## game/ai/people.gd read as people and not as clips. Owned by people.gd, stepped from its tick.
##   stroll    a walker's cruise is drawn from STROLL (1.0 to 1.4 m/s; elders ELDER) and the walk clip is the one whose own
##             speed at the person's size plays it at a rate within RATE (0.9 to 1.15): no march, no foot slide.
##   idles     a standing person cycles the clips of its pose (idle, listen, wait, talk, phone; a hailer waves between
##             idles; a sitter between the sits of its seat), each held IDLE_DWELL; a stopped walker turns to one of
##             its two idles after STILL_TO_IDLE_S.
##   blends    every clip change fades over the time of its transition (BLEND) with smoothstep, the same curve as
##             rig/xfade_ease.tres of the player (crowd_body.gdshader); the time rides in the instance data.
##   gaze      people within GAZE_M of the camera turn their head (and neck) toward the player near them, a moving
##             vehicle close by or a talker of their group, held a few seconds, then back to the front; the turn eases
##             over its own time on the GPU (crowd_bodies.gd gaze, gaze_tex), the CPU writes only target changes.
## Pure parts are static (game/tests/test_people_life.gd); the runtime keeps per person state in people.gd's rows.
## Only Mixamo clips play on the street (owner 2026-11-29, crowd_bodies.gd mixamo_only).
extends RefCounted

const STROLL := Vector2(1.0, 1.4)
const ELDER := Vector2(1.0, 1.15)
const RATE := Vector2(0.9, 1.15)
## Seconds of each fade by transition: "<kind before>><kind now>" (walk, stand, sit), else "default".
const BLEND := {"walk>stand": 0.55, "stand>walk": 0.4, "stand>stand": 1.1, "walk>walk": 0.6, "sit>sit": 1.0, "default": 0.5}
const STILL_TO_IDLE_S := 1.0
## Seconds a standing person holds an idle before the next one (drawn per change).
const IDLE_DWELL := Vector2(6.0, 15.0)
## The head layer: who gets one, the reach of each target and the turn.
const GAZE_M := 24.0
const PLAYER_M := 9.0
const TRAFFIC_M := 14.0
const MAX_YAW := 1.13
const SEE_YAW := 1.92
const TURN_RAD_S := 2.4
const HOLD_S := Vector2(1.6, 4.0)
const REST_S := Vector2(1.0, 3.5)
## People looked at per tick, and how often the vehicles round the camera are read (s).
const GAZE_SLICE := 28
const TRAFFIC_EVERY_S := 0.4
## Stand poses -> the clip tags their idles cycle through (people.gd POSE_TAGS gives the first clip).
const CYCLE_TAGS := {"idle": ["idle"], "listen": ["idle", "listen"], "wait": ["wait", "idle"], "talk": ["talk"],
	"phone": ["phone"], "hail": ["hail", "idle"]}


## A walker's cruise (m/s) from a draw r in 0..1: a hump in the middle of the range, elders slower.
static func stroll_speed(r: float, r2: float, elder: bool) -> float:
	var span := ELDER if elder else STROLL
	return lerpf(span.x, span.y, (r + r2) * 0.5)


## The walk clip for a cruise `speed`: `owns` {clip id: its own speed at the person's size (m/s)}. The clip that plays
## the speed nearest rate 1 within RATE; when none can, the speed moves to the nearest a clip can play inside STROLL
## (or the clip's band when the two do not meet). {clip, rate, speed}, {} when there is no clip.
static func fit_walk(speed: float, owns: Dictionary) -> Dictionary:
	var best := {}
	var best_cost := INF
	for c: String in owns:
		var own := float(owns[c])
		if own <= 0.05:
			continue
		var lo := maxf(own * RATE.x, STROLL.x)
		var hi := minf(own * RATE.y, STROLL.y)
		var s := clampf(speed, lo, hi) if lo <= hi else clampf(speed, own * RATE.x, own * RATE.y)
		# the speed moved first, then how far from the clip's own pace
		var cost := absf(s - speed) * 10.0 + absf(s / own - 1.0) + (5.0 if lo > hi else 0.0)
		if cost < best_cost:
			best_cost = cost
			best = {"clip": c, "rate": s / own, "speed": s}
	return best


static func blend_s(from_kind: String, to_kind: String) -> float:
	return float(BLEND.get("%s>%s" % [from_kind, to_kind], BLEND["default"]))


## Seconds until the next idle: about two plays of the clip, inside IDLE_DWELL.
static func idle_dwell(clip_len: float, r: float) -> float:
	var base := clampf(clip_len * 2.0, IDLE_DWELL.x, IDLE_DWELL.y)
	return clampf(base * lerpf(0.75, 1.3, r), IDLE_DWELL.x, IDLE_DWELL.y)


## The next clip of a cycle: any but the current one (`list` of ids), from a draw r; "" when there is no other.
static func next_idle(list: Array, current: String, r: float) -> String:
	var others := list.filter(func(c: Variant) -> bool: return str(c) != current)
	if others.is_empty():
		return ""
	return str(others[mini(int(r * others.size()), others.size() - 1)])


## The head turn (radians, about the body's up, + toward the person's left as the shader turns it) that faces `target`
## from `pos` for a body facing the compass `heading` (radians, 0 north, clockwise; east +X, north -Z). NAN when the
## target is behind beyond SEE_YAW (out of the corner of the eye); else clamped to MAX_YAW.
static func yaw_to(pos: Vector3, heading: float, target: Vector3) -> float:
	var dx := target.x - pos.x
	var dz := target.z - pos.z
	if dx * dx + dz * dz < 0.01:
		return NAN
	var rel := wrapf(atan2(dx, -dz) - heading, -PI, PI)
	if absf(rel) > SEE_YAW:
		return NAN
	return -clampf(rel, -MAX_YAW, MAX_YAW)


## The target a person looks at: `cands` [{pos: Vector3, kind: player | traffic | talker, w}] scored by kind and
## closeness, those behind skipped. {kind, yaw, score} or {} (look ahead).
static func pick_gaze(pos: Vector3, heading: float, cands: Array) -> Dictionary:
	var best := {}
	var best_s := 0.0
	for c: Dictionary in cands:
		var to: Vector3 = c.pos
		var d := Vector2(to.x - pos.x, to.z - pos.z).length()
		var reach := PLAYER_M if str(c.kind) == "player" else (TRAFFIC_M if str(c.kind) == "traffic" else 4.0)
		if d > reach:
			continue
		var yaw := yaw_to(pos, heading, to)
		if is_nan(yaw):
			continue
		var s := float(c.get("w", 1.0)) * (1.0 - d / reach * 0.7)
		if s > best_s:
			best_s = s
			best = {"kind": c.kind, "yaw": yaw, "score": s}
	return best


## Seconds a head takes to turn by `dyaw` radians.
static func turn_s(dyaw: float) -> float:
	return clampf(absf(dyaw) / TURN_RAD_S, 0.3, 0.9)


## (P2-730) bodies.json -> {body id: {clip id: true}} for every clip of a row (its own, then the shared tables) whose
## src is not a Mixamo clip (`mx:`). Pure.
static func foreign_clips(data: Dictionary) -> Dictionary:
	var out := {}
	for b: Dictionary in data.get("bodies", []):
		var srcs := {}
		for table: Variant in [data.get("clips", {}), data.get("mhClips", {}), b.get("clips", {})]:
			if table is Dictionary:
				for c: String in table:
					srcs[c] = str((table[c] as Dictionary).get("src", ""))
		var bad := {}
		for c: String in srcs:
			if not str(srcs[c]).begins_with("mx:"):
				bad[c] = true
		out[str(b.id)] = bad
	return out

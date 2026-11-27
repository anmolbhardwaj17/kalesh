## The breaking parts of one car (P2-337, harness/design/VEHICLE_PLATFORM.md sections 7 and 11 "Glass and lamps",
## "Hanging and falling parts", "Saved"): pure data, no nodes (breaking_parts.gd draws it).
## - Glass and lamps: two bits a part. Glass that cracks and shatters (`crack_shatter`) goes fine, cracked, gone; the
##   windscreen (`crack_stay`, laminated) cracks and stays (each hit adds its own crack, MAX_CRACKS in all); a lamp
##   (`crack_dead`) goes fine, cracked, dead. A lamp's lens and bowls (its child parts) follow it. A hit steps a part
##   once an impact (CRACK_KMH and CRACK_W: the hit's reach takes it), twice when it is very hard (TWO_STEP_KMH).
##   Each crack keeps its point: the hit point held to the part's box, where the shader starts the crack lines.
## - Holds: every part that can come off (hang_fall, flap_fly, swing_fall, bounce_fall, fold_fall, crack_fall, fall)
##   has a hold from 1 to 0. A hit lowers it by loss_for(kmh) times the hit's weight on the part (weight(): 1 within
##   its box, 0 a reach past it) times the part's strength factor (sqrt of 1500 N over its hold_n): a bumper takes
##   LOSS_FULL from a 40 to 60 km/h hit; a part already hanging takes HANGING_SHARE of it (it is off its clips at the
##   face that is hit and folds back against the car): hit by its centre or up to 15 percent off it, a bumper hangs after
##   one 50 km/h nose hit, still hangs after two and falls on the third. An impact over several ticks takes its largest loss once.
##   Under HANG it hangs (a flap_fly bonnet's latch is broken: it flaps with the wind; a crack_fall grille is cracked;
##   a fall part has no hanging state), at 0 it falls. A bonnet off its latch flies off at speed (breaking_parts.gd).
## - The end a clipped part hangs from (`end`, -1 its left end, 1 its right) is the one away from the hit that made it
##   hang, so a bumper hit on its left hangs from its right clip and drops its left end.
## - pack() / unpack(): the state in bytes (2 to 3 a changed part, 8 a crack): what a save keeps; a hold sits on the
##   packed step (1/255), so what is drawn is what a save gives back.
## No class_name: loaded by path.
extends RefCounted

const BodyPack := preload("res://vehicles/platform/body_pack.gd")

const FINE := 0
const CRACKED := 1
## Glass gone, or a lamp dead.
const GONE := 2
const HOLD_KINDS := ["hang_fall", "flap_fly", "swing_fall", "bounce_fall", "fold_fall", "crack_fall", "fall"]
const GLASS_KINDS := ["crack_stay", "crack_shatter", "crack_dead"]
const HANG := 0.5
const MIN_KMH := 10.0
const CRACK_KMH := 12.0
const CRACK_W := 0.1
const TWO_STEP_KMH := 70.0
const TWO_STEP_W := 0.6
## A bumper's hold lost to one hit: LOSS_FULL from FULL_FROM to FULL_TO km/h (three 50 km/h head-on hits: it hangs
## after the first, still hangs after the second, falls on the third), LOSS_HARD more by HARD_KMH.
const LOSS_FULL := 0.62
const LOSS_FROM := 10.0
const FULL_FROM := 40.0
const FULL_TO := 60.0
const HARD_KMH := 90.0
const LOSS_HARD := 0.64
const HANGING_SHARE := 0.5
const REF_HOLD_N := 1500.0
const MAX_CRACKS := 8
## How far a crack's lines run on each kind (m): the screen's spread wide, a door pane's to its frame, a lens's small.
const CRACK_R := {"glass_screen": 0.42, "glass": 0.34, "lamp": 0.16}

## id -> {idx, breaks, box (AABB, Lean frame), hold, bits, end, strength, parent}
var parts := {}
## [{part (id), p (Lean frame), r}] oldest first
var cracks: Array[Dictionary] = []
## event -> {loss: {id: applied}, step: {id: true}, hanging: {id: bool}}
var _events := {}
var version := 0


## The tracked parts of a pack in the Lean frame (pack space plus `offset`). A lamp's box takes its children's (the
## lens over it reaches lower on an imported lamp).
func setup(pack: Dictionary, offset: Vector3) -> void:
	parts.clear()
	for id: String in pack.order:
		var p: Dictionary = pack.parts[id]
		var br := str((p.get("damage", {}) as Dictionary).get("breaks", "none"))
		if not (br in HOLD_KINDS or br in GLASS_KINDS):
			continue
		var par := str((p.mount as Dictionary).get("parent", ""))
		# a lens or bowl of a lamp follows its lamp
		if br == "crack_dead" and par != "" and str(pack.parts[par].get("damage", {}).get("breaks", "")) == "crack_dead":
			continue
		var box := BodyPack.part_aabb(p)
		if br == "crack_dead":
			for c: String in BodyPack.children(pack, id):
				box = box.merge(BodyPack.part_aabb(pack.parts[c]))
		box.position += offset
		var hn := float((p.damage as Dictionary).get("hold_n", REF_HOLD_N))
		parts[id] = {"idx": int(p.idx), "breaks": br, "box": box, "hold": 1.0, "bits": FINE, "end": 0, "parent": par,
			"strength": clampf(sqrt(REF_HOLD_N / maxf(hn, 1.0)), 0.5, 2.5), "glass": bool(p.get("glass", false))}
	version += 1


## A bumper's hold lost to a hit of kmh (before its weight and strength).
static func loss_for(kmh: float) -> float:
	return LOSS_FULL * clampf((kmh - LOSS_FROM) / (FULL_FROM - LOSS_FROM), 0.0, 1.0) \
		+ LOSS_HARD * clampf((kmh - FULL_TO) / (HARD_KMH - FULL_TO), 0.0, 1.0)


## A hit's weight on a box: 1 when the point is in it, falling to 0 at `reach` (m) from it.
static func weight(box: AABB, c: Vector3, reach: float) -> float:
	var q := Vector3(clampf(c.x, box.position.x, box.end.x), clampf(c.y, box.position.y, box.end.y), clampf(c.z, box.position.z, box.end.z))
	return clampf(1.0 - q.distance_to(c) / maxf(reach, 0.01), 0.0, 1.0)


static func clamp_to(box: AABB, c: Vector3) -> Vector3:
	return Vector3(clampf(c.x, box.position.x, box.end.x), clampf(c.y, box.position.y, box.end.y), clampf(c.z, box.position.z, box.end.z))


func is_hold(id: String) -> bool:
	return parts.has(id) and str(parts[id].breaks) in HOLD_KINDS


func hanging(id: String) -> bool:
	if not is_hold(id):
		return false
	var e: Dictionary = parts[id]
	return float(e.hold) < HANG and float(e.hold) > 0.0 and str(e.breaks) not in ["fall", "crack_fall"]


func fallen(id: String) -> bool:
	return is_hold(id) and float(parts[id].hold) <= 0.0


## The glass or lamp state: FINE, CRACKED or GONE (dead).
func bits(id: String) -> int:
	return int(parts[id].bits) if parts.has(id) else FINE


## A part is gone from the car: fallen, or its glass gone, or an ancestor fallen.
func off_car(id: String) -> bool:
	var k := id
	for i in 6:
		if not parts.has(k):
			return false
		var e: Dictionary = parts[k]
		if fallen(k) or (bool(e.glass) and int(e.bits) == GONE and str(e.breaks) == "crack_shatter"):
			return true
		k = str(e.parent)
		if k == "":
			return false
	return false


## One hit in the Lean frame: centre c, speed change kmh, reach (m, the dent's radius), event (-1: a new impact each
## call). Answers the changes [{part, what (crack, dead, gone, hang, fall), at}] in the order they happened.
func hit(c: Vector3, kmh: float, reach: float, event := -1) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	if kmh < MIN_KMH:
		return out
	var ev: Dictionary = _events.get(event, {}) if event >= 0 else {}
	if ev.is_empty():
		ev = {"loss": {}, "step": {}, "hanging": {}}
		if event >= 0:
			_events[event] = ev
			_prune()
	var base := loss_for(kmh)
	for id: String in parts:
		var e: Dictionary = parts[id]
		if off_car(id):
			continue
		var w := weight(e.box, c, reach)
		if w <= 0.0:
			continue
		var br := str(e.breaks)
		if br in GLASS_KINDS:
			if (ev.step as Dictionary).has(id) or kmh < CRACK_KMH or w < CRACK_W:
				continue
			ev.step[id] = true
			var n := 2 if kmh >= TWO_STEP_KMH and w >= TWO_STEP_W else 1
			var at := clamp_to(e.box, c)
			for k in n:
				_step_glass(id, e, at, out)
			continue
		# a hold
		if not (ev.hanging as Dictionary).has(id):
			ev.hanging[id] = hanging(id)
		var share := HANGING_SHARE if bool(ev.hanging[id]) else 1.0
		var want := base * w * float(e.strength) * share
		var had := float((ev.loss as Dictionary).get(id, 0.0))
		if want <= had:
			continue
		ev.loss[id] = want
		var was_hang := hanging(id)
		var h0 := float(e.hold)
		e.hold = _q(maxf(0.0, h0 - (want - had)))
		if float(e.hold) <= 0.0:
			out.append({"part": id, "what": "fall", "at": c})
		elif float(e.hold) < HANG and h0 >= HANG:
			# the end it hangs from: the one away from the hit
			var mid := (e.box as AABB).get_center()
			e.end = 1 if c.x <= mid.x else -1
			if br == "crack_fall":
				e.bits = CRACKED
				out.append({"part": id, "what": "crack", "at": clamp_to(e.box, c)})
			elif br != "fall" and not was_hang:
				out.append({"part": id, "what": "hang", "at": c})
	if not out.is_empty():
		version += 1
	return out


func _step_glass(id: String, e: Dictionary, at: Vector3, out: Array[Dictionary]) -> void:
	var b := int(e.bits)
	var br := str(e.breaks)
	if br == "crack_stay":
		# laminated: each hit adds a crack, it never falls out
		e.bits = CRACKED
		_add_crack(id, at)
		out.append({"part": id, "what": "crack", "at": at})
		return
	if b >= GONE:
		return
	e.bits = b + 1
	if e.bits == CRACKED:
		_add_crack(id, at)
		out.append({"part": id, "what": "crack", "at": at})
	else:
		out.append({"part": id, "what": "dead" if br == "crack_dead" else "gone", "at": at})


func _add_crack(id: String, at: Vector3) -> void:
	var r := float(CRACK_R.glass_screen) if id == "glass_screen" else (float(CRACK_R.lamp) if str(parts[id].breaks) == "crack_dead" else float(CRACK_R.glass))
	cracks.append({"part": id, "p": (at * 1000.0).round() / 1000.0, "r": r})
	if cracks.size() > MAX_CRACKS:
		cracks.remove_at(0)


## Sets a part's hold (a bonnet flown off at speed: 0) and answers the change, if any.
func set_hold(id: String, h: float) -> Dictionary:
	if not is_hold(id):
		return {}
	var e: Dictionary = parts[id]
	var h0 := float(e.hold)
	e.hold = _q(clampf(h, 0.0, 1.0))
	version += 1
	if float(e.hold) <= 0.0 and h0 > 0.0:
		return {"part": id, "what": "fall", "at": (e.box as AABB).get_center()}
	return {}


func clear() -> void:
	for id: String in parts:
		parts[id].hold = 1.0
		parts[id].bits = FINE
		parts[id].end = 0
	cracks.clear()
	_events.clear()
	version += 1


func _prune() -> void:
	if _events.size() > 16:
		var ks := _events.keys()
		ks.sort()
		for k in ks.slice(0, ks.size() - 16):
			_events.erase(k)


static func _q(h: float) -> float:
	return roundf(h * 255.0) / 255.0


## The changed parts and the cracks in bytes: [n, per part idx, flags (bits 0-1 the glass or lamp state, bits 2-3 the
## hanging end + 1), hold (1/255)], then [n, per crack part idx, x, y, z (int16 mm), r (cm)].
func pack() -> PackedByteArray:
	var by_idx := {}
	var out := PackedByteArray()
	var changed: Array[String] = []
	for id: String in parts:
		var e: Dictionary = parts[id]
		by_idx[int(e.idx)] = id
		if float(e.hold) < 1.0 or int(e.bits) != FINE:
			changed.append(id)
	out.resize(1 + changed.size() * 3 + 1 + cracks.size() * 8)
	out[0] = changed.size()
	var at := 1
	for id in changed:
		var e: Dictionary = parts[id]
		out[at] = int(e.idx)
		out[at + 1] = (int(e.bits) & 3) | ((int(e.end) + 1) << 2)
		out[at + 2] = clampi(roundi(float(e.hold) * 255.0), 0, 255)
		at += 3
	out[at] = cracks.size()
	at += 1
	for k: Dictionary in cracks:
		out[at] = int(parts[k.part].idx)
		var p: Vector3 = k.p
		for j in 3:
			out.encode_s16(at + 1 + j * 2, clampi(roundi(p[j] * 1000.0), -32767, 32767))
		out[at + 7] = clampi(roundi(float(k.r) * 100.0), 0, 255)
		at += 8
	return out


func unpack(bytes: PackedByteArray) -> bool:
	clear()
	if bytes.is_empty():
		return true
	var by_idx := {}
	for id: String in parts:
		by_idx[int(parts[id].idx)] = id
	var n := int(bytes[0])
	var at := 1
	if bytes.size() < 1 + n * 3 + 1:
		return false
	for i in n:
		var id := str(by_idx.get(int(bytes[at]), ""))
		if id != "":
			var e: Dictionary = parts[id]
			e.bits = int(bytes[at + 1]) & 3
			e.end = ((int(bytes[at + 1]) >> 2) & 3) - 1
			e.hold = float(bytes[at + 2]) / 255.0
		at += 3
	var m := int(bytes[at])
	at += 1
	if bytes.size() < at + m * 8:
		return false
	for i in m:
		var id := str(by_idx.get(int(bytes[at]), ""))
		if id != "":
			var p := Vector3(bytes.decode_s16(at + 1), bytes.decode_s16(at + 3), bytes.decode_s16(at + 5)) / 1000.0
			cracks.append({"part": id, "p": p, "r": float(bytes[at + 7]) / 100.0})
		at += 8
	version += 1
	return true


## The parts that are not as made: {id: {hold, bits, end, hanging, fallen}}, and the cracks.
func report() -> Dictionary:
	var out := {}
	for id: String in parts:
		var e: Dictionary = parts[id]
		if float(e.hold) < 1.0 or int(e.bits) != FINE:
			out[id] = {"hold": snappedf(float(e.hold), 0.001), "bits": int(e.bits), "state": ["fine", "cracked", "dead" if str(e.breaks) == "crack_dead" else "gone"][int(e.bits)],
				"end": int(e.end), "hanging": hanging(id), "fallen": fallen(id), "breaks": e.breaks}
	var cr := []
	for k: Dictionary in cracks:
		var p: Vector3 = k.p
		cr.append({"part": k.part, "p": [p.x, p.y, p.z], "r": k.r})
	return {"parts": out, "cracks": cr}

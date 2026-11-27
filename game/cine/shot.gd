## One shot schema for every camera move of the game (P2-487, harness/design/REELS.md): reels, the trailer, mission
## intros, cutscenes and later photo mode. A shot file is JSON:
##   {id, length_s, keys: [{t, pos: [x, y, z], look: [x, y, z], fov, roll, focus_m, hour}], ease, speed: [[u, speed]],
##    shake: {amp_deg, freq_hz, seed}, lens: {dolly_zoom, dof: {on, focus_m, aperture}, near, far},
##    anchor: {kind: world | node | agent | player, id}, subject: {kind, id}, hand_back: {blend_s}}
## Only keys (with t and pos) are required. `anchor` is reserved for the follow mode task: every kind is accepted and the
## camera keeps world coordinates for now. `subject` names what the shot films, for the scout. `hand_back.blend_s` is
## how long the end of a shot played in the game eases into the game camera (cine_camera.gd).
## The loader also reads the old storyboard shots (harness/design/CINEMATOGRAPHY.md "Storyboard format": duration_s,
## dolly_zoom or motion, dof, near and far at the top, cut_in "ramp"), so the reel rig and a shot file give the same spec.
## Pure data: no nodes. Tested by game/tests/test_cine_shot.gd.
extends RefCounted

const CamPath := preload("res://cine/cam_path.gd")
const EASES := ["linear", "none", "in", "out", "inout"]
const ANCHORS := ["world", "node", "agent", "player"]
## The speed ramp of a storyboard shot cut in with "ramp" and no speed keys: fast, settling to real time.
const RAMP_IN := [[0.0, 2.5], [0.45, 1.0]]


## The spec the camera plays: {id, length_s, keys (normalised, CamPath.normalise), ease, speed, shake (or null),
## lens: {dolly_zoom, dof, near, far (-1: the game camera's)}, anchor, subject, hand_back: {blend_s}}.
static func spec(d: Dictionary) -> Dictionary:
	var keys := CamPath.normalise(d.get("keys", []) if d.get("keys") is Array else [])
	var lens: Dictionary = d.lens if d.get("lens") is Dictionary else {}
	var speed: Array = d.speed if d.get("speed") is Array else []
	if speed.is_empty() and str(d.get("cut_in", "")) == "ramp":
		speed = RAMP_IN.duplicate(true)
	var hb: Dictionary = d.hand_back if d.get("hand_back") is Dictionary else {}
	return {
		"id": str(d.get("id", "")),
		"length_s": float(d.get("length_s", d.get("duration_s", 2.0))),
		"keys": keys,
		"ease": str(d.get("ease", "inout" if keys.size() == 2 else "linear")),
		"speed": speed,
		"shake": d.shake if d.get("shake") is Dictionary else null,
		"lens": {
			"dolly_zoom": bool(lens.get("dolly_zoom", d.get("dolly_zoom", false))) or str(d.get("motion", "")) == "dolly_zoom",
			"dof": lens.dof if lens.get("dof") is Dictionary else (d.dof if d.get("dof") is Dictionary else {}),
			"near": float(lens.get("near", d.get("near", 0.05))),
			"far": float(_first(lens.get("far"), d.get("far"), -1.0)),
		},
		"anchor": d.anchor if d.get("anchor") is Dictionary else {"kind": "world"},
		"subject": d.subject if d.get("subject") is Dictionary else {},
		"hand_back": {"blend_s": float(hb.get("blend_s", 0.75))},
	}


## Every fault of a raw shot, each naming its field ("keys[1].pos: ..."); empty when the shot is good.
static func validate(d: Variant) -> Array[String]:
	var e: Array[String] = []
	if not (d is Dictionary):
		e.append("shot: must be an object")
		return e
	var s: Dictionary = d
	if not (s.get("keys") is Array) or (s.keys as Array).is_empty():
		e.append("keys: must be a list of one or more keys {t, pos}")
	else:
		var seen := {}
		for i in (s.keys as Array).size():
			var k: Variant = s.keys[i]
			var at := "keys[%d]" % i
			if not (k is Dictionary):
				e.append("%s: must be an object {t, pos}" % at)
				continue
			if not _num(k.get("t")) or float(k.t) < 0.0:
				e.append("%s.t: must be a number of seconds >= 0" % at)
			elif seen.has(float(k.t)):
				e.append("%s.t: %s is the time of another key" % [at, k.t])
			else:
				seen[float(k.t)] = true
			if not _vec3(k.get("pos")):
				e.append("%s.pos: must be [x, y, z] in metres" % at)
			if k.has("look") and not _vec3(k.look):
				e.append("%s.look: must be [x, y, z] in metres" % at)
			elif _vec3(k.get("pos")) and _vec3(k.get("look")) and CamPath._v3(k.pos).distance_to(CamPath._v3(k.look)) < 1e-3:
				e.append("%s.look: is the camera's own position" % at)
			_range(e, k, "fov", 2.0, 150.0, at)
			_range(e, k, "roll", -180.0, 180.0, at)
			_range(e, k, "hour", 0.0, 24.0, at)
			if k.get("focus_m") != null and (not _num(k.focus_m) or float(k.focus_m) <= 0.0):
				e.append("%s.focus_m: must be metres > 0" % at)
	var length: Variant = s.get("length_s", s.get("duration_s", 2.0))
	if not _num(length) or float(length) <= 0.0 or float(length) > 600.0:
		e.append("length_s: must be seconds, over 0 and at most 600")
	if s.has("ease") and not (str(s.ease) in EASES):
		e.append("ease: %s is not one of %s" % [s.ease, ", ".join(EASES)])
	if s.has("speed"):
		if not (s.speed is Array):
			e.append("speed: must be a list of [u, speed]")
		else:
			for i in (s.speed as Array).size():
				var p: Variant = s.speed[i]
				if not (p is Array) or (p as Array).size() != 2 or not _num(p[0]) or not _num(p[1]) or float(p[1]) <= 0.0:
					e.append("speed[%d]: must be [u seconds, speed > 0]" % i)
	if s.has("shake") and s.shake != null:
		if not (s.shake is Dictionary):
			e.append("shake: must be an object {amp_deg, freq_hz, seed}")
		elif s.shake.get("amp_deg") != null and (not _num(s.shake.amp_deg) or float(s.shake.amp_deg) < 0.0):
			e.append("shake.amp_deg: must be degrees >= 0")
	var lens: Variant = s.get("lens", {})
	if not (lens is Dictionary):
		e.append("lens: must be an object {dolly_zoom, dof, near, far}")
	else:
		var dof: Variant = (lens as Dictionary).get("dof", s.get("dof", {}))
		if dof != null and not (dof is Dictionary):
			e.append("lens.dof: must be an object {on, focus_m, aperture}")
		elif dof is Dictionary and dof.get("aperture") != null and (not _num(dof.aperture) or float(dof.aperture) < 1.0 or float(dof.aperture) > 22.0):
			e.append("lens.dof.aperture: must be an f-number from 1 to 22")
		_range(e, lens, "near", 0.01, 10.0, "lens")
	if s.has("anchor"):
		if not (s.anchor is Dictionary) or not (str(s.anchor.get("kind", "")) in ANCHORS):
			e.append("anchor.kind: must be one of %s" % ", ".join(ANCHORS))
		elif str(s.anchor.kind) != "world" and s.anchor.get("id") == null:
			e.append("anchor.id: a %s anchor names its id" % s.anchor.kind)
	if s.has("subject") and (not (s.subject is Dictionary) or str(s.subject.get("kind", "")) == ""):
		e.append("subject.kind: must name what the shot films")
	if s.has("hand_back") and (not (s.hand_back is Dictionary) or not _num(s.hand_back.get("blend_s", 0.0)) or float(s.hand_back.get("blend_s", 0.0)) < 0.0):
		e.append("hand_back.blend_s: must be seconds >= 0")
	return e


## A shot file (res:// or an absolute path): {shot (the raw object), spec, errors}. A missing or broken file is an error.
static func load_file(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		return {"shot": {}, "spec": {}, "errors": ["file: no shot file at %s" % path]}
	var raw: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if raw == null:
		return {"shot": {}, "spec": {}, "errors": ["file: %s is not JSON" % path]}
	var errors := validate(raw)
	return {"shot": raw, "spec": spec(raw) if errors.is_empty() else {}, "errors": errors}


static func _range(e: Array[String], d: Dictionary, f: String, lo: float, hi: float, at: String) -> void:
	if d.get(f) != null and (not _num(d[f]) or float(d[f]) < lo or float(d[f]) > hi):
		e.append("%s.%s: must be a number from %s to %s" % [at, f, lo, hi])


static func _first(a: Variant, b: Variant, c: Variant) -> Variant:
	return a if a != null else (b if b != null else c)


static func _num(v: Variant) -> bool:
	return v is float or v is int


static func _vec3(v: Variant) -> bool:
	return v is Array and (v as Array).size() == 3 and _num(v[0]) and _num(v[1]) and _num(v[2])

## The cine_play hook (P2-487, docs/GAME_HOOKS.md "cine_play"): plays one shot of the cine core in normal play (no reel
## staging: the HUD, the sim, traffic and the player go on as they are) and hands back to the game camera that was
## current. Child of DebugServer (made by its _probe). The camera work is all game/cine; this only starts it.
##   cine_play({file})    a shot file (res:// or an absolute path, the schema of game/cine/shot.gd)
##   cine_play({shot})    the same shot as an object
##   cine_play({status: true})  {playing, result}
## Answers at once {id, lengthS, ticks, gameCamera}; the end is the event `cine:end` (cine_camera.gd). A bad shot is an
## error response naming every bad field.
extends Node

const Shot := preload("res://cine/shot.gd")
const CineCamera := preload("res://cine/cine_camera.gd")

var _cine: Node = null


func hook(_method: String, a: Array) -> Dictionary:
	var o: Dictionary = a[0] if a.size() > 0 and a[0] is Dictionary else {}
	if bool(o.get("status", false)):
		var on := _cine != null and is_instance_valid(_cine)
		return _ok({"playing": on and _cine.playing, "result": _cine.result if on else {}})
	var raw: Variant = o.get("shot")
	var errors: Array[String] = []
	if o.get("file") is String:
		var f: Dictionary = Shot.load_file(str(o.file))
		raw = f.shot
		errors = f.errors
	elif raw is Dictionary:
		errors = Shot.validate(raw)
	else:
		return _fail("cine_play(opts): opts needs file (a shot file path) or shot (an object)")
	if not errors.is_empty():
		return _fail("cine_play: bad shot: %s" % "; ".join(errors))
	var scene := get_tree().current_scene
	var game_cam := get_viewport().get_camera_3d()
	if scene == null or game_cam == null:
		return _fail("cine_play: no scene with a camera to hand back to")
	if _cine != null and is_instance_valid(_cine) and _cine.playing:
		return _fail("cine_play: a shot is playing")
	if _cine == null or not is_instance_valid(_cine):
		_cine = CineCamera.new()
		_cine.name = "Cine"
		scene.add_child(_cine)
	var spec := Shot.spec(raw)
	_cine.setup(spec, scene, game_cam, "CineCamera", true)
	_cine.play(game_cam)
	return _ok({"id": spec.id, "lengthS": spec.length_s, "ticks": int(round(float(spec.length_s) * 60.0)) + 1,
		"gameCamera": str(game_cam.name)})


static func _ok(r: Variant) -> Dictionary:
	return {"ok": true, "result": r}


static func _fail(e: String) -> Dictionary:
	return {"ok": false, "error": e}

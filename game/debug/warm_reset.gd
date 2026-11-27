## The warm game hook (P2-483): warm({reset: true}) puts a running game back where a fresh boot leaves it, and
## warm({idle: true}) parks it between two shoot.mjs calls (harness/bin/warmgame.mjs keeps one game per checkout).
## Child of DebugServer (made by its _probe); docs/GAME_HOOKS.md "warm".
##   reset: releases held inputs, clears the camera override, the sim hold and the time scale, re-reads the boot args
##          (quality, style, time), puts the day clock and the sim clock back to their boot values, leaves fly mode and
##          the pause menu, then loads the boot scene again and answers when its first ring is attached (the city's
##          tiles stream again; the engine, the scripts and the resource cache stay loaded, which is the saving).
##          {soft: true}: when the boot scene is still the scene and it streams the city, the city stays and the player
##          goes back to its spawn pin (world_stream.gd teleport; about 1 s, not a scene load); traffic and people go on
##          from where they were, inside the run-to-run noise of the renderer (P2-509: 26 percent of pixels).
##   idle:  holds the sim and drops the frame cap to IDLE_FPS, so a parked game costs almost nothing; reset undoes it.
## Refused for an --arch bench (its scene sets itself up once).
extends Node

const IDLE_FPS := 4

var resets := 0
var idle_on := false
var last_reset_ms := 0
var last_soft := false
var _fps_before := 0


func hook(_method: String, a: Array) -> Dictionary:
	var o = a[0] if a.size() > 0 and a[0] is Dictionary else {}
	if o.get("idle", false):
		return {"ok": true, "result": idle()}
	if o.get("reset", false):
		return await reset(bool(o.get("soft", false)))
	return {"ok": true, "result": info()}


func info() -> Dictionary:
	return {"resets": resets, "idle": idle_on, "lastResetMs": last_reset_ms, "lastSoft": last_soft, "bootScene": boot_scene_id()}


## The scene a fresh boot shows: --scene=<id> when it is a known scene, else the project's main scene.
func boot_scene_id() -> String:
	var args := get_node("/root/GameArgs")
	if args.scene != "" and args.SCENES.has(args.scene):
		return args.scene
	var main_path := str(ProjectSettings.get_setting("application/run/main_scene"))
	for id in args.SCENES:
		if args.SCENES[id] == main_path:
			return id
	return ""


func idle() -> Dictionary:
	var server := get_parent()
	server.get("_input").release_all() # get(): a bare ._input is Node._input, the method
	if not idle_on:
		_fps_before = Engine.max_fps
		Engine.max_fps = IDLE_FPS
		idle_on = true
	var clock := get_node("/root/SimClock")
	clock.hold({"at": clock.t})
	return info()


func reset(soft := false) -> Dictionary:
	var t0 := Time.get_ticks_msec()
	var server := get_parent()
	var args := get_node("/root/GameArgs")
	if args.arch != "":
		return {"ok": false, "error": "warm(reset): an --arch bench is not reset, run it cold"}
	var id := boot_scene_id()
	if id == "":
		return {"ok": false, "error": "warm(reset): no boot scene to load again"}
	server.get("_input").release_all() # get(): a bare ._input is Node._input, the method
	server._cam.clear()
	if idle_on:
		Engine.max_fps = _fps_before
		idle_on = false
	var clock := get_node("/root/SimClock")
	clock.hold({"cancel": true, "release": true})
	clock.set_scale(1.0)
	args.apply(args.parse(OS.get_cmdline_user_args()))
	var day := get_node("/root/DayClock")
	var start: Dictionary = day.start(args.light, args.time)
	day.hour = start.hour
	day.pinned = start.pinned
	day.rate = day.DEFAULT_RATE
	var fly := get_node_or_null("/root/FlyMode")
	if fly != null and fly.on:
		fly.leave()
	var pause := get_node_or_null("/root/PauseMenu")
	if pause != null and pause.is_open:
		pause.set_open(false)
	server._hud_on = true
	clock.ticks = 0
	clock.t = 0.0
	var city := get_tree().get_first_node_in_group("world_stream")
	var player := get_tree().get_first_node_in_group("player") as Node3D
	last_soft = soft and args.current_scene_id() == id and city != null and player != null and city.spawn.has("pos")
	if last_soft:
		var sp: Array = city.spawn.pos
		if not await city.teleport(player, Vector3(sp[0], sp[1], sp[2]), float(city.spawn.get("heading", NAN))):
			return {"ok": false, "error": "warm(reset): the spawn teleport did not land"}
	else:
		var r: Dictionary = await server._load(id)
		if not r.ok:
			return r
	resets += 1
	last_reset_ms = Time.get_ticks_msec() - t0
	return {"ok": true, "result": info()}

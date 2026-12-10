## Autoload GameArgs: the user args after the `--` separator, which replace the browser page params.
##   --debug              start the debug server (game/debug/debug_server.gd, docs/GAME_HOOKS.md "Godot transport")
##   --debug-port=N       its port on 127.0.0.1 (default DEFAULT_DEBUG_PORT, same as kit.config.json godot.debugPort)
##   --verify             hide every debug overlay (the harness always passes it)
##   --quality=<preset>   start on that quality preset
##   --style=<name>       the look (game/render/style_runner.gd; ids in its STYLES). Absent: DEFAULT_STYLE, the signed
##                        stylised B. `none`: the flat stand-in look, no style code (fast verification)
##   --light=<preset>     pins the day clock to a light preset: dawn, afternoon, golden or night
##   --time=<0..24>       pins the day clock to that hour on the day curve (game/render/day_cycle.gd); overrides
##                        --light. Without either the day clock (game/core/day_clock.gd) starts at 15:00 and runs
##   --style-off=<a,b>    style test features to switch off for cost measuring (stylised_b: volfog, shimmer, dressing,
##                        lights, textures, decals, ssao, ssil, glow, sunshadow, birds (P2-058 flocks), wind (P2-058: still air);
##                        p34 = the P0-034 setup)
##   --scene=<id>         start in that scene (ids in SCENES). Without it the game starts in `city` (P1-024): the streamed
##                        pilot centre with the player in a vehicle at a spawn pin
##   --spawn=<pin>        the city scene's start (game/data/spawn_pins.json, game/world/spawn_pins.gd); default: the
##                        file's default pin, the auto stand on Janpath south of Connaught Place
##   --lead=<id>          the lead the player plays (P2-289): bittu, meera or danny (game/characters/leads.gd); default
##                        bittu. An unknown id is a log line and the default applies
##   --vehicle=<kind>     the start vehicle of the city scene instead of the spawn pin's (P2-289): car, auto, scooter or
##                        patrol_car (game/world/spawn_pins.gd VEHICLES), or a platform car id (P2-324, P2-420: suv_mule,
##                        game/data/vehicles/platform/cars/). The course scene takes it too (--scene=course
##                        --vehicle=suv_mule). An unknown kind is a log line, the pin's (the course's car) applies
##   --arch=<name>        architecture bench: loads the bench scene from ARCH_SCENES; a setup goes after a colon
##                        (--arch=render:city+i3+lod), read by the bench scene with arch_setup()
##   --tiles=<name>       stream a baked tile folder into the scaffold scene (game/world/world_stream.gd): `test` is the
##                        small committed test block (game/world/test_tiles/), `full` the gitignored pilot set
##                        (game/world/tiles/), or a res:// folder. The city scene streams `full` without the arg (`test`
##                        when the full set is not there); the scaffold and the other scenes stream only with the arg
##   --lockstep           one sim tick per rendered frame at most (a loaded machine runs slower, never catches up)
##   --fps=<on|off>       the FPS counter (game/ui/fps_counter.gd): `on` shows it even under --verify (harness runs start it off),
##                        `off` hides it; without the arg it follows the build (on in development play, off in a release)
##   --mute               master bus muted
##   --traffic=<on|off>   zone traffic (game/ai/traffic.gd, P2-161): `on` starts a traffic zone by itself when the player comes
##                        near (the default outside --verify and --grey), `off` never (the default under --verify: the
##                        harness starts a zone when a scenario asks). Read by the traffic node, like --vehicle-models
##   --traffic-ring=on    the live traffic ring (P2-958, game/ai/traffic_live.gd, game/data/traffic/ring.json): lane
##                        followers round the player on every tile outside the traffic zones; off by default until the
##                        cost pass W13. Read by the traffic node
##   --traffic-space=on   (P2-1111) the live ring runs on the space ledger (game/ai/traffic_space_ring.gd, harness/design/
##                        TRAFFIC_FOUNDATION.md): claims, junction reservations, lane change claims and the wait-for graph
##                        instead of the old guard rules; also ring.json "space". Off by default until P2-1112. Zones untouched
##   --givers=<on|off>   the mission givers (P2-1073, game/missions/givers.gd): their bodies, rings, talk and phone texts;
##                        on in play, off under --verify unless on is given (the giver markers always follow the save)
##   --people-ring=on     the people ring (P2-960, game/ai/people_ring.gd, game/data/people/ring.json): walkers on the
##                        footpaths round the player by area class outside the people zones; off by default until the
##                        cost pass W13 (a harness run needs --people=on too). Read by the people node
##   --platform-cars=off  the platform cars (the Bichhoo, P2-345) out of traffic and parking: the old vehicle set (the A/B);
##                        on by default. Read by game/vehicles/vehicle_models.gd is_platform, like --vehicle-models=off
##   --props-baked=<ids>  (P2-1004) the street draws these kinds' Blender-made models (comma separated, or all) before
##                        they are approved (game/data/props_baked.json lists the approved ones); the CP trial asks
##   --wire-mass=on       (P2-1041) the street draws the Delhi wire mass where the bake laid one (dress records `m` of the
##                        CP trial street, tools/bake/areas/wire_mass.ts): off (the default, any other value) the street is as
##                        it stands. Read by game/world/systems/dressing.gd; its Blender pieces draw with --props-baked
##   --light-cal=on       the light calibration (P2-831, game/render/light_cal.gd, game/data/light_cal.json): gains on the
##                        day curve's sun, sky fill and exposure set on the look-dev stage's grey ball and chart; off
##                        (the default, any other value) the light is the curve as it stands
##   --asset=<id>[,<id>]  the look-dev stage's asset (P2-825, --scene=lookdev): an asset library prop kind; a second id
##                        is the --compare asset, drawn on its own stage beside the first
##   --grey               the grey drivable test (P2-191): the city scene streams the frame tile set (`npm run bake --
##                        frame`, game/world/tiles_frame/) with one flat grey road and one flat grey ground material, no
##                        style, kits, props, plots, vegetation or landmarks; the start is the default spawn pin (the
##                        auto at Rafiq's stand on Janpath, block CP-05). --tiles and --style still win when given
## Resolution is an engine arg (`--resolution WxH`, before `--`), handled by Godot itself.
## Without --debug no port opens and no debug node exists: the debug script is not even loaded.
extends Node

const DEFAULT_DEBUG_PORT := 47181
const DEBUG_SERVER_PATH := "res://debug/debug_server.gd"
const STYLE_RUNNER_PATH := "res://render/style_runner.gd"
## (P2-509) the threaded preload of the city's props and kit textures (loaded by path: only a city boot needs it)
const BOOT_PRELOAD := "res://core/boot_preload.gd"
const BOOT_PROFILE := "res://core/boot_profile.gd"
## The look with no --style arg: the signed stylised B (STYLE_BIBLE.md). --style=NO_STYLE keeps the flat stand-in look.
const DEFAULT_STYLE := "stylised_b"
const LightCal := preload("res://render/light_cal.gd")
const NO_STYLE := "none"
## Scene ids the game can load (debug load(id) and --scene=<id>).
const SCENES := {
	"city": "res://scenes/city.tscn",
	"scaffold": "res://scenes/main.tscn",
	"street": "res://scenes/standin/street.tscn",
	"landmarks": "res://scenes/standin/landmarks.tscn",
	"areas": "res://scenes/standin/areas.tscn",
	"course": "res://scenes/course/course.tscn",
	# P2-155: the props test street (one of each asset library prop kind)
	"props": "res://scenes/props/props_street.tscn",
	# P2-326: the car bay (a platform car judged on a pad with a pit, its fixed views; debug hook car)
	"carbay": "res://scenes/carbay/carbay.tscn",
	# P2-825: the look-dev stage (one asset in four fixed lights; tools/look/lookdev.mjs)
	"lookdev": "res://scenes/lookdev/lookdev.tscn",
}

## The scene that streams the city without a --tiles arg, and the tile set it takes then: the composite city (P2-468,
## pilot plus the whole map frame, game/world/tiles_city/), else the pilot set (CITY_TILES_PILOT), else the committed
## test block (CITY_TILES_FALLBACK); the first whose index exists (all three are gitignored but the test block).
const CITY_SCENE := "city"
const CITY_TILES := "city"
const CITY_TILES_PILOT := "full"
const CITY_TILES_FALLBACK := "test"
## The tile set of the grey test (--grey): the frame bake's folder (game/world/streaming/tile_index.gd FOLDERS).
const GREY_TILES := "grey"

## Architecture bench scenes (game/bench/<name>/, ARCH_OPTIONS.md "Bench tasks"), started with --arch=<name>[:setup].
## Loaded by path only when --arch is given; the default game never loads them.
const ARCH_SCENES := {
	"render": "res://bench/render/render_bench.tscn",
	"physics": "res://bench/physics/physics_bench.tscn",
	"tiles": "res://bench/tiles/tiles_bench.tscn",
	"roads": "res://bench/roads/roads_bench.tscn",
	"far": "res://bench/far/far_bench.tscn",
}

var debug := false
var debug_port := DEFAULT_DEBUG_PORT
var verify := false
var quality := "medium"
var style := ""
var light := ""
var time := ""
var style_off := ""
var scene := ""
var arch := ""
var tiles := ""
var spawn := ""
## The lead the player plays (--lead, P2-289): "" is the default lead (leads.gd DEFAULT).
var lead := ""
## The start vehicle kind instead of the spawn pin's (--vehicle, P2-289), or "".
var vehicle := ""
var fps := ""
var lockstep := false
var mute := false
## The grey drivable test (--grey): world_stream.gd draws the tiles plain grey and builds no dressing.
var grey := false
## False from the start of a --tiles load until the ring round the player is attached with its colliders (the debug
## `ready` waits for it); true with no tiles, and when the tiles could not load.
var world_ready := true
## The look-dev stage's asset ids (--asset, P2-825), comma separated, or "".
var asset := ""
## The light calibration switch (--light-cal, P2-831): "on" turns it on, anything else leaves it off.
var light_cal := ""
## Args that were not understood (reported in debug state, never an error).
var unknown: Array[String] = []
var _style_runner: RefCounted = null


## Parses user args into a Dictionary. Pure, so it is unit tested. Accepts `--key=value` and `--key value`.
static func parse(args: PackedStringArray) -> Dictionary:
	var out := {
		"debug": false, "debug_port": DEFAULT_DEBUG_PORT, "verify": false, "quality": "medium", "style": "", "light": "", "time": "", "style_off": "",
		"scene": "", "arch": "", "tiles": "", "spawn": "", "lead": "", "vehicle": "", "fps": "", "asset": "", "light_cal": "", "props_baked": "", "wire_mass": "", "lockstep": false, "mute": false, "grey": false, "unknown": [] as Array[String],
	}
	var flags := ["debug", "verify", "lockstep", "mute", "grey"]
	var values := ["debug-port", "quality", "style", "light", "time", "style-off", "scene", "arch", "tiles", "spawn", "lead", "vehicle", "fps", "asset", "light-cal", "props-baked", "wire-mass"]
	var i := 0
	while i < args.size():
		var a: String = args[i]
		i += 1
		if not a.begins_with("--"):
			out.unknown.append(a)
			continue
		var key := a.substr(2)
		var val := ""
		var has_val := false
		var eq := key.find("=")
		if eq >= 0:
			val = key.substr(eq + 1)
			key = key.substr(0, eq)
			has_val = true
		if key in flags:
			out[key] = not (has_val and val in ["0", "false", "off", "no"])
		elif key in values:
			if not has_val and i < args.size() and not args[i].begins_with("--"):
				val = args[i]
				i += 1
				has_val = true
			if not has_val or val == "":
				out.unknown.append(a)
			elif key == "debug-port":
				if val.is_valid_int() and int(val) > 0 and int(val) < 65536:
					out.debug_port = int(val)
				else:
					out.unknown.append(a)
			else:
				out[key.replace("-", "_")] = val
		else:
			out.unknown.append(a)
	# the grey test streams the frame tile set with no look (--tiles and --style given beside it win)
	if out.grey:
		if out.tiles == "":
			out.tiles = GREY_TILES
		if out.style == "":
			out.style = NO_STYLE
	return out


func _ready() -> void:
	# an exported build mounts its map stage packs first: the scenes look for res://world/tiles/ when they load
	load("res://core/data_packs.gd").mount_all()
	apply(parse(OS.get_cmdline_user_args()))
	# It restyles every scene as its nodes enter the tree (SceneTree.node_added), so it must start before the main
	# scene loads. Loaded by path: --style=none runs no style code at all.
	_style_runner = make_style_runner(get_tree())
	var boot_scene := get_tree().current_scene
	if _style_runner != null and boot_scene != null:
		# the main scene is already in the tree when autoloads get _ready: restyle what node_added missed
		print("style: restyled the boot scene (%d nodes)" % _style_runner.restyle_tree(boot_scene))
	if mute:
		AudioServer.set_bus_mute(0, true)
	if arch != "" and ARCH_SCENES.has(arch_name()):
		get_tree().change_scene_to_file.call_deferred(ARCH_SCENES[arch_name()])
	elif arch != "":
		print("game: unknown --arch=%s (benches: %s), staying on the main scene" % [arch, ", ".join(ARCH_SCENES.keys())])
	elif scene != "" and SCENES.has(scene) and SCENES[scene] != ProjectSettings.get_setting("application/run/main_scene"):
		get_tree().change_scene_to_file.call_deferred(SCENES[scene])
	elif scene != "" and not SCENES.has(scene):
		print("game: unknown --scene=%s, staying on the main scene" % scene)
	if arch == "" and (tiles != "" or (scene in ["", CITY_SCENE] and current_scene_id() == CITY_SCENE)):
		world_ready = false
		# (P2-509) the time of the first drawn frame (state().world.boot.firstFrameMs), and the street props' models and
		# the kit textures loaded on threads while the scene and the look set up (`--style-off=preload`: the A/B)
		RenderingServer.frame_post_draw.connect(Callable(load(BOOT_PROFILE), "first_frame"), CONNECT_ONE_SHOT)
		if not grey and not "preload" in style_off.split(","):
			load(BOOT_PRELOAD).start(load("res://world/streaming/tile_index.gd").folder_of(tiles_for(scene if scene != "" else CITY_SCENE)))
		attach_tiles.call_deferred(true)
	if debug:
		# Loaded by path, never preloaded: without --debug the debug code is not loaded at all.
		var server: Node = load(DEBUG_SERVER_PATH).new()
		server.name = "DebugServer"
		get_tree().root.add_child.call_deferred(server)
	print("game: boot debug=%s verify=%s lockstep=%s quality=%s" % [debug, verify, lockstep, quality])


## Streams the --tiles folder into the current scene (the scaffold: it has the World node and the car). An unknown
## name or a missing folder is a log line, never an error: the game stays on the stand-in ground.
func attach_tiles(boot := false) -> void:
	# a --scene swap at boot happens at the end of the first frame: stream into the new scene, never the one going
	var t0 := Time.get_ticks_msec()
	while boot and scene != "" and SCENES.has(scene) and current_scene_id() != scene and Time.get_ticks_msec() - t0 < 10000:
		await get_tree().process_frame
	# (P2-518) one frame on screen before the city's setup (its script tree and systems hold the main thread about 1.3 s):
	# the window shows the scene at once instead of after the setup (`--style-off=early_frame`: the A/B)
	var tf := Time.get_ticks_msec()
	while boot and Engine.get_frames_drawn() < 1 and Time.get_ticks_msec() - tf < 1500 and not "early_frame" in style_off.split(","):
		await get_tree().process_frame
	# (P2-518) the city's script tree (0.7 s of compile) on the main thread while the preload's threads load, not after
	# them; held here so it stays compiled until the city is made
	var _city_script: GDScript = load("res://world/world_stream.gd") if boot else null
	# (P2-509) the boot preload done, with frames running: the city's setup then finds them in the resource cache
	while boot and load(BOOT_PRELOAD).pending():
		await get_tree().process_frame
	var name := tiles_for(current_scene_id())
	var dir: String = load("res://world/streaming/tile_index.gd").folder_of(name)
	var scene := get_tree().current_scene
	var city: Node = scene.get_node_or_null("World/City") if scene != null else null
	if city != null:
		world_ready = city.booted
		return
	world_ready = false
	if dir == "":
		print("game: unknown --tiles=%s (use test, full or a res:// folder), no tiles loaded" % name)
	else:
		var city_node: Node = load("res://world/world_stream.gd").attach(scene, dir) if scene != null else null
		if city_node != null:
			# (P2-518) the preloaded kit textures and prop models stay held until the city is ready: let go at its setup
			# (before), the kit residency of the first ring loaded them from disk again and its bind waited on them in
			# an attach step (up to 0.7 s of one frame at boot)
			while is_instance_valid(city_node) and not bool(city_node.get("booted")) and Time.get_ticks_msec() - t0 < 60000:
				await get_tree().process_frame
			load(BOOT_PRELOAD).release()
			return
	world_ready = true


## The tile set a scene streams: the --tiles arg; without it the city scene takes CITY_TILES, or CITY_TILES_FALLBACK when
## that folder has no index (a fresh clone has only the committed test block); any other scene none ("").
func tiles_for(scene_id: String) -> String:
	if tiles != "":
		return tiles
	if scene_id != CITY_SCENE:
		return ""
	return city_tiles()


## The tile set the city scene takes without a --tiles arg (CITY_TILES, CITY_TILES_PILOT or CITY_TILES_FALLBACK).
static func city_tiles() -> String:
	var ti: GDScript = load("res://world/streaming/tile_index.gd")
	for name: String in [CITY_TILES, CITY_TILES_PILOT]:
		if FileAccess.file_exists(ti.folder_of(name) + "index.json"):
			return name
	return CITY_TILES_FALLBACK


## The look id for a --style value: "" is DEFAULT_STYLE, anything else stays. Architecture benches (--arch) set up
## their own look, so there "" is NO_STYLE. Pure, unit tested.
static func style_id(value: String, arch_value := "") -> String:
	if value != "":
		return value
	return NO_STYLE if arch_value != "" else DEFAULT_STYLE


## The style runner for the current args on a tree, or null for --style=none. Tests call it on the test tree (and
## stop() the runner after).
func make_style_runner(tree: SceneTree) -> RefCounted:
	if style == NO_STYLE:
		return null
	return load(STYLE_RUNNER_PATH).new(tree, style, light, time, style_off)


## Stops the boot style runner (the headless test runner does this first: its test nodes must keep their stand-in
## materials unless a test restyles them on purpose).
func stop_style_runner() -> void:
	if _style_runner != null:
		_style_runner.stop()
	_style_runner = null


## The look now: {style, light (the runner's light id), hour (the hour its light was built for), live (the live
## relight numbers, style_runner.gd live_state)}. With --style=none
## light is "" and hour null.
func look() -> Dictionary:
	if _style_runner == null or _style_runner.style == null:
		return {"style": style, "light": "", "hour": null}
	return {"style": _style_runner.style_id, "light": _style_runner.light_id, "hour": _style_runner.hour,
		"live": _style_runner.live_state()}


## A grade LUT still building on a worker thread is waited for before the game quits.
func _exit_tree() -> void:
	if _style_runner != null:
		_style_runner.stop()


func apply(p: Dictionary) -> void:
	debug = p.debug
	debug_port = p.debug_port
	verify = p.verify
	quality = p.quality
	style = style_id(p.style, p.arch)
	light = p.light
	time = p.time
	style_off = p.style_off
	scene = p.scene
	arch = p.arch
	tiles = p.tiles
	spawn = p.spawn
	lead = p.get("lead", "")
	vehicle = p.get("vehicle", "")
	asset = p.get("asset", "")
	light_cal = p.get("light_cal", "")
	LightCal.set_state(light_cal_on(light_cal))
	fps = p.fps
	lockstep = p.lockstep
	mute = p.mute
	grey = p.get("grey", false)
	unknown = p.unknown


## Whether a --light-cal value turns the light calibration on (only "on" does).
static func light_cal_on(value: String) -> bool:
	return value == "on"


## Switches the light calibration (the debug hook timeOfDay({lightCal}), P2-831): on or off, with gains over the
## data's for a tuning sweep, then draws the loaded scene's look again at once.
func set_light_cal(enabled: bool, gains := {}) -> void:
	LightCal.set_state(enabled, gains)
	light_cal = "on" if enabled else "off"
	if _style_runner != null:
		_style_runner.relight_now()


## The light calibration for the debug state (state().time.lightCal): the switch, the gains and the sun drawn now.
func light_cal_state() -> Dictionary:
	var out := LightCal.info()
	out["sun"] = _style_runner.sun_now() if _style_runner != null else []
	return out


## The bench name of --arch=<name>[:setup] ("" without --arch).
func arch_name() -> String:
	return split_arch(arch)[0]


## The setup of --arch=<name>:<setup> ("" when none was given).
func arch_setup() -> String:
	return split_arch(arch)[1]


## "render:city+i3" -> ["render", "city+i3"]; "render" -> ["render", ""]. Pure, unit tested.
static func split_arch(value: String) -> PackedStringArray:
	var i := value.find(":")
	if i < 0:
		return PackedStringArray([value, ""])
	return PackedStringArray([value.substr(0, i), value.substr(i + 1)])


## The res:// path of a scene id, or "" for an unknown id.
func scene_path(id: String) -> String:
	return SCENES.get(id, "")


func scene_ids() -> Array:
	return SCENES.keys()


## The id of the scene that is running now ("" when it is not in SCENES).
func current_scene_id() -> String:
	var cur := get_tree().current_scene
	if cur == null:
		return ""
	for id in SCENES:
		if SCENES[id] == cur.scene_file_path:
			return id
	return ""


func as_dict() -> Dictionary:
	return {
		"debug": debug, "debugPort": debug_port, "verify": verify, "quality": quality, "style": style, "light": light, "time": time, "styleOff": style_off,
		"scene": scene, "arch": arch, "tiles": tiles, "spawn": spawn, "lead": lead, "vehicle": vehicle, "fps": fps, "lockstep": lockstep, "mute": mute, "grey": grey, "unknown": unknown,
	}

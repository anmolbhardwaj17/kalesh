## Autoload Missions (P2-1065 minimum; GAMEPLAY_TRACK.md GP-3 grows it): runs one mission core (mission_core.gd) on the
## sim clock against the play scene (world_adapter.gd). Its events go to GameEvents; the reward and the best time go
## to the SaveGame autoload's save, and the pass autosaves through SaveGame (the Saved note shows). A grey column
## marks the current objective's marker in the world (the look is the HUD and marker tasks' work). state().mission is
## info(); the debug hook mission() (game/debug/mission_routes.gd) starts one and picks the fail card's choices.
extends Node

const Core := preload("res://missions/mission_core.gd")
const Schema := preload("res://missions/mission_schema.gd")
const WorldAdapter := preload("res://missions/world_adapter.gd")

const MARKER_COLOUR := Color(0.95, 0.62, 0.12, 0.45)

var core: Core = null
var _marker: Node3D = null
var _connected := false


func _ready() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null:
		clock.sim_tick.connect(_tick)
		_connected = true


func _exit_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and _connected:
		clock.sim_tick.disconnect(_tick)
		_connected = false


## Starts game/data/missions/<id>.json. {ok, error, errors}.
func start(id: String) -> Dictionary:
	if core != null and core.state in ["starting", "running", "failed", "retrying"]:
		return {"ok": false, "error": "mission %s is running (quit it first)" % core.id}
	var d: Variant = Schema.read(id)
	if d == null:
		return {"ok": false, "error": "no mission data game/data/missions/%s.json" % id}
	var sg := get_node_or_null("/root/SaveGame")
	var c := Core.new(d, WorldAdapter.new(get_tree()), sg.save if sg != null else null)
	if not c.ok():
		return {"ok": false, "error": "mission %s is refused by the schema" % id, "errors": c.errors}
	if sg != null:
		c.autosave_fn = Callable(sg, "autosave")
	c.sink = _on_event
	core = c
	core.start()
	return {"ok": true, "mission": core.info()}


func info() -> Variant:
	return core.info() if core != null else null


func retry() -> bool:
	return core != null and core.retry()


func restart() -> bool:
	return core != null and core.restart()


func skip() -> bool:
	return core != null and core.skip()


func quit() -> bool:
	if core == null:
		return false
	core.quit()
	_clear_marker()
	return true


func _tick(dt: float) -> void:
	if core == null or not (core.state in ["starting", "running", "retrying"]):
		return
	if get_tree().current_scene == null:
		return
	core.tick(dt)


func _on_event(type: String, d: Dictionary) -> void:
	var ev := get_node_or_null("/root/GameEvents")
	if ev != null:
		ev.emit_event(type, d)
	if type == "mission:objective":
		_place_marker(d.get("marker"))
	elif type == "mission:done" or type == "mission:quit":
		_clear_marker()


func _place_marker(m: Variant) -> void:
	_clear_marker()
	if not (m is Dictionary) or core == null:
		return
	var w: Variant = core.adapter.to_world(m)
	var scene := get_tree().current_scene
	if w == null or not (scene is Node3D):
		return
	var r := float(m.get("r", 3.0))
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = MARKER_COLOUR
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	var cyl := CylinderMesh.new()
	cyl.top_radius = r
	cyl.bottom_radius = r
	cyl.height = 3.0
	cyl.cap_top = false
	cyl.cap_bottom = false
	cyl.material = mat
	var mi := MeshInstance3D.new()
	mi.name = "MissionMarker"
	mi.mesh = cyl
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	scene.add_child(mi)
	var py: float = core.adapter.player_pos().y
	mi.global_position = Vector3(w.x, (py if is_finite(py) else 0.0) + 1.5, w.y)
	_marker = mi


func _clear_marker() -> void:
	if _marker != null and is_instance_valid(_marker):
		_marker.queue_free()
	_marker = null

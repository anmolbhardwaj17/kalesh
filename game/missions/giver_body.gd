## One talk giver in the street (P2-1073, GAMEPLAY_TRACK.md GP-10): a person on a crowd body (crowd_bodies.gd, one
## row of its own, read only; the elder of the M01 stand wears the kurta pyjama row) standing in a marigold ground ring
## of radius givers_model.gd RING_R. Until the row is loaded (or when it cannot load) a grey capsule of the same height
## stands in. It is in the group "usable": the HUD prompt (hud_prompt.gd) shows "E Talk" on it within the ring, and in
## a stopped vehicle within the ring's vehicle reach (`ride`). Made and freed by the autoload Givers (givers.gd).
extends Node3D

const CrowdBodies := preload("res://characters/crowd/crowd_bodies.gd")
const Looks := preload("res://characters/crowd/crowd_looks.gd")
const LooksV2 := preload("res://characters/crowd/crowd_looks_v2.gd")
const Model := preload("res://missions/givers_model.gd")

const RING_COLOUR := Color(1.0, 0.7, 0.14, 0.85)
const ROW := "mh_male_thin_o8m"
const LOOK := "kurta_pyjama"
const HEIGHT := 1.64
const IDLE := "idle_a"
const TALK := "talk_a"
## Seconds the crowd row may take to load before the capsule stays for good.
const LOAD_S := 20.0

var mission := ""
var who := ""
## The giver's name as shown on the prompt.
var shown_name := ""
## Compass heading the giver faces (radians, 0 north, clockwise).
var heading := 0.0
var talking := false
var offered := true
var grounded := false
var body_kind := "standin"
var error := ""
var crowd: Node3D = null
var person := -1
var _clip := ""
var _load_t := 0.0
var _standin: MeshInstance3D
var _ring: MeshInstance3D
var _tries := 0


func setup(mission_id: String, who_id: String, name_text: String, at: Vector2, y: float, heading_deg: float) -> void:
	mission = mission_id
	who = who_id
	shown_name = name_text
	heading = deg_to_rad(heading_deg)
	name = "Giver_" + mission_id
	position = Vector3(at.x, y, at.y)
	add_to_group("usable")
	add_to_group("mission_giver")


func _ready() -> void:
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = RING_COLOUR
	mat.no_depth_test = false
	var torus := TorusMesh.new()
	torus.inner_radius = Model.RING_R - 0.14
	torus.outer_radius = Model.RING_R
	torus.rings = 48
	torus.material = mat
	_ring = MeshInstance3D.new()
	_ring.name = "Ring"
	_ring.mesh = torus
	_ring.scale = Vector3(1.0, 0.25, 1.0)
	_ring.position = Vector3(0.0, 0.03, 0.0)
	_ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_ring)
	var cap := CapsuleMesh.new()
	cap.radius = 0.24
	cap.height = HEIGHT
	var gm := StandardMaterial3D.new()
	gm.albedo_color = Color(0.55, 0.55, 0.53)
	cap.material = gm
	_standin = MeshInstance3D.new()
	_standin.name = "StandIn"
	_standin.mesh = cap
	_standin.position = Vector3(0.0, HEIGHT * 0.5, 0.0)
	add_child(_standin)


func _enter_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and not clock.sim_tick.is_connected(_ground_step):
		clock.sim_tick.connect(_ground_step)


func _exit_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and clock.sim_tick.is_connected(_ground_step):
		clock.sim_tick.disconnect(_ground_step)


## The ground under the giver on the sim tick: the city's ground query, else a ray down from above the player's
## height, skipping vehicles and people.
func _ground_step(_dt: float) -> void:
	# tried every 6th sim tick for about a minute (the tile's colliders may come after the giver)
	_tries += 1
	if grounded or _tries % 6 != 0 or _tries > 3600:
		return
	# the city's own ground query first: tiles stand at their real height (origin y), so a ray from the y the giver was
	# made at (the player's, maybe before the spawn) can miss the ground altogether
	var city := get_tree().get_first_node_in_group("world_stream")
	if city != null and city.has_method("ground_at"):
		var g: Dictionary = city.ground_at(position.x, position.z, NAN, false, true)
		if bool(g.get("hit", false)):
			position.y = float(g.y)
			grounded = true
		return
	var space := get_world_3d().direct_space_state
	var from := Vector3(position.x, position.y + 30.0, position.z)
	var q := PhysicsRayQueryParameters3D.create(from, from + Vector3(0.0, -60.0, 0.0))
	var skip: Array[RID] = []
	for i in 6:
		q.exclude = skip
		var hit := space.intersect_ray(q)
		if hit.is_empty():
			return
		var c: Object = hit.collider
		if c is Node and ((c as Node).is_in_group("vehicles") or (c as Node).is_in_group("player") or c is CharacterBody3D or c is RigidBody3D):
			skip.append(hit.rid)
			continue
		position.y = float(hit.position.y)
		grounded = true
		return


func _process(delta: float) -> void:
	_load_step(delta)
	if crowd == null or person < 0:
		return
	var want := TALK if talking and not crowd.clip(ROW, TALK).is_empty() else IDLE
	if want != _clip:
		_clip = want
		crowd.play(person, want)
	crowd.place(person, global_position, heading, HEIGHT, 1.0, _clip)
	var cam := get_viewport().get_camera_3d()
	crowd.tick(delta, cam.global_position if cam != null else global_position, cam)


## The crowd row loads one step a frame; the person is placed once it is ready, then the capsule goes.
func _load_step(delta: float) -> void:
	if person >= 0 or error != "":
		return
	_load_t += delta
	if _load_t > LOAD_S:
		error = "the crowd row %s did not load in %d s" % [ROW, int(LOAD_S)]
		return
	if crowd == null:
		crowd = CrowdBodies.new()
		crowd.name = "GiverBody"
		crowd.only = [ROW]
		crowd.own_files = true
		# top level at the world origin: the bodies are placed in world space (crowd.place), and a top_level switched on
		# inside the tree keeps the giver's own transform, which put the elder at twice his place
		crowd.top_level = true
		add_child(crowd)
		crowd.global_transform = Transform3D.IDENTITY
		if not crowd.setup_begin(2, AABB(Vector3(-60000, -500, -60000), Vector3(120000, 1500, 120000))):
			error = str(crowd.error)
			return
	if crowd.pending() > 0:
		if crowd.next_ready() and not crowd.add_next():
			error = str(crowd.error)
		return
	if not (crowd.bodies as Dictionary).has(ROW) or crowd.clip(ROW, IDLE).is_empty():
		error = "the crowd row %s or its clip %s is missing" % [ROW, IDLE]
		return
	var r := RandomNumberGenerator.new()
	r.seed = hash(["giver", who])
	var d := Looks.data()
	var r16 := PackedFloat32Array()
	for k in 16:
		r16.append(r.randf())
	var p := LooksV2.dress_v1(d, LooksV2.wardrobe(), Looks.draw(d, LooksV2.look(d, LOOK), r16, "elder"), "elder", r16[5])
	person = crowd.add(ROW, p.get("texels", PackedColorArray()))
	if person < 0:
		error = "the giver crowd is full"
		return
	_clip = IDLE
	crowd.place(person, global_position, heading, HEIGHT, 1.0, IDLE)
	crowd.play(person, IDLE)
	body_kind = "crowd"
	_standin.visible = false


## The HUD prompt's view of the giver (hud_prompt.gd items and ride_items). P2-1118: a person (feet and height: the
## world prompt sits beside the chest, never over the head); busy while he talks (no usable dot, closes R-085).
func usable() -> Dictionary:
	var verbs := [] if talking or not offered else [{"action": "interact", "verb": "verb_talk"}]
	return {"name": shown_name, "verbs": verbs, "reach": Model.RING_R, "anchor": global_position + Vector3(0.0, HEIGHT + 0.45, 0.0),
		"ride": true, "ride_slack": Model.VEHICLE_SLACK_M, "kind": "person", "feet": _drawn(), "height": HEIGHT, "busy": talking}


func info() -> Dictionary:
	var p := global_position
	return {"mission": mission, "who": who, "name": shown_name, "pos": [snappedf(p.x, 0.01), snappedf(p.y, 0.01), snappedf(p.z, 0.01)],
		"grounded": grounded, "body": body_kind, "error": error, "talking": talking, "ringR": Model.RING_R,
		"clip": _clip, "drawn": [snappedf(_drawn().x, 0.01), snappedf(_drawn().y, 0.01), snappedf(_drawn().z, 0.01)],
		"level": crowd.level_of(person) if crowd != null and person >= 0 else -1}


## Where the crowd body is drawn in the world (its feet), or the giver's place before it is ready.
func _drawn() -> Vector3:
	if crowd == null or person < 0:
		return global_position
	return crowd.global_transform * crowd.transform_of(person).origin

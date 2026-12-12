## The world marker of a mission objective (P2-1149, closes R-047; was a grey see-through column): the GTA style stop
## marker in the HUD's objective marigold (HUD.md "One meaning, one shape, one colour": objective, marigold diamond).
## A glowing ring on the ground, a soft wall of light rising from it and fading out upward, and a marigold diamond
## floating over it that turns and bobs. The ring's radius follows the objective's radius (a third of it, 1.8 to 3.2
## m); the diamond stands about 3.6 m up, over a car's roof. Unshaded, no shadow, no fog, so it reads by day and at
## night; the HUD's world pin (game/ui/hud/world_pin.gd) carries it on screen from far away. Grounded with the city's
## ground query (group world_stream ground_at) for a while after it is made (the tile may come later); animates on
## the sim clock (a held sim holds it). Made by mission_runner.gd; in the group "mission_owned".
## P2-1159 (R-230): a mission target actor carries the marker as a place does. An objective whose kind targets an actor
## (ACTOR_KINDS: tail) and has no marker place gets a follow marker (follow_body()): the floating diamond only (no ground
## ring and wall: they would sweep the road under a moving car), over the actor's body, moved to it every frame; at()
## is its place for the compass, the minimap and the world pin (null until the body stands).
extends Node3D

## The objective kinds whose target is a mission actor, not a place (the actor carries the marker).
## P2-1169: catch and arrest follow their one fighter too (a fight names several: no follow marker).
const ACTOR_KINDS: Array[String] = ["tail", "catch", "arrest"]

const COLOUR := Color("#ffb224")
const RING_BAND_M := 0.3
const WALL_H := 2.4
const WALL_ALPHA := 0.38
const DIAMOND_Y := 3.6
const DIAMOND_HALF := Vector2(0.42, 0.62)
const BOB_M := 0.14
const SPIN_RAD_S := 1.6
const SEGMENTS := 48

var radius := 2.0
var grounded := false
var t := 0.0
var _tries := 0
var _diamond: MeshInstance3D
var _ring_mat: StandardMaterial3D
var _connected := false
## The follow marker's source: a Callable answering the actor's body (a Node3D) or null (P2-1159); unset for a place.
var follow := Callable()
## The body it follows now, and whether it has stood on one yet.
var body: Node3D = null
var attached := false


## r: the objective's radius (m).
static func ring_radius(r: float) -> float:
	return clampf(r / 3.0, 1.8, 3.2)


func setup(r: float) -> void:
	radius = ring_radius(r)


## Makes this a follow marker on an actor (P2-1159): `source` answers the actor's body (Node3D) or null; asked again
## whenever the body is gone (a retry respawns the actor). Call it before the marker enters the tree (its _ready then
## builds the diamond only).
func follow_body(source: Callable) -> void:
	follow = source
	grounded = true
	_attach()


## Where the marker stands (world metres): its place, the followed body, or null while a follow marker has no body yet.
func at() -> Variant:
	if follow.is_valid() and not attached:
		return null
	return global_position


func _process(_delta: float) -> void:
	if follow.is_valid():
		_attach()


## Onto the followed body (asked again from the source while there is none).
func _attach() -> void:
	if body == null or not is_instance_valid(body) or body.is_queued_for_deletion():
		var b: Variant = follow.call()
		body = b if b is Node3D and is_instance_valid(b) else null
	if body != null and body.is_inside_tree() and is_inside_tree():
		global_position = body.global_position
		attached = true


func _ready() -> void:
	_ring_mat = _material()
	if follow.is_valid():
		_ready_diamond()
		_attach()
		return
	var ring := MeshInstance3D.new()
	ring.name = "Ring"
	ring.mesh = _ring_mesh(radius, RING_BAND_M)
	ring.material_override = _ring_mat
	ring.position.y = 0.05
	add_child(ring)
	var wall := MeshInstance3D.new()
	wall.name = "Wall"
	wall.mesh = _wall_mesh(radius - RING_BAND_M * 0.5, WALL_H)
	wall.material_override = _material()
	wall.position.y = 0.05
	add_child(wall)
	_ready_diamond()


func _ready_diamond() -> void:
	_diamond = MeshInstance3D.new()
	_diamond.name = "Diamond"
	_diamond.mesh = _diamond_mesh(DIAMOND_HALF.x, DIAMOND_HALF.y)
	_diamond.material_override = _material()
	_diamond.position.y = DIAMOND_Y
	add_child(_diamond)
	for c in get_children():
		(c as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var clock := get_node_or_null("/root/SimClock")
	if clock != null:
		clock.sim_tick.connect(_tick)
		_connected = true


func _exit_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and _connected:
		clock.sim_tick.disconnect(_tick)
		_connected = false


func _tick(dt: float) -> void:
	t += dt
	_diamond.position.y = DIAMOND_Y + sin(t * 2.1) * BOB_M
	_diamond.rotation.y = fmod(t * SPIN_RAD_S, TAU)
	_ring_mat.albedo_color.a = 0.82 + 0.18 * sin(t * 3.0)
	_ground()


## The city's ground under the marker, tried every 6th sim tick for about a minute.
func _ground() -> void:
	_tries += 1
	if grounded or _tries % 6 != 0 or _tries > 3600:
		return
	var city := get_tree().get_first_node_in_group("world_stream")
	if city != null and city.has_method("ground_at"):
		var g: Dictionary = city.ground_at(global_position.x, global_position.z, NAN, false, true)
		if bool(g.get("hit", false)):
			global_position.y = float(g.y)
			grounded = true


func info() -> Dictionary:
	return {"radius": radius, "grounded": grounded, "follow": follow.is_valid(), "attached": attached,
		"body": str(body.name) if body != null and is_instance_valid(body) else "", "at": [snappedf(global_position.x, 0.01), snappedf(global_position.y, 0.01), snappedf(global_position.z, 0.01)],
		"diamondY": snappedf(_diamond.position.y if _diamond != null else DIAMOND_Y, 0.01)}


static func _material() -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.vertex_color_use_as_albedo = true
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.disable_fog = true
	m.albedo_color = Color.WHITE
	return m


## A flat band on the ground from radius r - band to r, solid marigold.
static func _ring_mesh(r: float, band: float) -> ArrayMesh:
	var verts := PackedVector3Array()
	var cols := PackedColorArray()
	for i in SEGMENTS:
		var a0 := TAU * float(i) / SEGMENTS
		var a1 := TAU * float(i + 1) / SEGMENTS
		var o0 := Vector3(cos(a0), 0.0, sin(a0))
		var o1 := Vector3(cos(a1), 0.0, sin(a1))
		var ri := r - band
		for q: Vector3 in [o0 * ri, o0 * r, o1 * r, o0 * ri, o1 * r, o1 * ri]:
			verts.append(q)
			cols.append(COLOUR)
	return _mesh(verts, cols)


## An open cylinder of radius r and height h, marigold at WALL_ALPHA at the foot fading to nothing at the top.
static func _wall_mesh(r: float, h: float) -> ArrayMesh:
	var verts := PackedVector3Array()
	var cols := PackedColorArray()
	var lo := Color(COLOUR, WALL_ALPHA)
	var hi := Color(COLOUR, 0.0)
	for i in SEGMENTS:
		var a0 := TAU * float(i) / SEGMENTS
		var a1 := TAU * float(i + 1) / SEGMENTS
		var b0 := Vector3(cos(a0) * r, 0.0, sin(a0) * r)
		var b1 := Vector3(cos(a1) * r, 0.0, sin(a1) * r)
		var up := Vector3(0.0, h, 0.0)
		for pair: Array in [[b0, lo], [b1, lo], [b1 + up, hi], [b0, lo], [b1 + up, hi], [b0 + up, hi]]:
			verts.append(pair[0])
			cols.append(pair[1])
	return _mesh(verts, cols)


## An eight-faced diamond (half width w, half height h): the upper faces marigold, the lower a darker marigold, so it
## shows its form unlit.
static func _diamond_mesh(w: float, h: float) -> ArrayMesh:
	var verts := PackedVector3Array()
	var cols := PackedColorArray()
	var top := Vector3(0.0, h, 0.0)
	var bottom := Vector3(0.0, -h, 0.0)
	var ring := [Vector3(w, 0, 0), Vector3(0, 0, w), Vector3(-w, 0, 0), Vector3(0, 0, -w)]
	var light := COLOUR.lightened(0.15)
	var dark := COLOUR.darkened(0.35)
	for i in 4:
		var a: Vector3 = ring[i]
		var b: Vector3 = ring[(i + 1) % 4]
		var side := light if i % 2 == 0 else COLOUR
		for q: Vector3 in [top, a, b]:
			verts.append(q)
			cols.append(side)
		for q: Vector3 in [bottom, b, a]:
			verts.append(q)
			cols.append(dark)
	return _mesh(verts, cols)


static func _mesh(verts: PackedVector3Array, cols: PackedColorArray) -> ArrayMesh:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_COLOR] = cols
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return mesh

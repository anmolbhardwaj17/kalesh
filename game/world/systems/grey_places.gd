## The place list of the grey drivable test as labels over the map (P2-200, owner 2026-11-16: "fly mode over the road
## network with the place list as labels, no blocks"): one Label3D per place of game/data/grey_fly_places.json, shown
## while fly mode is on, standing LABEL_UP_M over the ground (the tile's base height until its tile is live, then the
## surface there). Billboards of a fixed screen size, drawn over the ground, faded out past FAR_M.
extends Node3D

const LABEL_UP_M := 30.0
const FAR_M := 2500.0
## Label heights refreshed per frame (round robin over the list).
const REFRESH_PER_FRAME := 12

var world: Node = null
var places: Array = []
var labels: Array[Label3D] = []
var _settled := PackedByteArray()
var _next := 0


func setup(w: Node, list: Array) -> void:
	world = w
	places = list
	name = "GreyPlaces"
	visible = false
	for p: Dictionary in places:
		var l := Label3D.new()
		l.text = str(p.name)
		l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		l.fixed_size = true
		l.pixel_size = 0.0011
		l.font_size = 22
		l.outline_size = 7
		l.modulate = Color("#fff6d8")
		l.outline_modulate = Color(0.08, 0.08, 0.1, 0.9)
		l.no_depth_test = true
		l.double_sided = true
		l.visibility_range_end = FAR_M
		l.visibility_range_end_margin = 300.0
		l.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF
		l.position = Vector3(float(p.x), _ground(float(p.x), float(p.z)) + LABEL_UP_M, float(p.z))
		add_child(l)
		labels.append(l)
	_settled.resize(labels.size())


func _ground(x: float, z: float) -> float:
	if world == null:
		return 0.0
	var g: float = world.fly_ground(x, z)
	return 0.0 if is_nan(g) else g


func _process(_delta: float) -> void:
	var fly := get_node_or_null("/root/FlyMode")
	visible = fly != null and bool(fly.on)
	if not visible or labels.is_empty() or world == null:
		return
	for i in mini(REFRESH_PER_FRAME, labels.size()):
		var k := _next
		_next = (_next + 1) % labels.size()
		if _settled[k] == 1:
			continue
		var p: Dictionary = places[k]
		var key: Vector2i = world.tile_key(float(p.x), float(p.z))
		if world.core.is_live(key):
			labels[k].position.y = _ground(float(p.x), float(p.z)) + LABEL_UP_M
			_settled[k] = 1


func info() -> Dictionary:
	var settled := 0
	for b in _settled:
		settled += b
	return {"labels": labels.size(), "shown": visible, "settled": settled}

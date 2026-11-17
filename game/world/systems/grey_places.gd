## The place list of the grey drivable test as labels over the map (P2-200, owner 2026-11-16: "fly mode over the road
## network with the place list as labels, no blocks"): one Label3D per place of game/data/grey_fly_places.json, shown
## while fly mode is on, standing LABEL_UP_M over the ground (the tile's base height until its tile is live, then the
## surface there). Billboards of a fixed screen size, drawn over the ground. P2-226: from the air the far ones piled up
## at the horizon, so every DECLUTTER_EVERY frames label_declutter.gd picks the ones that show (nearest first, no two
## overlapping on screen, at most its cap) and shrinks and fades them with distance.
extends Node3D

const LabelDeclutter := preload("res://world/systems/label_declutter.gd")
const LABEL_UP_M := 30.0
const PIXEL_SIZE := 0.0011
const FONT_SIZE := 22
const OUTLINE := 7
## The pick of shown labels is redone every this many frames (the billboards themselves follow the camera every frame).
const DECLUTTER_EVERY := 2
## Label heights refreshed per frame (round robin over the list).
const REFRESH_PER_FRAME := 12

var world: Node = null
var places: Array = []
var labels: Array[Label3D] = []
var _settled := PackedByteArray()
var _next := 0
## Per label: its box in pixels at scale 1 for a 1 px high viewport and a 90 degree view (times the viewport height
## over 2 tan(fov / 2) on screen: a fixed size label is as large as at 1 m from the camera at any depth).
var _box1: Array[Vector2] = []
var _frame := 0
var _shown := 0
## The last pick: the shown labels' screen boxes (pixels, at their scale) and the farthest shown label's distance.
var _boxes: Array[Rect2] = []
var _farthest := 0.0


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
		l.pixel_size = PIXEL_SIZE
		l.font_size = FONT_SIZE
		l.outline_size = OUTLINE
		l.modulate = Color("#fff6d8")
		l.outline_modulate = Color(0.08, 0.08, 0.1, 0.9)
		l.no_depth_test = true
		l.double_sided = true
		l.visible = false
		l.position = Vector3(float(p.x), _ground(float(p.x), float(p.z)) + LABEL_UP_M, float(p.z))
		add_child(l)
		labels.append(l)
		var font: Font = l.font if l.font != null else ThemeDB.fallback_font
		var px := font.get_string_size(l.text, HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_SIZE) + Vector2(OUTLINE * 2, OUTLINE * 2)
		_box1.append(px * PIXEL_SIZE)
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
	_frame += 1
	if _frame % DECLUTTER_EVERY == 0:
		_declutter()


## Shows the labels label_declutter.gd picks for the current camera, sized and faded by distance; hides the rest.
func _declutter() -> void:
	var cam := get_viewport().get_camera_3d()
	if cam == null:
		return
	var vp := get_viewport().get_visible_rect().size
	var px_per := vp.y / (2.0 * tan(deg_to_rad(cam.fov) * 0.5))
	var at := cam.global_position
	var cands: Array = []
	for i in labels.size():
		var l := labels[i]
		var pos := l.global_position
		if cam.is_position_behind(pos):
			continue
		var sp := cam.unproject_position(pos)
		if sp.x < -100.0 or sp.y < -40.0 or sp.x > vp.x + 100.0 or sp.y > vp.y + 40.0:
			continue
		cands.append({"i": i, "dist": at.distance_to(pos), "screen": sp, "size": _box1[i] * px_per})
	var show := PackedByteArray()
	show.resize(labels.size())
	var by := {}
	for c: Dictionary in cands:
		by[int(c.i)] = c
	_boxes.clear()
	_farthest = 0.0
	for c: Dictionary in LabelDeclutter.plan(cands):
		var l := labels[int(c.i)]
		show[int(c.i)] = 1
		var cd: Dictionary = by[int(c.i)]
		var sz: Vector2 = (cd.size as Vector2) * float(c.scale)
		_boxes.append(Rect2((cd.screen as Vector2) - sz * 0.5, sz))
		_farthest = maxf(_farthest, float(cd.dist))
		l.scale = Vector3.ONE * float(c.scale)
		l.transparency = 1.0 - float(c.alpha)
	_shown = 0
	for i in labels.size():
		labels[i].visible = show[i] == 1
		_shown += show[i]


func info() -> Dictionary:
	var settled := 0
	for b in _settled:
		settled += b
	var overlaps := 0
	for a in _boxes.size():
		for b in range(a + 1, _boxes.size()):
			overlaps += 1 if _boxes[a].intersects(_boxes[b]) else 0
	return {"labels": labels.size(), "shown": visible, "settled": settled, "drawn": _shown if visible else 0,
		"cap": int(LabelDeclutter.DEFAULTS.cap), "overlaps": overlaps, "farthestM": roundf(_farthest)}

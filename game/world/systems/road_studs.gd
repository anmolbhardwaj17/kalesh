## Streamed system: the road studs of a tile (P2-640). The worker reads the tile's road faces, lane graph and marks and
## places the studs (road_stud_place.gd); attach hands the tile's stud chunks to the draw node (game/render/
## road_stud_draw.gd), which draws every live stud near the eye as one instanced mesh (one draw call, no shadow).
## Budget: one placement step a tile on a worker (a few thousand border edges), nothing on the main thread but a
## dictionary write.
extends RefCounted

const TileReader := preload("res://world/streaming/tile_reader.gd")
const Place := preload("res://world/systems/road_stud_place.gd")
const RoadLook := preload("res://render/road_look.gd")

var id := "road_studs"
var lane := "data"
var exclusive := false
var per_frame := 0
var budget_ms := 0.2
var draw: Node3D
var _grid := {}


func _init(draw_node: Node3D) -> void:
	draw = draw_node
	_grid = RoadLook.load_grid()


## Worker thread: {chunks, counts, ...} of road_stud_place.gd for this tile.
func prepare(tile: Dictionary) -> Variant:
	var origin: Vector3 = tile.origin
	var roads := []
	var marks := PackedVector3Array()
	for m: Dictionary in tile.header.meshes:
		var mat := str(m.material)
		var n := int(m.vertices)
		if n <= 0 or int(m.indices) <= 0:
			continue
		if mat == "marking":
			for p in TileReader.vec3(tile, int(m.pos), n):
				marks.append(p + origin)
			continue
		if mat != "road" or not m.has("uv") or not m.has("uv2"):
			continue
		var pos := TileReader.vec3(tile, int(m.pos), n)
		for i in pos.size():
			pos[i] += origin
		roads.append({"pos": pos, "uv": TileReader.vec2(tile, int(m.uv), n), "uv2": TileReader.vec2(tile, int(m.uv2), n),
			"idx": TileReader.ints(tile, int(m.idx), int(m.indices))})
	var lanes := []
	var head: Variant = tile.header.get("lanes")
	if typeof(head) == TYPE_DICTIONARY and (head as Dictionary).has("list"):
		var points := TileReader.lane_points(tile)
		for l: Dictionary in head.list:
			if str(l.get("kind", "lane")) != "lane":
				continue
			var pts := points.slice(int(l.start), int(l.start) + int(l.count))
			for i in pts.size():
				pts[i] += origin
			lanes.append({"cls": str(l.get("cls", "")), "layer": int(l.get("layer", 0)), "gali": bool(l.get("gali", false)), "pts": pts})
	var res := Place.place(roads, lanes, marks, _grid)
	res["on"] = false
	return res


func attach(tile: Dictionary, part: Variant) -> bool:
	draw.call("add_tile", tile.key, part)
	part.on = true
	return true


func dispose(tile: Dictionary, part: Variant) -> bool:
	if part.get("on", false):
		draw.call("drop_tile", tile.key)
	part.on = false
	return true

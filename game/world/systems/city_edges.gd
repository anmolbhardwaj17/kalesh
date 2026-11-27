## The edge layer of the frame set in the composite city (P2-468): the grey world's exits, closed arms, side closures,
## gates, backdrop strips and map edge (grey_edges.gd, the frame folder's edges.json) in normal play, for the frame,
## framerim and rim tiles only: no box, strip or label stands on a pilot tile (the pilot draws its own street there),
## and no label is drawn at all (P2-632: the place names float in the air; they are the grey test's, counted only),
## and on a rim or framerim tile only those off the pilot ground (tiles_city/edges_keep.json, tools/bake/sources/rimtiles.ts).
## Off the boot path: edges.json (2.7 MB) is read and sorted into 1 km cells on a worker from setup, and the cells are
## built after the city is ready, nearest the player first, one cell a frame (the mission sets last, in one node).
extends "res://world/systems/grey_edges.gd"

const WorldFrame := preload("res://geo/world_frame.gd")

var city: Node3D = null
## Boxes, strips and labels left out because they stand on a pilot tile.
var on_pilot := 0
## Place labels of the edge layer not drawn (P2-632): the floating names and closure reasons are the grey test's
## review text (--grey), never drawn in normal play.
var labels_left_out := 0
## Cells built so far and in all.
var cells_built := 0
var cells_total := 0
var _task := -1
var _out := {}
var _todo: Array = []
var _sets_done := false


## Starts the worker read of `<dir>/edges.json` for the city's index (its `sets` say which tiles are pilot).
func start(owner_city: Node3D, dir: String, tiles_hash: String) -> void:
	name = "CityEdges"
	city = owner_city
	file = dir.path_join("edges.json")
	bake_hash = tiles_hash
	var sets: Dictionary = city.index.sets
	var keep_file: String = city.index.folder + "tiles_city/edges_keep.json"
	_task = WorkerThreadPool.add_task(_read.bind(file, tiles_hash, sets, keep_file, _out), false, "city edges")


func _exit_tree() -> void:
	if _task >= 0:
		WorkerThreadPool.wait_for_task_completion(_task)
		_task = -1


## Worker: parses the file and sorts what stands off the pilot tiles into cells. Writes only into `out`.
static func _read(path: String, tiles_hash: String, sets: Dictionary, keep_file: String, out: Dictionary) -> void:
	if not FileAccess.file_exists(path):
		out["error"] = "no %s (node tools/bake/sources/frameedges.ts)" % path
		return
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not (d is Dictionary):
		out["error"] = "%s does not parse" % path
		return
	if str(d.get("bakeHash", "")) != tiles_hash:
		out["error"] = "edges.json was made for bake %s, the frame set is %s" % [d.get("bakeHash", ""), tiles_hash]
		return
	# per rim and framerim tile the items off the pilot ground (index lists of edges.json); without the file none there
	var keep := {}
	var kd: Variant = JSON.parse_string(FileAccess.get_file_as_string(keep_file)) if FileAccess.file_exists(keep_file) else null
	if kd is Dictionary and str(kd.get("edgesBakeHash", "")) == tiles_hash:
		for tid: String in (kd.tiles as Dictionary):
			for kind: String in ["boxes", "strips", "labels"]:
				for i: Variant in (kd.tiles[tid] as Dictionary).get(kind, []):
					keep["%s:%d" % [kind, int(i)]] = true
	var off := func(kind: String, i: int, x: float, z: float) -> bool:
		var s := str(sets.get(WorldFrame.tile_of(x, z), ""))
		return s == "frame" or ((s == "rim" or s == "framerim") and keep.has("%s:%d" % [kind, i]))
	var cells := {}
	var set_boxes := []
	var dropped := 0
	var cell_of := func(x: float, z: float) -> Vector2i: return Vector2i(floori(x / CELL_M), floori(z / CELL_M))
	var add := func(c: Vector2i, what: String, item: Variant) -> void:
		if not cells.has(c):
			cells[c] = {"boxes": [], "strips": [], "labels": []}
		(cells[c][what] as Array).append(item)
	var boxes: Array = d.get("boxes", [])
	for bi in boxes.size():
		var a: Array = boxes[bi]
		if not off.call("boxes", bi, float(a[0]), float(a[2])):
			dropped += 1
		elif int(a[8]) & 2:
			set_boxes.append(a)
		else:
			add.call(cell_of.call(float(a[0]), float(a[2])), "boxes", a)
	var strips_in: Array = d.get("strips", [])
	for si in strips_in.size():
		var pts: Array = (strips_in[si] as Dictionary).get("pts", [])
		var ok := pts.size() >= 6
		for i in range(0, pts.size() - 2, 3):
			if ok and not off.call("strips", si, float(pts[i]), float(pts[i + 2])):
				ok = false
		if ok:
			add.call(cell_of.call(float(pts[0]), float(pts[2])), "strips", strips_in[si])
		else:
			dropped += 1
	var labels_in: Array = d.get("labels", [])
	for li in labels_in.size():
		var ld: Dictionary = labels_in[li]
		if off.call("labels", li, float(ld.x), float(ld.z)):
			add.call(cell_of.call(float(ld.x), float(ld.z)), "labels", ld)
		else:
			dropped += 1
	out["mats"] = d.get("mats", [])
	out["stripMats"] = d.get("stripMats", [])
	out["sites"] = d.get("sites", [])
	out["cells"] = cells
	out["sets"] = set_boxes
	out["dropped"] = dropped


func _process(_delta: float) -> void:
	if _task >= 0:
		if not WorkerThreadPool.is_task_completed(_task):
			return
		WorkerThreadPool.wait_for_task_completion(_task)
		_task = -1
		if _out.has("error"):
			error = str(_out.error)
			print("city edges: %s" % error)
			set_process(false)
			return
		sites = _out.sites
		on_pilot = int(_out.dropped)
		_todo = (_out.cells as Dictionary).keys()
		cells_total = _todo.size()
	if city == null or not bool(city.get("booted")):
		return
	if _todo.is_empty():
		if not _sets_done:
			_sets_done = true
			_build_boxes(_out.mats, _out.sets)
			_out.clear()
			set_process(false)
		return
	# the nearest cell to the player next
	var p := get_tree().get_first_node_in_group("player") as Node3D
	var at := Vector2(p.global_position.x, p.global_position.z) if p != null else Vector2.ZERO
	var best := 0
	var best_d := INF
	for i in _todo.size():
		var c: Vector2i = _todo[i]
		var dd := at.distance_to(Vector2((c.x + 0.5) * CELL_M, (c.y + 0.5) * CELL_M))
		if dd < best_d:
			best_d = dd
			best = i
	var key: Vector2i = _todo[best]
	_todo.remove_at(best)
	var cell: Dictionary = _out.cells[key]
	_build_boxes(_out.mats, cell.boxes)
	_build_strips(_out.stripMats, cell.strips)
	labels_left_out += (cell.labels as Array).size()
	cells_built += 1


func info() -> Dictionary:
	var out := super.info()
	out["onPilotLeftOut"] = on_pilot
	out["labelsLeftOut"] = labels_left_out
	out["cells"] = cells_built
	out["cellsTotal"] = cells_total
	out["pending"] = _task >= 0 or not _todo.is_empty() or not _sets_done
	return out

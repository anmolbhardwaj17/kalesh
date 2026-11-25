## The folded shop census (P2-359): every tile of a tile folder through the same steps buildings.gd prepare runs (the
## module cells with the folds and the placement layers, the shell built with the openings cut, fold_rooms), so the
## shops whose wall the shell did not reach are counted and listed without running the game:
##   godot --headless --path game -s res://world/kits/tools/fold_census.gd -- <tiles dir (res://)> [x0,z0,x1,z1] [ids]
## Prints one line a tile with folds ("fold <id> <folds> <unfolded> <partial>"), one line an unfolded shop
## ("unfolded <id> x z y nx nz seam <m to the nearest tile line>") and "fold done <tiles> <folds> <unfolded> <partial>
## <unfolded within 3 m of a tile line>". The optional box (world x and z, metres) keeps only the shops inside it.
extends SceneTree

const Buildings := preload("res://world/systems/buildings.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const TileIndex := preload("res://world/streaming/tile_index.gd")
const TileMesh := preload("res://world/systems/tile_mesh.gd")
const Layers := preload("res://world/kits/placement_layers.gd")
const Folded := preload("res://world/kits/folded_rooms.gd")
const ShellCut := preload("res://world/kits/shell_cut.gd")

## a shop this near a tile line counts as a seam shop in the summary (m)
const SEAM_M := 3.0

var _ran := false


func _process(_delta: float) -> bool:
	if _ran:
		return false
	_ran = true
	var args := OS.get_cmdline_user_args()
	if args.is_empty():
		printerr("usage: fold_census.gd -- <tiles dir> [x0,z0,x1,z1] [ids]")
		quit(2)
		return false
	var dir: String = TileIndex.folder_of(args[0])
	var box := Rect2()
	var only := {}
	for a: String in args.slice(1):
		var p := a.split(",")
		if p.size() == 4 and p[0].is_valid_float():
			var x0 := minf(float(p[0]), float(p[2]))
			var z0 := minf(float(p[1]), float(p[3]))
			box = Rect2(x0, z0, absf(float(p[2]) - float(p[0])), absf(float(p[3]) - float(p[1])))
		else:
			for id in p:
				if id != "":
					only[id] = true
	var index: RefCounted = TileIndex.open(dir)
	if index.error != "":
		printerr("fold: ", index.error)
		quit(1)
		return false
	var lib := Buildings.library()
	var layers_dir := Layers.source(dir, index.bake_hash)
	var back_faces: Array = index.plots.get("back_faces", []) if not index.plots.is_empty() else []
	var mats := {"building": StandardMaterial3D.new(), TileMesh.OTHER: StandardMaterial3D.new()}
	var size: float = index.size
	var ids := []
	for key: Vector2i in index.tiles:
		ids.append(str(index.tiles[key].id))
	ids.sort()
	var tot := {"tiles": 0, "folds": 0, "unfolded": 0, "partial": 0, "seam": 0}
	for id: String in ids:
		if not only.is_empty() and not only.has(id):
			continue
		var tile := TileReader.read(ProjectSettings.globalize_path(dir + id + ".ktl"))
		if not tile.ok:
			printerr("fold: ", tile.error)
			continue
		var cells := Buildings.cells_of(tile, lib, back_faces, Layers.read(layers_dir, id), true)
		var folds: Array = cells.folds
		if box.has_area():
			var keep := []
			for f: Dictionary in folds:
				var xf: PackedFloat32Array = f.xf
				if box.has_point(Vector2(tile.origin.x + xf[3], tile.origin.z + xf[11])):
					keep.append(f)
			folds = keep
			cells.folds = folds
		if folds.is_empty():
			continue
		var holes := Folded.holes(folds)
		var cut := []
		cut.resize(holes.size())
		cut.fill(0.0)
		TileMesh.build(tile, mats, Buildings.ONLY, [], Callable(), func(arr: Array) -> Array:
			var r := ShellCut.cut(arr, holes)
			for i in holes.size():
				cut[i] = float(cut[i]) + float(r.areas[i])
			return r.arrays)
		var st: Dictionary = Buildings.fold_rooms(cells, holes, cut).stats
		tot.tiles = int(tot.tiles) + 1
		tot.folds = int(tot.folds) + folds.size()
		tot.unfolded = int(tot.unfolded) + int(st.unfolded)
		tot.partial = int(tot.partial) + int(st.partial)
		print("fold %s %d %d %d" % [id, folds.size(), st.unfolded, st.partial])
		for i in folds.size():
			if float(cut[i]) >= 0.05 * float(holes[i].area):
				continue
			var xf: PackedFloat32Array = (folds[i] as Dictionary).xf
			var x: float = tile.origin.x + xf[3]
			var z: float = tile.origin.z + xf[11]
			var n: Vector3 = holes[i].n
			var seam := minf(absf(x - roundf(x / size) * size), absf(z - roundf(z / size) * size))
			if seam <= SEAM_M:
				tot.seam = int(tot.seam) + 1
			print("unfolded %s %.1f %.1f %.1f %.2f %.2f seam %.1f" % [id, x, z, tile.origin.y + xf[7], n.x, n.z, seam])
	print("fold done %d %d %d %d %d" % [tot.tiles, tot.folds, tot.unfolded, tot.partial, tot.seam])
	quit(0)
	return false

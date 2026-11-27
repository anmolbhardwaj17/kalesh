## The placement pass (P2-076 round 4): runs the placement layer resolver (game/world/kits/placement_layers.gd) over
## the tiles of a tile folder and writes the layers file of each (game/data/layers/<folder>/<id>.json) that
## buildings.gd cells_of applies at load. Run by `node harness/bin/shimmer.mjs layers` after a bake:
##   godot --headless --path game -s res://world/kits/tools/placement_pass.gd -- <tiles dir (res://)> <shard> <shards> [ids]
## Prints one line a tile ("layers <id> <instances> <fights> <left> <moves> <drops> <ms>", then "layers-kits <id>
## <kit,kit>": the kits its placements draw from) and "layers done". P2-511, the incremental pass (layers_inputs.gd):
##   --plan        prints only "layers-plan <json>" ({global, kits: {kit: key}, lib}) and quits: the input keys
##   --kits-only   prints only the "layers-kits" lines of the tiles (no resolve, no file written): adopting a folder
extends SceneTree

const Library := preload("res://world/kits/module_library.gd")
const Buildings := preload("res://world/systems/buildings.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const TileIndex := preload("res://world/streaming/tile_index.gd")
const Layers := preload("res://world/kits/placement_layers.gd")
const Inputs := preload("res://world/kits/tools/layers_inputs.gd")

var _ran := false


func _process(_delta: float) -> bool:
	if _ran:
		return false
	_ran = true
	var all := OS.get_cmdline_user_args()
	var plan := "--plan" in all
	var kits_only := "--kits-only" in all
	var args := PackedStringArray()
	for a: String in all:
		if not a.begins_with("--"):
			args.append(a)
	if args.size() < (1 if plan else 3):
		printerr("usage: placement_pass.gd -- <tiles dir> <shard> <shards> [ids]")
		quit(2)
		return false
	var dir: String = TileIndex.folder_of(args[0])
	var shard := int(args[1]) if args.size() > 1 else 0
	var shards := maxi(int(args[2]) if args.size() > 2 else 1, 1)
	var only := {}
	for a in args.slice(3):
		for id in a.split(","):
			if id != "":
				only[id] = true
	var index: RefCounted = TileIndex.open(dir)
	if index.error != "":
		printerr("layers: ", index.error)
		quit(1)
		return false
	var lib := Library.new(false)
	var fp := Layers.fingerprint(lib.meshes)
	if plan:
		print("layers-plan ", JSON.stringify({"global": Inputs.global_key(index, lib), "kits": Inputs.kit_keys(lib), "lib": fp, "bakeHash": index.bake_hash, "codeFiles": Inputs.code_files().size()}))
		quit(0)
		return false
	var out_dir := ProjectSettings.globalize_path(Layers.dir_of(dir))
	DirAccess.make_dir_recursive_absolute(out_dir)
	var back_faces: Array = index.plots.get("back_faces", []) if not index.plots.is_empty() else []
	var ids := []
	for key: Vector2i in index.tiles:
		ids.append(str(index.tiles[key].id))
	ids.sort()
	var n := 0
	for id: String in ids:
		if not only.is_empty() and not only.has(id):
			continue
		n += 1
		if (n - 1) % shards != shard:
			continue
		var t0 := Time.get_ticks_msec()
		var tile := TileReader.read(ProjectSettings.globalize_path(dir + id + ".ktl"))
		if not tile.ok:
			printerr("layers: ", tile.error)
			continue
		var cells := Buildings.cells_of(tile, lib, back_faces)
		var kits := ",".join(Inputs.tile_kits(tile, lib, cells))
		if kits_only:
			print("layers-kits %s %s" % [id, kits])
			continue
		var insts := Layers.placements(cells, lib.data.types)
		# the building shells first, fixed: a module or piece in a shell wall's plane steps off it
		var shell := Layers.shell_of(tile)
		if not shell.is_empty() and not insts.is_empty():
			insts.push_front(shell)
		var res := Layers.resolve(insts) if not insts.is_empty() else {"moves": {}, "drops": {}, "fights": 0, "left": 0, "rounds": 0}
		var doc := Layers.encode(res)
		doc.merge({"bakeHash": index.bake_hash, "lib": fp, "instances": insts.size() - (0 if shell.is_empty() else 1), "fights": res.fights, "left": res.left, "rounds": res.rounds, "modulesOut": int(res.get("modules_out", 0)), "leftList": res.get("left_list", [])})
		var f := FileAccess.open(out_dir + id + ".json", FileAccess.WRITE)
		f.store_string(JSON.stringify(doc))
		f.close()
		print("layers %s %d %d %d %d %d %d" % [id, insts.size(), res.fights, res.left, res.moves.size(), res.drops.size(), Time.get_ticks_msec() - t0])
		print("layers-kits %s %s" % [id, kits])
	print("layers done %s %s" % [index.bake_hash, fp])
	quit(0)
	return false

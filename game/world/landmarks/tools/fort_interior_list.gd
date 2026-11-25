## The buildings inside the Red Fort (P2-364) as a list, without running the game: every interior footprint of the
## baked landmark file with its kind, name, recipe, floor area and the dated photos it is built from
## (harness/data/reality_refs.json):
##   godot --headless --path game -s res://world/landmarks/tools/fort_interior_list.gd -- [tiles dir (res://)]
## Prints one line a building ("interior <n> | <id> | <kind> | <name> | <recipe> | <m2> m2 | <photo id>: <files and
## dates>") and "interior done <buildings> <kinds>".
extends SceneTree

const KitBuild := preload("res://world/landmarks/kit_build.gd")
const Interior := preload("res://world/landmarks/recipes/red_fort_interior.gd")


func _init() -> void:
	var args := OS.get_cmdline_user_args()
	var dir := args[0] if args.size() > 0 else "res://world/tiles/"
	var doc: Variant = JSON.parse_string(FileAccess.get_file_as_string(dir.path_join("landmarks.json")))
	var refs_doc: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://../harness/data/reality_refs.json"))
	var refs: Dictionary = (refs_doc as Dictionary).get("refs", {}) if refs_doc is Dictionary else {}
	var n := 0
	var kinds := {}
	if doc is Dictionary:
		for lm: Dictionary in (doc as Dictionary).get("landmarks", []):
			var inside := KitBuild.interior_of(lm)
			if inside.is_empty():
				continue
			for row: Dictionary in Interior.classify(inside.kit):
				n += 1
				kinds[row.kind] = true
				var photos := []
				for r: Dictionary in refs.get(row.photo, []):
					photos.append("%s (%s)" % [str(r.get("file", "")).get_file(), str(r.get("date", ""))])
				print("interior %d | %s | %s | %s | %s | %d m2 | %s: %s" % [n, row.b.id, row.kind, row.name, row.recipe, int(row.area), row.photo, ", ".join(photos)])
	print("interior done %d %d" % [n, kinds.size()])
	quit(0 if n > 0 else 1)

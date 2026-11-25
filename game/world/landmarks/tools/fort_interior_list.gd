## The buildings inside the Red Fort (P2-364) as a list, without running the game: every interior footprint of the
## baked landmark file with its kind, name, recipe, floor area and the dated photos it is built from
## (harness/data/reality_refs.json):
##   godot --headless --path game -s res://world/landmarks/tools/fort_interior_list.gd -- [tiles dir (res://)]
## Prints one line a building ("interior <n> | <id> | <kind> | <name> | <recipe> | <m2> m2 | <photo id>: <files and
## dates> | tris <level 0> <level 1>"), the triangles of each level and its parts per interior landmark ("interior level <id> <n> <triangles> | <part>
## <n> ...", round 2's cost check) and "interior done <buildings> <kinds>".
extends SceneTree

const KitBuild := preload("res://world/landmarks/kit_build.gd")
const Interior := preload("res://world/landmarks/recipes/red_fort_interior.gd")
const KitMesh := preload("res://world/landmarks/kit_mesh.gd")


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
				# its triangles alone at level 0 and 1
				var tri := []
				for l in 2:
					var one := KitMesh.new()
					one.seams = l == 0
					Interior.build(one, {"recipe": "red_fort_interior", "interior": [row.b]}, inside, l)
					tri.append(one.triangles)
				print("interior %d | %s | %s | %s | %s | %d m2 | %s: %s | tris %d %d" % [n, row.b.id, row.kind, row.name, row.recipe, int(row.area), row.photo, ", ".join(photos), tri[0], tri[1]])
			for one_lm: Dictionary in KitBuild.interiors_of(lm):
				var built := KitBuild.build(one_lm)
				var lv := 0
				for level: Dictionary in built.get("levels", []):
					var per: Dictionary = level.get("partTriangles", {})
					var cells := []
					for p: String in per:
						cells.append("%s %d" % [p, int(per[p])])
					print("interior level %s %d %d | %s" % [one_lm.id, lv, int(level.triangles), " ".join(cells)])
					# each part's width over the ground (landmarks.gd `reach`: half of it once over 120 m)
					var widths := []
					for p: String in level.parts:
						var box := AABB()
						var first := true
						for k: String in level.parts[p]:
							for v: Vector3 in level.parts[p][k][Mesh.ARRAY_VERTEX]:
								if first:
									box = AABB(v, Vector3.ZERO)
									first = false
								else:
									box = box.expand(v)
						widths.append("%s %d" % [p, int(Vector2(box.size.x, box.size.z).length())])
					print("interior widths %s %d | %s" % [one_lm.id, lv, " ".join(widths)])
					lv += 1
	print("interior done %d %d" % [n, kinds.size()])
	quit(0 if n > 0 else 1)

## Quiet ground (P2-371, respect rule GAME.md "Places of worship"): the plot and the steps of every place of worship and
## the memorial its kit builds are quiet ground, open street a little further on is not. On a synthetic list, and on the
## baked tile folder's Gurdwara Sis Ganj Sahib (its plot, its front steps and the fountain chowk before it; the north
## fronts across the Chowk stay open ground).
extends RefCounted

const Quiet := preload("res://world/systems/quiet_ground.gd")
const KitBuild := preload("res://world/landmarks/kit_build.gd")

var t
var tree: SceneTree


func test_the_plot_the_steps_and_the_memorial_are_quiet() -> void:
	var list := [
		{"id": "gurudwara", "worship": true, "pos": [100.0, 0.0, 200.0], "kit": {"recipe": "gurudwara",
			"footprint": [[-40, -18.5], [40, -18.5], [40, 18.5], [-40, 18.5]], "gurudwara": {"frontDeg": 4.0, "fountain": [-37.0, 0.0, -30.0], "alongDeg": 93.1}}},
		{"id": "shrine", "worship": true, "pos": [-500.0, 0.0, 0.0]},
		{"id": "shop", "worship": false, "pos": [500.0, 0.0, 0.0], "kit": {"footprint": [[-5, -5], [5, -5], [5, 5], [-5, 5]]}},
	]
	var z := Quiet.zones(list)
	t.ok(z.size() == 3, "three quiet zones: the plot, its memorial, the shrine (%d)" % z.size())
	t.ok(Quiet.at(z, 100.0, 200.0) == "gurudwara", "the middle of the plot is quiet")
	t.ok(Quiet.at(z, 100.0, 200.0 - 18.5 - 2.0) == "gurudwara", "the front steps 2 m off the plot are quiet")
	t.ok(Quiet.at(z, 63.0, 170.0) == "gurudwara:memorial", "the fountain chowk is quiet")
	t.ok(Quiet.at(z, 100.0, 200.0 - 18.5 - 28.0) == "", "the fronts across the Chowk, 28 m off, are open ground")
	t.ok(Quiet.at(z, -510.0, 5.0) == "shrine", "a place of worship with no footprint: a disc round it")
	t.ok(Quiet.at(z, 500.0, 0.0) == "", "a building that is no place of worship is open ground")


func test_the_baked_sis_ganj_sahib_plot_and_steps_are_quiet() -> void:
	var path := "res://world/tiles/landmarks.json"
	if not FileAccess.file_exists(path):
		print("  (skipped: no baked tile folder)")
		return
	var doc: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	var lm: Dictionary = {}
	for e: Dictionary in (doc as Dictionary).get("landmarks", []):
		if str(e.get("id", "")) == "gurdwara_sis_ganj_sahib_q5620491":
			lm = e
	t.ok(not lm.is_empty() and KitBuild.has_recipe(lm), "the gurudwara is a kit landmark of the baked folder")
	if lm.is_empty() or not KitBuild.has_recipe(lm):
		return
	t.ok(bool(lm.get("worship", false)) and str(lm.get("tier", "")) == "signature", "it is a signature place of worship")
	var z := Quiet.zones(doc.landmarks)
	var p: Array = lm.pos
	t.ok(Quiet.at(z, float(p[0]), float(p[2])) == lm.id, "its plot is quiet")
	# the front: the plot's northmost edge, the steps 2 m out from it
	var north := INF
	for q: Array in lm.kit.footprint:
		north = minf(north, float(q[1]))
	t.ok(Quiet.at(z, float(p[0]), float(p[2]) + north - 2.0) == lm.id, "its front steps are quiet")
	var f: Array = lm.kit.gurudwara.fountain
	t.ok(Quiet.at(z, float(p[0]) + float(f[0]), float(p[2]) + float(f[2])) != "", "the fountain chowk is quiet")
	t.ok(Quiet.at(z, float(p[0]), float(p[2]) + north - 30.0) == "", "the north fronts across the Chowk are open ground")

## city('lod') (P2-012): the far rings' numbers for the harness.
##   {}                 what the far ring holds (world_stream info farRing), the triangles drawn last frame and the
##                      no-LOD estimate round the focus: the triangles the tiles within `radius` (default 900 m, the
##                      shells ring) would draw at full detail: their baked meshes (index.json triangles) plus their
##                      facade module instances at the triangles a module instance has on the live tiles. People,
##                      vehicles, trees and props are left out of the estimate (they are drawn in the measured count),
##                      so the cut it gives is a floor.
##   {far: bool}        shows or hides the far rings (the cost A/B: the same view with and without them).
extends RefCounted

const WorldFrame := preload("res://geo/world_frame.gd")


static func run(city: Node, o: Dictionary) -> Dictionary:
	var far: Node3D = city.get_node_or_null("FarRing")
	if o.has("far"):
		if far == null:
			return {"ok": false, "error": "city(lod): no far ring in this world (bake it: node tools/bake/lod/build.ts)"}
		far.visible = bool(o.far)
	var radius := float(o.get("radius", 900.0))
	var focus: Vector3 = city.core.focus
	# triangles of a facade module instance at full detail, from the live tiles' module MultiMeshes
	var inst := 0
	var inst_tris := 0
	for n: Node in city.find_children("buildings_*", "MultiMeshInstance3D", true, false):
		var mm: MultiMesh = (n as MultiMeshInstance3D).multimesh
		if mm == null or mm.mesh == null:
			continue
		var t := 0
		for s in mm.mesh.get_surface_count():
			var il: int = mm.mesh.surface_get_array_index_len(s)
			t += (il if il > 0 else int(mm.mesh.surface_get_array_len(s))) / 3
		inst += mm.instance_count
		inst_tris += mm.instance_count * t
	var per := float(inst_tris) / float(inst) if inst > 0 else 0.0
	var tiles := 0
	var mesh_tris := 0
	var placements := 0
	for t: Dictionary in city.index.raw.get("tiles", []):
		var key := Vector2i(int(t.x), int(t.z))
		if WorldFrame.tile_distance(key, focus.x, focus.z) > radius:
			continue
		tiles += 1
		mesh_tris += int(t.get("triangles", 0))
		placements += int(t.get("placements", 0))
	var no_lod := mesh_tris + roundi(placements * per)
	var drawn := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME)
	return {"ok": true, "result": {"far": far.call("info") if far != null else null, "farVisible": far.visible if far != null else false,
		"drawnTris": drawn, "noLod": {"radiusM": radius, "tiles": tiles, "meshTris": mesh_tris, "placements": placements,
		"moduleTrisPerInstance": snappedf(per, 0.1), "tris": no_lod}, "cut": 1.0 - float(drawn) / float(no_lod) if no_lod > 0 else 0.0,
		"focus": [snappedf(focus.x, 0.1), snappedf(focus.z, 0.1)]}}

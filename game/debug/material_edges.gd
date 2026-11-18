## The geometry checks of the material audit (P2-083, game/debug/material_probe.gd): hard unbevelled edges on kit
## pieces near the camera, and walk tops flush with a carriageway. Split from the probe (the 600 line rule).
extends RefCounted

const Lib := preload("res://render/materials/material_library.gd")
const DrawnSurface := preload("res://debug/drawn_surface.gd")
## Tile materials a walker stands on beside a road, and the ones a car drives on.
const WALKS := ["footpath", "walkway", "forecourt", "pad"]
const DRIVES := ["road", "parking", "gore"]
## An edge counts for the hard edge check when both its faces are at least this wide (pillars, plinths, steps, slabs,
## piers, boxes; not bars, pipes, sills or the 10 cm reveal of a window).
const EDGE_FACE_M := 0.15

var _edge_cache := {}


static func v3(p: Vector3) -> Array:
	return [snappedf(p.x, 0.1), snappedf(p.y, 0.1), snappedf(p.z, 0.1)]


static func label(m: Material) -> String:
	if m == null:
		return "(none)"
	var n := m.resource_name
	if m is ShaderMaterial and (m as ShaderMaterial).shader != null:
		var sp := (m as ShaderMaterial).shader.resource_path.get_file()
		return "%s [%s]" % [n, sp] if n != "" else sp
	if m.has_meta("tile_material"):
		return "%s [tile %s]" % [m.get_class(), m.get_meta("tile_material")]
	return "%s [%s]" % [n, m.get_class()] if n != "" else m.get_class()


static func mesh_name(mesh: Mesh, surface: int) -> String:
	var n := mesh.resource_name
	if n == "":
		n = mesh.get_class()
	var s := ""
	if mesh is ArrayMesh:
		s = (mesh as ArrayMesh).surface_get_name(surface)
	return "%s#%d%s" % [n, surface, (" " + s) if s != "" else ""]


## Kit pieces near the camera whose long edges meet at a bare right angle (no chamfer between the two faces): a
## problem per mesh, when over HARD_SHARE of its long edges are hard. A MultiMesh piece (a kit module, a prop) is
## judged whole, once (cached), when one of its instances is within `edge_m`; a merged mesh of a tile (the plots'
## walls and props, the infrastructure kits, landmarks) by its triangles within `edge_m` of the camera. Left out: the
## bake's own ground and road mesh (kerbs are the flush check's and the eye's), the building shells (the far walls
## behind the modules), and anything that is not a hard solid (foliage, vehicles, people, glass, paint, light).
## The registry's `edge_debt` lists node name prefixes whose pieces are known to be square, with the follow-up.
const HARD_SHARE := 0.35


func hard_edges(uses: Array, mats: Array, edge_m: float, cam_pos: Vector3) -> Array:
	var out := []
	var seen := {}
	var edge_debt: Dictionary = Lib.data().get("edge_debt", {})
	for u: Dictionary in uses:
		if float(u.dist) > edge_m or u.get("hide", false) or (u.surfaces as Array).is_empty():
			continue
		var gi: GeometryInstance3D = u.node
		var mesh: Mesh = u.mesh
		if seen.has(mesh) or not (mesh is ArrayMesh) or String(gi.name).begins_with("ground_roads_"):
			continue
		# a far level of a prop is not drawn this near (its visibility range starts further out, P2-155): its edges
		# are not in the view
		if gi.visibility_range_begin > 0.0 and float(u.dist) < gi.visibility_range_begin - gi.visibility_range_begin_margin:
			continue
		var m: Material = mats[u.surfaces[0]].material
		var d := Lib.describe(m)
		if str(d.get("exempt", "")) != "" or str(d.id) == "facade_shell" or str(d.get("class", "")) in ["foliage", "vehicle", "character", "glass", "overlay", "emitter", "paint", "grass", "water"]:
			continue
		var e := {}
		if gi is MultiMeshInstance3D:
			# a MultiMesh cell reaches far: the nearest instance decides (its origin, less a module's half width)
			if _nearest_instance(gi as MultiMeshInstance3D, cam_pos) - 1.5 > edge_m:
				continue
			e = edges(mesh as ArrayMesh)
		elif mesh.get_aabb().get_longest_axis_size() > 12.0:
			e = edges(mesh as ArrayMesh, gi.global_transform.affine_inverse() * cam_pos, edge_m)
		else:
			e = edges(mesh as ArrayMesh)
		seen[mesh] = true
		if float(e.long_m) < 2.0:
			continue
		var share := float(e.hard_m) / float(e.long_m)
		if share > HARD_SHARE:
			var why := "%.0f%% of its long edges (%.1f of %.1f m) are right angles with no chamfer" % [share * 100.0, e.hard_m, e.long_m]
			var debt := ""
			for prefix: String in edge_debt:
				if String(gi.name).begins_with(prefix):
					debt = str(edge_debt[prefix])
			var p := {"kind": "hard_edge", "material": label(m), "id": d.id, "mesh": mesh_name(mesh, 0), "node": str(gi.get_path()),
				"pos": v3(u.near), "why": why if debt == "" else "%s: %s" % [why, debt]}
			if debt != "":
				p["debt"] = true
			out.append(p)
	return out


static func _nearest_instance(mmi: MultiMeshInstance3D, from: Vector3) -> float:
	var mm := mmi.multimesh
	var best := INF
	var local := mmi.global_transform.affine_inverse() * from
	for i in mm.visible_instance_count if mm.visible_instance_count >= 0 else mm.instance_count:
		best = minf(best, mm.get_instance_transform(i).origin.distance_to(local))
	return best


## The long edges of a mesh (0.25 m and more, shared by two faces 15 cm wide or more that are not in one plane): how many metres of them
## are hard (the faces turn 70 degrees or more at a convex edge with no face between).
func edges(mesh: ArrayMesh, near := Vector3.INF, reach := 0.0) -> Dictionary:
	var whole := reach <= 0.0
	if whole and _edge_cache.has(mesh):
		return _edge_cache[mesh]
	var edges := {}
	for s in mesh.get_surface_count():
		if mesh.surface_get_primitive_type(s) != Mesh.PRIMITIVE_TRIANGLES:
			continue
		var arr := mesh.surface_get_arrays(s)
		var pos: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
		var vn: Variant = arr[Mesh.ARRAY_NORMAL]
		var idx: Variant = arr[Mesh.ARRAY_INDEX]
		var n := (idx as PackedInt32Array).size() if idx != null else pos.size()
		if n > (60000 if whole else 600000):
			continue
		for t in range(0, n - 2, 3):
			var i0: int = idx[t] if idx != null else t
			var i1: int = idx[t + 1] if idx != null else t + 1
			var i2: int = idx[t + 2] if idx != null else t + 2
			var p := [pos[i0], pos[i1], pos[i2]]
			# (a tile's merged mesh: only the triangles near the camera, in the mesh's own space)
			if not whole and (p[0] as Vector3).distance_to(near) > reach and (p[1] as Vector3).distance_to(near) > reach and (p[2] as Vector3).distance_to(near) > reach:
				continue
			var nrm: Vector3 = (p[1] - p[0]).cross(p[2] - p[0])
			if nrm.length_squared() < 1e-10:
				continue
			nrm = nrm.normalized()
			# outward is the side the mesh's own normals point to (the winding differs between mesh builders)
			if vn != null and nrm.dot((vn[i0] as Vector3) + (vn[i1] as Vector3) + (vn[i2] as Vector3)) < 0.0:
				nrm = -nrm
			var ctr: Vector3 = (p[0] + p[1] + p[2]) / 3.0
			for k in 3:
				var a: Vector3 = p[k].snappedf(0.002)
				var b: Vector3 = p[(k + 1) % 3].snappedf(0.002)
				var key := [a, b] if (a.x < b.x or (a.x == b.x and (a.y < b.y or (a.y == b.y and a.z < b.z)))) else [b, a]
				if not edges.has(key):
					edges[key] = []
				# the face's width at this edge (a quad's two triangles both give the quad's width)
				var wide: float = ((p[1] - p[0]).cross(p[2] - p[0])).length() / maxf((p[(k + 1) % 3] - p[k]).length(), 1e-6)
				(edges[key] as Array).append([nrm, ctr, wide])
	var long_m := 0.0
	var hard_m := 0.0
	for key: Array in edges:
		var faces: Array = edges[key]
		if faces.size() != 2:
			continue
		var len_m: float = (key[0] as Vector3).distance_to(key[1])
		# thin bars, rails, pipes, sills and window reveals have no edge worth a chamfer: both faces are EDGE_FACE_M wide
		if len_m < 0.25 or float(faces[0][2]) < EDGE_FACE_M or float(faces[1][2]) < EDGE_FACE_M:
			continue
		var n0: Vector3 = faces[0][0]
		var n1: Vector3 = faces[1][0]
		var dot := n0.dot(n1)
		if dot > 0.999:
			continue
		long_m += len_m
		# convex: the other face's centre lies behind this face
		var convex := n0.dot((faces[1][1] as Vector3) - (faces[0][1] as Vector3)) < -1e-4
		if convex and dot < 0.342:
			hard_m += len_m
	var res := {"long_m": long_m, "hard_m": hard_m}
	if whole:
		_edge_cache[mesh] = res
	return res


# ------------------------------------------------------------------ flush footpaths


## Walk tops (footpath, walkway, forecourt, pad) that meet a carriageway with no kerb between and no step: rays out
## from the camera's ground point over the drawn surface of the tile files, 0.1 m steps; one problem per stretch.
func flush(city: Node, cam: Camera3D, reach: float) -> Array:
	if city == null:
		return []
	var ds := DrawnSurface.new(city.index)
	var c := cam.global_position
	var out := []
	var cells := {}
	for a in 24:
		var dir := Vector2(cos(TAU * a / 24.0), sin(TAU * a / 24.0))
		var prev := {}
		var prev_at := Vector2.ZERO
		var d := 0.0
		while d <= reach:
			var at := Vector2(c.x, c.z) + dir * d
			var top: Dictionary = ds.top(at.x, at.y, c.y + 3.0)
			if not top.is_empty() and not prev.is_empty():
				var m0 := str(prev.material)
				var m1 := str(top.material)
				if ((m0 in WALKS and m1 in DRIVES) or (m0 in DRIVES and m1 in WALKS)) and absf(float(top.y) - float(prev.y)) < 0.03:
					var cell := Vector2i(floori(at.x / 6.0), floori(at.y / 6.0))
					if not cells.has(cell):
						cells[cell] = true
						out.append({"kind": "flush", "material": "%s | %s" % [m0, m1], "id": "", "mesh": "tile", "node": "ground_roads",
							"pos": v3(Vector3(prev_at.x, float(top.y), prev_at.y)),
							"why": "%s meets %s with no kerb and a step of %.0f mm" % [m0, m1, absf(float(top.y) - float(prev.y)) * 1000.0]})
			if not top.is_empty():
				prev = top
				prev_at = at
			d += 0.1
	return out

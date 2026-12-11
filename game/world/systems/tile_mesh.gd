## Shared by the streamed systems that draw a tile's merged meshes (ground_roads.gd, buildings.gd): turns the header
## meshes of some materials into one ArrayMesh with a surface per material, on a worker thread, and holds the flat
## stand-in materials by the names the bake gives (the look of the streamed city is P2; the style runner restyles
## a MeshInstance3D by its surface materials). No per-vertex script work: each array is one call.
extends RefCounted

const TileReader := preload("res://world/streaming/tile_reader.gd")
const COLORS := {
	"ground": Color(0.62, 0.58, 0.46), "plot": Color(0.56, 0.52, 0.42), "road": Color(0.22, 0.22, 0.24), "gore": Color(0.5, 0.5, 0.48),
	"marking": Color(0.92, 0.92, 0.86), "joint": Color(0.3, 0.3, 0.32), "median": Color(0.45, 0.5, 0.38), "footpath": Color(0.66, 0.64, 0.6),
	"kerb": Color(0.55, 0.54, 0.52), "wall": Color(0.72, 0.66, 0.56), "pier": Color(0.6, 0.6, 0.58), "underside": Color(0.4, 0.4, 0.4),
	"building": Color(0.78, 0.7, 0.58), "lawn": Color(0.42, 0.55, 0.32), "bed": Color(0.45, 0.42, 0.36), "water": Color(0.25, 0.32, 0.28),
	"parking": Color(0.3, 0.3, 0.32), "planter": Color(0.4, 0.5, 0.34),
	# landmark ground and stand-in massing (P2-006): a forecourt, a flat pad, the footing of a wall, a moat bed, and
	# the massing in buff and in red sandstone until the parts kit (P2-007) builds the real shapes
	"forecourt": Color(0.72, 0.62, 0.5), "pad": Color(0.8, 0.73, 0.62), "wallbase": Color(0.5, 0.3, 0.25), "moat": Color(0.42, 0.38, 0.3),
	"landmark": Color(0.84, 0.74, 0.58), "landmark_red": Color(0.66, 0.33, 0.27),
	# who may use each road (P2-042): paved footways, paths and pedestrian areas in the ground, and the bollards and
	# gates where the access changes (dark steel; the parts kit gives them their stripes later)
	"walkway": Color(0.7, 0.6, 0.52), "bollard": Color(0.2, 0.2, 0.22),
	# a street paved from wall to wall (P2-159, harness/data/street_surfaces.json): the Chandni Chowk sandstone
	"chowk": Color(0.7, 0.5, 0.44),
	# the plain shapes the infrastructure kits stand on (P2-034): drawn only when the folder has no infra.json
	"barrier": Color(0.72, 0.66, 0.56), "fascia": Color(0.72, 0.66, 0.56), "retaining": Color(0.72, 0.66, 0.56),
	"abutment": Color(0.72, 0.66, 0.56), "railbed": Color(0.48, 0.45, 0.41), "fob": Color(0.5, 0.52, 0.55), "platform": Color(0.6, 0.58, 0.55),
	"ceiling": Color(0.5, 0.5, 0.5),
	# the plain wall where the pilot and frame grounds meet at two heights (P2-552 rim tiles, a stand-in for P2-555/556)
	"skirt": Color(0.66, 0.6, 0.52),
}
## The material of a name the table does not know.
const OTHER := "_"
## Metadata on each stand-in material: the bake's material name (road, marking, kerb, ...).
const TILE_META := "tile_material"


## The stand-in materials, one per name plus OTHER. Made once on the main thread; worker threads only read them.
static func stand_ins() -> Dictionary:
	var out := {}
	for name: String in COLORS:
		out[name] = _flat(COLORS[name])
		# the bake's material name, so a look can give its own surface to some (the city road look, P2-035)
		(out[name] as Material).set_meta(TILE_META, name)
	out[OTHER] = _flat(Color(0.7, 0.7, 0.7))
	return out


## The grey drivable test (P2-191, --grey): one flat grey for every road surface and one for everything else (ground,
## walls, decks, the pilot's building shells as plain boxes), by the same names, so the systems need no change.
const GREY_ROAD := Color(0.34, 0.34, 0.35)
const GREY_GROUND := Color(0.6, 0.6, 0.58)
const GREY_ROAD_NAMES := ["road", "marking", "joint", "gore", "parking"]


static func grey_stand_ins() -> Dictionary:
	var road := _flat(GREY_ROAD)
	road.set_meta(TILE_META, "road")
	var ground := _flat(GREY_GROUND)
	ground.set_meta(TILE_META, "ground")
	var out := {}
	for name: String in COLORS:
		out[name] = road if name in GREY_ROAD_NAMES else ground
	out[OTHER] = ground
	return out


static func _flat(color: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = 1.0
	# a flat stand-in colour: the style runner gives it a twin that reads right under the look (stylised.gd FLAT_META)
	m.set_meta("flat_stand_in", true)
	return m


## One ArrayMesh from the header meshes whose material is in `only` (or, with `only` empty, not in `skip`).
## Returns {mesh (null when the tile has none of them), triangles, node = null} or {error} when the mesh reaches
## outside the tile plus its margin (the magnitude rule, on the bounds the engine worked out).
## `uv2_fn` (optional) rewrites the UV2 array of each surface that has one (buildings.gd repaints the shell tints);
## `arrays_fn` (optional) rewrites each surface's arrays last (P2-350: buildings.gd cuts the folded shops' openings).
## `sink` (optional, P2-1190) gets [material, positions, normals, indices] of every surface (tile_casters.gd ground).
static func build(tile: Dictionary, materials: Dictionary, only: Array, skip: Array, uv2_fn := Callable(), arrays_fn := Callable(), sink: Variant = null) -> Dictionary:
	var mesh := ArrayMesh.new()
	var triangles := 0
	var surfaces := 0
	for m: Dictionary in tile.header.meshes:
		var material := str(m.material)
		if (not only.is_empty() and not material in only) or material in skip:
			continue
		var n := int(m.vertices)
		if n <= 0 or int(m.indices) <= 0:
			continue
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = TileReader.vec3(tile, int(m.pos), n)
		arrays[Mesh.ARRAY_NORMAL] = TileReader.vec3(tile, int(m.nrm), n)
		arrays[Mesh.ARRAY_INDEX] = TileReader.ints(tile, int(m.idx), int(m.indices))
		if material == "marking" and not m.has("uv"):
			arrays = mark_frames(arrays)
		elif m.has("uv"):
			arrays[Mesh.ARRAY_TEX_UV] = TileReader.vec2(tile, int(m.uv), n)
		if m.has("uv2"):
			arrays[Mesh.ARRAY_TEX_UV2] = TileReader.vec2(tile, int(m.uv2), n) if not uv2_fn.is_valid() else uv2_fn.call(TileReader.vec2(tile, int(m.uv2), n))
		if material == "kerb" and arrays[Mesh.ARRAY_TEX_UV] != null:
			arrays = kerb_faces(arrays)
		if arrays_fn.is_valid():
			arrays = arrays_fn.call(arrays)
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
		if sink is Array:
			(sink as Array).append([material, arrays[Mesh.ARRAY_VERTEX], arrays[Mesh.ARRAY_NORMAL], arrays[Mesh.ARRAY_INDEX]])
		mesh.surface_set_name(surfaces, str(m.name))
		mesh.surface_set_material(surfaces, materials.get(material, materials[OTHER]))
		surfaces += 1
		triangles += (arrays[Mesh.ARRAY_INDEX] as PackedInt32Array).size() / 3
	if surfaces == 0:
		return {"mesh": null, "triangles": 0, "node": null}
	if not TileReader.inside(mesh.get_aabb(), tile.size, tile.margin):
		return {"error": "a mesh reaches outside the tile plus its %.0f m margin (%s)" % [tile.margin, mesh.get_aabb()]}
	return {"mesh": mesh, "triangles": triangles, "node": null}


## The painted marks (stop lines, zebra bars; the bake draws each as a rectangle of two triangles) with their own
## frame (P2-035), for a shader that wears their edges: every triangle gets its own three vertices, UV in metres from
## its right-angle corner along its two short sides, and UV2 the lengths of those sides, so the shader knows how far a
## point is from each of the rectangle's four edges (both triangles of a rectangle give the same distances). A mark
## the tile line cut is no rectangle: its corner nearest a right angle stands in. Pure array work (a few hundred
## vertices a tile), safe on a worker thread.
static func mark_frames(arrays: Array) -> Array:
	var pos: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var nrm: PackedVector3Array = arrays[Mesh.ARRAY_NORMAL]
	var idx: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]
	var n := idx.size() - idx.size() % 3
	var p := PackedVector3Array()
	var q := PackedVector3Array()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	p.resize(n)
	q.resize(n)
	uv.resize(n)
	uv2.resize(n)
	var out_idx := PackedInt32Array()
	out_idx.resize(n)
	for t in range(0, n, 3):
		var v := [pos[idx[t]], pos[idx[t + 1]], pos[idx[t + 2]]]
		# the corner whose two sides are closest to square
		var best := 0
		var best_cos := 2.0
		for k in 3:
			var a: Vector3 = v[(k + 1) % 3] - v[k]
			var b: Vector3 = v[(k + 2) % 3] - v[k]
			var c := absf(a.normalized().dot(b.normalized()))
			if c < best_cos:
				best_cos = c
				best = k
		var r: Vector3 = v[best]
		var lp := (v[(best + 1) % 3] as Vector3 - r).length()
		var lq := (v[(best + 2) % 3] as Vector3 - r).length()
		for k in 3:
			var o := t + k
			p[o] = v[k]
			q[o] = nrm[idx[t + k]]
			out_idx[o] = o
			uv2[o] = Vector2(lp, lq)
			if k == best:
				uv[o] = Vector2.ZERO
			elif k == (best + 1) % 3:
				uv[o] = Vector2(lp, 0.0)
			else:
				uv[o] = Vector2(0.0, lq)
	var out := []
	out.resize(Mesh.ARRAY_MAX)
	out[Mesh.ARRAY_VERTEX] = p
	out[Mesh.ARRAY_NORMAL] = q
	out[Mesh.ARRAY_TEX_UV] = uv
	out[Mesh.ARRAY_TEX_UV2] = uv2
	out[Mesh.ARRAY_INDEX] = out_idx
	return out


## The kerb (P2-035): every triangle gets its own three vertices. Upright faces (the bake gives them no UV) get UV.y =
## -1 minus the metres over the triangle's foot and UV2.x its height, so the road shader knows where the face meets the
## road (tyre scuffs and splash dirt low down) and where its top edge is (chips on the arris); tops keep their lane UV.
## Every triangle's vertex COLOR holds the kerb's direction in plan (x, z mapped to 0..1, one sign for every kerb), the
## same for a top and the face beside it, so painted stripes run on over both without the per-pixel noise of screen
## derivatives (a tiny angle error times world metres moves a stripe by metres). Pure array work on a worker thread.
static func kerb_faces(arrays: Array) -> Array:
	var pos: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var nrm: PackedVector3Array = arrays[Mesh.ARRAY_NORMAL]
	var uv: PackedVector2Array = arrays[Mesh.ARRAY_TEX_UV]
	var uv2: PackedVector2Array = arrays[Mesh.ARRAY_TEX_UV2] if arrays[Mesh.ARRAY_TEX_UV2] != null else PackedVector2Array()
	var idx: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]
	if uv2.size() != pos.size():
		uv2.resize(pos.size())
	var n := idx.size() - idx.size() % 3
	var p := PackedVector3Array()
	var q := PackedVector3Array()
	var t1 := PackedVector2Array()
	var t2 := PackedVector2Array()
	var col := PackedColorArray()
	var out_idx := PackedInt32Array()
	p.resize(n)
	q.resize(n)
	t1.resize(n)
	t2.resize(n)
	col.resize(n)
	out_idx.resize(n)
	for t in range(0, n, 3):
		var a := idx[t]
		var b := idx[t + 1]
		var c := idx[t + 2]
		var fn := (pos[b] - pos[a]).cross(pos[c] - pos[a])
		var upright := fn.length_squared() > 1e-12 and absf(fn.normalized().y) <= 0.5
		var al := Vector2.ZERO
		if upright:
			var fh := Vector2(fn.x, fn.z).normalized()
			al = Vector2(-fh.y, fh.x)
		else:
			# across the top u runs 0..1: along is square to its gradient in plan; a top with no UV takes its longest side
			var e1 := Vector2(pos[b].x - pos[a].x, pos[b].z - pos[a].z)
			var e2 := Vector2(pos[c].x - pos[a].x, pos[c].z - pos[a].z)
			var du1 := uv[b].x - uv[a].x
			var du2 := uv[c].x - uv[a].x
			var det := e1.x * e2.y - e1.y * e2.x
			if absf(det) > 1e-9 and absf(du1) + absf(du2) > 1e-6:
				var g := Vector2((du1 * e2.y - du2 * e1.y) / det, (e1.x * du2 - e2.x * du1) / det)
				al = Vector2(-g.y, g.x).normalized()
			else:
				var e3 := e2 - e1
				al = e1
				if e2.length_squared() > al.length_squared():
					al = e2
				if e3.length_squared() > al.length_squared():
					al = e3
				al = al.normalized()
		if al.x < 0.0 or (absf(al.x) < 1e-3 and al.y < 0.0):
			al = -al
		var ac := Color(al.x * 0.5 + 0.5, al.y * 0.5 + 0.5, 0.0, 1.0)
		var y0 := minf(pos[a].y, minf(pos[b].y, pos[c].y))
		var y1 := maxf(pos[a].y, maxf(pos[b].y, pos[c].y))
		for k in 3:
			var v := idx[t + k]
			var o := t + k
			p[o] = pos[v]
			q[o] = nrm[v]
			col[o] = ac
			out_idx[o] = o
			if upright:
				t1[o] = Vector2(0.0, -1.0 - (pos[v].y - y0))
				t2[o] = Vector2(y1 - y0, 0.0)
			else:
				t1[o] = uv[v]
				t2[o] = uv2[v]
	arrays[Mesh.ARRAY_VERTEX] = p
	arrays[Mesh.ARRAY_NORMAL] = q
	arrays[Mesh.ARRAY_TEX_UV] = t1
	arrays[Mesh.ARRAY_TEX_UV2] = t2
	arrays[Mesh.ARRAY_COLOR] = col
	arrays[Mesh.ARRAY_INDEX] = out_idx
	return arrays


## Main thread: puts a built part into the tree under `root` at the tile's origin.
static func attach(root: Node3D, name: String, tile: Dictionary, part: Dictionary) -> void:
	if part.mesh == null:
		return
	var mi := MeshInstance3D.new()
	mi.name = "%s_%s" % [name, tile.id]
	mi.mesh = part.mesh
	mi.position = tile.origin
	root.add_child(mi)
	part.node = mi


## Main thread: frees the node and lets the mesh go. When the scene itself is leaving (the node has already left the
## tree with its parent, which is busy removing children) the node is only queued: its parent frees it.
static func dispose(part: Dictionary) -> void:
	if part.node != null and is_instance_valid(part.node):
		var node: Node = part.node
		if node.is_inside_tree():
			node.free()
		else:
			node.queue_free()
	part.node = null
	part.mesh = null

## The sun shadow casters of a streamed tile (P2-1190): the drawn meshes of a tile stop casting and one shadow-only
## mesh a tile casts in their place, so a shadow split draws a tile's casters in one call instead of one per surface
## (the boot view drew 145 shadow calls for ground_roads and 56 for Plots_static). Built on the worker thread with the
## tile's meshes, attached beside them (ground_roads.gd, plot_dress.gd); no bake.
##   ground(surfaces, aabb)  the ground and roads: every triangle of a raised material (kerbs, medians, walls, piers,
##                           bollards, planters, landmark massing...) and the triangles of a flat material (ground,
##                           road, footpath, plot, lawn, water...) whose three corners stand RAISED_M over the lowest
##                           flat ground around them (a deck, a raised plaza) or that are steep (a bank). Flat ground
##                           at grade casts on nothing a player sees (a 15 cm footpath top sits behind the kerb top that throws the step's
##                           shadow) and stops casting; it still receives.
##   plots(surfaces, materials)  the plot walls and props: every opaque surface merged in one; a surface whose material
##                           cuts or shows both faces (the fence panels' discard, cull_disabled) keeps its own, with its
##                           material, so its shadow keeps its holes.
## The merged surface has no material: the engine's default, opaque and cull back, as every tile surface it stands for.
extends RefCounted

## Tile materials that lie on the ground (tile_mesh.gd COLORS): their triangles cast only when raised or steep.
const FLAT := ["ground", "plot", "lawn", "road", "marking", "joint", "gore", "parking", "water", "bed", "moat",
	"walkway", "forecourt", "pad", "chowk", "footpath"]
## A flat triangle casts when each corner is this high over the lowest flat ground within FLOOR_REACH cells of it.
const RAISED_M := 0.6
## A flat triangle steeper than this (|normal.y| under it) is a side, not a top: it casts.
const STEEP_NY := 0.7
const CELL_M := 6.0
const FLOOR_REACH := 2
## The shadow-only node's name prefix (the drawn node's own prefix before it: ground_roads_casters_<tile>).
const NAME := "casters"


## The ground and roads' caster mesh from [[material, positions, normals, indices]] (TileMesh.build's sink) and the
## tile mesh's bounds: {mesh (null when nothing casts), triangles, flat (flat triangles kept), dropped}. Worker thread.
static func ground(surfaces: Array, aabb: AABB) -> Dictionary:
	var grid := _floor(surfaces, aabb)
	var fy: PackedFloat32Array = grid.y
	var x0: float = grid.x0
	var z0: float = grid.z0
	var w: int = grid.w
	var h: int = grid.h
	var pos := PackedVector3Array()
	var idx := PackedInt32Array()
	var kept_flat := 0
	var dropped := 0
	# the raised surfaces first, the largest first: the first one's indices go in without a shift
	var raised := surfaces.filter(func(s: Array) -> bool: return not str(s[0]) in FLAT)
	raised.sort_custom(func(a: Array, b: Array) -> bool: return (a[3] as PackedInt32Array).size() > (b[3] as PackedInt32Array).size())
	for s: Array in raised:
		_append(pos, idx, s[1], s[3])
	for s: Array in surfaces:
		if not str(s[0]) in FLAT:
			continue
		var p: PackedVector3Array = s[1]
		var ix: PackedInt32Array = s[3]
		# each vertex: over the floor around it by RAISED_M or not
		var up := PackedByteArray()
		up.resize(p.size())
		for v in p.size():
			var q := p[v]
			if q.y - fy[clampi(int((q.x - x0) / CELL_M), 0, w - 1) + clampi(int((q.z - z0) / CELL_M), 0, h - 1) * w] > RAISED_M:
				up[v] = 1
		var off := pos.size()
		var keep := PackedInt32Array()
		var m := ix.size() - ix.size() % 3
		for t in range(0, m, 3):
			var ia := ix[t]
			var ib := ix[t + 1]
			var ic := ix[t + 2]
			var cast := up[ia] == 1 and up[ib] == 1 and up[ic] == 1
			if not cast:
				var a := p[ia]
				var f := (p[ib] - a).cross(p[ic] - a)
				var l2 := f.length_squared()
				cast = l2 > 1e-12 and f.y * f.y < STEEP_NY * STEEP_NY * l2
			if cast:
				keep.append(ia + off)
				keep.append(ib + off)
				keep.append(ic + off)
			else:
				dropped += 1
		if keep.is_empty():
			continue
		kept_flat += keep.size() / 3
		pos.append_array(p)
		idx.append_array(keep)
	return {"mesh": _mesh(pos, idx, []), "triangles": idx.size() / 3, "flat": kept_flat, "dropped": dropped}


## The plot statics' caster mesh from [[material key, surface arrays]] (plot_dress_static.gd surfaces) and the kit
## materials by key: {mesh, triangles, own (surfaces kept apart for their material)}. Worker thread.
static func plots(surfaces: Array, materials: Dictionary) -> Dictionary:
	var pos := PackedVector3Array()
	var idx := PackedInt32Array()
	var own := []
	var tris := 0
	# the largest surface first: its indices go in without a shift (a dense tile's masonry is most of it)
	var order := surfaces.duplicate()
	order.sort_custom(func(a: Array, b: Array) -> bool: return _count(a[1]) > _count(b[1]))
	for s: Array in order:
		var arrays: Array = s[1]
		var mat: Material = materials.get(s[0])
		var p: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
		var ix: PackedInt32Array = arrays[Mesh.ARRAY_INDEX] if arrays[Mesh.ARRAY_INDEX] != null else PackedInt32Array()
		tris += (ix.size() if not ix.is_empty() else p.size()) / 3
		if own_surface(mat):
			var a := []
			a.resize(Mesh.ARRAY_MAX)
			# the cut materials read their UV and colour to cut
			for k: int in [Mesh.ARRAY_VERTEX, Mesh.ARRAY_NORMAL, Mesh.ARRAY_TEX_UV, Mesh.ARRAY_TEX_UV2, Mesh.ARRAY_COLOR, Mesh.ARRAY_INDEX]:
				a[k] = arrays[k]
			own.append([a, mat])
			continue
		if ix.is_empty():
			ix = _range(p.size())
		_append(pos, idx, p, ix)
	return {"mesh": _mesh(pos, idx, own), "triangles": tris, "own": own.size()}


## The plot statics' caster mesh as an entry of plot_dress.gd's mesh list (shadow-only, to range_m), when one casts.
static func plot_entry(meshes: Array, surfaces: Array, materials: Dictionary, range_m: float) -> void:
	if surfaces.is_empty():
		return
	var c := plots(surfaces, materials)
	if c.mesh != null:
		meshes.append({"mesh": c.mesh, "level": NAME, "range": range_m, "shadow": true, "only": true})


## Main thread, before it enters the tree: the sun shadow of a plot_dress.gd mesh entry ({shadow, only}): none, shadow-only
## or (left as made) cast.
static func cast_of(mi: GeometryInstance3D, entry: Dictionary) -> void:
	if not bool(entry.get("shadow", true)):
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	elif bool(entry.get("only", false)):
		shadow_only(mi)


## Main thread, before it enters the tree: a drawn node made shadow-only (no fade: a dithered fade of a shadow-only
## node leaves a shadow pattern; no wear meta: nothing to restyle).
static func shadow_only(mi: GeometryInstance3D) -> void:
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY
	mi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED
	mi.remove_meta("wear")


## True when a surface of this material must cast with its own material: it cuts holes (discard, alpha) or shows both
## faces (cull disabled or front), so the default opaque cull back caster would cast a different shadow.
static func own_surface(m: Material) -> bool:
	if m is ShaderMaterial:
		var sh: Shader = (m as ShaderMaterial).shader
		if sh == null:
			return false
		var code := sh.code
		return code.contains("discard") or code.contains("cull_disabled") or code.contains("cull_front") or code.contains("ALPHA")
	if m is BaseMaterial3D:
		var b := m as BaseMaterial3D
		return b.transparency != BaseMaterial3D.TRANSPARENCY_DISABLED or b.cull_mode != BaseMaterial3D.CULL_BACK
	return false


## Main thread: the shadow-only node of a caster mesh at the tile's origin under `root`, or null for none.
static func node(root: Node3D, name: String, origin: Vector3, mesh: ArrayMesh) -> MeshInstance3D:
	if mesh == null:
		return null
	var mi := MeshInstance3D.new()
	mi.name = name
	mi.mesh = mesh
	mi.position = origin
	shadow_only(mi)
	root.add_child(mi)
	return mi


static func _append(pos: PackedVector3Array, idx: PackedInt32Array, p: PackedVector3Array, ix: PackedInt32Array) -> void:
	var off := pos.size()
	pos.append_array(p)
	if off == 0:
		idx.append_array(ix)
		return
	var at := idx.size()
	idx.resize(at + ix.size())
	for i in ix.size():
		idx[at + i] = ix[i] + off


## Positions and indices only: the shadow pass reads no normal (the normal bias is the receiver's), so the caster
## uploads half the bytes of a position and normal copy.
static func _mesh(pos: PackedVector3Array, idx: PackedInt32Array, own: Array) -> ArrayMesh:
	if idx.is_empty() and own.is_empty():
		return null
	var mesh := ArrayMesh.new()
	if not idx.is_empty():
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = pos
		a[Mesh.ARRAY_INDEX] = idx
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
		mesh.surface_set_name(0, NAME)
	for o: Array in own:
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, o[0])
		mesh.surface_set_material(mesh.get_surface_count() - 1, o[1])
	return mesh


## The lowest flat ground of each CELL_M cell over the bounds, then the lowest within FLOOR_REACH cells of each:
## {x0, z0, w, h, y: PackedFloat32Array}.
static func _floor(surfaces: Array, aabb: AABB) -> Dictionary:
	var w := maxi(1, ceili(aabb.size.x / CELL_M) + 1)
	var h := maxi(1, ceili(aabb.size.z / CELL_M) + 1)
	var raw := PackedFloat32Array()
	raw.resize(w * h)
	raw.fill(INF)
	var x0 := aabb.position.x
	var z0 := aabb.position.z
	for s: Array in surfaces:
		if not str(s[0]) in FLAT:
			continue
		for v: Vector3 in (s[1] as PackedVector3Array):
			var i := clampi(int((v.x - x0) / CELL_M), 0, w - 1) + clampi(int((v.z - z0) / CELL_M), 0, h - 1) * w
			if v.y < raw[i]:
				raw[i] = v.y
	# the lowest within FLOOR_REACH cells: along x, then along z (a separable min)
	var row := PackedFloat32Array()
	row.resize(w * h)
	for cz in h:
		for cx in w:
			var low := INF
			for dx in range(maxi(0, cx - FLOOR_REACH), mini(w, cx + FLOOR_REACH + 1)):
				low = minf(low, raw[dx + cz * w])
			row[cx + cz * w] = low
	var y := PackedFloat32Array()
	y.resize(w * h)
	for cz in h:
		for cx in w:
			var low := INF
			for dz in range(maxi(0, cz - FLOOR_REACH), mini(h, cz + FLOOR_REACH + 1)):
				low = minf(low, row[cx + dz * w])
			y[cx + cz * w] = low
	return {"x0": x0, "z0": z0, "w": w, "h": h, "y": y}


## Indices (or vertices, unindexed) of surface arrays.
static func _count(arrays: Array) -> int:
	var ix: Variant = arrays[Mesh.ARRAY_INDEX]
	return (ix as PackedInt32Array).size() if ix != null else (arrays[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()


static func _range(n: int) -> PackedInt32Array:
	var r := PackedInt32Array()
	r.resize(n)
	for i in n:
		r[i] = i
	return r

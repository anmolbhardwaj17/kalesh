## The edges of the road network in the grey world (P2-193): the edge layer of the frame tile folder (edges.json,
## written by tools/bake/sources/frameedges.ts after `npm run bake -- frame`). The four manned exits as booth rows with
## shut barrier gates, the closed arms as barricades with their reason in floating text, every side closure as a gate,
## grille, boom, barricade, bollards or wall across its arm, the gates as open gateways with their names, the backdrop
## lanes as flat grey strips, and the map edge as a wall, fence or railing (the river beyond as a blue band). Plain
## boxes in a few greys, drawn per 1 km cell (MultiMesh per material) with box colliders per cell. The boxes of a
## mission set sit in their own body and node: `open_sets(true)` (the debug key, city('edges', {sets: true})) takes
## them away. Built once at boot: the whole layer is about 12000 boxes.
extends Node3D

const CELL_M := 1000.0
## Cells farther than this from the camera are not drawn (their colliders stay).
const DRAW_M := 1400.0
const LABEL_DRAW_M := 450.0
const MAT_COLORS := {
	"gate": Color(0.24, 0.24, 0.25), "grille": Color(0.33, 0.33, 0.35), "boom": Color(0.8, 0.8, 0.8), "bar": Color(0.86, 0.86, 0.84),
	"booth": Color(0.66, 0.66, 0.64), "barricade": Color(0.55, 0.53, 0.49), "wall": Color(0.47, 0.46, 0.44), "fence": Color(0.38, 0.39, 0.39),
	"rail": Color(0.3, 0.31, 0.32), "post": Color(0.2, 0.2, 0.21), "pillar": Color(0.6, 0.59, 0.56), "marker": Color(0.72, 0.72, 0.7),
}
## The backdrop strips and the closed arms' mouths are the tiles' own road grey (tile_mesh.gd GREY_ROAD): where a
## mouth meets the junction surface it reads as one road.
const STRIP_COLORS := {"backdrop": Color(0.34, 0.34, 0.35), "uturn": Color(0.93, 0.93, 0.9), "water": Color(0.24, 0.36, 0.48)}

var file := ""
var bake_hash := ""
var error := ""
## Every site of the layer as written: {id, kind, name, barrier, x, y, z, dir, w, set, at}.
var sites: Array = []
var boxes := 0
var colliders := 0
var strips := 0
var labels := 0
var sets_open := false
var _set_body: StaticBody3D = null
var _set_nodes: Array[Node3D] = []


## Reads `<dir>/edges.json` and builds the layer. False (with `error`) when the file is missing or was made for another bake.
func setup(dir: String, tiles_hash: String) -> bool:
	name = "GreyEdges"
	file = dir.path_join("edges.json")
	if not FileAccess.file_exists(file):
		error = "no edges.json in %s (node tools/bake/sources/frameedges.ts)" % dir
		print("grey edges: %s" % error)
		return false
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(file))
	if not (d is Dictionary):
		error = "edges.json does not parse"
		print("grey edges: %s" % error)
		return false
	bake_hash = str(d.get("bakeHash", ""))
	if bake_hash != tiles_hash:
		error = "edges.json was made for bake %s, the tiles are %s: run node tools/bake/sources/frameedges.ts" % [bake_hash, tiles_hash]
		print("grey edges: %s" % error)
		return false
	sites = d.get("sites", [])
	_build_boxes(d.get("mats", []), d.get("boxes", []))
	_build_strips(d.get("stripMats", []), d.get("strips", []))
	_build_labels(d.get("labels", []))
	return true


func _material(c: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = 1.0
	m.set_meta("flat_stand_in", true)
	return m


func _cell_key(x: float, z: float) -> Vector2i:
	return Vector2i(floori(x / CELL_M), floori(z / CELL_M))


func _build_boxes(mats: Array, list: Array) -> void:
	# per cell (and the sets apart): per material the instance transforms, and the box shapes
	var groups := {}
	var shapes := {}
	for b: Variant in list:
		var a: Array = b
		var x := float(a[0])
		var y := float(a[1])
		var z := float(a[2])
		var size := Vector3(float(a[4]), float(a[5]), float(a[6]))
		var basis := Basis(Vector3.UP, float(a[3]))
		var xf := Transform3D(basis, Vector3(x, y + size.y * 0.5, z))
		var flags := int(a[8])
		var is_set := (flags & 2) != 0
		var key: Variant = "set" if is_set else _cell_key(x, z)
		var mat := str(mats[int(a[7])]) if int(a[7]) < mats.size() else "wall"
		if not groups.has(key):
			groups[key] = {}
		var g: Dictionary = groups[key]
		if not g.has(mat):
			g[mat] = []
		(g[mat] as Array).append(Transform3D(basis * Basis.from_scale(size), xf.origin))
		boxes += 1
		if flags & 1:
			if not shapes.has(key):
				shapes[key] = []
			(shapes[key] as Array).append([xf, size])
	var unit := BoxMesh.new()
	var mat_cache := {}
	for key: Variant in groups:
		var holder := Node3D.new()
		holder.name = "Edges_set" if str(key) == "set" else "Edges_%d_%d" % [key.x, key.y]
		add_child(holder)
		if str(key) == "set":
			_set_nodes.append(holder)
		var g: Dictionary = groups[key]
		for mat: String in g:
			var xfs: Array = g[mat]
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.mesh = unit
			mm.instance_count = xfs.size()
			for i in xfs.size():
				mm.set_instance_transform(i, xfs[i])
			var mi := MultiMeshInstance3D.new()
			mi.name = mat
			mi.multimesh = mm
			if not mat_cache.has(mat):
				mat_cache[mat] = _material(MAT_COLORS.get(mat, Color(0.5, 0.5, 0.5)))
			mi.material_override = mat_cache[mat]
			if str(key) != "set":
				mi.visibility_range_end = DRAW_M
			holder.add_child(mi)
	for key: Variant in shapes:
		var body := StaticBody3D.new()
		body.name = "EdgesBody_set" if str(key) == "set" else "EdgesBody_%d_%d" % [key.x, key.y]
		for s: Array in shapes[key]:
			var shape := BoxShape3D.new()
			shape.size = s[1]
			var owner_id := body.create_shape_owner(body)
			body.shape_owner_add_shape(owner_id, shape)
			body.shape_owner_set_transform(owner_id, s[0])
			colliders += 1
		add_child(body)
		if str(key) == "set":
			_set_body = body


func _build_strips(mats: Array, list: Array) -> void:
	var per := {}
	for s: Variant in list:
		var st: Dictionary = s
		var pts: Array = st.get("pts", [])
		var n := pts.size() / 3
		if n < 2:
			continue
		var mat := str(mats[int(st.mat)]) if int(st.mat) < mats.size() else "backdrop"
		var key := "%s|%s" % [mat, _cell_key(float(pts[0]), float(pts[2]))]
		if not per.has(key):
			per[key] = {"mat": mat, "v": PackedVector3Array()}
		var v: PackedVector3Array = per[key].v
		var hw := float(st.w) * 0.5
		# a strip that tapers (a closed arm's mouth starting on the built road's own edges) gives its width per point
		var ws: Array = st.get("ws", [])
		# one ribbon: each point's two edge vertices are shared by the segments either side (a mitre, capped at
		# twice the half width in a sharp bend), so the edges run on without notches
		var c: Array[Vector3] = []
		for i in n:
			c.append(Vector3(float(pts[i * 3]), float(pts[i * 3 + 1]), float(pts[i * 3 + 2])))
		var left: Array[Vector3] = []
		var right: Array[Vector3] = []
		for i in n:
			var d0 := c[i] - c[maxi(0, i - 1)]
			var d1 := c[mini(n - 1, i + 1)] - c[i]
			d0.y = 0.0
			d1.y = 0.0
			var t := (d0.normalized() + d1.normalized())
			if t.length() < 0.01:
				t = d1 if d1.length() > 0.01 else d0
			t = t.normalized()
			var nrm := Vector3(-t.z, 0.0, t.x)
			var h := float(ws[i]) * 0.5 if ws.size() == n else hw
			var k := h
			if i > 0 and i < n - 1 and d1.length() > 0.01:
				k = minf(h * 2.0, h / maxf(0.5, nrm.dot(Vector3(-d1.normalized().z, 0.0, d1.normalized().x))))
			left.append(c[i] - nrm * k)
			right.append(c[i] + nrm * k)
		for i in n - 1:
			v.append_array([left[i], left[i + 1], right[i], right[i], left[i + 1], right[i + 1]])
		per[key].v = v
		strips += 1
	for key: String in per:
		var v: PackedVector3Array = per[key].v
		if v.is_empty():
			continue
		var arr := []
		arr.resize(Mesh.ARRAY_MAX)
		arr[Mesh.ARRAY_VERTEX] = v
		var nrm := PackedVector3Array()
		nrm.resize(v.size())
		nrm.fill(Vector3.UP)
		arr[Mesh.ARRAY_NORMAL] = nrm
		var mesh := ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		var mi := MeshInstance3D.new()
		mi.name = "Strips_" + key.replace("|", "_").replace("(", "").replace(")", "").replace(", ", "_")
		mi.mesh = mesh
		var m := _material(STRIP_COLORS.get(per[key].mat, Color(0.5, 0.5, 0.5)))
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
		mi.material_override = m
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.visibility_range_end = DRAW_M
		add_child(mi)


func _build_labels(list: Array) -> void:
	for l: Variant in list:
		var d: Dictionary = l
		var lb := Label3D.new()
		lb.text = str(d.text)
		lb.position = Vector3(float(d.x), float(d.y), float(d.z))
		lb.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		lb.pixel_size = 0.012
		lb.font_size = 72
		lb.outline_size = 14
		lb.modulate = Color(0.97, 0.97, 0.95)
		lb.outline_modulate = Color(0.1, 0.1, 0.1)
		lb.visibility_range_end = LABEL_DRAW_M
		var site := int(d.get("site", -1))
		var kind := str((sites[site] as Dictionary).get("kind", "")) if site >= 0 and site < sites.size() else ""
		lb.name = "Label_%s" % (str((sites[site] as Dictionary).id) if kind != "" else str(labels))
		if kind == "gate":
			lb.font_size = 48
		add_child(lb)
		labels += 1


## F9 in a debug run (--debug) opens or shuts every mission set: the debug key of GREY_TEST_BRIEF section 4.
func _unhandled_key_input(e: InputEvent) -> void:
	var ga: Node = get_node_or_null("/root/GameArgs")
	if ga == null or not bool(ga.get("debug")):
		return
	if e is InputEventKey and (e as InputEventKey).pressed and not (e as InputEventKey).echo and (e as InputEventKey).physical_keycode == KEY_F9:
		open_sets(not sets_open)
		print("grey edges: mission sets %s" % ("open" if sets_open else "shut"))


## Opens (true) or shuts (false) every mission set at once.
func open_sets(open: bool) -> void:
	sets_open = open
	for n: Node3D in _set_nodes:
		n.visible = not open
	if _set_body != null:
		_set_body.collision_layer = 0 if open else 1


func info() -> Dictionary:
	var kinds := {}
	for s: Variant in sites:
		var k := str((s as Dictionary).kind)
		kinds[k] = int(kinds.get(k, 0)) + 1
	return {"file": file, "bakeHash": bake_hash, "error": error, "boxes": boxes, "colliders": colliders, "strips": strips, "labels": labels, "sites": kinds, "setsOpen": sets_open}


## Sites of one kind (or all), nearest `near` first when given: [{id, kind, name, barrier, x, y, z, dir, w, set, stops, at, distM}].
func find(kind: String, near: Variant, limit: int) -> Array:
	var out := []
	for s: Variant in sites:
		var d: Dictionary = (s as Dictionary).duplicate()
		if kind != "" and str(d.kind) != kind:
			continue
		if near is Array and (near as Array).size() >= 2:
			d["distM"] = Vector2(float(d.x) - float(near[0]), float(d.z) - float(near[1])).length()
		out.append(d)
	if near is Array:
		out.sort_custom(func(p: Dictionary, q: Dictionary) -> bool: return float(p.distM) < float(q.distM))
	return out.slice(0, limit) if limit > 0 else out

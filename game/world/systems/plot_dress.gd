## Streamed system: the plot edges and lived-in ground of a tile (P2-038). From the tile's file of the folder's plots
## (plots/<id>.json, written by tools/plots/build.mjs after the bake): compound walls with grille tops and gates,
## sandstone walls, railings, hedges, chain bollards, construction hoardings, guard huts, car park booths, stand boards,
## barricaded works, site props and petrol pumps (one mesh, the stand-in kit's materials so the look restyles them,
## plus the see-through fence panels on fence.gdshader); the parked cars, taxis, vans, autos, e-rickshaws, scooters and
## motorbikes (one merged mesh: each vehicle is a prebuilt part moved into place by one native call, no per-vertex
## script work); the car park lines (paint.gdshader). Built on a worker thread, attached in one step. The ground under
## them is drawn by ground_cover.gdshader on the tiles' own ground (`ground_materials`, set up by world_stream.gd).
## Budget: inside the city's GPU line (perf_budgets.json world.gpuMs); walls and vehicles to FAR_M, paint and the small
## props to NEAR_M (visibility ranges), vehicles and walls cast shadows, paint does not.
extends RefCounted

const PlotKit := preload("res://world/plots/plot_kit.gd")
const Kit := preload("res://scenes/standin/kit.gd")
const Geo := preload("res://scenes/standin/geo.gd")
const PAINT_SHADER := preload("res://world/plots/paint.gdshader")
const FENCE_SHADER := preload("res://world/plots/fence.gdshader")
const GROUND_SHADER := preload("res://world/plots/ground_cover.gdshader")
const STYLE_B := preload("res://render/styles/stylised_b.gd")
const NOISE := "res://world/kits/textures/kit_noise.png"
## Visibility ranges (m): walls, pumps and vehicles; car park paint and the small props.
const FAR_M := 300.0
const NEAR_M := 150.0
const VEHICLE_M := 230.0
## The small props drawn only near (NEAR_M).
const SMALL := ["barricade", "work_sign", "stand_sign", "pipes", "rebar", "cement_bags", "bricks", "trench", "pit", "earth_heap", "sand_heap", "mixer", "bins", "generator"]
## Tile materials the ground shader draws (ground_cover.gdshader `surface`).
const GROUND_SURFACES := {"ground": 0, "forecourt": 1, "pad": 1, "walkway": 2}

var id := "plot_dress"
var lane := "mesh"
var exclusive := true
var per_frame := 0
var budget_ms := 0.3
var root: Node3D
## The folder's plots.json (its `tiles`: id -> item count) and the folder.
var tiles := {}
var folder := ""
var materials := {}
## Parked vehicle parts: kind -> [variant -> {material key -> [verts, normals, colours]}] (non-indexed triangles).
var protos := {}
var live := 0
var triangles := 0
var vehicles := 0
var walls := 0
var nodes := 0


func _init(parent: Node3D, dir: String, data: Dictionary, ground := {}) -> void:
	root = parent
	folder = dir
	tiles = data.get("tiles", {})
	materials = Kit.materials()
	# the raised footpath strips are paved like a footway (ground_cover.gdshader surface 2), or plain kerb stone
	materials["slab_top"] = ground.get("walkway", materials["road"])
	var noise: Texture2D = load(NOISE)
	for k: String in PlotKit.FENCES:
		var m := ShaderMaterial.new()
		m.shader = FENCE_SHADER
		m.set_shader_parameter("kind", PlotKit.FENCES[k])
		m.set_shader_parameter("noise_tex", noise)
		materials[k] = m
	var paint := ShaderMaterial.new()
	paint.shader = PAINT_SHADER
	paint.set_shader_parameter("noise_tex", noise)
	materials["paint_lines"] = paint
	PlotKit.warm()
	for kind: String in PlotKit.VEHICLES:
		var list := []
		for v in int(PlotKit.VEHICLES[kind]):
			var s := Geo.Sink.new()
			PlotKit.vehicle(s, kind, v)
			list.append(_flat(s))
		protos[kind] = list


## The ground materials of a folder with plots (ground, forecourt, pad, walkway -> ground_cover.gdshader), or {} when it
## has no cover image (the flat stand-ins stay). Main thread.
static func ground_materials(dir: String, data: Dictionary) -> Dictionary:
	var cover: Dictionary = data.get("cover", {})
	var file := dir + str(cover.get("file", ""))
	if cover.is_empty() or not FileAccess.file_exists(file):
		return {}
	var w := int(cover.w)
	var h := int(cover.h)
	var bytes := FileAccess.get_file_as_bytes(file)
	if bytes.size() != w * h * 4:
		push_warning("plots: %s holds %d bytes, not %d x %d x 4; the ground keeps its stand-in colour" % [file, bytes.size(), w, h])
		return {}
	var tex := ImageTexture.create_from_image(Image.create_from_data(w, h, false, Image.FORMAT_RGBA8, bytes))
	var wear := PackedFloat32Array()
	wear.resize(16)
	wear.fill(0.5)
	var table: Dictionary = cover.get("wear", {})
	for k: String in table:
		if int(k) >= 0 and int(k) < 16:
			wear[int(k)] = float(table[k])
	var noise: Texture2D = load(NOISE)
	var out := {}
	for name: String in GROUND_SURFACES:
		var m := ShaderMaterial.new()
		m.shader = GROUND_SHADER
		m.set_shader_parameter("cover_code", tex)
		m.set_shader_parameter("cover_field", tex)
		m.set_shader_parameter("cover_rect", Vector4(float(cover.x0), float(cover.z0), w * float(cover.res), h * float(cover.res)))
		m.set_shader_parameter("tiles", STYLE_B._tile_array())
		m.set_shader_parameter("noise_tex", noise)
		m.set_shader_parameter("wear_by_code", wear)
		m.set_shader_parameter("surface", GROUND_SURFACES[name])
		out[name] = m
	return out


## A sink's batches as non-indexed triangles per material key: [verts, normals, colours].
static func _flat(s: Geo.Sink) -> Dictionary:
	var out := {}
	for k: String in s.batches:
		var b = s.batches[k]
		var n: int = b.idx.size()
		if n == 0:
			continue
		var v := PackedVector3Array()
		var nr := PackedVector3Array()
		var c := PackedColorArray()
		v.resize(n)
		nr.resize(n)
		c.resize(n)
		for i in n:
			var j: int = b.idx[i]
			v[i] = b.verts[j]
			nr[i] = b.norms[j]
			c[i] = b.cols[j]
		out[k] = [v, nr, c]
	return out


func prepare(tile: Dictionary) -> Variant:
	var tid := "%d_%d" % [tile.key.x, tile.key.y]
	var part := {"meshes": [], "triangles": 0, "vehicles": 0, "walls": 0, "nodes": []}
	if not tiles.has(tid):
		return part
	var path := folder + "plots/%s.json" % tid
	if not FileAccess.file_exists(path):
		return part
	var rec: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if typeof(rec) != TYPE_DICTIONARY:
		return part
	var far := Geo.Sink.new()
	var near := Geo.Sink.new()
	var q_far := {}
	var q_near := {}
	var veh := {}
	for w: Array in rec.get("w", []):
		var flat: Array = w[1]
		var pts := PackedVector3Array()
		for k in range(0, flat.size() - 2, 3):
			pts.append(Vector3(float(flat[k]), float(flat[k + 1]), float(flat[k + 2])))
		if pts.size() < 2:
			continue
		# the finish draw the generator gave the whole street side (one style per street), else one from the place
		var v := float(w[2]) if w.size() > 2 else fposmod(sin(pts[0].x * 12.9898 + pts[0].z * 78.233) * 43758.5453, 1.0)
		PlotKit.wall(far, q_far, str(w[0]), pts, v)
		part.walls += 1
	for p: Array in rec.get("p", []):
		var k := str(p[0])
		var xf := Transform3D(Basis(Vector3.UP, float(p[4])), Vector3(float(p[1]), float(p[2]), float(p[3])))
		var v := float(p[5])
		if protos.has(k):
			var list: Array = protos[k]
			_merge(veh, list[clampi(int(v * list.size()), 0, list.size() - 1)], xf)
			part.vehicles += 1
		else:
			var s: Geo.Sink = near if k in SMALL else far
			s.push(xf)
			PlotKit.prop(s, q_near if k in SMALL else q_far, k, v)
			s.pop()
	var paint := PlotKit.Quads.new()
	for l: Array in rec.get("l", []):
		var a := Vector3(float(l[0]), float(l[1]) + 0.012, float(l[2]))
		var b := Vector3(float(l[3]), float(l[4]) + 0.012, float(l[5]))
		var d := Vector3(b.x - a.x, 0, b.z - a.z)
		var len := d.length()
		if len < 0.1:
			continue
		var side := Vector3(-d.z, 0, d.x) / len * 0.05
		var col := Color("#f2f0e8") if int(l[6]) == 0 else Color("#e8c23a")
		# wound so the face looks up (Quads.quad: counter-clockwise seen from the normal's side)
		paint.quad(a + side, b + side, b - side, a - side, Vector2(0, 0), Vector2(len, 0), Vector2(len, 1), Vector2(0, 1), col)
	_add(part, _mesh(far, q_far), _tris(far, q_far), "static", FAR_M, true)
	_add(part, _mesh(near, q_near), _tris(near, q_near), "small", NEAR_M, true)
	var vt := 0
	for k: String in veh:
		vt += (veh[k][0] as PackedVector3Array).size() / 3
	_add(part, _veh_mesh(veh), vt, "vehicles", VEHICLE_M, true)
	if not paint.empty():
		var pm := ArrayMesh.new()
		pm.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, paint.arrays())
		pm.surface_set_material(0, materials["paint_lines"])
		_add(part, pm, paint.i.size() / 3, "paint", NEAR_M, false)
	return part


## Appends one vehicle part moved by xf to the merged arrays (native transforms of whole arrays).
static func _merge(out: Dictionary, proto: Dictionary, xf: Transform3D) -> void:
	var rot := Transform3D(xf.basis, Vector3.ZERO)
	for k: String in proto:
		var a: Array = proto[k]
		if not out.has(k):
			out[k] = [PackedVector3Array(), PackedVector3Array(), PackedColorArray()]
		var o: Array = out[k]
		# packed arrays are copy on write: take each out of the list first, so the append grows the only copy
		var v: PackedVector3Array = o[0]
		var n: PackedVector3Array = o[1]
		var c: PackedColorArray = o[2]
		o[0] = null
		o[1] = null
		o[2] = null
		v.append_array(xf * (a[0] as PackedVector3Array))
		n.append_array(rot * (a[1] as PackedVector3Array))
		c.append_array(a[2] as PackedColorArray)
		o[0] = v
		o[1] = n
		o[2] = c


func _veh_mesh(veh: Dictionary) -> ArrayMesh:
	if veh.is_empty():
		return null
	var mesh := ArrayMesh.new()
	var keys := veh.keys()
	keys.sort()
	for k: String in keys:
		if (veh[k][0] as PackedVector3Array).is_empty():
			continue
		var arrs := []
		arrs.resize(Mesh.ARRAY_MAX)
		arrs[Mesh.ARRAY_VERTEX] = veh[k][0]
		arrs[Mesh.ARRAY_NORMAL] = veh[k][1]
		arrs[Mesh.ARRAY_COLOR] = veh[k][2]
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrs)
		mesh.surface_set_material(mesh.get_surface_count() - 1, materials.get(k, materials["matte"]))
	return mesh if mesh.get_surface_count() > 0 else null


func _mesh(s: Geo.Sink, q: Dictionary) -> ArrayMesh:
	if s.vertex_count() == 0 and q.is_empty():
		return null
	var mesh := s.to_mesh(materials)
	for k: String in q:
		var quads: PlotKit.Quads = q[k]
		if quads.empty():
			continue
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, quads.arrays())
		mesh.surface_set_material(mesh.get_surface_count() - 1, materials[k])
	return mesh if mesh.get_surface_count() > 0 else null


static func _add(part: Dictionary, mesh: ArrayMesh, tris: int, level: String, range_m: float, shadow: bool) -> void:
	if mesh == null:
		return
	part.meshes.append({"mesh": mesh, "level": level, "range": range_m, "shadow": shadow})
	part.triangles += tris


## Triangles of a sink and its quads.
static func _tris(s: Geo.Sink, q: Dictionary) -> int:
	var n := 0
	for k: String in s.batches:
		n += s.batches[k].idx.size() / 3
	for k: String in q:
		n += (q[k] as PlotKit.Quads).i.size() / 3
	return n


## One mesh node a step (walls and props, the small props, the vehicles, the paint), so a dense tile spreads its
## nodes over a few frames instead of adding them all in one (verifier 2026-11-15: hitches on the CP radial path).
func attach(tile: Dictionary, part: Variant) -> bool:
	var at := int(part.get("next", 0))
	if at < part.meshes.size():
		var m: Dictionary = part.meshes[at]
		var mi := MeshInstance3D.new()
		mi.name = "Plots_%s_%d_%d" % [m.level, tile.key.x, tile.key.y]
		mi.mesh = m.mesh
		mi.position = tile.origin
		if m.level != "paint":
			mi.set_meta("wear", 0.25)
		mi.visibility_range_end = float(m.range)
		mi.visibility_range_end_margin = float(m.range) * 0.1
		# vehicles switch whole with their shadow (a dithered fade can leave a shadow without its car); the rest fades
		mi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED if m.level == "vehicles" else GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF
		if not m.shadow:
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(mi)
		part.nodes.append(mi)
		part["next"] = at + 1
		if at + 1 < part.meshes.size():
			return false
	live += 1
	triangles += int(part.triangles)
	vehicles += int(part.vehicles)
	walls += int(part.walls)
	nodes += part.nodes.size()
	part["on"] = true
	return true


func dispose(_tile: Dictionary, part: Variant) -> bool:
	if part.get("on", false):
		part["on"] = false
		live -= 1
		triangles -= int(part.triangles)
		vehicles -= int(part.vehicles)
		walls -= int(part.walls)
		nodes -= part.nodes.size()
	for n: Node in part.nodes:
		if is_instance_valid(n):
			if n.is_inside_tree():
				n.free()
			else:
				n.queue_free()
	part.nodes.clear()
	part.meshes = []
	return true


func info() -> Dictionary:
	return {"tiles": live, "triangles": triangles, "vehicles": vehicles, "walls": walls, "nodes": nodes}

## Streamed system: the plot edges and lived-in ground of a tile (P2-038), from plots/<id>.json (tools/plots/build.mjs):
## compound walls with grille tops and gates, sandstone walls, railings, hedges, bollards, hoardings, guard huts, booths,
## stand boards, works, site props and petrol pumps (one mesh, stand-in kit materials, fence panels on fence.gdshader);
## the parked vehicles (stand-in kinds as one merged mesh of prebuilt parts moved by one native call each), each with a
## box in one static body a tile (traffic_solid.gd, P2-292: the player hits them); the car park lines (paint.gdshader);
## the Chowk's raised walk solid (plot_walk_kit.gd, P2-310). Built on a worker thread, attached in steps; ground: ground_cover.gdshader.
## Parked models (P2-096): a kind with delivered models (vehicle_set.json `parked`) is drawn from them, picked per spot,
## as MultiMeshes per tile and model in bands by camera distance (`tick`): close LOD0, near LOD1 (3k), mid LOD2 (900),
## far proxy (200); taxis, e-rickshaws and scrap cars keep the stand-in parts. Budget: the city's GPU line (world.gpuMs),
## the golden street's vehicles line (0.4 ms); walls and vehicles to FAR_M, paint and small props to NEAR_M.
extends RefCounted

const Lib := preload("res://render/materials/material_library.gd")
const SurfaceSets := preload("res://render/materials/surface_sets.gd")
const PlotKit := preload("res://world/plots/plot_kit.gd")
const Static := preload("res://world/plots/plot_dress_static.gd")
const Kit := preload("res://scenes/standin/kit.gd")
const Geo := preload("res://scenes/standin/geo.gd")
const Finish := preload("res://world/kits/mesh_finish.gd")
const VehicleSet := preload("res://vehicles/vehicle_set.gd")
const VehicleModels := preload("res://vehicles/vehicle_models.gd")
const Buildings := preload("res://world/systems/buildings.gd")
const Traffic := preload("res://ai/traffic.gd")
const Solid := preload("res://ai/traffic_solid.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")
const ContactShadow := preload("res://vehicles/platform/contact_shadow.gd")
const TileCasters := preload("res://world/systems/tile_casters.gd")
## (P2-775) Parked autos with their driver in the seat (a stand rank: most wait in it): one auto in each run of
## AUTO_EMPTY_EVERY of a tile stands empty (the driver at the tea stall), which one by the tile's seed.
const AUTO_EMPTY_EVERY := 4
## Parked model bands (P2-096): the parked mesh to NEAR_BAND_M, LOD2 to MID_BAND_M, the far proxy beyond; HYST_M of
## hysteresis; rebanded when the camera has moved REBAND_M (a tile a frame). Shadows (P2-292): a band casts none, a
## shadow-only MultiMesh of the next lower level with its rows does (close: LOD1, near: LOD2, mid: far proxy; far none).
const BAND_MESH := ["close", "near", "mid", "far", "near", "mid", "far"]
const BAND_SHADOW := [0, 0, 0, 0, 3, 3, 3]
const CLOSE_BAND_M := 12.0
const NEAR_BAND_M := 35.0
const MID_BAND_M := 90.0
const HYST_M := 3.0
const REBAND_M := 3.0
const ROW := 16  # MultiMesh row floats: a 3 x 4 transform and the custom data (paint rgb, +-(1 + wear))
## Parked models at their real size (P2-096): a spot takes the first of FIT_TRIES picks whose footprint (width x MIRROR_W,
## length) clears the vehicles there by FIT_GAP_M (may touch within 5 cm); stand-ins keep STANDIN_DIMS, first come.
const FIT_TRIES := 4
const FIT_GAP_M := 0.05
const FIT_CELL_M := 8.0
const MIRROR_W := 0.9
const STANDIN_DIMS := {"hatch": [1.74, 4.2], "sedan": [1.74, 4.6], "suv": [1.74, 4.2], "taxi": [1.74, 4.6],
	"van": [1.5, 3.75], "auto": [1.3, 2.6], "erick": [1.0, 2.7], "scooter": [0.45, 1.5], "moto": [0.55, 2.0], "scrap": [1.74, 4.2], "cycle_rick": [1.0, 2.36], "police_van": [1.76, 4.36]}
const PAINT_SHADER := preload("res://world/plots/paint.gdshader")
const FENCE_SHADER := preload("res://world/plots/fence.gdshader")
const GROUND_SHADER := preload("res://world/plots/ground_cover.gdshader")
const STYLE_B := preload("res://render/styles/stylised_b.gd")
const RoadLook := preload("res://render/road_look.gd")
const GroundClass := preload("res://world/plots/ground_class.gd")
const Riders := preload("res://ai/traffic_riders.gd")
const NOISE := "res://world/kits/textures/kit_noise.png"
## Visibility ranges (m): walls, pumps and vehicles; car park paint and the small props (SMALL, drawn only to NEAR_M).
const FAR_M := 300.0
const NEAR_M := 150.0
const VEHICLE_M := 230.0
const SMALL := Static.SMALL
## Tile materials the ground shader draws (ground_cover.gdshader `surface`; `chowk`: paved wall to wall, P2-159).
const GROUND_SURFACES := {"ground": 0, "forecourt": 1, "pad": 1, "walkway": 2, "chowk": 3}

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
## (P2-775) The parked auto's driver: [the delivered model's pose, the stand-in's], 3 variants each, as protos.
var drivers := [[], []]
## (P2-308) The parked autos' drivers are crowd riders (traffic_riders.gd) where the street has people.
var crowd_drivers := false
## Parked kinds come from delivered vehicle models (P2-096); false under --vehicle-models=off (the stand-in A/B).
var models_on := true
var casters := true  ## (P2-1190) Plots_static casts no sun shadow, a shadow-only Plots_casters mesh does (tile_casters.gd)
var live := 0
var triangles := 0
var vehicles := 0
var walls := 0
var nodes := 0
## Parked vehicles drawn from delivered models (live tiles) and the parts with model groups ({tile key: part}).
var model_vehicles := 0
## Parked spots left empty because no model fitted at its real size (live tiles).
var parked_skipped := 0
var _banded := {}
var _parked := {}  # the parked vehicles drawn per live tile, {tile key: [[kind, world x, world z, driver]]} (parked_near())
var _band_queue: Array = []
var _band_from := Vector3(INF, INF, INF)
var _band_count := [0, 0, 0, 0]
var _band_passes := 0


func _init(parent: Node3D, dir: String, data: Dictionary, ground := {}) -> void:
	root = parent
	folder = dir
	tiles = data.get("tiles", {})
	materials = Kit.materials()
	# boundary walls, posts and iron draw as library surfaces tinted by their vertex colour (P2-083; `render`: P2-298)
	Lib.tag_plots(materials)
	# raised strips are paved like a footway (ground_cover surface 2), the Chowk's walk like the Chowk (3, P2-310)
	materials["slab_top"] = ground.get("walkway", materials["road"])
	materials["slab_chowk"] = ground.get("chowk", materials["slab_top"])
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
	models_on = not ("--vehicle-models=off" in OS.get_cmdline_user_args())
	crowd_drivers = Riders.wanted(OS.get_cmdline_user_args())
	# the parked models load here on the main thread, never first on a tile worker (P2-216: that hung the boot)
	if models_on:
		VehicleSet.warm("parked")
	for kind: String in PlotKit.VEHICLES:
		var list := []
		for v in int(PlotKit.VEHICLES[kind]):
			var s := Geo.Sink.new()
			PlotKit.vehicle(s, kind, v)
			list.append(_flat(s))
		protos[kind] = list
	for standin in 2:
		for v in 3:
			var s := Geo.Sink.new()
			Bodies.auto_driver(s, v, standin == 1)
			(drivers[standin] as Array).append(_flat(s))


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
	# outside the cover image the footway draws its zone's plain paver (P2-469, game/data/road_style.bin)
	var pave: Array = RoadLook.footway_grid()
	# outside it the open ground takes its district zone's ground class (P2-471, game/data/ground_class.bin)
	GroundClass.cover_rect = Vector4(float(cover.x0), float(cover.z0), w * float(cover.res), h * float(cover.res))
	var out := {}
	for name: String in GROUND_SURFACES:
		var m := ShaderMaterial.new()
		m.shader = GROUND_SHADER
		# (P2-745) --surfaces=sets: the footway pavers and the Chowk sandstone read the scanned ground sets (every surface:
		# the Chowk's cover reaches the open ground too; off: nothing)
		SurfaceSets.ground_material(m, true)
		m.set_shader_parameter("cover_code", tex)
		m.set_shader_parameter("cover_field", tex)
		m.set_shader_parameter("cover_rect", Vector4(float(cover.x0), float(cover.z0), w * float(cover.res), h * float(cover.res)))
		m.set_shader_parameter("tiles", STYLE_B._tile_array())
		m.set_shader_parameter("noise_tex", noise)
		m.set_shader_parameter("wear_by_code", wear)
		m.set_shader_parameter("surface", GROUND_SURFACES[name])
		if not pave.is_empty():
			m.set_shader_parameter("pave_tex", pave[0])
			m.set_shader_parameter("pave_rect", pave[1])
			m.set_shader_parameter("has_pave", true)
		GroundClass.apply(m)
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
	var part := {"meshes": [], "triangles": 0, "vehicles": 0, "walls": 0, "nodes": [], "models": 0, "groups": {}, "skipped": 0, "parked": [], "solid": [], "walk": []}
	if not tiles.has(tid):
		return part
	# (P2-518) the walls, props and paint from the baked store (plot_dress_static.gd), the parked vehicles live
	var st := Static.of(folder, tid)
	if st.is_empty():
		return part
	var veh := {}
	var groups: Dictionary = part.groups
	# parked footprints put down so far in this tile (grid cells of FIT_CELL_M -> [footprint])
	var occupied := {}
	var kit := Buildings.kit_of_tile(tile.key)
	part.walls = int(st.walls)
	var autos := 0
	part.walk = (st.walk as Array).duplicate()
	for p: Array in st.vehicles:
		var k := str(p[0])
		var xf := Transform3D(Basis(Vector3.UP, float(p[4])), Vector3(float(p[1]), float(p[2]), float(p[3])))
		var v := float(p[5])
		if not protos.has(k):
			continue
		if models_on and VehicleSet.has_parked(k):
			# a delivered model at its own size (never scaled to the slot): the first of a few picks for this spot
			# whose real footprint is clear of the vehicles already put down; none fits: the slot stays empty
			var seed := hash([k, roundi(xf.origin.x * 10.0), roundi(xf.origin.z * 10.0), tid])
			var fitted := false
			for attempt in FIT_TRIES:
				var pk := VehicleSet.parked_pick(k, seed + attempt * 7919, kit)
				if pk.is_empty():
					break
				var dims: Array = ((pk.model as Dictionary).get("meta", {}) as Dictionary).get("dims", [])
				var fp := _footprint(xf, dims, k)
				if _clear(occupied, fp):
					(part.solid as Array).append(Solid.parked_box(xf, _occupy(occupied, fp), dims, k))
					_add_parked(groups, pk, xf)
					var dm := _driver(veh, k, tid, autos, xf, false)
					autos += 1 if k == "auto" else 0
					(part.parked as Array).append([k, tile.origin.x + xf.origin.x, tile.origin.z + xf.origin.z, dm, str(pk.id), float(p[4]), tile.origin.y + xf.origin.y])
					part.vehicles += 1
					part.models += 1
					fitted = true
					break
			if not fitted:
				part.skipped += 1
			continue
		(part.solid as Array).append(Solid.parked_box(xf, _occupy(occupied, _footprint(xf, [], k)), [], k))
		var list: Array = protos[k]
		_merge(veh, list[clampi(int(v * list.size()), 0, list.size() - 1)], xf)
		var ds := _driver(veh, k, tid, autos, xf, true)
		autos += 1 if k == "auto" else 0
		(part.parked as Array).append([k, tile.origin.x + xf.origin.x, tile.origin.z + xf.origin.z, ds, "", float(p[4]), tile.origin.y + xf.origin.y])
		part.vehicles += 1
	_add(part, Static.mesh_of(st.far, materials), int(st.farTris), "static", FAR_M, not casters)
	TileCasters.plot_entry(part.meshes, st.far if casters else [], materials, FAR_M)
	_add(part, Static.mesh_of(st.near, materials), int(st.nearTris), "small", NEAR_M, true)
	var vt := 0
	for k: String in veh:
		vt += (veh[k][0] as PackedVector3Array).size() / 3
	_add(part, _veh_mesh(veh), vt, "vehicles", VEHICLE_M, true)
	if not (st.paint as Array).is_empty():
		_add(part, Static.mesh_of([["paint_lines", st.paint]], materials), int(st.paintTris), "paint", NEAR_M, false)
	return part


## (P2-775) The driver of the n-th parked auto of tile `tid` into the merged vehicle arrays, unless it is the one of its
## run of AUTO_EMPTY_EVERY that stands empty (picked by the tile's seed); the delivered model's pose or the stand-in's
## (a variant by the seed). True when one sits.
func _driver(veh: Dictionary, kind: String, tid: String, n: int, xf: Transform3D, standin: bool) -> bool:
	if kind != "auto":
		return false
	@warning_ignore("integer_division")
	var run := n / AUTO_EMPTY_EVERY
	if n % AUTO_EMPTY_EVERY == absi(hash([tid, run, "empty"])) % AUTO_EMPTY_EVERY:
		return false
	# (P2-308) where the street has people a crowd driver sits in it (traffic_riders.gd, from parked_near)
	if crowd_drivers:
		return true
	var list: Array = drivers[1 if standin else 0]
	_merge(veh, list[absi(hash([tid, n, "driver"])) % list.size()], xf)
	return true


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


## The footprint of a parked vehicle at xf: its real size (meta.dims [w, h, l]; the width without the mirrors, which
## pass over a neighbour's), or the stand-in's size by kind.
static func _footprint(xf: Transform3D, dims: Array, kind: String) -> Dictionary:
	var f := -xf.basis.z
	f.y = 0.0
	f = f.normalized() if f.length_squared() > 1e-6 else Vector3.FORWARD
	var wl: Array = [float(dims[0]) * MIRROR_W, float(dims[2])] if dims.size() >= 3 else STANDIN_DIMS.get(kind, [1.74, 4.2])
	return {"p": xf.origin, "f": f, "l": Vector3(f.z, 0.0, -f.x), "hw": float(wl[0]) * 0.5, "hl": float(wl[1]) * 0.5}


static func _cell(p: Vector3) -> Vector2i:
	return Vector2i(floori(p.x / FIT_CELL_M), floori(p.z / FIT_CELL_M))


## True when the footprint overlaps no footprint already put down (a FIT_GAP_M allowance: bodies may nearly touch).
static func _clear(occupied: Dictionary, fp: Dictionary) -> bool:
	var c := _cell(fp.p)
	for dx in [-1, 0, 1]:
		for dz in [-1, 0, 1]:
			for o: Dictionary in occupied.get(c + Vector2i(dx, dz), []):
				if absf((o.p as Vector3).y - (fp.p as Vector3).y) < 2.0 and Traffic._box_overlap(fp, o, FIT_GAP_M) > 0.0:
					return false
	return true


static func _occupy(occupied: Dictionary, fp: Dictionary) -> Dictionary:
	var c := _cell(fp.p)
	if not occupied.has(c):
		occupied[c] = []
	(occupied[c] as Array).append(fp)
	return fp


## One parked model vehicle into its model's group: the MultiMesh row (tile-local transform, custom paint and wear).
static func _add_parked(groups: Dictionary, pk: Dictionary, xf: Transform3D) -> void:
	var id: String = pk.id
	if not groups.has(id):
		groups[id] = {"model": pk.model, "rows": PackedFloat32Array(), "pos": PackedVector3Array()}
	var g: Dictionary = groups[id]
	var rows: PackedFloat32Array = g.rows
	g.rows = PackedFloat32Array()
	var b := xf.basis
	var o := xf.origin
	# the shader reads custom data as it is: linear (a source_color uniform is converted, INSTANCE_CUSTOM is not)
	var paint: Color = (pk.paint as Color).srgb_to_linear()
	paint.a = (pk.paint as Color).a
	var w := 1.0 + float(pk.wear)
	rows.append_array([b.x.x, b.y.x, b.z.x, o.x, b.x.y, b.y.y, b.z.y, o.y, b.x.z, b.y.z, b.z.z, o.z,
		paint.r, paint.g, paint.b, w if paint.a > 0.0 else -w])
	g.rows = rows
	# packed arrays are values: take it out, append, put it back
	var pos: PackedVector3Array = g.pos
	g.pos = PackedVector3Array()
	pos.append(o)
	g.pos = pos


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


static func _add(part: Dictionary, mesh: ArrayMesh, tris: int, level: String, range_m: float, shadow: bool) -> void:
	if mesh == null:
		return
	part.meshes.append({"mesh": mesh, "level": level, "range": range_m, "shadow": shadow})
	part.triangles += tris


## One mesh node a step (walls and props, the small props, the vehicles, the paint), so a dense tile spreads its
## nodes over a few frames instead of adding them all in one (verifier 2026-11-15: hitches on the CP radial path).
func attach(tile: Dictionary, part: Variant) -> bool:
	_parked[tile.key] = part.get("parked", [])
	if not (part.groups as Dictionary).is_empty() and not part.has("mm"):
		_attach_parked(tile, part)
		return false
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
		TileCasters.cast_of(mi, m)
		root.add_child(mi)
		part.nodes.append(mi)
		part["next"] = at + 1
		if at + 1 < part.meshes.size():
			return false
	live += 1
	triangles += int(part.triangles)
	vehicles += int(part.vehicles)
	model_vehicles += int(part.models)
	parked_skipped += int(part.get("skipped", 0))
	walls += int(part.walls)
	nodes += part.nodes.size()
	# the parked vehicles are solid: one static body with a box each (traffic_solid.gd, P2-292)
	part["body"] = Solid.parked_body(root.get_world_3d().space if root.is_inside_tree() else RID(), part.solid, tile.origin)
	part["walk_body"] = PlotKit.Walk.body(root.get_world_3d().space if root.is_inside_tree() else RID(), part.get("walk", []), tile.origin)
	part["on"] = true
	return true


func dispose(_tile: Dictionary, part: Variant) -> bool:
	if part.get("on", false):
		part["on"] = false
		live -= 1
		triangles -= int(part.triangles)
		vehicles -= int(part.vehicles)
		model_vehicles -= int(part.models)
		parked_skipped -= int(part.get("skipped", 0))
		walls -= int(part.walls)
		nodes -= part.nodes.size()
	for n: Node in part.nodes:
		if is_instance_valid(n):
			if n.is_inside_tree():
				n.free()
			else:
				n.queue_free()
	part.nodes.clear()
	for b: String in ["body", "walk_body"]: Solid.free_parked(PlotKit.Walk.forget(part.get(b, {})))
	part.meshes = []
	_parked.erase(_tile.key)
	_banded.erase(_tile.key)
	part.erase("mm")
	return true


## The parked vehicles drawn now within r m of (x, z), [[kind, x, z, driver (P2-775: a driver sits in it), model id (P2-454:
## the vehicle set id drawn, "" for a stand-in)]]: the life metric counts them (P2-161).
func parked_near(x: float, z: float, r: float) -> Array:
	var out := []
	for key: Vector2i in _parked:
		out.append_array((_parked[key] as Array).filter(func(p: Array) -> bool: return Vector2(float(p[1]) - x, float(p[2]) - z).length() <= r))
	return out


func info() -> Dictionary:
	return {"tiles": live, "triangles": triangles, "vehicles": vehicles, "walls": walls, "nodes": nodes,
		"modelVehicles": model_vehicles, "parkedSkipped": parked_skipped, "bands": {"close": _band_count[0], "near": _band_count[1], "mid": _band_count[2], "far": _band_count[3],
		"tiles": _banded.size(), "queue": _band_queue.size(), "passes": _band_passes}}


## The parked model MultiMeshes of a tile (P2-096): per model three nodes (near, mid, far bands), every vehicle in the
## far band until the next tick() bands it.
func _attach_parked(tile: Dictionary, part: Dictionary) -> void:
	var mm := {}
	for id: String in part.groups:
		var g: Dictionary = part.groups[id]
		var meshes := VehicleModels.parked_bands(g.model)
		var n := (g.pos as PackedVector3Array).size()
		var nodes3 := []
		for band in 7:
			var m := MultiMesh.new()
			m.transform_format = MultiMesh.TRANSFORM_3D
			m.use_custom_data = true
			m.mesh = meshes[BAND_MESH[band]]
			m.instance_count = n
			m.visible_instance_count = 0
			var mi := MultiMeshInstance3D.new()
			mi.name = "Plots_parked_%s_%d_%d_%d" % [id.trim_prefix("model_veh_"), band, tile.key.x, tile.key.y]
			mi.multimesh = m
			mi.position = tile.origin
			mi.set_meta("wear", 0.25)
			mi.visibility_range_end = VEHICLE_M
			mi.visibility_range_end_margin = VEHICLE_M * 0.1
			mi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED
			mi.cast_shadow = BAND_SHADOW[band] as GeometryInstance3D.ShadowCastingSetting
			root.add_child(mi)
			part.nodes.append(mi)
			nodes3.append(m)
		g["mm"] = nodes3
		var bands := PackedByteArray()
		bands.resize(n)
		bands.fill(255)
		g["band"] = bands
		g["origin"] = tile.origin
	# (P2-639) the parked ones' contact shadows: one MultiMesh a tile (contact_shadow.gd, faded out past 70 m)
	var cs := ContactShadow.parked_node(part.groups, ROW)
	if cs != null:
		cs.name = "CarShadow_parked_%d_%d" % [tile.key.x, tile.key.y]
		cs.position = tile.origin
		cs.visibility_range_end = 260.0
		root.add_child(cs)
		part.nodes.append(cs)
	part["mm"] = true
	_banded[tile.key] = part
	_band_queue.append(tile.key)


## Bands the parked model vehicles by camera distance (P2-096): when the camera has moved REBAND_M, every live tile
## with parked models is queued and one is banded a frame (only groups whose membership changed are rewritten).
func tick() -> void:
	if _banded.is_empty():
		return
	var cam := root.get_viewport().get_camera_3d() if root.is_inside_tree() else null
	if cam == null:
		return
	var at := cam.global_position
	if _band_queue.is_empty() and at.distance_to(_band_from) > REBAND_M:
		_band_from = at
		_band_queue = _banded.keys()
	if _band_queue.is_empty():
		return
	var key: Variant = _band_queue.pop_back()
	_band_passes += 1
	var part: Variant = _banded.get(key)
	if part == null:
		return
	_band_count = [0, 0, 0, 0]
	for id: String in part.groups:
		_band_group(part.groups[id], at)
	for k: Variant in _banded:
		for id: String in _banded[k].groups:
			var c: Array = _banded[k].groups[id].get("counts", [0, 0, 0, 0])
			for b in 4:
				_band_count[b] += int(c[b])


func _band_group(g: Dictionary, cam: Vector3) -> void:
	if not g.has("mm"):
		return
	var pos: PackedVector3Array = g.pos
	var bands: PackedByteArray = g.band
	var origin: Vector3 = g.origin
	var changed := false
	for i in pos.size():
		var d := (origin + pos[i]).distance_to(cam)
		var cur := bands[i]
		var want := 0 if d < CLOSE_BAND_M else (1 if d < NEAR_BAND_M else (2 if d < MID_BAND_M else 3))
		if cur != 255 and want != cur:
			# hysteresis: keep the current band within HYST_M of its edge (one band apart)
			var edge: float = [CLOSE_BAND_M, NEAR_BAND_M, MID_BAND_M][mini(want, cur)]
			if absi(want - cur) == 1 and absf(d - edge) < HYST_M:
				want = cur
		if want != cur:
			bands[i] = want
			changed = true
	if not changed:
		return
	g.band = bands
	var rows: PackedFloat32Array = g.rows
	var counts := [0, 0, 0, 0, 0, 0, 0]
	for b in 7:
		var buf := PackedFloat32Array()
		for i in pos.size():
			if bands[i] == (b if b < 4 else b - 4):
				buf.append_array(rows.slice(i * ROW, i * ROW + ROW))
		var n := buf.size() / ROW
		counts[b] = n
		var m: MultiMesh = g.mm[b]
		m.visible_instance_count = 0
		if n > 0:
			var full := buf
			if n < m.instance_count:
				full.resize(m.instance_count * ROW)
			m.buffer = full
		m.visible_instance_count = n
	g["counts"] = counts

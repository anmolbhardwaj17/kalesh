## Streamed system: the infrastructure kits of a tile (P2-034): its flyovers, bridges, rail track, metro viaduct and
## foot over bridges, built from the tile's records of the folder's infra.json (tools/bake/infra/build.ts) by the
## kits in game/world/infra/ on a worker thread, attached in one step. Per group (road, rail, metro, fob) one mesh
## for the base level and one for the near level (visibility range NEAR_M, so sleepers, paint and posts cost nothing
## from far); materials are the stand-in kit's, so the look restyles them like the landmarks, with the group's wear.
## The tiles keep the plain shapes these stand on as colliders (ground_roads.gd does not draw them when the folder
## has infra.json). Budget: one mesh step a tile, inside the city's GPU line (perf_budgets.json world.gpuMs).
extends RefCounted

const InfraKit := preload("res://world/infra/infra_kit.gd")
const Kit := preload("res://scenes/standin/kit.gd")
const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const RailKit := preload("res://world/infra/kit_rail.gd")
const DeckLamps := preload("res://world/infra/deck_lamps.gd")
const TunnelLight := preload("res://world/infra/kit_tunnel_light.gd")
const Baked := preload("res://world/baked/baked_libs.gd")
const MURAL_SHADER := preload("res://world/infra/tunnel_mural.gdshader")
const MURAL_INSIDE_SHADER := preload("res://world/infra/tunnel_mural_inside.gdshader")
const TUNNEL_LIT_SHADER := preload("res://world/infra/tunnel_lit.gdshader")
const TUNNEL_GLOW_SHADER := preload("res://world/infra/tunnel_glow.gdshader")
## The surfaces of tunnel_lit.gdshader (P2-032): key -> its `surface`
const TUNNEL_SURFACES := {"tunnel_lit": 0, "tunnel_road": 1, "tunnel_wall": 2, "tunnel_soffit": 3, "tunnel_road_petals": 4, "tunnel_line": 5}
## Mural materials (P2-032): key -> [shader kind, inside a roofed tunnel]
const MURALS := {"mural_wave": [0, true], "mural_ramp": [1, false], "mural_pillar": [2, true]}
const AssetImages := preload("res://core/asset_images.gd")
## The owner's images in the tunnel materials (P2-074, REALITY_MATCH.md "Image textures vs procedural"): shader uniform
## -> [asset id, longest side in px (about 512 px a metre at their stated size), the switch uniform that turns it on].
## Loaded on a worker after boot; until then, or when an id has no file, the procedural surface stays.
const TUNNEL_IMAGES := {
	"tex_asphalt": ["tex_road_asphalt_delhi", 2048, "use_asphalt"],
	"tex_concrete": ["tex_tunnel_concrete_panel", 1024, "use_concrete"],
	"tex_marks": ["decal_road_marks_sheet", 2048, "use_decals"],
	"tex_wet": ["decal_road_wet_sheet", 1024, "use_decals"],
	"tex_wave": ["tex_pragati_mural_wave", 2048, "use_murals"],
	"tex_madhubani": ["tex_pragati_mural_madhubani", 2048, "use_murals"],
	"tex_warli": ["tex_pragati_mural_warli", 2048, "use_murals"],
	"tex_ramp": ["tex_pragati_ramp_wall", 2048, "use_ramp"],
}


var id := "infra"
var lane := "mesh"
var exclusive := true
var per_frame := 0
var budget_ms := 0.3
var root: Node3D
## tile id -> records (the folder's infra.json "tiles")
var records: Dictionary
var materials := {}
## group -> {"matte", "road"}: the group's own copies, tagged with the group's wear (P2-083 step 2)
var _group_mats := {}
## The tunnel materials that follow the scene's exposure (tick), and the exposure they were last set for.
var _tunnel: Array = []
var _exposure := -1.0
var live := 0
var triangles := 0
var nodes := 0
## The owner's images (TUNNEL_IMAGES): uniform -> Texture2D once loaded; `images_on` false shows the procedural
## surfaces instead (the A/B, debug city('tunnel_tex')).
var images := {}
var images_on := true
var _image_task := -1
var _image_out := {}
var _mouths := PackedVector2Array()
## (P2-509) the code key of the kits' surfaces (baked_libs.gd): the kit files and this file
var _code := ""
## (P2-509) the baked store's library of this tile folder's infra (store_of): two folders never share a tile's entry
var store := "infra"
## (P2-468) the composite city: tile id -> the folder whose store its kits use (frame and rim tiles), else `store`
var stores := {}
## (P2-468) records of another set read on a worker the first time a tile of it is prepared: {file, folder} (the
## tiles whose `stores` entry is that folder), {} for none; the 4.7 MB frame file stays off the boot path
var lazy := {}
var _lazy_recs: Variant = null
var _lazy_mutex := Mutex.new()
var _deck_lamps := {}
var _deck_faces := {}
var _strips := {}
## (P2-681) the plan cell of deck_faces (m)
const FACE_CELL := 16.0
## (P2-725) with_near: how far past its half width a neighbour's strip may lie from a tile's edges' plan box (m): the
## lamp's arm and head (2.5 m) and the probes' margin.
const NEAR_M := 4.0


func _init(parent: Node3D, tile_records: Dictionary, folder := "", tile_stores := {}, mouth_records := {}, lazy_set := {}) -> void:
	root = parent
	records = tile_records
	store = store_of(folder)
	stores = tile_stores
	lazy = lazy_set
	materials = Kit.materials()
	# every piece draws as a library surface tinted by its vertex colour (P2-083): railings, fittings and painted
	# parts, and since step 2 the concrete, brick and plaster of the structures and the rail ballast, a copy per
	# group with the group's wear (the stand-in shader took it per node)
	var lib: GDScript = load("res://render/materials/material_library.gd")
	lib.tag_kit(materials, lib.INFRA_KEYS)
	for g: String in InfraKit.GROUPS:
		var per := {}
		for k: String in ["matte", "road"]:
			var m: Material = (materials[k] as Material).duplicate()
			lib.tag(m, str(lib.INFRA_KEYS[k]), {"wear": clampf(0.3 + float(InfraKit.WEAR.get(g, 0.3)), 0.0, 1.0)})
			per[k] = m
		_group_mats[g] = per
	# the Pragati Maidan tunnel's painted walls (P2-032): drawn by a shader from the quads' UVs (metres along, height)
	for k: String in MURALS:
		var m := ShaderMaterial.new()
		m.shader = MURAL_INSIDE_SHADER if MURALS[k][1] else MURAL_SHADER
		m.set_shader_parameter("kind", MURALS[k][0])
		m.resource_name = k
		materials[k] = m
	# the inside of a roofed tunnel (P2-032): lit by its LED strip lines per pixel, never by the sun or the sky, seen
	# through its own haze: the fittings, the asphalt road, the painted concrete walls, the soffit
	for k: String in TUNNEL_SURFACES:
		var lit := ShaderMaterial.new()
		lit.shader = TUNNEL_LIT_SHADER
		lit.set_shader_parameter("surface", TUNNEL_SURFACES[k])
		lit.resource_name = k
		materials[k] = lit
	# the strip lines themselves and the lit faces of signs
	var tglow := ShaderMaterial.new()
	tglow.shader = TUNNEL_GLOW_SHADER
	tglow.resource_name = "tunnel_glow"
	materials["tunnel_glow"] = tglow
	_tunnel = [tglow]
	for k: String in TUNNEL_SURFACES:
		_tunnel.append(materials[k])
	for k: String in MURALS:
		if MURALS[k][1]:
			_tunnel.append(materials[k])
	_code = Baked.code_key(["res://world/infra/infra_kit.gd"], ["res://world/systems/infra.gd"])
	# the main Pragati Maidan tunnel's mouths (every tile's TUN-T1 headwalls), for its garlands near them
	# (P2-468) the composite city passes the pilot's records: a frame tile's heads would change every pilot tile's key
	var heads: Dictionary = mouth_records if not mouth_records.is_empty() else records
	for tid: String in heads:
		for h: Dictionary in (heads[tid] as Dictionary).get("theads", []):
			if str(h.get("v", "")) == "TUN-T1":
				_mouths.append(Vector2((float(h.a[0]) + float(h.b[0])) * 0.5, (float(h.a[1]) + float(h.b[1])) * 0.5))
	var want := {}
	for u: String in TUNNEL_IMAGES:
		want[u] = TUNNEL_IMAGES[u]
	_image_task = WorkerThreadPool.add_task(AssetImages.prepare_all.bind(want, _image_out), false, "tunnel images")


func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE and _image_task >= 0:
		WorkerThreadPool.wait_for_task_completion(_image_task)
		_image_task = -1


## Sets the owner's images on the tunnel materials, or (on false, or for an image not loaded) their procedural surfaces.
func set_images(on: bool) -> void:
	images_on = on
	var mats := []
	for k: String in TUNNEL_SURFACES:
		mats.append(materials[k])
	for k: String in MURALS:
		mats.append(materials[k])
	var switches := {}
	for u: String in TUNNEL_IMAGES:
		var sw: String = TUNNEL_IMAGES[u][2]
		switches[sw] = bool(switches.get(sw, true)) and images.has(u)
	for m: ShaderMaterial in mats:
		for u: String in images:
			m.set_shader_parameter(u, images[u])
		for sw: String in switches:
			m.set_shader_parameter(sw, 1.0 if on and switches[sw] else 0.0)


## The images' state for the debug state: which are loaded and whether they are shown.
func image_info() -> Dictionary:
	return {"on": images_on, "loaded": images.keys(), "pending": _image_task >= 0}


## Keeps the tunnels' light the same at any hour: their materials are unshaded and go through the scene's tonemap, so
## they take the scene's exposure back out (`exposure_comp`). Called every frame by the city (world_stream.gd).
func tick() -> void:
	if _image_task >= 0 and WorkerThreadPool.is_task_completed(_image_task):
		WorkerThreadPool.wait_for_task_completion(_image_task)
		_image_task = -1
		for u: String in _image_out:
			images[u] = ImageTexture.create_from_image(_image_out[u])
		_image_out.clear()
		set_images(images_on)
	if not is_instance_valid(root) or not root.is_inside_tree():
		return
	var world := root.get_viewport().find_world_3d()
	var env := world.environment if world != null else null
	var exposure := env.tonemap_exposure if env != null else 1.0
	if is_equal_approx(exposure, _exposure):
		return
	_exposure = exposure
	for m: ShaderMaterial in _tunnel:
		m.set_shader_parameter("exposure_comp", 1.0 / maxf(exposure, 0.05))


func prepare(tile: Dictionary) -> Variant:
	var tid := "%d_%d" % [tile.key.x, tile.key.y]
	var recs: Dictionary = records.get(tid, {})
	if recs.is_empty() and not lazy.is_empty() and str(stores.get(tid, "")) == str(lazy.folder):
		recs = lazy_records().get(tid, {})
	if recs.is_empty():
		return {"meshes": [], "triangles": 0, "nodes": [], "labels": []}
	var built := baked(tid, recs, tile.origin)
	var meshes := []
	for row: Array in built.rows:
		var g: String = row[0]
		var mesh := ArrayMesh.new()
		for ks: Array in row[2]:
			var k: String = ks[0]
			var arr: Array = ks[1]
			mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr, [], {}, KitMesh.CUSTOM_FLAGS if arr[Mesh.ARRAY_CUSTOM0] != null else 0)
			mesh.surface_set_material(mesh.get_surface_count() - 1, (_group_mats[g] as Dictionary).get(k, materials.get(k, materials["matte"])))
		meshes.append({"group": g, "level": row[1], "mesh": mesh})
	return {"meshes": meshes, "triangles": int(built.triangles), "nodes": [], "labels": built.labels}


## (P2-673) The deck kit lamps of a tile (deck_lamps.gd lamps_of over its edges, with what lies over its decks, and
## P2-681 whether the edge is a ramp's fill), worked
## out once a tile: the street lamp rig (street_lamp_place.gd _decks) lights their heads. Main thread.
func deck_lamps(tid: String) -> Array:
	if _deck_lamps.has(tid):
		return _deck_lamps[tid]
	var recs := with_near(tid, _recs_of(tid))
	var out := []
	var ov := DeckLamps.overs(recs)
	for e: Dictionary in recs.get("edges", []):
		# (P2-681) and 1 on a ramp's fill (k "f": nothing under its road for the rig's light to reach)
		for l: Array in DeckLamps.lamps_of(e, ov):
			l.append(str(e.get("k", "d")) == "f")
			out.append(l)
	_deck_lamps[tid] = out
	return out


## (P2-732) The LED strip lines of a tile's roofed tunnels in world metres (kit_tunnel_light.gd strips: [{a, b, line}],
## the segments of a line in order), once a tile: the tunnel light rig (render/tunnel_lights.gd) lights what stands
## under them. Main thread.
func tunnel_strips(tid: String) -> Array:
	if _strips.has(tid):
		return _strips[tid]
	var out := TunnelLight.strips(_recs_of(tid).get("tceils", []), Transform3D.IDENTITY)
	_strips[tid] = out
	return out


## (P2-681) The faces of a tile's deck sides and ramp walls (kit_road.gd edge: the face from its foot to the barrier
## top), for the street lamp rig's side clearance (street_lamp_place.gd side_free): {cells: {Vector2i (FACE_CELL m):
## [[ax, az, bx, bz, lowest foot, highest top], ...]}}, a segment in every cell its plan box meets. Main thread.
func deck_faces(tid: String) -> Dictionary:
	if _deck_faces.has(tid):
		return _deck_faces[tid]
	var cells := {}
	for e: Dictionary in _recs_of(tid).get("edges", []):
		var p: Array = e.p
		for i in range(0, p.size() - 13, 7):
			var s := [float(p[i]), float(p[i + 2]), float(p[i + 7]), float(p[i + 9]), minf(float(p[i + 4]), float(p[i + 11])),
				maxf(float(p[i + 3]), float(p[i + 10]))]
			for cx in range(floori(minf(s[0], s[2]) / FACE_CELL), floori(maxf(s[0], s[2]) / FACE_CELL) + 1):
				for cz in range(floori(minf(s[1], s[3]) / FACE_CELL), floori(maxf(s[1], s[3]) / FACE_CELL) + 1):
					var k := Vector2i(cx, cz)
					if not cells.has(k):
						cells[k] = []
					(cells[k] as Array).append(s)
	_deck_faces[tid] = {"cells": cells}
	return _deck_faces[tid]


## (P2-725) A tile's records with "ov_near": the strips over the decks (deck_lamps.gd overs) of the 8 tiles round it
## that come within NEAR_M of its edges' plan box, so a pole by the tile's side sees a rail bed or a deck the bake cut
## into the next tile (the Loha Pul). The records unchanged when none does (its baked key stays). Any thread.
func with_near(tid: String, recs: Dictionary) -> Dictionary:
	var lo := Vector2(INF, INF)
	var hi := Vector2(-INF, -INF)
	for e: Dictionary in recs.get("edges", []):
		var p: Array = e.p
		for i in range(0, p.size() - 6, 7):
			lo = Vector2(minf(lo.x, float(p[i])), minf(lo.y, float(p[i + 2])))
			hi = Vector2(maxf(hi.x, float(p[i])), maxf(hi.y, float(p[i + 2])))
	if lo.x > hi.x:
		return recs
	var tx := int(tid.get_slice("_", 0))
	var tz := int(tid.get_slice("_", 1))
	var near := []
	for dz in [-1, 0, 1]:
		for dx in [-1, 0, 1]:
			if dx == 0 and dz == 0:
				continue
			var other := _recs_of("%d_%d" % [tx + dx, tz + dz])
			if other.is_empty():
				continue
			# (the stored records never carry ov_near: only this function adds it, to a copy)
			for s: Array in DeckLamps.overs(other):
				var r := float(s[4]) + NEAR_M
				if minf(float(s[0]), float(s[2])) - r <= hi.x and maxf(float(s[0]), float(s[2])) + r >= lo.x \
						and minf(float(s[1]), float(s[3])) - r <= hi.y and maxf(float(s[1]), float(s[3])) + r >= lo.y:
					near.append(s)
	if near.is_empty():
		return recs
	var out := recs.duplicate()
	out["ov_near"] = near
	return out


func _recs_of(tid: String) -> Dictionary:
	var recs: Dictionary = records.get(tid, {})
	if recs.is_empty() and not lazy.is_empty() and str(stores.get(tid, "")) == str(lazy.folder):
		recs = lazy_records().get(tid, {})
	return recs


## (P2-468) The lazy set's records by tile id, read once (any thread; the first caller reads, the others wait).
func lazy_records() -> Dictionary:
	_lazy_mutex.lock()
	if _lazy_recs == null:
		var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(str(lazy.file))) if FileAccess.file_exists(str(lazy.file)) else null
		_lazy_recs = parsed.tiles if parsed is Dictionary and (parsed as Dictionary).get("tiles") is Dictionary else {}
	var out: Dictionary = _lazy_recs
	_lazy_mutex.unlock()
	return out


## (P2-509) The kits' surfaces of a tile from the baked store while the kit code, the records, the tunnel mouths and
## the origin are unchanged (baked_libs.gd); built here and written back otherwise. Any thread (the offline step too).
## (P2-725) The records carry their neighbours' strips (with_near) before the key, so a change next door rebuilds the tile.
func baked(tid: String, recs: Dictionary, origin: Vector3) -> Dictionary:
	var lib: String = store_of(stores[tid]) if stores.has(tid) else store
	var r := with_near(tid, recs)
	return Baked.cached(lib, tid, cache_key(r, origin), func() -> Dictionary: return surfaces(r, origin))


## The baked store's library for a tile folder: "infra_<folder name>" ("infra_tiles" for the pilot), "infra" for none.
static func store_of(folder: String) -> String:
	return Baked.lib_for("infra", folder)


func cache_key(recs: Dictionary, origin: Vector3) -> String:
	return Baked.key_of(_code, [recs, var_to_str(_mouths), var_to_str(origin)])


## The kits' surfaces of one tile's records (pure arrays, what the baked store keeps): {rows: [[group, level,
## [[material key, arrays]]]], triangles, labels}. Any thread.
func surfaces(recs: Dictionary, origin: Vector3) -> Dictionary:
	var with_mouths := recs.duplicate()
	with_mouths["tmouths"] = _mouths
	var built := InfraKit.build(with_mouths, origin)
	var rows := []
	for g: String in InfraKit.GROUPS:
		for level: String in ["base", "near"]:
			var km: KitMesh = built[g][level]
			var arrays: Dictionary = km.arrays_of("main")
			var surfs := []
			var keys := arrays.keys()
			keys.sort()
			for k: String in keys:
				surfs.append([k, arrays[k]])
			# the rail sleepers: free of overlaps by construction (kit_rail.gd sleeper_free), so not finished (P2-076)
			if km.parts.has(RailKit.SLEEPERS):
				km.finishing = false
				var sl: Dictionary = km.arrays_of(RailKit.SLEEPERS)
				km.finishing = true
				for k: String in sl:
					surfs.append([k, sl[k]])
			if not surfs.is_empty():
				rows.append([g, level, surfs])
	return {"rows": rows, "triangles": int(built.triangles), "labels": built.get("labels", [])}


func attach(tile: Dictionary, part: Variant) -> bool:
	for m: Dictionary in part.meshes:
		var mi := MeshInstance3D.new()
		mi.name = "Infra_%s_%s_%d_%d" % [m.group, m.level, tile.key.x, tile.key.y]
		mi.mesh = m.mesh
		mi.position = tile.origin
		mi.set_meta("wear", InfraKit.WEAR.get(m.group, 0.3))
		if m.level == "near":
			mi.visibility_range_end = InfraKit.NEAR_M
			mi.visibility_range_end_margin = InfraKit.NEAR_M * 0.1
			mi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(mi)
		part.nodes.append(mi)
	# the tunnel names on the headwalls (P2-032): a label each, made here on the main thread
	for lab: Dictionary in part.get("labels", []):
		var l := Label3D.new()
		l.name = "TunnelName_%d_%d_%d" % [tile.key.x, tile.key.y, part.nodes.size()]
		l.text = str(lab.text)
		l.pixel_size = 0.004
		l.font_size = int(clampf(float(lab.size) / 0.004 * 0.75, 24.0, 160.0))
		l.outline_size = 0
		l.modulate = Color("#f4f1e8")
		l.shaded = true
		l.double_sided = false
		l.visibility_range_end = InfraKit.NEAR_M
		l.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		l.transform = lab.xf
		root.add_child(l)
		part.nodes.append(l)
	live += 1
	triangles += int(part.triangles)
	nodes += part.nodes.size()
	part["on"] = true
	return true


func dispose(_tile: Dictionary, part: Variant) -> bool:
	if part.get("on", false):
		part["on"] = false
		live -= 1
		triangles -= int(part.triangles)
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
	return {"tiles": live, "triangles": triangles, "nodes": nodes}


## The far skyline pieces of the folder (infra.json "skyline", the Signature Bridge), built once on the main thread
## with the landmarks' haze material so they read as pale silhouettes past the fog, like the far landmarks.
static func skyline(parent: Node3D, list: Array, haze: Material) -> Array:
	const Elevated := preload("res://world/infra/kit_elevated.gd")
	var out := []
	for k: Dictionary in list:
		if str(k.get("v", "")) != "BRI-Y2":
			continue
		var m := KitMesh.new()
		Elevated.signature_bridge(m)
		var arrays: Dictionary = m.arrays_of("main")
		if arrays.is_empty():
			continue
		var mesh := ArrayMesh.new()
		for key: String in arrays:
			mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays[key])
			mesh.surface_set_material(mesh.get_surface_count() - 1, haze)
		var mi := MeshInstance3D.new()
		mi.name = "Infra_skyline_%s" % str(k.id)
		mi.mesh = mesh
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var pos: Array = k.pos
		var b := deg_to_rad(float(k.get("bearingDeg", 90.0)))
		mi.transform = Transform3D(Basis(Vector3.UP, PI * 0.5 - b), Vector3(float(pos[0]), float(pos[1]), float(pos[2])))
		mi.set_meta("landmark", str(k.id))
		parent.add_child(mi)
		out.append(mi)
	return out

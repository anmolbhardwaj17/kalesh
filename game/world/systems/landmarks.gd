## The streamed landmarks of the city (P2-007): every placed landmark with a kit recipe (the landmark file's `kit`,
## game/world/tiles/landmarks.json) is built by the parts kit (game/world/landmarks/) on a worker thread when the city
## starts, then shown as its LOD chain: one MeshInstance3D per part and level with Godot visibility ranges that
## cross-fade (fade mode self, the margin a tenth of the switch distance), so a level change never pops. A hero's
## distances are its LOD slots and far slot from the file (350, 900, 1,800 m, far to 6 km); a signature and a marker
## get a far silhouette too (RANGES), so nothing a Delhiite names vanishes at 700 m. At most
## limits.heroesAtFullDetailInView heroes show level 0 at once (game/world/landmark_slots.gd picks them). The far
## landmarks of the backdrop show their baked silhouettes. A delivered hero model (public/assets/manifest.json,
## models["model_lm_<id>"], landmark_model.gd) replaces the stand-in by id. Colliders: level 0's boxes and hulls on
## layer 1, the bodies in the group "landmark_kit" (city('surface') leaves them out: it checks the tile files).
extends Node3D

const KitBuild := preload("res://world/landmarks/kit_build.gd")
const LandmarkModel := preload("res://world/landmarks/landmark_model.gd")
const LandmarkSlots := preload("res://world/landmark_slots.gd")
const Kit := preload("res://scenes/standin/kit.gd")
const HAZE_SHADER := preload("res://world/landmarks/landmark_haze.gdshader")
const HAZE_FAR_SHADER := preload("res://world/landmarks/landmark_haze_far.gdshader")
const HAZE_AIR_SHADER := preload("res://world/landmarks/landmark_haze_air.gdshader")
const HAZE_AIR_FAR_SHADER := preload("res://world/landmarks/landmark_haze_air_far.gdshader")
const JALI_SHADER := preload("res://world/landmarks/jali.gdshader")
const Haze := preload("res://world/landmarks/landmark_haze.gd")
const FloodLight := preload("res://world/landmarks/flood_light.gd")
## The haze ceiling of the skyline material (landmark_haze.gdshader; P2-312): past the scene fog a landmark stays a pale
## silhouette; high and far the next pass with the engine's fog takes over. Level 0 keeps the look's materials and fog.
## (P2-677) 0.35, the scene fog at about 165 m, near the level 0 switch: 0.7 was set while fog_disabled dropped the
## shader's FOG (no haze at all); once P2-655 let it draw, 0.7 washed the Red Fort at 2.5 km and Rashtrapati Bhavan at
## 2.3 km into the haze (landmark_street_haze 0.000 and 0.010 luma over what is behind them).
const HAZE_CAP := 0.35
const HAZE_EVERY_S := 0.5

## Level distances (m) of the tiers without far slots in the file: [from, to] for levels 0, 1, 2 and the far one.
const RANGES := {
	"signature": [[0.0, 180.0], [180.0, 700.0], [700.0, 1500.0], [1500.0, 3200.0]],
	"marker": [[0.0, 250.0], [250.0, 700.0], [700.0, 1200.0], [1200.0, 2500.0]],
}
## The fade band of a switch, as a share of its distance.
const FADE := 0.1
## Wear (the look's grime mask) per recipe (STYLE_BIBLE.md "Landmark tiers"): the Red Fort sooted, India Gate clean.
const WEAR := {"red_fort": 0.35, "red_fort_interior": 0.3, "jama_masjid": 0.3, "cp_circle": 0.15, "india_gate": 0.03, "canopy": 0.05, "princely_house": 0.08, "jain_temple": 0.4, "gurudwara": 0.12, "sunehri_masjid": 0.35}
## Parts whose level 0 gets the night uplight of the look (its decorate() lights meshes named Landmark_*). "roof_lamp"
## (P2-433 round 2): the Lal Mandir's stair-head and tank-stand lamps, lit from the lamps its recipe draws.
const LIT := ["gate", "gate0", "gate1", "masjid", "canopy", "roof_lamp", "lamp"]
## (P2-164) The haze material's floodlit wash on a floodlit part's far levels, per unit of the wash strength.
const FLOOD_FAR := 2.6
## The surfaces of a floodlit part the wash lands on (P2-364: the barracks' lime and the palaces' marble too).
const FLOOD_KEYS := ["matte", "plaster", "marble", "rubble", "course", "wash"]
## Far landmarks of the backdrop that are floodlit at night (their silhouettes keep a warm wash, P2-106).
const FLOODLIT_FAR := ["rashtrapati_bhavan", "humayuns_tomb", "qutub_minar"]
const CAP_EVERY_S := 0.25

var index: RefCounted = null
## id -> {lm, task, result, nodes: [[MeshInstance3D per part] per level], body, built, source, ms}
var entries := {}
var far_nodes: Array = []
var materials := {}
## recipe -> its own material set, where a landmark's stone is not the kit's default (P2-083 step 2)
var _recipe_mats := {}
var shown := true
var _mutex := Mutex.new()
var _results := {}
var _since := 0.0
var _haze_since := 1e9
## The skyline material of levels 1 and 2 (named so the style runner keeps it), of the far levels (fading at full haze),
## and their next passes (haze_air, haze_air_far: the engine's fog, blended over them high up and far off; P2-312).
var haze: ShaderMaterial = null
var haze_far: ShaderMaterial = null
var haze_air: ShaderMaterial = null
var haze_air_far: ShaderMaterial = null
var _world_env: Environment = null
var _density := -1.0
var _we: Node = null


## `build` false lists the kit landmarks without building them (streaming tests count the engine's objects).
func setup(tile_index: RefCounted, build := true) -> void:
	index = tile_index
	name = "Landmarks"
	materials = Kit.materials()
	# every part draws as a library surface tinted by its vertex colour (P2-083): railings, fittings and painted
	# parts, and since step 2 the stone itself (dressed courses; lime plaster on a whitewashed landmark)
	var lib: GDScript = load("res://render/materials/material_library.gd")
	lib.tag_kit(materials, lib.LANDMARK_KEYS)
	# (P2-298) wood, for the doors of the kit's arches (parts_fill.gd): upright boards tinted by the vertex colour
	materials["wood"] = lib.tag((materials["satin"] as Material).duplicate(), "wood_plank", lib.LANDMARK_WOOD.duplicate())
	# (P2-298 round 2) the carved stone screens of the kit's arches (jali.gdshader, parts_fill.gd `jali`), and the Lal
	# Qila metro lodge's own worn sandstone (red_fort.gd: walked up to at 1.5 m, the fort's clean courses read toy-like)
	var jali := ShaderMaterial.new()
	jali.shader = JALI_SHADER
	jali.resource_name = "jali"
	materials["jali"] = jali
	materials["lodge"] = lib.tag((materials["matte"] as Material).duplicate(), "kit_stone", lib.LANDMARK_LODGE.duplicate())
	for recipe: String in lib.LANDMARK_PLASTER:
		var set := materials.duplicate()
		set["matte"] = lib.tag((materials["matte"] as Material).duplicate(), str(lib.LANDMARK_PLASTER[recipe]))
		_recipe_mats[recipe] = set
	for recipe: String in lib.LANDMARK_SURFACE:
		var set := materials.duplicate()
		var spec: Array = lib.LANDMARK_SURFACE[recipe]
		set["matte"] = lib.tag((materials["matte"] as Material).duplicate(), str(spec[0]), (spec[1] as Dictionary).duplicate())
		_recipe_mats[recipe] = set
	for recipe: String in lib.LANDMARK_STONE_OPTS:
		var set := materials.duplicate()
		# (the courses of tops and soffits run along the monument: the recipe's yaw, as india_gate.gd turns it)
		var opts: Dictionary = (lib.LANDMARK_STONE_OPTS[recipe] as Dictionary).duplicate()
		for lm: Dictionary in index.landmarks:
			if lm.get("kit") is Dictionary and str(lm.kit.get("recipe", "")) == recipe:
				opts["course_yaw"] = deg_to_rad(float(lm.yaw) if lm.get("yaw") != null else 270.0)
		set["matte"] = lib.tag((materials["matte"] as Material).duplicate(), "kit_stone", opts)
		_recipe_mats[recipe] = set
	haze = _haze_material(HAZE_SHADER, "landmark_haze")
	haze_far = _haze_material(HAZE_FAR_SHADER, "landmark_haze_far")
	haze_air = _haze_material(HAZE_AIR_SHADER, "landmark_haze_air")
	haze_air_far = _haze_material(HAZE_AIR_FAR_SHADER, "landmark_haze_air_far")
	# the air passes blend over the street ones, so they draw after them
	haze_air.render_priority = 2
	haze_air_far.render_priority = 2
	haze.next_pass = haze_air
	haze_far.next_pass = haze_air_far
	# blended: drawn after the look's full-screen heat shimmer pass (priority 0, it copies the screen before the
	# transparent pass and paints it all back), like the lamp halos (street_lamps.gd)
	haze_far.render_priority = 1
	# (P2-364) the buildings inside the fort: its stone, the barracks' lime and rubble, the palaces' marble
	if _recipe_mats.has("red_fort"):
		_recipe_mats["red_fort_interior"] = lib.fort_interior(_recipe_mats["red_fort"], materials["matte"])
	# (P2-430) the washed string course and the lamp-lit niche of every set (flood_light.gd; P2-371 the recipes' extra surfaces first)
	FloodLight.materials(materials, _recipe_mats)
	for lm: Dictionary in KitBuild.with_interiors(index.landmarks):
		if not KitBuild.has_recipe(lm):
			continue
		var id := str(lm.id)
		var e := {"lm": lm, "task": -1, "built": false, "nodes": [], "body": null, "source": "kit", "result": {}}
		entries[id] = e
		var model := LandmarkModel.find(id)
		if model != "":
			e.source = "model"
			e["model"] = model
			continue
		if not build:
			continue
		var copy: Dictionary = lm.duplicate(true)
		e.task = WorkerThreadPool.add_task(_build_on_worker.bind(id, copy), false, "landmark %s" % id)


func _haze_materials() -> Array[ShaderMaterial]:
	return [haze, haze_far, haze_air, haze_air_far]


func _haze_material(shader: Shader, rname: String) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = shader
	m.resource_name = rname
	# (the push back along the view ray of the far levels, P2-076: the shimmer check draws it too)
	m.set_meta("depth_push_m", 0.004)
	m.set_shader_parameter("cap", HAZE_CAP)
	m.set_shader_parameter("cap_high_from", Haze.CAP_HIGH_FROM)
	m.set_shader_parameter("cap_high_to", Haze.CAP_HIGH_TO)
	m.set_shader_parameter("cap_far_from", Haze.CAP_FAR_FROM)
	m.set_shader_parameter("cap_far_to", Haze.CAP_FAR_TO)
	m.set_shader_parameter("reach_m", Haze.REACH_M)
	m.set_shader_parameter("fade_from", Haze.FADE_FROM)
	m.set_shader_parameter("fade_to", Haze.FADE_TO)
	return m


func _ready() -> void:
	_far_silhouettes()
	for id: String in entries:
		if entries[id].source == "model":
			_attach_model(id)


func _exit_tree() -> void:
	for id: String in entries:
		var t: int = entries[id].task
		if t >= 0:
			WorkerThreadPool.wait_for_task_completion(t)
			entries[id].task = -1


func _build_on_worker(id: String, lm: Dictionary) -> void:
	var r := KitBuild.cached(lm, index.layers)
	_mutex.lock()
	_results[id] = r
	_mutex.unlock()


func _process(delta: float) -> void:
	_collect()
	_haze_since += delta
	if _haze_since >= HAZE_EVERY_S:
		_haze_since = 0.0
		_follow_fog()
	# (P2-312) the density every frame, from the camera that draws: fly mode thins its own copy of the haze as it climbs
	_follow_density()
	_since += delta
	if _since >= CAP_EVERY_S:
		_since = 0.0
		_keep_cap()


## Main thread: turns finished builds into nodes.
func _collect() -> void:
	_mutex.lock()
	var done := _results.duplicate()
	_results.clear()
	_mutex.unlock()
	for id: String in done:
		var e: Dictionary = entries[id]
		if e.task >= 0:
			WorkerThreadPool.wait_for_task_completion(e.task)
			e.task = -1
		e.result = done[id]
		_attach(id)


func _ranges(lm: Dictionary) -> Array:
	var lod: Dictionary = lm.get("lod", {})
	var slots: Array = lod.get("slots", [])
	if str(lm.get("tier", "")) == "hero" and slots.size() >= 3 and lod.get("far") is Dictionary:
		var out := []
		for k in 3:
			out.append([float(slots[k].fromM), float(slots[k].toM)])
		out.append([float(lod.far.fromM), float(lod.far.toM)])
		return out
	return RANGES.get(str(lm.get("tier", "")), RANGES.marker)


func _attach(id: String) -> void:
	var e: Dictionary = entries[id]
	var r: Dictionary = e.result
	var lm: Dictionary = e.lm
	var root := Node3D.new()
	root.name = "LM_%s" % id
	root.position = Vector3(float(lm.pos[0]), float(lm.pos[1]), float(lm.pos[2]))
	add_child(root)
	var ranges := _ranges(lm)
	var levels: Array = r.get("levels", [])
	var mats: Dictionary = _recipe_mats.get(str(r.get("recipe", "")), materials)
	# (P2-164) the parts a recipe floodlights from the ground at their foot (r.flood {part: strength}): level 0 draws its
	# stone with the wash (lib_surface `flood`, set per part from its box), the far levels keep a warm wash too
	var flood: Dictionary = r.get("flood", {})
	e.nodes = []
	for lod in levels.size():
		var row := []
		var parts: Dictionary = levels[lod].parts
		for part: String in parts:
			var mesh := ArrayMesh.new()
			var keys: Array = parts[part].keys()
			keys.sort()
			# (P2-364 round 2) the fort's inside keeps the look's materials and fog to level 2 (the haze left it crisp, fi_wide)
			var lib_far := (lm.kit as Dictionary).has("groups") and lod < 3
			for k: String in keys:
				mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, parts[part][k])
				mesh.surface_set_material(mesh.get_surface_count() - 1, mats.get(k, mats["matte"]) if lod == 0 or k in FloodLight.OWN or lib_far else (haze if lod < 3 else haze_far))
			if (lod == 0 or lib_far) and flood.has(part):
				# the stone only (the "matte" surfaces, and the lime and marble of the fort's buildings, P2-364, a strength
				# per surface when the recipe gives one, {key: strength, far}): the lodges, fittings and glass keep theirs
				var fl: Variant = flood[part]
				for key: String in FLOOD_KEYS:
					var st := float((fl as Dictionary).get(key if lod == 0 else "far", 0.0)) if fl is Dictionary else float(fl)
					if st > 0.0:
						_flood_part(mesh, keys.find(key), st, fl, r)
			var mi := MeshInstance3D.new()
			if lod == 0 and part in LIT:
				mi.name = "Landmark_%s_%s" % [id, part]
				# the lamps its recipe drew for it: the look lights it from them (stylised_b.gd `_floodlight`, P2-316)
				var lamps: Dictionary = r.get("lamps", {})
				if lamps.has(part):
					mi.set_meta("lamps", lamps[part])
			else:
				mi.name = "LM_%s_%s_l%d" % [id, part, lod]
			mi.mesh = mesh
			# a part's distance is measured to the middle of its box: a long one (a stretch of the Red Fort's wall) starts
			# its ranges later by half its width, so its near end keeps detail (set_ranges)
			var box := mesh.get_aabb()
			mi.set_meta("reach", Vector2(box.size.x, box.size.z).length() * 0.5 if box.size.length() > 120.0 else 0.0)
			mi.set_meta("own", part if (lm.kit as Dictionary).has("groups") else "")
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if lod == 0 or (lod == 1 and str(mi.get_meta("own")) == "") else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			# the far levels of a floodlit part stay lit at night (landmark_haze.gdshader floodlit, P2-106)
			if lod > 0 and part in LIT:
				mi.set_instance_shader_parameter("floodlit", 1.0)
			elif lod > 0 and flood.has(part) and not lib_far:
				# a washed wall's far levels: the haze's wash, falling off up the face (flood_light.gd far_wash)
				FloodLight.far_wash(mi, flood[part], FLOOD_FAR, float(lm.pos[1]))
			mi.set_meta("wear", WEAR.get(str(r.recipe), 0.1))
			mi.set_meta("landmark", id)
			mi.visible = shown
			root.add_child(mi)
			row.append(mi)
		e.nodes.append(row)
	set_ranges(e.nodes, ranges)
	e.body = _colliders(root, r.get("colliders", []))
	# (P2-441) the glare on its floods' fittings and the light they spill on the ground at the walls' feet
	FloodLight.attach(root, r)
	e.built = true


## (P2-164) A floodlit part's stone at level 0 gets its own copy of the stand-in material, tagged with the ground floods'
## wash as a library option (`flood`: strength, and the part's foot and top in its own frame from its box), the library
## stone with the wash (material_library.gd surface, lib_surface `flood`). Surface `i` is the part's stone.
func _flood_part(mesh: ArrayMesh, i: int, strength: float, fl: Variant, r: Dictionary) -> void:
	if i < 0 or i >= mesh.get_surface_count():
		return
	var mt := mesh.surface_get_material(i)
	var lib: GDScript = load("res://render/materials/material_library.gd")
	var id: String = mt.get_meta(lib.META, "") if mt != null else ""
	if id == "":
		return
	var box := mesh.get_aabb()
	var opts: Dictionary = (lib.opts_of(mt) as Dictionary).duplicate()
	FloodLight.flood_opts(opts, strength, box, fl, r.get("fittings", []), mesh.surface_get_arrays(i)[Mesh.ARRAY_VERTEX], r.get("occluders", []))
	mesh.surface_set_material(i, lib.tag(mt.duplicate(), id, opts))


## The visibility ranges of a landmark's levels: `rows` holds per level its MeshInstance3D per part, each with the meta
## `reach` (half the width of a long part, measured to its middle). Every part of every level switches with the
## landmark's longest one (P2-316: a gate went far 500 m before the wall), one reach for all levels (P2-358: a reach per
## level left a 17 m gap between the Red Fort's levels 0 and 1). A part with the meta `own` (P2-364, the fort's inside)
## switches with its own widest level instead (and casts no shadow past level 0, _attach). Answers the reach.
static func set_ranges(rows: Array, ranges: Array) -> float:
	var reach := 0.0
	var own := {}
	for row: Array in rows:
		for mi: GeometryInstance3D in row:
			reach = maxf(reach, float(mi.get_meta("reach", 0.0)))
			own[mi.get_meta("own", "")] = maxf(float(own.get(mi.get_meta("own", ""), 0.0)), float(mi.get_meta("reach", 0.0)))
	for lod in rows.size():
		for mi: GeometryInstance3D in rows[lod]:
			_set_range(mi, ranges, lod, reach if str(mi.get_meta("own", "")) == "" else float(own[mi.get_meta("own")]))
			mi.set_meta("begin", mi.visibility_range_begin)
	return reach


## The visibility range of level `lod`: from its begin to its end, cross-fading over a tenth of each distance.
## Measured in the engine (P2-007 sweep through 900 m): an instance shows from begin + begin_margin to end - end_margin,
## so the set values are pushed out by their margin and two levels meet exactly at the switch distance (no gap).
static func _set_range(mi: GeometryInstance3D, ranges: Array, lod: int, reach := 0.0) -> void:
	var rg: Array = ranges[mini(lod, ranges.size() - 1)]
	var b := float(rg[0])
	var e := float(rg[1])
	mi.visibility_range_begin_margin = b * FADE
	mi.visibility_range_begin = maxf(0.0, b + reach - b * FADE) if b > 0.0 else 0.0
	mi.visibility_range_end_margin = e * FADE
	mi.visibility_range_end = e + reach + e * FADE
	mi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF


func _colliders(root: Node3D, shapes: Array) -> StaticBody3D:
	if shapes.is_empty():
		return null
	var body := StaticBody3D.new()
	body.name = "Collision"
	body.collision_layer = 1
	body.collision_mask = 0
	body.add_to_group("landmark_kit")
	for s: Dictionary in shapes:
		var cs := CollisionShape3D.new()
		if s.kind == "box":
			var b := BoxShape3D.new()
			b.size = s.size
			cs.shape = b
			cs.transform = s.xf
		else:
			var h := ConvexPolygonShape3D.new()
			h.points = s.points
			cs.shape = h
		body.add_child(cs)
	root.add_child(body)
	return body


func _attach_model(id: String) -> void:
	var e: Dictionary = entries[id]
	var lm: Dictionary = e.lm
	var node := LandmarkModel.load_model(str(e.model), _ranges(lm), FADE)
	if node == null:
		# a file that does not load leaves the stand-in in charge
		push_warning("landmark %s: model %s did not load, building the stand-in" % [id, e.model])
		e.source = "kit"
		e.task = WorkerThreadPool.add_task(_build_on_worker.bind(id, lm.duplicate(true)), false, "landmark %s" % id)
		return
	node.name = "LM_%s" % id
	node.position = Vector3(float(lm.pos[0]), float(lm.pos[1]), float(lm.pos[2]))
	if lm.get("yaw") != null:
		node.rotation.y = -deg_to_rad(float(lm.yaw))
	add_child(node)
	e.nodes = LandmarkModel.levels_of(node)
	e.result = {"recipe": "model", "heightM": LandmarkModel.height_of(node), "heightPart": "the model's top", "topM": LandmarkModel.height_of(node), "levels": []}
	e.built = true


## The far landmarks of the backdrop: their baked silhouettes (never reachable, never a destination).
func _far_silhouettes() -> void:
	for f: Dictionary in index.far_landmarks:
		var si := int(f.get("silhouette", -1))
		if si < 0 or si >= index.silhouettes.size():
			continue
		var s: Dictionary = index.silhouettes[si]
		var pos: Array = s.pos
		var verts := PackedVector3Array()
		var norms := PackedVector3Array()
		var cols := PackedColorArray()
		var col := Color(str(s.get("colour", "#c9b49a")))
		for k in range(0, pos.size() - 8, 9):
			var a := Vector3(pos[k], pos[k + 1], pos[k + 2])
			var b := Vector3(pos[k + 3], pos[k + 4], pos[k + 5])
			var c := Vector3(pos[k + 6], pos[k + 7], pos[k + 8])
			var n := (c - a).cross(b - a).normalized()
			verts.append_array([a, b, c])
			norms.append_array([n, n, n])
			cols.append_array([col, col, col])
		if verts.is_empty():
			continue
		var arr := []
		arr.resize(Mesh.ARRAY_MAX)
		arr[Mesh.ARRAY_VERTEX] = verts
		arr[Mesh.ARRAY_NORMAL] = norms
		arr[Mesh.ARRAY_COLOR] = cols
		var mesh := ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		mesh.surface_set_material(0, haze_far)
		var mi := MeshInstance3D.new()
		mi.name = "LM_far_%s" % f.id
		mi.mesh = mesh
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.position = Vector3(float(s.origin[0]), float(s.origin[1]), float(s.origin[2]))
		mi.set_meta("landmark", str(f.id))
		if str(f.id) in FLOODLIT_FAR:
			mi.set_instance_shader_parameter("floodlit", 1.0)
		add_child(mi)
		far_nodes.append(mi)


## The skyline material follows the scene's fog (colour, density; at night no ceiling, P2-655: landmark_haze.gd night_cap).
func _follow_fog() -> void:
	if not is_inside_tree():
		return
	var env: Environment = get_viewport().world_3d.environment if get_viewport().world_3d != null else null
	if env == null:
		if _we == null or not is_instance_valid(_we):
			var found := get_tree().root.find_children("*", "WorldEnvironment", true, false)
			_we = found[0] if not found.is_empty() else null
		if _we != null:
			env = (_we as WorldEnvironment).environment
	if env == null:
		return
	_world_env = env
	var c := env.fog_light_color * env.fog_light_energy
	for m: ShaderMaterial in _haze_materials():
		m.set_shader_parameter("fog_color", Color(c.r, c.g, c.b))
		m.set_shader_parameter("cap", Haze.night_cap(HAZE_CAP, c))
	_follow_density()


## The skyline fog density is the drawing camera's (its own Environment, else the world's), as the engine fogs the city,
## and the haze ceiling is worked out against it (P2-312: with the world's, from the air the ceiling kept far off).
func _follow_density() -> void:
	if haze == null or not is_inside_tree():
		return
	var d := Haze.camera_density(get_viewport().get_camera_3d(), _world_env)
	if not is_equal_approx(d, _density):
		_density = d
		for m: ShaderMaterial in _haze_materials():
			m.set_shader_parameter("fog_density", d)


## Keeps the cap on heroes at full detail: a hero past the cap shows level 1 where it would show level 0.
func _keep_cap() -> void:
	var cam := get_viewport().get_camera_3d() if is_inside_tree() else null
	if cam == null or index == null:
		return
	var plan: Array = LandmarkSlots.plan(index.landmarks, index.landmark_limits, cam.global_position)
	var capped := {}
	for p: Dictionary in plan:
		if p.tier == "hero" and int(p.level) == 1 and LandmarkSlots.level_at(_lod_of(p.id), float(p.distance)) == 0:
			capped[p.id] = true
	for id: String in entries:
		var e: Dictionary = entries[id]
		if not e.built or e.source != "kit" or e.nodes.size() < 2:
			continue
		var cap: bool = capped.has(id)
		for mi: MeshInstance3D in e.nodes[0]:
			mi.visible = shown and not cap
		for mi: MeshInstance3D in e.nodes[1]:
			mi.visibility_range_begin = 0.0 if cap else float(mi.get_meta("begin", _ranges(e.lm)[1][0]))


func _lod_of(id: String) -> Dictionary:
	return entries[id].lm.get("lod", {}) if entries.has(id) else {}


## True once every kit landmark within `radius` of `at` (ground plane) is built (or has no build to wait for).
func ready_within(at: Vector3, radius: float) -> bool:
	for id: String in entries:
		var e: Dictionary = entries[id]
		var p: Array = e.lm.pos
		if Vector2(float(p[0]) - at.x, float(p[2]) - at.z).length() <= radius and not e.built:
			return false
	return true


## Waits (frames) until ready_within, at most `limit_s` of wall time.
func settle(at: Vector3, radius: float, limit_s := 20.0) -> void:
	var t0 := Time.get_ticks_msec()
	while is_inside_tree() and not ready_within(at, radius):
		if Time.get_ticks_msec() - t0 > limit_s * 1000.0:
			push_warning("landmarks: not built within %d s of the start (%s)" % [int(limit_s), building()])
			return
		await get_tree().process_frame


func building() -> Array:
	var out := []
	for id: String in entries:
		if not entries[id].built:
			out.append(id)
	return out


## Shows or hides every landmark the system draws (the perf scenario measures the landmark GPU cost this way).
func set_shown(on: bool) -> void:
	shown = on
	for id: String in entries:
		for row: Array in entries[id].nodes:
			for mi: Node in row:
				(mi as Node3D).visible = on
	for mi: Node3D in far_nodes:
		mi.visible = on
	_keep_cap()


## The debug report (city('kit')): per landmark its recipe, the built height against the registry height, triangles
## per level, parts, colliders, the level the camera sees and the respect flags.
func report(eye: Vector3) -> Dictionary:
	var out := []
	for id: String in entries:
		var e: Dictionary = entries[id]
		var lm: Dictionary = e.lm
		var r: Dictionary = e.result
		var reg = lm.get("height")
		var built := float(r.get("heightM", 0.0))
		var tris := []
		var parts := 0
		var part_max := []
		for lv: Dictionary in r.get("levels", []):
			tris.append(int(lv.triangles))
			parts = maxi(parts, (lv.parts as Dictionary).size())
			var most := 0
			for n: String in lv.get("partTriangles", {}):
				most = maxi(most, int(lv.partTriangles[n]))
			part_max.append(most)
		var p: Array = lm.pos
		var d := Vector2(float(p[0]) - eye.x, float(p[2]) - eye.z).length()
		var ranges := _ranges(lm)
		var level := -2
		for k in ranges.size():
			if d >= float(ranges[k][0]) and d < float(ranges[k][1]):
				level = k if k < 3 else -1
				break
		out.append({
			"id": id, "tier": lm.get("tier", ""), "recipe": r.get("recipe", ""), "source": e.source, "built": e.built,
			"pos": p, "registryHeightM": reg, "heightM": snappedf(built, 0.01), "heightPart": r.get("heightPart", ""), "topM": snappedf(float(r.get("topM", 0.0)), 0.01),
			"heightErrPct": snappedf(absf(built - float(reg)) / float(reg) * 100.0, 0.01) if reg != null and float(reg) > 0.0 else null,
			"triangles": tris, "maxPartTriangles": part_max, "parts": parts, "colliders": (r.get("colliders", []) as Array).size(), "buildMs": snappedf(float(r.get("ms", 0.0)), 0.1),
			"ranges": ranges, "distance": snappedf(d, 0.1), "level": level,
			"worship": bool(lm.get("worship", false)), "combatArena": false if bool(lm.get("worship", false)) else null,
		})
	return {"ready": building().is_empty(), "building": building(), "shown": shown, "landmarks": out, "far": far_nodes.size()}


## The skyline haze against the scene fog the current camera draws with (P2-312, city('kit', {hazeAt})): the material's
## density and ceiling, the camera's own fog density (a camera Environment, e.g. fly mode's, wins over the world's), and
## for each entry of `at` ([distance m, camera height over the landmark's foot m], or a distance alone: height 0) the
## fog a far level's air pass gets (`landmark`), the fog the city gets at that distance (`scene`), the share of the air
## pass (`air`, the foot taken at that distance) and the fog of the street pass (`street`).
func haze_report(at: Array) -> Dictionary:
	var cam := get_viewport().get_camera_3d() if is_inside_tree() else null
	var scene_d := Haze.camera_density(cam, _world_env)
	var mat_d := float(haze.get_shader_parameter("fog_density"))
	var cap := float(haze.get_shader_parameter("cap"))
	var out := []
	for q: Variant in at:
		var m := float(q[0]) if q is Array else float(q)
		var hm := float(q[1]) if q is Array and (q as Array).size() > 1 else 0.0
		out.append({"distanceM": m, "heightM": hm, "scene": snappedf(Haze.scene_fog(m, scene_d), 0.0001),
			"landmark": snappedf(Haze.landmark_fog(m, hm, mat_d, cap), 0.0001), "cap": snappedf(Haze.cap_at(m, hm, cap), 0.0001),
			"farAlpha": snappedf(Haze.far_alpha(Haze.landmark_fog(m, hm, mat_d, cap)), 0.0001),
			"air": snappedf(Haze.air_weight(m, hm, m), 0.0001), "street": snappedf(Haze.street_fog(m, mat_d, cap), 0.0001)})
	return {"materialDensity": mat_d, "cap": cap, "sceneDensity": scene_d, "cameraEnv": cam != null and cam.environment != null,
		"camera": [cam.global_position.x, cam.global_position.y, cam.global_position.z] if cam != null else null, "at": out}


func info() -> Dictionary:
	var built := 0
	var tris := 0
	for id: String in entries:
		if entries[id].built:
			built += 1
			var lv: Array = entries[id].result.get("levels", [])
			if not lv.is_empty():
				tris += int(lv[0].triangles)
	return {"kit": entries.size(), "built": built, "level0Triangles": tris, "farSilhouettes": far_nodes.size()}

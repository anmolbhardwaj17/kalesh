## The `layers` command of the stream hook (stream_probe.gd, docs/GAME_HOOKS.md): hides, shows, flattens or tunes the
## drawn meshes of streaming systems on every live tile for GPU ablation and A/B cost runs (P1-026, P2-010, P2-104).
## Moved out of stream_probe.gd in P2-228 to keep it under the module size limit; diagnosis only, nothing undoes it
## for a tile that streams in later.
extends RefCounted


## Hides or shows the drawn meshes of the named streaming systems on every live tile; answers the count per system.
static func apply(city: Node, o: Dictionary) -> Dictionary:
	var out := {}
	for key: String in ["hide", "show", "flat", "unflat"]:
		for n: Variant in o.get(key, []):
			var name := str(n)
			var count := 0
			# meshes and, for buildings, the kit modules' MultiMesh nodes (P2-010); a name with a * is the pattern itself
			# (buildings_*_m* the modules, buildings_*_p* the small pieces)
			var pattern := name if name.contains("*") else "%s_*" % name
			for node: Node in city.find_children(pattern, "GeometryInstance3D", true, false):
				var g := node as GeometryInstance3D
				match key:
					"hide", "show":
						g.visible = key == "show"
					"flat":
						g.material_override = _flat_material()
					"unflat":
						g.material_override = null
				count += 1
			out[name] = {"meshes": count, "visible": key == "show"} if key in ["hide", "show"] else {"meshes": count, "flat": key == "flat"}
	# {rangeEnd: metres, of: [names]}: the visibility range end of those nodes (A/B cost runs)
	if o.get("rangeEnd") is float or o.get("rangeEnd") is int:
		var count := 0
		for n: Variant in o.get("of", []):
			var name := str(n)
			for node: Node in city.find_children(name if name.contains("*") else "%s_*" % name, "GeometryInstance3D", true, false):
				(node as GeometryInstance3D).visibility_range_end = float(o.rangeEnd)
				count += 1
		out["rangeEnd"] = {"meshes": count}
	# {lodBias: x, of: [names]} (P2-104): the mesh LOD bias of those nodes (under 1 switches to the lower LODs nearer)
	if o.get("lodBias") is float or o.get("lodBias") is int:
		var count := 0
		for n: Variant in o.get("of", []):
			var name := str(n)
			for node: Node in city.find_children(name if name.contains("*") else "%s_*" % name, "GeometryInstance3D", true, false):
				(node as GeometryInstance3D).lod_bias = float(o.lodBias)
				count += 1
		out["lodBias"] = {"meshes": count}
	# {fade: bool, of: [names]}: the visibility range fade (self) of those nodes on or off (A/B cost runs)
	if o.get("fade") is bool:
		for n: Variant in o.get("of", []):
			var name := str(n)
			for node: Node in city.find_children(name if name.contains("*") else "%s_*" % name, "GeometryInstance3D", true, false):
				(node as GeometryInstance3D).visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF if bool(o.fade) else GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED
	# {param: {name: value}, of: [names]}: sets a shader parameter on the materials of those nodes (A/B cost runs)
	var param: Variant = o.get("param")
	if param is Dictionary and (param as Dictionary).has("sets_variant"):
		# (P2-761) the surface sets' variant A/B: every kit material on its sets shader or on the plain one (every tile; lib false leaves the library surfaces)
		# (P2-745) group "kit" or "ground": only the kit, or only the road and ground materials
		out["param"] = {"materials": load("res://render/materials/surface_sets.gd").use_variant(bool(param.sets_variant), bool(o.get("lib", true)), str(o.get("group", "")))}
		return out
	# (P2-1190) {cast: "off" | "restore", of: [names]}: the sun shadow casting of those nodes off (each keeps its own
	# setting in meta cast0) or back to it; {casters: true}: the casting nodes under the city by name group (the tile
	# keys taken out), for a shadow call split by A/B perf windows
	if o.get("cast") is String:
		var count := 0
		for n: Variant in o.get("of", []):
			var name := str(n)
			for node: Node in city.find_children(name if name.contains("*") else "%s_*" % name, "GeometryInstance3D", true, false):
				var g := node as GeometryInstance3D
				if str(o.cast) == "off":
					if not g.has_meta("cast0"):
						g.set_meta("cast0", int(g.cast_shadow))
					g.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
				elif g.has_meta("cast0"):
					g.cast_shadow = int(g.get_meta("cast0")) as GeometryInstance3D.ShadowCastingSetting
					g.remove_meta("cast0")
				count += 1
		out["cast"] = {"meshes": count, "cast": str(o.cast)}
	if bool(o.get("casters", false)):
		out["casters"] = casters(city)
	if param is Dictionary:
		var mats := {}
		for n: Variant in o.get("of", []):
			var name := str(n)
			for node: Node in city.find_children(name if name.contains("*") else "%s_*" % name, "GeometryInstance3D", true, false):
				var mesh: Mesh = null
				if node is MultiMeshInstance3D and (node as MultiMeshInstance3D).multimesh != null:
					mesh = (node as MultiMeshInstance3D).multimesh.mesh
				elif node is MeshInstance3D:
					mesh = (node as MeshInstance3D).mesh
				if mesh != null:
					for s in mesh.get_surface_count():
						var m := mesh.surface_get_material(s)
						if m is ShaderMaterial:
							mats[m] = true
		for m: ShaderMaterial in mats:
			for k: String in param:
				m.set_shader_parameter(k, param[k])
		out["param"] = {"materials": mats.size()}
	return out


## (P2-1190) The visible nodes that cast a sun shadow under the city, by name group (the numbers of the tile keys and
## bands taken out): {group: {nodes, surfaces, only (shadow-only nodes)}}.
static func casters(city: Node) -> Dictionary:
	var re := RegEx.create_from_string("_-?\\d+")
	var out := {}
	for node: Node in city.find_children("*", "GeometryInstance3D", true, false):
		var g := node as GeometryInstance3D
		if g.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_OFF or not g.is_visible_in_tree():
			continue
		var key := re.sub(String(g.name), "", true)
		var mesh: Mesh = null
		if g is MultiMeshInstance3D and (g as MultiMeshInstance3D).multimesh != null:
			mesh = (g as MultiMeshInstance3D).multimesh.mesh
		elif g is MeshInstance3D:
			mesh = (g as MeshInstance3D).mesh
		var row: Dictionary = out.get(key, {"nodes": 0, "surfaces": 0, "only": 0})
		row.nodes = int(row.nodes) + 1
		row.surfaces = int(row.surfaces) + (mesh.get_surface_count() if mesh != null else 0)
		row.only = int(row.only) + (1 if g.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY else 0)
		out[key] = row
	return out


static var _flat: StandardMaterial3D = null


## A plain grey material for shader cost ablations (stream layers flat): no textures, per pixel lighting only.
static func _flat_material() -> StandardMaterial3D:
	if _flat == null:
		_flat = StandardMaterial3D.new()
		_flat.albedo_color = Color(0.6, 0.58, 0.55)
		_flat.roughness = 0.9
	return _flat

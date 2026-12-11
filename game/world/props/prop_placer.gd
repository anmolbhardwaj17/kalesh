## Puts library props into a scene (P2-155, docs/ARCHITECTURE.md "Props"): instances of each kind are drawn as one
## MultiMesh per level (nodes props_<kind>_lod<n> by default, so the stream layers hook can hide `props_*` for an A/B
## cost run),
## each level shown from the end of the one before to its own end (visibility ranges with a short fade), the far levels
## without sun shadows, and a static body per instance with the kind's collision shape (layer 1, the world). The
## placement code says only the kind id and the transform; the mesh, its materials and its shape come from the library
## (prop_library.gd). Main thread, at setup.
extends RefCounted

const PropLib := preload("res://world/props/prop_library.gd")
## Metres of cross fade at a level switch (visibility range margins).
const FADE_M := 2.0


## items: [{id, xf: Transform3D}]. Returns the node holding the drawn levels and the bodies, added to `parent`.
## `prefix` names the drawn levels (<prefix>_<kind>_lod<n>).
static func place(parent: Node3D, items: Array, name := "Props", prefix := "props") -> Node3D:
	var root := Node3D.new()
	root.name = name
	parent.add_child(root)
	var by := {}
	var wear_of := {}
	for it: Dictionary in items:
		# (P2-1004) an item with a `wear` state (new, used, old) asks for the kind's Blender-made model in that state
		# (the look-dev stage); else the street's choice (prop_library.gd baked_allowed) and a state by its place
		var w := PropLib.WEAR_STATES.find(str(it.get("wear", "")))
		var id := str(it.id) + ("|baked" if w >= 0 else "")
		if not by.has(id):
			by[id] = []
			wear_of[id] = []
		(by[id] as Array).append(it.xf)
		(wear_of[id] as Array).append(w if w >= 0 else PropLib.wear_state((it.xf as Transform3D).origin))
	for key: String in by:
		var id := key.trim_suffix("|baked")
		var k := PropLib.kind(id, key.ends_with("|baked"))
		if k.is_empty():
			continue
		var xfs: Array = by[key]
		var lods: Array = k.lods
		var ends: Array = k.lod_m
		var shadow: Array = k.shadow
		# (P2-850) a kind with VARY (prop_library.gd _vary) takes its variation code from each instance's place too
		var varied := not (PropLib.Kinds.info(id).get("vary", {}) as Dictionary).is_empty()
		for lod in lods.size():
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.use_custom_data = bool(k.get("own", false))
			mm.mesh = lods[lod]
			mm.instance_count = xfs.size()
			for i in xfs.size():
				mm.set_instance_transform(i, xfs[i])
				if mm.use_custom_data:
					var st := int(wear_of[key][i])
					mm.set_instance_custom_data(i, PropLib.vary_custom(st, (xfs[i] as Transform3D).origin) if varied else PropLib.wear_custom(st))
			var mmi := MultiMeshInstance3D.new()
			mmi.name = "%s_%s_lod%d" % [prefix, id, lod]
			mmi.multimesh = mm
			mmi.visibility_range_begin = 0.0 if lod == 0 else float(ends[lod - 1])
			mmi.visibility_range_end = float(ends[lod])
			mmi.visibility_range_begin_margin = 0.0 if lod == 0 else FADE_M
			mmi.visibility_range_end_margin = FADE_M
			mmi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED
			var cast: bool = shadow[lod] if lod < shadow.size() else false
			mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if cast else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			mmi.set_meta("prop_kind", id)
			root.add_child(mmi)
		var shape: Shape3D = k.shape
		if shape != null:
			for i in xfs.size():
				var body := StaticBody3D.new()
				body.name = "body_%s_%d" % [id, i]
				body.collision_layer = 1
				body.collision_mask = 0
				body.transform = xfs[i]
				var cs := CollisionShape3D.new()
				cs.shape = shape
				cs.transform = k.shape_xf
				body.add_child(cs)
				root.add_child(body)
	return root

## The light of a landmark's ground floods past the wash on its faces (P2-441, owner walk 2026-11-26: "When I come in
## front of them, some glare and all should come ... if the buildings are lit up, the road just below it is not lit up
## at all"; P2-430, the look judge on the Red Fort at night): what game/world/systems/landmarks.gd adds to a built
## landmark from the fittings its recipe drew (red_fort_ground.gd `wall_flood` and `lamp` note them here):
## - a glare halo on each fitting's lens (flood_glare.gdshader): a soft core and flare, strongest looking into its beam,
##   a point far off; one MultiMesh a landmark;
## - the light its beam and the lit face throw back on the ground at the face's foot: a projected Decal per fitting,
##   emission only (as the street lamps' far pools, street_lamp_meshes.gd), warm, brightest at the foot and gone some
##   10 m out, faded on upright faces, culled past SPILL_FAR_M;
## - the materials the recipes' night light needs: the string course in the lodges' stone that takes the wall's wash
##   ("course"), and a niche lit by a lamp inside it ("niche", lib_surface `lamplit`: the Lahori Gate's arches, night
##   photo C17 2023-05-08).
## Both follow the night: the look's street lamp rig sets Night.level on every relight (street_lamps.gd set_night), and
## Night switches them twice a second. Static, but for Night.
extends RefCounted

const GLARE_SHADER := preload("res://world/landmarks/flood_glare.gdshader")
## The surface keys a landmark part keeps at every level (landmarks.gd: the rest draw in the skyline haze past level 0).
const OWN := ["glow", "niche"]
## A lamp-lit niche's stone lit warm at full night, times its albedo (lib_surface `lamplit`).
const LAMPLIT := 3.0
## The spill of a fitting (P2-441 round 2: the verifier's fn_flood_9m, "the wall at the flood foot a blown cream slab":
## the spill's brightest edge lay at the face's foot, over the moat's coping and its battered walls, three housings
## deep): the light round the flood's own base, falling off with the distance from the fitting and clamped, longer
## along the face than out from it, and a fainter band where the lit face throws light back at its foot. Its box: along
## the face SPILL_ALONG m, from SPILL_BACK m toward the face (whatever the face's distance: a moat or a wall's batter
## between them is steep and the decal leaves it out, SPILL_NORMAL_FADE) to SPILL_OUT m out past the fitting, SPILL_H
## high; its strength at full night and its colour (the floods' warm white on stone).
const SPILL_ALONG := 18.0
const SPILL_BACK := 4.3
const SPILL_OUT := 9.0
const SPILL_H := 7.0
const SPILL_E := 1.1
const SPILL_COLOR := Color(1.0, 0.8, 0.6)
const SPILL_FAR_M := 110.0
## The ground the spill lands on: about level only (Godot remaps the face's normal over the decal's up to 0..1; 0.7
## leaves out faces steeper than about 65 degrees: a moat's walls, a wall's batter, a plinth's sides).
const SPILL_NORMAL_FADE := 0.7
## A group of housings on one plinth spills at most this many housings' light (the clamp: three at full read as a blown
## slab round the plinth).
const SPILL_GROUP_MAX := 1.6
## A gate flood (kind 1, a real SpotLight on the face already) spills less: its beam is narrow and aimed low at the face.
const GATE_SPILL := 0.6
## The glare quad's size near (m), its smallest angular size far off (radians) and its strength.
const GLARE_M := 1.2
const GLARE_MIN_RAD := 0.006
const GLARE_STRENGTH := 0.8
const GLARE_COLOR := Color(1.0, 0.86, 0.66)

static var _glare_mat: ShaderMaterial = null
static var _spill_tex: ImageTexture = null


## Notes a fitting the recipe drew on `m` (a KitMesh; its meta "fittings"): its lens centre and aim (unit) in the
## landmark's frame, its kind (0 a wall flood, 1 a gate's flood), how far its face's foot is (m, level) and its share of
## the ground spill: a group of housings on one plinth throws one spill for all of them (P2-441 round 2: the gate
## plaza's nine overlapping decals cost +0.56 ms), so the group's first housing carries the group's count, the rest 0.
## `reach` scales the spill's box and pool (P2-440 round 2: a flood on a moat's bed lit the grass bank 6 m off cream,
## "no visible lamp"; a moat flood throws a pool about half as far, on the bed only).
static func note_fitting(m: Object, lens: Vector3, aim: Vector3, kind := 0, to_face := 2.0, spill := 1.0, reach := 1.0) -> void:
	if not m.has_meta("fittings"):
		m.set_meta("fittings", [])
	(m.get_meta("fittings") as Array).append([lens, aim, kind, to_face, spill, reach])


## Notes a face the floods wash (a to b along its foot, the landmark's frame; meta "lit_faces"): the probe lists each
## with its nearest fitting (faces()).
static func note_face(m: Object, a: Vector3, b: Vector3) -> void:
	if not m.has_meta("lit_faces"):
		m.set_meta("lit_faces", [])
	(m.get_meta("lit_faces") as Array).append([a, b])


## The string course's washed stone ("course", the lodges' look) and the lamp-lit niche ("niche", the set's own stone
## with `lamplit`) in the kit's set and every recipe's.
static func materials(kit: Dictionary, recipe_mats: Dictionary) -> void:
	var lib: GDScript = load("res://render/materials/material_library.gd")
	# (P2-371 round 2) the recipes' extra surfaces first (the gurudwara's sandstone), so every set is whole below
	lib.landmark_extra(kit, recipe_mats)
	var sets: Array = [kit]
	sets.append_array(recipe_mats.values())
	for set: Dictionary in sets:
		set["course"] = kit["lodge"]
		var mt: Material = set["matte"]
		var opts: Dictionary = (lib.opts_of(mt) as Dictionary).duplicate()
		opts["lamplit"] = LAMPLIT
		set["niche"] = lib.tag(mt.duplicate(), str(mt.get_meta(lib.META, "kit_stone")), opts)


## A washed part's far level (landmark_haze.gdshader): the haze's wash (0.3 of the stone a unit) scaled to about level
## 0's mean (`fl` the recipe's flood of the part: a strength or {far: strength}, times `gain`), falling off up the face
## from the foot to the top of the part's box (`base_y` the landmark's own height: the box is in its frame).
static func far_wash(mi: MeshInstance3D, fl: Variant, gain: float, base_y: float) -> void:
	mi.set_instance_shader_parameter("floodlit", (float((fl as Dictionary).get("far", 0.0)) if fl is Dictionary else float(fl)) * gain)
	var box := mi.mesh.get_aabb() if mi.mesh != null else AABB()
	if box.size.y > 1.0:
		mi.set_instance_shader_parameter("flood_y", Vector2(base_y + box.position.y, base_y + box.end.y))


## Adds the glare and the spill of a built landmark's fittings (the build's `fittings`) under its root.
static func attach(root: Node3D, r: Dictionary) -> void:
	var fittings: Array = r.get("fittings", [])
	if fittings.is_empty():
		return
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	var q := QuadMesh.new()
	q.size = Vector2(1, 1)
	mm.mesh = q
	mm.instance_count = fittings.size()
	var night := Night.new()
	night.name = "FloodNight"
	for i in fittings.size():
		var f: Array = fittings[i]
		var lens: Vector3 = f[0]
		var aim: Vector3 = f[1]
		mm.set_instance_transform(i, Transform3D(Basis(), lens + aim * 0.06))
		mm.set_instance_custom_data(i, Color(aim.x, aim.y, aim.z, float(f[2])))
		var share := float(f[4]) if f.size() > 4 else 1.0
		if share > 0.0:
			night.spills.append(_spill(root, lens, aim, int(f[2]), float(f[3]) if f.size() > 3 else 2.0, share, float(f[5]) if f.size() > 5 else 1.0))
	var mi := MultiMeshInstance3D.new()
	mi.name = "FloodGlare"
	mi.multimesh = mm
	mi.material_override = glare_material()
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.extra_cull_margin = 6.0
	mi.add_to_group("night_light_extras")
	root.add_child(mi)
	night.glare = mi
	root.add_child(night)


## The glare material (shared by every landmark).
static func glare_material() -> ShaderMaterial:
	if _glare_mat == null:
		_glare_mat = ShaderMaterial.new()
		_glare_mat.shader = GLARE_SHADER
		_glare_mat.render_priority = 1
		_glare_mat.set_shader_parameter("size_m", GLARE_M)
		_glare_mat.set_shader_parameter("min_rad", GLARE_MIN_RAD)
		_glare_mat.set_shader_parameter("strength", GLARE_STRENGTH)
		_glare_mat.set_shader_parameter("tint", Vector3(GLARE_COLOR.srgb_to_linear().r, GLARE_COLOR.srgb_to_linear().g, GLARE_COLOR.srgb_to_linear().b))
	return _glare_mat


## The spill decal of one fitting: on the ground from the face's foot (`to_face` m from it toward the face) to SPILL_OUT
## m out past it, its long side along the face (the aim's level part points at the face). Its texture: brightest on the
## face's side.
static func _spill(root: Node3D, lens: Vector3, aim: Vector3, kind: int, to_face: float, share := 1.0, reach := 1.0) -> Decal:
	var to := Vector3(aim.x, 0.0, aim.z)
	to = to.normalized() if to.length() > 0.05 else Vector3.FORWARD
	# (P2-462) the decal's +X: up cross out (-to), so X, up and out are a right-handed turn of the decal's frame (it
	# projects down its -Y); UP.cross(to) negated the basis, a mirror (city_mirror). The texture is even along u.
	var along := Vector3.UP.cross(-to).normalized()
	var d := Decal.new()
	d.name = "FloodSpill"
	d.texture_emission = spill_texture()
	d.albedo_mix = 0.0
	d.modulate = SPILL_COLOR
	# (to_face, the fitting's distance to its face's foot, no longer sets the box: SPILL_BACK does, P2-441 round 2)
	var back := SPILL_BACK * reach
	d.size = Vector3(SPILL_ALONG * (0.7 if kind == 1 else 1.0) * reach, SPILL_H, back + SPILL_OUT * reach)
	# the decal's +Z (its texture's v) runs out from the face; the fitting SPILL_BACK m from its face side edge
	var foot := lens - Vector3.UP * 0.4
	d.transform = Transform3D(Basis(along, Vector3.UP, -to), foot + to * back - to * (back + SPILL_OUT * reach) * 0.5)
	d.upper_fade = 0.3
	d.lower_fade = 0.3
	d.normal_fade = SPILL_NORMAL_FADE
	d.distance_fade_enabled = true
	d.distance_fade_begin = SPILL_FAR_M - 40.0
	d.distance_fade_length = 40.0
	d.cull_mask = 1
	d.set_meta("e", SPILL_E * (GATE_SPILL if kind == 1 else 1.0) * minf(share, SPILL_GROUP_MAX))
	d.emission_energy = 0.0
	d.visible = false
	d.add_to_group("night_light_extras")
	root.add_child(d)
	return d


## The spill's emission (u along the face, v out from it; the fitting at v SPILL_BACK over the box's depth): round the
## fitting, falling off with the distance from it (half by about 2.6 m, nothing by 8 m; along the face it reaches
## further, the beam's edge on the ground), dimmer right under the housing (its own shadow), clamped at 1; on the face's
## side a faint band where the lit face throws light back at its foot; soft at every edge.
static func spill_texture() -> ImageTexture:
	if _spill_tex == null:
		var w := 64
		var h := 64
		var depth := SPILL_BACK + SPILL_OUT
		var img := Image.create(w, h, false, Image.FORMAT_RGB8)
		for y in h:
			var v := (float(y) + 0.5) / float(h)
			var zm := v * depth - SPILL_BACK
			for x in w:
				var u := (float(x) + 0.5) / float(w)
				var xm := (u - 0.5) * SPILL_ALONG
				var r := sqrt(xm * xm * 0.3 + zm * zm)
				# (the tail is taken to nothing well inside the box: a long tail cut by the box's edge drew a lit rectangle on
				# dark grass, seen from above)
				var fit := 1.0 / (1.0 + pow(r / 2.6, 2.0)) * (0.75 + 0.25 * smoothstep(0.2, 1.0, r)) * (1.0 - smoothstep(5.0, 8.0, r))
				var face := 0.3 * (1.0 - smoothstep(0.0, SPILL_BACK, v * depth)) * (1.0 - smoothstep(2.0, 7.0, absf(xm)))
				var edge := smoothstep(0.0, 0.2, u) * smoothstep(1.0, 0.8, u) * smoothstep(0.0, 0.08, v) * smoothstep(1.0, 0.7, v)
				var c := clampf((fit + face) * edge, 0.0, 1.0)
				img.set_pixel(x, y, Color(c, c, c))
		_spill_tex = ImageTexture.create_from_image(img)
	return _spill_tex


## The faces a landmark's floods wash, each with the distance to its nearest fitting (m, ground plane, from the face's
## foot line; the landmark's frame): [[a, b, d]] (P2-441: "every lit face has a visible fitting").
static func faces(r: Dictionary) -> Array:
	var out: Array = []
	var fittings: Array = r.get("fittings", [])
	for f: Array in r.get("litFaces", []):
		var a := Vector3((f[0] as Vector3).x, 0.0, (f[0] as Vector3).z)
		var b := Vector3((f[1] as Vector3).x, 0.0, (f[1] as Vector3).z)
		var best := INF
		for ft: Array in fittings:
			var p := Vector3((ft[0] as Vector3).x, 0.0, (ft[0] as Vector3).z)
			best = minf(best, p.distance_to(Geometry3D.get_closest_point_to_segment(p, a, b)))
		out.append([f[0], f[1], best])
	return out


## Switches a landmark's glare and spill with the night (Night.level), twice a second.
class Night extends Node:
	var spills: Array = []
	var glare: MultiMeshInstance3D = null
	var _t := 1.0
	var _night := -1.0
	## the debug A/B (stream('lamps', {extras: false})): off hides them whatever the night
	static var enabled := true
	## the night now (0 day, 1 full night; set by the look, street_lamps.gd set_night)
	static var level := 0.0

	func _process(delta: float) -> void:
		_t += delta
		if _t < 0.5:
			return
		_t = 0.0
		var n := clampf(level, 0.0, 1.0) if enabled else 0.0
		if absf(n - _night) < 0.01:
			return
		_night = n
		if glare != null:
			glare.visible = n > 0.02
		for d: Decal in spills:
			d.visible = n > 0.02
			d.emission_energy = float(d.get_meta("e", SPILL_E)) * n

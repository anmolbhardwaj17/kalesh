## The light of a landmark's ground floods past the wash on its faces (P2-441, owner walk 2026-11-26: "When I come in
## front of them, some glare and all should come ... if the buildings are lit up, the road just below it is not lit up
## at all"; P2-430, the look judge on the Red Fort at night): what game/world/systems/landmarks.gd adds to a built
## landmark from the fittings its recipe drew (red_fort_ground.gd `wall_flood` and `lamp` note them here):
## - a glare halo on each fitting's lens (flood_glare.gdshader): a soft core and flare, strongest looking into its beam,
##   a point far off; one MultiMesh a landmark;
## - the light it throws on the ground round its own foot: a projected Decal per fitting, emission only (as the street
##   lamps' far pools, street_lamp_meshes.gd), warm, a small round pool falling off smoothly (P2-547: gone by POOL_R),
##   dimmer than the face it washes, faded on upright faces, culled past SPILL_FAR_M;
## - the materials the recipes' night light needs: the string course in the lodges' stone that takes the wall's wash
##   ("course"), and a niche lit by a lamp inside it ("niche", lib_surface `lamplit`: the Lahori Gate's arches, night
##   photo C17 2023-05-08).
## Both follow the night: the look's street lamp rig sets Night.level on every relight (street_lamps.gd set_night), and
## Night switches them twice a second. Static, but for Night.
extends RefCounted

const GLARE_SHADER := preload("res://world/landmarks/flood_glare.gdshader")
const StringLights := preload("res://world/landmarks/string_lights.gd")
## The surface keys a landmark part keeps at every level (landmarks.gd: the rest draw in the skyline haze past level 0).
const OWN := ["glow", "niche"]
## A lamp-lit niche's stone lit warm at full night, times its albedo (lib_surface `lamplit`).
const LAMPLIT := 3.0
## The spill of a fitting (P2-547, owner 2026-11-27 at the Chhatta Chowk's east face from 16 m up: "lights inside
## Redford look very fake ... ground just beneath it or next to it doesn't glow smoothly. Plus, these lights are
## expanding all where"): an uplighter's light is on the face it points at; on the ground it throws only a small round
## pool round its own foot, a little toward the face, brightest there and falling off smoothly to nothing at POOL_R m
## (GATE_POOL_R for a gate's plinth of housings), times the fitting's `reach`. The pool is round in the ground plane
## and reaches 0 well inside its square box (POOL_EDGE of the box's half side), so no box edge reads from any view,
## above included (P2-441's box, 18 by 13 m with the light running out to its sides, drew square and banded pools
## brighter than the walls). Its strength at full night (SPILL_E: its middle about the washed face's light, some 0.6
## sRGB luma at the owner's view) and its colour (the fittings' warm white).
const POOL_R := 3.2
const GATE_POOL_R := 3.6
const POOL_TOWARD := 0.6
const POOL_EDGE := 0.85
const SPILL_H := 7.0
const SPILL_E := 0.25
const SPILL_COLOR := Color(1.0, 0.82, 0.62)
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
## (P2-661) `throw` the fitting's strength in a fit wash (1 a wide flood; a narrow spot aimed high at a spire's top
## throws more light into a small cone) and `edge_deg` its beam's edge off its axis (0: FIT_EDGE_DEG).
static func note_fitting(m: Object, lens: Vector3, aim: Vector3, kind := 0, to_face := 2.0, spill := 1.0, reach := 1.0, throw := 1.0, edge_deg := 0.0) -> void:
	if not m.has_meta("fittings"):
		m.set_meta("fittings", [])
	(m.get_meta("fittings") as Array).append([lens, aim, kind, to_face, spill, reach, throw, edge_deg])


## (P2-661, P2-655's 3 m view in the Diwan-i-Aam: the lamps outside threw half-moons on the back wall through solid
## piers) Notes an upright solid that stands between a fit wash's lamps and the stone behind it (a pier, a column): its
## foot's middle `c` in the landmark's frame (m.xf of the recipe's local point), its radius `r` (m, about 0.6 of a
## square pier's side) and its top `top` (m, the landmark's frame). Each lamp's shadow map (shadow_map) holds them.
static func note_occluder(m: Object, c: Vector3, r: float, top: float) -> void:
	if not m.has_meta("occluders"):
		m.set_meta("occluders", [])
	(m.get_meta("occluders") as Array).append([c, r, top])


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


## (P2-655, owner 2026-11-28: the Lal Mandir's spires "one flat even orange", the Diwan-i-Aam's pillars "flat salmon,
## every pillar lit the same") A part's wash from its own fittings: a recipe that sets `fit` in its flood
## ({key: strength, far, fit: 1}) has its level 0 stone lit by each uplight in reach of the part (lib_surface
## `flood_lamp`): by the face's turn to the lamp, its distance and the beam, so recesses, tops under an uplight and the
## far side of a colonnade go dark. Without `fit`, or with no fitting in reach, the even wash up the face.
## The reach of a fitting past the part's box (m; the shader's light is gone by 32 m), the beam's edge (degrees off
## its axis) and the most fittings a part reads (material_library.gd FLOOD_LAMPS_MAX).
const FIT_REACH_M := 24.0
const FIT_EDGE_DEG := 42.0
const FIT_MAX := 64


## Writes the library options of a floodlit part's stone (`flood`, and `flood_lamps` for a recipe with `fit`): `box` the
## part mesh's box, `verts` its stone's vertices, `fittings` the landmark's (note_fitting), all in the landmark's frame.
static func flood_opts(opts: Dictionary, strength: float, box: AABB, fl: Variant, fittings: Array, verts := PackedVector3Array(), occluders := []) -> void:
	var d: Dictionary = fl if fl is Dictionary else {}
	# (P2-675) a part's own wash colour ({tint: [r, g, b]}; lib_surface `flood_tint`): the material's otherwise
	if d.has("tint"):
		opts["flood_tint"] = d["tint"]
	opts["flood"] = [strength, snappedf(box.position.y, 0.01), snappedf(box.end.y, 0.01), float(d.get("out", 0.0))]
	if float(d.get("fit", 0.0)) > 0.0:
		var lamps := lamps_for(fittings, box, verts)
		if not lamps.is_empty():
			opts["flood_lamps"] = lamps
			# (P2-661) the piers between a lamp and the stone behind them hold its light back (lib_surface flood_shadow)
			var sm := shadow_map(lamps, occluders)
			if sm != null:
				opts["flood_shadow"] = sm


## The uplights (aim not turned down) within FIT_REACH_M of the part (its stone's vertices `verts`, a sample of them, or
## its `box` without), nearest first, at most FIT_MAX: each [x, y, z, strength, aim x, y, z, cos of the beam's edge],
## the light's point a hand out of the lens. (A part of the fort's inside holds several buildings: its box holds the
## lamps of all of them, so the vertices say which stone a lamp is near.)
static func lamps_for(fittings: Array, box: AABB, verts := PackedVector3Array()) -> Array:
	var near: Array = []
	var step := maxi(1, verts.size() / 600)
	for f: Array in fittings:
		var lens: Vector3 = f[0]
		var aim: Vector3 = (f[1] as Vector3).normalized()
		if aim.y < -0.2:
			continue
		var d := lens.distance_to(lens.clamp(box.position, box.end))
		if d <= FIT_REACH_M and not verts.is_empty():
			var best := INF
			for k in range(0, verts.size(), step):
				best = minf(best, lens.distance_squared_to(verts[k]))
			d = sqrt(best)
		if d <= FIT_REACH_M:
			var deg := float(f[7]) if f.size() > 7 and float(f[7]) > 0.0 else FIT_EDGE_DEG
			near.append([d, lens + aim * 0.25, aim, float(f[6]) if f.size() > 6 else 1.0, cos(deg_to_rad(deg))])
	near.sort_custom(func(a: Array, b: Array) -> bool: return float(a[0]) < float(b[0]))
	var out: Array = []
	for n: Array in near.slice(0, FIT_MAX):
		var p: Vector3 = n[1]
		var a: Vector3 = n[2]
		out.append([snappedf(p.x, 0.01), snappedf(p.y, 0.01), snappedf(p.z, 0.01), snappedf(float(n[3]), 0.01), snappedf(a.x, 0.001), snappedf(a.y, 0.001), snappedf(a.z, 0.001), snappedf(float(n[4]), 0.001)])
	return out


## (P2-661) The bins of a lamp's shadow map round its foot (lib_surface flood_shadow: one row a lamp, SHADOW_BINS
## across the full turn) and the reach of an occluder past which it casts none (m; the wash is gone by 32 m).
const SHADOW_BINS := 512
const SHADOW_REACH_M := 32.0
## A bin with no occluder: its distance (m) and top.
const SHADOW_NONE := 10000.0


## A fit wash's shadow map: per lamp (a row, the order of `lamps`, lamps_for) and per bearing round it in the ground
## plane (a column; the bearing atan2(dz, dx) from -PI to PI), two occluders: the nearest (R its front's distance in m,
## G the slope of the line from the lamp over its top, rise over run) and the one whose top stands highest over the
## lamp's view (B, A the same; a pier behind a low plinth's edge). The stone past an occluder at that bearing whose
## slope from the lamp is under the occluder's is in its shadow. Null when no occluder stands within reach of any lamp.
static func shadow_map(lamps: Array, occluders: Array) -> ImageTexture:
	if lamps.is_empty() or occluders.is_empty():
		return null
	var img := Image.create(SHADOW_BINS, lamps.size(), false, Image.FORMAT_RGBAH)
	img.fill(Color(SHADOW_NONE, -SHADOW_NONE, SHADOW_NONE, -SHADOW_NONE))
	var any := false
	for i in lamps.size():
		var lp := Vector2(float(lamps[i][0]), float(lamps[i][2]))
		var ly := float(lamps[i][1])
		for o: Array in occluders:
			var c := Vector2((o[0] as Vector3).x, (o[0] as Vector3).z)
			var r := float(o[1])
			var dv := c - lp
			var d := dv.length()
			if d > SHADOW_REACH_M or d < r + 0.05:
				continue
			var front := d - r
			var slope := (float(o[2]) - ly) / maxf(front, 0.05)
			if slope <= -1.0:
				continue
			var ang := atan2(dv.y, dv.x)
			var half := asin(clampf(r / d, 0.0, 1.0))
			var k0 := floori(((ang - half) / TAU + 0.5) * SHADOW_BINS)
			var k1 := floori(((ang + half) / TAU + 0.5) * SHADOW_BINS)
			for k in range(k0, k1 + 1):
				var kk := posmod(k, SHADOW_BINS)
				var px := img.get_pixel(kk, i)
				if px.r > front:
					px.r = front
					px.g = slope
				if slope > px.a:
					px.b = front
					px.a = slope
				img.set_pixel(kk, i, px)
				any = true
	return ImageTexture.create_from_image(img) if any else null


## (P2-661) The occluders along a plinth's edge (`ring` its outline in the landmark's frame, `top` its top): discs
## `step` m apart, each set in from the edge by its radius so its front is the edge. The floods on the ground below
## a raised hall light its piers' heads, not the floor and the back wall behind the plinth's lip.
static func note_edge(m: Object, ring: PackedVector2Array, top: float, step := 0.5, r := 0.5) -> void:
	if ring.size() < 3:
		return
	var turn := 1.0 if Geometry2D.is_polygon_clockwise(ring) else -1.0
	for k in ring.size():
		var a := ring[k]
		var b := ring[(k + 1) % ring.size()]
		var len := a.distance_to(b)
		if len < 0.5:
			continue
		var d := (b - a) / len
		var inn := -Vector2(-d.y, d.x) * turn
		if Geometry2D.is_point_in_polygon((a + b) * 0.5 + inn * 0.3, ring) == false:
			inn = -inn
		var n := maxi(1, ceili(len / step))
		for q in n + 1:
			var p := a + d * (len * q / n) + inn * r
			note_occluder(m, Vector3(p.x, top, p.y), r, top)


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
	var bulbs := StringLights.attach(root, r)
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
	night.bulbs = bulbs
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


## The spill decal of one fitting: a square box round its pool (the fitting's foot, POOL_TOWARD m toward its face but
## not past half the way), the texture's v running out from the face. Its texture: the round pool (spill_texture).
static func _spill(root: Node3D, lens: Vector3, aim: Vector3, kind: int, to_face: float, share := 1.0, reach := 1.0) -> Decal:
	var to := Vector3(aim.x, 0.0, aim.z)
	to = to.normalized() if to.length() > 0.05 else Vector3.FORWARD
	# (P2-462) the decal's +X: up cross out (-to), so X, up and out are a right-handed turn of the decal's frame (it
	# projects down its -Y); UP.cross(to) negated the basis, a mirror (city_mirror). The pool is round: any turn will do.
	var along := Vector3.UP.cross(-to).normalized()
	var d := Decal.new()
	d.name = "FloodSpill"
	d.texture_emission = spill_texture()
	d.albedo_mix = 0.0
	d.modulate = SPILL_COLOR
	var side := 2.0 * pool_radius(kind, reach) / POOL_EDGE
	d.size = Vector3(side, SPILL_H, side)
	var foot := lens - Vector3.UP * 0.4
	d.transform = Transform3D(Basis(along, Vector3.UP, -to), foot + to * minf(POOL_TOWARD, maxf(to_face, 0.0) * 0.5))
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


## A fitting's pool radius (m, where its light is gone): a gate's plinth throws a wider one; `reach` scales it.
static func pool_radius(kind: int, reach := 1.0) -> float:
	return (GATE_POOL_R if kind == 1 else POOL_R) * reach


## The pool's light at `x` = the distance from its middle over its radius (1 at the middle, 0 from x 1 on): a smooth
## bell, (1 - x^2)^3, its slope 0 at the middle and at the edge (no rim, no step), a touch dimmer right under the
## housing (its own shadow).
static func pool(x: float) -> float:
	if x >= 1.0:
		return 0.0
	var k := 1.0 - x * x
	return k * k * k * (1.0 - 0.12 * exp(-pow(x / 0.12, 2.0)))


## The spill's emission: the round pool (pool()) over the box, gone at POOL_EDGE of its half side and black from there
## to every edge.
static func spill_texture() -> ImageTexture:
	if _spill_tex == null:
		var n := 128
		var img := Image.create(n, n, false, Image.FORMAT_RGB8)
		for y in n:
			var v := (float(y) + 0.5) / float(n) * 2.0 - 1.0
			for x in n:
				var u := (float(x) + 0.5) / float(n) * 2.0 - 1.0
				var c := pool(sqrt(u * u + v * v) / POOL_EDGE)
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
	## (P2-675) the landmark's string lights (string_lights.gd), or null
	var bulbs: MultiMeshInstance3D = null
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
		if bulbs != null:
			bulbs.visible = n > 0.02
		for d: Decal in spills:
			d.visible = n > 0.02
			d.emission_energy = float(d.get_meta("e", SPILL_E)) * n

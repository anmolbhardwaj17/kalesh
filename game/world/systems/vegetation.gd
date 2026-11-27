## Streamed system: the trees, shrubs, hedges and flower beds of a tile (P2-037). From the committed planting
## (game/data/vegetation/<id>.json, written by tools/vegetation/build.mjs on the baked tiles: species and placement by
## area profile, OSM trees, never on a road, a footpath or in a building). Per 62.5 m cell one MultiMesh of trees
## (one mesh, three levels of detail, the crown deformed per instance into its species), one of shrubs and one of
## hedge and bed blocks, all on game/world/vegetation/foliage.gdshader (wind sway, leaf image, bark). Built on a
## worker thread, attached a few nodes a step. Trees cast shadows; shrubs and hedges only near.
## Also makes the lawn material (game/world/vegetation/lawn.gdshader: mowing stripes, worn edges, dry patches)
## that world_stream.gd puts on the tiles' lawns.
extends RefCounted

const Meshes := preload("res://world/vegetation/plant_meshes.gd")
const Crowns := preload("res://world/vegetation/crowns.gd")
const AssetImages := preload("res://core/asset_images.gd")
const FOLIAGE := preload("res://world/vegetation/foliage.gdshader")
const LAWN := preload("res://world/vegetation/lawn.gdshader")
const NOISE := "res://world/kits/textures/kit_noise.png"
const DIR := "res://data/vegetation/"
const CELL_M := 62.5
## Visibility ranges (m): shrubs and hedge blocks fade out; trees stay to the edge of the loaded ring.
const TREE_M := 900.0
const BUSH_M := 140.0
const BOX_M := 170.0
## Tree shadows are drawn to this distance (per 62.5 m cell, from the cell's middle).
const SHADOW_M := 220.0
const NODES_PER_STEP := 2
## Bush kinds drawn as blocks (index.json bushes), and the bloom code per kind (foliage.gdshader flower()). Hedges are
## rows of low clipped shrubs and marigold beds low leafy mounds in flower since P2-021 (owner 2026-11-15: the cube
## blocks read as blockout at player height); nothing is drawn as a block now.
const BOX_KINDS: Array[String] = []
const BLOOM := {"oleander": 1.0, "bougainvillea": 2.0, "hibiscus": 3.0, "marigold": 4.0}
## The tree mesh's crown radius at scale 1 (plant_meshes.gd CROWN_R.x) and height.
const CROWN_X := 4.5
## (P2-430, the look judge: "the lamp head is buried in the tree crown and lights the leaves bright green") A tree keeps
## its crown CLEAR_M off every street lamp head set_clear() names, as Delhi's road gangs prune round the lamps: its crown
## is cut back at the sides or the tree is kept lower (TRIM_MARGIN more, for the wind sway); never under MIN_KEEP of its
## width or height. A tree that cannot keep clear that way is left out (a lamp mast stands where it grew).
const CLEAR_M := 1.0
const TRIM_MARGIN := 0.35
const MIN_KEEP := 0.55
## How far round a head a tree is looked at (m).
const CLEAR_NEAR_M := 16.0
## (P2-436) Crown forms per species: a tree's form (its planting's t[7], tools/vegetation/forms.ts) moves the leaf masses
## of its crown, leans it and tints it (foliage.gdshader); a shrub's form (b[6]) moves its sprays and its width (b[7])
## widens it. FORMS forms each; a shrub carries its form in its draw (INSTANCE_CUSTOM.z, its own w is the bloom).
const FORMS := 16
## (P2-430) The trees draw on their own visual layer, which the street lamps' lights and pool decals leave out
## (street_lamp_meshes.gd LEAF_LAYER): a cut-off LED optic lights the road under it, not the crown beside it (the judge:
## "a blown white patch in a tree crown over a lamp", "median trees round the masts glow too green").
const TREE_LAYER := 2

var id := "vegetation"
var lane := "mesh"
var exclusive := true
var per_frame := 0
var budget_ms := 0.3
var root: Node3D
var index := {}
var species: Array = []
var bushes: Array = []
var tiles := {}
var material: ShaderMaterial
var tree_mesh: ArrayMesh
var tree_shadow: ArrayMesh
## (P2-436) the tree mesh, its shadow stand-in and its crown extent per crown build (Crowns.BUILDS); tree_mesh, tree_shadow
## and crown stay the broad build's
var tree_meshes: Array[ArrayMesh] = []
var tree_shadows: Array[ArrayMesh] = []
var crowns: Array[Vector3] = []
## the crown build of each species (index.json species `build`)
var species_build := PackedInt32Array()
var bush_mesh: ArrayMesh
var box_mesh: ArrayMesh
var live := 0
var trees := 0
var plants := 0
var nodes := 0
var bake_hash := ""
## (P2-430) the crown of the tree mesh at scale 1 before its species deform: [radius, lowest y, highest y] of its leaf
## cards (crown_extent), the lamp heads the crowns keep clear of (world metres, set_clear) and the attached tiles' parts.
var crown := Vector3(CROWN_X, 4.6, 11.4)
var _clear := PackedVector3Array()
var _parts: Array = []
## trees cut back and left out by the last trims (info)
var trimmed := 0
var dropped := 0


## (P2-436 round 2) Puts the player's camera position into the foliage material every frame (foliage.gdshader
## view_pos): the shadow pass sees the sun, so the trees' shadow stand-ins pick their level by this instead.
class Eye extends Node:
	var mat: ShaderMaterial

	func _process(_delta: float) -> void:
		var cam := get_viewport().get_camera_3d() if get_viewport() != null else null
		if cam != null and mat != null:
			mat.set_shader_parameter("view_pos", cam.global_position)


## `bake` is the tile folder's bake hash: planting made for other tiles still draws, with a warning.
func _init(parent: Node3D, bake := "") -> void:
	root = parent
	index = load_index()
	tiles = index.get("tiles", {})
	species = index.get("species", [])
	bushes = index.get("bushes", [])
	bake_hash = str(index.get("bakeHash", ""))
	if bake != "" and bake_hash != "" and bake != bake_hash:
		push_warning("vegetation: planted on bake %s, the tiles are %s; rerun npm run vegetation" % [bake_hash, bake])
	material = ShaderMaterial.new()
	material.shader = FOLIAGE
	material.set_shader_parameter("leaf_tex", ImageTexture.create_from_image(leaf_atlas()))
	material.set_shader_parameter("noise_tex", load(NOISE))
	# (P2-436) the owner's bark image when delivered; the noise bark until then
	var bark := AssetImages.texture(BARK, 1024)
	if bark != null:
		material.set_shader_parameter("bark_tex", bark)
	material.set_shader_parameter("bark_tex_on", 1.0 if bark != null else 0.0)
	material.set_shader_parameter("crown_foot", Meshes.TRUNK_TOP)
	# (P2-436 round 2) the per tree level pick's distances, and the leaf litter on the soil of a tree pit
	material.set_shader_parameter("lod_near_m", Meshes.MID_M)
	material.set_shader_parameter("lod_far_m", Meshes.FAR_M)
	material.set_shader_parameter("shadow_lod_m", Meshes.SHADOW_FAR_M)
	var eye := Eye.new()
	eye.name = "VegEye"
	eye.mat = material
	root.add_child(eye)
	var litter := AssetImages.texture(LITTER, 1024)
	if litter != null:
		material.set_shader_parameter("litter_tex", litter)
	material.set_shader_parameter("litter_tex_on", 1.0 if litter != null else 0.0)
	for k in Crowns.BUILDS.size():
		tree_meshes.append(Crowns.tree(k, material))
		tree_shadows.append(Crowns.tree(k, material, true))
		crowns.append(crown_extent(tree_meshes[k]))
	tree_mesh = tree_meshes[0]
	tree_shadow = tree_shadows[0]
	crown = crowns[0]
	for sp: Variant in species:
		species_build.append(Crowns.build_of(str((sp as Dictionary).get("build", "broad")) if typeof(sp) == TYPE_DICTIONARY else "broad"))
	bush_mesh = Meshes.bush(material)
	box_mesh = Meshes.box(material)


## (P2-436) The leaf atlas (plant_meshes.gd leaf_image plus crowns.gd paint_cells, 1024 x 512, mipmapped). Painting it
## takes about 0.4 s, so it is kept in the user cache once made (ATLAS_CACHE, its name carries the version: bump it when
## the painting changes) and read from there on later boots.
const ATLAS_CACHE := "user://cache/leaf_atlas_v4%s.png"
## (P2-436) the owner's neem leaf cards (crowns.gd owner_cells) when delivered; the painted sprays until then
const NEEM_CARDS := "tex_leaf_card_neem"
## (P2-436) the owner's bark image (foliage.gdshader bark_tex), the noise bark until it is delivered
const BARK := "tex_bark_neem"
## (P2-436 round 2) fallen leaves on dusty earth (foliage.gdshader litter_tex: the soil of a tree pit), the plain soil
## until it is delivered
const LITTER := "tex_leaf_litter_dust"


static func leaf_atlas() -> Image:
	var own := AssetImages.find(NEEM_CARDS)
	# (the owner file's time in the name: a redelivered image is painted in again)
	var file := ATLAS_CACHE % (("_own%d" % FileAccess.get_modified_time(own)) if own != "" else "")
	if FileAccess.file_exists(file):
		var cached := Image.load_from_file(file)
		if cached != null and cached.get_width() == 1024 and cached.get_height() == 512:
			cached.convert(Image.FORMAT_RGBA8)
			cached.generate_mipmaps()
			return cached
	var img := Crowns.paint_cells(Meshes.leaf_image())
	if own != "":
		var src := Image.load_from_file(own)
		if src != null and not src.is_empty():
			img = Crowns.owner_cells(img, src)
	DirAccess.make_dir_recursive_absolute(file.get_base_dir())
	if img.save_png(file) != OK:
		push_warning("vegetation: could not keep the leaf atlas in %s" % file)
	img.generate_mipmaps()
	return img


static func load_index() -> Dictionary:
	var f := DIR + "index.json"
	if not FileAccess.file_exists(f):
		return {}
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(f))
	return d if typeof(d) == TYPE_DICTIONARY else {}


## The lawn material (lawn.gdshader) for the tiles' lawn, bed and moat ground, reading the plot pass's cover image for
## the worn edges when `ground` (PlotDress.ground_materials) has it.
static func lawn_material(ground: Dictionary) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = LAWN
	m.set_shader_parameter("noise_tex", load(NOISE))
	var g: ShaderMaterial = ground.get("ground", null)
	if g != null:
		m.set_shader_parameter("cover_field", g.get_shader_parameter("cover_field"))
		m.set_shader_parameter("cover_code", g.get_shader_parameter("cover_code"))
		m.set_shader_parameter("cover_rect", g.get_shader_parameter("cover_rect"))
		m.set_shader_parameter("has_cover", true)
	return m


## The moat's grass bank (P2-440 round 2): a copy of the lawn material (`lawn_material`) drawn rough (lawn.gdshader
## `wild`: no mowing stripes, a duller green, dry patches, clumps and the near turf layer).
static func moat_material(lawn: ShaderMaterial) -> ShaderMaterial:
	var m := lawn.duplicate() as ShaderMaterial
	m.set_shader_parameter("wild", 1.0)
	return m


## The hero lawns that get the near turf layer (lawn.gdshader `hero_lawn`, P2-083): landmark id -> lawn radius in m
## from the landmark's position. Only CP Central Park (the lawn inside the Inner Circle road, whose block faces stand
## 116 m out): the board's cp_park_d15 read flat at the player's feet.
const HERO_LAWNS := {"cp_circle": 105.0}


## Turns the near turf layer of `m` (lawn_material) on for the first hero lawn among the folder's landmarks.
static func set_hero_lawn(m: ShaderMaterial, landmarks: Array) -> void:
	for lm: Variant in landmarks:
		if typeof(lm) != TYPE_DICTIONARY or not HERO_LAWNS.has(str(lm.get("id", ""))):
			continue
		var pos: Array = lm.get("pos", [])
		if pos.size() >= 3:
			m.set_shader_parameter("hero_lawn", Vector4(float(pos[0]), float(pos[2]), float(HERO_LAWNS[str(lm.id)]), 1.0))
			return


static func _hex(s: String) -> Color:
	return Color(s) if s.begins_with("#") else Color(0.3, 0.42, 0.2)


func prepare(tile: Dictionary) -> Variant:
	var tid := "%d_%d" % [tile.key.x, tile.key.y]
	var part := {"groups": [], "trees": 0, "plants": 0, "nodes": [], "next": 0, "origin": tile.get("origin", Vector3.ZERO)}
	if not tiles.has(tid):
		return part
	var path := DIR + "%s.json" % tid
	if not FileAccess.file_exists(path):
		return part
	var rec: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if typeof(rec) != TYPE_DICTIONARY:
		return part
	var made := _cells_of(rec)
	var cells: Dictionary = made.cells
	part.trees = made.trees
	part.plants = made.plants
	var stride := 20
	for key: int in cells:
		var lists: Array = cells[key]
		# lists: 0 broad trees, 1 shrubs, 2 hedge blocks, 3 neem trees, 4 arjun trees (P2-436: one MultiMesh per crown build)
		for li in 5:
			var buf: PackedFloat32Array = lists[li]
			if buf.is_empty():
				continue
			var slot := li if li < 3 else 0
			var bi := 0 if li < 3 else li - 2
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.use_colors = true
			mm.use_custom_data = true
			mm.mesh = [tree_meshes[bi], bush_mesh, box_mesh][slot]
			mm.instance_count = buf.size() / stride
			mm.buffer = buf
			# (P2-430) the trees keep their planted buffer: a trim is made from it again each time the lamps move
			part.groups.append({"mm": mm, "slot": slot, "cell": key, "build": bi, "orig": buf if slot == 0 else PackedFloat32Array()})
			if slot == 0:
				# the trees' shadow stand-in: the same instances, fewer cards, shadows only, near only
				var sm := MultiMesh.new()
				sm.transform_format = MultiMesh.TRANSFORM_3D
				sm.use_colors = true
				sm.use_custom_data = true
				sm.mesh = tree_shadows[bi]
				sm.instance_count = mm.instance_count
				sm.buffer = buf
				part.groups.append({"mm": sm, "slot": 3, "cell": key, "build": bi, "orig": PackedFloat32Array()})
	return part


## The instance buffers of one tile's planting record, per 62.5 m cell: {cells: {cell: [broad trees, shrubs, hedge
## blocks, neem trees, arjun trees]} (20 floats an instance: transform, colour, custom), trees, plants}.
func _cells_of(rec: Dictionary) -> Dictionary:
	var cells := {}
	var n_trees := 0
	var n_plants := 0
	for t: Array in rec.get("t", []):
		var si := clampi(int(t[0]), 0, species.size() - 1)
		var sp: Dictionary = species[si]
		var x := float(t[1])
		var z := float(t[3])
		var h := float(t[5])
		var s := h / Meshes.HEIGHT
		var spread := float(t[6]) / (CROWN_X * s)
		var leaf := _hex(str(sp.get("leaf", "")))
		var bark := _hex(str(sp.get("bark", "")))
		var draw := fposmod(sin(x * 12.9898 + z * 78.233) * 43758.5453, 1.0)
		var xf := Transform3D(Basis(Vector3.UP, float(t[4])).scaled(Vector3(s, s, s)), Vector3(x, float(t[2]), z))
		# (P2-436) the tree's crown form (t[7]; planting older than its forms: one from the draw)
		var form := float(int(t[7]) % FORMS) if t.size() > 7 else floorf(draw * FORMS)
		var bi: int = species_build[si] if si < species_build.size() else 0
		_put(cells, _cell(x, z), 0 if bi == 0 else 2 + bi, xf, Color(leaf.r, leaf.g, leaf.b, bark.get_luminance()), Color(spread, float(sp.get("tall", 1.0)), draw, form))
		n_trees += 1
	for b: Array in rec.get("b", []):
		var bk: Dictionary = bushes[clampi(int(b[0]), 0, bushes.size() - 1)]
		var kind := str(bk.get("id", ""))
		var x := float(b[1])
		var z := float(b[3])
		var h := float(b[5])
		var leaf := _hex(str(bk.get("leaf", "")))
		var draw := fposmod(sin(x * 12.9898 + z * 78.233) * 43758.5453, 1.0)
		# (P2-436) the shrub's form (b[6]) rides in its draw (the shader reads floor(draw * FORMS)), its width (b[7]) widens it
		var bform := int(b[6]) % FORMS if b.size() > 6 else int(draw * FORMS)
		draw = (float(bform) + fposmod(draw * 7.31, 1.0) * 0.98 + 0.01) / float(FORMS)
		var widen := clampf(float(b[7]), 0.6, 1.6) if b.size() > 7 else 1.0
		var bloom := 0.0
		if BLOOM.has(kind):
			bloom = float(BLOOM[kind]) + clampf(float(bk.get("bloom", 0.0)), 0.0, 0.95)
		var basis := Basis(Vector3.UP, float(b[4]))
		var slot := 1
		if kind in BOX_KINDS:
			slot = 2
			# flower beds: blocks that overlap the next one by a third
			basis = basis.scaled(Vector3(1.45, h, 1.0))
		else:
			var w := float(bk.get("wide", 1.0))
			# a hedge plant is spread wide so the row's shrubs (1.3 m apart) close into one clipped hedge
			if kind == "hedge":
				w = 2.0
			elif kind == "marigold":
				w = 1.7
			var sc := h / 1.1
			basis = basis.scaled(Vector3(sc * w * widen, sc, sc * w * widen))
		_put(cells, _cell(x, z), slot, Transform3D(basis, Vector3(x, float(b[2]), z)), Color(leaf.r, leaf.g, leaf.b, 0.5), Color(1.0, 1.0, draw, bloom))
		n_plants += 1
	return {"cells": cells, "trees": n_trees, "plants": n_plants}


## For the tests (test_vegetation.gd): the buffers of a record as {Vector2i(cell, list): buffer}.
func _bufs_of(rec: Dictionary) -> Dictionary:
	var out := {}
	var cells: Dictionary = _cells_of(rec).cells
	for key: int in cells:
		for li in 5:
			if not (cells[key][li] as PackedFloat32Array).is_empty():
				out[Vector2i(key, li)] = cells[key][li]
	return out


static func _cell(x: float, z: float) -> int:
	return clampi(int(floor(x / CELL_M)), 0, 3) * 4 + clampi(int(floor(z / CELL_M)), 0, 3)


static func _put(cells: Dictionary, key: int, slot: int, xf: Transform3D, col: Color, cu: Color) -> void:
	if not cells.has(key):
		cells[key] = [PackedFloat32Array(), PackedFloat32Array(), PackedFloat32Array(), PackedFloat32Array(), PackedFloat32Array()]
	var lists: Array = cells[key]
	var buf: PackedFloat32Array = lists[slot]
	lists[slot] = null
	var b := xf.basis
	buf.append_array(PackedFloat32Array([b.x.x, b.y.x, b.z.x, xf.origin.x, b.x.y, b.y.y, b.z.y, xf.origin.y, b.x.z, b.y.z, b.z.z, xf.origin.z,
		col.r, col.g, col.b, col.a, cu.r, cu.g, cu.b, cu.a]))
	lists[slot] = buf


## A few MultiMesh nodes a step (a dense tile spreads its nodes over frames).
func attach(tile: Dictionary, part: Variant) -> bool:
	var at := int(part.get("next", 0))
	if at == 0 and not _clear.is_empty():
		_trim_part(part)
	var end := mini(at + NODES_PER_STEP, part.groups.size())
	for k in range(at, end):
		var g: Dictionary = part.groups[k]
		var mi := MultiMeshInstance3D.new()
		mi.name = "Veg_%d_%d_%d_%d_%d" % [g.slot, g.cell, tile.key.x, tile.key.y, int(g.get("build", 0))]
		mi.multimesh = g.mm
		mi.position = tile.origin
		# the crown deform and the wind reach past the mesh's own box
		mi.extra_cull_margin = 6.0
		var slot := int(g.slot)
		mi.visibility_range_end = [TREE_M, BUSH_M, BOX_M, SHADOW_M][slot]
		mi.visibility_range_end_margin = mi.visibility_range_end * 0.1
		mi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF if slot != 3 else GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED
		# trees cast through their shadow stand-in (slot 3), shrubs not at all, hedge blocks themselves
		if slot == 0:
			mi.layers = TREE_LAYER
		if slot == 0 or slot == 1:
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		elif slot == 3:
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY
		root.add_child(mi)
		part.nodes.append(mi)
	part["next"] = end
	if end < part.groups.size():
		return false
	live += 1
	trees += int(part.trees)
	plants += int(part.plants)
	nodes += part.nodes.size()
	part["on"] = true
	_parts.append(part)
	return true


func dispose(_tile: Dictionary, part: Variant) -> bool:
	_parts.erase(part)
	if part.get("on", false):
		part["on"] = false
		live -= 1
		trees -= int(part.trees)
		plants -= int(part.plants)
		nodes -= part.nodes.size()
	for n: Node in part.nodes:
		if is_instance_valid(n):
			if n.is_inside_tree():
				n.free()
			else:
				n.queue_free()
	part.nodes.clear()
	part.groups = []
	return true


func info() -> Dictionary:
	return {"tiles": live, "trees": trees, "plants": plants, "nodes": nodes, "bakeHash": bake_hash, "clearHeads": _clear.size(), "trimmed": trimmed, "dropped": dropped}


## (P2-430) The street lamp heads the tree crowns keep clear of (world metres; game/render/street_lamps.gd calls it when
## it places its lamps). Every attached tile is trimmed again from its planted buffer.
func set_clear(points: PackedVector3Array) -> void:
	if points == _clear:
		return
	_clear = points
	trimmed = 0
	dropped = 0
	for part: Dictionary in _parts:
		_trim_part(part)


## Trims the trees of one tile's part round the heads (from each group's planted buffer; the shadow stand-in of the
## same cell takes the same buffer). (P2-517) A group is trimmed only by the heads within CLEAR_NEAR_M of its trees'
## box, and again only when those heads change: the lamp rig names its zone's heads again on every placement (every
## 60 m of a drive), and trimming every tree of every attached tile against every head each time took 32 to 49 ms
## in one frame at the golden street; a head further than CLEAR_NEAR_M from every tree of a group changes nothing.
func _trim_part(part: Dictionary) -> void:
	var origin: Vector3 = part.get("origin", Vector3.ZERO)
	var shadows := {}
	for g: Dictionary in part.groups:
		if int(g.slot) == 3:
			shadows[int(g.cell) * 8 + int(g.get("build", 0))] = g
	for g: Dictionary in part.groups:
		if int(g.slot) != 0:
			continue
		var orig: PackedFloat32Array = g.orig
		if not g.has("reach"):
			g["reach"] = reach_of(orig)
			g["near"] = PackedVector3Array()
			g["cut"] = Vector2i.ZERO
		var reach: Rect2 = g.reach
		var near := PackedVector3Array()
		for h in _clear:
			var q := h - origin
			if reach.has_point(Vector2(q.x, q.z)):
				near.append(q)
		if near == (g.near as PackedVector3Array):
			trimmed += (g.cut as Vector2i).x
			dropped += (g.cut as Vector2i).y
			continue
		g.near = near
		var sk := int(g.cell) * 8 + int(g.get("build", 0))
		var out := trim_buffer(orig, near, crowns[int(g.get("build", 0))])
		var buf: PackedFloat32Array = out.buf
		g.cut = Vector2i(int(out.trimmed), int(out.dropped))
		trimmed += int(out.trimmed)
		dropped += int(out.dropped)
		if (g.mm as MultiMesh).buffer != buf:
			(g.mm as MultiMesh).buffer = buf
			if shadows.has(sk):
				(shadows[sk].mm as MultiMesh).buffer = buf


## (P2-517) The box (x, z in the buffer's frame) of a planted buffer's trees grown by CLEAR_NEAR_M: a head outside it is
## CLEAR_NEAR_M or more from every tree, which trim_buffer passes by.
static func reach_of(orig: PackedFloat32Array) -> Rect2:
	if orig.size() < 20:
		return Rect2()
	var lo := Vector2(orig[3], orig[11])
	var hi := lo
	for i in orig.size() / 20:
		var k := i * 20
		lo = lo.min(Vector2(orig[k + 3], orig[k + 11]))
		hi = hi.max(Vector2(orig[k + 3], orig[k + 11]))
	return Rect2(lo, hi - lo).grow(CLEAR_NEAR_M)


## The leaf crown of a tree mesh at scale 1, before the species deform: [radius round the trunk, lowest y, highest y]
## of the vertices with a crown weight (UV2.y) over 0.5.
static func crown_extent(mesh: ArrayMesh) -> Vector3:
	var a := mesh.surface_get_arrays(0)
	var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var w: PackedVector2Array = a[Mesh.ARRAY_TEX_UV2]
	var r := 0.0
	var y0 := INF
	var y1 := -INF
	for i in v.size():
		if i < w.size() and w[i].y > 0.5:
			r = maxf(r, Vector2(v[i].x, v[i].z).length())
			y0 = minf(y0, v[i].y)
			y1 = maxf(y1, v[i].y)
	return Vector3(r, y0, y1) if r > 0.0 else Vector3(CROWN_X, 4.6, 11.4)


## The crown of one tree instance (a buffer of 20 floats an instance from `i`, `ext` the mesh's crown_extent): {c (the
## middle of its crown, the buffer's frame), rh (the horizontal radius), rv (half its height), base (the foot's y)}. The
## species deform of foliage.gdshader: the crown's xz times custom.x, its height over the trunk top times custom.y.
static func crown_of(buf: PackedFloat32Array, i: int, ext: Vector3) -> Dictionary:
	var k := i * 20
	var s := Vector3(buf[k], buf[k + 4], buf[k + 8]).length()
	var cx := maxf(buf[k + 16], 0.2)
	var cy := maxf(buf[k + 17], 0.2)
	var foot := Meshes.TRUNK_TOP
	var lo := foot + (ext.y - foot) * cy
	var hi := foot + (ext.z - foot) * cy
	var o := Vector3(buf[k + 3], buf[k + 7], buf[k + 11])
	return {"c": o + Vector3.UP * (lo + hi) * 0.5 * s, "rh": ext.x * cx * s, "rv": (hi - lo) * 0.5 * s, "base": o.y, "s": s}


## True when the point `p` lies within `clear` metres of the crown `cr` (crown_of: an ellipsoid grown by `clear`).
static func within(cr: Dictionary, p: Vector3, clear: float) -> bool:
	var c: Vector3 = cr.c
	var dh := Vector2(p.x - c.x, p.z - c.z).length() / (float(cr.rh) + clear)
	var dv := (p.y - c.y) / (float(cr.rv) + clear)
	return dh * dh + dv * dv < 1.0


## The trees of a buffer trimmed clear of the heads `heads` (the buffer's frame): {buf, trimmed, dropped}. A tree a head
## comes within CLEAR_M + TRIM_MARGIN of is cut back at the sides (custom.x) or kept lower (its scale, the crown's width
## in metres kept), whichever keeps more of it, at least MIN_KEEP of either; failing both it is left out (scale 0).
static func trim_buffer(orig: PackedFloat32Array, heads: PackedVector3Array, ext: Vector3) -> Dictionary:
	var out := {"buf": orig, "trimmed": 0, "dropped": 0}
	if heads.is_empty() or orig.is_empty():
		return out
	var buf := orig.duplicate()
	var clear := CLEAR_M + TRIM_MARGIN
	var changed := false
	for i in orig.size() / 20:
		var k := i * 20
		var cr := crown_of(buf, i, ext)
		var near: Array[Vector3] = []
		for h in heads:
			if Vector2(h.x - buf[k + 3], h.z - buf[k + 11]).length() < CLEAR_NEAR_M:
				near.append(h)
		if near.is_empty():
			continue
		var hit := false
		for h in near:
			if within(cr, h, clear):
				hit = true
		if not hit:
			continue
		# the side cut: the widest crown no head comes into
		var kx := 1.0
		for h in near:
			var dv := (h.y - (cr.c as Vector3).y) / (float(cr.rv) + clear)
			if absf(dv) >= 1.0:
				continue
			var dh := Vector2(h.x - (cr.c as Vector3).x, h.z - (cr.c as Vector3).z).length()
			kx = minf(kx, maxf(dh / sqrt(1.0 - dv * dv) - clear, 0.0) / maxf(float(cr.rh), 0.01))
		# the lower tree: its crown top `clear` under every head over it, every head it would still reach kept under it
		var ks := 1.0
		var top := (cr.c as Vector3).y + float(cr.rv) - float(cr.base)
		for h in near:
			if within(cr, h, clear):
				ks = minf(ks, (h.y - clear - float(cr.base)) / maxf(top, 0.01))
		changed = true
		if kx >= MIN_KEEP and kx >= ks:
			buf[k + 16] = buf[k + 16] * kx
		elif ks >= MIN_KEEP:
			# scale the instance's basis; its crown's width in metres kept (custom.x over the scale)
			for j in [0, 1, 2, 4, 5, 6, 8, 9, 10]:
				buf[k + j] = buf[k + j] * ks
			buf[k + 16] = buf[k + 16] / ks
		else:
			for j in [0, 1, 2, 4, 5, 6, 8, 9, 10]:
				buf[k + j] = 0.0
			out.dropped = int(out.dropped) + 1
			continue
		# a head the first cut left inside (one cut for one head, the other for another): left out
		var cr2 := crown_of(buf, i, ext)
		for h in near:
			if within(cr2, h, CLEAR_M + TRIM_MARGIN * 0.5):
				for j in [0, 1, 2, 4, 5, 6, 8, 9, 10]:
					buf[k + j] = 0.0
				out.dropped = int(out.dropped) + 1
				break
		out.trimmed = int(out.trimmed) + 1
	if changed:
		out.buf = buf
	return out


## (P2-430, the lamp probe) For each point (world metres) the nearest crown's grown-ellipsoid test: [inside CLEAR_M of a
## crown (bool), the tree's crown middle] of the trees now drawn (the trimmed buffers).
func near_crowns(points: Array) -> Array:
	var out: Array = []
	for p: Vector3 in points:
		var hit := false
		var at := Vector3.INF
		for part: Dictionary in _parts:
			var origin: Vector3 = part.get("origin", Vector3.ZERO)
			for g: Dictionary in part.groups:
				if int(g.slot) != 0:
					continue
				var buf: PackedFloat32Array = (g.mm as MultiMesh).buffer
				var q := p - origin
				for i in buf.size() / 20:
					var k := i * 20
					if absf(buf[k + 3] - q.x) > 20.0 or absf(buf[k + 11] - q.z) > 20.0 or buf[k] == 0.0 and buf[k + 2] == 0.0:
						continue
					var cr := crown_of(buf, i, crowns[int(g.get("build", 0))])
					if within(cr, q, CLEAR_M):
						hit = true
						at = (cr.c as Vector3) + origin
		out.append([hit, at])
	return out

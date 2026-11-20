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
var bush_mesh: ArrayMesh
var box_mesh: ArrayMesh
var live := 0
var trees := 0
var plants := 0
var nodes := 0
var bake_hash := ""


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
	material.set_shader_parameter("leaf_tex", ImageTexture.create_from_image(Meshes.leaf_image()))
	material.set_shader_parameter("noise_tex", load(NOISE))
	material.set_shader_parameter("crown_foot", Meshes.TRUNK_TOP)
	tree_mesh = Meshes.tree(material)
	tree_shadow = Meshes.tree(material, true)
	bush_mesh = Meshes.bush(material)
	box_mesh = Meshes.box(material)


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
	var part := {"groups": [], "trees": 0, "plants": 0, "nodes": [], "next": 0}
	if not tiles.has(tid):
		return part
	var path := DIR + "%s.json" % tid
	if not FileAccess.file_exists(path):
		return part
	var rec: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if typeof(rec) != TYPE_DICTIONARY:
		return part
	# per cell: [trees, bushes, boxes] buffers of 20 floats an instance (transform, colour, custom)
	var cells := {}
	var stride := 20
	for t: Array in rec.get("t", []):
		var sp: Dictionary = species[clampi(int(t[0]), 0, species.size() - 1)]
		var x := float(t[1])
		var z := float(t[3])
		var h := float(t[5])
		var s := h / Meshes.HEIGHT
		var spread := float(t[6]) / (CROWN_X * s)
		var leaf := _hex(str(sp.get("leaf", "")))
		var bark := _hex(str(sp.get("bark", "")))
		var draw := fposmod(sin(x * 12.9898 + z * 78.233) * 43758.5453, 1.0)
		var xf := Transform3D(Basis(Vector3.UP, float(t[4])).scaled(Vector3(s, s, s)), Vector3(x, float(t[2]), z))
		_put(cells, _cell(x, z), 0, xf, Color(leaf.r, leaf.g, leaf.b, bark.get_luminance()), Color(spread, float(sp.get("tall", 1.0)), draw, 0.0))
		part.trees += 1
	for b: Array in rec.get("b", []):
		var bk: Dictionary = bushes[clampi(int(b[0]), 0, bushes.size() - 1)]
		var kind := str(bk.get("id", ""))
		var x := float(b[1])
		var z := float(b[3])
		var h := float(b[5])
		var leaf := _hex(str(bk.get("leaf", "")))
		var draw := fposmod(sin(x * 12.9898 + z * 78.233) * 43758.5453, 1.0)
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
			basis = basis.scaled(Vector3(sc * w, sc, sc * w))
		_put(cells, _cell(x, z), slot, Transform3D(basis, Vector3(x, float(b[2]), z)), Color(leaf.r, leaf.g, leaf.b, 0.5), Color(1.0, 1.0, draw, bloom))
		part.plants += 1
	for key: int in cells:
		var lists: Array = cells[key]
		for slot in 3:
			var buf: PackedFloat32Array = lists[slot]
			if buf.is_empty():
				continue
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.use_colors = true
			mm.use_custom_data = true
			mm.mesh = [tree_mesh, bush_mesh, box_mesh][slot]
			mm.instance_count = buf.size() / stride
			mm.buffer = buf
			part.groups.append({"mm": mm, "slot": slot, "cell": key})
			if slot == 0:
				# the trees' shadow stand-in: the same instances, fewer cards, shadows only, near only
				var sm := MultiMesh.new()
				sm.transform_format = MultiMesh.TRANSFORM_3D
				sm.use_colors = true
				sm.use_custom_data = true
				sm.mesh = tree_shadow
				sm.instance_count = mm.instance_count
				sm.buffer = buf
				part.groups.append({"mm": sm, "slot": 3, "cell": key})
	return part


static func _cell(x: float, z: float) -> int:
	return clampi(int(floor(x / CELL_M)), 0, 3) * 4 + clampi(int(floor(z / CELL_M)), 0, 3)


static func _put(cells: Dictionary, key: int, slot: int, xf: Transform3D, col: Color, cu: Color) -> void:
	if not cells.has(key):
		cells[key] = [PackedFloat32Array(), PackedFloat32Array(), PackedFloat32Array()]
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
	var end := mini(at + NODES_PER_STEP, part.groups.size())
	for k in range(at, end):
		var g: Dictionary = part.groups[k]
		var mi := MultiMeshInstance3D.new()
		mi.name = "Veg_%d_%d_%d_%d" % [g.slot, g.cell, tile.key.x, tile.key.y]
		mi.multimesh = g.mm
		mi.position = tile.origin
		# the crown deform and the wind reach past the mesh's own box
		mi.extra_cull_margin = 6.0
		var slot := int(g.slot)
		mi.visibility_range_end = [TREE_M, BUSH_M, BOX_M, SHADOW_M][slot]
		mi.visibility_range_end_margin = mi.visibility_range_end * 0.1
		mi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF if slot != 3 else GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED
		# trees cast through their shadow stand-in (slot 3), shrubs not at all, hedge blocks themselves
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
	return true


func dispose(_tile: Dictionary, part: Variant) -> bool:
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
	return {"tiles": live, "trees": trees, "plants": plants, "nodes": nodes, "bakeHash": bake_hash}

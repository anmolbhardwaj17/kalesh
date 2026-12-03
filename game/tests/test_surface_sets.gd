## The scanned wall sets behind --surfaces=sets (P2-744, game/render/materials/surface_sets.gd): the switch parses, the
## index holds every wall set as a 2 m tile at 1024 px with its three maps on disk, every kit has a pair of wall sets
## in range, the library kinds pick the right set by tone, and with the switch off nothing is changed or loaded.
extends RefCounted

const Sets := preload("res://render/materials/surface_sets.gd")
const Library := preload("res://world/kits/module_library.gd")

var t


func test_the_switch_parses() -> void:
	t.ok(Sets.wanted(PackedStringArray(["--surfaces=sets"])), "--surfaces=sets turns the sets on")
	t.ok(not Sets.wanted(PackedStringArray([])), "no arg: off")
	t.ok(not Sets.wanted(PackedStringArray(["--surfaces=off", "--light=afternoon"])), "--surfaces=off: off")
	t.ok(not Sets.wanted(PackedStringArray(["--style-off=surfaces"])), "--style-off=surfaces is another switch")
	# (P2-796) the ground sets are on by default; --surfaces=off turns every set off, --surfaces=ground the ground only
	t.ok(Sets.mode_of(PackedStringArray([])) == 1 and Sets.mode_of(PackedStringArray(["--time=15"])) == 1, "no arg: the ground sets")
	t.ok(Sets.mode_of(PackedStringArray(["--surfaces=ground"])) == 1, "--surfaces=ground: the ground sets")
	t.ok(Sets.mode_of(PackedStringArray(["--surfaces=off"])) == 0, "--surfaces=off: no set")
	t.ok(Sets.mode_of(PackedStringArray(["--surfaces=sets"])) == 2, "--surfaces=sets: walls and ground")


func test_the_index_holds_every_wall_set_with_its_maps() -> void:
	var idx := Sets.read_index()
	t.ok(not idx.is_empty(), "the sets index reads")
	var bad := Sets.validate(idx)
	t.ok(bad.is_empty(), "the index validates (%s)" % "; ".join(bad))
	t.ok(not Sets.validate({"px": 512, "tile_m": 2, "sets": {}}).is_empty(), "a wrong index fails the validation")
	for id: String in Sets.WALL_IDS:
		for map: String in Sets.MAPS:
			var f := Sets.DIR + "%s/%s.webp" % [id, map]
			t.ok(FileAccess.file_exists(f), "%s is on disk" % f)
	var img := Sets.read_webp(Sets.DIR + "lime_wash/normal.webp")
	t.ok(img != null and img.get_width() == Sets.SIZE and img.get_height() == Sets.SIZE, "a set map is %d px square" % Sets.SIZE)


func test_every_kit_has_a_pair_of_wall_sets() -> void:
	var data := Library.load_data()
	for kit: String in data.kits:
		var p := Sets.kit_layers(kit)
		t.ok(p.size() == 2 and int(p[0]) >= 0 and int(p[0]) < Sets.WALL_IDS.size() and int(p[1]) >= 0 and int(p[1]) < Sets.WALL_IDS.size(),
			"kit %s has a pair of wall sets (%s)" % [kit, p])
		t.ok(Sets.KIT_WALLS.has(kit), "kit %s is named in KIT_WALLS" % kit)


func test_library_kinds_pick_their_set() -> void:
	t.ok(Sets.lib_layer(1, Color("#77746e")) == -1, "pavers have no wall set")
	t.ok(Sets.lib_layer(0, Color("#9a9a96")) == Sets.CEMENT, "cast concrete reads cement render")
	t.ok(Sets.lib_layer(2, Color("#8f4a3d")) == Sets.ASHLAR, "red dressed stone reads the ashlar")
	t.ok(Sets.lib_layer(2, Color("#e8e4da")) == -1, "marble keeps the procedural")
	t.ok(Sets.lib_layer(3, Color("#9a9a96")) == Sets.CEMENT, "grey plaster reads cement render")
	t.ok(Sets.lib_layer(3, Color("#d9c8a6")) == Sets.LIME, "pale plaster reads lime wash")
	t.ok(Sets.lib_layer(3, Color("#b35c49")) == Sets.PAINTED, "a coloured coat reads painted plaster")
	t.ok(Sets.lib_layer(10, Color("#808080")) == -2, "a structure's masonry picks by its tint in the shader")


func test_off_changes_nothing() -> void:
	# (the test run has no --surfaces arg: the ground sets, P2-796; off is forced here and the mode put back after)
	t.ok(Sets.mode() == 1 and Sets.enabled() and not Sets.walls(), "no arg: the ground sets, no wall reads them")
	var m0 := ShaderMaterial.new()
	var sh0 := Shader.new()
	m0.shader = sh0
	Sets.kit_material(m0, "bazaar", false)
	Sets.lib_material(m0, 3, Color("#b35c49"))
	t.ok(m0.shader == sh0 and m0.get_shader_parameter("set_wall") == null and m0.get_shader_parameter("set_layer") == null,
		"ground only: a kit or a plastered library wall is left as it is")
	Sets.force(0)
	t.ok(not Sets.enabled(), "forced off")
	var m := ShaderMaterial.new()
	var sh := Shader.new()
	m.shader = sh
	Sets.kit_material(m, "bazaar", false)
	Sets.lib_material(m, 3, Color("#b35c49"))
	t.ok(m.shader == sh and m.get_shader_parameter("set_wall") == null and m.get_shader_parameter("set_layer") == null,
		"off: a kit or library material is left as it is")
	# (P2-819) the sets are static and the ground is on by default (P2-796): a streamed city of an earlier test
	# (test_streaming) loaded them, so they are put aside for the off check and given back after
	Sets.finish()
	var keep := [Sets.albedo, Sets.normal, Sets.orm]
	Sets.albedo = null
	Sets.normal = null
	Sets.orm = null
	Sets.start()
	t.ok(not Sets.info().pending and not Sets.info().loaded, "off: no set is loaded (an earlier city had %s)" % ("them" if keep[0] != null else "none"))
	Sets.albedo = keep[0]
	Sets.normal = keep[1]
	Sets.orm = keep[2]
	Sets.force(-1)


## (P2-760) the per set uniforms: the 1 px mip of a map is its mean, and the old brick's tone gain takes its scan's mean
## to the palette's exposed brick (the other sets keep their tone).
func test_set_means_and_the_brick_gain() -> void:
	var img := Image.create(4, 4, false, Image.FORMAT_RGBA8)
	img.fill(Color8(200, 100, 50, 255))
	img.generate_mipmaps()
	var c := Sets.last_mip(img)
	t.ok(absf(c.r - 200.0 / 255.0) < 0.01 and absf(c.b - 50.0 / 255.0) < 0.01, "the last mip is the image's mean (%s)" % c)
	var alb := Sets.read_webp(Sets.DIR + "brick_old_exposed/albedo.webp")
	t.ok(alb != null, "the brick albedo reads")
	if alb == null:
		return
	alb.convert(Image.FORMAT_RGBA8)
	alb.generate_mipmaps()
	var keep: Array[Vector3] = Sets.means
	Sets.means = []
	for i in Sets.IDS.size():
		var m := Sets.last_mip(alb).srgb_to_linear()
		Sets.means.append(Vector3(m.r, m.g, m.b))
	var g := Sets.gains()
	Sets.means = keep
	t.ok(g.size() == Sets.IDS.size(), "a gain per set")
	t.ok(g[Sets.PAINTED] == Vector3.ONE and g[Sets.LIME] == Vector3.ONE, "plaster sets keep their tone")
	var mm := Sets.last_mip(alb).srgb_to_linear()
	var to := Color.html(str(Sets.TONE[Sets.BRICK])).srgb_to_linear()
	var got := Vector3(mm.r, mm.g, mm.b) * g[Sets.BRICK]
	t.ok(absf(got.x - to.r) < 0.002 and absf(got.y - to.g) < 0.002 and absf(got.z - to.b) < 0.002,
		"the brick's mean lands on the palette tone %s (%s)" % [Sets.TONE[Sets.BRICK], got])
	var lum := func(v: Vector3) -> float: return 0.2126 * v.x + 0.7152 * v.y + 0.0722 * v.z
	var sat_scan := (mm.r - mm.b) / maxf(mm.r, 0.001)
	var sat_new := (got.x - got.z) / maxf(got.x, 0.001)
	t.ok(sat_new < sat_scan, "the brick is less saturated than its scan (%.2f < %.2f)" % [sat_new, sat_scan])
	t.ok(lum.call(got) > 0.0, "the brick keeps a tone")


## (P2-745) the ground sets: layers 6 to 8 after the wall sets, every map on disk, and the shader's per set arrays as
## long as the arrays hold layers (a short uniform array would read past its end for the ground layers).
func test_the_ground_sets_follow_the_wall_sets() -> void:
	t.ok(Sets.IDS.size() == Sets.WALL_IDS.size() + Sets.GROUND_IDS.size(), "the arrays hold the wall and ground sets")
	for i in Sets.WALL_IDS.size():
		t.ok(Sets.IDS[i] == Sets.WALL_IDS[i], "wall set %s keeps its layer %d" % [Sets.WALL_IDS[i], i])
	t.ok(Sets.IDS[Sets.ASPHALT] == "asphalt_worn", "layer ASPHALT is the worn asphalt")
	t.ok(Sets.IDS[Sets.FOOTWAY] == "footpath_slab_concrete", "layer FOOTWAY is the footway pavers")
	t.ok(Sets.IDS[Sets.PAVE_RED] == "paving_sandstone_red", "layer PAVE_RED is the red sandstone paving")
	for id: String in Sets.GROUND_IDS:
		for map: String in Sets.MAPS:
			t.ok(FileAccess.file_exists(Sets.DIR + "%s/%s.webp" % [id, map]), "%s/%s is on disk" % [id, map])
	var inc := FileAccess.get_file_as_string("res://render/shaders/surface_sets.gdshaderinc")
	var n := Sets.IDS.size()
	for u: String in ["set_mean[%d]", "set_tilt[%d]", "set_gain[%d]", "SS_GAIN[%d]"]:
		t.ok(inc.contains(u % n), "the shader's %s holds every layer" % (u % n))
	t.ok(inc.contains("clamp(l, 0, %d)" % (n - 1)) and not inc.contains("clamp(l, 0, %d)" % (n - 4)), "the shader clamps a layer to the last one")
	# the shader reads these layers by number
	var road := FileAccess.get_file_as_string("res://render/shaders/road_b.gdshaderinc")
	var ground := FileAccess.get_file_as_string("res://world/plots/ground_cover.gdshaderinc")
	t.ok(road.contains("ss_read(%d," % Sets.ASPHALT), "the road reads layer ASPHALT")
	t.ok(ground.contains("gc_set(%d," % Sets.FOOTWAY) and ground.contains("gc_set(%d," % Sets.PAVE_RED), "the ground reads FOOTWAY and PAVE_RED")


## (P2-745) the switch off: a road or ground material keeps its shader and the variant files only name SURF_SETS over the
## same body, so the off shaders compile the text they compiled before.
func test_ground_off_changes_nothing() -> void:
	var m := ShaderMaterial.new()
	var sh := Shader.new()
	m.shader = sh
	# (P2-796: the ground sets are the default; --surfaces=off is forced here, then the mode is read again)
	Sets.force(0)
	Sets.ground_material(m, false)
	Sets.ground_material(m, true)
	t.ok(m.shader == sh and not m.has_meta("sets_group"), "off: a road or ground material is left as it is")
	Sets.force(-1)
	var g := ShaderMaterial.new()
	g.shader = Shader.new()
	Sets.ground_material(g, false)
	t.ok(str(g.get_meta("sets_group", "")) == "ground" and g.shader.resource_path.ends_with("road_sets_b.gdshader"), "default: a road material is on its sets variant")
	for pair: Array in [["res://render/shaders/road_b.gdshader", "res://render/shaders/road_sets_b.gdshader", "road_b.gdshaderinc"],
			["res://world/plots/ground_cover.gdshader", "res://world/plots/ground_cover_sets.gdshader", "ground_cover.gdshaderinc"]]:
		var off := FileAccess.get_file_as_string(pair[0])
		var on := FileAccess.get_file_as_string(pair[1])
		t.ok(off.contains(pair[2]) and on.contains(pair[2]), "%s and its variant include one body" % pair[0].get_file())
		t.ok(not off.contains("SURF_SETS") and on.contains("#define SURF_SETS"), "only the variant defines SURF_SETS")
		var sd: Shader = load(pair[1])
		t.ok(sd != null and sd.get_mode() == Shader.MODE_SPATIAL, "%s loads" % pair[1].get_file())
		var uniforms := {}
		for u: Dictionary in sd.get_shader_uniform_list():
			uniforms[u.name] = true
		t.ok(uniforms.has("sets_on") and uniforms.has("set_albedo"), "%s has the sets uniforms (it compiled)" % pair[1].get_file())


## (P2-998) the kerb reads the cement render scan by default: its road look material is on the sets variant (the plain
## road_b kerb read 0.0102 near detail at the CP footpath view, under the audit's flat line 0.0105, once its neighbours
## read the ground scans), and the road body reads layer CEMENT in the kerb branch; --surfaces=off keeps road_b.
func test_the_kerb_reads_the_cement_scan() -> void:
	var RoadLook: GDScript = load("res://render/road_look.gd")
	Sets.force(-1)
	var k: ShaderMaterial = RoadLook.new(false).material("kerb", Color(0.6, 0.6, 0.6))
	t.ok(k.get_shader_parameter("surface") == 5 and k.shader.resource_path.ends_with("road_sets_b.gdshader"), "default: the kerb is on road_sets_b (%s)" % k.shader.resource_path)
	Sets.force(0)
	var off: ShaderMaterial = RoadLook.new(false).material("kerb", Color(0.6, 0.6, 0.6))
	t.ok(off.shader.resource_path.ends_with("road_b.gdshader"), "off: the kerb keeps road_b")
	Sets.force(-1)
	var road := FileAccess.get_file_as_string("res://render/shaders/road_b.gdshaderinc")
	t.ok(road.contains("ss_read(%d, kq," % Sets.CEMENT), "the kerb reads layer CEMENT in its own frame")


## (P2-745) a Texture2DArray takes layers of one format only: every set's map compresses to the same format as the
## first wall set's (a ground scan that compressed otherwise left the arrays unmade: "All images must share the same
## format").
func test_every_set_compresses_to_one_format_per_map() -> void:
	Sets._images = []
	Sets._images.resize(Sets.IDS.size() * Sets.MAPS.size())
	Sets._stats = []
	Sets._stats.resize(Sets.IDS.size() * Sets.MAPS.size())
	var check := [0] + range(Sets.WALL_IDS.size(), Sets.IDS.size())
	for si: int in check:
		for mi in Sets.MAPS.size():
			Sets._load_one(si * Sets.MAPS.size() + mi)
	for mi in Sets.MAPS.size():
		var first: Image = Sets._images[mi]
		for si: int in check:
			var img: Variant = Sets._images[si * Sets.MAPS.size() + mi]
			t.ok(img is Image and (img as Image).get_format() == first.get_format() and (img as Image).get_mipmap_count() == first.get_mipmap_count(),
				"%s/%s compresses as the first set (%s, %s)" % [Sets.IDS[si], Sets.MAPS[mi], (img as Image).get_format() if img is Image else -1, first.get_format()])
	Sets._images = []
	Sets._stats = []


## (P2-745) the library's pavings that read a ground set are registry entries with a paving kind, and the set is a
## ground layer.
func test_the_library_pavings_name_ground_layers() -> void:
	var reg: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://data/materials.json")).materials
	for id: String in Sets.GROUND_LIB:
		t.ok(reg.has(id) and int(reg[id].surface.kind) in [1, 2], "%s is a paving of the registry" % id)
		var l := int(Sets.GROUND_LIB[id])
		t.ok(l >= Sets.WALL_IDS.size() and l < Sets.IDS.size(), "%s reads ground layer %d" % [id, l])
	var lib := FileAccess.get_file_as_string("res://render/materials/lib_surface.gdshader")
	t.ok(lib.contains("uniform int set_ground = -1;") and lib.contains("ss_read(set_ground,"), "lib_surface reads set_ground on tops")

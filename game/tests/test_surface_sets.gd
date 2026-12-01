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
	# (the test run has no --surfaces arg)
	t.ok(not Sets.enabled(), "the switch is off without the arg")
	var m := ShaderMaterial.new()
	var sh := Shader.new()
	m.shader = sh
	Sets.kit_material(m, "bazaar", false)
	Sets.lib_material(m, 3, Color("#b35c49"))
	t.ok(m.shader == sh and m.get_shader_parameter("set_wall") == null and m.get_shader_parameter("set_layer") == null,
		"off: a kit or library material is left as it is")
	Sets.start()
	t.ok(not Sets.info().pending and not Sets.info().loaded, "off: no set is loaded")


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
	for i in Sets.WALL_IDS.size():
		var m := Sets.last_mip(alb).srgb_to_linear()
		Sets.means.append(Vector3(m.r, m.g, m.b))
	var g := Sets.gains()
	Sets.means = keep
	t.ok(g.size() == Sets.WALL_IDS.size(), "a gain per set")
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

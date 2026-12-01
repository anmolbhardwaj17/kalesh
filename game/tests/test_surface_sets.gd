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

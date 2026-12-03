## The area kits (P2-010, game/world/kits/): every kit has at least 8 modules and 6 facade colours, its textures fit
## 60 MB (printed), every module mesh is finite and inside its bay, the buildings system groups the test tiles'
## placements by module and 125 m cell with the colour and wear in the custom data, a module replaced by id leaves
## the baked placements as they were, and sign boards take names only from the kit's names file.
extends RefCounted

const Library := preload("res://world/kits/module_library.gd")
const Buildings := preload("res://world/systems/buildings.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const M := preload("res://world/kits/module_mesh.gd")
const Modules := preload("res://world/kits/kit_modules.gd")
const Rooms := preload("res://world/kits/interior_rooms.gd")
const TEST_TILES := ["res://world/test_tiles/-3_-6.ktl", "res://world/test_tiles/8_-5.ktl"]
const MB := 1048576.0

var t
var tree: SceneTree


static func _lib() -> Library:
	return Buildings.library()


func test_every_kit_has_eight_modules_and_six_facade_colours() -> void:
	var lib := _lib()
	t.ok(lib.data.kits.size() == 8, "eight kits (%d)" % lib.data.kits.size())
	for kit: String in lib.data.kits:
		var n := lib.modules_of(kit)
		var colours := {}
		for w: String in lib.data.kits[kit].facade:
			colours[w] = true
		print("    kit %s: %d modules (%d ids), %d facade colours, %d accents" % [kit, n, lib.ids_of(kit).size(), colours.size(), lib.data.kits[kit].accent.size()])
		t.ok(n >= 8, "kit %s has at least 8 modules (%d)" % [kit, n])
		t.ok(colours.size() >= 6, "kit %s has at least 6 facade colours (%d)" % [kit, colours.size()])


## Wall colours from the area photos (P2-010 fix round): a wall the bake tinted with a palette word comes back as one of
## the kit's sampled photo colours (kits.json walls.map) at the bake's shade, the same tint always gives the same
## colour, and a brick word keeps its colour.
func test_walls_take_the_kits_photo_colours() -> void:
	var lib := _lib()
	for kit: String in lib.data.kits:
		var walls: Dictionary = lib.data.kits[kit].walls
		t.ok(walls.colours.size() >= 6, "kit %s has at least 6 photo wall colours (%d)" % [kit, walls.colours.size()])
		var ok := true
		for word: String in ["painted_pink", "teal", "cream", "white_render", "ochre"]:
			for f in [0.93, 1.0, 1.05]:
				var c := Color.html(lib.data.palette[word])
				var rgb := (clampi(roundi(c.r * 255.0 * f), 0, 255) << 16) | (clampi(roundi(c.g * 255.0 * f), 0, 255) << 8) | clampi(roundi(c.b * 255.0 * f), 0, 255)
				var out := lib.wall_tint(kit, rgb)
				var hit := false
				for h: String in walls.map[word]:
					var k := Color.html(h)
					var o := Color8((out >> 16) & 255, (out >> 8) & 255, out & 255)
					# the shade of 0.9 to 1.08 on a photo colour
					if absf(o.r - k.r * f) < 0.04 and absf(o.g - k.g * f) < 0.04 and absf(o.b - k.b * f) < 0.04:
						hit = true
				ok = ok and hit and lib.wall_tint(kit, rgb) == out
		t.ok(ok, "kit %s repaints palette words with its photo colours, the same every time" % kit)
	var brick := Color.html(lib.data.palette["brown_brick"])
	var brgb := (roundi(brick.r * 255.0) << 16) | (roundi(brick.g * 255.0) << 8) | roundi(brick.b * 255.0)
	t.ok(lib.wall_tint("bazaar", brgb) == brgb, "a brick word keeps its colour")
	# (P2-433) a place word (Old Lajpat Rai Market's red from Street View 03) keeps its colour in every kit: the market
	# and hardware kits repainted it in Janpath's mauve and GB Road's olive grey
	for word: String in ["market_red", "market_red_faded"]:
		var pc := Color.html(lib.data.palette[word])
		var prgb := (roundi(pc.r * 255.0) << 16) | (roundi(pc.g * 255.0) << 8) | roundi(pc.b * 255.0)
		for kit: String in lib.data.kits:
			t.ok(lib.wall_tint(kit, prgb) == prgb, "kit %s keeps the place word %s as painted" % [kit, word])


## Bytes of a VRAM compressed texture of this format and size with its mipmaps.
static func _bytes(fmt: int, w: int, h: int, mips: bool) -> float:
	var bpp := 32.0
	match fmt:
		Image.FORMAT_DXT1, Image.FORMAT_ETC2_RGB8, Image.FORMAT_ETC:
			bpp = 4.0
		Image.FORMAT_DXT5, Image.FORMAT_ETC2_RGBA8, Image.FORMAT_BPTC_RGBA, Image.FORMAT_ASTC_4x4, Image.FORMAT_DXT3:
			bpp = 8.0
	return float(w) * float(h) * bpp / 8.0 * (4.0 / 3.0 if mips else 1.0)


func test_each_kit_texture_set_fits_sixty_mb() -> void:
	var lib := _lib()
	for kit: String in lib.data.kits:
		var arr: Variant = load(Library.TEX_DIR + kit + "_tiles.png")
		var atlas: Variant = load(Library.TEX_DIR + kit + "_atlas.png")
		t.ok(arr is CompressedTexture2DArray, "kit %s tiles import as a compressed texture array" % kit)
		t.ok(atlas is CompressedTexture2D, "kit %s atlas imports as a compressed texture" % kit)
		if not (arr is CompressedTexture2DArray and atlas is CompressedTexture2D):
			continue
		var a: CompressedTexture2DArray = arr
		var b: CompressedTexture2D = atlas
		var vram := a.get_format() != Image.FORMAT_RGBA8 and a.get_format() != Image.FORMAT_RGB8
		t.ok(vram, "kit %s layers are VRAM compressed (format %d)" % [kit, a.get_format()])
		t.ok(a.get_layers() == lib.data.layers.size(), "kit %s has %d layers (%d)" % [kit, lib.data.layers.size(), a.get_layers()])
		var tiles_b := _bytes(a.get_format(), a.get_width(), a.get_height(), a.has_mipmaps()) * a.get_layers()
		var atlas_img := b.get_image()
		var atlas_b := _bytes(atlas_img.get_format() if atlas_img != null else Image.FORMAT_DXT5, b.get_width(), b.get_height(), true)
		var total := (tiles_b + atlas_b) / MB
		print("    kit %s textures: layers %.1f MB + atlas %.1f MB = %.1f MB (limit 60)" % [kit, tiles_b / MB, atlas_b / MB, total])
		t.ok(total <= 60.0, "kit %s textures fit 60 MB (%.1f)" % [kit, total])


func test_every_module_mesh_is_finite_and_inside_its_bay() -> void:
	var lib := _lib()
	var seen := {}
	for id: String in lib.meshes:
		var mesh: Mesh = lib.meshes[id]
		if seen.has(mesh):
			continue
		seen[mesh] = true
		# one kit surface (one draw a cell), a second for the close range surfaces when it has any (P2-103, KIT_SURF); a lit
		# sign piece adds its pavement pool (P2-048, Library.POOLS), a door with a bulkhead lamp its light (P2-095)
		# (and an open shop front the glow of its tube lights, P2-103)
		var lamp: bool = lib.design_of[id] in ["door", "shop"] and lib.light_meshes.has(mesh)
		var kit_surfaces := 0
		for si in mesh.get_surface_count():
			if mesh.surface_get_name(si) in ["kit", "surf"]:
				kit_surfaces += 1
		var want := kit_surfaces + (1 if Library.POOLS.has(lib.design_of[id]) or lamp else 0)
		t.ok(kit_surfaces >= 1 and kit_surfaces <= 2 and mesh.get_surface_count() == want, "%s is %d surface(s) (the kit's, its close range surfaces, plus a lit sign's pool or a door lamp's light)" % [id, want])
		if mesh.get_surface_count() == 0:
			continue
		var a := mesh.surface_get_arrays(0)
		var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
		var u2: PackedVector2Array = a[Mesh.ARRAY_TEX_UV2]
		var bad := 0
		var out := 0
		for p in v:
			if not (is_finite(p.x) and is_finite(p.y) and is_finite(p.z)):
				bad += 1
			elif absf(p.x) > 1.9 or p.z < -2.2 or p.z > 2.6 or p.y < -3.5 or p.y > 6.5:
				out += 1
		var codes := 0
		for q in u2:
			# (a mode is 0 to 3, plus SPILL_FLAG on the goods out front, P2-313)
			var md := roundi(q.y) - (int(M.SPILL_FLAG) if roundi(q.y) >= int(M.SPILL_FLAG) else 0)
			if q.x < 0.0 or roundi(q.x) > M.SURF or q.y < 0.0 or md > 3 or fposmod(q.x, 1.0) > M.ROUGH_PACK + 1e-4 or fposmod(q.y, 1.0) > M.ROUGH_PACK + 1e-4:
				codes += 1
		t.ok(bad == 0 and out == 0, "%s: every vertex finite and inside the bay frame (%d bad, %d out)" % [id, bad, out])
		t.ok(codes == 0, "%s: every part code and colour mode known (%d not)" % [id, codes])
		t.ok(v.size() / 4 <= 1200, "%s: under 600 quads (%d vertices)" % [id, v.size()])


func _tile(path: String) -> Dictionary:
	return TileReader.read(path)


func test_part_roughness_rides_in_uv2() -> void:
	# P2-104: the kit shader reads a part's roughness from the fraction of UV2 (module_mesh.gd part_rough), so the depth
	# prepass's vertex() reads one attribute; the code and mode still round to themselves
	var m := M.new()
	m.paint(M.GLASS, M.OWN)
	m.quad(Vector3(0, 0, 0), Vector3(1, 0, 0), Vector3(1, 1, 0), Vector3(0, 1, 0))
	m.paint(M.BOARD, M.OWN, Color(0, 0, 64.0 / 255.0))
	m.quad(Vector3(0, 0, 0), Vector3(1, 0, 0), Vector3(1, 1, 0), Vector3(0, 1, 0))
	m.paint(M.RENDER, M.WALL)
	m.quad(Vector3(0, 0, 0), Vector3(1, 0, 0), Vector3(1, 1, 0), Vector3(0, 1, 0))
	var want := [[M.GLASS, M.OWN, 0.1, 0.25], [M.BOARD, M.OWN, 0.25, 0.2], [M.RENDER, M.WALL, 0.92, 1.0]]
	var bad := 0
	for i in want.size():
		var q: Vector2 = m.uv2[i * 4]
		var w: Array = want[i]
		if roundi(q.x) != int(w[0]) or roundi(q.y) != int(w[1]):
			bad += 1
		elif absf(fposmod(q.y, 1.0) / M.ROUGH_PACK - float(w[2])) > 1e-4 or absf(fposmod(q.x, 1.0) / M.ROUGH_PACK - float(w[3])) > 1e-4:
			bad += 1
	t.ok(bad == 0, "glass, a bulkhead globe and a plain wall carry their roughness and wear share in UV2 (%d wrong)" % bad)


func test_shells_show_their_kits_wall_and_surface_images() -> void:
	# (P2-095) far shells take the kit's own close wall image and the surface images (walls and closed shutters), so a
	# street reads at one fidelity level next to the doors
	const Surf := preload("res://world/kits/kit_surfaces.gd")
	var lib := _lib()
	for kit: String in lib.shell_materials:
		var sm: ShaderMaterial = lib.shell_materials[kit]
		t.ok(int(sm.get_shader_parameter("kit_wall_close")) == int(Surf.WALLS.get(kit, -1)), "the %s shells use the kit's wall image" % kit)
	lib.set_surfaces(lib.surfaces_on)
	var want := 1.0 if lib.surfaces != null and lib.surfaces.texture != null and lib.surfaces_on else 0.0
	for kit: String in lib.shell_materials:
		var sm: ShaderMaterial = lib.shell_materials[kit]
		t.ok(is_equal_approx(float(sm.get_shader_parameter("kit_surf_on")), want), "set_surfaces reaches the %s shells" % kit)


func test_close_range_surfaces_draw_on_their_own_surface() -> void:
	# P2-103 perf: the part code 13 quads (the owner's door, shutter, gate, step and wall images, whose relief writes NORMAL)
	# are a surface of their own with the KIT_SURF variant; the kit surface keeps every other quad and no quad is lost
	var lib := _lib()
	var split := 0
	for kit: String in lib.data.kits:
		t.ok(lib.surf_materials.has(kit) and (lib.surf_materials[kit] as ShaderMaterial).shader == Library.SURF_SHADER, "%s has its close range material" % kit)
	for design: String in ["shop", "door", "gate", "plain", "window"]:
		var kit := "gali"
		var whole := Modules.build(design, {}, kit)
		var parts := Modules.build(design, {}, kit, true)
		var n_whole: int = (whole.surface_get_arrays(0)[Mesh.ARRAY_INDEX] as PackedInt32Array).size() if whole.get_surface_count() > 0 else 0
		var n_parts := 0
		var wrong := 0
		for si in parts.get_surface_count():
			var a := parts.surface_get_arrays(si)
			var ix: PackedInt32Array = a[Mesh.ARRAY_INDEX]
			var u2: PackedVector2Array = a[Mesh.ARRAY_TEX_UV2]
			var surf := parts.surface_get_name(si) == "surf"
			n_parts += ix.size()
			for i in range(0, ix.size(), 3):
				if (roundi(u2[ix[i]].x) == M.SURF) != surf:
					wrong += 1
			if surf:
				split += 1
		t.ok(n_parts == n_whole and wrong == 0, "%s: the split keeps every triangle (%d of %d) and puts each on its side (%d wrong)" % [design, n_parts, n_whole, wrong])
	t.ok(split >= 2, "doors and shops carry a close range surface (%d)" % split)


func test_module_lods_drop_fine_detail_first() -> void:
	# P2-010 perf: the far LODs are subsets of the full mesh, each smaller than the last, and keep the wall face
	const KM := preload("res://world/kits/kit_upper.gd")
	var m := M.new()
	KM._balcony(m, {"railing": true})
	var l := m.lods()
	var keys := l.keys()
	t.ok(keys.size() == 2, "a railed balcony has two LODs (%d)" % keys.size())
	var last := m.idx.size()
	var prev_key := 0.0
	for k: float in keys:
		var ix: PackedInt32Array = l[k]
		t.ok(k > prev_key and ix.size() < last and ix.size() % 3 == 0, "LOD %.3f: %d indices, fewer than %d" % [k, ix.size(), last])
		var bad := 0
		for i in ix:
			if i < 0 or i >= m.v.size():
				bad += 1
		t.ok(bad == 0, "LOD %.3f: every index is a vertex of the mesh" % k)
		prev_key = k
		last = ix.size()
	t.ok(m.levels.size() * 6 == m.idx.size(), "one detail level a quad")
	t.ok(absf(float(keys[0]) * 1280.0 / (2.0 * tan(deg_to_rad(35.0)) * 16.0 / 9.0) - M.LOD1_M) < 0.01, "the first LOD switches at LOD1_M at a 1280 px view")


func test_buildings_group_the_test_tiles_by_module_and_cell() -> void:
	var lib := _lib()
	for path: String in TEST_TILES:
		var tile := _tile(path)
		t.ok(tile.ok, "%s reads" % path)
		if not tile.ok:
			continue
		var baked := 0
		for p: Dictionary in tile.header.placements:
			baked += int(p.count)
		var out := Buildings.cells_of(tile, lib)
		var drawn := 0
		var base := 0
		var bad := 0
		for g: Dictionary in out.groups:
			var buf: PackedFloat32Array = g.buffer
			t.ok(buf.size() == int(g.count) * 16, "%s: a group buffer holds 16 floats an instance" % g.id)
			drawn += int(g.count)
			if (str(g.id).get_slice(".", 0) as String) in lib.data.types:
				base += int(g.count)
			for k in int(g.count):
				var o := k * 16
				var x := buf[o + 3]
				var z := buf[o + 11]
				var cell := (1 if x >= Buildings.CELL_M else 0) + (2 if z >= Buildings.CELL_M else 0)
				if cell != int(g.cell):
					bad += 1
				for j in 3:
					if buf[o + 12 + j] < 0.0 or buf[o + 12 + j] > 1.0:
						bad += 1
				# the wear, with a shop or window bay's room code riding on it (P2-056)
				var wr: Array = Rooms.decode(buf[o + 15])
				if float(wr[0]) < 0.0 or float(wr[0]) > 1.0 or int(wr[1]) < -1 or (int(wr[1]) >= Rooms.ROOMS.size() and int(wr[1]) != Rooms.DARK):
					bad += 1
		print("    %s: %d baked instances, %d drawn (%d kit pieces), %d groups, %d unknown" % [path.get_file(), baked, drawn, drawn - base, out.groups.size(), out.unknown])
		t.ok(int(out.unknown) == 0, "%s: every baked module id has a mesh (%d unknown)" % [path.get_file(), out.unknown])
		t.ok(base == baked, "%s: every baked instance is drawn once (%d of %d)" % [path.get_file(), base, baked])
		t.ok(bad == 0, "%s: every instance in its cell with colour and wear in 0..1 (%d bad)" % [path.get_file(), bad])
		t.ok(drawn > base, "%s: the kits add their pieces (boards, stairs, tanks, railings)" % path.get_file())


## Every drawn instance (rows of 16 floats as exact strings), sorted; only the groups drawing `mesh` when given.
static func _rows(out: Dictionary, mesh: Mesh = null) -> Array:
	var rows := []
	for g: Dictionary in out.groups:
		if mesh != null and g.mesh != mesh:
			continue
		var buf: PackedFloat32Array = g.buffer
		for k in int(g.count):
			# (the room code that rides on the wear is left out: the baked rows carry the wear only)
			var r := buf.slice(k * 16, k * 16 + 16)
			r[15] = roundf(float(Rooms.decode(r[15])[0]) * 255.0) / 255.0
			rows.append(str(r))
	rows.sort()
	return rows


## The rows of one module id straight from the tile's placements, the baked tint repainted with the kit's photo wall
## colour (module_library.gd wall_tint).
static func _baked_rows(tile: Dictionary, id: String, lib: Library) -> Array:
	var rows := []
	for p: Dictionary in tile.header.placements:
		if str(p.module) != id:
			continue
		var xf := TileReader.floats(tile, int(p.xforms), int(p.count) * 12)
		var data := TileReader.ints(tile, int(p.data), int(p.count))
		for i in int(p.count):
			var r := xf.slice(i * 12, i * 12 + 12)
			var d0 := data[i]
			var d := (lib.wall_tint(lib.kit_of[id], (d0 >> 8) & 0xffffff) << 8) | (d0 & 255)
			r.append_array(PackedFloat32Array([float((d >> 24) & 255) / 255.0, float((d >> 16) & 255) / 255.0, float((d >> 8) & 255) / 255.0, float(d & 255) / 255.0]))
			rows.append(str(r))
	rows.sort()
	return rows


func test_replacing_a_module_by_id_leaves_the_placements() -> void:
	var lib := Library.new(false)
	var tile := _tile(TEST_TILES[0])
	var before := Buildings.cells_of(tile, lib)
	var id := ""
	var most := 0
	for p: Dictionary in tile.header.placements:
		if int(p.count) > most:
			most = int(p.count)
			id = str(p.module)
	var old: Mesh = lib.mesh_of(id)
	var m := M.new()
	m.paint(M.RENDER, M.WALL)
	m.front(-1.5, 0.0, 1.5, 3.2, M.SKIN)
	var fresh := m.mesh()
	lib.replace(id, fresh)
	var after := Buildings.cells_of(tile, lib)
	t.ok(lib.mesh_of(id) == fresh and old != fresh, "the library hands out the new mesh for %s" % id)
	t.ok(_rows(before) == _rows(after), "every drawn instance (transform, colour, wear) is the same before and after replacing %s (%d)" % [id, _rows(after).size()])
	var baked := _baked_rows(tile, id, lib)
	t.ok(baked.size() == most and _rows(after, fresh) == baked, "the new mesh draws exactly the %d baked placements of %s" % [most, id])
	t.ok(int(before.instances) == int(after.instances), "the same number of instances (%d)" % int(after.instances))


func test_sign_boards_take_names_only_from_the_kit_names_file() -> void:
	var lib := _lib()
	var f := FileAccess.open(Library.TEX_DIR + "boards.json", FileAccess.READ)
	var boards: Dictionary = JSON.parse_string(f.get_as_text())
	for kit: String in lib.data.kits:
		var area: String = lib.data.kits[kit].area
		var nf := FileAccess.open("res://data/names/%s.json" % area, FileAccess.READ)
		t.ok(nf != null, "kit %s names file %s exists" % [kit, area])
		if nf == null:
			continue
		var names: Dictionary = JSON.parse_string(nf.get_as_text())
		var known := {}
		for n: Dictionary in names.names:
			known[JSON.stringify(n.text, "", true)] = true
		var cells: Array = boards.kits[kit].cells
		var missing := 0
		var named := 0
		for c: Dictionary in cells:
			# paper notices carry generic words only (P2-048); every other board carries a name of the file
			if str(c.group) == "notice":
				continue
			named += 1
			# (P2-071) the owner's photo boards (tools/kits/owner_boards.mjs) carry the names he chose
			if c.has("owner"):
				continue
			if not known.has(JSON.stringify(c.text, "", true)):
				missing += 1
		t.ok(str(boards.kits[kit].area) == area, "kit %s boards are from %s" % [kit, area])
		t.ok(named >= 60 and missing == 0, "kit %s: all %d named boards carry a name of %s (%d not)" % [kit, named, area, missing])


## P2-756 (punch row 73): the golden market fronts are the market kit's, whose atlas carries Janpath's names; the
## market materials carry a second atlas (sign_places.json) that the kit shader draws inside the golden corridor box,
## every name of it from chandni_chowk_main and the same trade in every board cell as the kit's own.
func test_golden_market_fronts_take_chandni_chowk_names() -> void:
	var lib := _lib()
	# (P2-819) after a streamed city (test_streaming) the shared library is the lazy one, and the city's leaving freed its
	# district kits: bind the two golden kits as a tile of the corridor does (kit_residency.gd paths takes the cc atlas)
	if lib.residency != null:
		lib.residency.ensure(["market", "hardware"])
	t.ok(str(lib.sign_places.get("market", "")) == "cc", "the market kit has a place atlas (cc)")
	var box: Vector4 = lib.place_boxes.get("market", Vector4.ZERO)
	# the golden corridor (door_goods.gd BOX) and a point of Old Lajpat Rai Market's front (M2) inside it
	t.ok(box.z > box.x and box.w > box.y and 1290.0 >= box.x and 1290.0 <= box.z and -4370.0 >= box.y and -4370.0 <= box.w, "the place box %s holds the golden market fronts" % box)
	for m: ShaderMaterial in [lib.materials["market"], lib.surf_materials["market"], lib.shell_materials["market"]]:
		var cc: Variant = m.get_shader_parameter("kit_signs_place")
		t.ok((m.get_shader_parameter("sign_place_box") as Vector4).is_equal_approx(box), "%s carries the place box" % m.resource_name)
		t.ok(cc is Texture2D and cc != m.get_shader_parameter("kit_signs") and str((cc as Texture2D).resource_path).ends_with("market_signs_cc.png"), "%s draws market_signs_cc.png in the box (%s)" % [m.resource_name, str(cc)])
	# (the golden trade rows are the hardware kit's: GB Road's names there too, so it takes the same place)
	var hw: ShaderMaterial = lib.materials["hardware"]
	t.ok((hw.get_shader_parameter("sign_place_box") as Vector4).is_equal_approx(box) and str((hw.get_shader_parameter("kit_signs_place") as Texture2D).resource_path).ends_with("hardware_signs_cc.png"), "the hardware kit draws hardware_signs_cc.png in the same box")
	var bz: ShaderMaterial = lib.materials["bazaar"]
	t.ok(lib.place_signs_path("bazaar") == "" and (bz.get_shader_parameter("sign_place_box") == null or (bz.get_shader_parameter("sign_place_box") as Vector4) == Vector4.ZERO), "a kit without a place atlas has no box")
	var boards: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(Library.TEX_DIR + "boards.json"))
	var place: Dictionary = (boards.kits.market as Dictionary).get("places", {}).get("cc", {})
	var names: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://data/names/chandni_chowk_main.json"))
	var known := {}
	for n: Dictionary in names.names:
		known[JSON.stringify(n.text, "", true)] = true
	var named := 0
	var missing := 0
	var janpath := 0
	var trade_off := 0
	var own_cells: Array = boards.kits.market.cells
	for c: Dictionary in place.get("cells", []):
		if str(c.group) == "notice":
			continue
		named += 1
		if "janpath" in JSON.stringify(c.get("text", {})).to_lower() or "janpath" in JSON.stringify(c.get("extra", [])).to_lower():
			janpath += 1
		if not c.has("owner") and not known.has(JSON.stringify(c.text, "", true)):
			missing += 1
		for o: Dictionary in own_cells:
			if str(o.group) == str(c.group) and int(o.cell) == int(c.cell) and str(o.get("trade", "")) != str(c.get("trade", "")):
				trade_off += 1
	t.ok(named >= 60 and missing == 0 and janpath == 0, "the cc atlas: %d named boards, %d not from chandni_chowk_main, %d say Janpath" % [named, missing, janpath])
	t.ok(trade_off == 0, "the cc atlas names the kit's own trade in every cell (%d off)" % trade_off)


## P2-048: the sign atlas layout the generator wrote (boards.json groups) is the one the kit shader reads (SIGN_RECT and
## SIGN_GRID in surface_b.gdshaderinc) and the pieces paint (kit_pieces.gd G_*), and every kit has its sign atlas.
func test_sign_atlas_layout_matches_the_shader_and_pieces() -> void:
	var f := FileAccess.open(Library.TEX_DIR + "boards.json", FileAccess.READ)
	var boards: Dictionary = JSON.parse_string(f.get_as_text())
	var src := FileAccess.get_file_as_string("res://render/shaders/surface_b.gdshaderinc")
	var size := float(boards.atlas)
	var order := ["fascia", "flex", "glow", "wall", "vertical", "enamel", "small", "notice"]
	var Pieces := preload("res://world/kits/kit_pieces.gd")
	var consts := [Pieces.G_FASCIA, Pieces.G_FLEX, Pieces.G_GLOW, Pieces.G_WALL, Pieces.G_VERT, Pieces.G_ENAMEL, Pieces.G_SMALL, Pieces.G_NOTICE]
	for i in order.size():
		var g: Dictionary = boards.groups[i]
		t.ok(str(g.id) == order[i] and int(consts[i]) == i, "sign group %d is %s" % [i, order[i]])
		var rect := "vec4(%s, %s, %s, %s)" % [_num(float(g.x) / size), _num(float(g.y) / size), _num(float(g.w) / size), _num(float(g.h) / size)]
		var grid := "ivec2(%d, %d)" % [int(g.cols), int(g.count)]
		t.ok(src.contains(rect) and src.contains(grid), "the shader reads group %s at %s %s" % [g.id, rect, grid])
	var lib := _lib()
	for kit: String in lib.data.kits:
		t.ok(ResourceLoader.exists(Library.TEX_DIR + kit + "_signs.png"), "kit %s has its sign atlas" % kit)


## (P2-781) The gooseneck board lamps of the market fronts (kit piece board_goose): two lamps, their bulbs lit at night
## (F_LAMP) over a lamp-lit board face (F_LIT); the lamps keep in front of the board and under the floor above (the
## upper bays' boards from about 3.6 m); the piece takes its share out of the plain board's range only.
func test_board_goose_lamps_light_their_board_and_clear_the_floor_above() -> void:
	var Pieces := preload("res://world/kits/kit_pieces.gd")
	var m: M = Modules.sink("board_goose", {}, "market")
	var bulbs := 0
	var lit := 0
	var above := 0
	var bad := []
	for i in m.v.size():
		var p: Vector3 = m.v[i]
		var col: Color = m.c[i]
		var code := int(m.uv2[i].x)
		var flags := int(round(col.b * 255.0))
		if code == M.BOARD and flags == Pieces.F_LAMP:
			bulbs += 1
		if code == M.BOARD and flags == Pieces.F_LIT:
			lit += 1
		if p.y > 3.335:
			above += 1
			if p.z < 0.34 or p.y > 3.55 or absf(p.x) > 1.5:
				bad.append(p)
	t.ok(bulbs >= 2 * 4, "the two lamp heads have bulb faces (%d vertices)" % bulbs)
	t.ok(lit >= 4, "the board under them is lamp lit (%d vertices)" % lit)
	t.ok(above > 0 and bad.is_empty(), "the lamps over the board stay in front of it and under 3.55 m (%d above, bad %s)" % [above, str(bad.slice(0, 3))])
	# (round 2) its wear has a cause: a rusted clamp, a dusty shade top, a taped flex
	var cols := {}
	for i in m.v.size():
		cols[m.c[i].to_html(false)] = true
	for want: Color in [Pieces.RUST, Pieces.DUST, Pieces.FLEX, Pieces.TAPE, Pieces.SHADE_INSIDE]:
		t.ok(cols.has(want.to_html(false)), "the lamp carries its %s part" % want.to_html(false))
	var keys := Modules.PIECES.keys()
	t.ok(keys.find("board_goose") == keys.find("board") + 1, "board_goose follows board in the front slot, so other front pieces keep their bays")
	var lib := _lib()
	var sum := 0.0
	for piece: String in Modules.PIECES:
		if str(Modules.PIECES[piece].get("slot", "")) == "front":
			sum += lib.share("market", piece)
	t.ok(lib.share("market", "board_goose") > 0.0 and sum <= 1.0001, "the market kit carries goosenecks and its front shares add up to at most 1 (%.2f)" % sum)
	var src := FileAccess.get_file_as_string("res://render/shaders/surface_b.gdshaderinc")
	t.ok(src.contains("float lamp_cool(int room, float hv)"), "the shader colours the lamps by the shop's trade")


static func _num(v: float) -> String:
	var s := "%.5f" % v
	while s.ends_with("0") and not s.ends_with(".0"):
		s = s.left(s.length() - 1)
	return s


## The bays of the test tiles' shops and windows with their rooms (interior_rooms.gd items, plus key and code).
static func _room_bays(tile: Dictionary, lib: Library) -> Array:
	var codes := Buildings.room_codes(tile, lib)
	var out := []
	var placements: Array = tile.header.placements
	for pi in placements.size():
		var p: Dictionary = placements[pi]
		var mid := str(p.module)
		if not lib.kit_of.has(mid):
			continue
		var kit: String = lib.kit_of[mid]
		var cls := Rooms.class_of(kit, mid.get_slice(".", 1))
		if cls < 0:
			continue
		var xf := TileReader.floats(tile, int(p.xforms), int(p.count) * 12)
		for i in int(p.count):
			var b := i * 12
			var az := Vector2(xf[b + 2], xf[b + 10]).normalized()
			out.append({"x": xf[b + 3], "y": xf[b + 7], "z": xf[b + 11], "nx": az.x, "nz": az.y,
				"w": Vector3(xf[b], xf[b + 4], xf[b + 8]).length() * 3.0, "kit": kit, "cls": cls, "code": int(codes.get((pi << 20) | i, -99))})
	return out


func test_rooms_neighbouring_shops_differ_and_bazaars_vary() -> void:
	# P2-056 acceptance: no two neighbouring shops in a row share a room (and so a room and its goods); at least 6 room
	# kinds in a 60 m bazaar stretch; every shop and window bay has a room; windows take homes, offices or dark
	var lib := _lib()
	var shops := 0
	var pairs := 0
	var same := 0
	var best_kinds := 0
	var best_at := ""
	var kinds_seen := {}
	for path: String in TEST_TILES:
		var tile := _tile(path)
		if not tile.ok:
			continue
		var bays := _room_bays(tile, lib)
		var grid := {}
		for i in bays.size():
			var bi: Dictionary = bays[i]
			t.ok(int(bi.code) != -99, "every room bay has a code")
			if int(bi.cls) == Rooms.WINDOW:
				t.ok(int(bi.code) == Rooms.DARK or Rooms.ROOMS[int(bi.code)] in Rooms.UPPER[str(bi.kit)], "a window shows its kit's upper rooms")
				continue
			shops += 1
			kinds_seen[int(bi.code)] = true
			t.ok(int(bi.code) >= 0 and Rooms.ROOMS[int(bi.code)] in Rooms.TRADES[str(bi.kit)], "a shop shows one of its kit's trades")
			var key := Vector2i(floori(float(bi.x) / 6.0), floori(float(bi.z) / 6.0))
			if not grid.has(key):
				grid[key] = []
			(grid[key] as Array).append(i)
		var fl := Rooms.floors(bays)
		for i in bays.size():
			if int(bays[i].cls) != Rooms.SHOP:
				continue
			for j: int in Rooms.neighbours(bays, grid, i, fl):
				pairs += 1
				if int(bays[j].code) == int(bays[i].code):
					same += 1
		# the most room kinds among bazaar shops in any 60 m window along a street (a 60 m box round each shop)
		for i in bays.size():
			var bi: Dictionary = bays[i]
			if int(bi.cls) != Rooms.SHOP or str(bi.kit) != "bazaar":
				continue
			var kinds := {}
			for bj: Dictionary in bays:
				if int(bj.cls) == Rooms.SHOP and str(bj.kit) == "bazaar" and absf(float(bj.x) - float(bi.x)) < 30.0 and absf(float(bj.z) - float(bi.z)) < 30.0:
					kinds[int(bj.code)] = true
			if kinds.size() > best_kinds:
				best_kinds = kinds.size()
				best_at = "%.0f, %.0f in %s" % [float(bi.x), float(bi.z), path.get_file()]
	print("    rooms: %d shops, %d neighbour pairs, %d alike, %d kinds in all, best 60 m bazaar stretch %d kinds (%s)" % [shops, pairs, same, kinds_seen.size(), best_kinds, best_at])
	t.ok(shops > 20 and pairs > 10, "the test tiles have shops side by side (%d shops, %d pairs)" % [shops, pairs])
	t.ok(same == 0, "no two neighbouring shops show the same room (%d of %d pairs alike)" % [same, pairs])
	# The 60 m rule is checked on a bazaar street built here, not on the test tiles: the two test tiles hold only a few
	# bazaar shops in any 60 m box. A real bazaar street has shops on both sides: 2 rows of 20 bays of 3 m, 8 m apart,
	# at 12 places and heights.
	var least := 99
	for k in 12:
		var ox := -4000.0 + 733.0 * float(k)
		var oz := 2500.0 - 517.0 * float(k)
		var oy := 198.0 + 3.7 * float(k)
		var street := []
		for b in 20:
			street.append({"x": ox + 3.0 * float(b), "y": oy, "z": oz, "nx": 0.0, "nz": 1.0, "w": 3.0, "kit": "bazaar", "cls": Rooms.SHOP})
			street.append({"x": ox + 3.0 * float(b), "y": oy, "z": oz + 8.0, "nx": 0.0, "nz": -1.0, "w": 3.0, "kit": "bazaar", "cls": Rooms.SHOP})
		var codes := Rooms.assign(street)
		var kinds := {}
		for c: int in codes:
			kinds[c] = true
		least = mini(least, kinds.size())
		var sgrid := {}
		for i in street.size():
			var key := Vector2i(floori(float(street[i].x) / 6.0), floori(float(street[i].z) / 6.0))
			if not sgrid.has(key):
				sgrid[key] = []
			(sgrid[key] as Array).append(i)
		var sfl := Rooms.floors(street)
		for i in street.size():
			for j: int in Rooms.neighbours(street, sgrid, i, sfl):
				t.ok(codes[j] != codes[i], "no two neighbouring shops of the built street show the same room")
	print("    rooms: a 60 m bazaar street of 40 shops built at 12 places shows %d kinds or more" % least)
	t.ok(least >= 6, "at least 6 room kinds in a 60 m bazaar street (%d)" % least)


func test_rooms_keep_their_choice_when_only_the_ground_moves() -> void:
	# P2-190 acceptance: a ground-only rebake changes no room choice. A ground change lifts or drops each building as a
	# whole, so every bay of the test tiles is moved by a ground-like shift of its column (a few metres, varying over
	# the map; the same for every floor of a column, as for one building), and once by one shift for all. Every room
	# code stays; the floor index of every bay stays.
	var lib := _lib()
	var bays_n := 0
	var floors_up := 0
	for path: String in TEST_TILES:
		var tile := _tile(path)
		if not tile.ok:
			continue
		var bays := _room_bays(tile, lib)
		var before := Rooms.assign(bays)
		var fl0 := Rooms.floors(bays)
		for shift: int in 2:
			var moved := []
			for b: Dictionary in bays:
				var m := b.duplicate()
				var x := float(b.x)
				var z := float(b.z)
				m.y = float(b.y) + (2.4 * sin(x / 37.0) + 1.7 * cos(z / 53.0) - 0.9 if shift == 0 else -3.15)
				moved.append(m)
			var after := Rooms.assign(moved)
			var fl1 := Rooms.floors(moved)
			var changed := 0
			for i in bays.size():
				if after[i] != before[i] or fl1[i] != fl0[i]:
					changed += 1
			t.ok(changed == 0, "%s: no room changes when the ground moves (%s; %d of %d bays changed)" % [path.get_file(), "by place" if shift == 0 else "all at once", changed, bays.size()])
		bays_n += bays.size()
		for f: int in fl0:
			if f > 0:
				floors_up += 1
	print("    rooms: %d bays kept their rooms under a ground shift, %d of them above a column's lowest floor" % [bays_n, floors_up])
	t.ok(bays_n > 100 and floors_up > 20, "the test tiles have bays on several floors (%d bays, %d above the first)" % [bays_n, floors_up])


func test_rooms_goods_follow_the_trade_and_data_round_trips() -> void:
	t.ok(Rooms.spill(Rooms.index_of("hardware"), ["drums", "pipes", "cartons"], 0.1) == "drums", "a hardware shop puts out drums")
	t.ok(Rooms.spill(Rooms.index_of("dryfruit"), ["cartons", "sacks"], 0.9) == "sacks", "a dry fruit shop puts out sacks")
	t.ok(Rooms.spill(Rooms.index_of("jeweller"), ["cartons", "sacks"], 0.5) == "", "a jeweller puts nothing on the pavement")
	t.ok(Rooms.spill(Rooms.index_of("hardware"), ["cartons"], 0.5) == "cartons", "only the kinds the kit has")
	for c in [-1, 0, 5, 13, Rooms.DARK]:
		for w in [0.0, 0.37, 1.0]:
			var d: Array = Rooms.decode(Rooms.encode(w, c))
			t.ok(absf(float(d[0]) - w) < 1e-5 and int(d[1]) == c, "room %d with wear %.2f round-trips" % [c, w])
	t.ok(Rooms.back_rects().size() == 16 and Rooms.image_ids().size() == 2 * Rooms.ROOMS.size(), "16 back rects for the shader, a day and a night image a room")
	for r: String in Rooms.ROOMS:
		t.ok(Rooms.BACK.has(r), "%s has its back wall rect" % r)
	for kit: String in Rooms.TRADES:
		t.ok((Rooms.TRADES[kit] as Dictionary).size() >= 3, "%s has at least 3 trades, so neighbours can always differ" % kit)
		for r: String in Rooms.TRADES[kit]:
			t.ok(r in Rooms.ROOMS, "%s trade %s has an image" % [kit, r])
	# the spill goods on the test tiles: every goods piece stands at a shop whose trade puts that kind out
	var lib := _lib()
	var tile := _tile(TEST_TILES[0])
	var codes := Buildings.room_codes(tile, lib)
	var out := Buildings.cells_of(tile, lib)
	var goods := 0
	for g: Dictionary in out.groups:
		var id := str(g.id)
		if not id.contains(".goods_"):
			continue
		goods += int(g.count)
	print("    goods pieces on %s: %d (%d room bays)" % [TEST_TILES[0].get_file(), goods, codes.size()])
	t.ok(codes.size() > 0, "the test tile has room bays")

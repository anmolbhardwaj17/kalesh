## The sun shadow casters of a streamed tile (P2-1190, game/world/systems/tile_casters.gd): the flat ground at grade
## stops casting, everything raised casts through one shadow-only surface a tile, the cut materials keep their own.
extends RefCounted

const TileCasters := preload("res://world/systems/tile_casters.gd")
const TileMesh := preload("res://world/systems/tile_mesh.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const GroundRoads := preload("res://world/systems/ground_roads.gd")
const TEST_TILES := "res://world/test_tiles/"
const Check := preload("res://tests/check.gd")

var t
var tree: SceneTree


static func _quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3) -> Array:
	var p := PackedVector3Array([a, b, c, d])
	var n := PackedVector3Array()
	var up := (b - a).cross(d - a).normalized()
	for i in 4:
		n.append(up)
	return [p, n, PackedInt32Array([0, 1, 2, 0, 2, 3])]


static func _surf(material: String, q: Array) -> Array:
	return [material, q[0], q[1], q[2]]


func test_ground_drops_flat_ground_at_grade_and_keeps_what_stands_up() -> void:
	var s := []
	# the ground at grade, 40 m square, and a footpath top 15 cm up: no shadow a player sees
	s.append(_surf("ground", _quad(Vector3(0, 0, 0), Vector3(0, 0, 40), Vector3(40, 0, 40), Vector3(40, 0, 0))))
	s.append(_surf("footpath", _quad(Vector3(2, 0.15, 2), Vector3(2, 0.15, 6), Vector3(30, 0.15, 6), Vector3(30, 0.15, 2))))
	# a road deck 6 m up over the ground, a kerb face and a ground bank (steep): they cast
	s.append(_surf("road", _quad(Vector3(10, 6, 10), Vector3(10, 6, 20), Vector3(20, 6, 20), Vector3(20, 6, 10))))
	s.append(_surf("kerb", _quad(Vector3(2, 0, 7), Vector3(2, 0.15, 7), Vector3(30, 0.15, 7), Vector3(30, 0, 7))))
	var bank := _quad(Vector3(34, 0, 30), Vector3(34, 1.2, 30), Vector3(38, 1.2, 30), Vector3(38, 0, 30))
	s.append(_surf("ground", bank))
	var c := TileCasters.ground(s, AABB(Vector3.ZERO, Vector3(40, 6, 40)))
	var mesh: ArrayMesh = c.mesh
	t.ok(mesh != null and mesh.get_surface_count() == 1 and mesh.surface_get_material(0) == null, "one caster surface with the default material")
	t.ok(int(c.triangles) == 6 and int(c.flat) == 4 and int(c.dropped) == 4, "the deck, the kerb face and the bank cast (6 triangles, 4 of flat materials); the ground and the footpath top at grade do not (4 dropped): %s" % [c])
	var lows := 0
	var arrays := mesh.surface_get_arrays(0)
	var pos: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var idx: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]
	for i in idx:
		lows += 1 if pos[i].y == 0.0 and pos[i].z == 0.0 else 0
	t.ok(lows == 0 and idx.size() == 18, "no index points at the dropped ground corner")


func test_ground_with_nothing_raised_casts_nothing() -> void:
	var s := [_surf("ground", _quad(Vector3(0, 0, 0), Vector3(0, 0, 40), Vector3(40, 0, 40), Vector3(40, 0, 0))),
		_surf("road", _quad(Vector3(5, 0.01, 5), Vector3(5, 0.01, 9), Vector3(35, 0.01, 9), Vector3(35, 0.01, 5)))]
	var c := TileCasters.ground(s, AABB(Vector3.ZERO, Vector3(40, 1, 40)))
	t.ok(c.mesh == null and int(c.triangles) == 0, "flat ground and a road at grade: no caster mesh")


func test_plots_merge_the_opaque_surfaces_and_keep_the_cut_ones() -> void:
	var matte := StandardMaterial3D.new()
	var both := StandardMaterial3D.new()
	both.cull_mode = BaseMaterial3D.CULL_DISABLED
	var fence := ShaderMaterial.new()
	fence.shader = Shader.new()
	fence.shader.code = "shader_type spatial;\nrender_mode cull_disabled;\nvoid fragment() { if (UV.x > 0.5) { discard; } }\n"
	var mats := {"matte": matte, "brick": matte, "fence_bars": fence, "flex": both}
	var surfs := []
	for k: String in ["matte", "brick", "fence_bars", "flex"]:
		var q := _quad(Vector3(0, 0, 0), Vector3(0, 2, 0), Vector3(3, 2, 0), Vector3(3, 0, 0))
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = q[0]
		a[Mesh.ARRAY_NORMAL] = q[1]
		a[Mesh.ARRAY_TEX_UV] = PackedVector2Array([Vector2.ZERO, Vector2(0, 1), Vector2(1, 1), Vector2(1, 0)])
		a[Mesh.ARRAY_INDEX] = q[2]
		surfs.append([k, a])
	var c := TileCasters.plots(surfs, mats)
	var mesh: ArrayMesh = c.mesh
	t.ok(mesh != null and mesh.get_surface_count() == 3 and int(c.own) == 2, "the two opaque surfaces merge into one, the fence and the two sided board keep theirs (%d surfaces)" % [mesh.get_surface_count() if mesh else -1])
	t.ok(mesh.surface_get_material(0) == null and mesh.surface_get_material(1) == fence and mesh.surface_get_material(2) == both, "the cut surfaces cast with their own material")
	t.ok(mesh.surface_get_array_index_len(0) == 12 and int(c.triangles) == 8, "the merged surface holds both quads (12 indices)")
	t.ok(TileCasters.own_surface(fence) and TileCasters.own_surface(both) and not TileCasters.own_surface(matte) and not TileCasters.own_surface(null), "own_surface: discard and two sided materials, not plain opaque ones")


func test_real_tiles_cast_through_one_surface() -> void:
	var mats := TileMesh.stand_ins()
	var holder := Node3D.new()
	tree.root.add_child(holder)
	for id: String in ["8_-6", "-3_-7"]:
		var tile := TileReader.read(TEST_TILES + id + ".ktl")
		t.ok(tile.ok, "test tile %s reads" % id)
		if not tile.ok:
			continue
		tile["id"] = id  # the streaming core names a tile by its index id
		var gr := GroundRoads.new(holder, mats)
		var t0 := Time.get_ticks_usec()
		var part: Dictionary = gr.prepare(tile)
		var ms := float(Time.get_ticks_usec() - t0) / 1000.0
		var t1 := Time.get_ticks_usec()
		var plain: Dictionary = TileMesh.build(tile, mats, [], gr.skip)
		var plain_ms := float(Time.get_ticks_usec() - t1) / 1000.0
		var raised := 0
		for m: Dictionary in tile.header.meshes:
			if not str(m.material) in TileCasters.FLAT and not str(m.material) in gr.skip:
				raised += int(m.indices) / 3
		var cm: ArrayMesh = part.get("casters")
		t.ok(cm != null and cm.get_surface_count() == 1, "%s: one caster surface (%d drawn surfaces)" % [id, (part.mesh as ArrayMesh).get_surface_count()])
		var ct := int(part.caster_triangles)
		t.ok(ct >= raised and ct < int(part.triangles), "%s: every raised triangle casts (%d of them), the caster holds %d of %d drawn triangles" % [id, raised, ct, int(part.triangles)])
		print("  tile_casters %s: prepare %.2f ms with the casters, %.2f ms without (%s)" % [id, ms, plain_ms, Check.machine_load().line])
		# attach: the drawn mesh casts no shadow, the caster node is shadow only; dispose frees both
		gr.attach(tile, part)
		var drawn := holder.get_node_or_null("ground_roads_%s" % tile.id) as GeometryInstance3D
		var cn := holder.get_node_or_null("ground_roads_casters_%s" % tile.id) as GeometryInstance3D
		t.ok(drawn != null and drawn.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_OFF, "%s: the drawn tile mesh casts no shadow" % id)
		t.ok(cn != null and cn.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY and cn.position == drawn.position, "%s: the caster node is shadow only, at the tile origin" % id)
		t.ok(int(gr.info().casterTriangles) == ct, "info counts the live caster triangles")
		gr.dispose(tile, part)
		t.ok(holder.get_child_count() == 0 and int(gr.info().casterTriangles) == 0, "%s: dispose frees both nodes" % id)
		plain.mesh = null
	holder.free()


func test_casters_off_keeps_the_drawn_mesh_casting() -> void:
	var holder := Node3D.new()
	tree.root.add_child(holder)
	var tile := TileReader.read(TEST_TILES + "-3_-7.ktl")
	tile["id"] = "-3_-7"
	var gr := GroundRoads.new(holder, TileMesh.stand_ins())
	gr.casters = false
	var part: Dictionary = gr.prepare(tile)
	gr.attach(tile, part)
	var drawn := holder.get_node_or_null("ground_roads_%s" % tile.id) as GeometryInstance3D
	t.ok(not part.has("casters") and drawn != null and drawn.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_ON and holder.get_child_count() == 1, "--style-off=casters: the drawn mesh casts as before, no caster node")
	gr.dispose(tile, part)
	holder.free()



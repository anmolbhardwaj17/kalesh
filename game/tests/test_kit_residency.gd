## The district residency set of the kit textures (P2-510, game/world/kits/kit_residency.gd): the common kit bound at
## once, a wanted kit loaded on the threaded loader and bound by tick, ensure binding at once (counted), a kit no tile
## wants freed after the grace, the margin ring from the district map, stale wants dropped, and the lazy module library:
## only the shell kit's images until the set binds a kit, and unbind taking them off again. (P2-541) The buildings
## system's tick follows the streaming focus with the margin ring and passes over a focus node that was freed.
extends RefCounted

const Residency := preload("res://world/kits/kit_residency.gd")
const Library := preload("res://world/kits/module_library.gd")
const Buildings := preload("res://world/systems/buildings.gd")

var t
var tree: SceneTree


class FakeLib:
	extends RefCounted
	var bound := {}
	var unbound := []

	func bind_kit(kit: String, tex: Dictionary) -> void:
		bound[kit] = tex

	func unbind_kit(kit: String) -> void:
		bound.erase(kit)
		unbound.append(kit)


## (P2-541) The streamed city as the buildings system's tick reads it: core.target, booted, index.
class FakeCity:
	extends Node3D
	var core: Node = null
	var booted := true
	var index: RefCounted = null


class FakeCore:
	extends Node
	var target: Node3D = null


## A residency set that counts what the buildings system's tick asks of it.
class CountingResidency:
	extends Residency
	var ticks := 0
	var nears: Array = []

	func scan(_index: RefCounted, _kit_of: Dictionary) -> void:
		pass

	func near(focus: Vector3) -> void:
		nears.append(focus)

	func tick() -> void:
		ticks += 1


func _settle(r: Residency, kit: String) -> void:
	var t0 := Time.get_ticks_msec()
	while r.state.get(kit, "") != "in" and Time.get_ticks_msec() - t0 < 5000:
		r.tick()
		OS.delay_msec(5)


func test_common_kit_is_bound_at_once_and_never_freed() -> void:
	var lib := FakeLib.new()
	var r := Residency.new(lib, PackedStringArray(["hotel"]))
	t.ok(lib.bound.has("hotel") and r.state.get("hotel") == "in", "the common kit is bound when the set is made")
	var tex: Dictionary = lib.bound["hotel"]
	t.ok(tex.get("tiles") is TextureLayered and tex.get("atlas") is Texture2D and tex.get("signs") is Texture2D, "tiles, atlas and signs reach the library (%s)" % [tex.keys()])
	r.grace_s = 0.0
	r.tick()
	t.ok(r.state.get("hotel") == "in" and lib.unbound.is_empty(), "the common kit stays with no tile wanting it")


func test_a_wanted_kit_loads_on_the_loader_and_binds_on_tick() -> void:
	var lib := FakeLib.new()
	var r := Residency.new(lib, PackedStringArray(["hotel"]))
	r.want(Vector2i(1, 2), ["gali"])
	r.tick()
	t.ok(r.state.has("gali"), "tick starts the load of a wanted kit (%s)" % r.state)
	_settle(r, "gali")
	t.ok(r.state.get("gali") == "in" and lib.bound.has("gali"), "the kit is bound once its files are in")
	t.ok(r.sync_loads == 0, "no load at attach for a kit asked for ahead (%d)" % r.sync_loads)
	r.attached(Vector2i(1, 2))
	r.drop(Vector2i(1, 2))
	r.grace_s = 0.0
	r.tick()
	t.ok(not r.state.has("gali") and lib.unbound == ["gali"], "a kit no tile wants is freed after the grace (%s)" % [lib.unbound])
	t.ok(r.frees == 1, "the free is counted (%d)" % r.frees)


func test_ensure_binds_at_once_and_counts_it() -> void:
	var lib := FakeLib.new()
	var r := Residency.new(lib, PackedStringArray(["hotel"]))
	r.ensure(["bazaar", "hotel"])
	t.ok(lib.bound.has("bazaar") and r.state.get("bazaar") == "in", "ensure binds a kit not asked for yet")
	t.ok(r.sync_loads == 1, "one load at attach counted, the bound common kit is not (%d)" % r.sync_loads)


func test_the_margin_ring_wants_the_kits_of_tiles_near_the_focus() -> void:
	var lib := FakeLib.new()
	var r := Residency.new(lib, PackedStringArray(["hotel"]))
	r._cell = 250.0
	r._map = {Vector2i(0, 0): ["gali"], Vector2i(2, 0): ["office"], Vector2i(8, 0): ["lutyens"]}
	r.near(Vector3(100.0, 0.0, 100.0))
	var w := r.wanted()
	t.ok(w.has("gali") and w.has("office") and w.has("hotel"), "tiles within %d m give their kits (%s)" % [Residency.AHEAD_M, w.keys()])
	t.ok(not w.has("lutyens"), "a tile 1.9 km away does not")


func test_a_want_from_a_tile_that_never_attached_goes_stale() -> void:
	var lib := FakeLib.new()
	var r := Residency.new(lib, PackedStringArray(["hotel"]))
	r.want(Vector2i(5, 5), ["market"])
	r._want_t[Vector2i(5, 5)] = Time.get_ticks_msec() - int(Residency.STALE_S * 1000.0) - 10
	t.ok(not r.wanted().has("market"), "a read cancelled before attach stops wanting its kits")
	r.want(Vector2i(6, 6), ["market"])
	r.attached(Vector2i(6, 6))
	r._want_t[Vector2i(6, 6)] = 0
	t.ok(r.wanted().has("market"), "an attached tile keeps wanting until it is dropped")


func test_the_lazy_library_binds_only_the_shell_kit_until_asked() -> void:
	Library.lazy = true
	var lib := Library.new()
	Library.lazy = false
	t.ok(lib.residency != null, "a lazy library has a residency set")
	var shell_tiles: Variant = lib.shell_material.get_shader_parameter("kit_tiles")
	t.ok(shell_tiles is TextureLayered, "the shells have the shell kit's layers from the start")
	t.ok(lib.materials["hotel"].get_shader_parameter("kit_tiles") is TextureLayered, "the shell kit's modules are bound")
	t.ok(lib.materials["gali"].get_shader_parameter("kit_tiles") == null, "another kit has no images before it is wanted")
	lib.residency.ensure(["gali"])
	t.ok(lib.materials["gali"].get_shader_parameter("kit_tiles") is TextureLayered and lib.surf_materials["gali"].get_shader_parameter("kit_atlas") is Texture2D,
		"ensure gives the kit's modules and close surfaces their images")
	t.ok(lib.shell_materials["gali"].get_shader_parameter("kit_signs") is Texture2D, "and its shells their signs")
	lib.unbind_kit("gali")
	t.ok(lib.materials["gali"].get_shader_parameter("kit_tiles") == null and lib.shell_materials["gali"].get_shader_parameter("kit_signs") == null, "unbind takes them off")
	lib.unbind_kit("hotel")
	t.ok(lib.shell_material.get_shader_parameter("kit_tiles") is TextureLayered, "the shell kit is never unbound")
	var eager := Library.new()
	for kit: String in eager.data.kits:
		t.ok(eager.materials[kit].get_shader_parameter("kit_tiles") is TextureLayered, "an eager library binds %s at once" % kit)
	t.ok(eager.residency == null, "an eager library has no residency set")


## (P2-541) vehicle('use') frees the player's vehicle; for one frame the streaming focus (core.target) is that freed
## node, and the tick read it with `is` before is_instance_valid ("Left operand of 'is' is a previously freed instance",
## golden_pd01_solid). The tick must pass over it and still tick the set.
func test_the_buildings_tick_passes_over_a_freed_focus() -> void:
	var keep: Variant = Buildings._lib
	Buildings._lib = Library.new(false)
	var city := FakeCity.new()
	var core := FakeCore.new()
	city.core = core
	tree.root.add_child(city)
	var b := Buildings.new(city, {})
	var r := CountingResidency.new(FakeLib.new(), PackedStringArray())
	b.lib.residency = r
	var car := Node3D.new()
	car.position = Vector3(3.0, 0.0, 4.0)
	city.add_child(car)
	core.target = car
	b.tick()
	t.ok(r.nears.size() == 1 and r.nears[0] == Vector3(3.0, 0.0, 4.0) and r.ticks == 1, "a live focus gives the set its margin ring (%s, %d ticks)" % [r.nears, r.ticks])
	car.free()
	b.tick()
	t.ok(r.nears.size() == 1, "a freed focus gives no margin ring (%d)" % r.nears.size())
	t.ok(r.ticks == 2, "the tick runs on past a freed focus (%d ticks)" % r.ticks)
	core.free()
	city.free()
	Buildings._lib = keep

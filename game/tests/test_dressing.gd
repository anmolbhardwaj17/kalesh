## The street dressing by recipe (P2-013, game/world/systems/dressing.gd): a tile record of library props turns into one
## MultiMesh per kind and level with the kind's own levels and ranges, small dressing casts no sun shadow (only the
## big kinds' nearest level does), the props are solid (a static body a tile, a shape per instance; the kinds the eye sees through in a second body a
## sight line leaves out), a stall's roof is never ground to the people probe (P2-299), the life
## points are counted and never drawn, each cell draws the level of the camera's distance to it, and a disposed tile leaves
## nothing behind.
extends RefCounted

const Check := preload("res://tests/check.gd")
const Dressing := preload("res://world/systems/dressing.gd")
const PropLib := preload("res://world/props/prop_library.gd")
const Scan := preload("res://ai/people_scan.gd")

var t
var tree: SceneTree


func _folder() -> String:
	var dir := Check.tmp_dir("test_dressing")
	DirAccess.make_dir_recursive_absolute(dir + "dress")
	var rec := {
		"d": [["bollard_striped", 10.0, 0.15, 10.0, 0.3, 1.02], ["bollard_striped", 12.0, 0.15, 10.0, 2.1, 0.95],
			["dustbin_street", 14.0, 0.15, 10.5, 3.0, 1.0], ["stall_tarp", 20.0, 0.15, 12.0, 1.57, 1.0],
			["no_such_kind", 30.0, 0.15, 12.0, 0.0, 1.0]],
		"life": [["person", 11.0, 0.15, 11.0, 0.0], ["vendor", 20.5, 0.15, 12.6, 1.57], ["two_wheeler", 15.0, 0.15, 9.0, 0.0]],
	}
	var f := FileAccess.open(dir + "dress/0_0.json", FileAccess.WRITE)
	f.store_string(JSON.stringify(rec))
	f.close()
	return dir


func test_a_tile_draws_its_kinds_solid_and_counts_its_life() -> void:
	var dir := _folder()
	var root := Node3D.new()
	tree.root.add_child(root)
	var sys := Dressing.new(root, dir, {"tiles": {"0_0": [5, 3]}, "kinds": {"bollard_striped": 2, "dustbin_street": 1, "stall_tarp": 1}})
	t.ok(sys.kinds.size() == 3, "the three kinds of the index are loaded from the library (%d)" % sys.kinds.size())
	var tile := {"key": Vector2i(0, 0), "origin": Vector3(0, 200, 0)}
	var part: Variant = sys.prepare(tile)
	t.ok(int(part.props) == 4, "four props of known kinds (the unknown one is left out): %d" % int(part.props))
	t.ok(int(part.life) == 3, "three life points counted: %d" % int(part.life))
	var guard := 0
	while not sys.attach(tile, part) and guard < 50:
		guard += 1
	var levels := 0
	for k: String in ["bollard_striped", "dustbin_street", "stall_tarp"]:
		levels += (PropLib.kind(k).lods as Array).size()
	t.ok((part.nodes as Array).size() == levels, "one MultiMesh per kind and level (%d of %d)" % [(part.nodes as Array).size(), levels])
	var bollards := 0
	for n: Node in part.nodes:
		var mi := n as MultiMeshInstance3D
		t.ok(str(mi.name).begins_with("Dress_"), "%s is named for the stream layers hook" % mi.name)
		var kind := str(mi.get_meta("prop_kind"))
		var cast := mi.cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		# rule lk_prop_near_shadow (2026-11-21): a walk-up prop's near level casts a sun shadow
		if (kind == "bollard_striped" or kind == "dustbin_street") and str(mi.name).contains("_lod0_"):
			t.ok(cast, "%s: the near level of a walk-up prop casts a sun shadow" % mi.name)
		if kind == "dustbin_street" and str(mi.name).contains("_lod2_"):
			t.ok(not cast, "%s: a far level (from 51 m) casts no sun shadow" % mi.name)
		if kind == "bollard_striped":
			t.ok(mi.position == tile.origin, "the tile's MultiMesh sits at the tile origin")
			t.ok(mi.multimesh == null, "%s: no MultiMesh drawn before a band pass (an empty level is no draw call)" % mi.name)
	# (P2-301) the debug rule of the golden audit's before count: only the big kinds' nearest level casts (the rule
	# before P2-160), then back to the game's rule
	var lod0 := func(kind: String) -> MultiMeshInstance3D:
		for n: Node in part.nodes:
			if str(n.get_meta("prop_kind")) == kind and int(n.get_meta("prop_lod")) == 0:
				return n as MultiMeshInstance3D
		return null
	sys.set_shadow_rule("big")
	t.ok(lod0.call("bollard_striped").cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_OFF and lod0.call("stall_tarp").cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_OFF,
		"the old rule: the bollard's near level casts nothing, the stall's does")
	sys.set_shadow_rule("near")
	t.ok(lod0.call("bollard_striped").cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_OFF and sys.shadow_rule == "near", "back on the game's rule the bollard's near level casts again")
	for g: Dictionary in part.banded:
		if str(g.kind) == "bollard_striped":
			bollards = (g.mms[0] as MultiMesh).instance_count
	t.ok(bollards == 2, "both bollards in their MultiMesh (%d)" % bollards)
	var body: Dictionary = part.body
	t.ok(not body.is_empty() and int(body.n) == 4, "a shape per prop (%s)" % [body.get("n", 0)])
	if not body.is_empty():
		t.ok((body.bodies as Array).size() == 2, "two static bodies: the solid props and the stall the eye sees through (%d)" % (body.bodies as Array).size())
		for rid: RID in body.bodies:
			t.ok(PhysicsServer3D.body_get_collision_layer(rid) == 1, "the props are on the world layer")
	var open := sys.sight_skip_rids()
	t.ok(open.size() == 1 and sys.see_through.has("stall_tarp") and not sys.see_through.has("dustbin_street"),
		"only the stall's body is left out of a sight line (P2-299): %d, %s" % [open.size(), sys.see_through])
	if open.size() == 1:
		t.ok(sys.kind_at(open[0], 0) == "stall_tarp", "a hit on that body names its kind: %s" % sys.kind_at(open[0], 0))
	t.ok(sys.body_rids().size() == 2, "both bodies are left out of a ground probe (%d)" % sys.body_rids().size())
	# a stall's roof is never ground (P2-299: walkers walked on a stall 2.5 m up and read 'no ground' by its edge)
	var floor_body := StaticBody3D.new()
	var floor_shape := CollisionShape3D.new()
	var fb := BoxShape3D.new()
	fb.size = Vector3(60, 1, 60)
	floor_shape.shape = fb
	floor_body.add_child(floor_shape)
	floor_body.position = Vector3(20, 199.65, 12)
	root.add_child(floor_body)
	await tree.physics_frame
	await tree.physics_frame
	var space := root.get_world_3d().direct_space_state
	var scan := Scan.new()
	var roof := 200.15 + 2.45
	var bare: Dictionary = scan.probe(space, null, 20.0, 12.0, roof)
	t.ok(bare.ok and absf(float(bare.y) - roof) < 0.05, "without the props link the stall's roof reads as ground (the fault): %s" % [bare])
	scan.props = sys
	var on_roof: Dictionary = scan.probe(space, null, 20.0, 12.0, roof)
	t.ok(not on_roof.ok and str(on_roof.why) != "no ground", "with it a hint on the roof finds the ground and the stall in the way: %s" % [on_roof])
	var beside: Dictionary = scan.probe(space, null, 20.0, 16.0, 200.15)
	t.ok(beside.ok and absf(float(beside.y) - 200.15) < 0.05, "and 4 m off the stall a person stands on the ground: %s" % [beside])
	# the walk grid asks with room (0.3 m): its body is a cylinder, so a bollard 0.62 m off the cell's middle is in
	# the way (a capsule's round foot passed over it and a walker stood in the bollard: P2-299 flakecheck)
	var near_bollard: Dictionary = scan.probe(space, null, 10.62, 10.0, 200.15, 0.15, 0.3)
	t.ok(not near_bollard.ok and str(near_bollard.why) == "collider", "a cell 0.62 m off a bollard is taken: %s" % [near_bollard])
	var past_bollard: Dictionary = scan.probe(space, null, 10.8, 10.0, 200.15, 0.15, 0.3)
	t.ok(past_bollard.ok, "and one 0.8 m off it is free: %s" % [past_bollard])
	# the counting rule's sight line passes through the stall's open frame and stops at the bin
	var sight := PhysicsRayQueryParameters3D.create(Vector3(20, 201.8, 6), Vector3(20, 201.7, 18), 1)
	t.ok(not space.intersect_ray(sight).is_empty(), "a plain ray meets the stall's box")
	sight.exclude = open
	t.ok(space.intersect_ray(sight).is_empty(), "a sight line that leaves the open bodies out passes through it")
	var info: Dictionary = sys.info()
	t.ok(int(info.props) == 4 and int(info.life) == 3 and int(info.tiles) == 1, "info counts the live tile: %s" % [info])
	t.ok(int((info.lifeKinds as Dictionary).get("vendor", 0)) == 1, "life points by kind: %s" % [info.lifeKinds])
	# the level is chosen per cell by the camera's distance to its props, never to the middle of the tile's kind
	sys._band_part(part, tile.origin + Vector3(21.0, 1.6, 13.5))
	t.ok(_drawn(part, "stall_tarp") == [1, 0, 0], "the stall 2 m away draws its nearest level: %s" % [_drawn(part, "stall_tarp")])
	t.ok(_drawn(part, "bollard_striped") == [2, 0, 0], "the bollards 10 m away draw their nearest level: %s" % [_drawn(part, "bollard_striped")])
	var shown := 0
	for n: Node in part.nodes:
		if str(n.get_meta("prop_kind")) == "bollard_striped" and (n as MultiMeshInstance3D).multimesh != null:
			shown += 1
	t.ok(shown == 1, "only the bollards' drawn level has its MultiMesh (%d)" % shown)
	sys._band_part(part, tile.origin + Vector3(80.0, 1.6, 12.0))
	t.ok(_drawn(part, "stall_tarp") == [0, 1, 0], "the stall 60 m away draws its middle level: %s" % [_drawn(part, "stall_tarp")])
	sys._band_part(part, tile.origin + Vector3(400.0, 1.6, 12.0))
	t.ok(_drawn(part, "bollard_striped") == [0, 0, 0], "past its last level a bollard draws nothing: %s" % [_drawn(part, "bollard_striped")])
	sys.dispose(tile, part)
	var after: Dictionary = sys.info()
	t.ok(int(after.props) == 0 and int(after.tiles) == 0 and int(after.nodes) == 0, "a disposed tile leaves nothing: %s" % [after])
	t.ok((part.nodes as Array).is_empty() and (part.body as Dictionary).is_empty(), "its nodes and body are freed")
	t.ok(sys.body_rids().is_empty() and sys.sight_skip_rids().is_empty(), "and its bodies are off the lists")
	root.queue_free()


func test_a_level_is_culled_by_the_box_of_its_drawn_props() -> void:
	# P2-296: the engine's box of a MultiMesh spans every row of its buffer, the unused zero rows at the tile origin
	# too, so a tile's bollards near the camera were culled by a box from the tile corner to the far end of the tile:
	# every tile's level stayed in the view and the sun's shadow pass (a third of the dressing's draw calls at the
	# Chowk mouth, city_dressing_busiest). The box is the MultiMesh's custom_aabb (the headless server keeps no box of
	# its own: get_aabb() reads empty here)
	var dir := Check.tmp_dir("test_dressing_box")
	DirAccess.make_dir_recursive_absolute(dir + "dress")
	var f := FileAccess.open(dir + "dress/0_0.json", FileAccess.WRITE)
	f.store_string(JSON.stringify({"d": [["bollard_striped", 100.0, 0.15, 100.0, 0.3, 1.0], ["bollard_striped", 101.0, 0.15, 100.0, 1.0, 1.1],
		["bollard_striped", 180.0, 0.4, 100.0, 2.0, 0.9]], "life": []}))
	f.close()
	var root := Node3D.new()
	tree.root.add_child(root)
	var sys := Dressing.new(root, dir, {"tiles": {"0_0": [3, 0]}, "kinds": {"bollard_striped": 3}})
	var tile := {"key": Vector2i(0, 0), "origin": Vector3(0, 200, 0)}
	var part: Variant = sys.prepare(tile)
	var guard := 0
	while not sys.attach(tile, part) and guard < 50:
		guard += 1
	sys._band_part(part, tile.origin + Vector3(100.0, 1.6, 95.0))
	t.ok(_drawn(part, "bollard_striped") == [2, 0, 1], "the two near bollards draw level 0, the one 80 m off level 2: %s" % [_drawn(part, "bollard_striped")])
	var mms: Array = []
	for g: Dictionary in part.banded:
		if str(g.kind) == "bollard_striped":
			mms = g.mms
	if mms.size() == 3:
		var near: AABB = (mms[0] as MultiMesh).custom_aabb
		var far: AABB = (mms[2] as MultiMesh).custom_aabb
		t.ok(near.has_point(Vector3(100, 0.6, 100)) and near.has_point(Vector3(101, 0.6, 100)), "the near level's box holds its bollards: %s" % [near])
		t.ok(not near.has_point(Vector3(0.5, 0.2, 0.5)) and near.size.x < 6.0 and near.size.z < 6.0,
			"and nothing else: not the tile corner (the unused rows) nor the far bollard: %s" % [near])
		t.ok(far.has_point(Vector3(180, 0.9, 100)) and far.size.x < 4.0 and not far.has_point(Vector3(100, 0.6, 100)), "the far level's box is its one bollard: %s" % [far])
		var kd: Dictionary = PropLib.kind("bollard_striped")
		var top := 0.4 + (kd.aabb as AABB).end.y * 1.1
		t.ok(far.end.y >= top - 0.01 and near.position.y <= 0.15 + minf((kd.aabb as AABB).position.y, 0.0) + 0.001, "and reaches the model's top and foot at its scale: %s" % [far])
	# the camera walks past: the far bollard comes near, its box follows the cells drawn at each level
	sys._band_part(part, tile.origin + Vector3(178.0, 1.6, 104.0))
	t.ok(_drawn(part, "bollard_striped") == [1, 0, 2], "now the far one is near: %s" % [_drawn(part, "bollard_striped")])
	if mms.size() == 3:
		var near2: AABB = (mms[0] as MultiMesh).custom_aabb
		t.ok(near2.has_point(Vector3(180, 0.9, 100)) and not near2.has_point(Vector3(100, 0.6, 100)), "level 0's box moved to it: %s" % [near2])
	sys.dispose(tile, part)
	root.queue_free()


func test_a_folder_without_dressing_has_none() -> void:
	t.ok(Dressing.load_index("res://nowhere/").is_empty(), "no dress.json: no dressing system")


## (P2-1041) The wire mass (dress records `m`) is drawn only with the game arg --wire-mass=on; without it, or with any
## other value, the street is as it stands.
func test_the_wire_mass_is_off_unless_asked_for() -> void:
	t.ok(not Dressing.mass_on(PackedStringArray()), "no arg: no wire mass")
	t.ok(not Dressing.mass_on(PackedStringArray(["--wire-mass=off"])), "--wire-mass=off: no wire mass")
	t.ok(Dressing.mass_on(PackedStringArray(["--wire-mass=on"])), "--wire-mass=on: the mass")
	t.ok(Dressing.mass_on(PackedStringArray(["--wire-mass", "on"])), "--wire-mass on: the mass")


## Instances drawn per level of a kind in a prepared part.
func _drawn(part: Dictionary, kind: String) -> Array:
	for g: Dictionary in part.banded:
		if str(g.kind) == kind:
			var out := []
			for mm: MultiMesh in g.mms:
				out.append(mm.visible_instance_count)
			return out
	return []


## A hung bay (P2-353): its record's span shears the bay along its chord (tools/bake/areas/dressing_wires.ts hang): the
## bay's ends (local x -+4, y TOP) land on both clamps, its sag stays vertical, its width unscaled; a plain record keeps
## its turn and scale.
func test_a_hung_bay_lands_on_its_clamps() -> void:
	var a := Vector3(10.0, 7.85, 0.5)
	var b := Vector3(38.0, 7.6, 6.5)
	var sy := 1.5
	var c := (b - a) / 8.0
	var mid := (a + b) * 0.5 - Vector3(0.0, 1.55 * sy, 0.0)
	var yaw := atan2(-(b - a).z, (b - a).x)
	var xf := Dressing.record_xf(["kit_cables", mid.x, mid.y, mid.z, yaw, 1.0, 1, [c.x, c.y, c.z, sy]])
	t.ok((xf * Vector3(-4.0, 1.55, 0.0)).distance_to(a) < 1e-3, "the bay's -X end is on the first clamp: %s" % [xf * Vector3(-4.0, 1.55, 0.0)])
	t.ok((xf * Vector3(4.0, 1.55, 0.0)).distance_to(b) < 1e-3, "the bay's +X end is on the second clamp: %s" % [xf * Vector3(4.0, 1.55, 0.0)])
	t.near(xf.basis.y.y, sy, 1e-5, "the sag is vertical and scaled")
	t.near(xf.basis.z.length(), 1.0, 1e-5, "the bay's width is unscaled")
	t.near(xf.basis.z.dot(Vector3(b - a).normalized()), 0.0, 0.05, "the width is across the chord")
	var plain := Dressing.record_xf(["bollard_striped", 1.0, 2.0, 3.0, 0.5, 1.1])
	t.ok(plain.basis.is_equal_approx(Basis(Vector3.UP, 0.5).scaled(Vector3(1.1, 1.1, 1.1))) and plain.origin == Vector3(1, 2, 3), "a plain record keeps its turn and scale")

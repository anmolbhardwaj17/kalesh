## The panel cutter (P2-332, game/vehicles/platform/body/panels.gd and its grid, mesh and checks): the test saloon cut
## into its parts; the gaps, rolled borders and flanges (panel_check.gd); CUSTOM0 per vertex checked here on its own
## (part id, dent weight 0 on glass and near a hinge, edge nearness 1 on a border and 0 past 4 cm); the swing; the
## pack passes body_pack_check and assembles on the ladder_suv chassis.
extends RefCounted

const Panels := preload("res://vehicles/platform/body/panels.gd")
const Check := preload("res://vehicles/platform/body/panel_check.gd")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")
const Vehicle := preload("res://vehicles/vehicle.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")

const PANELS := ["bumper_f", "bonnet", "door_fl", "door_fr", "door_rl", "door_rr", "boot", "wing_fl", "wing_fr", "quarter_l",
	"quarter_r", "roof", "bumper_r"]

var t
var tree: SceneTree


func _body() -> Dictionary:
	return JSON.parse_string(FileAccess.get_file_as_string("res://data/vehicles/platform/bodies/test_saloon.json"))


func _built() -> Dictionary:
	return Panels.build(_body(), {}, Vector3(0.0, 0.0, 1.34))


func test_cuts_the_test_saloon_into_its_parts() -> void:
	var r := _built()
	t.ok(r.ok, "the cutter builds the test saloon (%s)" % [r.errors])
	for id: String in PANELS:
		t.ok((r.parts as Dictionary).has(id), "part %s" % id)
	for id: String in ["glass_screen", "glass_rear", "glass_door_fl", "glass_door_rr", "arch_liner_fl", "arch_liner_rr"]:
		t.ok((r.parts as Dictionary).has(id), "part %s" % id)
	for id: String in r.parts:
		var levels: Array = r.parts[id].levels
		t.ok(levels.size() == 4, "%s has four levels" % id)
	t.ok(str(r.parts.door_fl.mount.kind) == "hinge" and str(r.parts.bonnet.mount.kind) == "hinge" and str(r.parts.boot.mount.kind) == "hinge", "doors, bonnet and boot hinge")
	t.ok(str(r.parts.glass_door_fl.mount.get("parent", "")) == "door_fl", "a door's glass is mounted in its door")
	t.ok(str(r.parts.glass_screen.mount.kind) == "bonded", "the screen is bonded")
	var again := _built()
	t.ok(is_same(r, again), "the second build is the cached one")


func test_gaps_borders_and_flanges() -> void:
	var r := _built()
	var g := Check.gaps(r.parts)
	t.ok(int(g.panel.n) > 100 and int(g.bumper.n) > 50, "gaps measured (%d panel, %d bumper)" % [g.panel.n, g.bumper.n])
	t.ok(float(g.panel.minMm) >= 3.0 and float(g.panel.maxMm) <= 5.0, "panel gaps 3 to 5 mm (%s to %s)" % [g.panel.minMm, g.panel.maxMm])
	t.ok(float(g.bumper.minMm) >= 5.0 and float(g.bumper.maxMm) <= 7.0, "bumper gaps 5 to 7 mm (%s to %s)" % [g.bumper.minMm, g.bumper.maxMm])
	t.ok(float(g.panel.minDepthMm) >= 6.0 and float(g.bumper.minDepthMm) >= 6.0, "every gap 6 mm deep or more (%s)" % g.panel.minDepthMm)
	t.ok(int(g.unpaired) == 0, "every border run has a partner across its cut (%d unpaired)" % g.unpaired)
	var ro := Check.rolled(r.parts)
	t.ok(int(ro.notRolled) == 0 and int(ro.chains) > 500, "every border rolled in two rows (%d chains)" % ro.chains)
	for id: String in r.parts:
		t.ok(BodyPack.loose_edges(r.parts[id].levels[0]) == 0, "%s: no open edge without a flange" % id)
	var lip := Check.lip(r.parts)
	t.ok(float(lip.proudMinMm) >= 12.0 and float(lip.proudMaxMm) <= 25.0, "the arch lip stands 12 to 25 mm proud (%s to %s)" % [lip.proudMinMm, lip.proudMaxMm])


## CUSTOM0 checked independently of panel_check: every vertex of every part at the player level.
func test_custom0_per_vertex() -> void:
	var r := _built()
	var verts := 0
	for id: String in r.parts:
		var p: Dictionary = r.parts[id]
		var l0: Dictionary = p.levels[0]
		var vs: PackedVector3Array = l0.verts
		var cu: PackedByteArray = l0.custom
		t.ok(cu.size() == vs.size() * 4, "%s: four bytes a vertex" % id)
		var bad_id := 0
		var glass_dent := 0
		var hinge_dent := 0
		var m: Dictionary = p.mount
		for i in vs.size():
			verts += 1
			if cu[i * 4] != int(p.idx) or cu[i * 4] == 0:
				bad_id += 1
			if bool(p.glass) and cu[i * 4 + 1] != 0:
				glass_dent += 1
			if str(m.kind) == "hinge":
				var q: Vector3 = vs[i] - (m.pivot as Vector3)
				var ax: Vector3 = m.axis
				if (q - ax * q.dot(ax)).length() < 0.03 and cu[i * 4 + 1] != 0:
					hinge_dent += 1
		t.ok(bad_id == 0, "%s: every vertex carries its part id %d (%d do not)" % [id, p.idx, bad_id])
		t.ok(glass_dent == 0, "%s: no dent weight on glass (%d)" % [id, glass_dent])
		t.ok(hinge_dent == 0, "%s: no dent weight within 3 cm of the hinge (%d)" % [id, hinge_dent])
	# edge nearness: 1 on every border vertex, 0 past 4 cm (brute force against the border lines of a door and the bonnet)
	for id: String in ["door_fl", "bonnet", "wing_fr"]:
		var p: Dictionary = r.parts[id]
		var l0: Dictionary = p.levels[0]
		var vs: PackedVector3Array = l0.verts
		var cu: PackedByteArray = l0.custom
		var border := {}
		var lines := []
		var chains: Array = p.chains
		for ch: Dictionary in chains:
			for q: Vector3 in ch.pts:
				border[Vector3i((q * 1e5).round())] = true
		for i in chains.size():
			for j in range(i + 1, chains.size()):
				if int(chains[j].loop) == int(chains[i].loop):
					lines.append([(chains[i].pts as Array)[0], (chains[j].pts as Array)[0]])
					break
		var on_not_one := 0
		var far_not_zero := 0
		var mid := 0
		for i in vs.size():
			var e := cu[i * 4 + 2]
			if border.has(Vector3i((vs[i] * 1e5).round())):
				if e != 255:
					on_not_one += 1
				continue
			var d := INF
			for s: Array in lines:
				d = minf(d, vs[i].distance_to(Geometry3D.get_closest_point_to_segment(vs[i], s[0], s[1])))
			if d > 0.0405 and e != 0:
				far_not_zero += 1
			if e > 0 and e < 255:
				mid += 1
		t.ok(on_not_one == 0, "%s: edge nearness 1 on every border vertex (%d not)" % [id, on_not_one])
		t.ok(far_not_zero == 0, "%s: edge nearness 0 past 4 cm (%d not)" % [id, far_not_zero])
		t.ok(mid > 0, "%s: nearness falls off between (%d vertices)" % [id, mid])
	t.ok(verts > 10000, "vertices checked (%d)" % verts)


func test_hinged_parts_swing_clear_and_show_an_edge() -> void:
	var r := _built()
	for id: String in ["door_fl", "door_fr", "door_rl", "door_rr", "bonnet", "boot"]:
		var m: Dictionary = r.parts[id].mount
		var lim: Array = m.limits_deg
		var prev := 0.0
		var worst := 0.0
		for a: float in [0.2, 0.4, 0.6, 0.8, 1.0]:
			var deg := lerpf(float(lim[0]), float(lim[1]), a)
			worst = maxf(worst, float(Check.swing(r.parts, id, deg, prev).maxCrossMm))
			prev = deg
		t.ok(worst <= 3.0, "%s swings clear of the body (%s mm at worst)" % [id, worst])
		t.ok(Check.edge_mm(r.parts[id]) >= 6.0, "%s shows an edge 6 mm thick or more (%s)" % [id, Check.edge_mm(r.parts[id])])


func test_pack_passes_the_check_and_assembles_on_ladder_suv() -> void:
	var pk := BodyPack.load_id("test_saloon", {"frontAxleZ": -1.34, "tyreR": 0.33, "archUpF": 0.1, "archUpR": 0.11})
	var c := BodyPack.check(pk)
	t.ok(c.ok, "body_pack_check passes (%s)" % [c.errors])
	var fit := PlatformCars.build("test_saloon")
	t.ok(fit.ok, "test_saloon fits the ladder_suv chassis (%s)" % [fit.errors])
	var v: RigidBody3D = Vehicle.new()
	v.tune_path = PlatformCars.path_of("test_saloon")
	v.is_player = false
	tree.root.add_child(v)
	var kit: RefCounted = v.body_kit
	t.ok(kit != null and bool(kit.check.ok), "the saloon's pack assembles on the chassis")
	if kit != null:
		for i in 4:
			var arch: Vector3 = kit.mount(["arch_fl", "arch_fr", "arch_rl", "arch_rr"][i]).pos
			var hub: Vector3 = (v.rig.hubs[i] as Node3D).position
			t.less(absf(arch.z - hub.z), 0.005, "arch %d over its wheel along the car (%.4f)" % [i, arch.z - hub.z])
		var o: Dictionary = kit.open("door_rl", 1.0)
		t.ok(bool(o.apart) and "glass_door_rl" in kit.hidden_ids(), "the rear door opens with its glass")
		kit.open("door_rl", 0.0)
		t.ok(int(kit.stats().bodyDrawCalls) == 2, "shut: one body and one glass surface")
	v.free()

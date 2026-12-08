## The wear decals of the golden street (P2-754, game/world/kits/wear_decals.gd, recipe game/data/wear_decals.json): the
## counts follow the recipe within 15 percent on a front like plots M1 to M6 and C1 to C4 (the table is printed), the
## wall marks stand a layer step off the skin and never on a shop's opening, the ground marks lie on the ground and
## stop at the kerb, a plot's marks come back the same, and a cell draws at most 5 groups (12 allowed).
extends RefCounted

const Wear := preload("res://world/kits/wear_decals.gd")

var t

const PLOTS := ["M1", "M2", "M3", "M4", "M5", "M6", "C1", "C2", "C3", "C4"]


## A 3-storey front of `n` bays facing +X along -Z from `z0`, ground floor shops with a door every fourth bay and a
## blank bay every fifth, windows over them (one blank), a parapet on top: [{part, xf, plot}].
func _front(plot: String, x: float, z0: float, n: int) -> Array:
	var out := []
	var b := Basis(Vector3(0, 0, -1), Vector3.UP, Vector3(1, 0, 0))
	for i in n:
		var z := z0 - 3.0 * float(i)
		var gf := "gf_door" if i % 4 == 1 else ("gf_plain" if i % 5 == 3 else "gf_shop")
		out.append({"part": gf, "xf": Transform3D(b, Vector3(x, 0.0, z)), "plot": plot})
		for f in 2:
			out.append({"part": "up_blank" if i % 3 == 2 else "up_window", "xf": Transform3D(b, Vector3(x, 3.2 * (f + 1), z)), "plot": plot})
		out.append({"part": "roof_parapet", "xf": Transform3D(b, Vector3(x, 9.6, z)), "plot": plot})
	return out


## Flat ground at 0 with a 4 m footpath at +0.15 in front of x (the kerb at x + 4), or all paving when `paving`.
func _height(x0: float, paving: bool) -> Callable:
	return func(x: float, _z: float, _from: float) -> float:
		if paving:
			return 0.0
		return 0.15 if x < x0 + 4.0 else 0.0


func _plan_all() -> Dictionary:
	var bays := []
	var x := 0.0
	for p: String in PLOTS:
		bays.append_array(_front(p, x, 0.0, 20))
		x += 100.0
	# the Chowk plots (C) have no kerb: paving to the walls
	var flat := _height(0.0, false)
	var hf := func(px: float, pz: float, fy: float) -> float:
		var k := int(floor(px / 100.0 + 0.5))
		if k >= 6:
			return 0.0
		return flat.call(px - 100.0 * float(k), pz, fy)
	return Wear.plan(bays, hf)


func test_counts_follow_the_recipe() -> void:
	var p := _plan_all()
	var rows := []
	var worst := 0.0
	for r: String in p.expected:
		var e := float(p.expected[r])
		var n := int(p.counts[r])
		var dev := absf(float(n) - e) / maxf(e, 1.0)
		worst = maxf(worst, dev)
		rows.append("%-15s expected %7.1f placed %4d  %+5.1f%%" % [r, e, n, (float(n) - e) / maxf(e, 1.0) * 100.0])
		t.ok(dev <= 0.15, "%s placed %d against the recipe's %.1f (within 15 percent)" % [r, n, e])
	print("    wear decal table, plots M1 to M6 and C1 to C4 (synthetic 60 m fronts):\n      " + "\n      ".join(rows))
	t.ok((p.quads as Array).size() > 500, "a 600 m front carries hundreds of marks (%d)" % (p.quads as Array).size())
	t.ok(worst <= 0.15, "every rule within 15 percent (worst %.1f%%)" % (worst * 100.0))


func test_wall_marks_off_the_skin_and_never_on_an_opening() -> void:
	var p := Wear.plan(_front("M2", 0.0, 0.0, 20), _height(0.0, false))
	var bad := 0
	var opening := 0
	for q: Dictionary in p.quads:
		if str(q.mat).begins_with("ground"):
			continue
		for c: Vector3 in q.corners:
			if c.x < 0.05 + 0.003 or c.x > 0.05 + 0.2:
				bad += 1
		# a shop bay's opening: 1.3 m either side of its middle, 0 to 2.55 m up (only the piers and the box above it)
		if str(q.rule) in ["damp_pier", "paan_corner", "soot_shutter"]:
			var lo := INF
			var hi := -INF
			for c: Vector3 in q.corners:
				lo = minf(lo, c.y)
				hi = maxf(hi, c.y)
			var mz := fposmod(-((q.corners[0] as Vector3).z + (q.corners[1] as Vector3).z) * 0.5 + 1.5, 3.0) - 1.5
			if str(q.rule) == "soot_shutter" and lo < 2.5:
				opening += 1
			if str(q.rule) == "damp_pier" and absf(mz) < 1.25:
				opening += 1
	t.ok(bad == 0, "every wall mark is a layer step off the skin, never inside it or floating (%d corners off)" % bad)
	t.ok(opening == 0, "no mark on a shop's opening (%d)" % opening)


func test_ground_marks_on_the_ground_and_stop_at_the_kerb() -> void:
	var p := Wear.plan(_front("M3", 0.0, 0.0, 20), _height(0.0, false))
	var off := 0
	var road := 0
	var fp := 0
	for q: Dictionary in p.quads:
		if not str(q.mat).begins_with("ground"):
			continue
		var lo := INF
		var hi := -INF
		for c: Vector3 in q.corners:
			lo = minf(lo, c.x)
			hi = maxf(hi, c.x)
			var g := 0.15 if c.x < 4.0 else 0.0
			if c.y - g < 0.005 or c.y - g > 0.05:
				off += 1
		if lo >= 4.0:
			road += 1
		elif hi < 4.0:
			fp += 1
		else:
			off += 1
	t.ok(off == 0, "every ground mark sits a few millimetres over its ground and none bridges the kerb (%d off)" % off)
	t.ok(road > 0 and fp > 0, "marks on the footpath (%d) and on the road past the kerb (%d)" % [fp, road])


func test_a_plot_keeps_its_marks() -> void:
	var a := Wear.plan(_front("M5", 0.0, 0.0, 10), _height(0.0, false))
	var b := Wear.plan(_front("M5", 0.0, 0.0, 10), _height(0.0, false))
	var same := (a.quads as Array).size() == (b.quads as Array).size()
	for i in mini((a.quads as Array).size(), (b.quads as Array).size()):
		same = same and str(a.quads[i].cell) == str(b.quads[i].cell) and (a.quads[i].corners[0] as Vector3).is_equal_approx(b.quads[i].corners[0])
	t.ok(same, "two plans of one plot give the same marks")
	var c := Wear.plan(_front("M6", 0.0, 0.0, 10), _height(0.0, false))
	var differ := false
	for i in mini((a.quads as Array).size(), (c.quads as Array).size()):
		differ = differ or str(a.quads[i].cell) != str(c.quads[i].cell)
	t.ok(differ, "another plot's marks differ")


func test_at_most_five_draws_a_cell() -> void:
	var p := _plan_all()
	var cells := {}
	for k: String in Wear.groups(p.quads):
		var ck := k.get_slice("_", 0) + "_" + k.get_slice("_", 1)
		cells[ck] = int(cells.get(ck, 0)) + 1
	var most := 0
	for k: String in cells:
		most = maxi(most, int(cells[k]))
	print("    wear decal draw calls: at most %d a 125 m cell (%d cells)" % [most, cells.size()])
	# (P2-308) five kinds now (stain, print, ground, ground_soft, ground_dark): at most one draw each
	t.ok(most <= 5 and most > 0, "at most 5 draw calls a cell, 12 allowed (%d)" % most)


func test_the_corridor_and_the_plots() -> void:
	var off := Vector2(611.0, 476.0)
	var mid := Vector3(0.7 * 1000.0 + off.x, 0.0, off.y - 4.7 * 1000.0)
	t.ok(Wear.in_corridor(mid.x, mid.z, off), "the corridor's middle is in it")
	t.ok(not Wear.in_corridor(0.5 * 1000.0 + off.x, off.y - 4.7 * 1000.0, off), "a point 160 m west is not")
	t.ok(Wear.plot_of(0.67 * 1000.0 + off.x, off.y - 4.65 * 1000.0, off) == "M2", "a point on Old Lajpat Rai Market's south front is M2")
	t.ok(Wear.recipe().get("rules", []).size() >= 10, "the recipe has its rules")
	for r: Dictionary in Wear.recipe().rules:
		for c: String in r.cells:
			t.ok(Wear.cells().has(c), "rule %s names atlas cell %s" % [r.id, c])


func test_open_ground_follows_the_recipe_and_keeps_off_the_road() -> void:
	var keep := Wear.off
	Wear.off = Vector2(621.6, 467.2)
	# 60 x 60 m of the corridor (about M3), a 10 m carriageway down its middle (walk answers NAN there)
	var x0 := 0.67 * 1000.0 + Wear.off.x
	var z0 := Wear.off.y - 4.70 * 1000.0
	var walk := func(x: float, _z: float) -> Vector2:
		return Vector2(0.0, 1.0 if absf(x - (x0 + 30.0)) < 5.0 else 0.0)
	var height := func(_x: float, _z: float, _f: float) -> float:
		return 0.0
	var p := Wear.plan_open(Vector4(x0, z0, x0 + 60.0, z0 + 60.0), walk, height)
	var worst := 0.0
	var rows := []
	for r: String in p.expected:
		var e := float(p.expected[r])
		# (a rule with a handful of marks may miss by one: within 15 percent or one mark)
		var dev := absf(float(p.counts[r]) - e) / maxf(e, 6.67)
		worst = maxf(worst, dev)
		rows.append("%s %d of %.1f" % [r, int(p.counts[r]), e])
	print("    wear decal open ground (50 x 60 m walkable): " + ", ".join(rows))
	t.ok(worst <= 0.15, "the open ground's counts within 15 percent of the recipe (worst %.1f%%)" % (worst * 100.0))
	var on_road := 0
	for q: Dictionary in p.quads:
		var c: Vector3 = (q.corners[0] + q.corners[2]) * 0.5
		if absf(c.x - (x0 + 30.0)) < 5.0 - 1.5 and not str(q.rule).begins_with("lane_"):
			on_road += 1
	t.ok(on_road == 0 and (p.quads as Array).size() > 50, "%d open marks, no walking-ground mark in the carriageway (%d)" % [(p.quads as Array).size(), on_road])
	t.ok(int(p.counts.get("lane_oil", 0)) > 0, "the carriageway carries its oil (%d)" % int(p.counts.get("lane_oil", 0)))
	Wear.off = keep


## P2-308 (judge review 2 v37 v40 v05 v11 v16): the spills, oil, asphalt patches and the wet gutter are soaked in (the
## half seen through ground_soft kind), not pasted black blotches, cards or missing slabs; the spills are fewer.
func test_spills_patches_and_gutter_are_soaked_in() -> void:
	# (batch 2) soaked in: a multiply over the ground with a soft edge, never an alpha card with its own tone
	var soft: Material = Wear.material("ground_soft")
	t.ok(soft is ShaderMaterial and (soft as ShaderMaterial).shader.code.contains("blend_mul"), "ground_soft multiplies the ground under it")
	var sk := float((soft as ShaderMaterial).get_shader_parameter("strength")) if soft is ShaderMaterial else 1.0
	t.ok(sk > 0.3 and sk <= 0.7, "ground_soft keeps part of its darkness (%s)" % sk)
	t.ok(Wear.material("ground_dark") is ShaderMaterial, "a crack soaks in too")
	t.ok(Wear.material("ground") is StandardMaterial3D, "litter and dust stay as drawn")
	var by := {}
	for r: Dictionary in Wear.recipe().rules:
		by[str(r.id)] = r
	for id: String in ["fp_spill", "open_spill", "road_patch", "road_oil", "lane_oil", "wet_gutter"]:
		t.ok(by.has(id) and str(by[id].get("mat", "")) == "ground_soft", "%s soaks in (ground_soft)" % id)
	t.ok(float(by.fp_spill.rate) <= 0.03 and float(by.open_spill.rate) <= 0.03, "a spill every 33 m2 or more, not every 17 m2")


## (P2-1024) A tile's plans kept in the baked store read back the same to the bit (Wear.tick places from them instead
## of casting its rays again: about 0.8 s a Chowk tile on the main thread), under their own key only; the key follows
## the bays handed over.
func test_a_stored_plan_reads_back_the_same() -> void:
	const BakedLibs := preload("res://world/baked/baked_libs.gd")
	var made := {"pl": _plan_all()}
	var idx := {"bake": "b", "composite": "c", "frame": "f"}
	var bays := _front("M5", 0.0, 0.0, 10)
	var key := Wear.plan_key(idx, "test_tile", bays)
	if key == "":
		t.skip("the baked store is off in this run")
		return
	t.ok(BakedLibs.write("wear_test", "test_tile", key, made), "the plans are stored")
	var got: Variant = BakedLibs.read("wear_test", "test_tile", key)
	t.ok(got is Dictionary and var_to_bytes(got) == var_to_bytes(made), "they read back the same to the bit (%d quads)" % (made.pl.quads as Array).size())
	t.ok(Wear.plan_key(idx, "test_tile", _front("M5", 0.0, 0.0, 11)) != key and Wear.plan_key(idx, "test_tile2", bays) != key, "another front or tile is another key")
	t.ok(BakedLibs.read("wear_test", "test_tile", Wear.plan_key(idx, "test_tile", _front("M5", 0.0, 0.0, 11))) == null, "a plan is read under its own key only")
	BakedLibs.drop("wear_test", "test_tile")


## (P2-1029) The stored plans are rebuilt whenever what the rays read changes: the city's bake hashes and the code that
## makes the ground they hit (the closure of PLAN_ROOTS holds the ground, collider, lane and building systems), so the
## snapshot warm-up (harness/bin/warmstores.mjs) pays the rebuild once instead of the key getting narrower.
func test_the_plan_key_follows_its_real_inputs() -> void:
	const BakedLibs := preload("res://world/baked/baked_libs.gd")
	var bays := _front("M5", 0.0, 0.0, 10)
	var idx := {"bake": "b", "composite": "c", "frame": "f"}
	var key := Wear.plan_key(idx, "test_tile", bays)
	if key == "":
		t.skip("the baked store is off in this run")
		return
	t.ok(Wear.plan_key(idx.duplicate(), "test_tile", bays) == key, "the same inputs are the same key")
	for k: String in ["bake", "composite", "frame"]:
		var other := idx.duplicate()
		other[k] = "rebaked"
		t.ok(Wear.plan_key(other, "test_tile", bays) != key, "a new %s hash is a new key" % k)
	var files := BakedLibs.closure(Wear.PLAN_ROOTS, func(p: String) -> String: return FileAccess.get_file_as_string(p))
	for f: String in ["res://world/kits/wear_decals.gd", "res://world/world_stream.gd", "res://world/systems/ground_roads.gd",
			"res://world/systems/colliders.gd", "res://world/systems/lanes.gd", "res://world/systems/buildings.gd", "res://world/systems/tile_mesh.gd"]:
		t.ok(f in files, "the plans' code key follows %s" % f.get_file())
	var code := BakedLibs.code_key(Wear.PLAN_ROOTS)
	t.ok(BakedLibs.key_of(code, {"id": "x"}) != BakedLibs.key_of(code.md5_text(), {"id": "x"}), "a world code change is a new key")

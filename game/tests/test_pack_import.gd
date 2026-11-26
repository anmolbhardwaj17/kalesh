## The imported body packs (P2-335, tools/vehicles/build.mjs --body; game/vehicles/platform/pack_import.gd): the
## Scorpio N file's pack suv_n_import and the fused fixture test_saloon_fused (the test saloon's pack merged into one
## mesh and cut again by its parts map). Each passes body_pack_check; the Scorpio's needs sit within 1 percent of the
## real figures and its levels within their budgets (wheels in); CUSTOM0 is checked per vertex as the panel task's test
## does (part id, no dent on glass or within 3 cm of a hinge, edge nearness 1 on a border vertex and 0 from 4 cm, a
## fall off between); every open edge has its flange at every level; the pack assembles on the ladder_suv chassis with
## the file's own wheels on the wheel nodes. A pack whose file is not there is skipped with a note (the packs are
## committed, so it never is in a full checkout).
extends RefCounted

const BodyPack := preload("res://vehicles/platform/body_pack.gd")
const PackImport := preload("res://vehicles/platform/pack_import.gd")
const PackModels := preload("res://vehicles/platform/pack_models.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const Vehicle := preload("res://vehicles/vehicle.gd")

const PACKS := ["suv_n_import", "test_saloon_fused"]

var t
var tree: SceneTree


func _pack(id: String) -> Dictionary:
	if not PackImport.exists(id):
		return {}
	return BodyPack.load_id(id, {})


func test_import_packs_pass_the_check() -> void:
	for id: String in PACKS:
		var pk := _pack(id)
		if pk.is_empty():
			t.ok(true, "%s: no pack file (skipped)" % id)
			continue
		var c := BodyPack.check(pk)
		t.ok(c.ok, "%s passes body_pack_check (%s)" % [id, c.errors.slice(0, 8)])
		t.ok(str(pk.source.kind) == "import" and str(pk.source.licence) != "" and str(pk.source.credit) != "", "%s carries its licence and credit" % id)
		for pid: String in pk.order:
			var m: Dictionary = pk.parts[pid].mount
			if str(m.kind) == "hinge":
				t.ok(m.pivot is Vector3 and m.axis is Vector3, "%s %s: hinge pivot and axis" % [id, pid])


func test_scorpio_needs_and_levels() -> void:
	var pk := _pack("suv_n_import")
	if pk.is_empty():
		t.ok(true, "suv_n_import: no pack file (skipped)")
		return
	var n: Dictionary = pk.needs
	var wb := float(n.wheelbase_m)
	var length := float((n.box_m as Array)[2])
	t.ok(absf(wb - 2.75) / 2.75 <= 0.01, "wheelbase %.3f m within 1 percent of 2.750" % wb)
	t.ok(absf(length - 4.662) / 4.662 <= 0.01, "length %.3f m within 1 percent of 4.662" % length)
	for pid: String in ["bonnet", "door_fl", "door_fr", "door_rl", "door_rr", "tailgate", "bumper_f", "bumper_r", "glass_screen", "lamp_head_l", "lamp_head_r", "lamp_tail_l", "lamp_tail_r"]:
		t.ok((pk.parts as Dictionary).has(pid), "part %s" % pid)
	var tris := [0, 0, 0, 0]
	for pid: String in pk.order:
		for k in 4:
			tris[k] += BodyPack.tris(pk.parts[pid].levels[k])
	var car := mini(int(pk.get("car_tris", BodyPack.CAR_TRIS)), BodyPack.CAR_TRIS_MAX)
	t.ok(tris[0] <= car, "player level %d triangles (%d or less)" % [tris[0], car])
	var w: Dictionary = pk.get("wheels", {})
	t.ok(w.has("r") and w.has("l") and not (w.r.levels as Array).is_empty(), "the file's own wheels are in the pack")
	if w.has("r"):
		var w0 := BodyPack.tris(w.r.levels[0]) + (BodyPack.tris(w.r.caliper[0]) if not (w.r.caliper as Array).is_empty() else 0)
		t.ok(w0 <= 3300, "a player wheel with its caliper %d triangles (3,300 or less)" % w0)
	var m := PackModels.build("suv_n_import", pk, float(n.tyre_radius_m), float(n.tyre_width_m))
	var lt: Array = m.meta.levelTris
	var budget: Array = PackModels.BUDGET
	for k in 4:
		t.ok(int(lt[k]) <= budget[k], "traffic level %d: %d triangles with the wheels (%d or less)" % [k, lt[k], budget[k]])


## P2-344 round 2: the Bichhoo game pack. It passes the check; its player level is the gentle cut (200,000 to 300,000
## triangles with the four drawn wheels and calipers), traffic level 0 15,000 or less with the wheels, the far levels in
## their budgets; the parody marks are their own cut-out badge parts on the plate sheet (the pack carries the sheet).
func test_bichhoo_gentle_pack() -> void:
	var pk := _pack("suv_bichhoo")
	if pk.is_empty():
		t.ok(true, "suv_bichhoo: no pack file (skipped)")
		return
	var c := BodyPack.check(pk)
	t.ok(c.ok, "suv_bichhoo passes body_pack_check (%s)" % [c.errors.slice(0, 8)])
	var body := 0
	for pid: String in pk.order:
		body += BodyPack.tris(pk.parts[pid].levels[0])
	var w: Dictionary = pk.get("wheels", {})
	var wheel := 0
	if w.has("r"):
		wheel = BodyPack.tris(w.r.levels[0]) + (BodyPack.tris(w.r.caliper[0]) if not (w.r.caliper as Array).is_empty() else 0)
	var whole := body + 4 * wheel
	t.ok(whole >= 200000 and whole <= 300000, "the player's car %d triangles with its wheels (200,000 to 300,000)" % whole)
	var n: Dictionary = pk.needs
	var m := PackModels.build("suv_bichhoo", pk, float(n.tyre_radius_m), float(n.tyre_width_m))
	var lt: Array = m.meta.levelTris
	var budget: Array = PackModels.BUDGET
	for k in 4:
		t.ok(int(lt[k]) <= budget[k], "traffic level %d: %d triangles with the wheels (%d or less)" % [k, lt[k], budget[k]])
	for id: String in ["badge_grille", "badge_tail", "badge_word", "badge_bonnet"]:
		t.ok((pk.parts as Dictionary).has(id), "parody mark %s is a part" % id)
		if (pk.parts as Dictionary).has(id):
			var cl: int = int((pk.parts[id].levels[0].uv2s as PackedVector2Array)[0].x)
			t.ok(cl >= 48 and cl < 64, "%s is a textured cut-out badge (class code %d)" % [id, cl])
	t.ok(pk.get("atlas") is Texture2D, "the pack carries the plate sheet")
	_bichhoo_finish(pk)


## P2-341: the Bichhoo's finish in its pack: the word mark on the bonnet, the invented plates front and rear (the plate
## sheet's plate cell, class 8 textured), the lamps' roles only on the lamp parts (an indicator on the mirrors), the
## lenses lit with their lamps (tail 3, high stop 7), and each head lamp's mount at its lit pieces' centre (2 cm).
func _bichhoo_finish(pk: Dictionary) -> void:
	t.ok(bool(pk.get("lamp_mask", false)), "the pack's lamps light on their light pieces (lamp_mask)")
	t.ok((pk.parts as Dictionary).has("badge_bonnet"), "BICHHOO on the bonnet is a part")
	for id: String in ["plate_f", "plate_r"]:
		t.ok((pk.parts as Dictionary).has(id), "plate %s is a part" % id)
		if (pk.parts as Dictionary).has(id):
			var cl: int = int((pk.parts[id].levels[0].uv2s as PackedVector2Array)[0].x)
			t.ok(cl == 24, "%s is the textured plate (class code %d, 24)" % [id, cl])
	var stray := {}
	for pid: String in pk.order:
		if pid.begins_with("lamp_") or pid.begins_with("lens_"):
			continue
		var cu: PackedByteArray = pk.parts[pid].levels[0].custom
		for j in cu.size() / 4:
			var r := cu[j * 4 + 3] % 64
			if r != 0 and r != 5:
				stray[pid] = int(stray.get(pid, 0)) + 1
	t.ok(stray.is_empty(), "no lamp role off the lamps but the indicators (%s)" % stray)
	for want: Array in [["lens_tail_l", 3], ["lens_tail_r", 3], ["lens_stop", 7], ["lens_head_l", 1], ["lamp_stop", 7]]:
		# its lit role: the most common one but 0 (a tail lens's bumper part is cleared, role_clear)
		var cu: PackedByteArray = pk.parts[want[0]].levels[0].custom
		var n := {}
		for j in cu.size() / 4:
			var r := cu[j * 4 + 3] % 64
			if r != 0:
				n[r] = int(n.get(r, 0)) + 1
		var top := -1
		for r: int in n:
			if top < 0 or int(n[r]) > int(n[top]):
				top = r
		t.ok(top == int(want[1]), "%s carries role %d (%d)" % [want[0], want[1], top])
	for side: String in ["l", "r"]:
		var lv: Dictionary = pk.parts["lamp_head_" + side].levels[0]
		var s := Vector2.ZERO
		var z := INF
		var n := 0
		for j in (lv.verts as PackedVector3Array).size():
			var c: Color = (lv.cols[j] as Color).srgb_to_linear()
			if (lv.custom as PackedByteArray)[j * 4 + 3] % 64 == 1 and maxf(c.r, maxf(c.g, c.b)) >= 0.5:
				s += Vector2(lv.verts[j].x, lv.verts[j].y)
				z = minf(z, lv.verts[j].z)
				n += 1
		var lc := Vector3(s.x / maxf(n, 1), s.y / maxf(n, 1), z)
		var d := lc.distance_to(pk.mounts["lamp_head_" + side].pos as Vector3)
		t.ok(n >= 8 and d <= 0.02, "head lamp %s: its mount %.1f mm from its lit pieces' centre (%d points; 20 or less)" % [side, d * 1000.0, n])


## The panel task's CUSTOM0 test (test_panels.gd test_custom0_per_vertex) on the import packs, at the player level.
func test_custom0_per_vertex() -> void:
	for id: String in PACKS:
		var pk := _pack(id)
		if pk.is_empty():
			t.ok(true, "%s: no pack file (skipped)" % id)
			continue
		var verts := 0
		var bad_id := 0
		var glass_dent := 0
		var hinge_dent := 0
		var on_not_one := 0
		var far_not_zero := 0
		var mid := 0
		for pid: String in pk.order:
			var p: Dictionary = pk.parts[pid]
			var l0: Dictionary = p.levels[0]
			var vs: PackedVector3Array = l0.verts
			var cu: PackedByteArray = l0.custom
			t.ok(cu.size() == vs.size() * 4, "%s %s: four bytes a vertex" % [id, pid])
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
			# edge nearness against the part's own open edges (its surface without the flanges)
			var r := _nearness(l0)
			on_not_one += r.onNotOne
			far_not_zero += r.farNotZero
			mid += r.mid
		t.ok(bad_id == 0, "%s: every vertex carries its part id (%d do not)" % [id, bad_id])
		t.ok(glass_dent == 0, "%s: no dent weight on glass (%d)" % [id, glass_dent])
		t.ok(hinge_dent == 0, "%s: no dent weight within 3 cm of a hinge (%d)" % [id, hinge_dent])
		t.ok(on_not_one == 0, "%s: edge nearness 1 on every border vertex (%d not)" % [id, on_not_one])
		t.ok(far_not_zero == 0, "%s: edge nearness 0 past 4 cm (%d not)" % [id, far_not_zero])
		t.ok(mid > 0, "%s: nearness falls off between (%d vertices)" % [id, mid])
		t.ok(verts > 5000, "%s: vertices checked (%d)" % [id, verts])


## Every open edge flanged at every level, every part (body_pack.gd loose_edges).
func test_every_open_edge_flanged() -> void:
	for id: String in PACKS:
		var pk := _pack(id)
		if pk.is_empty():
			continue
		if str(pk.get("flange", "")) == "cut":
			# only the cut edges carry flanges (the file's own borders are the artist's): tools/vehicles/body/audit.mjs
			# checks every cut edge has its flange
			t.ok(true, "%s: flanges on cut edges only (audit)" % id)
			continue
		var loose := 0
		var where := []
		for pid: String in pk.order:
			for k in 4:
				var lv: Dictionary = pk.parts[pid].levels[k]
				if (lv.idx as PackedInt32Array).is_empty():
					continue
				var n := BodyPack.loose_edges(lv)
				loose += n
				if n > 0 and where.size() < 6:
					where.append("%s l%d: %d" % [pid, k, n])
		t.ok(loose == 0, "%s: no open edge without a flange at any level (%d: %s)" % [id, loose, where])


func test_assembles_with_its_own_wheels() -> void:
	if not PackImport.exists("suv_n_import"):
		t.ok(true, "suv_n_import: no pack file (skipped)")
		return
	var r := PlatformCars.build("suv_n_import")
	t.ok(r.ok, "the build sheet fits the ladder_suv chassis (%s %s)" % [r.error, r.errors])
	if not r.ok:
		return
	var v: RigidBody3D = Vehicle.new()
	v.tune_path = PlatformCars.path_of("suv_n_import")
	v.is_player = false
	tree.root.add_child(v)
	var kit: RefCounted = v.body_kit
	t.ok(kit != null, "the assembler built the body")
	var rig: RefCounted = v.rig
	t.ok(rig != null and str((rig.wheels[0] as MeshInstance3D).mesh.resource_name).begins_with("imp_wheel"), "the rig draws the file's wheel")
	if rig != null:
		var tr: float = rig.tyre_radius()
		t.ok(absf(tr - float(r.tune.get_meta("platform_fit").ride.tyreRadiusM)) < 0.01, "the drawn tyre radius %.3f m matches the fitted one" % tr)
	v.free()


## {onNotOne, farNotZero, mid}: the surface triangles are those whose vertices are not all of the dark flange colour
## class 2 with occlusion 0.5 or 0.3 (finish.mjs marks the flange's two rows so).
static func _nearness(l0: Dictionary) -> Dictionary:
	var vs: PackedVector3Array = l0.verts
	var uv: PackedVector2Array = l0.uv2s
	var cu: PackedByteArray = l0.custom
	var idx: PackedInt32Array = l0.idx
	var is_fl := func(i: int) -> bool: return int(uv[i].x) == 2 and (is_equal_approx(uv[i].y, 0.5) or is_equal_approx(uv[i].y, 0.3))
	var count := {}
	var ends := {}
	for tt in idx.size() / 3:
		var a := idx[tt * 3]
		var b := idx[tt * 3 + 1]
		var c := idx[tt * 3 + 2]
		if is_fl.call(a) and is_fl.call(b) and is_fl.call(c):
			continue
		for e in 3:
			var p := idx[tt * 3 + e]
			var q := idx[tt * 3 + (e + 1) % 3]
			var kp := Vector3i((vs[p] * 1000.0).round())
			var kq := Vector3i((vs[q] * 1000.0).round())
			if kp == kq:
				continue
			var key := [kp, kq] if str(kp) < str(kq) else [kq, kp]
			var ks := str(key)
			count[ks] = int(count.get(ks, 0)) + 1
			ends[ks] = [vs[p], vs[q]]
	var segs := []
	var border := {}
	for ks: String in count:
		if int(count[ks]) == 1:
			segs.append(ends[ks])
			border[Vector3i(((ends[ks][0] as Vector3) * 1000.0).round())] = true
			border[Vector3i(((ends[ks][1] as Vector3) * 1000.0).round())] = true
	var out := {"onNotOne": 0, "farNotZero": 0, "mid": 0}
	for i in vs.size():
		var e := cu[i * 4 + 2]
		if border.has(Vector3i((vs[i] * 1000.0).round())):
			if e != 255:
				out.onNotOne += 1
			continue
		if e > 0 and e < 255:
			out.mid += 1
		if e == 0 or segs.size() > 4000:
			continue
		var d := INF
		for s: Array in segs:
			d = minf(d, vs[i].distance_to(Geometry3D.get_closest_point_to_segment(vs[i], s[0], s[1])))
			if d <= 0.0405:
				break
		if d > 0.0405:
			out.farNotZero += 1
	return out

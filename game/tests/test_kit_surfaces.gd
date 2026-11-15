## The close range surfaces of the area kits (P2-082, game/world/kits/kit_surfaces.gd): every door, gate and shop front
## of every kit draws its leaf, shutter and step from the owner's surface images (part code SURF, a layer that exists),
## no door is a flat colour or the old atlas door cell, every surface id is in the asset manifest with a file, and the
## bevelled boxes face outward.
extends RefCounted

const Modules := preload("res://world/kits/kit_modules.gd")
const Surf := preload("res://world/kits/kit_surfaces.gd")
const M := preload("res://world/kits/module_mesh.gd")
const AssetImages := preload("res://core/asset_images.gd")
const KITS := ["gali", "bazaar", "hardware", "hotel", "office", "market", "colonnade", "lutyens"]

var t
var tree: SceneTree


## The layers (vertex colour r) of the SURF quads of a mesh, and whether any quad uses the old atlas door cell.
static func _surf_layers(mesh: ArrayMesh) -> Dictionary:
	var out := {"layers": {}, "atlas_door": false, "surf_quads": 0}
	if mesh.get_surface_count() == 0:
		return out
	var a := mesh.surface_get_arrays(0)
	var uv2: PackedVector2Array = a[Mesh.ARRAY_TEX_UV2]
	var col: PackedColorArray = a[Mesh.ARRAY_COLOR]
	var uv: PackedVector2Array = a[Mesh.ARRAY_TEX_UV]
	for i in range(0, uv2.size(), 4):
		var code := roundi(uv2[i].x)
		if code == M.SURF:
			out.layers[roundi(col[i].r * 255.0)] = true
			out.surf_quads += 1
		elif code == M.ATLAS:
			var c := (uv[i] + uv[i + 2]) * 0.5
			if Modules.A_DOOR.has_point(c):
				out.atlas_door = true
	return out


func test_every_door_gate_and_shop_front_uses_the_surface_images() -> void:
	for kit: String in KITS:
		var recipe: Dictionary = Modules.RECIPES.get(kit, {})
		for part: String in ["gf_door", "gf_gate", "gf_shop"]:
			var r: Array = recipe.get(part, Modules.DEFAULT[part])
			var mesh := Modules.build(str(r[0]), r[1], kit)
			var s := _surf_layers(mesh)
			var label := "%s %s (%s)" % [kit, part, r[0]]
			t.ok(not s.atlas_door, "%s: no quad uses the old flat atlas door cell" % label)
			if r[0] == "door":
				t.ok((s.layers as Dictionary).has(int(Surf.door_of(kit)[0])), "%s: the leaf is the kit's door image (layers %s)" % [label, s.layers.keys()])
				t.ok((s.layers as Dictionary).has(int(Surf.STEPS[kit])), "%s: the threshold step is the kit's step image" % label)
			elif r[0] == "gate":
				t.ok((s.layers as Dictionary).has(Surf.GATE), "%s: the gate's sheet is the compound gate image" % label)
			elif r[0] == "shop" and not r[1].get("glass", false):
				t.ok((s.layers as Dictionary).has(Surf.SHUTTER_SHUT), "%s: the shutter is the ribbed shutter image" % label)
				t.ok((s.layers as Dictionary).has(int(Surf.STEPS[kit])), "%s: the shop step is the kit's step image" % label)
			for l: int in s.layers:
				t.ok(l >= 0 and l < Surf.IDS.size(), "%s: surface layer %d exists" % [label, l])


func test_every_surface_image_is_delivered() -> void:
	t.ok(Surf.IDS.size() == 14, "fourteen surface layers (%d)" % Surf.IDS.size())
	for id: String in Surf.IDS:
		t.ok(AssetImages.find(id) != "", "%s is in the manifest with a file" % id)
	for kit: String in KITS:
		t.ok(Surf.WALLS.has(kit) and Surf.STEPS.has(kit) and Surf.DOORS.has(kit), "kit %s has a wall, step and door image" % kit)


func test_bevel_boxes_face_outward() -> void:
	var m := M.new()
	m.bevel_box(Vector3(-0.5, 0.0, 0.0), Vector3(0.5, 1.0, 0.4), 0.05, 0.0, true, true)
	var c := Vector3(0.0, 0.5, 0.2)
	var bad := 0
	for q in range(0, m.v.size(), 4):
		var mid := (m.v[q] + m.v[q + 1] + m.v[q + 2] + m.v[q + 3]) * 0.25
		if m.n[q].dot(mid - c) <= 0.0:
			bad += 1
	t.ok(bad == 0, "every face of a bevelled box faces away from its centre (%d of %d inward)" % [bad, m.v.size() / 4])
	t.ok(m.v.size() / 4 == 14, "a bevelled box with back and bottom has 14 faces (%d)" % (m.v.size() / 4))


func test_contact_grime_darkens_the_wall_foot_only() -> void:
	var m := M.new()
	m.ground = true
	m.paint(M.RENDER, M.WALL)
	m.skin(0.0, M.MODULE_H, [])
	var low := 1.0
	var high := 0.0
	for i in m.v.size():
		if m.v[i].y < 0.01:
			low = minf(low, m.c[i].a)
		if m.v[i].y > 1.0:
			high = maxf(high, m.c[i].a)
	t.ok(low < 0.6, "the wall foot is darkened (alpha %.2f)" % low)
	t.ok(is_equal_approx(high, 1.0), "the wall above the grime band is clean (alpha %.2f)" % high)


## Quads of a mesh as [normal, plane offset, min, max] for the coplanar check.
static func _quads(mesh: ArrayMesh) -> Array:
	var out := []
	var a := mesh.surface_get_arrays(0)
	var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var n: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
	for q in range(0, v.size(), 4):
		var lo := v[q].min(v[q + 1]).min(v[q + 2].min(v[q + 3]))
		var hi := v[q].max(v[q + 1]).max(v[q + 2].max(v[q + 3]))
		out.append([n[q], n[q].dot(v[q]), lo, hi])
	return out


func test_door_faces_never_share_a_plane() -> void:
	# (P2-095) two faces in one plane fight for depth: the door posts' inner faces and the reveal sides made a dark wedge
	# that read as a skewed post (door_gali_haveli); faces of opposite sides of a thin board are allowed
	for kit: String in KITS:
		var r: Array = Modules.RECIPES.get(kit, {}).get("gf_door", Modules.DEFAULT["gf_door"])
		var qs := _quads(Modules.build(str(r[0]), r[1], kit))
		var fights := 0
		for i in qs.size():
			for j in range(i + 1, qs.size()):
				var a: Array = qs[i]
				var b: Array = qs[j]
				if (a[0] as Vector3).dot(b[0]) < 0.999 or absf(float(a[1]) - float(b[1])) > 0.0005:
					continue
				var ov: Vector3 = (a[3] as Vector3).min(b[3]) - (a[2] as Vector3).max(b[2])
				var axes := [ov.x, ov.y, ov.z]
				var nn: Vector3 = (a[0] as Vector3).abs()
				var k := 0 if nn.x > 0.9 else (1 if nn.y > 0.9 else 2)
				axes.remove_at(k)
				if axes[0] > 0.01 and axes[1] > 0.01:
					fights += 1
		t.ok(fights == 0, "%s door: no two faces overlap in one plane (%d pairs)" % [kit, fights])


func test_shop_piers_and_door_frames_are_shallow() -> void:
	# (P2-100) the shop piers stood 0.42 m out on a 0.2 m face and the door frames 0.3 m: their side faces read as deep
	# fins and skewed wedges in close views. No wall, stone or timber face between knee and head height of a shop or door
	# bay stands further out than the pier or frame depth (the shutter drum, awnings and steps are other parts)
	for kit: String in KITS:
		for part: String in ["gf_shop", "gf_door"]:
			var r: Array = Modules.RECIPES.get(kit, {}).get(part, Modules.DEFAULT[part])
			if r[1].get("glass", false) or r[1].has("fence") or r[1].get("portico", false):
				# (glass fronts have their own frames; the bungalow portico and its boundary fence stand out on purpose)
				continue
			var lim: float = Modules.SHOP_PIER_Z if part == "gf_shop" else Modules.DOOR_FRAME_Z + 0.03
			var mesh := Modules.build(str(r[0]), r[1], kit)
			var a := mesh.surface_get_arrays(0)
			var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
			var n: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
			var uv2: PackedVector2Array = a[Mesh.ARRAY_TEX_UV2]
			var worst := 0.0
			for q in range(0, v.size(), 4):
				var code := roundi(uv2[q].x)
				if n[q].z < 0.99 or not code in [M.RENDER, M.BRICK, M.STONE, M.CONCRETE, M.WOOD]:
					continue
				var cy := (v[q].y + v[q + 2].y) * 0.5
				if cy < 0.35 or cy > 2.2 or absf(v[q].x) > M.MODULE_W * 0.5 + 0.01:
					continue
				worst = maxf(worst, v[q].z)
			t.ok(worst <= lim + 0.001, "%s %s: piers and frames stand %.3f m out at most (limit %.2f)" % [kit, part, worst, lim])


func test_procedural_brick_courses_are_real_size() -> void:
	# (P2-100) the kit brick layer drew 2 to 4 cm courses at 0.96 m a tile; Delhi's are 8.5 cm (a 7.5 cm brick and joint)
	const Library := preload("res://world/kits/module_library.gd")
	var data := Library.load_data()
	for kit: String in data.kits:
		var b: Dictionary = data.kits[kit].get("tex", {}).get("brick", {})
		if b.is_empty():
			continue
		var rows := roundf(512.0 / float(b.h))
		var course := Library.brick_tile(data.kits[kit]) / rows
		var brick := Library.brick_tile(data.kits[kit]) / roundf(512.0 / float(b.w))
		t.ok(absf(course - 0.085) < 0.002, "%s: brick course %.3f m" % [kit, course])
		t.ok(brick > 0.18 and brick < 0.36, "%s: brick length with its joint %.3f m" % [kit, brick])


func test_door_lamps_are_housed_and_light_their_door() -> void:
	# (P2-095) the bulkhead lamp is a housing with a frosted globe (F_GLASS), never a flat lit face; the library gives a
	# lamp's door a second, additive surface: the cone down the wall, the pool on the step and a halo (black quad)
	const P := preload("res://world/kits/kit_pieces.gd")
	const F := preload("res://world/kits/kit_fittings.gd")
	for kit: String in KITS:
		var r: Array = Modules.RECIPES.get(kit, {}).get("gf_door", Modules.DEFAULT["gf_door"])
		var mesh := Modules.build(str(r[0]), r[1], kit)
		var a := mesh.surface_get_arrays(0)
		var uv2: PackedVector2Array = a[Mesh.ARRAY_TEX_UV2]
		var col: PackedColorArray = a[Mesh.ARRAY_COLOR]
		var glass := 0
		var flat_lamp := 0
		for i in range(0, uv2.size(), 4):
			if roundi(uv2[i].x) != M.BOARD:
				continue
			var fl := roundi(col[i].b * 255.0)
			if fl & P.F_GLASS:
				glass += 1
			elif fl & P.F_LAMP:
				flat_lamp += 1
		var lamp: bool = Modules.door_lamp_y(r[1]) > 0.0
		t.ok(flat_lamp == 0, "%s door: no flat lit lamp face (%d)" % [kit, flat_lamp])
		t.ok(glass == (4 if lamp else 0), "%s door: %s (%d glass faces)" % [kit, "a frosted globe in a housing" if lamp else "no lamp on a glass door", glass])
		if lamp:
			var dm := M.new()
			F.door_light(dm, F.bulkhead_centre(Modules.door_lamp_y(r[1])))
			var halo := 0
			for c: Color in dm.c:
				if c.r < 0.5:
					halo += 1
			t.ok(halo == 4 and dm.v.size() == 12, "%s door: its light is a pool, a wall cone and a halo (%d vertices)" % [kit, dm.v.size()])


func test_collapsible_gates_stand_in_front_of_their_openings() -> void:
	# (P2-095) the folding grille as geometry: pickets and links in front of the shutter or door, inside the bay
	for kit: String in ["gali", "hardware"]:
		for piece: String in ["grille_fold", "grille_door"]:
			var mesh := Modules.build(piece, {}, kit)
			t.ok(mesh.get_surface_count() == 1, "%s %s draws" % [kit, piece])
			if mesh.get_surface_count() == 0:
				continue
			var v: PackedVector3Array = mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
			var lo := Vector3(INF, INF, INF)
			var hi := -lo
			for p in v:
				lo = lo.min(p)
				hi = hi.max(p)
			t.ok(lo.x >= -1.5 and hi.x <= 1.5 and lo.y >= 0.0 and hi.y <= M.MODULE_H, "%s %s inside the bay (%s to %s)" % [kit, piece, lo, hi])
			# (P2-100) a house door's gate stands in front of its frame; a shop's folds inside the jambs, behind the piers'
			# front (kit_modules.gd DOOR_FRAME_Z, SHOP_PIER_Z)
			if piece == "grille_door":
				t.ok(lo.z > Modules.DOOR_FRAME_Z, "%s %s stands in front of the door frame (z from %.2f)" % [kit, piece, lo.z])
			else:
				t.ok(lo.z > 0.15 and hi.z < Modules.SHOP_PIER_Z, "%s %s folds inside the jambs (z %.2f to %.2f)" % [kit, piece, lo.z, hi.z])
			t.ok(v.size() / 4 >= 40, "%s %s has its pickets and links (%d quads)" % [kit, piece, v.size() / 4])

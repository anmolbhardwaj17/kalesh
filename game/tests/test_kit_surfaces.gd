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

## The streamed trees' crown builds and forms (P2-436, game/world/vegetation/crowns.gd, game/world/systems/vegetation.gd):
## the neem and arjun builds keep the tree mesh's layout and levels, the leaf atlas carries their sprays, and a planted
## form reaches the shader (a tree's INSTANCE_CUSTOM.w, a shrub's draw).
extends RefCounted

const Crowns := preload("res://world/vegetation/crowns.gd")
const Meshes := preload("res://world/vegetation/plant_meshes.gd")
const Veg := preload("res://world/systems/vegetation.gd")

var t
var tree: SceneTree


func _tris(m: ArrayMesh) -> int:
	return (m.surface_get_arrays(0)[Mesh.ARRAY_INDEX] as PackedInt32Array).size() / 3


## Each build: three levels within the tree budget (6000, 2000, 12 triangles), a crown round its trunk at the broad
## build's scale (so the species deform and the lamp trim keep working), its far level the impostor, the foot near the
## ground; every leaf card of a mass shares the mass's draw (the shader moves masses whole).
func test_crown_builds_keep_the_tree_layout() -> void:
	var mat := ShaderMaterial.new()
	for b in [1, 2]:
		var name: String = Crowns.BUILDS[b]
		var lv := [Crowns.tree(b, mat), Crowns.neem(mat, false, 1) if b == 1 else Crowns.arjun(mat, false, 1), Crowns.neem(mat, false, 2) if b == 1 else Crowns.arjun(mat, false, 2)]
		var tr := [_tris(lv[0]), _tris(lv[1]), _tris(lv[2])]
		t.ok(tr[0] > tr[1] and tr[1] > tr[2] and tr[0] <= 6000 and tr[1] <= 2000 and tr[2] <= 12, "%s: three levels in the budget %s" % [name, tr])
		var ext: Vector3 = Veg.crown_extent(lv[0])
		t.ok(ext.x > 4.0 and ext.x < 6.5 and ext.y > 3.0 and ext.z > 11.0 and ext.z < 13.5, "%s: the crown sits like the broad one (radius, low, top %s)" % [name, ext])
		var a := (lv[0] as ArrayMesh).surface_get_arrays(0)
		var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
		var low := INF
		for p in v:
			low = minf(low, p.y)
		t.ok(low > -0.25 and low < 0.0, "%s: the trunk's foot just under the ground (%.2f)" % [name, low])
		var uv2: PackedVector2Array = a[Mesh.ARRAY_TEX_UV2]
		var c0: PackedFloat32Array = a[Mesh.ARRAY_CUSTOM0]
		var uv: PackedVector2Array = a[Mesh.ARRAY_TEX_UV]
		var right := 0
		var cards := 0
		var draws := {}
		for i in v.size():
			if uv2[i].x > 0.5 and uv2[i].x < 1.1:
				cards += 1
				right += 1 if uv[i].x >= 0.5 else 0
				draws[snappedf(c0[i * 4 + 2], 0.0001)] = true
		t.ok(cards > 0 and right == cards, "%s: its leaf cards read the new atlas cells (%d of %d)" % [name, right, cards])
		t.ok(draws.size() >= 30 and draws.size() * 3 < cards / 4, "%s: cards grouped in leaf masses (%d masses, %d cards)" % [name, draws.size(), cards / 4])


## The atlas: 1024 x 512, the neem and arjun cells hold leaves and keep their borders clear.
func test_leaf_atlas_holds_the_new_cells() -> void:
	var img := Crowns.paint_cells(Meshes.leaf_image())
	t.ok(img.get_width() == 1024 and img.get_height() == 512, "1024 x 512 (%s)" % [img.get_size()])
	for c in range(4, 8):
		var ox := 512 + (c % 2) * 256
		var oy := ((c % 4) / 2) * 256
		var cover := 0
		var edge := 0
		for y in range(oy, oy + 256, 4):
			for x in range(ox, ox + 256, 4):
				var al := img.get_pixel(x, y).a
				if al > 0.4:
					cover += 1
					if x - ox < 6 or y - oy < 6 or ox + 256 - x <= 6 or oy + 256 - y <= 6:
						edge += 1
		t.ok(cover > 700 and edge == 0, "cell %d: leaves over %d samples of 4096, none on its border (%d)" % [c, cover, edge])



## (P2-436) The owner's neem cards (sprays on black) key into cells 4 and 5: leaves where the sheet has them, black left
## clear, a margin on the cell border, and the grey tone the shader tints.
func test_owner_cards_key_into_the_neem_cells() -> void:
	var src := Image.create(1024, 1024, false, Image.FORMAT_RGB8)
	src.fill(Color(0.01, 0.01, 0.01))
	src.fill_rect(Rect2i(300, 300, 400, 400), Color(0.31, 0.42, 0.17))
	var img := Crowns.owner_cells(Crowns.paint_cells(Meshes.leaf_image()), src)
	for c: int in [4, 5]:
		var ox := 512 + (c % 2) * 256
		var mid := img.get_pixel(ox + 128, 128)
		var corner := img.get_pixel(ox + 20, 20)
		var border := img.get_pixel(ox + 2, 2)
		t.ok(mid.a > 0.9 and absf(mid.r - mid.g) < 0.01, "cell %d: the leaf keys in as a grey tone (%s)" % [c, mid])
		t.ok(corner.a < 0.1 and border.a < 0.1, "cell %d: the black and the border stay clear (%s, %s)" % [c, corner, border])

## A planted tree's form (t[7]) and build go into its group; a shrub's form rides in its draw, its width widens it.
func test_forms_reach_the_instances() -> void:
	var root := Node3D.new()
	var v: RefCounted = Veg.new(root)
	if v.species.is_empty():
		t.ok(false, "the vegetation index has species")
		root.free()
		return
	var neem := -1
	for i in v.species.size():
		if str(v.species[i].id) == "neem":
			neem = i
	t.ok(neem >= 0 and v.species_build[neem] == 1, "neem draws from the neem build")
	# one tile's worth through prepare(): fake the tile's data by a planting of two neem and one shrub
	var rec := {"t": [[neem, 10.0, 0.0, 10.0, 0.5, 12.0, 4.5, 5], [neem, 20.0, 0.0, 10.0, 0.5, 12.0, 4.5, 11]], "b": [[3, 15.0, 0.0, 15.0, 0.2, 1.2, 9, 1.2]]}
	var bufs: Dictionary = v.call("_bufs_of", rec)
	t.ok(bufs.has(Vector2i(0, 3)), "the neem go to the neem list (%s)" % [bufs.keys()])
	var tb: PackedFloat32Array = bufs.get(Vector2i(0, 3), PackedFloat32Array())
	t.ok(tb.size() == 40 and is_equal_approx(tb[19], 5.0) and is_equal_approx(tb[39], 11.0), "each tree's form in its custom w")
	var bb: PackedFloat32Array = bufs.get(Vector2i(0, 1), PackedFloat32Array())
	t.ok(bb.size() == 20 and int(floor(bb[18] * Veg.FORMS)) == 9, "the shrub's form in its draw (%s)" % [bb[18] if bb.size() == 20 else -1])
	root.free()


## (P2-1040) The planting is tile-local, the river sheet's wet mask in world metres: a tree whose world foot is in the
## mask is left out, one beside it stays (P2-555 read the local point, so no tree in the water was ever left out).
func test_no_tree_in_the_river_sheet_water() -> void:
	const RiverSheet := preload("res://world/systems/river_sheet.gd")
	var root := Node3D.new()
	var v: RefCounted = Veg.new(root)
	var saved := [RiverSheet._wet, RiverSheet._wet_box, RiverSheet._wet_g]
	# one 5 m wet cell at world x 1000 to 1005, z -2000 to -1995
	RiverSheet._wet = PackedByteArray([1])
	RiverSheet._wet_box = Vector4i(1000, -2000, 1, 1)
	RiverSheet._wet_g = 5.0
	# a tree in the cell, a shrub in it, a tree 3 m past it (the next cell: kept off), a tree 14 m past it (stays)
	var rec := {"t": [[0, 2.0, 0.0, 3.0, 0.0, 10.0, 4.0, 0], [0, 10.0, 0.0, 3.0, 0.0, 10.0, 4.0, 0], [0, 21.0, 0.0, 3.0, 0.0, 10.0, 4.0, 0]], "b": [[0, 3.0, 0.0, 2.0, 0.0, 1.0, 0, 1.0]]}
	var made: Dictionary = v.call("_cells_of", rec, Vector3(998, 200, -2000))
	t.ok(made.trees == 1 and made.plants == 0, "the tree and the shrub in the water and the tree a cell off it are left out, the dry tree stays (%d trees, %d plants)" % [made.trees, made.plants])
	var local: Dictionary = v.call("_cells_of", rec, Vector3.ZERO)
	t.ok(local.trees == 3 and local.plants == 1, "the same planting at another tile origin keeps all (%d, %d)" % [local.trees, local.plants])
	RiverSheet._wet = saved[0]
	RiverSheet._wet_box = saved[1]
	RiverSheet._wet_g = saved[2]
	root.free()

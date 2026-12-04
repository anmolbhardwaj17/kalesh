## P2-705 (plan P2-697 step 6): the face parts of the MakeHuman crowd. The eye colour dial of looks.json (five colours,
## shares that sum to 1, the draw follows them and never the look or the tone), the brow styles by sex, and every
## built outfit row of bodies.json: its near level carries the face parts (eyes, lashes, teeth, tongue: wardrobe slots
## 7 to 10, crowd_bake.gd FACE_SLOT) within FACE_TRIS triangles, its mid and far levels carry none, and the face mask
## (tools/characters/mh_face.mjs) is in place with its crop.
extends RefCounted

const CrowdFiles := preload("res://characters/crowd/crowd_files.gd")
const Looks := preload("res://characters/crowd/crowd_looks.gd")
const Bake := preload("res://characters/crowd/crowd_bake.gd")
const CrowdSkin := preload("res://characters/crowd/crowd_skin.gd")
const BODIES := "res://data/people/bodies.json"
## the near level's budget for the face parts (P2-705 acceptance)
const FACE_TRIS := 1500

var t


func test_eye_colour_shares_sum_to_one_and_draw_by_share() -> void:
	var d := Looks.data()
	var list: Array = d.get("eyeColours", [])
	t.ok(list.size() == 5, "five eye colours (%d)" % list.size())
	var sum := 0.0
	var shares := []
	for e: Dictionary in list:
		sum += float(e.share)
		shares.append("%s %.3f" % [e.id, float(e.share)])
	print("eye colours: %s; sum %.4f" % [", ".join(shares), sum])
	t.ok(absf(sum - 1.0) < 1e-6, "the eye colour shares sum to 1 (%.6f)" % sum)
	t.ok(float(list[0].share) > 0.5, "dark brown is most (%.2f)" % float(list[0].share))
	# the draw over evenly spread numbers lands on each colour by its share
	var n := 20000
	var hits := []
	hits.resize(list.size())
	hits.fill(0)
	for i in n:
		var r: Array = Looks.eye_colour(d, (float(i) + 0.5) / float(n))
		hits[int(r[0])] += 1
	for i in list.size():
		var got := float(hits[i]) / float(n)
		t.ok(absf(got - float(list[i].share)) < 0.002, "%s drawn %.4f, share %.4f" % [list[i].id, got, float(list[i].share)])
	# a person's row carries the eye colour (texel 11) and a brow style their sex wears
	var rnd := PackedFloat32Array()
	var rng := RandomNumberGenerator.new()
	rng.seed = 5
	var seen := {}
	for k in 400:
		rnd.clear()
		for j in 16:
			rnd.append(rng.randf())
		for l: Dictionary in d.looks:
			var p := Looks.draw(d, l, rnd)
			var px: PackedColorArray = p.texels
			t.ok(px.size() == Looks.ROW_W, "a look row has %d texels" % Looks.ROW_W) if k == 0 else null
			var st := int(px[11].a + 0.5)
			var styles: Array = d.browStyles
			if not ((styles[st] as Dictionary).sex as Array).has(str(l.sex)):
				t.ok(false, "look %s (%s) drew brow style %d" % [l.id, l.sex, st])
			seen[px[11].to_html(false)] = true
	t.ok(seen.size() >= 4, "the draw gives at least four eye colours over 400 people (%d)" % seen.size())


func test_near_level_carries_the_face_parts_mid_and_far_none() -> void:
	var data: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(BODIES))
	var rows := 0
	for b: Dictionary in data.bodies:
		if not b.has("outfit"):
			continue
		var path := CrowdFiles.row_path(data, b)
		if not ResourceLoader.exists(path):
			t.ok(false, "%s is built" % path)
			continue
		var built: Dictionary = load(path).get_meta("crowd", {})
		var meshes: Array = built.get("meshes", [])
		t.ok(meshes.size() == 3, "%s has three levels" % b.id)
		if meshes.size() != 3:
			continue
		var face := []
		for l in 3:
			face.append(_face_tris(meshes[l] as ArrayMesh))
		print("%s: face part triangles near %d, mid %d, far %d" % [b.id, face[0], face[1], face[2]])
		t.ok(face[0] > 0 and face[0] <= FACE_TRIS, "%s: the near level carries the face parts, %d triangles (%d or less)" % [b.id, face[0], FACE_TRIS])
		t.ok(face[1] == 0 and face[2] == 0, "%s: mid and far add no face part (%d, %d)" % [b.id, face[1], face[2]])
		rows += 1
	t.ok(rows >= 23, "every outfit row checked (%d)" % rows)


func test_face_mask_and_crop_are_in_place() -> void:
	var crop := CrowdSkin.face_crop()
	t.ok(crop.z > 0.0 and crop.w > 0.0 and crop.x >= 0.0 and crop.y >= 0.0 and crop.x + crop.z <= 1.0 and crop.y + crop.w <= 1.0, "the face mask's crop lies in the UV (%s)" % str(crop))
	t.ok(ResourceLoader.exists(CrowdSkin.FACE_MASK), "the face mask is in the project")


## The triangles of a level whose three vertices are face parts (rest w past SLOT_BASE + FACE_SLOT).
static func _face_tris(m: ArrayMesh) -> int:
	var arr := m.surface_get_arrays(0)
	var rest: Variant = arr[Mesh.ARRAY_CUSTOM0]
	var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
	var n := 0
	for i in range(0, idx.size(), 3):
		var all := true
		for k in 3:
			if CrowdSkin._rest_at(rest, idx[i + k], 3) < Bake.SLOT_BASE + float(Bake.FACE_SLOT) - 0.5:
				all = false
				break
		if all:
			n += 1
	return n

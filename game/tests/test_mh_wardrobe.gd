## P2-707 (plan P2-697 step 8): the Western everyday wear, set 1. wardrobe.json holds 12 or more new garments (every
## row licensed and credited, checked by tools/characters/mh_dress.test.mjs) in outfit families (shirt and trousers, tee
## and jeans, polo and trousers, tee and shorts), each family with its look (looks.json) that gives the colour and the
## pattern of its cloth; 20 seeded people of a family show 8 or more distinct colour and pattern pairs. Every built
## family row keeps the plan's caps per dressed row (decisions.md 2026-11-28): near 14,000 triangles with the face
## parts, mid 3,500, far 1,000 (the hair is its own surface: one style a person, printed apart). An outfit whose top
## is fitted whole (a `raw` pack tee, round 5) may draw 20,000 at the near level (decisions.md 2026-12-02 'P2-707 round
## 5 budgets': only the few people next to the camera draw it; until P2-712's authored garments).
extends RefCounted

const CrowdFiles := preload("res://characters/crowd/crowd_files.gd")
const Looks := preload("res://characters/crowd/crowd_looks.gd")
const WARDROBE := "res://data/people/wardrobe.json"
const BODIES := "res://data/people/bodies.json"
const FAMILIES := ["shirt_trousers", "tee_jeans", "polo_trousers", "tee_shorts"]
const CAPS := [14000, 3500, 1000]
const WHOLE_TEE_NEAR := 20000
const PEOPLE := 20
const PAIRS := 8

var t


func _json(path: String) -> Dictionary:
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	return d if d is Dictionary else {}


func _look(id: String) -> Dictionary:
	for l: Dictionary in Looks.data().get("looks", []):
		if str(l.id) == id:
			return l
	return {}


func test_families_have_their_garments_and_looks() -> void:
	var w := _json(WARDROBE)
	var items: Array = w.get("items", [])
	# the garments the families wear (the first outfit's crude tees among them), each fitted to its bodies
	var worn := {}
	for o: Dictionary in w.get("outfits", []):
		if o.has("family"):
			for it: String in o.get("items", []):
				worn[it] = true
	var fitted := items.filter(func(r: Dictionary) -> bool: return worn.has(str(r.id)) and not (r.get("fits", []) as Array).is_empty())
	print("P2-707 wardrobe: %d garments, %d worn by the families and fitted: %s" % [items.size(), fitted.size(), ", ".join(fitted.map(func(r: Dictionary) -> String: return "%s (%s, %d bodies)" % [r.id, r.slot, (r.fits as Array).size()]))])
	t.ok(fitted.size() >= 12, "12 or more garments fitted in the families (%d)" % fitted.size())
	for fam: String in FAMILIES:
		var outs: Array = (w.get("outfits", []) as Array).filter(func(o: Dictionary) -> bool: return str(o.get("family", "")) == fam)
		t.ok(not outs.is_empty(), "family %s has an outfit" % fam)
		for o: Dictionary in outs:
			t.ok(not _look(str(o.get("look", ""))).is_empty(), "outfit %s names a look of looks.json (%s)" % [o.id, str(o.get("look", ""))])


func test_twenty_people_of_a_family_show_eight_colour_and_pattern_pairs() -> void:
	var w := _json(WARDROBE)
	var d := Looks.data()
	var rnd := PackedFloat32Array()
	rnd.resize(16)
	for o: Dictionary in w.get("outfits", []):
		if not o.has("family"):
			continue
		var look := _look(str(o.get("look", "")))
		if look.is_empty():
			continue
		var rng := RandomNumberGenerator.new()
		var pairs := {}
		for k in PEOPLE:
			rng.seed = hash("%s_%d" % [o.id, k])
			for i in 16:
				rnd[i] = rng.randf()
			var px: PackedColorArray = Looks.draw(d, look, rnd).texels
			var top: Color = px[2]
			pairs["%s/%d" % [Color(top.r, top.g, top.b).to_html(false), int(px[4].a)]] = true
		print("P2-707 %s %s (look %s): %d distinct colour and pattern pairs in %d seeded people: %s" % [o.family, o.id, o.look, pairs.size(), PEOPLE, ", ".join(pairs.keys())])
		t.ok(pairs.size() >= PAIRS, "%s: %d or more colour and pattern pairs in %d people (%d)" % [o.id, PAIRS, PEOPLE, pairs.size()])


func test_family_rows_keep_the_triangle_caps() -> void:
	var data := _json(BODIES)
	var w := _json(WARDROBE)
	var raw_tops := {}
	for it: Dictionary in w.get("items", []):
		if str(it.get("slot", "")) == "top" and bool(it.get("raw", false)):
			raw_tops[str(it.id)] = true
	var whole := {}
	for o: Dictionary in w.get("outfits", []):
		for it: String in o.get("items", []):
			if raw_tops.has(it):
				whole[str(o.id)] = true
	var rows: Array = (data.get("bodies", []) as Array).filter(func(b: Dictionary) -> bool: return b.has("family"))
	t.ok(rows.size() >= 12, "%d family rows in bodies.json" % rows.size())
	for b: Dictionary in rows:
		var built := CrowdFiles.row_path(data, b)
		if not ResourceLoader.exists(built):
			t.ok(false, "%s is built (%s)" % [b.id, built])
			continue
		var meta: Dictionary = (load(built) as Resource).get_meta("crowd", {})
		var tris: PackedInt32Array = meta.get("lod_tris", PackedInt32Array())
		var hair: PackedInt32Array = meta.get("hair_tris", PackedInt32Array())
		print("P2-707 tris %s (%s): near %s, mid %s, far %s; hair surface (every style, one drawn a person) %s" % [b.id, b.family, tris[0] if tris.size() > 0 else -1, tris[1] if tris.size() > 1 else -1, tris[2] if tris.size() > 2 else -1, str(hair)])
		# (P2-768, decisions 2026-12-02) a dressed street row asks its far level for the middle ceiling, so its far
		# level is the middle mesh again (no headless men at 60 m): the far cap is then the middle one, never above mid
		var asked: Array = b.get("lods", [])
		var far_is_mid: bool = asked.size() > 2 and int((asked[2] as Dictionary).get("tris", 0)) > CAPS[2]
		for i in mini(tris.size(), CAPS.size()):
			var cap: int = WHOLE_TEE_NEAR if i == 0 and whole.has(str(b.get("outfit", ""))) else CAPS[i]
			if i == 2 and far_is_mid:
				cap = mini(CAPS[1], tris[1])
			t.ok(tris[i] <= cap, "%s level %d: %d triangles, %d or less" % [b.id, i, tris[i], cap])

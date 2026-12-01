## P2-708 (plan P2-697 step 9): looks.json version 2, who wears what. The file validates with its wardrobe and bodies
## (every built family has a dressed row for each band it is drawn for) and refuses broken cases; 1,000 seeded old city
## draws by day print the shares of outfit family, colour and hair, each built family with 8 or more top and bottom
## colour pairs; the respect test finds no draw table filtered by a role tag, a hostile kind or a faith label (the
## lists printed); a kid is always drawn with an adult; pending items keep weight 0 and name their task.
extends RefCounted

const Looks := preload("res://characters/crowd/crowd_looks.gd")
const V2 := preload("res://characters/crowd/crowd_looks_v2.gd")
const BODIES := "res://data/people/bodies.json"
const ZONES := "res://data/people/zones.json"
const DRAWS := 1000
const PAIRS := 8
## The role tags of the people zones and the kinds a hostile person could be; none may filter a garment, tone or
## head covering (GAME.md respect rule, decisions.md 2026-11-28).
const HOSTILE := ["thug", "goon", "gang", "pickpocket", "tout", "criminal", "hostile", "enemy"]
const FAITH := ["hindu", "muslim", "sikh", "christian", "jain", "buddhist", "faith", "religion", "caste"]

var t


static func _json(path: String) -> Dictionary:
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	return d if d is Dictionary else {}


func _rnd(rng: RandomNumberGenerator) -> PackedFloat32Array:
	var r := PackedFloat32Array()
	for k in V2.RND:
		r.append(rng.randf())
	return r


func test_v2_validates_and_refuses_broken_cases() -> void:
	var d := Looks.data()
	var w := V2.wardrobe()
	var b := _json(BODIES)
	var bad := V2.validate(d, w, b)
	t.ok(bad.is_empty(), "looks.json v2 validates with wardrobe.json and bodies.json: 0 errors (%d: %s)" % [bad.size(), str(bad)])
	t.ok(Looks.validate(d).is_empty(), "the v1 part still validates")
	var cases := {
		"who shares that do not sum to 1": func(x: Dictionary) -> void: x.areas.old_city.summer.who.afternoon["m/adult"] = 0.9,
		"a family naming no look": func(x: Dictionary) -> void: x.families[0].look = "no_such_look",
		"a pending item with a weight": func(x: Dictionary) -> void: x.head[0].weight = 1,
		"a built family with no row for its band": func(x: Dictionary) -> void: x.areas.old_city.summer.families["m/teen"]["shirt_trousers"] = 10,
		"a head covering keyed to a role": func(x: Dictionary) -> void: x.head[0]["tags"] = ["vendor"],
		"an hour that is not a band": func(x: Dictionary) -> void: x.areas.old_city.summer.who["noon"] = {"m/adult": 1.0},
		"skin tone filtered by a faith label": func(x: Dictionary) -> void: x.areas.old_city.summer["faith"] = {"m": 1},
	}
	for name: String in cases:
		var x: Dictionary = d.duplicate(true)
		(cases[name] as Callable).call(x)
		var why := V2.validate(x, w, b)
		t.ok(not why.is_empty(), "refused: %s (%s)" % [name, why[0] if not why.is_empty() else "accepted"])


func test_old_city_day_draws_print_shares_and_vary_colour() -> void:
	var d := Looks.data()
	var w := V2.wardrobe()
	var rng := RandomNumberGenerator.new()
	rng.seed = 708
	var fam := {}
	var pairs := {}
	var hair := {}
	var bands := {}
	var sexes := {}
	var rows := {}
	var tops := {}
	var fcell := {}
	for i in DRAWS:
		var p := V2.draw(d, w, {"area": "old_city", "hour": 15.0, "season": "summer"}, _rnd(rng))
		t.ok(not p.is_empty(), "an old city person is drawn at 15:00")
		if p.is_empty():
			return
		var f := str(p.family)
		fam[f] = int(fam.get(f, 0)) + 1
		bands[p.band] = int(bands.get(p.band, 0)) + 1
		sexes[p.sex] = int(sexes.get(p.sex, 0)) + 1
		if str(p.sex) == "f":
			fcell[p.band] = int(fcell.get(p.band, 0)) + 1
		var px: PackedColorArray = p.texels
		var top := px[2].linear_to_srgb().to_html(false)
		var bottom := px[4].linear_to_srgb().to_html(false)
		if not pairs.has(f):
			pairs[f] = {}
		pairs[f]["%s/%s" % [top, bottom]] = true
		tops[top] = int(tops.get(top, 0)) + 1
		var h := "%d:%s" % [int(px[12].r), px[1].linear_to_srgb().to_html(false)]
		hair[h] = int(hair.get(h, 0)) + 1
		t.ok(str(p.row) != "" and str(p.row).begins_with("mh_"), "every person has a dressed body row (%s %s %s)" % [p.family, p.sex, p.band])
		rows[p.row] = true
		var lo := 1.08 if str(p.band) == "kid" else 1.45
		t.ok(float(p.height) >= lo and float(p.height) <= 1.86, "a person is %.2f to 1.86 m tall (%s %.2f)" % [lo, p.band, p.height])
		if str(p.band) == "kid":
			t.ok((p.group as Array).size() == 1 and str((p.group as Array)[0].band) in ["adult", "middle"], "a kid is drawn with an adult")
		t.ok(str(p.head) == "" and str(p.over) == "" and (p.accessories as Array).is_empty(), "pending items are never drawn")
	print("LOOKS_V2 old_city summer 15:00, %d draws" % DRAWS)
	print("  sex: %s" % _shares(sexes))
	print("  band: %s" % _shares(bands))
	print("  family: %s" % _shares(fam))
	print("  colour pairs a family: %s" % str(pairs.keys().map(func(k: String) -> String: return "%s %d" % [k, (pairs[k] as Dictionary).size()])))
	print("  distinct top colours: %d, top three: %s" % [tops.size(), _top(tops, 3)])
	print("  hair (style:colour) kinds: %d, top five: %s" % [hair.size(), _top(hair, 5)])
	print("  dressed rows used: %d" % rows.size())
	for f: String in pairs:
		t.ok((pairs[f] as Dictionary).size() >= PAIRS, "family %s shows %d top and bottom colour pairs (8 or more)" % [f, (pairs[f] as Dictionary).size()])
	# every built family of the old city's day table is drawn
	for c: Dictionary in d.families:
		if V2.built(c):
			t.ok(fam.has(str(c.id)), "built family %s is drawn by day" % c.id)
	t.ok(hair.size() >= 12, "hair varies: %d style and colour kinds" % hair.size())
	# middle-aged and elder women wait for the salwar kameez and the sari (their built cover is under minCover)
	t.ok(int(fcell.get("middle", 0)) == 0 and int(fcell.get("elder", 0)) == 0, "no middle-aged or elder woman in Western set 1 (%s)" % str(fcell))


func test_night_and_street_bands() -> void:
	var d := Looks.data()
	var w := V2.wardrobe()
	var rng := RandomNumberGenerator.new()
	rng.seed = 22
	var kids := 0
	var office := 0
	for i in 400:
		var p := V2.draw(d, w, {"area": "old_city", "hour": 22.0, "season": "summer", "bands": V2.STREET_BANDS}, _rnd(rng))
		t.ok(not p.is_empty() and str(p.hour) == "night", "a night person is drawn at 22:00")
		kids += 1 if str(p.get("band", "")) == "kid" else 0
		office += 1 if str(p.get("family", "")) == "shirt_office" else 0
	t.ok(kids == 0, "the street bands draw no kid (a kid walks with an adult, P2-709)")
	t.ok(office < 20, "office shirts are few at night (%d of 400)" % office)
	t.ok(V2.hour_name(d, 6.0) == "morning" and V2.hour_name(d, 15.0) == "afternoon" and V2.hour_name(d, 19.0) == "evening" and V2.hour_name(d, 22.0) == "night" and V2.hour_name(d, 2.0) == "night", "hours map to their bands")
	t.ok(V2.area_of_zone(d, "pd01") == "old_city" and V2.area_of_zone(d, "pd02") == "old_city", "PD-01 and PD-02 are the old city")
	# while the old city is not live the street draws v1 exactly as before v2: the same person from the same numbers
	t.ok(not bool(d.areaClasses.old_city.get("live", false)), "the old city is not live on the street yet (P2-709 flips it)")
	var q1 := RandomNumberGenerator.new()
	var q2 := RandomNumberGenerator.new()
	q1.seed = 44
	q2.seed = 44
	for i in 40:
		var a := V2.street_person(d, "pd01", 15.0, "", 0.4, ["vendor"], q1)
		var sex := "f" if q2.randf() < 0.4 else "m"
		var list := Looks.choices(d, sex, ["vendor"])
		var r16 := PackedFloat32Array()
		for k in 16:
			r16.append(q2.randf())
		var b := Looks.draw(d, Looks.weighted(list if not list.is_empty() else Looks.choices(d, sex, []), q2.randf()), r16)
		t.ok(str(a.key) == str(b.key) and is_equal_approx(float(a.height), float(b.height)), "not live: the street person is main's v1 person (%s)" % a.key)
	# a live v2 street draw takes as many of the zone's numbers as a v1 draw, so the zone's people stand where they stood
	d = _live(d)
	for want: String in ["", "m"]:
		var r1 := RandomNumberGenerator.new()
		var r2 := RandomNumberGenerator.new()
		r1.seed = 31
		r2.seed = 31
		V2.street_person(d, "pd01", 15.0, want, 0.4, [], r1)
		V2.street_person(d, "no_zone", 15.0, want, 0.4, [], r2)
		t.ok(r1.randi() == r2.randi(), "v2 and v1 street draws use the same count of the zone's numbers (sex asked: '%s')" % want)
	var z := _json(ZONES)
	for zid: String in (z.get("zones", {}) as Dictionary):
		t.ok(V2.area_of_zone(d, zid) != "", "people zone %s has an area class" % zid)


static func _live(d: Dictionary) -> Dictionary:
	var x: Dictionary = d.duplicate(true)
	x.areaClasses.old_city["live"] = true
	return x


func test_respect_no_role_hostile_or_faith_filter() -> void:
	var d := _live(Looks.data())
	var roles := {}
	for zid: String in (_json(ZONES).get("zones", {}) as Dictionary):
		var zz: Dictionary = _json(ZONES).zones[zid]
		for a: Dictionary in (zz.get("paths", []) as Array) + (zz.get("stands", []) as Array) + (zz.get("spots", []) as Array):
			for tag: Variant in a.get("tags", []):
				roles[str(tag)] = true
	for l: Dictionary in d.looks:
		for tag: Variant in l.get("tags", []):
			roles[str(tag)] = true
	print("RESPECT role tags: %s" % str(roles.keys()))
	print("RESPECT hostile kinds: %s; faith labels: %s" % [str(HOSTILE), str(FAITH)])
	var faults := V2.respect_faults(d)
	t.ok(faults.is_empty(), "no v2 draw table is filtered by a role, hostile kind or faith key: %s" % str(faults))
	# no role, hostile or faith word anywhere in the draw tables as a key or a value
	var words: Array = roles.keys() + HOSTILE + FAITH
	var hits := PackedStringArray()
	for k in ["families", "head", "over", "accessories", "beards", "ageBands", "areas", "skinTones", "eyeColours", "hairColours"]:
		_words(d.get(k), k, words, hits)
	print("RESPECT hits in the draw tables: %s" % str(hits))
	t.ok(hits.is_empty(), "role tags and hostile kinds carry no garment, tone or head covering filter (%d hits)" % hits.size())
	# the role tag does not move the draw: a vendor spot and a shopper spot draw the same people
	var rng_a := RandomNumberGenerator.new()
	var rng_b := RandomNumberGenerator.new()
	rng_a.seed = 9
	rng_b.seed = 9
	for i in 50:
		var a := V2.street_person(d, "pd01", 15.0, "", 0.4, ["vendor"], rng_a)
		var b := V2.street_person(d, "pd01", 15.0, "", 0.4, ["shopper"], rng_b)
		t.ok(str(a.key) == str(b.key) and str(a.row) == str(b.row), "a vendor and a shopper of the same numbers wear the same")
	# head coverings and turbans are in the old city at a share, for their sex, keyed to nothing else
	var head: Dictionary = d.areas.old_city.summer.head
	t.ok(float(head.m.get("turban", 0.0)) > 0.0 and float(head.f.get("head_scarf", 0.0)) > 0.0 and float(head.f.get("dupatta_head", 0.0)) > 0.0, "turbans and head coverings have real shares in the old city")
	for u: Dictionary in d.get("uniforms", []):
		t.ok(not V2.built(u), "uniform %s stays out of the open draw (pending %s)" % [u.id, u.get("pending", "")])


func test_pending_items_turn_on_by_weight() -> void:
	var d: Dictionary = Looks.data().duplicate(true)
	var w := V2.wardrobe()
	# turn the salwar kameez on with a stand-in outfit: middle-aged women are drawn and wear it, the file still validates
	for f: Dictionary in d.families:
		if str(f.id) == "salwar_kameez":
			f.erase("pending")
			f.weight = 1
			f["outfits"] = ["o1f"]
	t.ok(V2.validate(d, w, {}).is_empty(), "turning one pending family on is its weight and outfits only: %s" % str(V2.validate(d, w, {})))
	var rng := RandomNumberGenerator.new()
	rng.seed = 5
	var sk := 0
	var mid_f := 0
	for i in 600:
		var p := V2.draw(d, w, {"area": "old_city", "hour": 15.0}, _rnd(rng))
		sk += 1 if str(p.family) == "salwar_kameez" else 0
		mid_f += 1 if str(p.sex) == "f" and str(p.band) in ["middle", "elder"] else 0
	t.ok(sk > 60 and mid_f > 30, "with it on, %d of 600 wear the salwar kameez and %d are middle-aged or elder women" % [sk, mid_f])


static func _shares(c: Dictionary) -> String:
	var n := 0
	for k: Variant in c:
		n += int(c[k])
	var keys := c.keys()
	keys.sort_custom(func(a: Variant, b: Variant) -> bool: return int(c[a]) > int(c[b]))
	return ", ".join(keys.map(func(k: Variant) -> String: return "%s %.1f%%" % [str(k), 100.0 * float(c[k]) / float(maxi(n, 1))]))


static func _top(c: Dictionary, n: int) -> String:
	var keys := c.keys()
	keys.sort_custom(func(a: Variant, b: Variant) -> bool: return int(c[a]) > int(c[b]))
	return str(keys.slice(0, n))


static func _words(v: Variant, at: String, words: Array, hits: PackedStringArray) -> void:
	if v is Dictionary:
		for k: Variant in v:
			if str(k).begins_with("_"):
				continue
			if words.has(str(k).to_lower()):
				hits.append("%s.%s" % [at, str(k)])
			_words(v[k], "%s.%s" % [at, str(k)], words, hits)
	elif v is Array:
		for i in (v as Array).size():
			_words(v[i], "%s[%d]" % [at, i], words, hits)
	elif v is String and words.has((v as String).to_lower()):
		hits.append("%s = %s" % [at, v])

## Who wears what (P2-708, plan P2-697 step 9): version 2 of game/data/people/looks.json. One draw per person picks, by
## area class, hour and season, the sex and age band, the outfit family (by its real share), the dressed body row of
## the MakeHuman crowd (mh_<body>_<outfit>), then the family's look row (crowd_looks.gd draw: colours, skin tone, eyes,
## hair style and colour), and the head covering, over layer, accessories and beard when those are built. An item not
## built yet carries weight 0 and `pending` (its task): its share stays in the table, so the task that builds it only
## turns its weight on. Pure: no nodes, unit tested (game/tests/test_people_looks.gd); read by game/ai/people.gd.
extends RefCounted

const Looks := preload("res://characters/crowd/crowd_looks.gd")
const BANDS := ["kid", "teen", "adult", "middle", "elder"]
const HOURS := ["morning", "afternoon", "evening", "night"]
const SEASONS := ["summer", "monsoon", "winter"]
## Numbers of a person's own a v2 draw reads: the 16 of the look row, then who, family, row, head, over, accessories,
## beard and the kid's adult.
const RND := 24
## Keys that would make a draw table pick by who a person is rather than by place, hour and age (respect rule).
const FILTER_KEYS := ["tags", "role", "roles", "kind", "kinds", "faith", "religion", "caste", "community", "hostile"]
const WARDROBE := "res://data/people/wardrobe.json"
## The bands the street draws now: a kid walks only with an adult, which the street can place from P2-709 (the swap).
const STREET_BANDS := ["teen", "adult", "middle", "elder"]
## (P2-709) A look whose hem is under this (rest metres) is Indian wear (a kurta, a kurti, a kurta set): v2 has no garment
## for it yet (P2-714, P2-715), so a person who keeps a v1 look wears it on the plain outfit of its sex, the top's colour
## painted down over the trousers to the hem (crowd_body.gdshaderinc).
const INDIAN_HEM := 0.83
const PLAIN_OUTFIT := {"m": "o1m", "f": "o1f"}
## (P2-712 run 4) Indian wear that has its own garment now: a man's v1 kurta look (a long kurta with pyjama, legs 2)
## wears the authored kurta-pyjama outfit, not the plain outfit with a painted skirt. A look with other legs (a dhoti)
## keeps the plain path until its garment exists. (P2-777) A woman's v1 Indian wear look (a kurta set with salwar,
## legs 2, or a kurti over leggings, legs 0) wears the same authored kurta and pyjama fitted to the women's bodies (o8f):
## the plain o1f tee and wool trousers with the kurta painted down them read as a pink tee and shorts over yellow legs.
## (P2-715) The women wear the salwar kameez with its dupatta (o9f, the women's own cut) instead of the man's kurta (o8f,
## retired); a kurti look wears it too until the kurti over leggings or jeans is built.
const INDIAN_OUTFIT := {"m": "o8m", "f": "o9f"}
## (P2-777) The legs of a v1 Indian look that INDIAN_OUTFIT dresses, by sex: a man's dhoti (legs 1) waits for its garment.
const INDIAN_LEGS := {"m": [2], "f": [0, 2]}
## (P2-709) A uniform look worn on the outfit nearest its cut until the uniforms (P2-718).
const UNIFORM_OUTFIT := {"auto_driver": "o3m", "guard": "o4m"}
## The v1 age of a look -> the band whose bodies wear it.
const AGE_BAND := {"young": "adult", "adult": "adult", "elder": "elder"}

static var _wardrobe := {}


static func wardrobe() -> Dictionary:
	if _wardrobe.is_empty() and FileAccess.file_exists(WARDROBE):
		var w: Variant = JSON.parse_string(FileAccess.get_file_as_string(WARDROBE))
		if w is Dictionary:
			_wardrobe = w
	return _wardrobe


## A street person of the people zone `zone_id` at `hour` (game/ai/people.gd): by looks v2 when the zone's area class
## has tables and is `live` (role `tags` choose nothing here: respect rule), else the v1 draw by `tags` and
## `female_share`, the same numbers in the same order as before v2.
static func street_person(d: Dictionary, zone_id: String, hour: float, sex_want: String, female_share: float, tags: Array, rng: RandomNumberGenerator) -> Dictionary:
	var area := area_of_zone(d, zone_id) if int(d.get("version", 1)) >= 2 else ""
	# an area class is drawn by v2 on the street only when `live` (P2-708: off until P2-709 or the first Indian wear);
	# (P2-709) a spot only for a uniformed job (the auto stand's drivers, a guard) keeps its v1 uniform look until P2-718
	if area != "" and not uniform_spot(d, tags) and bool(((d.get("areaClasses", {}) as Dictionary).get(area, {}) as Dictionary).get("live", false)):
		# the person's numbers come from its own generator, seeded by as many of the zone's numbers as the v1 draw
		# takes (18, 17 with a sex asked for), so where people stand and walk stays the zone's own sequence
		var own := RandomNumberGenerator.new()
		var s := 0
		for k in (17 if sex_want in ["m", "f"] else 18):
			s = hash([s, rng.randf()])
		own.seed = s
		var rnd := PackedFloat32Array()
		for k in RND:
			rnd.append(own.randf())
		var p := draw(d, wardrobe(), {"area": area, "hour": hour, "season": "summer", "sex": sex_want if sex_want in ["m", "f"] else "", "bands": STREET_BANDS, "gaps": true}, rnd)
		if not p.is_empty():
			return p
	var sex := sex_want if sex_want in ["m", "f"] else ("f" if rng.randf() < female_share else "m")
	var list := Looks.choices(d, sex, tags)
	if list.is_empty():
		list = Looks.choices(d, sex, [])
	var r16 := PackedFloat32Array()
	for k in 16:
		r16.append(rng.randf())
	var v1 := Looks.draw(d, Looks.weighted(list, rng.randf()), r16)
	# (P2-709) the v1 look on a dressed MakeHuman row of its age (the stand-in mannequins are off the street)
	return dress_v1(d, wardrobe(), v1, str(AGE_BAND.get(str(v1.get("age", "adult")), "adult")), r16[5])


## (P2-709) A spot whose every tag is a uniformed job (looks.json uniforms `job`): its people wear the job's uniform.
static func uniform_spot(d: Dictionary, tags: Array) -> bool:
	if tags.is_empty():
		return false
	var jobs := {}
	for u: Dictionary in d.get("uniforms", []):
		jobs[str(u.get("job", ""))] = true
	for t: Variant in tags:
		if not jobs.has(str(t)):
			return false
	return true


## (P2-709) A person of a v1 look `p` put on a dressed row of `band` ({} rows: p as it was): the outfit is the one the
## look's family wears (wardrobe.json `look`), the uniform's nearest cut, or for Indian wear and anything else the plain
## outfit of its sex (the shader paints a kurta down to the look's hem; a man's kurta with pyjama wears INDIAN_OUTFIT).
## Adds row, body, outfit, band and gap true.
static func dress_v1(d: Dictionary, wardrobe: Dictionary, p: Dictionary, band: String, r: float) -> Dictionary:
	var sex := str(p.get("sex", "m"))
	var lid := str(p.get("look", ""))
	var outfit := str(UNIFORM_OUTFIT.get(lid, ""))
	var hm: Variant = look(d, lid).get("hem", 1.0)
	var lg: Variant = look(d, lid).get("legs", 1)
	if outfit == "" and float(hm[1] if hm is Array else hm) < INDIAN_HEM and (INDIAN_LEGS.get(sex, []) as Array).has(int(lg[0] if lg is Array else lg)):
		outfit = str(INDIAN_OUTFIT.get(sex, ""))
	if outfit == "" and float(hm[1] if hm is Array else hm) >= INDIAN_HEM:
		for o: Dictionary in wardrobe.get("outfits", []):
			if str(o.get("look", "")) == lid and str(o.get("sex", sex)) == sex:
				outfit = str(o.id)
				break
	var rows := []
	if outfit != "":
		rows = rows_of(d, wardrobe, {"outfits": [outfit]}, sex, band)
	if rows.is_empty():
		rows = rows_of(d, wardrobe, {"outfits": [PLAIN_OUTFIT.get(sex, "o1m")]}, sex, band)
	if rows.is_empty():
		return p
	var row: Array = Looks.weighted(rows.map(func(x: Array) -> Array: return [x, x[3]]), r)
	p["row"] = str(row[0])
	p["body"] = str(row[1])
	p["outfit"] = str(row[2])
	p["band"] = band
	p["gap"] = true
	return p


## The band of the hour `h` (0..24) in looks.json `hours` ({name: [from, to)}, a range may wrap midnight).
static func hour_name(d: Dictionary, h: float) -> String:
	var hours: Dictionary = d.get("hours", {})
	var x := fposmod(h, 24.0)
	for n: String in hours:
		var r: Array = hours[n]
		var a := float(r[0])
		var b := float(r[1])
		if (a <= b and x >= a and x < b) or (a > b and (x >= a or x < b)):
			return n
	return "afternoon"


## The area class whose `zones` holds the people zone `zone_id` (zones.json key), "" when none has tables.
static func area_of_zone(d: Dictionary, zone_id: String) -> String:
	var areas: Dictionary = d.get("areas", {})
	var classes: Dictionary = d.get("areaClasses", {})
	for a: String in classes:
		if ((classes[a] as Dictionary).get("zones", []) as Array).has(zone_id) and areas.has(a):
			return a
	return ""


static func family(d: Dictionary, id: String) -> Dictionary:
	for f: Dictionary in d.get("families", []):
		if str(f.id) == id:
			return f
	return {}


static func look(d: Dictionary, id: String) -> Dictionary:
	for l: Dictionary in d.get("looks", []):
		if str(l.id) == id:
			return l
	return {}


## An item (family, head covering, over layer, accessory) is drawn only when built: weight above 0 and no `pending`.
static func built(item: Dictionary) -> bool:
	return float(item.get("weight", 0.0)) > 0.0 and not item.has("pending")


## The tables of `area` for `season` (a parked season reads the one it is `as`).
static func tables(d: Dictionary, area: String, season: String) -> Dictionary:
	var by_season: Dictionary = (d.get("areas", {}) as Dictionary).get(area, {})
	var s := season
	if not by_season.has(s):
		s = str(((d.get("seasons", {}) as Dictionary).get(season, {}) as Dictionary).get("as", "summer"))
	return by_season.get(s, {})


## The dressed body rows a person of `sex` and `band` may be in family `fam`: [[row id, body, outfit, weight]], from
## the band's bodies inside the family's outfits (wardrobe.json: `bodies` and `blends`, none meaning any body, less
## `except`).
static func rows_of(d: Dictionary, wardrobe: Dictionary, fam: Dictionary, sex: String, band: String) -> Array:
	var out := []
	var want: Dictionary = (((d.get("ageBands", {}) as Dictionary).get(band, {}) as Dictionary).get("bodies", {}) as Dictionary).get(sex, {})
	var outfits := {}
	for o: Dictionary in wardrobe.get("outfits", []):
		outfits[str(o.id)] = o
	for oid: Variant in fam.get("outfits", []):
		var o: Dictionary = outfits.get(str(oid), {})
		if o.is_empty() or str(o.get("sex", sex)) != sex:
			continue
		var fits := {}
		var any := not o.has("bodies")
		for b: Variant in o.get("bodies", []):
			fits[str(b)] = true
		var blends: Variant = o.get("blends", false)
		if blends is Array:
			for b: Variant in blends:
				fits[str(b).trim_prefix("mh_")] = true
		var skip: Array = o.get("except", [])
		for body: String in want:
			if (any or fits.has(body)) and not skip.has("mh_" + body):
				out.append(["mh_%s_%s" % [body, oid], body, str(oid), float(want[body])])
	return out


## How much of the real share of the families of `cell` ("m/adult") the built ones cover, at hour `hour`.
static func cover(d: Dictionary, t: Dictionary, cell: String, hour: String) -> float:
	var all := 0.0
	var have := 0.0
	for c: Array in _family_shares(d, t, cell, hour, false):
		all += float(c[1])
		if built(c[0]):
			have += float(c[1])
	return have / all if all > 0.0 else 0.0


static func _family_shares(d: Dictionary, t: Dictionary, cell: String, hour: String, only_built: bool) -> Array:
	var out := []
	var shares: Dictionary = (t.get("families", {}) as Dictionary).get(cell, {})
	var mul: Dictionary = (t.get("hourMul", {}) as Dictionary).get(hour, {})
	for id: String in shares:
		var f := family(d, id)
		if f.is_empty() or (only_built and not built(f)):
			continue
		out.append([f, float(shares[id]) * float(mul.get(id, 1.0))])
	return out


## The cells ("sex/band") a person may be drawn from: [[cell, share]], only cells whose built families cover minCover
## of their share (a cell not covered is dropped, its share is not handed to another). `sex` "" any; `bands` [] any.
## `gaps` (P2-709, the street): every cell, covered or not (draw wears an uncovered one in v1 Indian wear).
static func who(d: Dictionary, t: Dictionary, hour: String, sex: String, bands: Array, gaps := false) -> Array:
	var out := []
	var shares: Dictionary = (t.get("who", {}) as Dictionary).get(hour, {})
	var floor_cover := float(d.get("minCover", 0.15))
	for cell: String in shares:
		var sb := cell.split("/")
		if (sex != "" and sb[0] != sex) or (not bands.is_empty() and not bands.has(sb[1])):
			continue
		if float(shares[cell]) > 0.0 and (gaps or cover(d, t, cell, hour) >= floor_cover):
			out.append([cell, float(shares[cell])])
	return out


## One person by looks v2. `ctx`: area (an area class with tables), hour (0..24), season, and optionally sex ("m",
## "f") and bands (the bands allowed; the street leaves kid out until a kid can walk with an adult, P2-709). `rnd`:
## RND numbers in 0..1. Answers Looks.draw's person plus {band, family, outfit, row, body, head, over, accessories,
## beard, group: [the adult a kid walks with]} or {} when nobody can be drawn.
static func draw(d: Dictionary, wardrobe: Dictionary, ctx: Dictionary, rnd: PackedFloat32Array) -> Dictionary:
	var hour := hour_name(d, float(ctx.get("hour", 15.0)))
	var season := str(ctx.get("season", "summer"))
	var t := tables(d, str(ctx.get("area", "")), season)
	var gaps := bool(ctx.get("gaps", false))
	var cells := who(d, t, hour, str(ctx.get("sex", "")), ctx.get("bands", []), gaps)
	if cells.is_empty():
		return {}
	var cell := str(Looks.weighted(cells, rnd[16]))
	var sb := cell.split("/")
	var sex := sb[0]
	var band := sb[1]
	if gaps and cover(d, t, cell, hour) < float(d.get("minCover", 0.15)):
		return _gap(d, wardrobe, sex, band, hour, rnd)
	var fams := _family_shares(d, t, cell, hour, true)
	var fam: Dictionary = Looks.weighted(fams, rnd[17])
	var lk := look(d, str(fam.look))
	var bdef: Dictionary = (d.get("ageBands", {}) as Dictionary).get(band, {})
	var p := Looks.draw(d, lk, rnd.slice(0, 16), str(bdef.get("hairAge", "adult")))
	var hr: Variant = (bdef.get("height", {}) as Dictionary).get(sex)
	if hr is Array:
		p.height = lerpf(float(hr[0]), float(hr[1]), fposmod(rnd[0] * 0.37 + rnd[5] * 0.63, 1.0))
	p["band"] = band
	p["sex"] = sex
	p["family"] = str(fam.id)
	p["hour"] = hour
	var rows := rows_of(d, wardrobe, fam, sex, band)
	var row: Variant = Looks.weighted(rows.map(func(r: Array) -> Array: return [r, r[3]]), rnd[18]) if not rows.is_empty() else null
	p["row"] = str(row[0]) if row != null else ""
	p["body"] = str(row[1]) if row != null else ""
	p["outfit"] = str(row[2]) if row != null else ""
	p["head"] = _item(d.get("head", []), (t.get("head", {}) as Dictionary).get(sex, {}), str(fam.id), season, hour, band, rnd[19])
	p["over"] = _item(d.get("over", []), (t.get("over", {}) as Dictionary).get(sex, {}), str(fam.id), season, hour, band, rnd[20])
	var acc := []
	for a: Dictionary in d.get("accessories", []):
		if built(a) and str(a.get("sex", sex)) == sex and (not a.has("hours") or (a.hours as Array).has(hour)):
			if fposmod(rnd[21] * 9.17 + float(acc.size()) * 0.37 + float(str(a.id).hash() % 97) * 0.013, 1.0) < float((a.get("share", {}) as Dictionary).get(band, 0.0)):
				acc.append(str(a.id))
	p["accessories"] = acc
	var beard := ""
	var bd: Dictionary = d.get("beards", {})
	if sex == "m" and built(bd):
		var bs: Dictionary = (bd.get("share", {}) as Dictionary).get(band, {})
		beard = str(Looks.weighted(bs.keys().map(func(k: String) -> Array: return [k, float(bs[k])]), rnd[22])) if not bs.is_empty() else ""
	p["beard"] = beard
	var group := []
	if bool(bdef.get("withAdult", false)):
		var r2 := PackedFloat32Array()
		for k in RND:
			r2.append(fposmod(rnd[k] * 7.31 + rnd[23] + 0.17 * float(k), 1.0))
		var adult := draw(d, wardrobe, {"area": ctx.get("area", ""), "hour": ctx.get("hour", 15.0), "season": season, "bands": ["adult", "middle"]}, r2)
		if adult.is_empty():
			return {}
		group.append(adult)
	p["group"] = group
	return p


## (P2-709) A person of a cell whose built families cover under minCover (the old city's middle-aged and elder women
## until the salwar kameez and the sari, P2-715, P2-716): the street keeps them in a v1 Indian wear look of the band's
## hair age (hem under INDIAN_HEM) on the band's own body, never drops them (owner: the street keeps its women and
## elders).
static func _gap(d: Dictionary, wardrobe: Dictionary, sex: String, band: String, hour: String, rnd: PackedFloat32Array) -> Dictionary:
	var bdef: Dictionary = (d.get("ageBands", {}) as Dictionary).get(band, {})
	var age := str(bdef.get("hairAge", "adult"))
	var list := []
	for l: Dictionary in d.get("looks", []):
		if str(l.sex) != sex or not (l.get("ages", ["adult"]) as Array).has(age):
			continue
		var hm: Variant = l.get("hem", 1.0)
		if float(hm[1] if hm is Array else hm) < INDIAN_HEM and float(l.get("weight", 1.0)) > 0.0:
			list.append([l, float(l.get("weight", 1.0))])
	if list.is_empty():
		return {}
	var p := Looks.draw(d, Looks.weighted(list, rnd[17]), rnd.slice(0, 16), age)
	p["sex"] = sex
	p["family"] = "v1:" + str(p.get("look", ""))
	p["hour"] = hour
	for k in ["head", "over", "beard"]:
		p[k] = ""
	p["accessories"] = []
	p["group"] = []
	return dress_v1(d, wardrobe, p, band, rnd[18])


## One item of `items` worn by the share table `shares` ({id: share of the sex}), only built ones; `with` ties an item
## to its families (a dupatta to the salwar kameez), `seasons` and `hours` to when it is worn. "" for none.
static func _item(items: Array, shares: Dictionary, fam: String, season: String, hour: String, band: String, r: float) -> String:
	var at := r
	for it: Dictionary in items:
		if not built(it) or not shares.has(str(it.id)):
			continue
		if it.has("with") and not (it.with as Array).has(fam):
			continue
		if (it.has("seasons") and not (it.seasons as Array).has(season)) or (it.has("hours") and not (it.hours as Array).has(hour)):
			continue
		if it.has("bands") and not (it.bands as Array).has(band):
			continue
		at -= float(shares[str(it.id)])
		if at < 0.0:
			return str(it.id)
	return ""


## Respect faults of the file: every draw table (families, head, over, accessories, beards, ageBands, areas and the
## dials) that names a role tag, a hostile kind or a faith label as a filter key ([] when none). Uniforms are the one
## place a job is named (`job`); they are never in the open draw.
static func respect_faults(d: Dictionary) -> PackedStringArray:
	var bad := PackedStringArray()
	for k in ["families", "head", "over", "accessories", "beards", "ageBands", "areas", "areaClasses", "skinTones", "eyeColours", "hairColours", "skinLayers"]:
		_scan(d.get(k), k, bad)
	for u: Variant in d.get("uniforms", []):
		if u is Dictionary and built(u):
			bad.append("uniform %s: a uniform is worn only by its job's own spawn, never built into the open draw here" % str(u.get("id", "")))
	return bad


static func _scan(v: Variant, at: String, bad: PackedStringArray) -> void:
	if v is Dictionary:
		for k: Variant in v:
			if FILTER_KEYS.has(str(k).to_lower()):
				bad.append("%s.%s: a draw filtered by who a person is" % [at, str(k)])
			_scan(v[k], "%s.%s" % [at, str(k)], bad)
	elif v is Array:
		for i in (v as Array).size():
			_scan(v[i], "%s[%d]" % [at, i], bad)


## Problems of version 2 ([] when sound). `wardrobe` and `bodies` (wardrobe.json, bodies.json; {} skips) let it check
## that every built family has a dressed row for each band it is drawn for.
static func validate(d: Dictionary, wardrobe := {}, bodies := {}) -> PackedStringArray:
	var bad := PackedStringArray()
	if int(d.get("version", 0)) != 2:
		bad.append("version must be 2")
	for h: String in HOURS:
		if not (d.get("hours", {}) as Dictionary).has(h):
			bad.append("hours: %s is missing" % h)
	var bands: Dictionary = d.get("ageBands", {})
	for b: String in BANDS:
		var bd: Dictionary = bands.get(b, {})
		if not str(bd.get("hairAge", "")) in Looks.AGES:
			bad.append("ageBands.%s: hairAge must be one of %s" % [b, str(Looks.AGES)])
		for s in ["m", "f"]:
			if ((bd.get("bodies", {}) as Dictionary).get(s, {}) as Dictionary).is_empty():
				bad.append("ageBands.%s: no %s bodies" % [b, s])
	var row_ids := {}
	for r: Dictionary in bodies.get("bodies", []):
		row_ids[str(r.id)] = true
	var ids := {}
	for f: Dictionary in d.get("families", []):
		var id := str(f.get("id", ""))
		if id == "" or ids.has(id):
			bad.append("family %s: missing or repeated id" % id)
		ids[id] = true
		if not str(f.get("sex", "")) in ["m", "f"]:
			bad.append("family %s: sex must be m or f" % id)
		if look(d, str(f.get("look", ""))).is_empty():
			bad.append("family %s: no look %s" % [id, str(f.get("look", ""))])
		bad.append_array(_pending_fault("family " + id, f))
		if built(f) and (f.get("outfits", []) as Array).is_empty():
			bad.append("family %s: a built family needs its outfits" % id)
	for k in ["head", "over", "accessories", "uniforms"]:
		for it: Dictionary in d.get(k, []):
			bad.append_array(_pending_fault("%s %s" % [k, str(it.get("id", ""))], it))
	if d.has("beards"):
		bad.append_array(_pending_fault("beards", d.beards))
	var classes: Dictionary = d.get("areaClasses", {})
	for a: String in d.get("areas", {}):
		if not classes.has(a):
			bad.append("areas.%s: not an area class" % a)
		for season: String in (d.areas[a] as Dictionary):
			if not season in SEASONS:
				bad.append("areas.%s.%s: not a season" % [a, season])
				continue
			bad.append_array(_area_faults(d, wardrobe, row_ids, "%s.%s" % [a, season], d.areas[a][season]))
	bad.append_array(respect_faults(d))
	return bad


static func _pending_fault(at: String, it: Dictionary) -> PackedStringArray:
	var bad := PackedStringArray()
	var w := float(it.get("weight", 0.0))
	if it.has("pending"):
		if w != 0.0:
			bad.append("%s: a pending item has weight 0 until its task builds it" % at)
		if not str(it.pending).begins_with("P"):
			bad.append("%s: pending names a task id" % at)
	elif w <= 0.0:
		bad.append("%s: weight 0 needs pending <task id>" % at)
	return bad


static func _area_faults(d: Dictionary, wardrobe: Dictionary, row_ids: Dictionary, at: String, t: Dictionary) -> PackedStringArray:
	var bad := PackedStringArray()
	var who_t: Dictionary = t.get("who", {})
	for h: String in HOURS:
		if not who_t.has(h):
			bad.append("%s.who: hour %s is missing" % [at, h])
	for h: String in who_t:
		if not h in HOURS:
			bad.append("%s.who.%s: not an hour" % [at, h])
			continue
		var sum := 0.0
		for cell: String in (who_t[h] as Dictionary):
			sum += float(who_t[h][cell])
			var sb := cell.split("/")
			if sb.size() != 2 or not sb[0] in ["m", "f"] or not sb[1] in BANDS:
				bad.append("%s.who.%s: %s is not sex/band" % [at, h, cell])
		if absf(sum - 1.0) > 0.02:
			bad.append("%s.who.%s: shares sum to %.2f, not 1" % [at, h, sum])
	for cell: String in (t.get("families", {}) as Dictionary):
		var sb := cell.split("/")
		for id: String in (t.families[cell] as Dictionary):
			var f := family(d, id)
			if f.is_empty():
				bad.append("%s.families.%s: no family %s" % [at, cell, id])
				continue
			if str(f.sex) != sb[0]:
				bad.append("%s.families.%s: %s is worn by sex %s" % [at, cell, id, str(f.sex)])
			if built(f) and not wardrobe.is_empty():
				var rows := rows_of(d, wardrobe, f, sb[0], sb[1])
				if rows.is_empty():
					bad.append("%s.families.%s: %s has no dressed row for this band" % [at, cell, id])
				for r: Array in rows:
					if not row_ids.is_empty() and not row_ids.has(str(r[0])):
						bad.append("%s.families.%s: row %s is not in bodies.json" % [at, cell, str(r[0])])
	for k in ["head", "over"]:
		for s: String in (t.get(k, {}) as Dictionary):
			for id: String in (t[k][s] as Dictionary):
				var share := float(t[k][s][id])
				if share < 0.0 or share > 1.0:
					bad.append("%s.%s.%s.%s: a share is 0 to 1" % [at, k, s, id])
				var found := false
				for it: Dictionary in d.get(k, []):
					found = found or str(it.id) == id
				if not found:
					bad.append("%s.%s.%s: no item %s" % [at, k, s, id])
	return bad

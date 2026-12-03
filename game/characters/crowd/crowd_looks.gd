## The looks of the crowd (P2-162): game/data/people/looks.json turned into what a person wears. A look is a recipe
## (lists of colours and ranges); draw() takes one value from each with the person's own random numbers and answers a
## row of the look texture that crowd_body.gdshader paints from, plus the person's height and build. Pure: no nodes,
## unit tested (game/tests/test_people.gd). The texture is filled by crowd_bodies.gd, one row a person.
extends RefCounted

const DATA := "res://data/people/looks.json"
## Texels of a look row (crowd_body.gdshader `look(k)`).
const ROW_W := 13
## P2-706: the hair styles of the MakeHuman crowd (texel 12 r: the style's index there)
const HAIR := "res://data/people/hair.json"
const AGES := ["adult", "young", "elder"]

static var _data := {}
static var _hair := {}


## (P2-706) game/data/people/hair.json.
static func hair_data() -> Dictionary:
	if _hair.is_empty() and FileAccess.file_exists(HAIR):
		var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(HAIR))
		if d is Dictionary:
			_hair = d
	return _hair


static func data() -> Dictionary:
	if _data.is_empty() and FileAccess.file_exists(DATA):
		var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA))
		if d is Dictionary:
			_data = d
	return _data


## Problems of the looks file, [] when it is sound (unit tested, and read by the people system at start).
static func validate(d: Dictionary) -> PackedStringArray:
	var bad := PackedStringArray()
	for k in ["skin", "hair", "hairGrey"]:
		if not (d.get(k) is Array) or (d[k] as Array).is_empty():
			bad.append("%s: a list of colours is missing" % k)
	var ids := {}
	var sexes := {}
	for l: Variant in d.get("looks", []):
		if not (l is Dictionary):
			bad.append("a look is not an object")
			continue
		var id := str(l.get("id", ""))
		if id == "" or ids.has(id):
			bad.append("look %s: missing or repeated id" % id)
		ids[id] = true
		if not str(l.get("sex", "")) in ["m", "f"]:
			bad.append("look %s: sex must be m or f" % id)
		sexes[str(l.get("sex", ""))] = true
		for k in ["top", "bottom", "shoes"]:
			if not (l.get(k) is Array) or (l[k] as Array).is_empty():
				bad.append("look %s: %s needs at least one colour" % [id, k])
		for a: Variant in l.get("ages", []):
			if not str(a) in AGES:
				bad.append("look %s: unknown age %s" % [id, a])
		var h: Variant = l.get("height")
		# WORLD_LOGIC.md "Scale and proportion": people 1.5 to 1.85 m
		if not (h is Array) or (h as Array).size() != 2 or float(h[0]) < 1.45 or float(h[1]) > 1.86 or float(h[0]) > float(h[1]):
			bad.append("look %s: height must be a range inside 1.45 to 1.86 m" % id)
	if not (sexes.has("m") and sexes.has("f")):
		bad.append("looks: both sexes need a look")
	return bad


## The looks a person of `sex` with any of `tags` may wear ([] tags: every look with a weight): [[look, weight]].
static func choices(d: Dictionary, sex: String, tags: Array) -> Array:
	var out := []
	for l: Dictionary in d.get("looks", []):
		if str(l.sex) != sex:
			continue
		var w := float(l.get("weight", 1.0))
		if not tags.is_empty():
			var hit := false
			for t: Variant in tags:
				if (l.get("tags", []) as Array).has(t):
					hit = true
			if not hit:
				continue
			# a look made for one role (weight 0 in the open draw) is a full choice when that role asks for it
			w = maxf(w, 6.0)
		if w > 0.0:
			out.append([l, w])
	return out


static func _pick(v: Variant, r: float) -> Variant:
	if v is Array:
		var a: Array = v
		return a[mini(int(r * a.size()), a.size() - 1)] if not a.is_empty() else null
	return v


static func _range(v: Variant, r: float, fallback: float) -> float:
	if v is Array and (v as Array).size() == 2:
		return lerpf(float(v[0]), float(v[1]), r)
	if v is float or v is int:
		return float(v)
	return fallback


## A colour of the list as the shader needs it: linear (the file holds sRGB hex, the look texture holds raw floats).
static func _col(v: Variant, r: float, fallback: String) -> Color:
	var c: Variant = _pick(v, r)
	return (Color.html(str(c)) if c != null else Color.html(fallback)).srgb_to_linear()


## One person of `look`: {look, age, key (what makes two people look alike: look, top and bottom colour), height,
## build, texels: PackedColorArray of ROW_W (the look row), tags}. `rnd` is 16 numbers in 0..1 (the person's own).
## `age_in` (P2-708, looks v2): the hair age the person's band asks for (young, adult, elder), else drawn from the look.
static func draw(d: Dictionary, look: Dictionary, rnd: PackedFloat32Array, age_in := "") -> Dictionary:
	var sex := str(look.sex)
	var ages: Array = look.get("ages", ["adult"])
	var age := age_in if age_in in AGES else str(_pick(ages, rnd[0]))
	var hl: Dictionary = (d.get("hairline", {}) as Dictionary).get(sex, {})
	# P2-704: the tone dial over the measured ramp (skinTones), else the old list
	var tone := rnd[1]
	var skin := skin_tone(d, tone) if d.has("skinTones") else _col(d.get("skin"), rnd[1], "#a86b45")
	var lay: Dictionary = d.get("skinLayers", {})
	var hair := _col(d.get("hairGrey") if age == "elder" else d.get("hair"), rnd[2], "#1f1b1a")
	# P2-706: the hair colour dial by age band (looks.json hairColours) and the style (hair.json) by sex and age
	var brow := -1.0
	if d.has("hairColours"):
		var hcol: Array = hair_colour(d, age, rnd[2])
		hair = hcol[1]
		brow = brow_luma(d, age, int(hcol[0]))
	var hs := hair_style(hair_data(), sex, age, fposmod(rnd[11] * 5.31 + rnd[2] * 2.7, 1.0))
	var top := _col(look.get("top"), rnd[3], "#d9d4c6")
	var top2 := _col(look.get("top2"), rnd[4], "#8a8478")
	var bottom := _col(look.get("bottom"), rnd[5], "#3b3a3c")
	var shoes := _col(look.get("shoes"), rnd[6], "#2a2726")
	var scarf_kind := float(_pick(look.get("scarf", 0), rnd[7]))
	var scarf := _col(look.get("scarfCol"), rnd[8], "#e8d8b8")
	var accent := _col(look.get("accent"), rnd[8], "#f2f0ea")
	var pattern := float(_pick(look.get("pattern", 0), rnd[9]))
	var footwear := float(_pick(look.get("footwear", 0), rnd[10]))
	var face := float(_pick(look.get("face", 0), rnd[11])) if sex == "m" else 0.0
	var long_hair := float(_pick(look.get("hairLong", 0), rnd[12]))
	# P2-650: a bun, a braid or loose (hairDo); an elder woman wears a bun when her look allows one
	var hair_do := float(_pick(look.get("hairDo", 0), fposmod(rnd[12] * 7.13 + rnd[1] * 3.7, 1.0))) if sex == "f" and long_hair > 0.5 else 0.0
	if sex == "f" and age == "elder" and (look.get("hairDo", []) is Array) and (look.get("hairDo", []) as Array).has(1):
		hair_do = 1.0
	# a kurta set's bottom often matches its top; a dupatta never has the top's own colour
	if scarf_kind > 1.5 and scarf.is_equal_approx(top):
		scarf = scarf.lerp(Color.html("#f0e6d2").srgb_to_linear(), 0.6)
	var build := _range(look.get("build"), rnd[2] * 0.5 + rnd[9] * 0.5, 1.0)
	var eye: Color = eye_colour(d, fposmod(rnd[4] * 13.37 + rnd[10] * 7.1 + rnd[1] * 0.31, 1.0))[1]
	# P2-705: the brow styles this sex wears (looks.json browStyles: a channel of the face mask each)
	var brow_ch := PackedInt32Array()
	var bs: Array = d.get("browStyles", [])
	for k in bs.size():
		if ((bs[k] as Dictionary).get("sex", ["m", "f"]) as Array).has(sex):
			brow_ch.append(k)
	if brow_ch.is_empty():
		brow_ch.append(0)
	var px: PackedColorArray = [
		Color(skin.r, skin.g, skin.b, _range(look.get("sleeve"), rnd[13], 0.5)),
		Color(hair.r, hair.g, hair.b, _range(look.get("hem"), rnd[14], 0.93)),
		Color(top.r, top.g, top.b, _range(hl.get("front"), rnd[15], 1.76) + (0.02 if age == "elder" and sex == "m" else 0.0)),
		Color(top2.r, top2.g, top2.b, _range(hl.get("back"), rnd[15], 1.6)),
		Color(bottom.r, bottom.g, bottom.b, pattern),
		Color(shoes.r, shoes.g, shoes.b, footwear),
		Color(scarf.r, scarf.g, scarf.b, scarf_kind),
		Color(accent.r, accent.g, accent.b, long_hair),
		Color(face, float(hl.get("eye", 1.69)), float(look.get("denim", 0)), float(look.get("collar", 0))),
		# the heavier half of the builds carries a belly (0 none to 1); P2-650: how long hair is worn (0 loose,
		# 1 a bun, 2 a braid), the legs' cut (0 fitted, 1 straight, 2 a loose salwar or pyjama), the hair's thickness (m)
		Color(clampf((build - 1.0) * 6.0, 0.0, 1.0) * (0.6 if sex == "f" else 1.0), hair_do, float(look.get("legs", 1)),
			0.014 if sex == "f" else (0.005 if age == "elder" else 0.008)),
		# P2-704: the skin layers (skin.gdshaderinc): tone, age (-1: the body's own, crowd_bodies.gd add), tan, blush
		Color(tone, -1.0, _range(lay.get("tan"), fposmod(rnd[6] * 5.3 + rnd[13], 1.0), 0.3), _range(lay.get("blush"), fposmod(rnd[7] * 3.1 + rnd[14], 1.0), 0.3)),
		# P2-705: the eye colour (eyeColours by share; never by role, look or tone) and the brow style (a channel of
		# the face mask, game/data/people/face_parts.json), each from the person's own numbers
		Color(eye.r, eye.g, eye.b, float(brow_ch[mini(int(fposmod(rnd[3] * 11.7 + rnd[12] * 5.9, 1.0) * float(brow_ch.size())), brow_ch.size() - 1)])),
		# P2-706: the hair style (hair.json index, -1 none) and its thinning (the share of the card's cut taken away)
		# round 2: b, a the brows' natural colour (a linear luma; a 1 when set), never a dye (brow_luma)
		Color(float(hs), float(d.get("hairThinElder", 0.0)) if age == "elder" and sex == "m" else _thin(hair_data(), hs), maxf(brow, 0.0), 1.0 if brow >= 0.0 else 0.0),
	]
	var h := _range(look.get("height"), rnd[0] * 0.37 + rnd[5] * 0.63, 1.68)
	if age == "elder":
		h -= 0.02
	return {"look": str(look.id), "sex": sex, "age": age, "key": "%s/%s/%s" % [look.id, top.linear_to_srgb().to_html(false), bottom.linear_to_srgb().to_html(false)],
		"height": h, "build": build, "texels": px, "tags": look.get("tags", [])}


## (P2-704) The dial's colour at `t` (0 light to 1 deep) on the skinTones ramp, linear (as the look texture holds it):
## the two measured tones around it mixed in linear light.
static func skin_tone(d: Dictionary, t: float) -> Color:
	var ramp: Array = d.get("skinTones", [])
	if ramp.is_empty():
		return Color.html("#a86b45").srgb_to_linear()
	var x := clampf(t, 0.0, 1.0) * float(ramp.size() - 1)
	var i := mini(int(x), ramp.size() - 2) if ramp.size() > 1 else 0
	var a := Color.html(str(ramp[i])).srgb_to_linear()
	var b := Color.html(str(ramp[mini(i + 1, ramp.size() - 1)])).srgb_to_linear()
	return a.lerp(b, x - float(i))


## (P2-704) A look row with its skin set by hand (the tone sheet): `s` is [tone, age, tan, blush]; age -1 keeps the body's.
static func with_skin(d: Dictionary, texels: PackedColorArray, s: Array) -> PackedColorArray:
	var out := texels.duplicate()
	var c := skin_tone(d, float(s[0]))
	out[0] = Color(c.r, c.g, c.b, out[0].a)
	out[10] = Color(float(s[0]), float(s[1]) if s.size() > 1 else -1.0, float(s[2]) if s.size() > 2 else 0.0, float(s[3]) if s.size() > 3 else 0.0)
	return out


## (P2-705) The eye colour dial (looks.json eyeColours [{id, col, share}]): the colour whose share band holds r (0..1),
## as [index, linear colour]. Shares are the people of Delhi by eye colour (mostly dark brown, rarely grey green).
static func eye_colour(d: Dictionary, r: float) -> Array:
	var list: Array = d.get("eyeColours", [])
	if list.is_empty():
		return [0, Color.html("#2a1a12").srgb_to_linear()]
	var sum := 0.0
	for e: Dictionary in list:
		sum += float(e.get("share", 0.0))
	var at := clampf(r, 0.0, 0.999999) * maxf(sum, 1e-6)
	for i in list.size():
		at -= float((list[i] as Dictionary).get("share", 0.0))
		if at < 0.0:
			return [i, Color.html(str(list[i].col)).srgb_to_linear()]
	return [list.size() - 1, Color.html(str(list[list.size() - 1].col)).srgb_to_linear()]


## (P2-706) The hair colour dial (looks.json hairColours [{id, col, share: {young, adult, elder}}]): the colour whose
## share band of `age` holds r, as [index, linear colour].
static func hair_colour(d: Dictionary, age: String, r: float) -> Array:
	var list: Array = d.get("hairColours", [])
	var band := age if age in AGES else "young"
	var sum := 0.0
	for c: Dictionary in list:
		sum += float((c.get("share", {}) as Dictionary).get(band, 0.0))
	var acc := 0.0
	for i in list.size():
		acc += float(((list[i] as Dictionary).get("share", {}) as Dictionary).get(band, 0.0))
		if r * sum < acc:
			return [i, Color.html(str(list[i].col)).srgb_to_linear()]
	return [-1, Color.html("#1c1714").srgb_to_linear()] if list.is_empty() else [list.size() - 1, Color.html(str(list[-1].col)).srgb_to_linear()]


## (P2-706) The hair style a person of `sex` and `age` wears (hair.json styles, by their share of that age band; kid
## styles never), as its index, -1 when the file has none. (P2-787) Only a style that also reads as `sex` (hair.json
## `reads`, default its sex): a men's fit that reads as a woman's bob is never worn, whatever its share.
static func hair_style(h: Dictionary, sex: String, age: String, r: float) -> int:
	var styles: Array = h.get("styles", [])
	var wears := func(st: Dictionary) -> bool: return str(st.sex) == sex and str(st.get("reads", st.sex)) == sex and not bool(st.get("kid", false))
	var sum := 0.0
	for st: Dictionary in styles:
		if wears.call(st):
			sum += float((st.get("share", {}) as Dictionary).get(age, 0.0))
	var acc := 0.0
	for i in styles.size():
		var st: Dictionary = styles[i]
		if wears.call(st):
			acc += float((st.get("share", {}) as Dictionary).get(age, 0.0))
			if sum > 0.0 and r * sum < acc:
				return i
	return -1


## (P2-762) Each style's finish for the hair shader (crowd_body.gdshaderinc hair_fx): hair.json `fx` [tip, end, from,
## curl] by style index, zeros where a style has none; 16 rows.
static func hair_fx(h: Dictionary) -> Array[Vector4]:
	var out: Array[Vector4] = []
	out.resize(16)
	out.fill(Vector4.ZERO)
	var styles: Array = h.get("styles", [])
	for i in mini(styles.size(), 16):
		var f: Array = (styles[i] as Dictionary).get("fx", [])
		if f.size() == 4:
			out[i] = Vector4(float(f[0]), float(f[1]), float(f[2]), float(f[3]))
	return out


## (P2-706) The kid style of `sex` (hair.json `kid`), -1 when none. A kid row with `use` (round 2) is worn as that
## style's fit on the kid's own head: its index.
static func kid_style(h: Dictionary, sex: String) -> int:
	var styles: Array = h.get("styles", [])
	for i in styles.size():
		if str(styles[i].sex) == sex and bool(styles[i].get("kid", false)):
			var use := str((styles[i] as Dictionary).get("use", ""))
			if use != "":
				for k in styles.size():
					if str(styles[k].id) == use:
						return k
			return i
	return -1


## (P2-706 round 2) The brows' natural colour as a linear luma for hair colour `i` of looks.json hairColours worn at
## `age`: the colour's own, or for a `dyed` one (henna) the grey row's for an elder and the black row's else; -1 when
## the dial is empty.
static func brow_luma(d: Dictionary, age: String, i: int) -> float:
	var list: Array = d.get("hairColours", [])
	if list.is_empty() or i < 0 or i >= list.size():
		return -1.0
	var row: Dictionary = list[i]
	if bool(row.get("dyed", false)):
		var want := "grey" if age == "elder" else "black"
		row = list[0]
		for r: Dictionary in list:
			if str(r.get("id", "")) == want:
				row = r
	return Color.html(str(row.col)).srgb_to_linear().get_luminance()


## (P2-706 round 2) A kid's hair colour for the drawn colour `c` (linear): `c` when it is a hairColours row a young
## person wears (share 0.05 or more) and not dyed, else the black row.
static func kid_hair(d: Dictionary, c: Color) -> Color:
	var list: Array = d.get("hairColours", [])
	var black := Color.html("#1c1714").srgb_to_linear()
	for r: Dictionary in list:
		var rc := Color.html(str(r.col)).srgb_to_linear()
		if str(r.get("id", "")) == "black":
			black = rc
		if float((r.get("share", {}) as Dictionary).get("young", 0.0)) >= 0.05 and not bool(r.get("dyed", false)) and Color(c.r, c.g, c.b).is_equal_approx(rc):
			return rc
	return black


static func _thin(h: Dictionary, i: int) -> float:
	var styles: Array = h.get("styles", [])
	return float((styles[i] as Dictionary).get("thin", 0.0)) if i >= 0 and i < styles.size() else 0.0


## (P2-706) A look row with its hair set by hand (the hair sheets): `style` a hair.json index (-1 keeps it), `colour` a
## hairColours index (-1 keeps it).
static func with_hair(d: Dictionary, texels: PackedColorArray, style: int, colour: int) -> PackedColorArray:
	var out := texels.duplicate()
	if style >= 0:
		out[12] = Color(float(style), _thin(hair_data(), style), out[12].b, out[12].a)
	var list: Array = d.get("hairColours", [])
	if colour >= 0 and not list.is_empty():
		var ci := clampi(colour, 0, list.size() - 1)
		var c := Color.html(str(list[ci].col)).srgb_to_linear()
		out[1] = Color(c.r, c.g, c.b, out[1].a)
		# round 2: a natural colour sets the brows too; a dye keeps the person's own (drawn by age)
		if not bool((list[ci] as Dictionary).get("dyed", false)):
			out[12] = Color(out[12].r, out[12].g, brow_luma(d, "adult", ci), 1.0)
	return out


## (P2-705) A look row with its eye colour set by hand (the eye colour sheet): `i` an index of eyeColours.
static func with_eyes(d: Dictionary, texels: PackedColorArray, i: int) -> PackedColorArray:
	var out := texels.duplicate()
	var list: Array = d.get("eyeColours", [])
	if list.is_empty():
		return out
	var c := Color.html(str(list[clampi(i, 0, list.size() - 1)].col)).srgb_to_linear()
	out[11] = Color(c.r, c.g, c.b, out[11].a)
	return out


## A weighted choice of `choices` ([[item, weight]]) by r in 0..1.
static func weighted(list: Array, r: float) -> Variant:
	var sum := 0.0
	for c: Array in list:
		sum += float(c[1])
	var at := r * sum
	for c: Array in list:
		at -= float(c[1])
		if at <= 0.0:
			return c[0]
	return list[list.size() - 1][0] if not list.is_empty() else null

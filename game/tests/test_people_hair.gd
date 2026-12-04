## The crowd's hair (P2-706, P2-762): the style and colour dials, the kid's style and colour, the head top and the far
## level, and each style's finish in the hair shader. Split from test_people.gd (P2-762: the module size limit).
extends RefCounted

const CrowdFiles := preload("res://characters/crowd/crowd_files.gd")
const Looks := preload("res://characters/crowd/crowd_looks.gd")
const V2 := preload("res://characters/crowd/crowd_looks_v2.gd")

var t
var tree: SceneTree


## P2-706: the hair dial. Eight or more styles; a kid wears its sex's kid style (the boy the side parting's fit); the
## grey and white share rises with age; henna is a dull orange brown (no tomato red) and never reaches the brows; every
## built MakeHuman body carries a head top for the scalp paint, and a man's far level keeps his tee.
func test_hair_styles_and_colours() -> void:
	var h := Looks.hair_data()
	var styles: Array = h.get("styles", [])
	t.ok(styles.size() >= 8, "eight or more hair styles (%d)" % styles.size())
	var km := Looks.kid_style(h, "m")
	var kf := Looks.kid_style(h, "f")
	t.ok(km >= 0 and str(styles[km].id) == "m_side_part", "a boy wears the side parting's fit (%d)" % km)
	t.ok(kf >= 0 and bool(styles[kf].get("kid", false)), "a girl wears the girls' style (%d)" % kf)
	var d := Looks.data()
	var cols: Array = d.get("hairColours", [])
	var grey := {}
	for band in ["young", "adult", "elder"]:
		var sum := 0.0
		var gw := 0.0
		for c: Dictionary in cols:
			var sh := float((c.get("share", {}) as Dictionary).get(band, 0.0))
			sum += sh
			if str(c.id) in ["grey", "white"]:
				gw += sh
		grey[band] = gw / maxf(sum, 1e-6)
	t.ok(grey.young < grey.adult and grey.adult < grey.elder, "grey and white rise with age (%s)" % str(grey))
	var hi := -1
	for i in cols.size():
		if str(cols[i].id) == "henna":
			hi = i
	t.ok(hi >= 0, "henna is on the dial")
	if hi >= 0:
		var hc := Color.html(str(cols[hi].col))
		t.ok(hc.s < 0.62 and hc.h * 360.0 > 12.0 and hc.h * 360.0 < 35.0, "henna is a dull orange brown (hue %.0f, saturation %.2f)" % [hc.h * 360.0, hc.s])
		var gl := -1.0
		var bl := -1.0
		for i in cols.size():
			if str(cols[i].id) == "grey":
				gl = Looks.brow_luma(d, "adult", i)
			if str(cols[i].id) == "black":
				bl = Looks.brow_luma(d, "adult", i)
		t.ok(is_equal_approx(Looks.brow_luma(d, "elder", hi), gl) and is_equal_approx(Looks.brow_luma(d, "young", hi), bl), "henna leaves the brows grey on an elder, black else")
		var rnd := PackedFloat32Array()
		for k in 16:
			rnd.append(0.41 + 0.03 * k)
		var p := Looks.draw(d, Looks.choices(d, "f", [])[0][0], rnd)
		var w := Looks.with_hair(d, p.texels, 5, hi)
		t.ok(is_equal_approx(w[12].b, (p.texels as PackedColorArray)[12].b) and w[12].a == 1.0, "a henna rinse keeps the person's own brows (%s)" % w[12])
	# P2-762: grey and white are a cool silver (blue at or over red), never the khaki or olive of round 2
	for c: Dictionary in cols:
		if str(c.id) in ["grey", "white"]:
			var gc := Color.html(str(c.col))
			t.ok(gc.b >= gc.r and gc.g >= gc.r, "%s hair is a cool silver (%s)" % [c.id, c.col])
	# P2-762: each style's finish reaches the hair shader: the long open hair tapers its tips, the bob fades and curls
	var fx := Looks.hair_fx(h)
	var fi := {}
	for i in styles.size():
		fi[str(styles[i].id)] = fx[i]
	t.ok(fx.size() == 16 and (fi.f_long as Vector4).x > 0.5 and (fi.f_bob as Vector4).y > 0.5 and (fi.f_bob as Vector4).w > 0.1 and (fi.m_crop as Vector4) == Vector4.ZERO, "hair finish per style (%s)" % str(fi))
	var grey_c := Color.html("#727679").srgb_to_linear()
	var brown_c := Color.html("#4a3122").srgb_to_linear()
	t.ok(Looks.kid_hair(d, grey_c).is_equal_approx(Color.html("#1c1714").srgb_to_linear()) and Looks.kid_hair(d, brown_c).is_equal_approx(brown_c), "a kid's hair is never grey (black instead), a young colour stays")
	for id in ["mh_male_o1m", "mh_female_o1f", "mh_kid_boy_o1m"]:
		var path := CrowdFiles.path_of(id)
		if not ResourceLoader.exists(path):
			t.ok(false, "%s is built (%s)" % [id, path])
			continue
		var bm: Dictionary = (load(path) as Resource).get_meta("crowd", {})
		var top := float(bm.get("head_top", 0.0))
		var rh := float(bm.get("rest_height", 0.0))
		t.ok(top > rh - 0.08 and top <= rh + 0.001, "%s: the head top %.3f m is under the rest height %.3f m" % [id, top, rh])
		var lt: PackedInt32Array = bm.get("lod_tris", PackedInt32Array())
		t.ok(lt.size() == 3 and lt[2] > 400, "%s: the far level keeps its shape (%s triangles)" % [id, str(lt)])


## P2-787: a cut is worn only by the sex it reads as. hair.json `reads` marks a fitted cut that reads as the other
## sex's on the crowd body (m_slick, elvs_grump_hair: a blunt shell over the ears and down to the nape, a woman's bob
## at 2 to 5 m; the forecourt man of people_forecourt_close, mh_male_o3m). No style that reads as a woman's (sex or
## `reads` f) is drawn for a man: not by the style dial at any age, not in 1,000 seeded old city street draws of men
## (every band, day and night), and every man's style keeps its share; men are mostly short side partings (Delhi street
## photos), the elders all of them, thinned.
func test_no_man_draws_a_womans_cut() -> void:
	var h := Looks.hair_data()
	var styles: Array = h.get("styles", [])
	var womens := {}
	for i in styles.size():
		var st: Dictionary = styles[i]
		if str(st.sex) == "f" or str(st.get("reads", st.sex)) == "f":
			womens[i] = str(st.id)
	t.ok(womens.values().has("m_slick"), "the slicked back fit is marked as reading a woman's cut (%s)" % str(womens.values()))
	var bad := {}
	for age in Looks.AGES:
		for k in 200:
			var s := Looks.hair_style(h, "m", age, (float(k) + 0.5) / 200.0)
			if womens.has(s):
				bad["%s/%s" % [age, womens[s]]] = int(bad.get("%s/%s" % [age, womens[s]], 0)) + 1
	t.ok(bad.is_empty(), "the style dial never gives a man a woman's cut (%s)" % str(bad))
	var d := Looks.data()
	var w := V2.wardrobe()
	var rng := RandomNumberGenerator.new()
	rng.seed = 787
	var men := 0
	var drew := {}
	var street := {}
	for i in 1000:
		var r := PackedFloat32Array()
		for k in V2.RND:
			r.append(rng.randf())
		var p := V2.draw(d, w, {"area": "old_city", "hour": 15.0 if i % 2 == 0 else 22.0, "season": "summer", "sex": "m", "bands": V2.STREET_BANDS, "gaps": true}, r)
		if p.is_empty() or str(p.sex) != "m":
			continue
		men += 1
		var s := int((p.texels as PackedColorArray)[12].r)
		var id := str(styles[s].id) if s >= 0 and s < styles.size() else "none"
		drew[id] = int(drew.get(id, 0)) + 1
		if womens.has(s):
			street["%s on %s" % [id, str(p.row)]] = int(street.get("%s on %s" % [id, str(p.row)], 0)) + 1
	print("  P2-787 men's cuts over %d old city draws: %s" % [men, str(drew)])
	t.ok(men > 500, "the old city draws men (%d)" % men)
	t.ok(street.is_empty(), "no male row draws a woman's cut (%s)" % str(street))
	t.ok(float(drew.get("m_side_part", 0)) > 0.6 * float(men) and int(drew.get("m_crop", 0)) > 0, "men are mostly side partings, some crops (%s)" % str(drew))

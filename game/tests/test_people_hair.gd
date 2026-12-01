## The crowd's hair (P2-706, P2-762): the style and colour dials, the kid's style and colour, the head top and the far
## level, and each style's finish in the hair shader. Split from test_people.gd (P2-762: the module size limit).
extends RefCounted

const Looks := preload("res://characters/crowd/crowd_looks.gd")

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
	t.ok(Looks.kid_hair(d, grey_c).is_equal_approx(Color.html("#15110f").srgb_to_linear()) and Looks.kid_hair(d, brown_c).is_equal_approx(brown_c), "a kid's hair is never grey (black instead), a young colour stays")
	for id in ["mh_male_o1m", "mh_female_o1f", "mh_kid_boy_o1m"]:
		var path := "res://characters/rig/crowd/%s.res" % id
		if not ResourceLoader.exists(path):
			continue
		var bm: Dictionary = (load(path) as Resource).get_meta("crowd", {})
		var top := float(bm.get("head_top", 0.0))
		var rh := float(bm.get("rest_height", 0.0))
		t.ok(top > rh - 0.08 and top <= rh + 0.001, "%s: the head top %.3f m is under the rest height %.3f m" % [id, top, rh])
		var lt: PackedInt32Array = bm.get("lod_tris", PackedInt32Array())
		t.ok(lt.size() == 3 and lt[2] > 400, "%s: the far level keeps its shape (%s triangles)" % [id, str(lt)])

## The HUD look kit (P2-1116; game/ui/hud/hud_style.gd): every font loads and shapes Latin text and digits, every
## text style resolves to a loaded font with the soft stacked shadow and no panel, every icon imports and draws at 24 to
## 64 px, the panel tint gives luminance 0.6 to 0.8 at 13:00 and 0.12 to 0.25 at 23:00 (blue above red above green at
## night) and moves at most 0.05 per game minute through dawn and dusk, every font has its OFL licence file and a
## credits.json row, and no file or font in game/ is named after the reference game, its maker or its font.
extends RefCounted

const Style := preload("res://ui/hud/hud_style.gd")
const BANNED := ["pricedown", "rockstar", "gta"]

var t
var tree: SceneTree


func test_fonts_load_and_shape() -> void:
	for role: String in Style.FONTS:
		var f := Style.font(role)
		t.ok(f != null, "font %s loads (%s)" % [role, Style.FONTS[role].file])
		if f == null:
			continue
		var w := f.get_string_size("Bhaiya 29 205", HORIZONTAL_ALIGNMENT_LEFT, -1, 28).x
		t.ok(w > 60.0, "font %s shapes text (width %.0f px at 28 px)" % [role, w])
		for ch in "AZaz09":
			t.ok(f.has_char(ch.unicode_at(0)), "font %s has '%s'" % [role, ch])
		t.ok(f.get_font_name().begins_with(Style.FONTS[role].family), "font %s is %s (got %s)" % [role, Style.FONTS[role].family, f.get_font_name()])
	# the variable weights take effect: a heavier caption is wider than a lighter one
	var light := Style.font("caption", 400).get_string_size("Connaught Place", HORIZONTAL_ALIGNMENT_LEFT, -1, 40).x
	var heavy := Style.font("caption", 800).get_string_size("Connaught Place", HORIZONTAL_ALIGNMENT_LEFT, -1, 40).x
	t.ok(heavy > light, "the wght axis works (400: %.1f px, 800: %.1f px)" % [light, heavy])
	# the prompt face is condensed: narrower than the caption face for the same capitals
	var cap := Style.font("caption", 600).get_string_size("GET IN AUTO", HORIZONTAL_ALIGNMENT_LEFT, -1, 40).x
	var con := Style.font("prompt", 600).get_string_size("GET IN AUTO", HORIZONTAL_ALIGNMENT_LEFT, -1, 40).x
	t.ok(con < cap * 0.85, "the prompt face is condensed (%.0f px against %.0f px)" % [con, cap])


func test_styles() -> void:
	for name: String in Style.STYLES:
		var ls := Style.label_settings(name)
		t.ok(ls.font != null, "style %s has its font" % name)
		t.ok(ls.font_size >= 15, "style %s is 15 px or more at 1080p (%d)" % [name, ls.font_size])
		t.ok(ls.stacked_shadow_count == Style.layers_of(name).size(), "style %s carries the stacked soft shadow" % name)
		var c := ls.font_color
		t.ok(c.r > 0.7 and c.a == 1.0, "style %s is light text (%s)" % [name, c])
	t.ok(Style.colour_of("caption").is_equal_approx(Color("#F5F5F2")), "the text white is #F5F5F2")
	t.ok(Style.style("prompt").upper and Style.style("label").upper and not Style.style("caption").upper, "prompts and labels in capitals, captions in sentence case")
	t.ok(Style.px("caption", 2.0) == Style.px("caption") * 2, "the size scales with the window height")
	t.ok(Style.px("caption") >= 22 and Style.px("caption") <= 24, "the caption is 22 to 24 px at 1080p, smaller than the grey one (%d)" % Style.px("caption"))
	var a := Style.shadow_alpha()
	t.ok(a >= 0.6 and a <= 0.9, "the one edge is 60 to 90 percent black at the glyph (%.2f)" % a)
	t.ok(Style.label_settings("numerals_dim").stacked_shadow_count == Style.edge().size(), "the grey reserve number has the same edge")
	t.ok(Style.px("prompt") <= 20 and int(Style.style("prompt").weight) >= 700, "the prompt is at the reference proportion and heavy (%d px, wght %d)" % [Style.px("prompt"), Style.style("prompt").weight])
	t.ok(Style.shadow_px() >= 8.0 and Style.shadow_px() <= 12.0, "the soft spread reaches 8 to 12 px (%.0f)" % Style.shadow_px())
	var l := Label.new()
	Style.apply(l, "prompt")
	t.ok(l.uppercase and l.label_settings != null, "apply styles a label in capitals")
	t.ok(not l.has_theme_stylebox_override("normal"), "apply puts no panel behind the text")
	l.free()


func test_icons_import_and_draw() -> void:
	for id: String in Style.ICONS:
		t.ok(FileAccess.file_exists(Style.ICON_DIR + id + ".svg"), "icon %s has its svg" % id)
		var tex := Style.icon(id)
		t.ok(tex != null, "icon %s imports" % id)
		if tex == null:
			continue
		var img := tex.get_image()
		t.ok(img != null and not img.is_empty(), "icon %s has pixels" % id)
		if img == null or img.is_empty():
			continue
		if img.is_compressed():
			img.decompress()
		img.convert(Image.FORMAT_RGBA8)
		for px: int in [24, 40, 64]:
			var small := img.duplicate() as Image
			var w := maxi(1, int(round(px * float(img.get_width()) / float(img.get_height())))) if img.get_width() > img.get_height() else px
			small.resize(w, px, Image.INTERPOLATE_LANCZOS)
			var cover := _cover(small)
			t.ok(cover > 0.04 and cover < 0.98, "icon %s draws at %d px (%.0f percent covered)" % [id, px, cover * 100.0])
	t.ok(Style.icon("nope") == null, "an unknown icon id is null")


func test_tint() -> void:
	var day := Style.tint(13.0)
	var night := Style.tint(23.0)
	var ld := Style.luminance(day)
	var ln := Style.luminance(night)
	t.ok(ld >= 0.6 and ld <= 0.8, "the day panel luminance at 13:00 is 0.6 to 0.8 (%.3f)" % ld)
	t.ok(ln >= 0.12 and ln <= 0.25, "the night panel luminance at 23:00 is 0.12 to 0.25 (%.3f)" % ln)
	t.ok(night.b > night.r and night.r > night.g, "the night tint is navy violet: blue above red above green (%s)" % night)
	t.ok(day.a > 0.4 and day.a < 0.8 and night.a > 0.4 and night.a < 0.8, "the panel stays see-through (alpha %.2f, %.2f)" % [day.a, night.a])
	t.near(Style.luminance(Style.tint(3.0)), ln, 1e-6, "the small hours are night")
	var worst := 0.0
	var worst_at := 0.0
	var prev := Style.tint(0.0)
	for m in range(1, 24 * 60 + 1):
		var c := Style.tint(m / 60.0)
		var d := maxf(maxf(absf(c.r - prev.r), absf(c.g - prev.g)), maxf(absf(c.b - prev.b), absf(Style.luminance(c) - Style.luminance(prev))))
		if d > worst:
			worst = d
			worst_at = m / 60.0
		prev = c
	t.ok(worst <= 0.05, "the tint moves at most 0.05 per game minute (worst %.4f at %.2f h)" % [worst, worst_at])
	var mid_dawn := Style.luminance(Style.tint(6.25))
	var mid_dusk := Style.luminance(Style.tint(18.75))
	t.ok(mid_dawn > ln and mid_dawn < ld and mid_dusk > ln and mid_dusk < ld, "dawn and dusk sit between night and day (%.3f, %.3f)" % [mid_dawn, mid_dusk])


func test_licences_and_credits() -> void:
	var credits: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://data/credits.json"))
	var dir := DirAccess.open("res://ui/fonts")
	t.ok(dir != null, "game/ui/fonts exists")
	if dir == null:
		return
	var n := 0
	for f in dir.get_files():
		if not (f.ends_with(".ttf") or f.ends_with(".otf")):
			continue
		n += 1
		var path := "res://ui/fonts/" + f
		var row: Dictionary = {}
		for l: Dictionary in credits.lines:
			if str(l.get("file", "")) == path:
				row = l
		t.ok(not row.is_empty(), "font %s has a credits.json row" % f)
		if row.is_empty():
			continue
		t.ok(str(row.licence).contains("Open Font License"), "font %s is under the SIL OFL (%s)" % [f, row.licence])
		var lic := str(row.get("licenceFile", ""))
		t.ok(FileAccess.file_exists(lic) and FileAccess.get_file_as_string(lic).contains("SIL Open Font License"), "font %s has its OFL licence file (%s)" % [f, lic])
	t.ok(n == Style.FONTS.size(), "every font file is a kit font (%d files, %d roles)" % [n, Style.FONTS.size()])


func test_no_reference_names() -> void:
	var hits := []
	_walk("res://", hits)
	t.ok(hits.is_empty(), "no file or folder in game/ is named after the reference game, its maker or its font (%s)" % [hits])
	for role: String in Style.FONTS:
		var f := Style.font(role)
		var nm := f.get_font_name().to_lower() if f != null else ""
		for b: String in BANNED:
			t.ok(not nm.contains(b), "font %s is not named %s" % [role, b])


func _walk(path: String, hits: Array) -> void:
	var d := DirAccess.open(path)
	if d == null:
		return
	d.include_hidden = false
	for f in d.get_files():
		for b: String in BANNED:
			if f.to_lower().contains(b):
				hits.append(path.path_join(f))
	for sub in d.get_directories():
		if sub.begins_with("."):
			continue
		for b: String in BANNED:
			if sub.to_lower().contains(b):
				hits.append(path.path_join(sub))
		_walk(path.path_join(sub), hits)


## The share of pixels with alpha above a quarter.
static func _cover(img: Image) -> float:
	var on := 0
	for y in img.get_height():
		for x in img.get_width():
			if img.get_pixel(x, y).a > 0.25:
				on += 1
	return float(on) / float(img.get_width() * img.get_height())


## P2-1125: the caption halo is stronger by day (reader: the banner and the caption read hollow over bright sky and
## asphalt) and the night halo is unchanged; the halo eases between them with the day amount.
func test_day_halo() -> void:
	var night := Style.halo_at(0.0)
	var day := Style.halo_at(1.0)
	t.ok(night.slice(0, Style.CAPTION_HALO.size()) == Style.CAPTION_HALO, "by night the edge is CAPTION_HALO")
	t.ok(day.size() == Style.EDGE_LAYERS and night.size() == Style.EDGE_LAYERS, "day and night have the same %d layers" % day.size())
	var keep_n := 1.0
	var keep_d := 1.0
	for i in day.size():
		keep_n *= 1.0 - float(night[i][1])
		keep_d *= 1.0 - float(day[i][1])
	t.ok(1.0 - keep_d >= 0.6 and 1.0 - keep_d <= 0.75, "the day edge is a soft shadow, 60 to 75 percent at the glyph (%.3f; night %.3f)" % [1.0 - keep_d, 1.0 - keep_n])
	var hardest := 0.0
	for l: Array in day:
		hardest = maxf(hardest, float(l[1]))
	t.ok(hardest <= 0.2, "no hard stroke by day: every step 20 percent or less (%.2f)" % hardest)
	var mid := Style.halo_at(0.5)
	var lo := minf(float(night[0][1]), float(day[0][1]))
	var hi := maxf(float(night[0][1]), float(day[0][1]))
	t.ok(float(mid[0][1]) > lo and float(mid[0][1]) < hi, "dusk sits between (%.3f)" % float(mid[0][1]))
	var was := Style.day_now
	Style.day_now = 1.0
	t.ok(Style.layers_of("banner") == day and Style.layers_of("caption") == day, "the banner and the caption take the day halo by day")
	t.ok(Style.layers_of("prompt") == day and Style.layers_of("numerals_dim") == day, "every style takes the one edge (P2-1142)")
	t.ok(Style.edge_key(1.0) != "%.3f@%.2f" % [1.0, 0.0], "the restyle key moves with the day")
	Style.day_now = was

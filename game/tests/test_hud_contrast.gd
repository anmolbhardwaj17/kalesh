## The HUD contrast check (P2-1142, the HUD refine pass, rows R-095, R-151, R-157, R-189, R-196 as one class): every HUD
## text and icon group, styled by its own code (the kit styles and Text.use, the prompt's words_settings, the compass
## halo reads, and the wanted and weapon nodes built and laid out as the Hud does), is composited over four fixed grounds
## and its contrast with its surround is measured; a word group under WORD_BAR or an icon or star under ICON_BAR fails.
##   The grounds are sRGB screen colours read off our own day and night frames (harness/reports/shots, 2026-12-11) and
##   pushed to the noon worst case: sunlit asphalt at noon, a pale yellow auto roof, bright foliage at noon and sunlit
##   red brick (day look, Style.day_now 1), a night street under a sodium lamp and dark foliage at night (night look, 0;
##   the brick and the dark foliage added in the P2-1142 reader round).
##   The composite: each edge layer [grow px, colour, offset down px] covers a point d px out from the glyph's top edge
##   when d <= grow - offset (the top is the side the offset pulls the shadow away from, so the worst). The surround is
##   the ground with the covering layers over it at every point d from 0 to BAND_PX (the ring a stroke reads against at
##   1080p), and the part's contrast is its lowest over that ring. The glyph is its ink at its alpha over the ground with
##   every layer over it. An icon on its own disc (the wanted chips) is its glyph against its disc. A dark icon with a
##   light rim (the weapon side view, hud_style.gd ICON_RIM) is judged inside the rim's reach: the rim is its surround.
##   Alpha blending is in sRGB (Godot's 2D canvas), luminance and contrast are WCAG 2 (relative luminance,
##   (L1 + 0.05) / (L2 + 0.05)).
## Headless Godot draws nothing, so this composites what the nodes and settings would draw; the shots of the scenarios
## are the drawn proof.
extends RefCounted

const Style := preload("res://ui/hud/hud_style.gd")
const Text := preload("res://ui/hud/hud_text.gd")
const Prompt := preload("res://ui/hud/hud_prompt.gd")
const CM := preload("res://ui/hud/compass_model.gd")
const W := preload("res://ui/hud/hud_wanted.gd")
const Wp := preload("res://ui/hud/hud_weapon.gd")

const WORD_BAR := 4.5
const ICON_BAR := 3.0
const BAND_PX := 3.0
const STEP_PX := 0.25
const GROUNDS := [
	{"name": "sunlit asphalt, noon", "srgb": [156, 150, 140], "day": 1.0},
	{"name": "pale yellow auto roof", "srgb": [232, 214, 128], "day": 1.0},
	{"name": "bright foliage, noon", "srgb": [150, 170, 90], "day": 1.0},
	{"name": "sunlit red brick", "srgb": [205, 120, 80], "day": 1.0},
	{"name": "night street under a lamp", "srgb": [190, 150, 100], "day": 0.0},
	{"name": "dark foliage at night", "srgb": [16, 20, 11], "day": 0.0},
]
const GROUPS := ["tracker", "banner", "timer", "money", "speed", "hints", "prompt", "caption", "compass", "wanted",
	"weapon", "saved"]

var t
var tree: SceneTree


func test_every_group_over_every_ground() -> void:
	var day_was: float = Style.day_now
	var lows := {}
	var fails := []
	for g: Dictionary in GROUNDS:
		Style.day_now = float(g.day)
		var ground := Color8(int(g.srgb[0]), int(g.srgb[1]), int(g.srgb[2]))
		var groups := _groups(float(g.day))
		for name: String in GROUPS:
			var parts: Array = groups.get(name, [])
			t.ok(not parts.is_empty(), "group %s has parts to measure over %s" % [name, g.name])
			for p: Dictionary in parts:
				var c := contrast(p, ground)
				var bar := WORD_BAR if str(p.kind) == "word" else ICON_BAR
				var side := "day" if float(g.day) > 0.5 else "night"
				var key := "%s|%s" % [name, side]
				if not lows.has(key) or c < float(lows[key].c):
					lows[key] = {"c": c, "part": p.what, "ground": g.name}
				if c < bar:
					fails.append("%s %s (%s) over %s: %.2f, bar %.1f" % [name, p.what, p.kind, g.name, c, bar])
	Style.day_now = day_was
	for name: String in GROUPS:
		var d: Dictionary = lows.get(name + "|day", {"c": 0.0, "part": "-", "ground": "-"})
		var n: Dictionary = lows.get(name + "|night", {"c": 0.0, "part": "-", "ground": "-"})
		print("  contrast %-8s day %5.2f (%s over %s)   night %5.2f (%s)" % [name, d.c, d.part, d.ground, n.c, n.part])
	for f: String in fails:
		print("  UNDER THE BAR: " + f)
	t.ok(fails.is_empty(), "every HUD text group reads at %.1f and every icon and star at %.1f over the four grounds (%d under)" % [WORD_BAR, ICON_BAR, fails.size()])


func test_the_composite_model() -> void:
	# no edge: white on white is 1, white on black is the WCAG maximum
	var white := {"what": "w", "kind": "word", "ink": Color(1, 1, 1, 1), "layers": []}
	t.ok(absf(contrast(white, Color(1, 1, 1)) - 1.0) < 0.001, "white on white is 1")
	t.ok(absf(contrast(white, Color(0, 0, 0)) - 21.0) < 0.01, "white on black is 21")
	# a full dark layer that covers the band makes any ground black round the glyph
	var haloed := {"what": "w", "kind": "word", "ink": Color(1, 1, 1, 1), "layers": [[BAND_PX, Color(0, 0, 0, 1), 0.0]]}
	t.ok(contrast(haloed, Color(1, 1, 1)) > 20.9, "an opaque dark edge over the whole band gives full contrast on white")
	# an edge pushed down by its own reach does not cover the top: it counts for nothing there
	var low := {"what": "w", "kind": "word", "ink": Color(1, 1, 1, 1), "layers": [[2.0, Color(0, 0, 0, 1), 2.0]]}
	t.ok(absf(contrast(low, Color(1, 1, 1)) - 1.0) < 0.001, "a shadow offset by its own reach leaves the top edge bare")
	# a half alpha ink mixes with the edge under it
	var faint := {"what": "w", "kind": "word", "ink": Color(1, 1, 1, 0.5), "layers": [[BAND_PX, Color(0, 0, 0, 1), 0.0]]}
	var c := contrast(faint, Color(1, 1, 1))
	t.ok(c > 3.0 and c < 6.0, "a half alpha white over a black edge is mid grey on black (%.2f)" % c)


## --- the groups -------------------------------------------------------------------------------------------------------

## Every group's parts at the current Style.day_now: [{what, kind (word or icon), ink (Color with alpha), layers}].
func _groups(day: float) -> Dictionary:
	var out := {}
	out["tracker"] = [_styled("title", "title"), _styled("goal", "goal")]
	out["banner"] = [_styled("title", "title"), _styled("goal", "banner")]
	out["timer"] = [_styled("time", "timer")]
	out["money"] = [_styled("amount", "money")]
	out["speed"] = [_styled("number", "speed"), _styled("unit", "title")]
	out["hints"] = [_styled("words", "hint"), _styled("hindi word", "hint_dim")]
	out["prompt"] = [_part_of("words", Prompt.words_settings(1.0, Prompt.WORDS_PX))]
	# subtitles.gd: the line in "caption", the speaker (off by default) in "caption" at 0.8 in the dim white
	var line := Label.new()
	Style.apply(line, "caption", 1.0)
	var who := Label.new()
	Style.apply(who, "caption", 0.8)
	who.label_settings.font_color = Style.TEXT_DIM
	out["caption"] = [_part_of("line", line.label_settings), _part_of("speaker", who.label_settings)]
	line.free()
	who.free()
	# save_note.gd: "SAVED" in "label", the reason in "title"
	out["saved"] = [_styled("SAVED", "label"), _styled("reason", "title")]
	out["compass"] = _compass(day)
	out["wanted"] = _wanted()
	out["weapon"] = _weapon()
	return out


func _styled(what: String, style: String) -> Dictionary:
	var l := Label.new()
	Text.use(l, style, 1.0)
	var p := _part_of(what, l.label_settings)
	l.free()
	return p


## A word part from the LabelSettings a label draws with: its font colour and the edge layers it draws, its stacked
## shadows and its stacked outlines at their cumulative reach (P2-1188, Style.drawn_layers). A label's own opaque outline
## in its ink (the prompt words' white bold) widens the glyph: the ring is measured from its edge, so each layer's reach
## is taken from there, and a layer hidden under it counts for nothing.
static func _part_of(what: String, ls: LabelSettings) -> Dictionary:
	var bold := 0.0
	if ls.outline_size > 0 and ls.outline_color.a >= 1.0 and Style.luminance(ls.outline_color) >= Style.luminance(ls.font_color) - 0.05:
		bold = float(ls.outline_size)
	var layers := []
	for l: Array in Style.drawn_layers(ls):
		if float(l[0]) - bold > 0.0:
			layers.append([float(l[0]) - bold, l[1], float(l[2])])
	return {"what": what, "kind": "word", "ink": ls.font_color, "layers": layers}


## compass.gd _draw: the letters (white at the letter alpha, Model.halo("letter")), the target's distance (white,
## Model.halo("dist")) and the marker discs (white, the disc edge).
func _compass(day: float) -> Array:
	var letter := CM.letter_colour(Style.TEXT, Color(0, 0, 0, 0), CM.LETTER_ALPHA)
	var disc: Array = CM.halo("disc", day)
	return [
		{"what": "letters", "kind": "word", "ink": letter, "layers": _dark(CM.halo("letter", day))},
		{"what": "distance", "kind": "word", "ink": Style.TEXT, "layers": _dark(CM.halo("dist", day))},
		{"what": "disc", "kind": "icon", "ink": Style.TEXT, "layers": _dark(disc)},
	]


## The wanted node at two stars of five with a known face, laid out at 1080p: each star (lit and dim) and chip with the
## halo layers under it.
func _wanted() -> Array:
	var w := W.new()
	w.set_state({"level": 2, "searching": false, "known": ["face"]})
	w.draw_frame(1.0, false)
	var parts := _icons_of(w)
	w.free()
	return parts


## The weapon card with the pistol (9 in the clip, 48 held) laid out at 1080p: the numbers and the side view with its
## edge.
func _weapon() -> Array:
	var wp := Wp.new()
	wp.load_config({})
	wp.set_state({"id": "pistol", "clip": 9, "reserve": 48})
	wp.step(10.0)
	wp.draw_frame(1.0, 0.016)
	var parts := _icons_of(wp)
	for c: Node in wp.get_children():
		if c is Label and (c as Label).visible and (c as Label).label_settings != null:
			parts.append(_part_of(str(c.name), (c as Label).label_settings))
	wp.free()
	return parts


## The icon parts of a laid out group node: each shown TextureRect whose name is not a halo or shadow layer, with the
## halo and shadow TextureRects of the same texture whose centre is inside its box as its edge layers.
static func _icons_of(root: Control) -> Array:
	var icons := []
	var halos := []
	for c: Node in root.get_children():
		var r := c as TextureRect
		if r == null or not r.visible or r.texture == null:
			continue
		var n := str(r.name)
		if n.begins_with("Halo") or n.begins_with("Shadow") or n.contains("Halo"):
			halos.append(r)
		else:
			icons.append(r)
	var out := []
	for r: TextureRect in icons:
		var box := Rect2(r.position, r.size)
		var layers := []
		var rim := 0.0
		for h: TextureRect in halos:
			var hb := Rect2(h.position, h.size)
			if h.texture.get_size().aspect() != r.texture.get_size().aspect() or not box.has_point(hb.get_center()):
				continue
			var grow := (hb.size.x - box.size.x) * 0.5
			var down := hb.position.y + grow - box.position.y
			var col := Color(h.modulate.r * h.self_modulate.r, h.modulate.g * h.self_modulate.g, h.modulate.b * h.self_modulate.b,
				h.modulate.a * h.self_modulate.a * _ink(h.texture).a)
			layers.append([grow, col, down])
			if rel_lum(col) > 0.5:
				rim = maxf(rim, grow - down)
		var ink := _ink(r.texture)
		var m := r.modulate * r.self_modulate
		if str(r.name).begins_with("Chip"):
			var tones := _tones(r.texture)
			out.append({"what": str(r.name), "kind": "icon", "ink": tones[0], "backed": tones[1], "layers": layers})
			continue
		var part := {"what": str(r.name), "kind": "icon", "ink": Color(ink.r * m.r, ink.g * m.g, ink.b * m.b, ink.a * m.a), "layers": layers}
		if rim > 0.0:
			part["band"] = rim
		out.append(part)
	return out


## The ink of an icon texture: the mean sRGB colour and alpha of its pixels at 50 percent alpha or more.
static func _ink(tex: Texture2D) -> Color:
	var img := tex.get_image()
	if img == null or img.is_empty():
		return Color(1, 1, 1, 1)
	if img.is_compressed():
		img.decompress()
	img.convert(Image.FORMAT_RGBA8)
	var s := Color(0, 0, 0, 0)
	var n := 0
	for y in range(0, img.get_height(), 2):
		for x in range(0, img.get_width(), 2):
			var p := img.get_pixel(x, y)
			if p.a >= 0.5:
				s += p
				n += 1
	return Color(s.r / n, s.g / n, s.b / n, s.a / n) if n > 0 else Color(1, 1, 1, 1)


## The two tones of an icon on its own disc: [the mean of its light pixels (the glyph), the mean of its dark opaque
## pixels (the disc)], each opaque.
static func _tones(tex: Texture2D) -> Array:
	var img := tex.get_image()
	if img.is_compressed():
		img.decompress()
	img.convert(Image.FORMAT_RGBA8)
	var hi := Color(0, 0, 0, 0)
	var lo := Color(0, 0, 0, 0)
	var nh := 0
	var nl := 0
	for y in range(0, img.get_height(), 2):
		for x in range(0, img.get_width(), 2):
			var p := img.get_pixel(x, y)
			if p.a < 0.9:
				continue
			if p.get_luminance() > 0.6:
				hi += p
				nh += 1
			elif p.get_luminance() < 0.45:
				lo += p
				nl += 1
	return [Color(hi.r / maxi(nh, 1), hi.g / maxi(nh, 1), hi.b / maxi(nh, 1)), Color(lo.r / maxi(nl, 1), lo.g / maxi(nl, 1), lo.b / maxi(nl, 1))]


## [grow, alpha, down] layers to [grow, black at alpha, down].
static func _dark(layers: Array) -> Array:
	var out := []
	for l: Array in layers:
		out.append([float(l[0]), Color(0, 0, 0, float(l[1])), float(l[2])])
	return out


## --- the composite ----------------------------------------------------------------------------------------------------

## The contrast of a part over a ground (sRGB Color): its glyph against the weakest point of its top edge ring (the
## lowest contrast from 0 to BAND_PX out, so a strong 1 px rim cannot hide a bare ring beyond it). A part with its own
## backing ("backed": an icon on its own disc, the wanted chips) is its glyph against that backing. Pure.
static func contrast(p: Dictionary, ground: Color) -> float:
	if p.has("backed"):
		return wcag(rel_lum(p.ink), rel_lum(p.backed))
	var layers: Array = p.layers
	var ink: Color = p.ink
	var under := _over(ground, layers, -1.0)
	var lg := rel_lum(under.lerp(Color(ink.r, ink.g, ink.b), clampf(ink.a, 0.0, 1.0)))
	var low := INF
	var d := STEP_PX
	var band := float(p.get("band", BAND_PX))
	while d <= band + 0.001:
		low = minf(low, wcag(lg, rel_lum(_over(ground, layers, d))))
		d += STEP_PX
	return low


## WCAG 2 contrast of two relative luminances. Pure.
static func wcag(a: float, b: float) -> float:
	return (maxf(a, b) + 0.05) / (minf(a, b) + 0.05)


## The ground with every layer that covers a point d px above the glyph's top edge drawn over it in order (d < 0: under
## the glyph, every layer). Pure.
static func _over(ground: Color, layers: Array, d: float) -> Color:
	var c := Color(ground.r, ground.g, ground.b)
	for l: Array in layers:
		if d >= 0.0 and d > float(l[0]) - float(l[2]):
			continue
		var lc: Color = l[1]
		c = c.lerp(Color(lc.r, lc.g, lc.b), clampf(lc.a, 0.0, 1.0))
	return c


## WCAG 2 relative luminance of an sRGB colour. Pure.
static func rel_lum(c: Color) -> float:
	var lin := c.srgb_to_linear()
	return 0.2126 * lin.r + 0.7152 * lin.g + 0.0722 * lin.b

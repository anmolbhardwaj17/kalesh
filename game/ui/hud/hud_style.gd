## The HUD look kit (P2-1116, owner direction 2026-12-10; the HUD reference doc in harness/design, section "Owner
## direction 2026-12-10"). One shared module every HUD group uses for its type, its frosted panel tint and its icons; the group
## tasks restyle their own groups with it. Nothing here owns a node: everything is static.
##   Fonts (game/ui/fonts, each SIL OFL 1.1 with its OFL_<family>.txt and a game/data/credits.json row):
##     caption   Figtree, a clean plain sans (captions, readouts)
##     prompt    Oswald, a condensed bold sans set in capitals (prompts, labels)
##     numerals  Russo One, heavy squared numerals (ammo, money)
##   The edge (P2-1142): ONE stacked dark halo for every HUD text and every light icon, halo_at(day_now): a tight dark
##     edge under a soft spread by night, a twelve layer soft shadow out to 12 px by day (no hard stroke). Every group takes it from here
##     (the styles, the prompt words, the compass letters, distance and discs, the wanted stars, the weapon numbers, the
##     minimap readout), never a panel behind text. game/tests/test_hud_contrast.gd holds every group to 4.5 (words) and
##     3.0 (icons) over four fixed grounds, day and night. On a label it draws as stacked outlines, one canvas call a
##     layer, with a stacked shadow only for a dropped layer (set_edge, edge_plan; P2-1188).
##   Panel tint (tint(hour)): the see-through frosted panel of the minimap and the phone card, light grey by day, soft
##     navy and violet by night, eased through dawn and dusk.
##   Icons (ICONS): our own SVGs in game/ui/hud/icons, imported as textures with mipmaps (128 px squares, the weapon
##     side views drawn tight to their hud.json box: pistol 200 by 88, lathi 300 by 40), drawn at 20 to 64 px.
## Pure parts (style data, tint, luminance) are tested in game/tests/test_hud_style.gd.
extends RefCounted

const FONT_DIR := "res://ui/fonts/"
const ICON_DIR := "res://ui/hud/icons/"
## Font roles: file and OpenType weight (0 for a static font).
const FONTS := {
	"caption": {"file": "Figtree-VariableFont_wght.ttf", "family": "Figtree", "licence": "OFL_Figtree.txt"},
	"prompt": {"file": "Oswald-VariableFont_wght.ttf", "family": "Oswald", "licence": "OFL_Oswald.txt"},
	"numerals": {"file": "RussoOne-Regular.ttf", "family": "Russo One", "licence": "OFL_RussoOne.txt"},
}
const TEXT := Color("#F5F5F2")
## The dim white (the reserve ammo, the caption speaker): light enough to keep 4.5 on the halo over a pale yellow auto
## roof at noon (P2-1142; #B9B9B5 read 1.8 there).
const TEXT_DIM := Color("#C6C6C2")
const CHIP_RED := Color("#8F1D22")
const OBJECTIVE := Color("#FFB224")
## The halo by night at 1080p, stacked layers of [grow px, alpha, offset down px] (P2-1117, reader 2026-12-10: the
## reference keeps a dark halo that holds white text on sunlit road): a wide soft spread (10 and 6 px) over a tight dark
## edge (3 px) and a 1 px crisp rim, about 83 percent black at the glyph edge. Since P2-1142 every group takes it (the
## older lighter SHADOW_LAYERS, 65 percent and 2 px tight, read 3.2 over a pale yellow roof and is gone).
const CAPTION_HALO := [[10.0, 0.26, 2.0], [6.0, 0.30, 1.0], [3.0, 0.45, 0.0], [1.0, 0.40, 0.0]]
## The edge by day (P2-1142 reader round, replacing P2-1125's hard 94 percent rim that read as an embossed stroke on big
## text over bright sky): a soft shadow made of twelve thin layers grown 1 to 12 px, 1 px apart, so the dark at d px from
## the glyph (1 - the product of the layers that reach it) falls off like a blur: about 72 percent at 1 px, 67 at 3 px,
## 49 at 6, 25 at 9, 4 at 12, with no step over 14 percent. It still holds white at 4.5 over a pale yellow auto roof at
## noon at the weakest point of the 3 px ring (test_hud_contrast.gd).
const CAPTION_HALO_DAY := [[12.0, 0.040, 0.0], [11.0, 0.052, 0.0], [10.0, 0.088, 0.0], [9.0, 0.096, 0.0],
	[8.0, 0.107, 0.0], [7.0, 0.119, 0.0], [6.0, 0.136, 0.0], [5.0, 0.137, 0.0], [4.0, 0.136, 0.0], [3.0, 0.132, 0.0],
	[2.0, 0.091, 0.0], [1.0, 0.067, 0.0]]
## Every edge has this many layers (the night halo padded with clear ones), so a node built by night has its layers
## by day.
const EDGE_LAYERS := 12
## The light rim of a dark side view (the weapon) on dark ground (P2-1142 reader: the pistol vanished over night
## foliage; the reference gun has a light edge): [grow px, colour, offset down px] at 1080p.
const ICON_RIM := [1.5, Color(0.92, 0.92, 0.9, 0.6), 0.0]
## How far the day look is now (day_amount of the DayClock hour), set by the Hud each frame; every styled text and icon
## takes its halo's day strength from it (restyle when edge_key() changes). 0 (the night halo) until the Hud sets it,
## as in the tests.
static var day_now := 0.0
## Text styles at 1080p: font role, OpenType weight, size px, capitals, letter spacing px, colour.
const STYLES := {
	"caption": {"font": "caption", "weight": 500, "px": 23, "upper": false, "spacing": 0, "colour": "text"},
	"prompt": {"font": "prompt", "weight": 700, "px": 18, "upper": true, "spacing": 1, "colour": "text"},
	"label": {"font": "prompt", "weight": 500, "px": 19, "upper": true, "spacing": 1, "colour": "text"},
	"readout": {"font": "caption", "weight": 600, "px": 21, "upper": false, "spacing": 0, "colour": "text"},
	"numerals": {"font": "numerals", "weight": 0, "px": 46, "upper": false, "spacing": 2, "colour": "text"},
	"numerals_dim": {"font": "numerals", "weight": 0, "px": 46, "upper": false, "spacing": 2, "colour": "dim"},
	# P2-1124, the other text groups: white capitals over a group (tracker and banner titles, the vitals, units; dim grey
	# read muddy on bright sky), the tracker goal at about the caption's size, the goal banner, the numerals of the timer,
	# money and speed, the hint words and their Hindi word (white since the reader: dim grey was unreadable by day). Text
	# over the sky and lamp posts took the caption halo (reader 2026-12-11); since P2-1142 every style takes the edge.
	"title": {"font": "prompt", "weight": 500, "px": 19, "upper": true, "spacing": 1, "colour": "text"},
	"goal": {"font": "caption", "weight": 600, "px": 24, "upper": false, "spacing": 0, "colour": "text"},
	"banner": {"font": "caption", "weight": 600, "px": 32, "upper": false, "spacing": 0, "colour": "text"},
	"timer": {"font": "numerals", "weight": 0, "px": 30, "upper": false, "spacing": 1, "colour": "text"},
	"money": {"font": "numerals", "weight": 0, "px": 30, "upper": false, "spacing": 1, "colour": "text"},
	"speed": {"font": "numerals", "weight": 0, "px": 44, "upper": false, "spacing": 1, "colour": "text"},
	"hint": {"font": "caption", "weight": 600, "px": 19, "upper": false, "spacing": 0, "colour": "text"},
	"hint_dim": {"font": "caption", "weight": 500, "px": 17, "upper": false, "spacing": 0, "colour": "text"},
}
## Every icon id (a file ICON_DIR/<id>.svg).
const ICONS := [
	"star_filled", "star_dim", "chip_witnesses", "chip_clothes", "chip_face", "chip_vehicle", "key_ring", "pad_south",
	"pad_east", "pad_west", "pad_north", "player_arrow", "north_disc", "waypoint_dot", "objective_dot", "weapon_pistol",
	"weapon_lathi", "giver_talk", "custom_flag", "weapon_fists",
]
## The panel tint ends: by day a light cool grey, by night a soft navy violet (rgb, then the panel's alpha).
const TINT_DAY := Color(0.70, 0.71, 0.73, 0.58)
const TINT_NIGHT := Color(0.19, 0.15, 0.33, 0.66)
## Dawn eases night to day over these hours, dusk day to night.
const DAWN := Vector2(5.0, 7.5)
const DUSK := Vector2(17.5, 20.0)

static var _fonts := {}


## The Font of a role at an OpenType weight (a FontVariation of the imported file; cached), or null when the file is
## missing.
static func font(role: String, weight := 0) -> Font:
	var key := "%s@%d" % [role, weight]
	if _fonts.has(key):
		return _fonts[key]
	if not FONTS.has(role):
		return null
	var base := load(FONT_DIR + str(FONTS[role].file)) as FontFile
	if base == null:
		return null
	var f: Font = base
	if weight > 0:
		var v := FontVariation.new()
		v.base_font = base
		v.variation_opentype = {TextServerManager.get_primary_interface().name_to_tag("wght"): weight}
		f = v
	_fonts[key] = f
	return f


## The style data of a name (STYLES), {} when unknown. Pure.
static func style(name: String) -> Dictionary:
	return STYLES.get(name, {})


## The text colour of a style. Pure.
static func colour_of(name: String) -> Color:
	return TEXT_DIM if str(style(name).get("colour", "text")) == "dim" else TEXT


## The style's font size at a window height scale k (the window height over 1080). Pure.
static func px(name: String, k := 1.0) -> int:
	return int(round(float(style(name).get("px", 20)) * k))


## A LabelSettings for a style at scale k: its font, size, colour and the stacked soft shadow (no panel).
static func label_settings(name: String, k := 1.0) -> LabelSettings:
	var s := style(name)
	var ls := LabelSettings.new()
	ls.font = font(str(s.get("font", "caption")), int(s.get("weight", 0)))
	ls.font_size = px(name, k)
	ls.font_color = colour_of(name)
	ls.shadow_size = 0
	ls.shadow_color = Color(0, 0, 0, 0)
	set_edge(ls, k)
	return ls


## Styles a Label: settings, capitals, letter spacing. The label keeps no panel.
static func apply(l: Label, name: String, k := 1.0) -> void:
	var s := style(name)
	var ls := label_settings(name, k)
	var sp := int(s.get("spacing", 0))
	if sp != 0 and ls.font != null:
		var v := FontVariation.new()
		v.base_font = ls.font
		v.spacing_glyph = int(round(sp * k))
		ls.font = v
	l.label_settings = ls
	l.uppercase = bool(s.get("upper", false))


## The stacked shadow layers of a style: the one HUD edge, halo_at(day_now), for every style (P2-1142). Pure.
static func layers_of(_name: String) -> Array:
	return edge()


## The one HUD edge now: the halo at the current day amount, for every text and light icon group. Pure.
static func edge() -> Array:
	return halo_at(day_now)


## A key for a styled node's cache: the scale and the day amount, so a group restyles when either moves. Pure.
static func edge_key(k: float) -> String:
	return "%.3f@%.2f" % [k, day_now]


## The edge on a LabelSettings at scale k (P2-1188; clears any old layers): the layers with no offset as stacked
## outlines, one canvas call each (a stacked shadow is two: its outline, then a fill pass), and only a layer with a real
## drop (the night halo's 2 px and 1 px) as a stacked shadow. Same look as twelve stacked shadows: every layer is black,
## so the dark at a point is 1 - the product of the layers that reach it, whatever their order. See edge_plan.
static func set_edge(ls: LabelSettings, k: float) -> void:
	ls.stacked_shadow_count = 0
	ls.stacked_outline_count = 0
	var plan := edge_plan(edge(), k, ls.outline_size if ls.outline_color.a >= 1.0 else 0)
	for o: Array in plan.outlines:
		ls.add_stacked_outline()
		var i := ls.stacked_outline_count - 1
		ls.set_stacked_outline_size(i, int(o[0]))
		ls.set_stacked_outline_color(i, Color(0, 0, 0, float(o[1])))
	for s: Array in plan.shadows:
		ls.add_stacked_shadow()
		var j := ls.stacked_shadow_count - 1
		ls.set_stacked_shadow_outline_size(j, int(s[0]))
		ls.set_stacked_shadow_color(j, Color(0, 0, 0, float(s[1])))
		ls.set_stacked_shadow_offset(j, Vector2(0.0, float(s[2])))


## Below this drop in px a layer counts as no offset; any real drop (dusk eases the night drops to 0) stays a shadow,
## so the edge is the same dark at every px as the stacked shadows were.
const DROP_MIN_PX := 0.05
## Below this alpha a layer is clear (the night halo's padding) and is not drawn.
const CLEAR_ALPHA := 0.002


## How the edge layers [grow, alpha, drop] at scale k are drawn (P2-1188). Pure. {"outlines": [[step px, alpha]],
## "shadows": [[grow px, alpha, drop px]], "reach": [[reach px, alpha]]}:
##   clear layers are skipped; a layer whose drop at k is under DROP_MIN_PX is an outline, others a stacked shadow.
##   Outlines of the same px merge (alpha 1 - (1 - a)(1 - b)), so a small window draws fewer layers. Godot's stacked
##   outlines are cumulative (label.cpp: outline i is drawn at the label's own outline size plus the sizes of 0 to i), so
##   each outline's step is its reach minus the reach inside it, starting from opaque_px, the label's own opaque
##   outline (the prompt words' white bold): a layer no wider than that is hidden under it and is dropped.
##   "reach" lists each outline's px from the glyph, for the contrast test.
static func edge_plan(layers: Array, k: float, opaque_px := 0) -> Dictionary:
	var by_px := {}
	var shadows := []
	for layer: Array in layers:
		var a := float(layer[1])
		if a < CLEAR_ALPHA:
			continue
		var grow := maxi(1, int(round(float(layer[0]) * k)))
		var drop := float(layer[2]) * k
		if absf(drop) >= DROP_MIN_PX:
			shadows.append([grow, a, drop])
			continue
		if grow <= opaque_px:
			continue
		by_px[grow] = 1.0 - (1.0 - float(by_px.get(grow, 0.0))) * (1.0 - a)
	var sizes: Array = by_px.keys()
	sizes.sort()
	var outlines := []
	var reach := []
	var inside := opaque_px
	for px: int in sizes:
		outlines.append([px - inside, by_px[px]])
		reach.append([px, by_px[px]])
		inside = px
	return {"outlines": outlines, "shadows": shadows, "reach": reach}


## The edge layers a LabelSettings draws, as [reach px from the glyph, colour, drop px] (stacked shadows, then the
## stacked outlines at their cumulative reach), and how many there are: the canvas cost of the edge is one call an
## outline and two a shadow. Pure.
static func drawn_layers(ls: LabelSettings) -> Array:
	var out := []
	for i in ls.stacked_shadow_count:
		out.append([float(ls.get_stacked_shadow_outline_size(i)), ls.get_stacked_shadow_color(i), ls.get_stacked_shadow_offset(i).y])
	var at := ls.outline_size
	for i in ls.stacked_outline_count:
		var s := ls.get_stacked_outline_size(i)
		if s <= 0:
			continue
		at += s
		out.append([float(at), ls.get_stacked_outline_color(i), 0.0])
	return out


## The canvas draw calls a label's edge and text take per line (P2-1188, Godot 4.7 label.cpp): two a stacked shadow
## (an outline pass, then a fill pass), one a stacked outline, one the label's own outline, one the text. Pure.
static func edge_calls(ls: LabelSettings) -> int:
	var n := 1 + 2 * ls.stacked_shadow_count
	for i in ls.stacked_outline_count:
		if ls.get_stacked_outline_size(i) > 0:
			n += 1
	if ls.outline_size > 0 and ls.outline_color.a != 0.0:
		n += 1
	return n


## The edge at a day amount: CAPTION_HALO at 0 (night), CAPTION_HALO_DAY at 1 (day), each padded to EDGE_LAYERS with
## clear layers, each layer's grow, alpha and offset eased between them. Pure.
static func halo_at(day: float) -> Array:
	var d := clampf(day, 0.0, 1.0)
	var out := []
	for i in EDGE_LAYERS:
		var a: Array = CAPTION_HALO[i] if i < CAPTION_HALO.size() else [1.0, 0.0, 0.0]
		var b: Array = CAPTION_HALO_DAY[i] if i < CAPTION_HALO_DAY.size() else [1.0, 0.0, 0.0]
		out.append([lerpf(float(a[0]), float(b[0]), d), lerpf(float(a[1]), float(b[1]), d), lerpf(float(a[2]), float(b[2]), d)])
	return out


## The near-glyph shadow alpha the stacked layers of a style give (1 - product of (1 - alpha)). Pure.
static func shadow_alpha(name := "") -> float:
	var keep := 1.0
	for layer: Array in layers_of(name):
		keep *= 1.0 - float(layer[1])
	return 1.0 - keep


## The widest shadow reach in px at 1080p. Pure.
static func shadow_px() -> float:
	var m := 0.0
	for layer: Array in edge():
		m = maxf(m, float(layer[0]))
	return m


## How far the day look is at an hour: 1 by day, 0 by night, smoothstep through dawn and dusk. Pure.
static func day_amount(hour: float) -> float:
	var h := fposmod(hour, 24.0)
	if h >= DAWN.x and h < DAWN.y:
		return smoothstep(DAWN.x, DAWN.y, h)
	if h >= DAWN.y and h < DUSK.x:
		return 1.0
	if h >= DUSK.x and h < DUSK.y:
		return 1.0 - smoothstep(DUSK.x, DUSK.y, h)
	return 0.0


## The frosted panel tint at a game hour (rgb plus the panel alpha). Pure.
static func tint(hour: float) -> Color:
	return TINT_NIGHT.lerp(TINT_DAY, day_amount(hour))


## The relative luminance of a colour's rgb (Rec. 709 weights on the stored values). Pure.
static func luminance(c: Color) -> float:
	return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b


static var _silhouette: ShaderMaterial = null


## A canvas material that draws a texture as a flat silhouette of the node's modulate (its alpha shape only), for the
## light rim of a dark icon (ICON_RIM); one shared material.
static func silhouette_material() -> ShaderMaterial:
	if _silhouette == null:
		var sh := Shader.new()
		sh.code = "shader_type canvas_item;\nvarying vec4 tint;\nvoid vertex() { tint = COLOR; }\n" + \
			"void fragment() { COLOR = vec4(tint.rgb, tint.a * texture(TEXTURE, UV).a); }\n"
		_silhouette = ShaderMaterial.new()
		_silhouette.shader = sh
	return _silhouette


## The imported texture of an icon id, or null.
static func icon(id: String) -> Texture2D:
	if not ICONS.has(id):
		return null
	return load(ICON_DIR + id + ".svg") as Texture2D


## The kit for the debug read hud('style'): fonts loaded, icons and their sizes, the tint at an hour.
static func info(hour: float) -> Dictionary:
	var fonts := []
	for role: String in FONTS:
		var f := font(role)
		fonts.append({"role": role, "file": FONTS[role].file, "loaded": f != null,
			"family": f.get_font_name() if f != null else ""})
	var icons := []
	for id: String in ICONS:
		var t := icon(id)
		icons.append({"id": id, "loaded": t != null, "size": [t.get_width(), t.get_height()] if t != null else [0, 0]})
	var c := tint(hour)
	return {"fonts": fonts, "icons": icons, "styles": STYLES.keys(), "hour": hour,
		"tint": {"rgba": [c.r, c.g, c.b, c.a], "luminance": luminance(c), "day": day_amount(hour)},
		"shadow": {"alpha": shadow_alpha(), "px": shadow_px()}}

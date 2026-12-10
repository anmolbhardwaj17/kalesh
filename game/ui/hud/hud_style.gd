## The HUD look kit (P2-1116, owner direction 2026-12-10; the HUD reference doc in harness/design, section "Owner
## direction 2026-12-10"). One shared module every HUD group uses for its type, its frosted panel tint and its icons; the group
## tasks restyle their own groups with it. Nothing here owns a node: everything is static.
##   Fonts (game/ui/fonts, each SIL OFL 1.1 with its OFL_<family>.txt and a game/data/credits.json row):
##     caption   Figtree, a clean plain sans (captions, readouts)
##     prompt    Oswald, a condensed bold sans set in capitals (prompts, labels)
##     numerals  Russo One, heavy squared numerals (ammo, money)
##   Text styles (STYLES): white #F5F5F2 with a tight dark edge and a soft dark spread made of stacked shadow layers
##     (about 65 percent black at the glyph, fading out over 8 px at 1080p), never a panel behind text.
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
const TEXT_DIM := Color("#B9B9B5")
const CHIP_RED := Color("#8F1D22")
const OBJECTIVE := Color("#FFB224")
## The text edge and shadow at 1080p: stacked layers of [grow px, alpha, offset down px]. A tight dark edge round the
## glyph (2 px, 45 percent, centred) over a soft spread (5 and 8 px, 2 px down): together about 65 percent black at
## the glyph edge, about 18 percent at 8 px (reader 2026-12-10: the reference has a stronger dark edge).
const SHADOW_LAYERS := [[8.0, 0.18, 2.0], [5.0, 0.22, 2.0], [2.0, 0.45, 0.0]]
## The caption's own stronger soft halo (P2-1117, reader 2026-12-10: the reference caption keeps a dark halo that holds
## it on sunlit road): a wide soft spread (10 and 6 px) over a tight dark edge (3 px) and a 1 px crisp rim, about 83
## percent black at the glyph edge. Only styles with "halo": "caption" use it; the prompt and the rest keep SHADOW_LAYERS.
const CAPTION_HALO := [[10.0, 0.26, 2.0], [6.0, 0.30, 1.0], [3.0, 0.45, 0.0], [1.0, 0.40, 0.0]]
## The same halo by day (P2-1125, reader 2026-12-11: the goal banner and the caption read hollow over bright sky,
## asphalt and a yellow kerb by day; night was fine): the same four layers, darker and a little wider, about 94 percent
## black at the glyph edge. The halo eases from CAPTION_HALO by night to this by day with day_amount (halo_at()).
const CAPTION_HALO_DAY := [[12.0, 0.36, 2.0], [7.0, 0.42, 1.0], [3.0, 0.58, 0.0], [1.0, 0.52, 0.0]]
## How far the day look is now (day_amount of the DayClock hour), set by the Hud each frame; text styled with the
## caption halo takes its day strength from it. 0 (the night halo) until the Hud sets it, as in the tests.
static var day_now := 0.0
## Text styles at 1080p: font role, OpenType weight, size px, capitals, letter spacing px, colour.
const STYLES := {
	"caption": {"font": "caption", "weight": 500, "px": 23, "upper": false, "spacing": 0, "colour": "text", "halo": "caption"},
	"prompt": {"font": "prompt", "weight": 700, "px": 18, "upper": true, "spacing": 1, "colour": "text"},
	"label": {"font": "prompt", "weight": 500, "px": 19, "upper": true, "spacing": 1, "colour": "text"},
	"readout": {"font": "caption", "weight": 600, "px": 21, "upper": false, "spacing": 0, "colour": "text"},
	"numerals": {"font": "numerals", "weight": 0, "px": 46, "upper": false, "spacing": 2, "colour": "text"},
	"numerals_dim": {"font": "numerals", "weight": 0, "px": 46, "upper": false, "spacing": 2, "colour": "dim"},
	# P2-1124, the other text groups: white capitals over a group (tracker and banner titles, the vitals, units; dim grey
	# read muddy on bright sky), the tracker goal at about the caption's size, the goal banner, the numerals of the timer,
	# money and speed, the hint words and their Hindi word (white since the reader: dim grey was unreadable by day). Text
	# over the sky and lamp posts (tracker, timer, banner, hints) takes the caption halo (reader 2026-12-11).
	"title": {"font": "prompt", "weight": 500, "px": 19, "upper": true, "spacing": 1, "colour": "text", "halo": "caption"},
	"goal": {"font": "caption", "weight": 600, "px": 24, "upper": false, "spacing": 0, "colour": "text", "halo": "caption"},
	"banner": {"font": "caption", "weight": 600, "px": 32, "upper": false, "spacing": 0, "colour": "text", "halo": "caption"},
	"timer": {"font": "numerals", "weight": 0, "px": 30, "upper": false, "spacing": 1, "colour": "text", "halo": "caption"},
	"money": {"font": "numerals", "weight": 0, "px": 30, "upper": false, "spacing": 1, "colour": "text"},
	"speed": {"font": "numerals", "weight": 0, "px": 44, "upper": false, "spacing": 1, "colour": "text"},
	"hint": {"font": "caption", "weight": 600, "px": 19, "upper": false, "spacing": 0, "colour": "text", "halo": "caption"},
	"hint_dim": {"font": "caption", "weight": 500, "px": 17, "upper": false, "spacing": 0, "colour": "text", "halo": "caption"},
}
## Every icon id (a file ICON_DIR/<id>.svg).
const ICONS := [
	"star_filled", "star_dim", "chip_witnesses", "chip_clothes", "chip_face", "chip_vehicle", "key_ring", "pad_south",
	"pad_east", "pad_west", "pad_north", "player_arrow", "north_disc", "waypoint_dot", "objective_dot", "weapon_pistol",
	"weapon_lathi", "giver_talk", "custom_flag",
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
	for layer: Array in layers_of(name):
		ls.add_stacked_shadow()
		var i := ls.stacked_shadow_count - 1
		ls.set_stacked_shadow_outline_size(i, maxi(1, int(round(float(layer[0]) * k))))
		ls.set_stacked_shadow_color(i, Color(0, 0, 0, float(layer[1])))
		ls.set_stacked_shadow_offset(i, Vector2(0.0, float(layer[2])) * k)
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


## The stacked shadow layers of a style: the caption halo for "halo": "caption", else SHADOW_LAYERS. Pure.
static func layers_of(name: String) -> Array:
	return halo_at(day_now) if str(style(name).get("halo", "")) == "caption" else SHADOW_LAYERS


## The caption halo at a day amount: CAPTION_HALO at 0 (night), CAPTION_HALO_DAY at 1 (day), each layer's grow, alpha
## and offset eased between them. Pure.
static func halo_at(day: float) -> Array:
	var d := clampf(day, 0.0, 1.0)
	if d <= 0.0:
		return CAPTION_HALO
	var out := []
	for i in CAPTION_HALO.size():
		var a: Array = CAPTION_HALO[i]
		var b: Array = CAPTION_HALO_DAY[i]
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
	for layer: Array in SHADOW_LAYERS:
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

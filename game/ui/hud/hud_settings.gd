## The HUD settings (P2-1148; HUD.md "Settings", GAMEPLAY_TRACK.md 5.2, the HUD reference doc section 6): what the HUD
## page of the pause menu (settings_page.gd) shows and changes, kept in the profile's settings file (save.gd
## set_settings("hud", ...)) so the choices hold after a relaunch. Pure: no node; apply(h) hands the choices to the
## autoload Hud's parts.
##   groups      one row per HUD group with Off, Dynamic or On (hud_motion.gd resolve()): the minimap and the compass
##               through their own visibility settings, the hint stack through its Bottom Right Prompts setting, the
##               captions through the motion group "subtitles", the wanted and weapon corner sets both groups
##   navigation  both (the minimap route line and the road chevrons), line (the minimap line only) or chevrons (the road
##               chevrons only; the minimap keeps its target dot and distance)
##   subtitles   the caption size in three steps (SUB_K: normal 1.0, large 1.3, larger 1.6 times the kit's caption)
##   reduced     reduced motion: every HUD group snaps in place (no slide; hud_motion.gd offset() is 0) and fades only
## Defaults come from game/data/hud.json (the groups' modes, minimap and compass visibility, motion.reduced,
## navigation, subtitles.size). A bad stored value keeps the default and is named in errors.
extends RefCounted

const MODES: Array[String] = ["off", "dynamic", "on"]
## The group rows in page order: [id, word key in ui.csv, the motion groups it rules].
const GROUPS := [
	["minimap", "hud_set_minimap", ["minimap"]],
	["compass", "hud_set_compass", ["compass"]],
	["vitals", "hud_set_vitals", ["vitals"]],
	["money", "hud_set_money", ["money"]],
	["speed", "hud_set_speed", ["speed"]],
	["hints", "hud_set_hints", ["hints"]],
	["prompts", "hud_set_prompts", ["prompts"]],
	["captions", "hud_set_captions", ["subtitles"]],
	["wanted", "hud_set_wanted", ["wanted", "weapon"]],
]
const NAV: Array[String] = ["both", "line", "chevrons"]
const SUB_SIZES: Array[String] = ["normal", "large", "larger"]
const SUB_K := {"normal": 1.0, "large": 1.3, "larger": 1.6}
## The word keys of each choice (ui.csv).
const WORDS := {
	"off": "hud_set_off", "dynamic": "hud_set_dynamic", "on": "hud_set_on",
	"both": "hud_set_nav_both", "line": "hud_set_nav_line", "chevrons": "hud_set_nav_chevrons",
	"normal": "hud_set_sub_normal", "large": "hud_set_sub_large", "larger": "hud_set_sub_larger",
}

var groups: Dictionary = {}
var nav := "both"
var subtitle_size := "normal"
var reduced := false
## Changes made through set_row() since boot, and where the last values came from (defaults or saved).
var changes := 0
var source := "defaults"


func _init() -> void:
	for g: Array in GROUPS:
		groups[g[0]] = "dynamic"


## The defaults of game/data/hud.json.
func load_defaults(cfg: Dictionary) -> void:
	var gs: Dictionary = cfg.get("groups", {}) if cfg.get("groups") is Dictionary else {}
	for g: Array in GROUPS:
		var via: String = (g[2] as Array)[0]
		var m := str((gs.get(via, {}) as Dictionary).get("mode", "dynamic")) if gs.get(via) is Dictionary else "dynamic"
		if g[0] in ["minimap", "compass"] and cfg.get(g[0]) is Dictionary:
			m = str((cfg[g[0]] as Dictionary).get("visibility", m))
		groups[g[0]] = m if m in MODES else "dynamic"
	var n := str(cfg.get("navigation", "both"))
	nav = n if n in NAV else "both"
	var sub: Dictionary = cfg.get("subtitles", {}) if cfg.get("subtitles") is Dictionary else {}
	var sz := str(sub.get("size", "normal"))
	subtitle_size = sz if sz in SUB_SIZES else "normal"
	var mo: Dictionary = cfg.get("motion", {}) if cfg.get("motion") is Dictionary else {}
	reduced = bool(mo.get("reduced", false))
	source = "defaults"


## Takes stored values over the current ones; answers the errors (a bad value keeps the current one).
func from_dict(d: Dictionary) -> Array[String]:
	var errs: Array[String] = []
	var gs: Variant = d.get("groups", {})
	if gs is Dictionary:
		for id: String in gs:
			if not groups.has(id):
				errs.append("groups.%s is not a HUD settings row" % id)
			elif not str(gs[id]) in MODES:
				errs.append("groups.%s must be off, dynamic or on (got %s)" % [id, gs[id]])
			else:
				groups[id] = str(gs[id])
	if d.has("navigation"):
		if str(d.navigation) in NAV:
			nav = str(d.navigation)
		else:
			errs.append("navigation must be one of %s (got %s)" % [NAV, d.navigation])
	if d.has("subtitleSize"):
		if str(d.subtitleSize) in SUB_SIZES:
			subtitle_size = str(d.subtitleSize)
		else:
			errs.append("subtitleSize must be one of %s (got %s)" % [SUB_SIZES, d.subtitleSize])
	if d.has("reducedMotion"):
		reduced = bool(d.reducedMotion)
	source = "saved"
	return errs


func to_dict() -> Dictionary:
	return {"groups": groups.duplicate(), "navigation": nav, "subtitleSize": subtitle_size, "reducedMotion": reduced}


## The page's rows in order: the groups, then navigation, subtitle size and reduced motion.
## [{id, word, choices: [value...], value}].
func rows() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for g: Array in GROUPS:
		out.append({"id": g[0], "word": g[1], "choices": MODES, "value": groups[g[0]]})
	out.append({"id": "navigation", "word": "hud_set_navigation", "choices": NAV, "value": nav})
	out.append({"id": "subtitleSize", "word": "hud_set_sub_size", "choices": SUB_SIZES, "value": subtitle_size})
	out.append({"id": "reducedMotion", "word": "hud_set_reduced", "choices": ["off", "on"], "value": "on" if reduced else "off"})
	return out


## Sets row `id` to `value` (one of its choices). True when it changed.
func set_row(id: String, value: String) -> bool:
	var before := to_dict()
	if groups.has(id):
		if not value in MODES:
			return false
		groups[id] = value
	elif id == "navigation" and value in NAV:
		nav = value
	elif id == "subtitleSize" and value in SUB_SIZES:
		subtitle_size = value
	elif id == "reducedMotion" and value in ["off", "on"]:
		reduced = value == "on"
	else:
		return false
	var changed := to_dict() != before
	if changed:
		changes += 1
	return changed


## Steps row index i by dir (-1 or 1) through its choices, clamped at the ends. True when it changed.
func step_row(i: int, dir: int) -> bool:
	var rs := rows()
	if i < 0 or i >= rs.size():
		return false
	var r: Dictionary = rs[i]
	var c: Array = r.choices
	var at := clampi(c.find(r.value) + dir, 0, c.size() - 1)
	return set_row(str(r.id), str(c[at]))


## The caption size factor.
func subtitle_k() -> float:
	return float(SUB_K.get(subtitle_size, 1.0))


## The navigation parts drawn: the minimap route line and the road chevrons.
static func nav_parts(n: String) -> Dictionary:
	return {"line": n != "chevrons", "chevrons": n != "line"}


## Hands the choices to the autoload Hud `h` (hud.gd): the minimap and compass visibility, the hint stack's Bottom
## Right Prompts, every other group's motion mode, reduced motion on both motion modules, the minimap route line.
## The road chevrons (gps.gd) and the caption size (subtitles.gd) read the Hud's settings themselves.
func apply(h: Object) -> void:
	for g: Array in GROUPS:
		var m: String = groups[g[0]]
		match str(g[0]):
			"minimap":
				h.minimap.model.set_visibility(m)
			"compass":
				h.compass.model.set_visibility(m)
			"hints":
				h.hints.model.set_bottom_right(m)
			_:
				for n: String in g[2]:
					var grp: Variant = h.motion.group(n)
					if grp != null:
						grp.mode = m
	h.motion.reduced = reduced
	h.hints.motion.reduced = reduced
	h.minimap.show_route = bool(nav_parts(nav).line)


func info() -> Dictionary:
	var d := to_dict()
	d["source"] = source
	d["changes"] = changes
	d["subtitleK"] = subtitle_k()
	d["parts"] = nav_parts(nav)
	return d


## What the Hud `h` runs with now (hud('settings').applied): each row's mode as its part reads it, reduced motion on
## both motion modules, the minimap route line and the road chevrons.
static func applied(h: Object) -> Dictionary:
	var modes := {}
	for g: Array in GROUPS:
		match str(g[0]):
			"minimap":
				modes["minimap"] = str(h.minimap.model.visibility)
			"compass":
				modes["compass"] = str(h.compass.model.visibility)
			"hints":
				modes["hints"] = str(h.hints.model.bottom_right)
			_:
				var m := []
				for n: String in g[2]:
					var grp: Variant = h.motion.group(n)
					m.append(str(grp.mode) if grp != null else "")
				modes[g[0]] = m[0] if m.size() == 1 or m.count(m[0]) == m.size() else "/".join(m)
	var world: Node = h.get_tree().get_first_node_in_group("world_stream")
	var gps: Variant = world.get("gps") if world != null and "gps" in world else null
	return {"modes": modes, "reduced": bool(h.motion.reduced) and bool(h.hints.motion.reduced),
		"routeLine": bool(h.minimap.show_route), "chevrons": gps.chevrons_on() if gps is Node and is_instance_valid(gps) else bool(nav_parts(str(h.settings.nav)).chevrons)}

## The material library (P2-083, STYLE_BIBLE.md "Hard rule: every surface is a material"): the one place a kit, a prop,
## a road or a tile surface gets its material from, and the one place the audit asks what a material is.
## The registry is game/data/materials.json: an id per material with its class, the shader family that draws it and
## the layers it carries (albedo detail, depth, roughness, wear and dirt). Three ways in:
##   Lib.surface(id, opts)   a material of the general library shader (lib_surface.gdshader: concrete, pavers, stone,
##                           plaster, painted and bare metal, earth, water, wood, plastic), shared per id and options.
##                           For props and kits: `Lib.surface("metal_painted")` tints by vertex colour;
##                           opts {tone: Color (sRGB, as drawn), tone2, wear, contact, piece: Vector2, cull: false, age: [scale, splash m, runs, grime],
##                           marks: [kick band m, salt line m, hand band m, tyre rub m], carve: [star centre m, half size, line, depth],
##                           image: [owner image asset id, metres a repeat, strength] (P2-371: its pattern over the tint)}.
##   Lib.tile(name, cover)   the id of a bake tile material (road, footpath, wall, ...): the look gives the tile
##                           stand-in that material (stylised_b.gd material_for).
##   Lib.tag(material, id)   marks a material some other shader family made (roads, facades, tunnels) with its id;
##                           most are found without a tag from their shader file (`shaders` in the registry).
## And one way out: Lib.describe(material) -> {id, family, class, detail, depth, rough, wear, exempt, debt} or
## {id: ""} for a material the library does not know (the audit fails those: game/debug/material_probe.gd).
## Static and main thread only (materials are made at setup, never on the worker threads).
extends RefCounted

const FILE := "res://data/materials.json"
const SURFACE := preload("res://render/materials/lib_surface.gdshader")
const AssetImages := preload("res://core/asset_images.gd")
const SurfaceSets := preload("res://render/materials/surface_sets.gd")
## The side (px) an owner's surface image is held at (`image`): a 2048 px slab seen at 3 m needs no more than its mip 1.
const IMAGE_PX := 1024
## (P2-655) the most fittings one flood material reads (lib_surface.gdshader flood_lamp[64]).
const FLOOD_LAMPS_MAX := 64
const NOISE := "res://world/kits/textures/kit_noise.png"
## Metadata on a material: its library id.
const META := "lib_id"
const META_OPTS := "lib_opts"
## The wear masks an entry may name, and the depth and detail kinds.
const WEAR := ["contact", "edge", "streak", "dust", "stain", "variation", "blend"]
const DEPTH := ["bump", "normal", "parallax", "geometry", "none"]
const DETAIL := ["procedural", "image", "both"]
## Classes whose seams must carry a contact layer (a wall on the ground, a floor at a wall or a kerb).
const NEEDS_CONTACT := ["wall", "stone", "concrete", "paving", "kerb", "facade", "ground"]

static var _data := {}
static var _cache := {}
static var _tile := {}
static var _tile_cover := {}
static var _cover: Texture2D = null
static var _cover_rect := Vector4(0, 0, 1, 1)
static var _detail := 1.0


## The registry (read once).
static func data() -> Dictionary:
	if _data.is_empty():
		var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(FILE))
		if not (j is Dictionary):
			push_warning("material library: %s does not parse" % FILE)
			return {}
		_data = j
		var mats: Dictionary = _data.get("materials", {})
		for id: String in mats:
			for name: String in (mats[id] as Dictionary).get("tile", []):
				# the first entry that names a tile material is its default
				if not _tile.has(name):
					_tile[name] = id
			for name: String in (mats[id] as Dictionary).get("tile_cover", []):
				_tile_cover[name] = id
	return _data


static func ids() -> PackedStringArray:
	return PackedStringArray((data().get("materials", {}) as Dictionary).keys())


static func has(id: String) -> bool:
	return (data().get("materials", {}) as Dictionary).has(id)


## The registry entry of an id ({} when unknown).
static func entry(id: String) -> Dictionary:
	return (data().get("materials", {}) as Dictionary).get(id, {})


## The library id of a bake tile material ("" when the registry names none). `cover`: the tile folder has the plots
## cover image, so the open ground and the footways draw with it.
static func tile(name: String, cover := false) -> String:
	data()
	if cover and _tile_cover.has(name):
		return _tile_cover[name]
	return _tile.get(name, "")


## The plots cover image (plot_dress.gd ground_materials): floors of the library read their seams from it (metres to
## the road edge and to the buildings). Set before the first tile draws; null takes it away.
static func set_cover(field: Texture2D, rect: Vector4) -> void:
	_cover = field
	_cover_rect = rect
	for m: ShaderMaterial in _cache.values():
		_apply_cover(m)


## The audit's A/B: 0 draws every library surface as the plain tone it replaced, 1 the material.
static func set_detail(v: float) -> void:
	_detail = v
	for m: ShaderMaterial in _cache.values():
		m.set_shader_parameter("detail", v)


## A material of the general library shader for `id` (an entry with a `surface`), shared by everything that asks for
## the same id and options. Null for an id the registry does not draw with lib_surface.
static func surface(id: String, opts := {}) -> ShaderMaterial:
	var e := entry(id)
	if not e.has("surface"):
		push_warning("material library: no surface entry '%s'" % id)
		return null
	var key := id if opts.is_empty() else "%s|%s" % [id, JSON.stringify(_plain(opts))]
	if _cache.has(key):
		return _cache[key]
	var s: Dictionary = e.surface
	var m := ShaderMaterial.new()
	m.shader = _two_sided() if opts.get("cull", true) == false else SURFACE
	m.resource_name = "lib_%s" % id
	m.set_meta(META, id)
	m.set_shader_parameter("lib_noise", load(NOISE))
	m.set_shader_parameter("kind", int(s.get("kind", 0)))
	# (P2-744) --surfaces=sets: the scanned set of its walls (off: nothing set)
	SurfaceSets.lib_material(m, int(s.get("kind", 0)), Color.html(str(s.get("tone", "#808080"))), id)
	m.set_shader_parameter("tone", _lin(opts.get("tone", Color.html(str(s.get("tone", "#808080"))))))
	m.set_shader_parameter("tone2", _lin(opts.get("tone2", Color.html(str(s.get("tone2", s.get("tone", "#808080")))))))
	m.set_shader_parameter("rough", float(opts.get("rough", s.get("rough", 0.9))))
	m.set_shader_parameter("metal", float(opts.get("metal", s.get("metal", 0.0))))
	m.set_shader_parameter("wear", float(opts.get("wear", s.get("wear", 0.5))))
	m.set_shader_parameter("hairline", float(opts.get("hairline", s.get("hairline", 1.0))))
	var piece: Variant = opts.get("piece", s.get("piece", [0.3, 0.3]))
	m.set_shader_parameter("piece", piece if piece is Vector2 else Vector2(float(piece[0]), float(piece[1])))
	m.set_shader_parameter("joint", float(opts.get("joint", s.get("joint", 0.008))))
	m.set_shader_parameter("contact_mode", int(opts.get("contact", s.get("contact", 0))))
	m.set_shader_parameter("use_color", float(opts.get("use_color", s.get("use_color", 0.0))))
	var cr: Variant = opts.get("courses", s.get("courses", [0.0, 0.0, 0.0, 0.0]))
	m.set_shader_parameter("courses", cr if cr is Vector4 else Vector4(float(cr[0]), float(cr[1]), float(cr[2]), float(cr[3])))
	m.set_shader_parameter("course_yaw", float(opts.get("course_yaw", 0.0)))
	# a street prop's age (lib_surface.gdshader `age`: wear scale, splash height, runs, grime; P2-155 round 2)
	var ag: Variant = opts.get("age", s.get("age", [0.0, 0.0, 0.0, 0.0]))
	m.set_shader_parameter("age", ag if ag is Vector4 else Vector4(float(ag[0]), float(ag[1]), float(ag[2]), float(ag[3])))
	# its marks and a carved star (`marks`: kick band, salt line, hand band, tyre rub; `carve`: P2-155 round 3)
	# (`render`: painted render up close, P2-298; `weather`: a monument's stone weathered by cause, P2-316; `lime`: a
	# limewashed wall's brush, damp and flaking at the foot, P2-314)
	# (`stains`: a lamp mast's runs from its collar, rust at its foot and the birds' droppings, P2-430 round 2)
	# (`rubble`: pitched rubble under a lime wash on a sloped revetment, P2-440 round 2)
	for u: String in ["marks", "carve", "render", "weather", "lime", "stains", "rubble"]:
		var v: Variant = opts.get(u, s.get(u, [0.0, 0.0, 0.0, 0.0]))
		m.set_shader_parameter(u, v if v is Vector4 else Vector4(float(v[0]), float(v[1]), float(v[2]), float(v[3])))
	# a floodlit wall's wash at night (`flood`: strength, foot and top of the lit face in the mesh's height; P2-164)
	var fl: Variant = opts.get("flood", [0.0, 0.0, 0.0])
	m.set_shader_parameter("flood", fl if fl is Vector3 else Vector3(float(fl[0]), float(fl[1]), float(fl[2])))
	# (P2-441) the wash on the faces that look away from the mesh's origin only (`flood` [3]: 1), and (P2-430) a niche lit by
	# a lamp inside it at night (`lamplit`: strength)
	m.set_shader_parameter("flood_out", float(fl[3]) if fl is Array and (fl as Array).size() > 3 else 0.0)
	m.set_shader_parameter("lamplit", float(opts.get("lamplit", 0.0)))
	# (P2-655) the wash from the part's own fittings (`flood_lamps`: [[x, y, z, strength, ax, ay, az, cos edge]] in the
	# mesh's frame, flood_light.gd lamps_for); none: the even wash
	var fls: Array = opts.get("flood_lamps", [])
	m.set_shader_parameter("flood_n", mini(fls.size(), FLOOD_LAMPS_MAX))
	if not fls.is_empty():
		var lp := PackedVector4Array()
		var la := PackedVector4Array()
		for i in FLOOD_LAMPS_MAX:
			var f: Array = fls[i] if i < fls.size() else [0, 0, 0, 0, 0, 1, 0, 1]
			lp.append(Vector4(float(f[0]), float(f[1]), float(f[2]), float(f[3])))
			la.append(Vector4(float(f[4]), float(f[5]), float(f[6]), float(f[7])))
		m.set_shader_parameter("flood_lamp", lp)
		m.set_shader_parameter("flood_aim", la)
		# (P2-661) the lamps' shadow map (flood_light.gd shadow_map): the piers between a lamp and the stone hold it back
		var sm: Variant = opts.get("flood_shadow")
		m.set_shader_parameter("flood_shadow_on", 1.0 if sm is Texture2D else 0.0)
		if sm is Texture2D:
			m.set_shader_parameter("flood_shadow", sm)
	# the day's bounce off the sunlit ground in front of a monument's face (`bounce`, P2-422)
	m.set_shader_parameter("bounce", float(opts.get("bounce", 0.0)))
	# (P2-428) the dust on a monument's stone at walking range (`near_dust`) and its night wash's colour (`flood_tint`)
	m.set_shader_parameter("near_dust", float(opts.get("near_dust", 0.0)))
	var ft: Variant = opts.get("flood_tint", Color(1.0, 0.78, 0.56))
	m.set_shader_parameter("flood_tint", Vector3(ft.r, ft.g, ft.b) if ft is Color else Vector3(float(ft[0]), float(ft[1]), float(ft[2])))
	# (P2-371 round 2) an owner's surface image by asset id (`image`: [id, metres a repeat, strength]; lib_surface
	# `img_on`): the image over its own mean, laid over the tint. Not delivered yet: the procedural surface alone.
	var im: Variant = opts.get("image")
	if im is Array and (im as Array).size() >= 3:
		var tex := AssetImages.texture(str(im[0]), IMAGE_PX)
		if tex != null:
			m.set_shader_parameter("img_tex", tex)
			m.set_shader_parameter("img_on", Vector4(float(im[2]), maxf(0.1, float(im[1])), 0.0, 0.0))
	m.set_shader_parameter("detail", _detail)
	_apply_cover(m)
	_cache[key] = m
	return m


## Marks a material with its library id (for a material whose shader file alone does not say which entry it is).
static func tag(m: Material, id: String, opts := {}) -> Material:
	if m != null:
		m.set_meta(META, id)
		if not opts.is_empty():
			m.set_meta(META_OPTS, opts)
	return m


## The options a stand-in was tagged with (`tag`): what the look hands to `surface` with its id.
static func opts_of(m: Material) -> Dictionary:
	return m.get_meta(META_OPTS, {}) if m != null else {}


## The stand-in kit's vertex colour materials (game/scenes/standin/kit.gd materials(): satin, metal, paint) of a system
## that builds static world pieces from them (infrastructure kits, landmark parts): tagged so the look draws them as
## library surfaces tinted by the vertex colour instead of flat colours. Not for anything that moves (the patterns
## are fixed in the world).
const KIT_KEYS := {"metal": "kit_metal", "paint": "kit_paint", "satin": "kit_satin"}
## The infrastructure kits (P2-083 step 2): their concrete, brick and painted masonry by the vertex colour
## (`kit_structure`), the rail ballast, and the fittings as above. infra.gd makes a copy per group with its wear.
const INFRA_KEYS := {"matte": "kit_structure", "road": "kit_ballast", "metal": "kit_metal", "paint": "kit_paint", "satin": "kit_satin"}
## The landmark kit (P2-083 step 2): dressed stone in courses tinted by the vertex colour; a whitewashed landmark
## (LANDMARK_PLASTER recipes) is lime plaster.
const LANDMARK_KEYS := {"matte": "kit_stone", "metal": "kit_metal", "paint": "kit_paint", "satin": "kit_satin", "glass": "kit_glass"}
const LANDMARK_PLASTER := {"cp_circle": "kit_limewash"}
## A landmark whose stone is coursed ashlar (P2-083 fix round, India Gate): the shader draws the courses from the
## mesh's own frame (`courses`: course height, block length, joint, height of the first bed joint, in metres), one
## grid over every face of the recipe (piers, vault, panels, attic and the red plinth at its step height), filtered by
## the pixel's footprint so the lines are soft up close and their mean far off. The recipe draws no joints of its own
## (two grids never lined up: a double grid at 1 m, P2-083 step 2), and the shader's own stone pieces are off. India
## Gate: 0.95 m courses of blocks 1.9 m long (area sheet, board photos C11 to C20), kept clean (wear 0.15).
## The Red Fort (P2-311 round 2, the critic: "one saturated orange, no soot, damp, lime or stains"; dotted joints at
## 2 m and fine stripes on the bastions): its red sandstone in 0.5 m courses of 1.4 m blocks (the shader's red courses),
## worn as the old city wears (wear 0.85: chipped arrises and dirty joints), runs from the merlons and string courses
## down the faces (`age` z) and the city's grime film in patches, heavier low down and in the damp of the moat (`age` w).
## Its trims and lodges keep LANDMARK_LODGE's plain dressed stone.
## P2-316 (the critic: "still one saturated terracotta at 2 to 30 m", "a hard-edged band, no soot, lime or stains"):
## its second tone a neutral grey a shade cool (the rosy one warmed every block a little more), and its weathering by
## cause on the faces the recipe gives a foot and a top (lib_surface `weather`: rising damp to about 2 m with a ragged,
## feathered top and a salt line, runs of soot and lime from the merlons' gaps, water stains). The recipe draws no
## dark foot band of its own any more.
## Round 2 (the verifier: "a pale hazy smear", soot faint): the damp's top a tide mark with a frayed salt crust over it,
## a neutral, matte soot film a few metres under the merlons with streaks hanging past the string course, lime runs as
## a shade of the stone, and the dust film as a shade of the stone too (`weather` w); the library's own film (`age` w)
## is off for it, as its fixed buff turned the dark stone olive.
const LANDMARK_STONE_OPTS := {"india_gate": {"courses": [0.95, 1.9, 0.014, 1.5], "wear": 0.15},
	"red_fort": {"courses": [0.5, 1.4, 0.018, 0.0], "wear": 0.85, "age": [1.0, 0.0, 0.9, 0.0], "tone2": Color("#dad5d0"),
		"weather": [1.8, 0.9, 0.9, 0.85], "bounce": 1.6, "near_dust": 0.75, "flood_tint": [1.0, 0.86, 0.72]},
	# (P2-371 round 2, the orchestrator: "a long flat beige brick wall, like a fort wall, not the white marble face"):
	# Gurdwara Sis Ganj Sahib's front in white marble slabs 0.6 m by 1.2 m with hairline joints, the owner's marble image
	# (tex_marble_white_gurudwara) laid over the tint, kept clean (a temple's marble is washed: faint runs, a light film
	# low down), the street's bounce on its north face in the afternoon shade
	"gurudwara": {"courses": [0.6, 1.2, 0.003, 0.0], "wear": 0.2, "age": [1.0, 0.0, 0.3, 0.12], "tone2": Color("#f1eee8"),
		"image": ["tex_marble_white_gurudwara", 1.7, 0.85], "bounce": 1.2}}
## More surfaces of a recipe's set by key (P2-371 round 2): [library id, options]. The gurudwara's fountain chowk and
## the gateway's piers in red sandstone, dressed (the owner's tex_sandstone_red_dressed over the tint, 0.45 m courses).
const LANDMARK_EXTRA := {"gurudwara": {"sandstone": ["kit_stone", {"courses": [0.45, 0.9, 0.006, 0.0], "wear": 0.5,
	"age": [1.0, 0.0, 0.5, 0.3], "image": ["tex_sandstone_red_dressed", 1.8, 0.9]}]}}
## A landmark whose walls are painted render, with its own wear (P2-298): [library id, surface options]. The Jain Lal
## Mandir (blueprint golden M6, Street View 02: red-painted walls on a red plinth; its kit_stone blocks read as a flat
## repeated block texture at 2 m): painted plaster, worn (patches of newer paint, chips), grime at its foot (contact by
## the mesh's own height: the recipe's frame stands on the ground; the splash band's drips read as flames), runs from its ledges
## and the city's grime film low down (lib_surface `age`), salt bloom on the plinth up to about 0.45 m where the washed
## Chowk paving wicks water up (`marks` y).
## Round 2 (the critic: "the same soft blotch on every wall", soot and damp faint at 2.5 m): every 3.4 m bay its own
## coat (`render`: tone 16 percent, a hue shift), pores and pits in the render, the coat faded chalky from about 4 m to
## the parapet where the sun has it; longer, darker runs and a heavier grime film.
## P2-314 (the audit: its north face in the afternoon shade, seen along the Chowk, read 0.006 to 0.011 near detail
## against 0.0105): the lime's brush and chalky cloud at every scale the screen draws, damp up to about 0.9 m on the
## plinth with a tide mark, and the red coat flaked off in patches low on the plinth (`lime`).
const LANDMARK_SURFACE := {"jain_temple": ["kit_limewash", {"wear": 0.65, "contact": 1, "age": [1.0, 0.0, 0.85, 0.6], "marks": [0.0, 0.45, 0.0, 0.0], "render": [3.4, 0.16, 1.0, 9.0], "lime": [0.3, 0.9, 0.55, 0.0]}],
	# (P2-624) the Sunehri Masjid beside Sis Ganj Sahib: painted render over the shops, worn like the Chowk's fronts
	"sunehri_masjid": ["kit_limewash", {"wear": 0.55, "contact": 1, "age": [1.0, 0.0, 0.8, 0.55], "render": [3.2, 0.12, 1.0, 9.0]}]}
## The Lal Qila metro lodge (P2-298 round 2, the critic: "flat saturated orange blocks, almost no wear; toy-like at
## 1.5 m"): the fort's coursed sandstone (kit_stone), worn harder than the fort far off: more block tone, cracks and
## chipped arrises (wear), runs from the chhajja and the merlons (`age` z) and the city's grime film low down (`age` w).
const LANDMARK_LODGE := {"wear": 0.85, "age": [1.0, 0.0, 0.8, 0.65]}
## The buildings inside the Red Fort (P2-364, red_fort_interior.gd), beside its stone (LANDMARK_STONE_OPTS red_fort):
## the barracks' and workshops' lime wash, worn as the old city wears it (coats per 3 m bay, chalky up high, damp and
## grime at the foot, runs under the bands; photos lm_fort_barrack 2014 to 2019), and the palaces' white marble in
## large slabs, kept cleaner (lm_fort_marble_palace 2019 to 2025: a buff film low down, faint runs).
## Round 1 (the builder's shots): the lime's flaking (`lime`) drew dark squiggles over every wall and was dropped; the
## marble's film read buff at 2 m and was halved. The barracks' grey stone (FORT_RUBBLE) in small courses: the fort's
## 1.4 m blocks read as a sandstone wall at 2 m, the photos show coursed rubble a third that size.
## Round 2 (the critic: "crack lines drawn like snake marks", "stains are soft blobs"): the lime's wear 0.6 to 0.3, which
## halves its patches, and its hairline cracks a fifth as strong (`hairline`).
## (P2-428) The Chhatta Chowk's lime lit at night by the bay lamps and shop tubes under its vault, times its albedo.
## (P2-742) Halved: the bay lanterns and shop tubes are real lights now (fort_chhatta_chowk.gd `lamps`); this is the
## glow the vault and the walls above their beams keep.
const FORT_BAZAAR_LAMPLIT := 0.12
const FORT_LIME := {"wear": 0.3, "hairline": 0.2, "contact": 1, "age": [1.0, 0.0, 0.7, 0.35], "render": [3.0, 0.1, 1.0, 9.0]}
const FORT_MARBLE := {"courses": [0.6, 1.2, 0.004, 0.0], "wear": 0.25, "age": [1.0, 0.0, 0.4, 0.15], "tone2": Color("#e0dfd8")}
const FORT_RUBBLE := {"courses": [0.3, 0.55, 0.01, 0.0], "wear": 0.8, "age": [1.0, 0.0, 0.8, 0.5], "tone2": Color("#9a9894")}
## The red washed rubble of the moat's revetment and coping (P2-440; area board C6 and C7 2025-02-15: pitched rubble
## stones under a red lime wash, the joints darker, worn and damp at the foot): the library's dressed stone in small
## pieces, tinted by the vertex colour (red_fort_moat.gd WASH). A limewash render first drew a flat salmon slab at 2 m.
## Round 2 (the critic: "bright orange even tiles on a bevelled grid"; photos C6, C7: "darker red washed rubble,
## irregular joints, damp, soot and weeds"): the revetment's slope reads as a floor to the library (its normal is over
## 0.7 up), so it drew paving; now pitched rubble (`rubble`: stones a hand to a forearm across with wandering joints, no
## running bond, each its own shade, the joints filled by the wash, the toe damp to about 1.5 m, grass clumps on the toe
## and a tuft here and there up the slope, a soot and grime film in patches, no floor spots), the wash darker
## (red_fort_moat.gd WASH).
const FORT_WASH := {"piece": [0.3, 0.26], "joint": 0.03, "wear": 0.9, "age": [1.0, 0.0, 0.9, 0.3], "tone2": Color("#cbb7ae"), "rubble": [0.55, 1.5, 0.8, 0.65]}



## Adds LANDMARK_EXTRA's surfaces to each recipe's set in `recipe_mats` (a copy of the kit's `kit` set when the recipe has
## none yet), each a copy of the stand-in `matte` tagged with its library id and options (P2-371 round 2).
static func landmark_extra(kit: Dictionary, recipe_mats: Dictionary) -> void:
	for recipe: String in LANDMARK_EXTRA:
		var set: Dictionary = recipe_mats.get(recipe, kit.duplicate())
		for key: String in LANDMARK_EXTRA[recipe]:
			var spec: Array = LANDMARK_EXTRA[recipe][key]
			set[key] = tag((kit["matte"] as Material).duplicate(), str(spec[0]), (spec[1] as Dictionary).duplicate(true))
		recipe_mats[recipe] = set

## The material set of the buildings inside the Red Fort (P2-364): the fort's own set (`fort`) with `plaster`
## (FORT_LIME), `marble` (FORT_MARBLE) and `rubble` (FORT_RUBBLE), each a copy of the stand-in `matte`. The fort's own
## set gets `wash` (FORT_WASH, P2-440: the moat's revetment and coping) here too, so both sets carry it.
static func fort_interior(fort: Dictionary, matte: Material) -> Dictionary:
	fort["wash"] = tag(matte.duplicate(), "kit_stone", FORT_WASH.duplicate(true))
	var out := fort.duplicate()
	out["plaster"] = tag(matte.duplicate(), "kit_limewash", FORT_LIME.duplicate(true))
	out["marble"] = tag(matte.duplicate(), "kit_stone", FORT_MARBLE.duplicate(true))
	out["rubble"] = tag(matte.duplicate(), "kit_stone", FORT_RUBBLE.duplicate(true))
	# (P2-428) the Chhatta Chowk's lime inside its vault: no floods' wash (none stand under the vault), lit at night only
	# by its own lamps and shop tubes (`lamplit`, a warm share of its albedo; the critic: "vault lit sky blue inside a roof")
	var baz := FORT_LIME.duplicate(true)
	baz["lamplit"] = FORT_BAZAAR_LAMPLIT
	out["bazaar"] = tag(matte.duplicate(), "kit_limewash", baz)
	return out
## The painted render of a plinth of the plots (P2-298 round 2, the Lal Qila fence; the critic: "a smooth soft-noise
## render with no joint or pore"): a cut joint every 1.8 m, each panel its own coat, pores and pits, paint flaked to
## the grey cement here and there (wear).
const PLOT_RENDER := {"render": [1.8, 0.12, 1.2, 0.0], "piece": [1.8, 0.0], "joint": 0.012, "wear": 0.85}
## The wood of the landmark kit's doors (P2-298): upright boards 16 cm wide, tinted by the vertex colour, oiled dark and
## worn at the edges, grimed from the foot (contact by the mesh's own height).
const LANDMARK_WOOD := {"tone": Color("#ffffff"), "tone2": Color("#cfc2b0"), "use_color": 1, "piece": [0.16, 2.4], "joint": 0.004, "rough": 0.72, "wear": 0.6, "contact": 1}
## The same for the boundary walls, posts and site props of the plots (plot_dress.gd): their painted masonry too
## (a coloured wall had no texture at all in the stand-in shader), and their iron.
const PLOT_KEYS := {"matte": "kit_masonry", "metal": "kit_metal", "paint": "kit_paint", "satin": "kit_satin", "glass": "kit_glass"}


## The plots' stand-in materials (plot_dress.gd): PLOT_KEYS, `render`, a copy of the masonry with PLOT_RENDER, and the
## Chowk walk's `walk_stone` and `walk_tactile` (tag_walk, P2-310).
static func tag_plots(materials: Dictionary) -> void:
	tag_kit(materials, PLOT_KEYS)
	materials["render"] = tag((materials["matte"] as Material).duplicate(), "kit_masonry", PLOT_RENDER.duplicate())
	tag_walk(materials)


## The Chowk's raised walk (P2-310 round 2, owner photo 10; the critic: "step and strip clean, no grime or edge chips"):
## its red sandstone step in 0.9 m stones, chipped and knocked on the arris, grimed in patches (`walk_stone`), and its
## tactile band of grey granite setts about 10 cm square in dark joints, dusty and grimed (`walk_tactile`, owner photo
## 10). Both tinted by the vertex colour.
const WALK_STONE := {"piece": [0.9, 0.3], "joint": 0.005, "wear": 0.95, "age": [4.0, 0.0, 0.0, 0.85]}
const WALK_TACTILE := {"piece": [0.1, 0.1], "joint": 0.012, "wear": 0.9, "rough": 0.92, "age": [4.0, 0.0, 0.0, 0.9]}


static func tag_walk(materials: Dictionary) -> void:
	if not materials.has("matte"):
		return
	materials["walk_stone"] = tag((materials["matte"] as Material).duplicate(), "kit_stone", WALK_STONE.duplicate(true))
	materials["walk_tactile"] = tag((materials["matte"] as Material).duplicate(), "kit_stone", WALK_TACTILE.duplicate(true))


static func tag_kit(materials: Dictionary, keys := KIT_KEYS) -> void:
	for k: String in keys:
		if materials.has(k):
			tag(materials[k], keys[k])


## The library id of a material, "" when the library does not know it: its tag, else its shader file (and the int
## uniform the registry names), else its resource_name.
static func id_of(m: Material) -> String:
	if m == null:
		return ""
	if m.has_meta(META):
		return str(m.get_meta(META))
	var d := data()
	if m is ShaderMaterial and (m as ShaderMaterial).shader != null:
		var rule: Variant = (d.get("shaders", {}) as Dictionary).get((m as ShaderMaterial).shader.resource_path)
		if rule is String:
			return rule
		if rule is Dictionary and (rule as Dictionary).has("param"):
			var v: Variant = (m as ShaderMaterial).get_shader_parameter(str(rule.param))
			var k := str(int(v)) if v != null else "0"
			return str((rule.ids as Dictionary).get(k, rule.get("other", "")))
		return ""
	return str((d.get("names", {}) as Dictionary).get(m.resource_name, ""))


## What the library knows of a material: {id, family, class, detail, depth, rough, wear: [..], exempt, debt: {..}};
## id "" (and nothing else) for a material it does not know.
static func describe(m: Material) -> Dictionary:
	var id := id_of(m)
	var e := entry(id)
	if id == "" or e.is_empty():
		return {"id": ""}
	return {
		"id": id, "family": str(e.get("family", "")), "class": str(e.get("class", "")), "detail": str(e.get("detail", "")),
		"depth": str(e.get("depth", "none")), "rough": bool(e.get("rough", false)), "wear": e.get("wear", []),
		"exempt": str(e.get("exempt", "")), "debt": e.get("debt", {}),
	}


## What the registry itself gets wrong, as sentences ([] when sound): every entry has a class and a family; an entry
## that is not exempt names its detail, a depth and at least one wear mask (or lists the gap as debt), and a contact
## mask where its class meets the ground; every shader rule points at an entry. Pure; game/tests/test_materials.gd.
static func problems(d: Dictionary) -> PackedStringArray:
	var out := PackedStringArray()
	var mats: Dictionary = d.get("materials", {})
	for id: String in mats:
		var e: Dictionary = mats[id]
		if str(e.get("class", "")) == "" or str(e.get("family", "")) == "":
			out.append("%s: no class or family" % id)
		if e.has("exempt"):
			if str(e.exempt).length() < 12:
				out.append("%s: an exempt entry says why" % id)
			continue
		var debt: Dictionary = e.get("debt", {})
		if not str(e.get("detail", "")) in DETAIL:
			out.append("%s: detail is one of %s" % [id, DETAIL])
		if not str(e.get("depth", "")) in DEPTH:
			out.append("%s: depth is one of %s" % [id, DEPTH])
		elif str(e.depth) == "none" and not debt.has("depth"):
			out.append("%s: no depth layer and no debt entry for it" % id)
		var wear: Array = e.get("wear", [])
		for w: Variant in wear:
			if not str(w) in WEAR:
				out.append("%s: unknown wear mask '%s'" % [id, w])
		if wear.is_empty() and not debt.has("wear"):
			out.append("%s: no wear mask and no debt entry for it" % id)
		if str(e.get("class", "")) in NEEDS_CONTACT and not "contact" in wear and not debt.has("contact"):
			out.append("%s: a %s meets the ground or a wall and has no contact mask" % [id, e.get("class", "")])
		if str(e.get("family", "")) == "lib_surface" and not e.has("surface"):
			out.append("%s: a lib_surface entry needs its surface uniforms" % id)
		# a library surface that says it has a contact mask must know where its seam is (contact_mode), or say when
		# it does not (P2-083 step 2: the claim was on paper for meshes that carry no seam)
		if e.has("surface") and "contact" in wear and int((e.surface as Dictionary).get("contact", 0)) == 0 and not debt.has("contact"):
			out.append("%s: lists a contact mask but its surface has no contact mode and no debt entry for it" % id)
	var shaders: Dictionary = d.get("shaders", {})
	for path: String in shaders:
		var rule: Variant = shaders[path]
		var named := []
		if rule is String:
			named = [rule]
		elif rule is Dictionary and (rule as Dictionary).has("ids"):
			named = (rule.ids as Dictionary).values()
			if rule.has("other"):
				named.append(rule.other)
		for id: Variant in named:
			if not mats.has(str(id)):
				out.append("%s: names '%s', which is no entry" % [path, id])
	for name: String in (d.get("names", {}) as Dictionary):
		if not mats.has(str(d.names[name])):
			out.append("names.%s: '%s' is no entry" % [name, d.names[name]])
	return out


## Forgets the made materials (tests).
static func reset() -> void:
	_cache.clear()
	_cover = null
	_detail = 1.0
	_two = null


static func _apply_cover(m: ShaderMaterial) -> void:
	if int(m.get_shader_parameter("contact_mode")) != 3 and not m.has_meta("lib_wants_cover"):
		return
	m.set_meta("lib_wants_cover", true)
	if _cover == null:
		# no cover image in this tile folder: the floor has no seam data
		m.set_shader_parameter("contact_mode", 0)
		return
	m.set_shader_parameter("contact_mode", 3)
	m.set_shader_parameter("cover_field", _cover)
	m.set_shader_parameter("cover_rect", _cover_rect)


static func _lin(c: Variant) -> Vector3:
	var col: Color = c if c is Color else Color.html(str(c))
	var l := col.srgb_to_linear()
	return Vector3(l.r, l.g, l.b)


## Options as plain JSON values, so a cache key is stable.
static func _plain(opts: Dictionary) -> Dictionary:
	var out := {}
	var keys := opts.keys()
	keys.sort()
	for k: Variant in keys:
		var v: Variant = opts[k]
		out[str(k)] = (v as Color).to_html() if v is Color else (str(v) if v is Vector2 else v)
	return out


static var _two: Shader = null


## The library shader drawn on both faces (thin sheets: boards, fins).
static func _two_sided() -> Shader:
	if _two == null:
		_two = Shader.new()
		_two.code = SURFACE.code.replace("cull_back", "cull_disabled")
	return _two


static var _variants := {}


## The library shader with a street prop layer on (P2-264, lib_bake.gdshaderinc): "LIB_BAKE" (a kind's high-detail
## build baked onto its game mesh) or "LIB_CUT" (a pierced stone panel). One shader each; the rest of the world keeps
## the plain one, so it pays for neither.
static func variant(define: String) -> Shader:
	if not _variants.has(define):
		var sh := Shader.new()
		sh.code = SURFACE.code.replace("shader_type spatial;\n", "shader_type spatial;\n#define %s\n#define LIB_BASIS\n" % define)
		_variants[define] = sh
	return _variants[define]


## A street prop's baked or cut material (P2-264): the library surface of `id` with `opts` on the variant `define`,
## with `params` (its maps and their numbers), one per `key` (kind, level and slot), kept with the library's own so
## the audit's A/B (set_detail) and the cover reach it.
static func baked(id: String, opts: Dictionary, define: String, params: Dictionary, key: String) -> ShaderMaterial:
	var ck := "bake|%s" % key
	if _cache.has(ck):
		return _cache[ck]
	var base := surface(id, opts)
	if base == null:
		return null
	var m := base.duplicate() as ShaderMaterial
	m.shader = variant(define)
	m.resource_name = "lib_%s" % id
	m.set_meta(META, id)
	for k: String in params:
		m.set_shader_parameter(k, params[k])
	_cache[ck] = m
	return m

## The area kits' module library (P2-010, KT2): every module id the bake can place (`<building type>.<part>`, types
## from kits.json, parts from tools/bake/areas/facade.ts PARTS) and every piece a kit adds (`<kit>.<piece>`) mapped to
## a mesh, plus the kit materials (game/render/shaders/kit_b.gdshader with the kit's texture array and atlas). Ids of
## one kit that share a design share one mesh, so they draw as one MultiMesh. `replace(id, mesh)` swaps one module
## for an ingested model: the baked placements stay as they are (the test in game/tests/test_area_kits.gd).
## Built on the main thread once; worker threads only read it.
extends RefCounted

const Modules := preload("res://world/kits/kit_modules.gd")
const KIT_SHADER := preload("res://render/shaders/kit_b.gdshader")
## the shells' variant of the kit shader (P2-103: only the shell branches compiled, kit_shell a constant)
const SHELL_SHADER := preload("res://render/shaders/kit_shell_b.gdshader")
## the close range surfaces' variant (P2-103: the part code 13 quads of every module on a surface of their own)
const SURF_SHADER := preload("res://render/shaders/kit_surf_b.gdshader")
const POOL_SHADER := preload("res://render/shaders/sign_pool.gdshader")
const Pieces := preload("res://world/kits/kit_pieces.gd")
const MeshSink := preload("res://world/kits/module_mesh.gd")
const Rooms := preload("res://world/kits/interior_rooms.gd")
const RoomImages := preload("res://world/kits/interior_images.gd")
const Surf := preload("res://world/kits/kit_surfaces.gd")
const Fittings := preload("res://world/kits/kit_fittings.gd")
const RoomNets := preload("res://world/kits/room_nets.gd")
const BoardTrades := preload("res://world/kits/board_trades.gd")
const Baked := preload("res://world/baked/baked_libs.gd")
const Residency := preload("res://world/kits/kit_residency.gd")
const ShopHours := preload("res://world/kits/shop_hours.gd")
## (P2-350) the folded shop rooms (folded_rooms.gd)
const ROOM_SHADER := preload("res://render/shaders/room_b.gdshader")
## Lit sign pieces (P2-048) that throw light round them at night: design -> [ground pool [half width, reach] or [],
## wall spill [x0, y0, x1, y1] or [], colour, vertical (lit only when the bay's vertical cell is a glow box)]. The light is
## a second surface drawn additive (sign_pool.gdshader). (P2-435) No wall spill any more (white ovals round the blades,
## look-judge PD-01): a sign lights its wall by its own glow and bloom; vboard and vsign have no light surface.
const POOLS := {
	"glow": [[1.45, 2.1], [], Color(1.0, 0.86, 0.66), false],
	"board_lamp": [[1.5, 2.1], [], Color(1.0, 0.72, 0.42), false],
	"flex": [[1.5, 2.1], [], Color(1.0, 0.8, 0.56), false],
}
## (P2-435) An open shop's light on the walk at night (the tube light material's projected pool, gone with the shutter):
## [half width, z0, z1, ground y] in the module frame (sign_pool.gdshader `project`, `pool_box`).
const SHOP_MOUTH_POOL := [1.6, 0.45, 2.8, 0.03]
const DOOR_LIGHT := Color(1.0, 0.8, 0.58)  # a door's bulkhead lamp: a warm white bulb behind frosted glass
const KITS_PATH := "res://world/kits/kits.json"
const TEX_DIR := "res://world/kits/textures/"
## (P2-756) a kit's second sign atlas for one place (sign_places.json, tools/kits/make_signs.mjs allSigns): the kit's
## materials take <kit>_signs_<suffix>.png as kit_signs_place and the place's box, and the kit shader draws a board inside
## the box from it (surface_b.gdshaderinc in_sign_place). Its cells name the same trades as the kit's own atlas.
const SIGN_PLACES_PATH := "res://world/kits/sign_places.json"
## tools/bake/areas/facade.ts PARTS, in its order
const PARTS := ["gf_shop", "gf_door", "gf_plain", "gf_colonnade", "gf_arcade", "gf_gate", "up_window", "up_balcony", "up_jharokha", "up_blank", "up_strip", "up_glass", "roof_parapet"]
## the kit whose layers the far shells use (a middle wear, plain plaster)
const SHELL_KIT := "hotel"
## signs on a kit's shell walls (P2-048; kit_b shell_signs, shell_glow): how thick, and the share of lit boxes over
## shutters. Old city, GB Road, Paharganj wall to wall (owner photos); Janpath, offices fewer; CP few; Lutyens none.
const SHELL_SIGNS := {
	"gali": [1.0, 0.08], "bazaar": [0.95, 0.25], "hardware": [1.0, 0.1], "hotel": [1.0, 0.45],
	"market": [0.55, 0.2], "office": [0.35, 0.3], "colonnade": [0.15, 0.6], "lutyens": [0.0, 0.0],
}

var data: Dictionary
## id -> Mesh
var meshes := {}
## id -> kit id
var kit_of := {}
## id -> design name
var design_of := {}
## meshes that carry a second, additive light surface (a lit sign's pool, a door lamp's light) -> true
var light_meshes := {}
## kit id -> ShaderMaterial
var materials := {}
## kit id -> the material of the modules' close range surfaces (the "surf" surface of each module mesh; KIT_SURF)
var surf_materials := {}
var shell_material: ShaderMaterial
## kit id -> the shell material of a tile whose main kit it is: the shell layers, with that kit's sign atlas and density
var shell_materials := {}
## pool colour key -> the additive pavement light material of lit sign pieces
var pool_materials := {}
## id -> true for ids replaced since the library was built
var replaced := {}
## the owner's room images for the shop and window interiors (P2-056), loading on the worker pool after the library is made
var rooms: RoomImages = null
## false shows the dark stand-in interiors (the cost A/B, `--style-off=rooms`)
var rooms_on := true
## the owner's close range door, shutter, gate, step and wall images (P2-082, kit_surfaces.gd), loading like the rooms
var surfaces: RoomImages = null
## false keeps the procedural stand-ins (the A/B, `--style-off=surfaces`)
var surfaces_on := true
## (P2-350) the folded shop rooms' box nets (room_nets.gd) and their material (room_b.gdshader)
var nets: RoomNets = null
var room_material: ShaderMaterial = null
## (P2-362) the trade each front board cell of the kits' sign atlases names (board_trades.gd): the shader's sign_trade
## tables and the shop trades a kit can give (interior_rooms.gd assign)
var boards: BoardTrades = null
## (P2-756) kit -> place suffix of its second sign atlas (sign_places.json); kit -> its box (x0, z0, x1, z1 world m)
var sign_places := {}
var place_boxes := {}
## palette words the bake tints walls with: [[r, g, b, sum]] in kits.json `palette` order, and their names
var _words := []
var _word_names := []
## kit id -> word index -> PackedInt32Array of the kit's wall colours (0xRRGGBB) for walls tinted with that word
var _walls := {}
## (P2-510) the district residency set of the kit textures (kit_residency.gd); null: every kit bound from the start
var residency: Residency = null
## (P2-510) true: the next library made with materials binds no kit textures until the residency set asks for them
static var lazy := false


func _init(with_materials := true) -> void:
	data = load_data()
	boards = BoardTrades.new()
	var eager := not lazy
	if with_materials:
		for kit: String in data.kits:
			materials[kit] = material(kit)
			surf_materials[kit] = material(kit, false, true)
		shell_material = material(SHELL_KIT, true)
		for kit: String in data.kits:
			var sm := material(SHELL_KIT, true)
			sm.resource_name = "kit_shell_%s" % kit
			var ss: Array = SHELL_SIGNS.get(kit, [0.0, 0.0])
			sm.set_shader_parameter("shell_signs", float(ss[0]))
			sm.set_shader_parameter("shell_glow", float(ss[1]))
			# (P2-095) the kit's own wall image on its far shells, as on its modules
			sm.set_shader_parameter("kit_wall_close", int(Surf.WALLS.get(kit, -1)))
			shell_materials[kit] = sm
	_load_sign_places()
	_build()
	_build_walls()
	if with_materials:
		# (the loads start when a streamed city makes its buildings system: buildings.gd _init)
		rooms = RoomImages.new()
		surfaces = RoomImages.new("", Surf.IDS, Surf.SIZE)
		nets = RoomNets.new()
		room_material = ShaderMaterial.new()
		room_material.shader = ROOM_SHADER
		room_material.resource_name = "folded_rooms"
		room_material.set_shader_parameter("room_back", Rooms.back_rects())
		room_material.set_shader_parameter("net_base", nets.bases())
		# (P2-466, look checks) --room-force=<room>: that room's net in every folded shop too
		for a: String in OS.get_cmdline_user_args():
			if a.begins_with("--room-force="):
				room_material.set_shader_parameter("room_force", Rooms.index_of(a.get_slice("=", 1)))
		room_material.set_shader_parameter("kit_noise", load(TEX_DIR + "kit_noise.png"))
		# (P2-510) the kits' own images: every kit now, or by district (kit_residency.gd: the shell kit at once)
		if eager:
			for kit: String in data.kits:
				var tex := {"tiles": load(TEX_DIR + kit + "_tiles.png"), "atlas": load(TEX_DIR + kit + "_atlas.png"),
					"signs": load(TEX_DIR + kit + "_signs.png")}
				if sign_places.has(kit) and ResourceLoader.exists(place_signs_path(kit)):
					tex["signs_" + str(sign_places[kit])] = load(place_signs_path(kit))
				bind_kit(kit, tex)
		else:
			residency = Residency.new(self, PackedStringArray([SHELL_KIT]))


## (P2-510) Gives a kit's images to its materials: its modules' (and close surfaces') tiles, atlas and signs, the signs of
## the shells of its tiles; the shell kit's tiles and atlas reach every shell. `tex` {tiles, atlas, signs}.
func bind_kit(kit: String, tex: Dictionary) -> void:
	for m: Variant in [materials.get(kit), surf_materials.get(kit)]:
		if m is ShaderMaterial:
			for k: String in ["tiles", "atlas", "signs"]:
				(m as ShaderMaterial).set_shader_parameter("kit_" + k, tex.get(k))
	if shell_materials.get(kit) is ShaderMaterial:
		(shell_materials[kit] as ShaderMaterial).set_shader_parameter("kit_signs", tex.get("signs"))
	# (P2-756) the kit's place atlas (the kit's own signs while the file is missing)
	if sign_places.has(kit):
		var ps: Variant = tex.get("signs_" + str(sign_places[kit]), tex.get("signs"))
		for m: Variant in [materials.get(kit), surf_materials.get(kit), shell_materials.get(kit)]:
			if m is ShaderMaterial:
				(m as ShaderMaterial).set_shader_parameter("kit_signs_place", ps)
	if kit == SHELL_KIT:
		var shells: Array = shell_materials.values()
		if shell_material != null:
			shells.append(shell_material)
		for m: ShaderMaterial in shells:
			m.set_shader_parameter("kit_tiles", tex.get("tiles"))
			m.set_shader_parameter("kit_atlas", tex.get("atlas"))
		if shell_material != null:
			shell_material.set_shader_parameter("kit_signs", tex.get("signs"))


## (P2-756) The kits with a place sign atlas (sign_places.json): their suffix and box, and the box on their materials.
func _load_sign_places() -> void:
	var f := FileAccess.open(SIGN_PLACES_PATH, FileAccess.READ)
	var d: Variant = JSON.parse_string(f.get_as_text()) if f != null else null
	if not d is Dictionary:
		return
	var places: Dictionary = (d as Dictionary).get("places", {})
	for kit: String in places:
		var pl: Dictionary = places[kit]
		var b: Array = pl.get("box", [])
		if not data.kits.has(kit) or b.size() != 4:
			continue
		sign_places[kit] = str(pl.get("suffix", ""))
		place_boxes[kit] = Vector4(float(b[0]), float(b[1]), float(b[2]), float(b[3]))
		for m: Variant in [materials.get(kit), surf_materials.get(kit), shell_materials.get(kit)]:
			if m is ShaderMaterial:
				(m as ShaderMaterial).set_shader_parameter("sign_place_box", place_boxes[kit])


## (P2-756) The image file of a kit's place sign atlas ("" for a kit without one).
func place_signs_path(kit: String) -> String:
	return TEX_DIR + kit + "_signs_" + str(sign_places[kit]) + ".png" if sign_places.has(kit) else ""


## (P2-510) Takes a kit's images off its materials (the last reference: the engine frees them). Never the shell kit.
func unbind_kit(kit: String) -> void:
	if kit == SHELL_KIT:
		return
	for m: Variant in [materials.get(kit), surf_materials.get(kit), shell_materials.get(kit)]:
		if m is ShaderMaterial:
			(m as ShaderMaterial).set_shader_parameter("kit_signs_place", null)
	for m: Variant in [materials.get(kit), surf_materials.get(kit)]:
		if m is ShaderMaterial:
			for k: String in ["tiles", "atlas", "signs"]:
				(m as ShaderMaterial).set_shader_parameter("kit_" + k, null)
	if shell_materials.get(kit) is ShaderMaterial:
		(shell_materials[kit] as ShaderMaterial).set_shader_parameter("kit_signs", null)


## Main thread: hands the room images to the kit materials once they are loaded (true the call they arrive).
func poll_rooms() -> bool:
	if rooms == null or not rooms.poll():
		return false
	set_rooms(rooms_on)
	return true


## Main thread: hands the folded rooms' nets to their material once they are loaded (true the call they arrive).
func poll_nets() -> bool:
	if nets == null or room_material == null or not nets.poll():
		return false
	room_material.set_shader_parameter("room_nets", nets.texture)
	room_material.set_shader_parameter("net_flags", nets.flags())
	room_material.set_shader_parameter("room_nets_on", 1.0)
	return true


func nets_info() -> Dictionary:
	return nets.info() if nets != null else {"loaded": false, "pending": false}


## Main thread: hands the surface images to the kit materials once they are loaded (true the call they arrive).
func poll_surfaces() -> bool:
	if surfaces == null or not surfaces.poll():
		return false
	set_surfaces(surfaces_on)
	return true


## Shows the owner's door, shutter, gate, step and wall images, or (false, or not loaded) the procedural stand-ins.
func set_surfaces(on: bool) -> void:
	surfaces_on = on
	var shown := on and surfaces != null and surfaces.texture != null
	# (the shells too, P2-095: their walls and closed shutters show the same images as the modules beside them)
	var all: Array = materials.values() + surf_materials.values() + shell_materials.values()
	if shell_material != null:
		all.append(shell_material)
	for m: ShaderMaterial in all:
		if surfaces != null and surfaces.texture != null:
			m.set_shader_parameter("kit_surf", surfaces.texture)
		m.set_shader_parameter("kit_surf_on", 1.0 if shown else 0.0)


func surfaces_info() -> Dictionary:
	if surfaces == null:
		return {"loaded": false, "pending": false}
	return {"loaded": surfaces.texture != null, "pending": surfaces.pending(), "on": surfaces_on, "layers": surfaces.ids.size(),
		"missing": surfaces.missing, "loadMs": surfaces.load_ms, "cacheHits": surfaces.cache_hits}


## Shows the room images in the shop and window openings, or (false, or not loaded) the dark stand-in interiors.
func set_rooms(on: bool) -> void:
	rooms_on = on
	var shown := on and rooms != null and rooms.texture != null
	# (the shells too: their far windows show a day room within 140 m, P2-056 attempt 2)
	var all: Array = materials.values() + surf_materials.values() + shell_materials.values()
	if shell_material != null:
		all.append(shell_material)
	if room_material != null:
		all.append(room_material)
	for m: ShaderMaterial in all:
		if rooms != null and rooms.texture != null:
			m.set_shader_parameter("kit_rooms", rooms.texture)
		m.set_shader_parameter("kit_rooms_on", 1.0 if shown else 0.0)


## The room images' state for the debug state.
func rooms_info() -> Dictionary:
	if rooms == null:
		return {"loaded": false, "pending": false}
	return {"loaded": rooms.texture != null, "pending": rooms.pending(), "on": rooms_on, "layers": rooms.ids.size(),
		"missing": rooms.missing, "loadMs": rooms.load_ms, "cacheHits": rooms.cache_hits}


static func load_data() -> Dictionary:
	var f := FileAccess.open(KITS_PATH, FileAccess.READ)
	var parsed: Variant = JSON.parse_string(f.get_as_text()) if f != null else null
	return parsed if parsed is Dictionary else {"types": {}, "kits": {}}


## The kit material: the stylised B surface with KIT on, the kit's layers and atlas and its accent colours. The look
## numbers are the signed stylised B ones (styles/stylised_b.tres: detail, albedo saturation, wear scale; calm on).
func material(kit: String, shell := false, surf := false) -> ShaderMaterial:
	var k: Dictionary = data.kits[kit]
	var s := ShaderMaterial.new()
	s.shader = SHELL_SHADER if shell else (SURF_SHADER if surf else KIT_SHADER)
	if not surf: preload("res://render/materials/surface_sets.gd").kit_material(s, kit, shell)  # (P2-744) --surfaces=sets
	s.resource_name = "kit_%s%s" % [kit, "_surf" if surf else ""]
	# (P2-510) the kit's tiles, atlas and signs come from bind_kit (every kit at once, or by district)
	s.set_shader_parameter("kit_noise", load(TEX_DIR + "kit_noise.png"))
	var acc := PackedVector3Array()
	for h: String in k.accent:
		var c := Color.html(h)
		acc.append(Vector3(c.r, c.g, c.b))
	var n := acc.size()
	while acc.size() < 8:
		acc.append(acc[acc.size() % n])
	s.set_shader_parameter("kit_accents", acc)
	s.set_shader_parameter("kit_accent_count", n)
	s.set_shader_parameter("roughness_base", 0.92)
	s.set_shader_parameter("detail", 1.0)
	# the wall colours are sampled from the area photos (kits.json walls): no saturation boost on top of them
	s.set_shader_parameter("albedo_saturation", 1.0)
	s.set_shader_parameter("wear_scale", 1.15)
	s.set_shader_parameter("tex_mix", 1.0)
	s.set_shader_parameter("calm", 1.0)
	s.set_shader_parameter("mottle", 0.7)
	s.set_shader_parameter("room_back", Rooms.back_rects())
	s.set_shader_parameter("room_flags", Rooms.flags())
	s.set_shader_parameter("room_prop", Rooms.prop_boxes())
	s.set_shader_parameter("room_prop_top", Rooms.prop_tops())
	# (P2-362) a shop's front board names its room's trade: the kit's cells of each trade per front group
	s.set_shader_parameter("sign_trade", boards.table(kit))
	# (P2-320, look checks) --room-force=<room> shows that room in every shop opening
	for a: String in OS.get_cmdline_user_args():
		if a.begins_with("--room-force="):
			s.set_shader_parameter("room_force", Rooms.index_of(a.get_slice("=", 1)))
	s.set_shader_parameter("kit_wall_close", int(Surf.WALLS.get(kit, -1)))
	s.set_shader_parameter("kit_brick_tile", brick_tile(k))
	# (P2-435) the share of its shops a kit keeps open at night (shop_hours.gd KIT_LATE: the market fronts fewer)
	s.set_shader_parameter("shop_late", ShopHours.late_of(kit))
	# (P2-781) the share of its shut shops whose board lamps stay on until 23:30 (shop_hours.gd KIT_BOARD_LATE)
	s.set_shader_parameter("board_late", ShopHours.board_late_of(kit))
	return s


## Real brick courses are 8.5 cm (a 7.5 cm brick and its joint): the metres one tile of a kit's procedural brick layer
## spans so its courses come out at that size (P2-100: at the old 0.96 m a tile they were 2 to 4 cm). The layer has
## round(512 / h) courses a tile (tools/kits/make_textures.mjs brick).
static func brick_tile(k: Dictionary) -> float:
	var b: Dictionary = k.get("tex", {}).get("brick", {})
	var h := float(b.get("h", 0.0))
	return COURSE_M * maxf(1.0, roundf(512.0 / h)) if h > 0.0 else 0.96


const COURSE_M := 0.085


## The additive glow round a shop's tube lights (P2-103): one material a kit (P2-435: its shop_late), a tube's cool white.
var _tube_lights := {}
## (P2-435) the open shops' pools on the walk (SHOP_MOUTH_POOL) on or off: --shop-pool=on|off, live by set_shop_pool
static var shop_pool := not OS.get_cmdline_user_args().has("--shop-pool=off")


func set_shop_pool(on: bool) -> void:
	shop_pool = on
	for m: ShaderMaterial in _tube_lights.values():
		m.set_shader_parameter("pool_on", 1 if on else 0)


func tube_light_material(kit := "") -> ShaderMaterial:
	if not _tube_lights.has(kit):
		var _tube_light := ShaderMaterial.new()
		_tube_lights[kit] = _tube_light
		_tube_light.shader = POOL_SHADER
		_tube_light.resource_name = "kit_tube_light"
		_tube_light.set_shader_parameter("shop_late", ShopHours.late_of(kit))
		_tube_light.set_shader_parameter("tint", Vector3(0.78, 0.9, 1.0))
		# (P2-435) the open shop's mouth pool (SHOP_MOUTH_POOL), a little under a lit sign's pool
		_tube_light.set_shader_parameter("gain", 0.3)
		_tube_light.set_shader_parameter("drop", 1.4)
		_tube_light.set_shader_parameter("project", 1)
		_tube_light.set_shader_parameter("pool_box", Vector4(SHOP_MOUTH_POOL[0], SHOP_MOUTH_POOL[1], SHOP_MOUTH_POOL[2], SHOP_MOUTH_POOL[3]))
		_tube_light.set_shader_parameter("pool_on", 1 if shop_pool else 0)
	return _tube_lights[kit]


## The additive light of a door's bulkhead lamp (P2-095): one shared material, much dimmer than a lit sign's (a bare
## 15 to 25 W bulb behind frosted glass; at a lit sign's gains the door read as one flat cream oval). The leaf's own
## lighting (kit shader, flag 2) carries the light on the door; this only lifts the wall and step round it.
var _door_light: ShaderMaterial = null


func door_light_material() -> ShaderMaterial:
	if _door_light == null:
		_door_light = ShaderMaterial.new()
		_door_light.shader = POOL_SHADER
		_door_light.resource_name = "sign_pool"
		_door_light.set_shader_parameter("tint", Vector3(DOOR_LIGHT.r, DOOR_LIGHT.g, DOOR_LIGHT.b))
		_door_light.set_shader_parameter("gain", 0.16)
		_door_light.set_shader_parameter("wall_gain", 0.07)
	return _door_light


## The additive pavement light under a lit sign (one per colour and kit: its shop_late, P2-435).
func pool_material(c: Color, vertical := false, kit := "") -> ShaderMaterial:
	var k := c.to_html(false) + ("v" if vertical else "") + kit
	if not pool_materials.has(k):
		var s := ShaderMaterial.new()
		s.shader = POOL_SHADER
		s.resource_name = "sign_pool"
		s.set_shader_parameter("tint", Vector3(c.r, c.g, c.b))
		s.set_shader_parameter("vertical_cells", 1 if vertical else 0)
		s.set_shader_parameter("shop_late", ShopHours.late_of(kit))
		pool_materials[k] = s
	return pool_materials[k]


## The share of a kit piece (0 when the kit has none).
func share(kit: String, piece: String) -> float:
	var extra: Dictionary = Modules.EXTRA_SHARES.get(kit, {})
	if extra.has(piece):
		return float(extra[piece])
	var sh: Dictionary = data.kits[kit].get("shares", {})
	return float(sh.get(Modules.PIECES[piece].share, 0.0))


## Wall colours from the area photos (P2-010 fix round, tools/kits/sample_walls.mjs): the bake tints a building with a
## palette word, scaled by a shade of 0.92 to 1.06 (tools/bake/areas/plan.ts). The word comes back from the tint's
## chromaticity, and the wall takes one of the kit's photo colours nearest that word (picked by the tint, so a
## building keeps its colour and its neighbours differ), at the same shade. Brick words keep their colour. Pure.
func wall_tint(kit: String, rgb: int) -> int:
	var table: Array = _walls.get(kit, [])
	if table.is_empty() or rgb <= 0:
		return rgb
	var r := float((rgb >> 16) & 255)
	var g := float((rgb >> 8) & 255)
	var b := float(rgb & 255)
	var sum := r + g + b
	if sum <= 0.0:
		return rgb
	var best := -1
	var best_d := INF
	var best_f := 1.0
	for i in _words.size():
		var w: PackedFloat32Array = _words[i]
		var f := sum / w[3]
		var d := absf(r / sum - w[0] / w[3]) + absf(g / sum - w[1] / w[3]) + absf(b / sum - w[2] / w[3])
		# the shade is 0.92 to 1.06 (a bright word clips at 255, so allow a little more below)
		d += maxf(0.0, 0.88 - f) + maxf(0.0, f - 1.09)
		if d < best_d:
			best_d = d
			best = i
			best_f = f
	var cands: PackedInt32Array = table[best]
	if cands.is_empty():
		return rgb
	var c := cands[(((rgb * 2654435761) >> 13) & 0xffff) % cands.size()]
	var f := clampf(best_f, 0.9, 1.08)
	var nr := clampi(roundi(float((c >> 16) & 255) * f), 0, 255)
	var ng := clampi(roundi(float((c >> 8) & 255) * f), 0, 255)
	var nb := clampi(roundi(float(c & 255) * f), 0, 255)
	return (nr << 16) | (ng << 8) | nb


func _build_walls() -> void:
	var pal: Dictionary = data.get("palette", {})
	for word: String in pal:
		var c := Color.html(pal[word])
		var r := roundf(c.r * 255.0)
		var g := roundf(c.g * 255.0)
		var b := roundf(c.b * 255.0)
		_words.append(PackedFloat32Array([r, g, b, maxf(1.0, r + g + b)]))
		_word_names.append(word)
	for kit: String in data.kits:
		var w: Dictionary = data.kits[kit].get("walls", {})
		var m: Dictionary = w.get("map", {})
		if m.is_empty():
			continue
		var table := []
		for word: String in _word_names:
			var list := PackedInt32Array()
			for h: String in m.get(word, []):
				list.append(Color.html(h).to_rgba32() >> 8)
			table.append(list)
		_walls[kit] = table


func _build() -> void:
	var list := _list()
	# (P2-509) per kit, its distinct modules' surfaces from the baked store (baked_libs.gd) while the kit code, the
	# kit's row and its module list are unchanged; the kits that miss are drawn here and written back
	var specs := specs_of(list)
	var code := Baked.code_key(KIT_CODE, ["res://world/kits/module_library.gd"])
	var surfaces := {}
	var misses := {}
	var sinks := {}
	for kit: String in specs:
		var k := Baked.key_of(code, [kit, data.kits.get(kit, {}), (specs[kit] as Dictionary).values()])
		var got: Variant = Baked.read("kits", kit, k)
		if got is Dictionary and (got as Dictionary).has_all((specs[kit] as Dictionary).keys()):
			surfaces.merge(got)
			continue
		misses[kit] = k
		for key: String in specs[kit]:
			sinks[key] = Modules.sink(specs[kit][key][0], specs[kit][key][1], kit)
	# every distinct module drawn here, then finished on the worker pool at once (the mesh finish step is pure arrays;
	# one after another it held the main thread 0.45 s at boot, P2-076), then made into meshes here
	var all := sinks.values()
	if all.size() > 1:
		# the first one here: the finish scripts are compiled on their first call, which is not safe from two threads
		(all[0] as Modules.M).finished()
		var task := WorkerThreadPool.add_group_task(func(i: int) -> void: (all[i + 1] as Modules.M).finished(), all.size() - 1, -1, true, "module finish")
		WorkerThreadPool.wait_for_group_task_completion(task)
	for kit: String in misses:
		var out := {}
		for key: String in specs[kit]:
			out[key] = _surfaces(sinks[key], specs[kit][key][0], specs[kit][key][1])
		surfaces.merge(out)
		Baked.write("kits", kit, misses[kit], out)
	var by_design := {}
	for e: Array in list:
		_add(e[0], e[1], e[2], e[3], by_design, surfaces)


## Every module id: [id, kit, design, options], the facade parts of each building type and the pieces of each kit.
func _list() -> Array:
	var list := []
	var types: Dictionary = data.types
	for type: String in types:
		var kit: String = types[type]
		var recipe: Dictionary = Modules.RECIPES.get(kit, {})
		for part: String in PARTS:
			var r: Array = recipe.get(part, Modules.DEFAULT[part])
			list.append(["%s.%s" % [type, part], kit, r[0], r[1]])
	for kit: String in data.kits:
		for piece: String in Modules.PIECES:
			if share(kit, piece) > 0.0:
				list.append(["%s.%s" % [kit, piece], kit, piece, {}])
		for piece: String in Modules.UNPLACED.get(kit, []):
			list.append(["%s.%s" % [kit, piece], kit, piece, {}])
	return list


## (P2-509) The distinct modules per kit: kit -> {module key: [design, options]} (the unit the baked store keeps).
static func specs_of(list: Array) -> Dictionary:
	var specs := {}
	for e: Array in list:
		if not specs.has(e[1]):
			specs[e[1]] = {}
		specs[e[1]][_key(e[1], e[2], e[3])] = [e[2], e[3]]
	return specs


## The distinct modules per kit of this library (specs_of).
func specs() -> Dictionary:
	return specs_of(_list())


## The roots of the code the module meshes come from (baked_libs.gd follows the files they name).
const KIT_CODE := ["res://world/kits/kit_modules.gd", "res://world/kits/kit_pieces.gd", "res://world/kits/kit_fittings.gd", "res://world/kits/module_mesh.gd"]


static func _key(kit: String, design: String, opts: Dictionary) -> String:
	return "%s/%s/%s" % [kit, design, JSON.stringify(opts)]


## One module's surfaces as plain data (module_mesh.gd split_surfaces): the "kit" and "surf" surfaces, then for a lit
## sign piece, a shop with tube lights or a door with a lamp the additive light surface, named "light".
static func _surfaces(sink: Modules.M, design: String, opts: Dictionary) -> Array:
	var out := sink.split_surfaces()
	if out.is_empty():
		return out
	var lm: MeshSink = null
	if POOLS.has(design):
		var pd: Array = POOLS[design]
		lm = MeshSink.new()
		Pieces.pool(lm, pd[0], pd[1])
	elif design == "shop" and not Modules.shop_tubes(opts).is_empty():
		# (P2-103) the glow round the shop's tube lights at night, in the additive light surface
		lm = MeshSink.new()
		for t: Array in Modules.shop_tubes(opts):
			Pieces.tube_glow(lm, t[0], t[1], t[2], t[3], t[4])
		# (P2-435) and the open shop's light on the pavement in front of it (shut shops draw none: sign_pool board_dark)
		Pieces.mouth_pool(lm, SHOP_MOUTH_POOL)
	elif design == "door" and Modules.door_lamp_y(opts) > 0.0:
		# (P2-095) a door's bulkhead lamp throws its light down the wall and the door, onto the step, with a halo
		lm = MeshSink.new()
		Fittings.door_light(lm, Fittings.bulkhead_centre(Modules.door_lamp_y(opts)))
	if lm != null:
		out.append(["light", lm.arrays(), {}])
	return out


func _add(id: String, kit: String, design: String, opts: Dictionary, by_design: Dictionary, surfaces: Dictionary) -> void:
	var key := _key(kit, design, opts)
	if not by_design.has(key):
		var mesh := MeshSink.mesh_of(surfaces[key])
		for si in mesh.get_surface_count():
			var sname := mesh.surface_get_name(si)
			if sname == "light":
				light_meshes[mesh] = true
				if not materials.is_empty():
					mesh.surface_set_material(si, _light_material(design, kit))
			elif materials.has(kit):
				mesh.surface_set_material(si, surf_materials[kit] if sname == "surf" else materials[kit])
		by_design[key] = mesh
	meshes[id] = by_design[key]
	kit_of[id] = kit
	design_of[id] = design


## The material of a module's light surface (_surfaces): a lit sign's pool, a shop's tube glow or a door lamp's light.
func _light_material(design: String, kit := "") -> ShaderMaterial:
	if POOLS.has(design):
		return pool_material(POOLS[design][2], bool(POOLS[design][3]), kit)
	return tube_light_material(kit) if design == "shop" else door_light_material()


## The mesh of a module id, or null for an id no kit knows.
func mesh_of(id: String) -> Mesh:
	return meshes.get(id)


## Swaps the mesh of one module id (an ingested model later). Placements are untouched; only that id draws the new mesh.
func replace(id: String, mesh: Mesh) -> void:
	if not meshes.has(id):
		return
	if mesh.get_surface_count() > 0 and mesh.surface_get_material(0) == null and materials.has(kit_of[id]):
		mesh.surface_set_material(0, materials[kit_of[id]])
	meshes[id] = mesh
	replaced[id] = true


## Every id of a kit.
func ids_of(kit: String) -> Array:
	var out := []
	for id: String in kit_of:
		if kit_of[id] == kit:
			out.append(id)
	out.sort()
	return out


## The distinct meshes (modules) of a kit.
func modules_of(kit: String) -> int:
	var seen := {}
	for id: String in ids_of(kit):
		seen[meshes[id]] = true
	return seen.size()

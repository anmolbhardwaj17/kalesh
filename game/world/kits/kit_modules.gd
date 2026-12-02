## The procedural modules of the area kits (P2-010, DELHI_WORLD.md "Area kits"): one builder per design, each a few
## dozen quads in the module frame of module_mesh.gd, its options read from the kit's area sheet (RECIPES). Designs are
## stand-ins in the signed stylised B look: real proportions (storey 3.2 m authored, scaled to the floor), detail from
## the kit's layers and atlas, and the railings Delhi houses have (Anmol 2026-11-13): balcony railings, roof parapet
## railings, front gates, window grilles and outside stairs with railings. A module is replaced by id through ingest
## later (module_library.gd); the ids and the placements never change.
extends RefCounted

const M := preload("res://world/kits/module_mesh.gd")
const P := preload("res://world/kits/kit_pieces.gd")
const Goods := preload("res://world/kits/kit_goods.gd")
const U := preload("res://world/kits/kit_upper.gd")
const Surf := preload("res://world/kits/kit_surfaces.gd")
const SF := preload("res://world/kits/kit_shopfront.gd")
const F := preload("res://world/kits/kit_fittings.gd")

## atlas cells (tools/kits/make_textures.mjs): lower half, 256 px each
const A_POSTERS := Rect2(0.0, 0.5, 0.25, 0.25)
const A_DOOR := Rect2(0.25, 0.5, 0.25, 0.25)
const A_GATE := Rect2(0.5, 0.5, 0.25, 0.25)
const A_AC := Rect2(0.0, 0.75, 0.25, 0.25)
const A_GOODS := [Rect2(0.25, 0.75, 0.25, 0.25), Rect2(0.5, 0.75, 0.25, 0.25)]
const A_SIGN := Rect2(0.75, 0.75, 0.25, 0.25)

const WHITE := Color(1, 1, 1)
const SHADE := Color(0.86, 0.86, 0.86)

## kit -> part (the bake's part names) -> [design, options]. A building type's module `<type>.<part>` takes the recipe
## of its kit (kits.json types); a part a kit has no recipe for takes DEFAULT's.
const DEFAULT := {
	"gf_shop": ["shop", {}], "gf_door": ["door", {}], "gf_plain": ["plain", {}], "gf_gate": ["gate", {}],
	"gf_colonnade": ["colonnade", {}], "gf_arcade": ["arcade", {}],
	"up_window": ["window", {}], "up_balcony": ["balcony", {}], "up_jharokha": ["jharokha", {}], "up_blank": ["blank", {}],
	"up_strip": ["strip", {}], "up_glass": ["glass", {}], "roof_parapet": ["parapet", {}],
}
const RECIPES := {
	"colonnade": {
		"gf_colonnade": ["colonnade", {"z": 2.0, "shop": true}], "gf_arcade": ["arcade", {}], "gf_door": ["door", {"glass": true}],
		"gf_shop": ["shop", {"glass": true, "awning": false}], "gf_plain": ["plain", {"cornice": true}],
		"up_window": ["window", {"shutters": true, "cornice": true}], "up_blank": ["blank", {"cornice": true}],
		"up_balcony": ["balcony", {"solid": true}], "roof_parapet": ["parapet", {"balustrade": true}],
	},
	# (P2-313) Chandni Chowk's shops stand open by day, the shutter rolled up into its drum (the layout study and owner
	# photos 01 to 05); the kit shader lets it down at night by the shop's trade (surface_b.gdshaderinc shop_shut)
	"bazaar": {
		"gf_shop": ["shop", {"awning": true, "shutter": 0.06, "goods": 0}], "gf_door": ["door", {"studs": true}],
		"up_window": ["window", {"chhajja": true, "grille": true}], "up_balcony": ["balcony", {"railing": true}],
		"up_blank": ["blank", {"pipe": true, "wires": true}], "roof_parapet": ["parapet", {}],
	},
	"gali": {
		"gf_shop": ["shop", {"chhajja": true, "shutter": 0.4, "goods": 1, "narrow": true}], "gf_door": ["door", {"studs": true, "arch": true}],
		"gf_plain": ["plain", {"plinth": true}], "gf_gate": ["gate", {}],
		"up_window": ["window", {"chhajja": true, "grille": true, "arch": true}], "up_balcony": ["balcony", {"railing": true}],
		"up_blank": ["blank", {"pipe": true, "wires": true}], "roof_parapet": ["parapet", {"jali": true}],
	},
	"hotel": {
		"gf_shop": ["shop", {"awning": true, "shutter": 0.15, "goods": 1}], "gf_door": ["door", {"glass": true, "canopy": true}],
		"up_window": ["window", {"grille": true}], "up_balcony": ["balcony", {"cage": true}], "up_blank": ["blank", {"pipe": true}],
		"roof_parapet": ["parapet", {}],
	},
	"office": {
		"gf_plain": ["plain", {"band": true}], "gf_door": ["door", {"glass": true, "canopy": true}], "gf_shop": ["shop", {"glass": true, "awning": false}],
		"gf_gate": ["gate", {}], "up_window": ["window", {"fins": true}], "up_strip": ["strip", {}], "up_glass": ["glass", {}],
		"up_blank": ["blank", {"concrete": true}], "up_balcony": ["balcony", {"solid": true}], "roof_parapet": ["parapet", {"concrete": true}],
	},
	"lutyens": {
		# window grilles, and the front boundary: a low rendered wall with a green iron railing on top and a gate at the
		# door (India Gate board; Delhi bungalows keep their plot behind a wall and gate, Anmol 2026-11-14)
		"gf_plain": ["window", {"shutters": true, "tall": true, "cornice": true, "grille": true, "fence": true}],
		"gf_door": ["door", {"portico": true, "fence": "gate"}],
		"gf_colonnade": ["colonnade", {"z": 1.4, "shop": false, "fence": true}], "up_window": ["window", {"shutters": true, "cornice": true, "grille": true}],
		"up_blank": ["blank", {"cornice": true}], "roof_parapet": ["parapet", {"balustrade": true}],
	},
	"market": {
		"gf_shop": ["shop", {"awning": false, "shutter": 0.1, "goods": 0, "chhajja": true}], "gf_door": ["door", {}],
		# (P2-756, punch row 4) the upper floors of Old Lajpat Rai Market (Street View 03): iron grilles on the windows and
		# a railed balcony where the bake asks for one, not blank brick
		"up_window": ["window", {"chhajja": true, "grille": true}], "up_balcony": ["balcony", {"railing": true}],
		"up_blank": ["blank", {"pipe": true}], "roof_parapet": ["parapet", {}],
	},
	"hardware": {
		"gf_shop": ["shop", {"awning": true, "shutter": 0.12, "goods": 0}], "gf_door": ["door", {"studs": true}],
		"gf_gate": ["gate", {}], "gf_plain": ["plain", {"plinth": true}], "up_window": ["window", {"grille": true, "chhajja": true}],
		"up_balcony": ["balcony", {"railing": true}], "up_blank": ["blank", {"pipe": true, "wires": true}], "roof_parapet": ["parapet", {}],
	},
}
## Pieces a kit adds to some bays (`<kit>.<piece>` ids), from which part, and the kits.json share that decides how
## often. A stair and a roof tank are decided per wall column (every floor of a blank column carries the stair, so it
## climbs from the street to the top floor); the rest per bay.
## Sign boards (P2-048): a shop bay takes at most one front board; the pieces with "slot" "front" share one bay hash
## and their shares add up (buildings.gd). Under an upper window the board band, a flex sheet and the AC unit take the
## same place ("sill"), so at most one of them. The rest are decided one by one: an upper window bay can carry its
## pier and over-window boards, a vertical board and one sill piece at once (the stacked fronts of the photos).
const PIECES := {
	"board": {"from": ["gf_shop", "gf_colonnade", "gf_arcade"], "share": "board", "column": false, "slot": "front"},
	# (P2-781) a painted board with two gooseneck lamps over it: listed right after "board", so a kit that gives it a
	# share takes it out of the plain board's range and every other front piece keeps its bays
	"board_goose": {"from": ["gf_shop", "gf_colonnade", "gf_arcade"], "share": "board_goose", "column": false, "slot": "front"},
	"board_tilt": {"from": ["gf_shop", "gf_colonnade", "gf_arcade"], "share": "board_tilt", "column": false, "slot": "front"},
	"board_lamp": {"from": ["gf_shop", "gf_colonnade", "gf_arcade"], "share": "board_lamp", "column": false, "slot": "front"},
	"flex": {"from": ["gf_shop", "gf_colonnade", "gf_arcade"], "share": "flex", "column": false, "slot": "front"},
	"glow": {"from": ["gf_shop", "gf_colonnade", "gf_arcade"], "share": "glow", "column": false, "slot": "front"},
	"vboard": {"from": ["up_window", "up_blank"], "share": "vboard", "column": false},
	"band": {"from": ["up_window"], "share": "band", "column": false, "slot": "sill"},
	"upflex": {"from": ["up_window"], "share": "upflex", "column": false, "slot": "sill"},
	"upboards": {"from": ["up_window"], "share": "upboards", "column": false},
	"blade": {"from": ["gf_shop", "gf_door"], "share": "blade", "column": false},
	"shutpaint": {"from": ["gf_shop"], "share": "shutpaint", "column": false},
	"cables": {"from": ["gf_shop", "gf_door", "gf_plain", "gf_gate"], "share": "cables", "column": false},
	"stack": {"from": ["up_blank"], "share": "stack", "column": false},
	"enamel": {"from": ["gf_door"], "share": "enamel", "column": false},
	"grille_fold": {"from": ["gf_shop"], "share": "grille_fold", "column": false},
	"grille_door": {"from": ["gf_door"], "share": "grille_door", "column": false},
	"small": {"from": ["gf_door"], "share": "small", "column": false},
	"notice": {"from": ["gf_door", "gf_plain"], "share": "notice", "column": false},
	"wallsign": {"from": ["gf_plain"], "share": "wallsign", "column": false},
	"wallboards": {"from": ["gf_plain"], "share": "wallboards", "column": false},
	"overboard": {"from": ["gf_door", "gf_gate"], "share": "overboard", "column": false},
	"goods_drums": {"from": ["gf_shop"], "share": "goods_drums", "column": false, "slot": "spill"},
	"goods_pipes": {"from": ["gf_shop"], "share": "goods_pipes", "column": false, "slot": "spill"},
	"goods_cartons": {"from": ["gf_shop"], "share": "goods_cartons", "column": false, "slot": "spill"},
	"goods_sacks": {"from": ["gf_shop"], "share": "goods_sacks", "column": false, "slot": "spill"},
	"goods_rack": {"from": ["gf_shop"], "share": "goods_rack", "column": false, "slot": "spill"},
	"stair": {"from": ["up_blank"], "share": "stair", "column": true},
	"tank": {"from": ["roof_parapet"], "share": "tank", "column": true},
	"rail": {"from": ["roof_parapet"], "share": "roof_rail", "column": true},
	"ac": {"from": ["up_window", "up_strip"], "share": "ac", "column": false, "slot": "sill"},
	"awning": {"from": ["gf_shop"], "share": "awning", "column": false},
	"vsign": {"from": ["gf_door"], "share": "vsign", "column": false},
}
## Pieces a kit has beyond kits.json shares (kit id -> piece -> share).
## The collapsible gates (P2-095) are on shops and house doors of the old city, GB Road and the markets (layout studies
## and dated photos: shop fronts with the gate folded at the jambs, gali doors behind a half drawn gate).
const EXTRA_SHARES := {
	"market": {"awning": 1.0, "grille_fold": 0.45}, "hotel": {"vsign": 0.6, "grille_fold": 0.3},
	"gali": {"grille_fold": 0.55, "grille_door": 0.3}, "bazaar": {"grille_fold": 0.5, "grille_door": 0.15},
	"hardware": {"grille_fold": 0.6, "grille_door": 0.3},
}
## The wall each flat wall piece covers in the bay frame (x across, y up): paint, posters, notices and boards screwed
## flat (kit_pieces.gd). P2-076, owner 2026-11-15: wall paint and posters only on solid wall, never over a window,
## door or opening, so a piece goes only on bays whose openings it clears (`clears`, buildings.gd).
const WALL_RECTS := {
	"notice": [Rect2(-1.42, 1.4, 0.64, 0.32), Rect2(0.8, 1.05, 0.64, 0.32)],
	"wallsign": [Rect2(-1.2, 0.7, 2.4, 0.6)],
	"wallboards": [Rect2(-1.31, 2.63, 2.52, 0.46), Rect2(-1.41, 1.86, 0.82, 0.48), Rect2(0.57, 1.85, 0.7, 0.36), Rect2(-1.37, 1.35, 1.33, 0.5)],
	"small": [Rect2(-1.42, 1.75, 0.6, 0.3)],
	"enamel": [Rect2(0.83, 1.78, 0.54, 0.54)],
	"overboard": [Rect2(-0.67, 2.76, 1.34, 0.34)],
}


## The openings of a ground floor design with its options (bay frame), for the wall pieces' clear check.
static func openings(design: String, o: Dictionary) -> Array:
	match design:
		"plain":
			return [Rect2(-1.35, 1.1, 2.7, 1.3)] if o.get("band", false) else [Rect2(-0.45, 1.9, 0.9, 0.6)]
		"door":
			return [door_rect(o)]
		"gate":
			return [Rect2(-1.15, 0.0, 2.3, 2.35)]
	return []


## True when the wall piece clears every opening of the bay design it would go on (pieces with no wall rect: true).
static func clears(piece: String, design: String, o: Dictionary) -> bool:
	for w: Rect2 in WALL_RECTS.get(piece, []):
		for h: Rect2 in openings(design, o):
			if w.intersects(h):
				return false
	return true


## Modules of a kit no bake placement uses yet (the Lutyens boundary wall and gate pier; DELHI_WORLD.md "Area kits").
const UNPLACED := {"lutyens": ["wall", "gate_pier"]}


## The mesh of one design with its options (`split`: as the city draws it, the close range surfaces on a surface of
## their own, module_mesh.gd mesh_split).
static func build(design: String, o: Dictionary, kit: String, split := false) -> ArrayMesh:
	var m := sink(design, o, kit)
	return m.mesh_split() if split else m.mesh()


## The module's sink, drawn but not yet a mesh (module_library.gd finishes many on the worker pool, then makes their
## meshes: P2-076, the finish step took 0.45 s of the main thread at boot).
static func sink(design: String, o: Dictionary, kit: String) -> M:
	var m := M.new()
	match design:
		"shop": _shop(m, o, kit)
		"door": _door(m, o, kit)
		"plain": _plain(m, o)
		"gate": _gate(m, o, kit)
		"colonnade": _colonnade(m, o)
		"arcade": _arcade(m, o)
		"window": U._window(m, o)
		"balcony": U._balcony(m, o)
		"jharokha": U._jharokha(m, o)
		"blank": U._blank(m, o)
		"strip": U._strip(m, o)
		"glass": U._glass(m, o)
		"parapet": U._parapet(m, o)
		"board": P._board(m, kit)
		"board_tilt": P._board(m, kit, {"tilt": -3.4, "bend": 0.1})
		"board_lamp": P._board(m, kit, {"lamp": true, "tilt": 0.7})
		"board_goose": P._board(m, kit, {"goose": true})
		"flex": P._flex(m, kit)
		"glow": P._glow(m, kit)
		"vboard": P._vboard(m, 0.25, 2.45, 1.42, 0.15, 0.75)
		"band": P._band(m)
		"upflex": P._upflex(m)
		"upboards": P._upboards(m, kit)
		"blade": P._blade(m)
		"cables": P._cables(m, kit)
		"shutpaint":
			var sr: Array = RECIPES.get(kit, {}).get("gf_shop", DEFAULT["gf_shop"])
			var so: Dictionary = sr[1]
			if not so.get("glass", false) and float(so.get("shutter", 0.2)) > 0.0:
				P.shutpaint(m, 1.15 if so.get("narrow", false) else 1.3, float(so.get("shutter", 0.2)))
		"stack": P._stack(m)
		"enamel": P._enamel(m)
		"small": P._small(m)
		"grille_fold": F._grille_fold(m, {"w": 1.15 if RECIPES.get(kit, {}).get("gf_shop", ["", {}])[1].get("narrow", false) else 1.3})
		"grille_door": F._grille_door(m)
		"notice": P._notice(m)
		"wallsign": P._wallsign(m)
		"wallboards": P._wallboards(m, kit)
		"overboard": P._overboard(m, kit)
		"goods_drums", "goods_pipes", "goods_cartons", "goods_sacks", "goods_rack":
			# (P2-313) goods out front are the shop's: the kit shader takes them in with the shutter (module_mesh.gd spill)
			m.spill = true
			Goods.goods(m, design.trim_prefix("goods_"))
			m.spill = false
		"stair": F._stair(m, o)
		"tank": P._tank(m, o)
		"rail": P._rail(m, o)
		"ac": P._ac(m, o)
		"awning": SF._awning(m, o, kit)
		"vsign": P._vsign(m, o)
		"wall": P._wall(m, o)
		"gate_pier": P._gate_pier(m, o)
		_:
			U._blank(m, o)
	return m


# ------------------------------------------------------------------ columns

static func _column(m: M, x: float, z: float, y0: float, y1: float, r: float) -> void:
	# the plinth: chamfered edges (P2-083: a hard box read as cardboard), in the dirt of the walk (contact grime)
	var was := m.ground
	m.ground = true
	# (0.62 clipped to a white block in the afternoon sun and hid the dirt at its foot: P2-083 step 2)
	m.paint(M.STONE, M.OWN, Color(0.46, 0.44, 0.4))
	m.bevel_box(Vector3(x - r * 1.35, y0, z - r * 1.35), Vector3(x + r * 1.35, y0 + 0.35, z + r * 1.35), 0.025, 0.0, false, true)
	m.paint(M.RENDER, M.WALL, WHITE)
	var n := 8
	# the shaft in two bands, so the splash at its foot fades out by GROUND_H
	var ys := [y0 + 0.35, maxf(y0 + 0.35, M.GROUND_H + 0.35), y1 - 0.2]
	for i in n:
		var a0 := TAU * float(i) / n
		var a1 := TAU * float(i + 1) / n
		var p0 := Vector3(x + cos(a0) * r, 0, z + sin(a0) * r)
		var p1 := Vector3(x + cos(a1) * r, 0, z + sin(a1) * r)
		for k in 2:
			m.ground = k == 0
			var ya: float = ys[k]
			var yb: float = ys[k + 1]
			# the lower band's alpha runs from the plinth's top (splashed) to clean
			var ao := PackedFloat32Array([0.6, 0.6, 1.0, 1.0]) if k == 0 else PackedFloat32Array()
			m.quad(Vector3(p1.x, ya, p1.z), Vector3(p0.x, ya, p0.z), Vector3(p0.x, yb, p0.z), Vector3(p1.x, yb, p1.z), PackedVector2Array(), ao)
	m.ground = was
	m.box(Vector3(x - r * 1.3, y1 - 0.2, z - r * 1.3), Vector3(x + r * 1.3, y1, z + r * 1.3), true, true)


# ------------------------------------------------------------------ ground floor


## The tube lights of an open shop front (none on a glass front): [x, y0, y1, z, dir] each, kit_pieces.gd tube.
static func shop_tubes(o: Dictionary) -> Array:
	if o.get("glass", false):
		return []
	var w := 1.15 if o.get("narrow", false) else 1.3
	var top := 2.55
	var down: float = o.get("shutter", 0.2)
	var ty1 := minf(1.95, top - 0.22 - top * down - 0.08)
	return [[-w, 0.8, ty1, 0.12, 1.0], [w, 0.8, ty1, 0.12, -1.0]]


static func _shop(m: M, o: Dictionary, kit := "") -> void:
	var w := 1.15 if o.get("narrow", false) else 1.3
	var top := 2.55
	var r := Rect2(-w, 0.0, w * 2.0, top)
	m.ground = true
	m.paint(M.RENDER, M.WALL, WHITE)
	m.skin(0.0, M.MODULE_H, [r])
	if o.get("glass", false):
		# a glass shop front with a door and a fascia (Connaught Place, offices)
		m.paint(M.RENDER, M.WALL, Color(0.92, 0.92, 0.92))
		m.reveal(r, 0.18)
		U._room(m, r, r, 3.6, 0, 1.0)
		# the aluminium frame: a kick rail, the mullions by the door and a transom, as bars with depth (P2-056)
		U._frame(m, -w, 0.0, w, 0.08, 0.13)
		for x in [-w + 0.03, -0.4, 0.4, w - 0.03]:
			var hw := 0.025 if absf(x) > 1.0 else 0.016
			U._frame(m, x - hw, 0.08, x + hw, top, 0.13)
		# (the transom one layer proud of the mullions it crosses, P2-076)
		U._frame(m, -w, top - 0.35, w, top - 0.3, 0.13 + M.LAYER.PAINT)
		# (P2-082) a polished stone plinth under the glass and the pilasters each side, bevelled
		# (P2-076: their inner faces a layer behind the reveal's sides; in its plane the two fought)
		m.paint(M.STONE, M.OWN, Color(0.72, 0.7, 0.66))
		m.bevel_box(Vector3(-1.5, 0.0, 0.0), Vector3(-w - M.LAYER.ACROSS, top + 0.1, 0.22), 0.02)
		m.bevel_box(Vector3(w + M.LAYER.ACROSS, 0.0, 0.0), Vector3(1.5, top + 0.1, 0.22), 0.02)
		m.ground = false
		return
	m.paint(M.RENDER, M.WALL, Color(0.9, 0.9, 0.9))
	m.reveal(r, SHOP_PIER_Z - 0.02 - M.SKIN)
	# the shop inside (P2-056): a room by the shop's trade, about 3.6 m deep
	U._room(m, r, r, 3.6, 0, 0.0)
	# (P2-082) side pilasters standing proud of the jambs, a plinth at their foot where the grime collects, and a lintel
	# over the opening: the shell meets the room at the same fidelity (bevelled edges catch a line of light)
	# (P2-100: the piers stand SHOP_PIER_Z out, about their own width; at 0.42 m, twice their width, their side faces read
	# as deep fins and skewed wedges in every close view, P2-095 check)
	m.paint(M.RENDER, M.WALL, Color(0.86, 0.86, 0.86))
	m.bevel_box(Vector3(-1.5, 0.3, 0.0), Vector3(-w - 0.004, top + 0.12, SHOP_PIER_Z), 0.025)
	m.bevel_box(Vector3(w + 0.004, 0.3, 0.0), Vector3(1.5, top + 0.12, SHOP_PIER_Z), 0.025)
	m.bevel_box(Vector3(-1.5, top + 0.12, 0.0), Vector3(1.5, top + 0.3, 0.3), 0.02)
	m.paint(M.STONE, M.OWN, Color(0.5, 0.48, 0.44))
	m.bevel_box(Vector3(-1.5, SHOP_FOOT_Y, 0.0), Vector3(-w - 0.004, 0.3, SHOP_PIER_Z + 0.04), 0.02)
	m.bevel_box(Vector3(w + 0.004, SHOP_FOOT_Y, 0.0), Vector3(1.5, 0.3, SHOP_PIER_Z + 0.04), 0.02)
	# the rolled shutter: its drum under the lintel (the housing band of the owner's shutter image on its face) and the
	# part left down, ribbed and dented with its bottom rail and padlock hasps (the lower part of the image)
	var down: float = o.get("shutter", 0.2)
	m.paint(M.SHUTTER, M.ACCENT, WHITE)
	m.box(Vector3(-w, top - 0.22, 0.12), Vector3(w, top, 0.34), false, true)
	m.paint(M.SURF, M.OWN, Surf.paint(Surf.SHUTTER_SHUT))
	m.face = true
	m.front(-w, top - 0.22, w, top, 0.34 + M.LAYER.PAINT, Rect2(0.04, 0.02, 0.92, 0.08))
	if down > 0.0:
		var dh := top * down
		var vh := minf(dh / 1.75, 0.88)
		# (P2-313) flagged: the kit shader lets it down to the step at night (or on a shop shut for the day) by trade
		m.paint(M.SURF, M.OWN, Surf.paint(Surf.SHUTTER_SHUT, Surf.NONE, 0.0, false, false, true))
		m.front(-w + 0.02, top - 0.22 - dh, w - 0.02, top - 0.22, 0.3, Rect2(0.03, 0.97 - vh, 0.94, vh))
	m.face = false
	# the threshold step: worn stone or cement (the owner's step image, tiling at 0.9 m), bevelled, its foot in the dirt
	m.paint(M.SURF, M.OWN, Surf.paint(int(Surf.STEPS.get(kit, Surf.STEP_STONE)), Surf.NONE, 0.0, true))
	m.bevel_box(Vector3(-w, SHOP_FOOT_Y, 0.0), Vector3(w, 0.18, 0.55), 0.03, 0.9)
	# the shop's tube lights, upright on the jambs under the shutter (goods out front are pieces: kit_goods.gd)
	for t: Array in shop_tubes(o):
		P.tube(m, t[0], t[1], t[2], t[3], t[4])
	# the electricity meter on the left pilaster, its cable up the wall to the bundle over the fronts (P2-082)
	if kit in ["gali", "bazaar", "hardware", "hotel", "market"]:
		SF.meter(m, -1.5 + (1.5 - w) * 0.5, 1.55, top + 0.12, SHOP_PIER_Z)
	if o.get("chhajja", false):
		U._chhajja(m, top + 0.05, 0.6)
	if o.get("awning", false):
		if kit == "hardware":
			SF.tin_awning(m, -1.5, 1.5, top + 0.08, 0.44, 1.3, 0.4)
		else:
			SF.cloth_awning(m, -1.5, 1.5, top + 0.08, 0.44, 1.3, 0.45)
	m.ground = false
	U._band(m, M.MODULE_H - 0.1, M.MODULE_H, 0.06)


## (P2-313 round 2) The foot of a shop's threshold step and its pier plinths, under the module's ground: where the walk
## outside lies lower than the bay (the Chowk's raised walk, 0.1 to 0.3 m), the step and plinths reach down to it
## instead of standing over a pale gap (round 1: a light strip under every step by day, lit white at night); elsewhere
## the part under the ground is never seen.
const SHOP_FOOT_Y := -0.4
## How far the shop piers (P2-100) and the door frames stand out of the wall, in the module frame (z).
const SHOP_PIER_Z := 0.26
const DOOR_FRAME_Z := 0.2


## The door opening of a door module with options `o`.
static func door_rect(o: Dictionary) -> Rect2:
	return Rect2(-0.75, 0.15, 1.5, 2.6) if o.get("portico", false) else Rect2(-0.6, 0.15, 1.2, 2.3)


## The top of a door module's bulkhead lamp (the soffit of its opening), or -1 for a door with none (glass doors).
static func door_lamp_y(o: Dictionary) -> float:
	return -1.0 if o.get("glass", false) else door_rect(o).end.y + 0.02


static func _door(m: M, o: Dictionary, kit := "") -> void:
	var r := door_rect(o)
	var dk: Array = Surf.door_of(kit)
	m.ground = true
	m.paint(M.RENDER, M.WALL, WHITE)
	m.skin(0.0, M.MODULE_H, [r])
	# (P2-082) every door sits in a reveal 0.24 m deep behind a frame, on a worn threshold step; the leaf is the
	# owner's door image for the kit (a second kind on some bays), never a flat colour
	# (P2-095: the reveal ends 2 cm behind the frame's front, inside its chamfer; deeper, its edge showed through the
	# chamfer as a dashed light line down each post)
	m.paint(M.RENDER, M.WALL, Color(0.88, 0.88, 0.88))
	m.reveal(r, 0.18 if o.get("glass", false) else DOOR_FRAME_Z - 0.02 - M.SKIN)
	m.paint(M.SURF, M.OWN, Surf.paint(int(dk[0]), int(dk[1]) if float(dk[2]) > 0.0 else Surf.NONE, float(dk[2]), false, not o.get("glass", false)))
	m.face = true
	m.front(r.position.x, r.position.y, r.end.x, r.end.y, M.SKIN + 0.004, Rect2(0.035, 0.015, 0.93, 0.975))
	m.face = false
	if not o.get("glass", false):
		# a bulkhead lamp over the door (fix round 3: a door was a black void at night)
		F.bulkhead(m, door_lamp_y(o))
	# the frame round the opening: a thick timber chaukhat in the old city (a lime head over a haveli door), timber elsewhere,
	# aluminium on glass doors, a moulded render surround on the bungalows
	var fw := 0.1
	# (P2-100: the frame stands DOOR_FRAME_Z out of the wall, a moulding's depth; at 0.3 m its outer sides showed as
	# dark wedges beside the door in every close view)
	var fz := DOOR_FRAME_Z
	if o.get("glass", false):
		m.paint(M.IRON, M.OWN, U.ALU)
		fw = 0.06
		fz = 0.27
	elif kit in ["gali", "bazaar"]:
		# the old city's timber chaukhat, thick and dark with age
		m.paint(M.WOOD, M.OWN, Color(0.55, 0.5, 0.46))
		fw = 0.14
	elif kit == "lutyens":
		m.paint(M.RENDER, M.WALL, Color(1.0, 1.0, 1.0))
	else:
		m.paint(M.WOOD, M.OWN, Color(0.75, 0.7, 0.62))
	# (P2-095: the posts stand 5 mm into the opening; flush, their inner faces shared a plane with the reveal sides and
	# the two fought for depth, a dark wedge that read as a skewed post)
	m.bevel_box(Vector3(r.position.x - fw, r.position.y, 0.0), Vector3(r.position.x + 0.005, r.end.y, fz), 0.02)
	m.bevel_box(Vector3(r.end.x - 0.005, r.position.y, 0.0), Vector3(r.end.x + fw, r.end.y, fz), 0.02)
	m.bevel_box(Vector3(r.position.x - fw - 0.04, r.end.y, 0.0), Vector3(r.end.x + fw + 0.04, r.end.y + fw + 0.04, fz + 0.03), 0.025)
	if o.get("arch", false):
		# a pointed head over the haveli door, in lime against the wall colour
		m.paint(M.STONE, M.OWN, Color(0.85, 0.8, 0.7))
		m.bevel_box(Vector3(r.position.x - 0.2, r.end.y + 0.18, 0.0), Vector3(r.end.x + 0.2, r.end.y + 0.42, 0.24), 0.03)
	if o.get("canopy", false) or o.get("portico", false):
		m.paint(M.CONCRETE, M.WALL, Color(0.85, 0.85, 0.85))
		m.bevel_box(Vector3(-1.1, r.end.y + 0.16, 0.0), Vector3(1.1, r.end.y + 0.3, 1.2), 0.03, 0.0, true)
		if o.get("portico", false):
			_column(m, -0.95, 1.05, 0.0, r.end.y + 0.16, 0.12)
			_column(m, 0.95, 1.05, 0.0, r.end.y + 0.16, 0.12)
	# the threshold step, worn by feet (the owner's step image, tiling at 0.9 m), and a lower kerb step in front of it
	m.paint(M.SURF, M.OWN, Surf.paint(int(Surf.STEPS.get(kit, Surf.STEP_STONE)), Surf.NONE, 0.0, true))
	# (its top 5 mm over the reveal's sill, which it hides: the two in one plane fought for depth)
	m.bevel_box(Vector3(r.position.x - fw, 0.0, 0.0), Vector3(r.end.x + fw, r.position.y + 0.005, 0.44), 0.025, 0.9)
	m.ground = false
	U._band(m, M.MODULE_H - 0.1, M.MODULE_H, 0.06)
	if o.has("fence"):
		P._fence(m, o.fence == "gate")


static func _plain(m: M, o: Dictionary) -> void:
	var holes := [Rect2(-0.45, 1.9, 0.9, 0.6)]
	if o.get("band", false):
		holes = [Rect2(-1.35, 1.1, 2.7, 1.3)]
	m.paint(M.RENDER, M.WALL, WHITE)
	m.skin(0.0, M.MODULE_H, holes)
	for h: Rect2 in holes:
		# the room behind the pane (P2-056): a home or an office, or dark
		m.paint(M.RENDER, M.WALL, Color(0.9, 0.9, 0.9))
		m.reveal(h, 0.1)
		U._room(m, h, Rect2(-1.5, 0.3, 3.0, 2.7), 3.5, 1, 1.0)
		if not o.get("band", false):
			U._grille(m, h, M.SKIN + 0.12, 0.12)
	if o.get("plinth", false) or o.get("band", false):
		m.paint(M.STONE, M.OWN, Color(0.66, 0.64, 0.6) if o.get("band", false) else Color(0.55, 0.53, 0.5))
		# (P2-083) a chamfered arris, and the splash and dirt a plinth stands in
		var was := m.ground
		m.ground = true
		m.bevel_box(Vector3(-1.5, 0.0, 0.0), Vector3(1.5, 0.6, 0.12), 0.02)
		m.ground = was
	if o.get("cornice", false):
		U._band(m, M.MODULE_H - 0.25, M.MODULE_H, 0.18)
	else:
		U._band(m, M.MODULE_H - 0.1, M.MODULE_H, 0.06)
	# a drain pipe down the bay edge
	m.paint(M.CONCRETE, M.OWN, Color(0.42, 0.42, 0.4))
	m.box(Vector3(1.32, 0.0, 0.05), Vector3(1.4, M.MODULE_H, 0.13), false, false)


static func _gate(m: M, _o: Dictionary, _kit := "") -> void:
	var r := Rect2(-1.15, 0.0, 2.3, 2.35)
	m.ground = true
	m.paint(M.RENDER, M.WALL, WHITE)
	m.skin(0.0, M.MODULE_H, [r])
	U._opening(m, r, 0.25, M.INTERIOR, M.OWN, Color(0.16, 0.14, 0.12))
	# (P2-082) the compound gate of the owner's image: two leaves, a solid sheet steel lower half (the image's rusted
	# black panel) and spear-headed bars over it, a hasp and padlock where the leaves meet; the bars are geometry, so they
	# cut out cleanly against the yard behind
	var zf := 0.16
	m.paint(M.SURF, M.OWN, Surf.paint(Surf.GATE))
	m.face = true
	m.front(-1.08, 0.04, -0.02, 1.0, zf + 0.012, Rect2(0.13, 0.62, 0.37, 0.31))
	m.front(0.02, 0.04, 1.08, 1.0, zf + 0.012, Rect2(0.5, 0.62, 0.37, 0.31))
	m.face = false
	m.paint(M.IRON, M.ACCENT, Color(0.55, 0.55, 0.55))
	for x0: float in [-1.1, 0.0]:
		var x1 := x0 + 1.1
		m.box(Vector3(x0, 0.02, zf - 0.02), Vector3(x0 + 0.05, 2.15, zf + 0.03), false, false)
		m.box(Vector3(x1 - 0.05, 0.02, zf - 0.02), Vector3(x1, 2.15, zf + 0.03), false, false)
		m.box(Vector3(x0, 0.98, zf - 0.02), Vector3(x1, 1.04, zf + 0.03), false, true)
		m.box(Vector3(x0, 1.95, zf - 0.02), Vector3(x1, 2.0, zf + 0.03), false, true)
	var x := -1.0
	m.fine = true
	while x < 1.05:
		if absf(x) > 0.06:
			m.box(Vector3(x - 0.012, 1.0, zf - 0.012), Vector3(x + 0.012, 2.2, zf + 0.012), false, false)
			# the spear head
			m.quad(Vector3(x - 0.03, 2.2, zf), Vector3(x + 0.03, 2.2, zf), Vector3(x, 2.3, zf), Vector3(x, 2.3, zf))
		x += 0.12
	m.fine = false
	# the hasp and the padlock where the leaves meet
	m.paint(M.IRON, M.OWN, Color(0.42, 0.36, 0.22))
	m.box(Vector3(-0.05, 0.9, zf + 0.03), Vector3(0.05, 1.0, zf + 0.06), false, true)
	# the piers: rendered, bevelled, with a cap
	m.paint(M.RENDER, M.WALL, Color(0.85, 0.85, 0.85))
	m.bevel_box(Vector3(-1.5, 0.0, 0.0), Vector3(-1.15, 2.6, 0.32), 0.03)
	m.bevel_box(Vector3(1.15, 0.0, 0.0), Vector3(1.5, 2.6, 0.32), 0.03)
	m.paint(M.STONE, M.OWN, Color(0.72, 0.68, 0.6))
	m.bevel_box(Vector3(-1.54, 2.6, -0.02), Vector3(-1.11, 2.72, 0.36), 0.03)
	m.bevel_box(Vector3(1.11, 2.6, -0.02), Vector3(1.54, 2.72, 0.36), 0.03)
	m.ground = false
	U._band(m, M.MODULE_H - 0.1, M.MODULE_H, 0.06)


## The top of a walk under a colonnade (P2-083 step 2, owner at the CP colonnade: "everything looks too clean and
## sharp"): feet keep the middle clean; dirt lies where nobody walks and no broom reaches, along the foot of the shop
## fronts (z0) and round the plinth of each column (half a plinth at both ends of the bay, at depth `zc`, half size
## `pr`). Laid as a grid whose corners carry the contact grime (the vertex alpha, 1 clean; the kit shader draws it
## ragged), the cells under a plinth left out.
static func _walk_top(m: M, x0: float, x1: float, z0: float, z1: float, y: float, zc: float, pr: float) -> void:
	var reach := 0.45
	var hw := M.MODULE_W * 0.5
	var dirt := func(x: float, zz: float) -> float:
		var a := lerpf(0.5, 1.0, clampf((zz - z0) / 0.4, 0.0, 1.0))
		for cx: float in [-hw, hw]:
			var away := Vector2(maxf(absf(x - cx) - pr, 0.0), maxf(absf(zz - zc) - pr, 0.0)).length()
			a = minf(a, lerpf(0.5, 1.0, clampf(away / reach, 0.0, 1.0)))
		return a
	var xs := [x0, -hw + pr, -hw + pr + reach, hw - pr - reach, hw - pr, x1]
	var zs := [z0, z0 + 0.4, zc - pr - reach, zc - pr, minf(zc + pr, z1), z1]
	for i in xs.size() - 1:
		for j in zs.size() - 1:
			var xa: float = xs[i]
			var xb: float = xs[i + 1]
			var za: float = zs[j]
			var zb: float = zs[j + 1]
			if xb - xa < 1e-4 or zb - za < 1e-4:
				continue
			if za >= zc - pr - 1e-4 and zb <= zc + pr + 1e-4 and (xb <= -hw + pr + 1e-4 or xa >= hw - pr - 1e-4):
				continue
			m.quad(Vector3(xa, y, za), Vector3(xa, y, zb), Vector3(xb, y, zb), Vector3(xb, y, za), PackedVector2Array(),
				PackedFloat32Array([dirt.call(xa, za), dirt.call(xa, zb), dirt.call(xb, zb), dirt.call(xb, za)]))


static func _colonnade(m: M, o: Dictionary) -> void:
	# Connaught Place: a walk under the upper floor between the shop fronts and a row of Tuscan columns
	var z: float = o.get("z", 2.0)
	var r := Rect2(-1.25, 0.0, 2.5, 2.7)
	m.paint(M.RENDER, M.WALL, WHITE)
	m.skin(0.0, M.MODULE_H, [r] if o.get("shop", true) else [Rect2(-0.65, 0.3, 1.3, 2.2)])
	if o.get("shop", true):
		# the showroom seen through its glass (P2-048: the glass is clear, its frame and door bars carry it; P2-056 the
		# room behind it by the shop's trade)
		U._room(m, Rect2(-1.25, 0.0, 2.5, 2.7), Rect2(-1.25, 0.0, 2.5, 2.7), 4.0, 0, 1.0)
		U._frame(m, -1.25, 2.4, 1.25, 2.45, 0.11)
		# (slim door mullions, the bay's edges a little wider)
		for x in [-1.22, -0.42, 0.42, 1.22]:
			var hw := 0.025 if absf(x) > 1.0 else 0.016
			U._frame(m, x - hw, 0.08, x + hw, 2.4, 0.11)
		U._frame(m, -1.25, 0.0, 1.25, 0.08, 0.11)
	else:
		# an office window in the walk (P2-056: a room, not a dark pane)
		m.paint(M.RENDER, M.WALL, Color(0.9, 0.9, 0.9))
		m.reveal(Rect2(-0.65, 0.3, 1.3, 2.2), 0.12)
		U._room(m, Rect2(-0.65, 0.3, 1.3, 2.2), Rect2(-1.5, 0.0, 3.0, 2.9), 4.0, 1, 1.0)
		m.paint(M.WOOD, M.ACCENT, WHITE)
		m.front(-1.2, 0.3, -0.68, 2.5, M.SKIN + 0.03)
		m.front(0.68, 0.3, 1.2, 2.5, M.SKIN + 0.03)
	_column(m, -1.5, z, 0.0, 3.0, 0.24)
	# the beam over the columns and the ceiling of the walk
	m.paint(M.RENDER, M.WALL, Color(0.95, 0.95, 0.95))
	m.box(Vector3(-1.5, 3.0, z - 0.3), Vector3(1.5, M.MODULE_H, z + 0.3), false, true)
	m.paint(M.RENDER, M.WALL, Color(0.8, 0.8, 0.8))
	m.box(Vector3(-1.5, 3.05, 0.0), Vector3(1.5, 3.15, z - 0.3), false, true)
	# the floor of the walk: worn cream stone, a slab a bay with a chamfered nose and joints (P2-083: the hard edged
	# box at 0.78 clipped to a white sheet in the afternoon sun, and still did at 0.63: a sunlit top needs about half a
	# wall's albedo)
	m.paint(M.STONE, M.OWN, Color(0.34, 0.32, 0.28))
	# (square ends: the bays lie end to end and chamfered ends met in a groove that read as a black crack at 2 m)
	m.bevel_box(Vector3(-1.5, 0.0, 0.0), Vector3(1.5, 0.12, z + 0.35), 0.018, 0.0, false, false, false, false)
	_walk_top(m, -1.5, 1.5, 0.0, z + 0.35 - 0.018, 0.12, z, 0.24 * 1.35)
	if o.get("fence", false):
		P._fence(m, false)


static func _arcade(m: M, _o: Dictionary) -> void:
	var r := Rect2(-1.05, 0.0, 2.1, 2.9)
	m.paint(M.RENDER, M.WALL, WHITE)
	m.skin(0.0, M.MODULE_H, [r])
	U._room(m, r, r, 3.8, 0, 0.6)
	m.paint(M.RENDER, M.WALL, WHITE)
	U._arch_fill(m, -1.05, 1.05, 1.95, 2.9, M.SKIN + 0.01)
	m.paint(M.RENDER, M.WALL, Color(0.94, 0.94, 0.94))
	m.box(Vector3(-1.5, 0.0, 0.0), Vector3(-1.05, 2.9, 0.3), false, false)
	m.box(Vector3(1.05, 0.0, 0.0), Vector3(1.5, 2.9, 0.3), false, false)
	U._band(m, 2.9, M.MODULE_H, 0.3)

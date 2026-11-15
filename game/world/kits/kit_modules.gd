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
	"bazaar": {
		"gf_shop": ["shop", {"awning": true, "shutter": 0.22, "goods": 0}], "gf_door": ["door", {"studs": true}],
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
		"up_window": ["window", {"chhajja": true}], "up_blank": ["blank", {"pipe": true}], "roof_parapet": ["parapet", {}],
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
	"small": {"from": ["gf_door"], "share": "small", "column": false},
	"notice": {"from": ["gf_door", "gf_plain"], "share": "notice", "column": false},
	"wallsign": {"from": ["gf_plain"], "share": "wallsign", "column": false},
	"wallboards": {"from": ["gf_plain"], "share": "wallboards", "column": false},
	"overboard": {"from": ["gf_door", "gf_gate"], "share": "overboard", "column": false},
	"goods_drums": {"from": ["gf_shop"], "share": "goods_drums", "column": false, "slot": "spill"},
	"goods_pipes": {"from": ["gf_shop"], "share": "goods_pipes", "column": false, "slot": "spill"},
	"goods_cartons": {"from": ["gf_shop"], "share": "goods_cartons", "column": false, "slot": "spill"},
	"goods_sacks": {"from": ["gf_shop"], "share": "goods_sacks", "column": false, "slot": "spill"},
	"stair": {"from": ["up_blank"], "share": "stair", "column": true},
	"tank": {"from": ["roof_parapet"], "share": "tank", "column": true},
	"rail": {"from": ["roof_parapet"], "share": "roof_rail", "column": true},
	"ac": {"from": ["up_window", "up_strip"], "share": "ac", "column": false, "slot": "sill"},
	"awning": {"from": ["gf_shop"], "share": "awning", "column": false},
	"vsign": {"from": ["gf_door"], "share": "vsign", "column": false},
}
## Pieces a kit has beyond kits.json shares (kit id -> piece -> share).
const EXTRA_SHARES := {"market": {"awning": 1.0}, "hotel": {"vsign": 0.6}}
## Modules of a kit no bake placement uses yet (the Lutyens boundary wall and gate pier; DELHI_WORLD.md "Area kits").
const UNPLACED := {"lutyens": ["wall", "gate_pier"]}


## The mesh of one design with its options.
static func build(design: String, o: Dictionary, kit: String) -> ArrayMesh:
	var m := M.new()
	match design:
		"shop": _shop(m, o)
		"door": _door(m, o)
		"plain": _plain(m, o)
		"gate": _gate(m, o)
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
		"notice": P._notice(m)
		"wallsign": P._wallsign(m)
		"wallboards": P._wallboards(m, kit)
		"overboard": P._overboard(m, kit)
		"goods_drums", "goods_pipes", "goods_cartons", "goods_sacks": Goods.goods(m, design.trim_prefix("goods_"))
		"stair": P._stair(m, o)
		"tank": P._tank(m, o)
		"rail": P._rail(m, o)
		"ac": P._ac(m, o)
		"awning": P._awning(m, o)
		"vsign": P._vsign(m, o)
		"wall": P._wall(m, o)
		"gate_pier": P._gate_pier(m, o)
		_:
			U._blank(m, o)
	return m.mesh()


# ------------------------------------------------------------------ columns

static func _column(m: M, x: float, z: float, y0: float, y1: float, r: float) -> void:
	m.paint(M.STONE, M.OWN, Color(0.8, 0.78, 0.73))
	m.box(Vector3(x - r * 1.35, y0, z - r * 1.35), Vector3(x + r * 1.35, y0 + 0.35, z + r * 1.35), true, false)
	m.paint(M.RENDER, M.WALL, WHITE)
	var n := 8
	for i in n:
		var a0 := TAU * float(i) / n
		var a1 := TAU * float(i + 1) / n
		var p0 := Vector3(x + cos(a0) * r, 0, z + sin(a0) * r)
		var p1 := Vector3(x + cos(a1) * r, 0, z + sin(a1) * r)
		m.quad(Vector3(p1.x, y0 + 0.35, p1.z), Vector3(p0.x, y0 + 0.35, p0.z), Vector3(p0.x, y1 - 0.2, p0.z), Vector3(p1.x, y1 - 0.2, p1.z))
	m.box(Vector3(x - r * 1.3, y1 - 0.2, z - r * 1.3), Vector3(x + r * 1.3, y1, z + r * 1.3), true, true)


# ------------------------------------------------------------------ ground floor


static func _shop(m: M, o: Dictionary) -> void:
	var w := 1.15 if o.get("narrow", false) else 1.3
	var top := 2.55
	var r := Rect2(-w, 0.0, w * 2.0, top)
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
		U._frame(m, -w, top - 0.35, w, top - 0.3, 0.13)
		return
	m.paint(M.RENDER, M.WALL, Color(0.9, 0.9, 0.9))
	m.reveal(r, 0.35)
	# the shop inside (P2-056): a room by the shop's trade, about 3.6 m deep
	U._room(m, r, r, 3.6, 0, 0.0)
	# the rolled shutter: its drum under the lintel and the part left down
	var down: float = o.get("shutter", 0.2)
	m.paint(M.SHUTTER, M.ACCENT, WHITE)
	m.box(Vector3(-w, top - 0.22, 0.12), Vector3(w, top, 0.34), false, true)
	if down > 0.0:
		m.front(-w + 0.02, top - 0.22 - top * down, w - 0.02, top - 0.22, 0.3)
	# a step and the counter at the front (shop spill)
	m.paint(M.STONE, M.OWN, Color(0.62, 0.6, 0.56))
	m.box(Vector3(-1.5, 0.0, 0.0), Vector3(1.5, 0.18, 0.55), false, false)
	# the shop's tube lights, upright on the jambs under the shutter (goods out front are pieces: kit_goods.gd)
	var ty1 := minf(1.95, top - 0.22 - top * down - 0.08)
	P.tube(m, -w, 0.8, ty1, 0.17, 1.0)
	P.tube(m, w, 0.8, ty1, 0.17, -1.0)
	if o.get("chhajja", false):
		U._chhajja(m, top + 0.05, 0.6)
	if o.get("awning", false):
		m.paint(M.CLOTH, M.ACCENT2, WHITE)
		m.both(Vector3(-1.5, top + 0.15, 0.42), Vector3(1.5, top + 0.15, 0.42), Vector3(1.5, top - 0.3, 1.35), Vector3(-1.5, top - 0.3, 1.35))
	U._band(m, M.MODULE_H - 0.1, M.MODULE_H, 0.06)


static func _door(m: M, o: Dictionary) -> void:
	var r := Rect2(-0.6, 0.15, 1.2, 2.3)
	if o.get("portico", false):
		r = Rect2(-0.75, 0.15, 1.5, 2.6)
	m.paint(M.RENDER, M.WALL, WHITE)
	m.skin(0.0, M.MODULE_H, [r])
	if o.get("glass", false):
		U._opening(m, r, 0.2, M.GLASS, M.OWN, Color(0.45, 0.52, 0.56))
		U._frame(m, -0.02, r.position.y, 0.02, r.end.y, M.SKIN + 0.04)
	else:
		U._opening(m, r, 0.22, M.ATLAS, M.ACCENT, WHITE, A_DOOR)
		# a bulkhead lamp over the door (fix round 3: a door was a black void at night)
		P.bulkhead(m, r.end.y)
	if o.get("arch", false):
		# a pointed head over the haveli door, in lime against the wall colour
		m.paint(M.STONE, M.OWN, Color(0.85, 0.8, 0.7))
		m.box(Vector3(r.position.x - 0.15, r.end.y, 0.0), Vector3(r.end.x + 0.15, r.end.y + 0.35, 0.18), false, true)
		m.box(Vector3(r.position.x - 0.18, r.position.y, 0.0), Vector3(r.position.x, r.end.y, 0.18), false, false)
		m.box(Vector3(r.end.x, r.position.y, 0.0), Vector3(r.end.x + 0.18, r.end.y, 0.18), false, false)
	if o.get("canopy", false) or o.get("portico", false):
		m.paint(M.CONCRETE, M.WALL, Color(0.85, 0.85, 0.85))
		m.box(Vector3(-1.1, r.end.y + 0.1, 0.0), Vector3(1.1, r.end.y + 0.25, 1.2), false, true)
		if o.get("portico", false):
			_column(m, -0.95, 1.05, 0.0, r.end.y + 0.1, 0.12)
			_column(m, 0.95, 1.05, 0.0, r.end.y + 0.1, 0.12)
	m.paint(M.STONE, M.OWN, Color(0.6, 0.58, 0.55))
	m.box(Vector3(-0.8, 0.0, 0.0), Vector3(0.8, 0.15, 0.4), false, false)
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
		m.box(Vector3(-1.5, 0.0, 0.0), Vector3(1.5, 0.6, 0.12), false, false)
	if o.get("cornice", false):
		U._band(m, M.MODULE_H - 0.25, M.MODULE_H, 0.18)
	else:
		U._band(m, M.MODULE_H - 0.1, M.MODULE_H, 0.06)
	# a drain pipe down the bay edge
	m.paint(M.CONCRETE, M.OWN, Color(0.42, 0.42, 0.4))
	m.box(Vector3(1.32, 0.0, 0.05), Vector3(1.4, M.MODULE_H, 0.13), false, false)


static func _gate(m: M, _o: Dictionary) -> void:
	var r := Rect2(-1.15, 0.0, 2.3, 2.35)
	m.paint(M.RENDER, M.WALL, WHITE)
	m.skin(0.0, M.MODULE_H, [r])
	U._opening(m, r, 0.25, M.INTERIOR, M.OWN, Color(0.16, 0.14, 0.12))
	# the gate: painted iron bars, a mid rail and rings (front gates of Delhi houses)
	m.paint(M.IRON, M.ACCENT, WHITE)
	m.box(Vector3(-1.15, 0.0, 0.12), Vector3(-1.08, 2.25, 0.2), false, false)
	m.box(Vector3(1.08, 0.0, 0.12), Vector3(1.15, 2.25, 0.2), false, false)
	m.box(Vector3(-1.15, 2.18, 0.12), Vector3(1.15, 2.25, 0.2), false, true)
	m.box(Vector3(-1.15, 1.1, 0.12), Vector3(1.15, 1.16, 0.2), false, true)
	var x := -1.0
	m.fine = true
	while x < 1.05:
		m.front(x - 0.015, 0.05, x + 0.015, 2.2, 0.2)
		x += 0.13
	m.fine = false
	m.paint(M.RENDER, M.WALL, Color(0.85, 0.85, 0.85))
	m.box(Vector3(-1.5, 0.0, 0.0), Vector3(-1.15, 2.6, 0.3), false, false)
	m.box(Vector3(1.15, 0.0, 0.0), Vector3(1.5, 2.6, 0.3), false, false)
	U._band(m, M.MODULE_H - 0.1, M.MODULE_H, 0.06)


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
	# the floor of the walk: cream stone (kept under the whitewash so it does not glare in the sun)
	m.paint(M.STONE, M.OWN, Color(0.78, 0.75, 0.69))
	m.box(Vector3(-1.5, 0.0, 0.0), Vector3(1.5, 0.12, z + 0.35), false, false)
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

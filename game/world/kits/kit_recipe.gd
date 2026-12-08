## The map scale kit recipe (P2-959, W2 of the flow audit 2026-12-03 C.6): which piece goes on each bay of every edge of
## a frame mass (game/world/systems/masses.gd records), picked by the mass's zone family. The family rows are
## game/data/kit_families.json (written from harness/data/areas/families.json by tools/bake/areas/families.mjs --write).
## While a family's kit is blockout, the code kits it names in stand_in lay its pieces (one stand-in kit per mass, by a
## hash of its place): the area kits' modules `<type>.<part>` of module_library.gd. Once the family's row says made, a
## slot whose piece has its Blender model in game/assets/library/<id>/ lays that model, the rest keep the stand-in. So
## the swap to a made kit is that one families.json row.
##
## A bay in the module frame (module_mesh.gd, tools/bake/areas/facade.ts): x along the wall to the right seen from
## outside, y up, z out of the wall, the origin at the bottom middle of the bay on the wall plane; authored 3 m by
## 3.2 m (a parapet 1 m high), scaled to the bay and the storey.
## Pure: no nodes, no files but load_rows (game/tests/test_kit_recipe.gd calls it all).
extends RefCounted

const ROWS_PATH := "res://data/kit_families.json"
const KITS_PATH := "res://world/kits/kits.json"
const MODULE_W := 3.0
const MODULE_H := 3.2
const PARAPET_H := 1.0
## the corner layout of a mass record (masses.gd AT_XZ)
const AT_XZ := 4
## the foot of a mass stands this far under its lowest ground (tools/bake/areas/masses.ts MASSES.sinkM)
const SINK_M := 0.3
## an edge shorter than this takes no bays (a sliver the lot cut left)
const MIN_EDGE_M := 2.0
## the bay width the recipe aims at (an edge takes round(length / BAY_M) bays, each stretched to fit)
const BAY_M := 3.2
## the slot of each family piece in the stand-in kits' module parts (module_library.gd PARTS); slots with no part
## there (corner, roof_room) are laid only by a made kit
const STAND_PART := {"gf_shop": "gf_shop", "gf_plain": "gf_plain", "entry": "gf_door", "up_window": "up_window",
	"up_balcony": "up_balcony", "parapet": "roof_parapet"}
## Common level shares per family (from the family sheets' descriptions, harness/design/families/): how many front
## ground bays are shops, and how many front upper bays are balconies. The family's sub-kits refine them later.
const SHOP := {"K1": 0.9, "K2": 0.75, "K3": 0.15, "K4": 0.1, "K5": 0.0, "K6": 0.8, "K7": 0.35, "K8": 0.45, "K9": 0.0}
const BALCONY := {"K1": 0.35, "K2": 0.3, "K3": 0.0, "K4": 0.5, "K5": 0.1, "K6": 0.0, "K7": 0.0, "K8": 0.25, "K9": 0.0}
## the edge of a mass record that is its back (corners 2 to 3): no pieces unless the row says back (P2-959 cost)
const BACK_EDGE := 2
## (P2-959 round 2) How far in front of its wall a bay's pieces may reach (balconies, canopies, chhajjas, shop posts):
## a bay is laid only where its wall and this depth in front of it are clear of every other mass up to the bay's floor
## (the frame masses touch and overlap: a third of the bay columns stood in a neighbour, and their pieces poked out of
## its walls as floating posts and slabs over the 5 m lanes). A party wall keeps the plain mass.
const REACH_M := 1.2
## the clearance test's grid cell (tile metres) and the inset a point must have to count as inside a mass
const GRID_M := 10.0
const INSIDE_EPS := 0.02
## the recipe treats a neighbour as this much larger than drawn (float noise on a shared wall)
const CLEAR_GROW := 0.03
## a bay starting less than this under a neighbour's roof counts as beside its wall (a parapet row level with it)
const ROOF_CLEAR_M := 0.04
const SLOTS := ["gf_shop", "gf_plain", "entry", "up_window", "up_balcony", "parapet"]


## {families: {K1: row}}, or {} when the file is missing or not an object.
static func load_rows(path := ROWS_PATH) -> Dictionary:
	if not FileAccess.file_exists(path):
		return {}
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not (d is Dictionary) or not ((d as Dictionary).get("families") is Dictionary):
		return {}
	return (d as Dictionary).families


## stand-in kit -> its first building type in kits.json (the module ids are `<type>.<part>`).
static func kit_types(path := KITS_PATH) -> Dictionary:
	var out := {}
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(path)) if FileAccess.file_exists(path) else null
	if d is Dictionary:
		var types: Dictionary = (d as Dictionary).get("types", {})
		for t: String in types:
			if not out.has(types[t]):
				out[types[t]] = t
	return out


## A small stable hash of integers (0 to 1).
static func h01(a: int, b: int, c: int, d: int) -> float:
	var x := (a * 73856093) ^ (b * 19349663) ^ (c * 83492791) ^ (d * 2654435761)
	x = (x ^ (x >> 13)) * 1274126177
	x = x ^ (x >> 16)
	return float(x & 0xffff) / 65535.0


## The stand-in kit a mass takes (one for the whole building): one of the row's stand_in, by the mass's place.
static func stand_kit(row: Dictionary, seed: int) -> String:
	var list: Array = row.get("stand_in", [])
	if list.is_empty():
		return ""
	return str(list[int(h01(seed, 7, 1, 3) * list.size()) % list.size()])


## What draws a slot of a family: "piece:<id>" for a made kit's piece whose model is in `made` (piece id -> true),
## "module:<type>.<part>" for the stand-in kit's module, "" for no piece (a slot the stand-in has no part for).
static func source(row: Dictionary, slot: String, kit: String, types: Dictionary, made: Dictionary) -> String:
	if str(row.get("state", "blockout")) == "made":
		var pid := str((row.get("pieces", {}) as Dictionary).get(slot, ""))
		if pid != "" and made.has(pid):
			return "piece:" + pid
	if not STAND_PART.has(slot) or not types.has(kit):
		return ""
	return "module:%s.%s" % [types[kit], STAND_PART[slot]]


## The wall colour of a mass from the family's shares ([#rrggbb, share]), by its place: Color (sRGB).
static func wall_colour(row: Dictionary, seed: int) -> Color:
	var walls: Array = row.get("walls", [])
	var r := h01(seed, 11, 5, 9)
	var acc := 0.0
	for w: Array in walls:
		acc += float(w[1])
		if r <= acc:
			return Color.html(str(w[0]))
	return Color.html(str(walls[-1][0])) if not walls.is_empty() else Color(0.7, 0.7, 0.7)


## The bays of one mass record [family index, y0, y1, shade, x0, z0, .. x3, z3] (tile metres) of family `fam`:
## [{slot, edge, floor, o: Vector3 (bay foot middle on the wall), x: Vector3 (along, scaled to the bay), y: Vector3
## (up, scaled to the storey), z: Vector3 (out of the wall)}]. Edge 0 (corner 0 to 1) is the lot's road front
## (tools/bake/areas/masses.ts): its ground floor takes shops, a stair door and plain bays by the family's shares, its
## upper floors windows and balconies; the two sides plain ground bays and windows; the back (edge 2) faces the next
## row of lots and keeps the mass's plain wall (a row with `back: true` lays it too). A parapet bay tops every bay laid.
## `seed` makes the picks stable per mass. `blk` (blocks()) and `own` (this mass's index in it): a bay is left out
## where its wall or the REACH_M in front of it stands in another mass under that mass's roof; `count.blocked` adds them.
static func bays(m: Array, fam: String, row: Dictionary, seed: int, blk: Dictionary = {}, own := -1, count: Dictionary = {}) -> Array:
	var out := []
	if m.size() < AT_XZ + 8 or row.is_empty():
		return out
	var y0 := float(m[1])
	var y1 := float(m[2])
	var ring: Array[Vector2] = []
	for k in 4:
		ring.append(Vector2(float(m[AT_XZ + 2 * k]), float(m[AT_XZ + 2 * k + 1])))
	var c := (ring[0] + ring[1] + ring[2] + ring[3]) * 0.25
	var ground := y0 + SINK_M
	var par := clampf(float(row.get("parapet_m", 1.0)), 0.6, 1.5)
	var gs := float(row.get("ground_storey_m", 4.0))
	var st := float(row.get("storey_m", 3.2))
	var top := y1 - par
	if top - ground < 2.5:
		return out
	gs = minf(gs, top - ground)
	var ups := maxi(0, int(round((top - ground - gs) / st)))
	var up_h := (top - ground - gs) / float(ups) if ups > 0 else 0.0
	if ups == 0:
		gs = top - ground
	var shop := float(SHOP.get(fam, 0.3))
	var balc := float(BALCONY.get(fam, 0.0))
	for k in 4:
		var a := ring[k]
		var b := ring[(k + 1) % 4]
		var d := b - a
		var L := d.length()
		# the back (corner 2 to 3) faces the next row of lots (masses.ts interiorLots): its plain wall stays (cost)
		if L < MIN_EDGE_M or (k == BACK_EDGE and not row.get("back", false)):
			continue
		var u := d / L
		# the outward normal, then the along axis that keeps the module frame right handed (x = up cross z)
		var n := Vector2(u.y, -u.x)
		if n.dot((a + b) * 0.5 - c) < 0.0:
			n = -n
		var z3 := Vector3(n.x, 0.0, n.y)
		var x3 := Vector3.UP.cross(z3)
		var along := Vector2(x3.x, x3.z)
		# walk the bays along x3 (from the end x3 points away from)
		var start := a if along.dot(d) > 0.0 else b
		var nb := maxi(1, int(round(L / BAY_M)))
		var w := L / float(nb)
		for i in nb:
			var mid := start + along * (w * (float(i) + 0.5))
			var col_top := block_top(blk, own, mid, along, n, w) if not blk.is_empty() else -INF
			var front := k == 0
			for f in ups + 2:
				var slot := ""
				var y := ground
				var h := gs
				if f > 0:
					y = ground + gs + up_h * float(f - 1) if f <= ups else top
				if y < col_top - ROOF_CLEAR_M:
					count["blocked"] = int(count.get("blocked", 0)) + 1
					continue
				if f == 0:
					slot = "gf_plain"
					if front:
						if i == 0 and nb >= 3:
							slot = "entry"
						elif h01(seed, k, i, 101) < shop:
							slot = "gf_shop"
				elif f <= ups:
					h = up_h
					slot = "up_balcony" if front and h01(seed, k, i, 200 + f) < balc else "up_window"
				else:
					h = par
					slot = "parapet"
				var sy := h / (PARAPET_H if slot == "parapet" else MODULE_H)
				out.append({"slot": slot, "edge": k, "floor": f, "o": Vector3(mid.x, y, mid.y),
					"x": x3 * (w / MODULE_W), "y": Vector3.UP * sy, "z": z3})
	return out


## The footprints the clearance test reads: the tile's masses (their roofs at y1) and `extra`, rings of the neighbour
## tiles' masses near this tile's edges in this tile's metres (8 floats; their height is not known here, so they
## block at every floor). {rings: [[Vector2 x4]], y1: [float], cells: {Vector2i: [index]}}.
static func blocks(list: Array, extra: Array = []) -> Dictionary:
	var rings := []
	var y1 := []
	var cells := {}
	var all := []
	for m: Array in list:
		all.append([m.slice(AT_XZ, AT_XZ + 8), float(m[2]) if m.size() >= AT_XZ + 8 else 0.0])
	for e: Array in extra:
		all.append([e, INF])
	for i in all.size():
		var flat: Array = all[i][0]
		var ring: Array[Vector2] = []
		if flat.size() >= 8:
			for k in 4:
				ring.append(Vector2(float(flat[2 * k]), float(flat[2 * k + 1])))
		rings.append(ring)
		y1.append(float(all[i][1]))
		if ring.is_empty():
			continue
		var lo := ring[0]
		var hi := ring[0]
		for p: Vector2 in ring:
			lo = lo.min(p)
			hi = hi.max(p)
		for gx in range(floori(lo.x / GRID_M), floori(hi.x / GRID_M) + 1):
			for gz in range(floori(lo.y / GRID_M), floori(hi.y / GRID_M) + 1):
				var key := Vector2i(gx, gz)
				if not cells.has(key):
					cells[key] = []
				(cells[key] as Array).append(i)
	return {"rings": rings, "y1": y1, "cells": cells}


## True when p lies inside the rectangle `ring` by more than `eps` metres from every edge (a negative eps grows the
## rectangle: the recipe's own test uses -CLEAR_GROW so a point a float's width off a neighbour's wall still counts).
static func inside(ring: Array, p: Vector2, eps := INSIDE_EPS) -> bool:
	if ring.size() < 4:
		return false
	var turn := 0.0
	for k in 4:
		turn += (ring[k] as Vector2).cross(ring[(k + 1) % 4])
	var sgn := 1.0 if turn >= 0.0 else -1.0
	for k in 4:
		var a: Vector2 = ring[k]
		var e: Vector2 = (ring[(k + 1) % 4] as Vector2) - a
		if sgn * e.cross(p - a) / maxf(e.length(), 1e-6) <= eps:
			return false
	return true


## The sample points of a bay: its two ends (inset 5 percent) and middle, on the wall and REACH_M out.
static func samples(mid: Vector2, along: Vector2, n: Vector2, w: float) -> Array[Vector2]:
	var out: Array[Vector2] = []
	for s: float in [-0.45, 0.0, 0.45]:
		for d: float in [0.05, REACH_M]:
			out.append(mid + along * (s * w) + n * d)
	return out


## The highest roof of the other masses of `blk` that a bay column's sample points stand in (-INF when none): every
## bay of the column starting under it less ROOF_CLEAR_M is left out. One look per column, not per floor.
static func block_top(blk: Dictionary, own: int, mid: Vector2, along: Vector2, n: Vector2, w: float) -> float:
	var cells: Dictionary = blk.cells
	var top := -INF
	for p: Vector2 in samples(mid, along, n, w):
		for i: int in cells.get(Vector2i(floori(p.x / GRID_M), floori(p.y / GRID_M)), []):
			if i != own and float(blk.y1[i]) > top and inside(blk.rings[i], p, -CLEAR_GROW):
				top = float(blk.y1[i])
	return top


## Whether a bay (bottom at y) is clear of every mass of `blk` but `own`.
static func clear(blk: Dictionary, own: int, mid: Vector2, along: Vector2, n: Vector2, w: float, y: float) -> bool:
	return y >= block_top(blk, own, mid, along, n, w) - ROOF_CLEAR_M


## The bays of every mass of a tile record list, by what draws them: {source: [[12 transform floats, r, g, b, wear], ...]}
## plus counts {masses, bays, byFamily: {K: masses}, bySource: {source: n}, unlaid (bays with no source), blocked (bays
## left out: standing in another mass)}. `families` the masses index's family order; `types` kit_types(); `made` piece
## id -> true; `salt` the tile's seed; `extra` the neighbour tiles' rings near this tile (blocks()).
static func lay(list: Array, families: Array, rows: Dictionary, types: Dictionary, made: Dictionary, salt: int, extra: Array = []) -> Dictionary:
	var groups := {}
	var st := {"masses": 0, "bays": 0, "byFamily": {}, "bySource": {}, "unlaid": 0, "blocked": 0}
	var blk := blocks(list, extra)
	for mi in list.size():
		var m: Array = list[mi]
		if m.size() < AT_XZ + 8:
			continue
		var fi := int(m[0])
		if fi < 0 or fi >= families.size():
			continue
		var fam := str(families[fi])
		var row: Dictionary = rows.get(fam, {})
		if row.is_empty():
			continue
		var seed := salt * 7919 + mi
		var kit := stand_kit(row, seed)
		var col := wall_colour(row, seed)
		var wear := 0.25 + 0.5 * h01(seed, 3, 3, 3)
		var src := {}
		for s: String in SLOTS:
			src[s] = source(row, s, kit, types, made)
		var bl := bays(m, fam, row, seed, blk, mi, st)
		if bl.is_empty():
			continue
		st.masses = int(st.masses) + 1
		st.byFamily[fam] = int(st.byFamily.get(fam, 0)) + 1
		for b: Dictionary in bl:
			var sid := str(src.get(b.slot, ""))
			if sid == "":
				st.unlaid = int(st.unlaid) + 1
				continue
			st.bays = int(st.bays) + 1
			st.bySource[sid] = int(st.bySource.get(sid, 0)) + 1
			if not groups.has(sid):
				groups[sid] = []
			var x: Vector3 = b.x
			var y: Vector3 = b.y
			var z: Vector3 = b.z
			var o: Vector3 = b.o
			(groups[sid] as Array).append([x.x, y.x, z.x, o.x, x.y, y.y, z.y, o.y, x.z, y.z, z.z, o.z, col.r, col.g, col.b, wear])
	return {"groups": groups, "stats": st}

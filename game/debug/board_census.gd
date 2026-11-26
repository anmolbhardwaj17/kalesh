## (P2-362) The shop board census of the live city: debug hook city('boards', {at: [x, z], radiusM, list, facade}). Every
## front board of the streamed tiles (kit_modules.gd PIECES slot front: board, board_tilt, board_lamp, flex, glow) and
## every blade over a shop with its bay's room (the custom data the kit shader reads) and the cells the shader can draw
## on it (board_trades.gd cells_for, the sign_trade table of surface_b.gdshaderinc; P2-434: the one cell picked for it
## when the custom data carries a pick). A front board matches when it has cells and every one of them names its room's
## trade; a blade too (P2-434: no more a business with no shop room over a shop). A sign over a bay with no shop room
## (a window bay, a home) is counted apart. `facade: true` adds the facade census (facade_census.gd: stairs by doors and
## awnings, board twins, boards above the second floor or over no shop, mirrored boards, far shell boards). Reads only.
extends RefCounted

const Rooms := preload("res://world/kits/interior_rooms.gd")
const BoardTrades := preload("res://world/kits/board_trades.gd")
const FacadeCensus := preload("res://debug/facade_census.gd")


## {tableMs (reading the table once), boards, shops, matched, mismatched, noRoom, byKit: {kit: {shops, matched}}, byTrade: {trade: n}, blades: {shops,
## matched, mismatched}, bad: [...], list: [...] (with `list`, every shop sign: {x, y, z, kit, piece, room, group,
## cellTrades, cells: [names]})}
static func run(city: Node, o: Dictionary) -> Dictionary:
	var b: RefCounted = city.get("buildings")
	if b == null or b.get("root") == null:
		return {"ok": false, "error": "city(boards): no buildings system in this city"}
	var lib: RefCounted = b.lib
	var bt: BoardTrades = lib.boards
	var names := _names()
	var at: Variant = o.get("at", null)
	var r2 := float(o.get("radiusM", 0.0))
	r2 *= r2
	# what the table costs the boot: one more read of board_trades.json (the module library reads it once)
	var t0 := Time.get_ticks_usec()
	BoardTrades.new()
	var table_ms := float(Time.get_ticks_usec() - t0) / 1000.0
	var rep := {"tableMs": snappedf(table_ms, 0.01), "boards": 0, "shops": 0, "matched": 0, "mismatched": 0, "noRoom": 0, "byKit": {}, "byTrade": {}, "bad": [], "list": [],
		"blades": {"shops": 0, "matched": 0, "mismatched": 0}}
	for n: Node in (b.root as Node).get_children():
		var mmi := n as MultiMeshInstance3D
		if mmi == null or not mmi.has_meta("module") or mmi.multimesh == null:
			continue
		var mid := str(mmi.get_meta("module"))
		var piece := mid.get_slice(".", 1)
		var blade := piece == "blade"
		if not BoardTrades.FRONT.has(piece) and not blade:
			continue
		var kit := str(lib.kit_of.get(mid, mid.get_slice(".", 0)))
		var grp: int = BoardTrades.BLADE if blade else int(BoardTrades.FRONT[piece])
		var mm := mmi.multimesh
		for i in mm.instance_count:
			var p := mmi.global_transform * mm.get_instance_transform(i).origin
			if at is Array and r2 > 0.0 and Vector2(p.x - float(at[0]), p.z - float(at[1])).length_squared() > r2:
				continue
			var room := int(Rooms.decode(mm.get_instance_custom_data(i).a)[1])
			var trade: String = Rooms.ROOMS[room] if room >= 0 and room < Rooms.ROOMS.size() else ""
			if blade:
				# a blade over a door bay (no room) names whatever it likes: only the blades over shops count
				if trade == "" or trade == "home":
					continue
			else:
				rep.boards = int(rep.boards) + 1
				if trade == "" or trade == "home":
					rep.noRoom = int(rep.noRoom) + 1
					continue
			var res := bt.cells_for(kit, grp, room)
			var g: int = res[0]
			var pick := Rooms.pick_of(mm.get_instance_custom_data(i).a)
			if pick >= 0 and pick < (res[1] as Array).size():
				res = [g, [res[1][pick]]]
			var cell_trades := []
			var cell_names := []
			for c: int in res[1]:
				cell_trades.append(str(bt.cells[kit][BoardTrades.GROUPS[g]][c]))
				cell_names.append(str((names.get(kit, {}) as Dictionary).get("%d:%d" % [g, c], "?")))
			var ok := not cell_trades.is_empty()
			for t: String in cell_trades:
				if t != trade:
					ok = false
			var row := {"x": snappedf(p.x, 0.01), "y": snappedf(p.y, 0.01), "z": snappedf(p.z, 0.01), "kit": kit, "piece": piece, "room": trade,
				"group": BoardTrades.GROUPS[g], "cellTrades": cell_trades, "cells": cell_names}
			if o.get("list", false):
				(rep.list as Array).append(row)
			if blade:
				var bl: Dictionary = rep.blades
				bl.shops = int(bl.shops) + 1
				bl[("matched" if ok else "mismatched")] = int(bl["matched" if ok else "mismatched"]) + 1
				if not ok and (rep.bad as Array).size() < 20:
					(rep.bad as Array).append(row)
				continue
			rep.shops = int(rep.shops) + 1
			var bk: Dictionary = rep.byKit.get(kit, {"shops": 0, "matched": 0})
			bk.shops = int(bk.shops) + 1
			rep.byTrade[trade] = int(rep.byTrade.get(trade, 0)) + 1
			if ok:
				rep.matched = int(rep.matched) + 1
				bk.matched = int(bk.matched) + 1
			else:
				rep.mismatched = int(rep.mismatched) + 1
				if (rep.bad as Array).size() < 20:
					(rep.bad as Array).append(row)
			rep.byKit[kit] = bk
	if o.get("facade", false):
		var t1 := Time.get_ticks_usec()
		rep["facade"] = FacadeCensus.run(b, at, sqrt(r2), city)
		rep["shells"] = FacadeCensus.shells(b, at, sqrt(r2))
		rep["facadeMs"] = snappedf(float(Time.get_ticks_usec() - t1) / 1000.0, 0.1)
	return {"ok": true, "result": rep}


## kit -> "group:cell" -> the Latin name on that cell (boards.json), for reading the census
static func _names() -> Dictionary:
	var out := {}
	var f := FileAccess.open("res://world/kits/textures/boards.json", FileAccess.READ)
	if f == null:
		return out
	var d: Variant = JSON.parse_string(f.get_as_text())
	if not d is Dictionary:
		return out
	for kit: String in d.kits:
		var m := {}
		for c: Dictionary in d.kits[kit].cells:
			var gi := BoardTrades.GROUPS.find(str(c.group))
			if gi >= 0:
				m["%d:%d" % [gi, int(c.cell)]] = str((c.get("text", {}) as Dictionary).get("latn", ""))
		out[kit] = m
	return out

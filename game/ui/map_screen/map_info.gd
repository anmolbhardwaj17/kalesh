## The map screen's debug read (hud('map'), docs/GAME_HOOKS.md; P2-1070, split out of map_screen.gd in P2-1102): the
## screen's state, every marker's world and screen place, the legend's rows, the district list and the exploring
## layer (place card, custom markers).
extends RefCounted

const Model := preload("res://ui/map_screen/map_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")


static func _rect(c: Control) -> Array:
	var r := c.get_global_rect()
	return [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)]


## hud('map'): the screen's state, every marker's world and screen place, the legend's rows and the district list.
static func of(s: Node) -> Dictionary:
	var clock: Node = s.get_node_or_null("/root/SimClock")
	var legend := []
	for row: String in s._rows:
		legend.append({"row": row, "shown": bool(s.model.shown[row]), "only": s.model.is_only(row), "text": (s._rows[row].toggle as Button).text,
			"rect": _rect(s._rows[row].toggle), "onlyRect": _rect(s._rows[row].only)})
	var counts := {}
	for k in ["missions", "landmarks", "districts", "marks"]:
		counts[k] = (s.view.get(k, []) as Array).size() if s.is_open else 0
	counts["waypoint"] = 1 if s.is_open and s.view.get("waypoint") != null else 0
	counts["player"] = 1 if s.is_open and s.view.get("player") != null else 0
	var dl := []
	for d: Dictionary in Model.district_list(s.data.districts, s._open_codes()):
		dl.append({"code": d.code, "name": Words.word(str(d.name)), "open": d.open, "act": d.act,
			"reason": "" if d.open else Words.word(str(d.reason))})
	var ir: Rect2 = s.model.image_rect()
	var v: Dictionary = s.view.duplicate()
	v.erase("route")
	var g: Node = s._gps()
	return {
		"open": s.is_open, "opens": s.opens, "openMs": snappedf(s.open_ms, 0.01), "openFrames": s.open_frames, "openWorkMs": snappedf(s.open_work_ms, 0.01), "canOpen": s.can_open(),
		"held": bool(clock.held()) if clock != null else false, "simT": float(clock.t) if clock != null else 0.0,
		"zoomStep": s.model.zoom_i, "zoom": Model.ZOOMS[s.model.zoom_i], "scale": snappedf(s.model.scale(), 0.00001),
		"centre": [s.model.centre.x, s.model.centre.y], "area": [s.model.area.position.x, s.model.area.position.y, s.model.area.size.x, s.model.area.size.y],
		"imageRect": [ir.position.x, ir.position.y, ir.size.x, ir.size.y], "image": [s.model.image_size.x, s.model.image_size.y],
		"filters": s.model.shown.duplicate(), "counts": counts, "markers": v, "routePoints": (s.view.get("route", PackedVector2Array()) as PackedVector2Array).size(),
		"legend": legend, "nextRect": _rect(s._next), "note": s._note.text, "districts": dl, "lead": s.lead, "clicks": s.clicks, "lastClick": s.last_click,
		"target": {"on": g.target != Vector3.INF, "kind": str(g.kind), "lengthM": (g.route as Dictionary).get("lengthM") if not (g.route as Dictionary).is_empty() else null} if g != null else null,
		"hudCovered": s._root.is_visible_in_tree(), "errors": s.data.errors, "cal": s.data.cal, "openedFrom": s.opened_from, "explore": s.explore.info(),
	}

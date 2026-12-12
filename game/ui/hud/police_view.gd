## The police search as the HUD draws it (P2-1167; DEFERRED.md 'Wanted HUD', HUD_GTA6_REFERENCE.md sections 2 and 4):
## read only from the wanted runtime (game/police/wanted_runtime.gd, group "wanted_runtime"), never written.
##   read     {level, state, centre (world plan x, z), radius_m, seen: [{id, kind, at (world plan)}]}: the search circle
##            round the last seen place (the core's centre in block metres taken to world metres through its frame)
##            and the police units that see the player now; {"level": 0} with no runtime or no level
##   search   on the minimap (Search, under the roads in the map's world frame): a soft red fill over the whole circle
##            (the GTA VI red search area); over the roads (Dots) a ring at its edge, red and police blue in turn, on a
##            halo dark by day and light at night, so the player sees where the circle ends (M04 beat 5)
##   dots     (Dots, over the roads, under the marks and the arrow) a seen unit: a small disc flashing red and blue
##            with a dark rim, pushed to the arrow disc's rim on its bearing when under it; a unit that does not see
##            the player is never drawn (no radar)
##   compass  the letters take the red and blue in turn while the level is above 0 (compass.gd tint)
##   map      the map screen (grey look) draws the same circle: a red fill and a red ring (map_draw.gd)
## The flash runs on the HUD's sim time (hud.gd steps it), so a still at a sim time is the same on every run.
extends RefCounted

const RED := Color("#E8333A")
const BLUE := Color("#5C9BFF")
## The search fill (alpha by day, at night), the ring's width, its halo's width each side and alpha (dark by day, light
## at night) (px at 1080p).
const FILL_DAY := 0.2
const FILL_NIGHT := 0.16
const RING_PX := 3.5
const RING_DARK_PX := 1.2
const RING_DARK_A := 0.45
const RING_LIGHT_A := 0.55
## A seen unit's dot (radius px at 1080p) and the red and blue period (s): red for the first half, blue the second.
const DOT_R := 5.5
const FLASH_S := 0.8
## The compass letters' tint strength while wanted.
const COMPASS_A := 0.9


## The search circle and the seen units now; {"level": 0} with none.
static func read(tree: SceneTree) -> Dictionary:
	var r: Node = tree.get_first_node_in_group("wanted_runtime") if tree != null else null
	if r == null or not ("core" in r) or r.core == null:
		return {"level": 0}
	var core: RefCounted = r.core
	var lv := int(core.level())
	if lv <= 0:
		return {"level": 0}
	var c: Dictionary = core.circle()
	var cen: Dictionary = c.get("centre", {})
	var w := Vector2(float(cen.get("x", 0.0)), float(cen.get("z", 0.0)))
	var fr: Variant = core.get("frame")
	if str(cen.get("block", "")) != "" and fr != null:
		var b: Dictionary = fr.block_to_world(str(cen.block), w.x, w.y)
		w = Vector2(float(b.x), float(b.z))
	var seen := []
	for u: Dictionary in r.units:
		if bool(u.get("sees", false)):
			var e: Vector3 = u.eye
			seen.append({"id": str(u.id), "kind": str(u.kind), "at": Vector2(e.x, e.z)})
	return {"level": lv, "state": str(core.state()), "centre": w, "radius_m": float(c.get("radius", 0.0)), "seen": seen}


## Red or blue at sim time t (red the first half of each FLASH_S).
static func flash(t: float) -> Color:
	return RED if fposmod(t, FLASH_S) < FLASH_S * 0.5 else BLUE


## The compass letters' tint: the flash while wanted, none at 0.
static func compass_tint(p: Dictionary, t: float) -> Color:
	if int(p.get("level", 0)) <= 0:
		return Color(0, 0, 0, 0)
	return Color(flash(t), COMPASS_A)


## The circle on the minimap in map px (Mini.search_px).
static func search_px(p: Dictionary, xf: Transform2D, px_per_m: float) -> Dictionary:
	return Mini.search_px(p, xf, px_per_m)


## The seen units' dots in map px (Mini.dots_px).
static func dots_px(p: Dictionary, xf: Transform2D, size: Vector2, k: float, arrow := Vector2.INF, clear := 0.0) -> Array:
	return Mini.dots_px(p, xf, size, k, arrow, clear)


## The circle in map screen px (map_screen.gd's world to screen callable): {world, radiusM, screen, radiusPx}, or null.
static func map_search(tree: SceneTree, to_screen: Callable) -> Variant:
	var p := read(tree)
	if int(p.level) <= 0:
		return null
	var c: Vector2 = p.centre
	var s: Vector2 = to_screen.call(c)
	var e: Vector2 = to_screen.call(c + Vector2(float(p.radius_m), 0.0))
	return {"level": p.level, "world": [snappedf(c.x, 0.01), snappedf(c.y, 0.01)], "radiusM": p.radius_m, "screen": [s.x, s.y],
		"radiusPx": s.distance_to(e)}


## Draws the map screen's search circle (grey look: a red fill and ring; `off` the map view's offset).
static func draw_map(c: CanvasItem, v: Variant, off: Vector2, k: float) -> void:
	if not (v is Dictionary):
		return
	var q := Vector2(v.screen[0], v.screen[1]) + off
	var rr := float(v.radiusPx)
	c.draw_circle(q, rr, Color(RED, 0.22))
	c.draw_arc(q, rr, 0.0, TAU, 128, Color(0.05, 0.05, 0.06, 0.6), 4.5 * k, true)
	c.draw_arc(q, rr, 0.0, TAU, 128, RED, 2.5 * k, true)


## The search fill and ring, a child of the minimap's World node (drawn in world plan metres under the map's frame).
class Search extends Node2D:
	var centre := Vector2.INF
	var radius_m := 0.0
	var px_per_m := 1.0
	var k := 1.0
	var day := 1.0
	var t := 0.0

	func _draw() -> void:
		if centre.x >= INF or radius_m <= 0.0:
			return
		draw_circle(centre, radius_m, Color(RED, lerpf(FILL_NIGHT, FILL_DAY, day)))


## The circle's ring and the seen units' dots over the roads (map px, inside the clipped frame; reader 2026-12-12: the
## ring over the roads so a main road never hides it, on a halo, dark by day and light at night, so its red beat holds
## on the red fill).
class Dots extends Control:
	var dots: Array = []
	var ring_at := Vector2.INF
	var ring_r := 0.0
	var day := 1.0
	var k := 1.0
	var t := 0.0

	func _draw() -> void:
		var col := RED if fposmod(t, FLASH_S) < FLASH_S * 0.5 else BLUE
		var halo := Color(0.05, 0.05, 0.06, RING_DARK_A).lerp(Color(1, 1, 1, RING_LIGHT_A), 1.0 - day)
		if ring_at.x < INF and ring_r > 0.0:
			var segs := clampi(int(ring_r * 0.5), 48, 256)
			draw_arc(ring_at, ring_r, 0.0, TAU, segs, halo, (RING_PX + RING_DARK_PX * 2.0) * k, true)
			draw_arc(ring_at, ring_r, 0.0, TAU, segs, col, RING_PX * k, true)
		for d: Dictionary in dots:
			var q: Vector2 = d.pos
			draw_circle(q, (DOT_R + 1.6) * k, halo if day < 0.5 else Color(0.05, 0.05, 0.06, 0.75))
			draw_circle(q, DOT_R * k, col)


## The minimap's police layer (minimap.gd): the Search node under its World, the Dots over the roads, what was drawn.
class Mini extends RefCounted:
	## police_view.gd read() of this frame (hud.gd), the HUD's sim time for the flash.
	var read := {}
	var t := 0.0
	## The circle drawn {centre, radius_px} (map px) and the seen units' dots [{id, kind, pos}] (map px).
	var search := {}
	var dots: Array = []
	var _search: Search
	var _dots: Dots

	func add_search(world: Node2D) -> void:
		_search = Search.new()
		_search.name = "Search"
		world.add_child(_search)

	func add_dots(frame: Control) -> void:
		_dots = Dots.new()
		_dots.name = "Police"
		_dots.mouse_filter = Control.MOUSE_FILTER_IGNORE
		frame.add_child(_dots)

	## The circle on the minimap in map px: {centre, radius_px} from the map's frame (uniform scale), or {} with none.
	static func search_px(p: Dictionary, xf: Transform2D, px_per_m: float) -> Dictionary:
		if int(p.get("level", 0)) <= 0 or not p.has("centre"):
			return {}
		return {"centre": xf * (p.centre as Vector2), "radius_px": float(p.radius_m) * px_per_m}


	## The seen units' dots in map px: [{id, kind, pos, at (the true map point), pushed (px)}], only those inside the
	## map rect (grown by the dot); a dot under the arrow's disc (`arrow`, clearance `clear` px) is pushed out to its
	## rim along the same bearing, so an officer a few metres away still shows (and shows which side he is on).
	static func dots_px(p: Dictionary, xf: Transform2D, size: Vector2, k: float, arrow := Vector2.INF, clear := 0.0) -> Array:
		var out := []
		var r := Rect2(Vector2.ZERO, size).grow(DOT_R * k)
		for u: Dictionary in p.get("seen", []):
			var at: Vector2 = xf * (u.at as Vector2)
			if not r.has_point(at):
				continue
			var q := at
			if arrow.x < INF and clear > 0.0 and q.distance_to(arrow) < clear:
				var d := q - arrow
				q = arrow + (d.normalized() if d.length() > 0.01 else Vector2.UP) * clear
			out.append({"id": u.id, "kind": u.kind, "pos": q, "at": at, "pushed": q.distance_to(at)})
		return out

	func wanted() -> bool:
		return int(read.get("level", 0)) > 0

	## One frame in the map's frame xf (world plan metres to map px).
	func show(xf: Transform2D, px_per_m: float, size: Vector2, k: float, day: float, arrow := Vector2.INF, disc := 0.0) -> void:
		search = search_px(read, xf, px_per_m)
		dots = dots_px(read, xf, size, k, arrow, disc + (DOT_R + 2.0) * k if disc > 0.0 else 0.0)
		if _search == null:
			return
		_search.centre = read.centre if not search.is_empty() else Vector2.INF
		_search.radius_m = float(read.get("radius_m", 0.0))
		_search.px_per_m = px_per_m
		_search.k = k
		_search.day = day
		_search.t = t
		_search.queue_redraw()
		_dots.size = size
		_dots.dots = dots
		_dots.ring_at = search.centre if not search.is_empty() else Vector2.INF
		_dots.ring_r = float(search.get("radius_px", 0.0))
		_dots.day = day
		_dots.k = k
		_dots.t = t
		_dots.queue_redraw()

	## The level cleared (hud.gd set_wanted at 0, on the wanted runtime's tick): the circle and the dots go at once.
	func clear() -> void:
		read = {}
		search = {}
		dots = []
		if _search != null:
			_search.centre = Vector2.INF
			_search.queue_redraw()
			_dots.dots = []
			_dots.ring_at = Vector2.INF
			_dots.queue_redraw()

	## {level, state, world [x, z] (the centre), radiusM, centrePx, radiusPx, ring (its colour now), seenBy}, or null.
	func search_info() -> Variant:
		if search.is_empty():
			return null
		var c: Vector2 = read.centre
		return {"level": read.level, "state": read.state, "world": [snappedf(c.x, 0.01), snappedf(c.y, 0.01)], "radiusM": read.radius_m,
			"centrePx": [snappedf(search.centre.x, 0.1), snappedf(search.centre.y, 0.1)], "radiusPx": snappedf(float(search.radius_px), 0.01),
			"ring": (RED if fposmod(t, FLASH_S) < FLASH_S * 0.5 else BLUE).to_html(false),
			"seenBy": (read.seen as Array).map(func(u: Dictionary) -> String: return str(u.id))}

	## [{id, kind, pos [x, y] map px}] of the dots drawn.
	func dots_info() -> Array:
		return dots.map(func(d: Dictionary) -> Dictionary: return {"id": d.id, "kind": d.kind, "pos": [snappedf(d.pos.x, 0.1), snappedf(d.pos.y, 0.1)],
			"at": [snappedf(d.at.x, 0.1), snappedf(d.at.y, 0.1)], "pushedPx": snappedf(float(d.pushed), 0.1)})

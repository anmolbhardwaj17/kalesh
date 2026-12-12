## The grey minimap's logic (P2-1068, GAMEPLAY_TRACK.md GP-5 and section 5.2; HUD.md "Minimap"). Pure: no node, no
## scene. The view (minimap.gd) feeds it readings and steps it on the sim clock; the tests drive it straight.
##   setting         Dynamic (default), On or Off, from game/data/hud.json `minimap` (load_config, validate)
##   seen(busy...)   one reading a tick: in a vehicle, on a mission, a target set, hurt now; Dynamic hides the map on
##                   foot after HIDE_S of calm with no target and shows it at once when any of those comes back
##   peek()          the minimap_peek key: shown for PEEK_S whatever Dynamic says (Off stays off)
##   step(dt)        counts the timers and eases the zoom (sim seconds)
## Statics: the zoom radius for a speed, the map frame (world plan to map px with the map's up), the blip clamped to
## the edge, the route left from the player, the distance readout. World plan: east +X, north -Z (compass radians,
## 0 north, clockwise). Map px: x right, y down; never mirrored (east is right when north is up).
extends RefCounted

const SETTINGS := ["dynamic", "on", "off"]
## Defaults; game/data/hud.json `minimap` overrides each.
const DEFAULTS := {"visibility": "dynamic", "hideAfterS": 8.0, "peekS": 5.0, "radiusFootM": 80.0, "radiusMaxM": 320.0,
	"radiusMaxKmh": 120.0, "zoomEaseS": 0.6, "arrowAt": 0.75, "blurPx": 14.0}
## The road colours of the frosted panel (P2-1119; multiplied by each class's grey in minimap.gd): near white by day,
## a slate grey with a hint of violet by night, eased with the look kit's day amount (hud_style.gd day_amount).
const ROAD_DAY := Color(0.95, 0.95, 0.96)
const ROAD_NIGHT := Color(0.42, 0.41, 0.50)

var visibility := "dynamic"
var hide_after_s := 8.0
var peek_s := 5.0
var radius_foot := 80.0
var radius_max := 320.0
var radius_max_kmh := 120.0
var zoom_ease_s := 0.6
## The player arrow's height on the map (a share of the height from the top; P2-1119, about 75 percent as in GTA VI)
## and the frosted glass's blur radius (px at 1080p).
var arrow_at := 0.75
var blur_px := 14.0

## Seconds of calm on foot with no target (Dynamic hides the map at hide_after_s).
var calm_t := 0.0
var busy := true
var peek_left := 0.0
## The shown zoom radius (m from the player to the map's top and bottom edge), eased toward the speed's radius.
var radius := 80.0
var radius_goal := 80.0
## Why it shows or hides now (vehicle, mission, target, hurt, peek, calm, on, off, calm_hidden).
var why := "calm"


## Reads the `minimap` block of a hud.json dictionary; answers the problems found ([] when good).
func load_config(cfg: Dictionary) -> Array[String]:
	var errs := validate(cfg)
	if not errs.is_empty():
		return errs
	var m: Dictionary = cfg.get("minimap", {})
	visibility = str(m.get("visibility", DEFAULTS.visibility))
	hide_after_s = float(m.get("hideAfterS", DEFAULTS.hideAfterS))
	peek_s = float(m.get("peekS", DEFAULTS.peekS))
	radius_foot = float(m.get("radiusFootM", DEFAULTS.radiusFootM))
	radius_max = float(m.get("radiusMaxM", DEFAULTS.radiusMaxM))
	radius_max_kmh = float(m.get("radiusMaxKmh", DEFAULTS.radiusMaxKmh))
	zoom_ease_s = float(m.get("zoomEaseS", DEFAULTS.zoomEaseS))
	arrow_at = float(m.get("arrowAt", DEFAULTS.arrowAt))
	blur_px = float(m.get("blurPx", DEFAULTS.blurPx))
	radius = radius_foot
	radius_goal = radius_foot
	return errs


## The problems of a hud.json dictionary's `minimap` block: a known setting, positive times, radii that grow with speed.
static func validate(cfg: Dictionary) -> Array[String]:
	var errs: Array[String] = []
	var m: Variant = cfg.get("minimap", {})
	if not (m is Dictionary):
		return ["minimap must be an object"]
	for k: String in (m as Dictionary).keys():
		if not DEFAULTS.has(k) and not k.begins_with("_"):
			errs.append("minimap.%s is not a known key" % k)
	var vis := str(m.get("visibility", DEFAULTS.visibility))
	if not vis in SETTINGS:
		errs.append("minimap.visibility must be one of %s (got %s)" % [SETTINGS, vis])
	for k: String in ["hideAfterS", "peekS", "radiusFootM", "radiusMaxM", "radiusMaxKmh", "blurPx"]:
		var v: Variant = m.get(k, DEFAULTS[k])
		if not (v is float or v is int) or float(v) <= 0.0:
			errs.append("minimap.%s must be a number above 0 (got %s)" % [k, v])
	var aa: Variant = m.get("arrowAt", DEFAULTS.arrowAt)
	if not (aa is float or aa is int) or float(aa) < 0.5 or float(aa) > 0.9:
		errs.append("minimap.arrowAt must be a number from 0.5 to 0.9 (got %s)" % [aa])
	if errs.is_empty() and float(m.get("radiusMaxM", DEFAULTS.radiusMaxM)) < float(m.get("radiusFootM", DEFAULTS.radiusFootM)):
		errs.append("minimap.radiusMaxM must be at least radiusFootM")
	return errs


func set_visibility(v: String) -> bool:
	if not v in SETTINGS:
		return false
	visibility = v
	return true


## One reading a tick: busy is any of in a vehicle, on a mission, a target set, hurt now, wanted (P2-1167: the search
## circle) (Dynamic shows the map).
func seen(in_vehicle: bool, on_mission: bool, has_target: bool, hurt: bool, speed_kmh: float, wanted := false) -> void:
	busy = in_vehicle or on_mission or has_target or hurt or wanted
	if busy:
		calm_t = 0.0
		why = "wanted" if wanted else ("vehicle" if in_vehicle else ("mission" if on_mission else ("target" if has_target else "hurt")))
	radius_goal = radius_for(speed_kmh if in_vehicle else 0.0)


func peek() -> void:
	peek_left = peek_s


func step(dt: float) -> void:
	if not busy:
		calm_t += dt
	peek_left = maxf(0.0, peek_left - dt)
	# eases the radius toward the goal (time constant zoom_ease_s; an exact first-order step)
	var a := 1.0 - exp(-dt / maxf(0.001, zoom_ease_s))
	radius = lerpf(radius, radius_goal, a)


## True when the map shows now.
func visible() -> bool:
	match visibility:
		"off":
			why = "off"
			return false
		"on":
			why = "on"
			return true
	if busy:
		return true
	if peek_left > 0.0:
		why = "peek"
		return true
	if calm_t < hide_after_s:
		why = "calm"
		return true
	why = "calm_hidden"
	return false


## The zoom radius for a speed: radius_foot at rest and on foot, growing in line to radius_max at radius_max_kmh.
func radius_for(kmh: float) -> float:
	var k := clampf(absf(kmh) / radius_max_kmh, 0.0, 1.0)
	return lerpf(radius_foot, radius_max, k)


## --- the map frame ------------------------------------------------------------------------------------------------

## The map's up as a compass angle: the vehicle's heading in a vehicle, north (0) on foot (owner Q3 A).
static func up_angle(in_vehicle: bool, heading: float) -> float:
	return wrapf(heading, -PI, PI) if in_vehicle and is_finite(heading) else 0.0


## Map px per metre for a map of `size` px and a radius (half the short side is the radius).
static func px_per_m(size: Vector2, radius_m: float) -> float:
	return minf(size.x, size.y) * 0.5 / maxf(1.0, radius_m)


## The world plan to map px transform: the player at `centre`, the map's up the compass angle `up`, `s` px per metre.
## A world point (x, z) maps to centre + ((x, z) - player) rotated by -up, times s.
static func frame(player: Vector2, up: float, s: float, centre: Vector2) -> Transform2D:
	return Transform2D(-up, Vector2(s, s), 0.0, centre) * Transform2D(0.0, -player)


static func to_map(xf: Transform2D, world: Vector2) -> Vector2:
	return xf * world


## The compass angle the map's up points at in the world (read back from a frame; the check of the heading-up rule).
static func up_of(xf: Transform2D) -> float:
	var w := xf.basis_xform_inv(Vector2(0, -1))
	return atan2(w.x, -w.y)


## A point clamped to the edge of a rect inset by `inset` along the ray from the rect's centre: {pos, clamped}.
static func clamp_to_edge(p: Vector2, rect: Rect2, inset: float) -> Dictionary:
	var r := rect.grow(-inset)
	if r.has_point(p):
		return {"pos": p, "clamped": false}
	var c := r.get_center()
	var d := p - c
	var hx := r.size.x * 0.5
	var hy := r.size.y * 0.5
	var k := 1.0
	if absf(d.x) > 1e-6:
		k = minf(k, hx / absf(d.x))
	if absf(d.y) > 1e-6:
		k = minf(k, hy / absf(d.y))
	return {"pos": c + d * k, "clamped": true}


## The distance readout's place (P2-1119; R-063 kept): small white text inside the panel, always at the left (never
## the other corner): the top row, unless it covers the blip (a circle of radius `blip_r` at `blip`, Vector2.INF for
## none) or one of `others` ([[centre, r]], the north disc); then a row down, then just under the blip; when every
## left place is covered the text stays on the top row over the blip (the text draws above the marks). Answers the
## text's top left corner (map px).
static func readout_at(map: Vector2, pill: Vector2, blip: Vector2, blip_r: float, pad: float, others: Array = []) -> Vector2:
	var spots: Array[Vector2] = [Vector2(pad, pad), Vector2(pad, pad + pill.y + pad * 0.5)]
	if blip.x < INF:
		spots.append(Vector2(pad, blip.y + blip_r + pad * 0.5))
	for p in spots:
		if p.y + pill.y > map.y:
			continue
		var r := Rect2(p, pill)
		if readout_overlap(r, blip, blip_r) > 0.0:
			continue
		var clear := true
		for o: Array in others:
			if readout_overlap(r, o[0], float(o[1])) > 0.0:
				clear = false
		if clear:
			return p
	return spots[0]


## The overlap (px of area) between the readout pill and the blip's square around its circle (0 when apart).
static func readout_overlap(pill: Rect2, blip: Vector2, blip_r: float) -> float:
	if blip.x >= INF:
		return 0.0
	var i := pill.intersection(Rect2(blip - Vector2(blip_r, blip_r), Vector2(blip_r, blip_r) * 2.0))
	return i.get_area() if pill.intersects(Rect2(blip - Vector2(blip_r, blip_r), Vector2(blip_r, blip_r) * 2.0)) else 0.0


## --- the frosted panel (P2-1119) -------------------------------------------------------------------------------
## The player arrow's place: the middle of the width, `at` of the height from the top.
static func arrow_point(size: Vector2, at: float) -> Vector2:
	return Vector2(size.x * 0.5, size.y * at)


## The signed distance from a point to a rounded rectangle (px; negative inside).
static func rounded_sdf(p: Vector2, rect: Rect2, r: float) -> float:
	var h := rect.size * 0.5
	var rr := minf(r, minf(h.x, h.y))
	var q := (p - rect.get_center()).abs() - (h - Vector2(rr, rr))
	return Vector2(maxf(q.x, 0.0), maxf(q.y, 0.0)).length() + minf(maxf(q.x, q.y), 0.0) - rr


## Where the ray from `origin` (inside) along `dir` crosses the rounded rectangle's edge (the north disc's place).
static func edge_point(origin: Vector2, dir: Vector2, rect: Rect2, r: float) -> Vector2:
	var d := dir.normalized()
	if d == Vector2.ZERO:
		return origin
	var lo := 0.0
	var hi := rect.size.length() + origin.distance_to(rect.get_center())
	for i in 40:
		var mid := (lo + hi) * 0.5
		if rounded_sdf(origin + d * mid, rect, r) < 0.0:
			lo = mid
		else:
			hi = mid
	return origin + d * ((lo + hi) * 0.5)


## World north (-Z, plan (0, -1)) as a unit direction in map px for a frame.
static func north_dir(xf: Transform2D) -> Vector2:
	return xf.basis_xform(Vector2(0, -1)).normalized()


## A map px direction as a bearing in degrees clockwise from the map's up (-180 to 180).
static func bearing_deg(v: Vector2) -> float:
	return rad_to_deg(atan2(v.x, -v.y))


## The road colour of the frosted panel for a day amount (1 day, 0 night).
static func road_tint(day: float) -> Color:
	return ROAD_NIGHT.lerp(ROAD_DAY, clampf(day, 0.0, 1.0))


## --- the route ----------------------------------------------------------------------------------------------------

## The nearest point of a plan polyline to `at`: {along (m from the start), off (m), i (segment)}.
static func project(pts: PackedVector2Array, at: Vector2) -> Dictionary:
	var best := INF
	var along := 0.0
	var bi := 0
	var run := 0.0
	for i in pts.size() - 1:
		var a := pts[i]
		var ab := pts[i + 1] - a
		var l2 := ab.length_squared()
		var seg := sqrt(l2)
		var f := clampf((at - a).dot(ab) / l2, 0.0, 1.0) if l2 > 1e-9 else 0.0
		var d := at.distance_to(a + ab * f)
		if d < best:
			best = d
			along = run + seg * f
			bi = i
		run += seg
	return {"along": along, "off": best if best < INF else 0.0, "i": bi}


static func length_of(pts: PackedVector2Array) -> float:
	var n := 0.0
	for i in pts.size() - 1:
		n += pts[i].distance_to(pts[i + 1])
	return n


## The route from the player's nearest point on it to its end: the points left, starting at that point.
static func route_left(pts: PackedVector2Array, at: Vector2) -> PackedVector2Array:
	var out := PackedVector2Array()
	if pts.size() < 2:
		return out
	var pr := project(pts, at)
	var i: int = pr.i
	var a := pts[i]
	var ab := pts[i + 1] - a
	var l2 := ab.length_squared()
	var f := clampf((at - a).dot(ab) / l2, 0.0, 1.0) if l2 > 1e-9 else 0.0
	out.append(a + ab * f)
	for j in range(i + 1, pts.size()):
		out.append(pts[j])
	return out


## The metres left along the route from the player's nearest point on it.
static func distance_left(pts: PackedVector2Array, at: Vector2) -> float:
	return length_of(route_left(pts, at))


## The distance readout: metres to the nearest 10 m under 1 km, km with two decimals from 1 km.
static func fmt_distance(m: float) -> String:
	if m < 995.0:
		return "%d m" % int(round(maxf(0.0, m) / 10.0) * 10)
	return "%.2f km" % (m / 1000.0)


## The next turn along a plan polyline from its start: the first point within `range_m` where the way bends more than
## `bend_deg` from the way at the start (measured over `step_m`): {dir (-1 left, 1 right, 0 none), at (m)}. The same
## sign in world plan (x, z) and in map px (x, y down): a right turn is a positive cross product in both.
static func next_turn(pts: PackedVector2Array, range_m: float, bend_deg := 40.0, step_m := 5.0) -> Dictionary:
	var total := length_of(pts)
	if total < step_m * 2.0:
		return {"dir": 0, "at": -1.0}
	var d0 := _dir_at(pts, step_m * 0.5, step_m)
	var d := step_m
	while d <= minf(range_m, total - step_m):
		var di := _dir_at(pts, d, step_m)
		var ang := rad_to_deg(absf(d0.angle_to(di)))
		if ang > bend_deg:
			return {"dir": 1 if d0.cross(di) > 0.0 else -1, "at": d}
		d += step_m
	return {"dir": 0, "at": -1.0}


static func _point_at(pts: PackedVector2Array, d: float) -> Vector2:
	var run := 0.0
	for i in pts.size() - 1:
		var seg := pts[i].distance_to(pts[i + 1])
		if run + seg >= d and seg > 1e-9:
			return pts[i].lerp(pts[i + 1], (d - run) / seg)
		run += seg
	return pts[pts.size() - 1]


static func _dir_at(pts: PackedVector2Array, d: float, step_m: float) -> Vector2:
	return (_point_at(pts, d + step_m * 0.5) - _point_at(pts, maxf(0.0, d - step_m * 0.5))).normalized()


## --- the route line and the marks (P2-1120, the owner's GTA VI minimap image) ------------------------------------
## The route fades out toward the player over about the last third of a drawn route (reader 2026-12-11): alpha 0 within
## ROUTE_FADE_PX.x of the arrow (px at 1080p; just outside the arrow disc), full from ROUTE_FADE_PX.y on, the share
## between to the power ROUTE_FADE_POW (minimap_route.gdshader draws the same curve).
const ROUTE_FADE_PX := Vector2(14.0, 74.0)
const ROUTE_FADE_POW := 1.6
## "Within 30 px of the arrow" and "mid route" of the acceptance (px at 1080p).
const NEAR_PX := 30.0


## The route's alpha at `d_px` from the arrow (px at the HUD scale `k`).
static func route_alpha(d_px: float, k := 1.0) -> float:
	return pow(clampf((d_px - ROUTE_FADE_PX.x * k) / ((ROUTE_FADE_PX.y - ROUTE_FADE_PX.x) * k), 0.0, 1.0), ROUTE_FADE_POW)


## The drawn route's look read back (map px): walks the polyline in `step` px; a sample is on the panel when it is
## `inner` px or more inside the rounded rectangle. Answers {visiblePx (the first run on the panel), nearMax (the
## highest alpha within NEAR_PX of the arrow), mid {pos, normal, alpha, d} (half way along that run), near {pos,
## normal, alpha, d} (the sample closest to 26 px from the arrow, or null), nears (every sample 18 to 30 px from the
## arrow, for a pixel read clear of the marks)}.
static func route_look(pts: PackedVector2Array, arrow: Vector2, rect: Rect2, corner: float, inner: float, k := 1.0, step := 2.0) -> Dictionary:
	var run: Array = []
	var near_max := 0.0
	var near: Variant = null
	var nears: Array = []
	var ended := false
	for i in pts.size() - 1:
		var a := pts[i]
		var b := pts[i + 1]
		var l := a.distance_to(b)
		if l < 1e-6:
			continue
		var f := (b - a) / l
		var n := Vector2(-f.y, f.x)
		var s := 0.0
		while s < l:
			var p := a + f * s
			s += step
			var inside := rounded_sdf(p, rect, corner) < -inner
			var d := p.distance_to(arrow)
			var al := route_alpha(d, k)
			if inside and d <= NEAR_PX * k:
				near_max = maxf(near_max, al)
				if d >= 18.0 * k:
					nears.append({"pos": p, "normal": n, "alpha": al, "d": d})
				if d >= 18.0 * k and (near == null or absf(d - 26.0 * k) < absf(float(near.d) - 26.0 * k)):
					near = {"pos": p, "normal": n, "alpha": al, "d": d}
			if ended:
				continue
			if inside:
				run.append({"pos": p, "normal": n, "alpha": al, "d": d})
			elif not run.is_empty():
				ended = true
	var mid: Variant = run[run.size() / 2] if not run.is_empty() else null
	return {"visiblePx": run.size() * step, "nearMax": near_max, "mid": mid, "near": near, "nears": nears}


## The destination dot (map px): where the goal is on the panel, else the point where the ray from `origin` (the arrow)
## toward it crosses the rounded edge: {pos, clamped, edge (the signed distance of pos to the edge, px)}.
static func edge_dot(p: Vector2, origin: Vector2, rect: Rect2, corner: float) -> Dictionary:
	if rounded_sdf(p, rect, corner) <= 0.0:
		return {"pos": p, "clamped": false, "edge": rounded_sdf(p, rect, corner)}
	var q := edge_point(origin, p - origin, rect, corner)
	return {"pos": q, "clamped": true, "edge": rounded_sdf(q, rect, corner)}


## The overlap of two rects (px of area; 0 when apart or only touching).
static func overlap(a: Rect2, b: Rect2) -> float:
	return a.intersection(b).get_area() if a.intersects(b) else 0.0


## A mark's rect pushed off the keep-out rects (the readout, the north disc, the arrow disc) by the least move out of
## each, kept inside `bounds` where a move allows it; a few passes so one push does not land it on another.
static func settle(mark: Rect2, keep: Array, bounds: Rect2, gap := 1.0) -> Rect2:
	var m := mark
	for it in 8:
		var moved := false
		for kr: Rect2 in keep:
			if overlap(m, kr) <= 0.0:
				continue
			var cands: Array[Vector2] = [Vector2(kr.position.x - m.end.x - gap, 0.0), Vector2(kr.end.x - m.position.x + gap, 0.0),
				Vector2(0.0, kr.position.y - m.end.y - gap), Vector2(0.0, kr.end.y - m.position.y + gap)]
			cands.sort_custom(func(u: Vector2, v: Vector2) -> bool: return u.length() < v.length())
			var pick := cands[0]
			for c in cands:
				var r := Rect2(m.position + c, m.size)
				if bounds.encloses(r) and keep.all(func(o: Rect2) -> bool: return overlap(r, o) <= 0.0):
					pick = c
					break
			m.position += pick
			moved = true
		if not moved:
			break
	return m


## A mark's rect moved sideways off the arrow disc's rect (the route leaves the arrow up the map, so a mark pushed up
## would sit on it): to the side its centre is on, right when level.
static func side_off(mark: Rect2, disc: Rect2, gap := 1.0) -> Rect2:
	if overlap(mark, disc) <= 0.0:
		return mark
	var m := mark
	if mark.get_center().x < disc.get_center().x:
		m.position.x = disc.position.x - mark.size.x - gap
	else:
		m.position.x = disc.end.x + gap
	return m

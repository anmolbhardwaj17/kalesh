## The pure logic of the map screen (P2-1070, GAMEPLAY_TRACK.md GP-7, section 5.4): no node, scene or autoload access,
## so game/tests/test_map_screen.gd drives it directly.
##   view      north up always (never rotated): screen = mid + (image px - centre) * scale; the map image fits the map
##             area at zoom step 0, steps 1 and 2 are 2x and 4x; a zoom keeps the image point under the cursor fixed;
##             pan moves the centre, clamped so the view never leaves the image (at step 0 the whole image shows)
##   filters   the legend rows (missions, landmarks, districts, waypoint, markers; P2-1102 added markers, 6 at most):
##             a row click shows or hides its row; "only" shows that row alone, and "only" on the row that is already
##             alone shows every row again; the filter key steps "only" through the rows and back to all
##   waypoint  a click near the waypoint (WAYPOINT_HIT_PX on screen) clears it, anywhere else sets it there
##   districts the 12 districts with their state from the save's open list
##   next      the next mission giver of the current lead: the first of its missions not passed yet, in id order
extends RefCounted

const ZOOMS: Array[float] = [1.0, 2.0, 4.0]
const ROWS: Array[String] = ["missions", "landmarks", "districts", "waypoint", "markers"]
## The map image fills this share of the map area at step 0.
const FIT := 0.96
const WAYPOINT_HIT_PX := 14.0

var image_size := Vector2(1900, 2040)
## The map area on screen.
var area := Rect2(0, 0, 1280, 720)
## Image px at the middle of the map area.
var centre := Vector2(950, 1020)
var zoom_i := 0
var shown: Dictionary = {"missions": true, "landmarks": true, "districts": true, "waypoint": true, "markers": true}


## Sets the image and the map area; keeps the zoom and the centre (clamped).
func layout(img: Vector2, map_area: Rect2) -> void:
	image_size = img
	area = map_area
	centre = clamp_centre(centre)


func reset_view() -> void:
	zoom_i = 0
	centre = image_size * 0.5


## Screen px per image px at step 0.
func base_scale() -> float:
	if image_size.x <= 0.0 or image_size.y <= 0.0:
		return 1.0
	return minf(area.size.x / image_size.x, area.size.y / image_size.y) * FIT


func scale() -> float:
	return base_scale() * ZOOMS[zoom_i]


func mid() -> Vector2:
	return area.position + area.size * 0.5


func to_screen(img: Vector2) -> Vector2:
	return mid() + (img - centre) * scale()


func to_image(screen: Vector2) -> Vector2:
	return centre + (screen - mid()) / scale()


## The image's rectangle on screen.
func image_rect() -> Rect2:
	return Rect2(to_screen(Vector2.ZERO), image_size * scale())


## The nearest centre that keeps the view inside the image (the image centre on an axis the view is wider than).
func clamp_centre(c: Vector2) -> Vector2:
	var half := area.size * 0.5 / scale()
	var out := c
	for i in 2:
		if half[i] * 2.0 >= image_size[i]:
			out[i] = image_size[i] * 0.5
		else:
			out[i] = clampf(c[i], half[i], image_size[i] - half[i])
	return out


## One zoom step in (+1) or out (-1) about a screen point; false when already at the end.
func zoom_at(screen: Vector2, step: int) -> bool:
	var to := clampi(zoom_i + signi(step), 0, ZOOMS.size() - 1)
	if to == zoom_i:
		return false
	var img := to_image(screen)
	zoom_i = to
	centre = clamp_centre(img - (screen - mid()) / scale())
	return true


## Pans by a screen drag (the map follows the cursor).
func pan_by(screen_delta: Vector2) -> void:
	centre = clamp_centre(centre - screen_delta / scale())


## A legend row click: shows or hides the row.
func toggle(row: String) -> void:
	if shown.has(row):
		shown[row] = not bool(shown[row])


## "Only" on a row: that row alone; on the row that is already alone, every row again.
func only(row: String) -> void:
	if not shown.has(row):
		return
	if is_only(row):
		for r in ROWS:
			shown[r] = true
		return
	for r in ROWS:
		shown[r] = r == row


## The filter key (P2-1102): all rows, then each row alone in ROWS order, then all again. Answers the row alone now
## ("" for all).
func cycle_only() -> String:
	var cur := ""
	for r in ROWS:
		if is_only(r):
			cur = r
	var i := ROWS.find(cur)
	if cur == "" or i == ROWS.size() - 1:
		if cur == "":
			only(ROWS[0])
			return ROWS[0]
		only(cur)
		return ""
	only(ROWS[i + 1])
	return ROWS[i + 1]


func is_only(row: String) -> bool:
	for r in ROWS:
		if bool(shown[r]) != (r == row):
			return false
	return true


## What a click on the map does: "clear" on the waypoint marker, else "set".
static func click_action(click: Vector2, waypoint_screen: Variant) -> String:
	if waypoint_screen is Vector2 and click.distance_to(waypoint_screen) <= WAYPOINT_HIT_PX:
		return "clear"
	return "set"


## The district list: [{code, name, reason, open, act}] in the data's order.
static func district_list(districts: Array, open_codes: Array) -> Array:
	var out := []
	for d: Dictionary in districts:
		out.append({"code": str(d.code), "name": str(d.name), "reason": str(d.reason), "act": int(d.get("act", 0)),
			"open": open_codes.has(str(d.code))})
	return out


## The next giver of `lead`: the first mission (id order) of the lead that is not passed and has a place, as its
## marker entry, or {}. markers: [{ids, lead, at}]; passed: {id: {passes}} (the save's shared.missions).
static func next_giver(markers: Array, lead: String, passed: Dictionary) -> Dictionary:
	var best := {}
	var best_id := ""
	for m: Dictionary in markers:
		if str(m.lead) != lead:
			continue
		for id: String in m.ids:
			var rec: Variant = passed.get(id)
			if rec is Dictionary and int((rec as Dictionary).get("passes", 0)) > 0:
				continue
			if best_id == "" or id < best_id:
				best_id = id
				best = m
	return best


## Groups missions that share a place (within 5 m) into one marker: [{ids, lead, at: Vector2}]. missions: [{id, lead,
## at: Vector2}] (at the giver's place, or the start pin for a phone giver).
static func group_markers(missions: Array) -> Array:
	var out := []
	var sorted := missions.duplicate()
	sorted.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return str(a.id) < str(b.id))
	for m: Dictionary in sorted:
		var joined := false
		for g: Dictionary in out:
			if str(g.lead) == str(m.lead) and (g.at as Vector2).distance_to(m.at) <= 5.0:
				(g.ids as Array).append(str(m.id))
				joined = true
				break
		if not joined:
			out.append({"ids": [str(m.id)], "lead": str(m.lead), "at": m.at, "who": str(m.get("who", ""))})
	return out


## The lead's letter on a giver marker (the lead's first name: Bittu, Meera, Danny).
static func lead_letter(lead: String) -> String:
	return {"driver": "B", "cop": "M", "fixer": "D"}.get(lead, "?")

## The places of the fly mode list (P2-183): game/data/fly_places.json plus every spawn pin, resolved to world metres.
## Data driven so another world (the grey drivable test) can hand fly mode its own list: a place is
## {id, name, kind, x, z, heading (compass radians the camera looks), height (metres above the ground)}.
## Pure apart from reading the files, so game/tests/test_fly.gd checks it directly.
extends RefCounted

const SpawnPins := preload("res://world/spawn_pins.gd")
const PATH := "res://data/fly_places.json"
const HEIGHT_M := 120.0
## Rows of one page of the menu: the number keys 1 to 9 and 0 pick them.
const PAGE := 10


## The parsed place file: [{id, name, lat?, lon?, x?, z?, headingDeg?, heightM?}], [] when it cannot be read.
static func load_file(path := PATH) -> Array:
	var text := FileAccess.get_file_as_string(path)
	if text == "":
		return []
	var d: Variant = JSON.parse_string(text)
	if not (d is Dictionary) or not ((d as Dictionary).get("places") is Array):
		return []
	return d.places


## The places of `raw` (place file entries) and `pins` (spawn_pins.json parsed) in world metres. `to_world(lat, lon)`
## returns {x, z}; `inside(x, z)` says if the world holds that point (a place outside is counted in `outside`).
## {places: [...], outside: [names]}.
static func resolve(raw: Array, pins: Dictionary, to_world: Callable, inside: Callable) -> Dictionary:
	var out := []
	var outside := []
	var all := []
	for p: Variant in raw:
		if p is Dictionary:
			var e: Dictionary = (p as Dictionary).duplicate()
			e["kind"] = "place"
			all.append(e)
	var pin_map: Dictionary = pins.get("pins", {})
	for id: String in pin_map:
		var pin: Dictionary = pin_map[id]
		all.append({"id": "pin:" + id, "name": "Pin %s: %s" % [id, pin.get("name", id)], "lat": pin.lat, "lon": pin.lon,
			"headingDeg": pin.get("headingDeg", 0.0), "heightM": 60.0, "kind": "pin"})
	for e: Dictionary in all:
		var x := 0.0
		var z := 0.0
		if e.has("x") and e.has("z"):
			x = float(e.x)
			z = float(e.z)
		elif e.has("lat") and e.has("lon"):
			if not to_world.is_valid():
				outside.append(str(e.get("name", e.get("id", ""))))
				continue
			var w: Dictionary = to_world.call(float(e.lat), float(e.lon))
			x = float(w.x)
			z = float(w.z)
		else:
			continue
		if inside.is_valid() and not inside.call(x, z):
			outside.append(str(e.get("name", e.get("id", ""))))
			continue
		out.append({"id": str(e.get("id", "")), "name": str(e.get("name", e.get("id", ""))), "kind": e.kind, "x": x, "z": z,
			"heading": deg_to_rad(float(e.get("headingDeg", 0.0))), "height": float(e.get("heightM", HEIGHT_M))})
	return {"places": out, "outside": outside}


## The default list of a world with a geo frame: the place file plus the spawn pins.
static func for_frame(to_world: Callable, inside: Callable) -> Dictionary:
	return resolve(load_file(), SpawnPins.load_all(), to_world, inside)


## The name for the corner readout at (x, z): the nearest listed place within `near_m` metres, else the nearest
## landmark within `lm_reach`, else "<n> km from <nearest place>". `landmarks` are {name, x, z}. "" when there is nothing.
static func name_at(x: float, z: float, places: Array, landmarks: Array = [], lm_reach := 250.0, near_m := 400.0) -> String:
	var place := ""
	var place_d := INF
	for p: Dictionary in places:
		if p.get("kind", "") == "pin":
			continue
		var d := Vector2(float(p.x) - x, float(p.z) - z).length()
		if d < place_d:
			place_d = d
			place = str(p.name)
	if place != "" and place_d <= near_m:
		return place
	var best := ""
	var best_d := lm_reach
	for l: Dictionary in landmarks:
		var d := Vector2(float(l.x) - x, float(l.z) - z).length()
		if d < best_d:
			best_d = d
			best = str(l.name)
	if best != "":
		return best
	if place == "":
		return ""
	return "%.1f km from %s" % [place_d / 1000.0, place]


## Where the camera hangs to look at a place: `back` metres behind it along its heading, `height` above the ground
## at the place, pitched down at it. {pos: Vector3, yaw (compass radians), pitch (radians, negative looks down)}.
static func view_of(place: Dictionary, ground_y: float, back := 220.0) -> Dictionary:
	var h := float(place.get("heading", 0.0))
	var up := float(place.get("height", HEIGHT_M))
	var fwd := Vector2(sin(h), -cos(h))
	var pos := Vector3(float(place.x) - fwd.x * back, ground_y + up, float(place.z) - fwd.y * back)
	return {"pos": pos, "yaw": h, "pitch": -atan2(up, back)}


## The index of the row a number key picks on `page` (key 1 is the first row, 0 the tenth), -1 when out of range.
static func digit_pick(digit: int, page: int, count: int) -> int:
	if digit < 0 or digit > 9:
		return -1
	var i := page * PAGE + (9 if digit == 0 else digit - 1)
	return i if i < count else -1


static func pages(count: int) -> int:
	return maxi(1, ceili(float(count) / PAGE))

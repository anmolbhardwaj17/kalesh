## What the map screen draws (P2-1070), read once: the map image's projection (game/ui/grey_map.gd and
## game/data/grey_map.json, read only), the districts and the landmark list (game/data/map_screen.json, made by
## tools/fixtures/gen_map_screen.mjs), the landmark places (game/data/grey_fly_places.json) and the mission givers
## (game/data/missions/*.json, GP-2). Pure apart from reading files: places resolve through the world frame and the
## spawn pins handed in, so tests feed their own. The map data is signed and locked: this reads, it changes nothing.
extends RefCounted

const GreyMap := preload("res://ui/grey_map.gd")
const WorldAdapter := preload("res://missions/world_adapter.gd")
const PATH := "res://data/map_screen.json"
const PLACES := "res://data/grey_fly_places.json"
const MISSIONS := "res://data/missions/"

var cal := {}
var districts: Array = []
## The district tiles' origin (India Gate in world metres) and tile size.
var pivot: Array = [621.6, 467.2]
var tile := 250.0
## [{id, name, hero, at: Vector2 (world x, z)}]
var landmarks: Array = []
## [{id, lead, giver, start}] of every mission file.
var missions: Array = []
var errors: Array[String] = []


func load_all() -> void:
	cal = GreyMap.load_cal()
	if cal.is_empty():
		errors.append("grey_map.json missing or incomplete")
	var d: Variant = _json(PATH)
	if d is Dictionary:
		districts = (d as Dictionary).get("districts", [])
		pivot = d.get("pivot", pivot)
		tile = float(d.get("tile", tile))
		landmarks = landmarks_of(d.get("landmarks", {}), _json(PLACES))
	else:
		errors.append("map_screen.json missing")
	missions = read_missions(MISSIONS)


static func _json(path: String) -> Variant:
	var text := FileAccess.get_file_as_string(path)
	return JSON.parse_string(text) if text != "" else null


## The landmark places of the list {hero: [ids], more: [ids]} found in the fly places file. Pure.
static func landmarks_of(lists: Variant, places_file: Variant) -> Array:
	var by_id := {}
	if places_file is Dictionary:
		for p: Variant in (places_file as Dictionary).get("places", []):
			if p is Dictionary:
				by_id[str(p.id)] = p
	var out := []
	if not (lists is Dictionary):
		return out
	for kind in ["hero", "more"]:
		for id: Variant in (lists as Dictionary).get(kind, []):
			var p: Variant = by_id.get(str(id))
			if p is Dictionary:
				var name := str(p.name).replace(" (hero landmark)", "").replace(" (skyline)", "")
				out.append({"id": str(id), "name": name, "hero": kind == "hero", "at": Vector2(float(p.x), float(p.z))})
	return out


static func read_missions(dir: String) -> Array:
	var out := []
	for f in DirAccess.get_files_at(dir):
		if not f.ends_with(".json"):
			continue
		var m: Variant = _json(dir + f)
		if m is Dictionary and (m as Dictionary).has("id"):
			out.append({"id": str(m.id), "lead": str(m.get("lead", "")), "name": str(m.get("name", "")), "giver": m.get("giver", {}), "start": m.get("start", {})})
	return out


## Where a mission's giver is on the map, world (x, z), or null: a talk giver's place through the frame, a phone
## giver at the mission's start pin (missions start where the player stands; the pin is where it is offered). pins is
## spawn_pins.json parsed. A mission with no pin and no place (the course test) has no marker. Pure.
static func giver_at(m: Dictionary, frame: RefCounted, pins: Dictionary) -> Variant:
	var g: Variant = m.get("giver", {})
	if g is Dictionary and str((g as Dictionary).get("kind", "")) == "talk" and g.get("place") is Dictionary:
		return WorldAdapter.place_to_world(g.place, frame)
	var pin := str((m.get("start", {}) as Dictionary).get("pin", "")) if m.get("start") is Dictionary else ""
	var p: Variant = (pins.get("pins", {}) as Dictionary).get(pin) if pins.get("pins") is Dictionary else null
	if pin == "" or not (p is Dictionary) or frame == null:
		return null
	var w: Dictionary = frame.geo_to_world(float(p.lat), float(p.lon))
	return Vector2(float(w.x), float(w.z))


## World (x, z) to map image px.
func world_to_px(at: Vector2) -> Vector2:
	return GreyMap.world_to_px(cal, at.x, at.y)


## Map image px to world (x, z).
func px_to_world(px: Vector2) -> Vector2:
	return GreyMap.px_to_world(cal, px.x, px.y)


## The image px corners of a district tile [tx, tz] (250 m from India Gate, world = tile * 250 + pivot): [nw, se].
func tile_px(t: Array) -> Array:
	var x0 := float(t[0]) * tile + float(pivot[0])
	var z0 := float(t[1]) * tile + float(pivot[1])
	return [world_to_px(Vector2(x0, z0)), world_to_px(Vector2(x0 + tile, z0 + tile))]

## The pure logic of the map screen's exploring layer (P2-1102; HUD_GTA6_REFERENCE.md section 5 decisions 5 and 6,
## GAMEPLAY_TRACK.md 5.4): no node, scene or autoload access, so game/tests/test_map_screen.gd drives it directly.
##   markers  the player's named markers: at most MAX, a name of 1 to NAME_MAX characters (trimmed, inner spaces
##            folded, control characters dropped; an empty name gets "Marker <n>"), each at a world plan point
##            (x, z). A marker past MAX is refused with the word key "marker_full". Kept in the profile save through
##            save.gd markers() and set_markers() as [{id, name, x, z}]; from_save() checks what it reads.
##   pick     a click on the map selects the nearest pin (a custom marker, a giver, a landmark or a district label)
##            within the hit radius, else nothing (and the click sets a waypoint, P2-1070)
##   cards    the place card of a pin: both names, the what line (game/data/map_places.json), the straight distance
##            from the player; validate_places() checks the file and that every district and landmark has a card
extends RefCounted

const MAX := 5
const NAME_MAX := 20
const KINDS: Array[String] = ["district", "landmark", "giver"]
## The what line's most characters (one line on the card at 1080p).
const WHAT_MAX := 80
## Screen px (at 1080p) a click may miss a pin by and still select it.
const HIT_PX := 16.0

## [{id, name, at: Vector2 (world x, z)}] in the order placed.
var list: Array = []
var _n := 0


## A typed name made safe: control characters dropped, spaces trimmed and folded, cut to NAME_MAX characters.
static func clean_name(s: String) -> String:
	var out := ""
	var space := false
	for i in s.length():
		var c := s.unicode_at(i)
		if c < 32 or c == 127:
			continue
		if c == 32 or c == 9:
			space = out != ""
			continue
		if space:
			out += " "
			space = false
		out += String.chr(c)
	return out.substr(0, NAME_MAX).strip_edges()


## Places a marker: {ok, id, name} or {ok: false, msg: word key} ("marker_full" when MAX are placed).
func add(name: String, at: Vector2) -> Dictionary:
	if list.size() >= MAX:
		return {"ok": false, "msg": "marker_full"}
	if not (is_finite(at.x) and is_finite(at.y)):
		return {"ok": false, "msg": "marker_bad_place"}
	_n += 1
	var id := _free_id()
	var nm := clean_name(name)
	if nm == "":
		nm = "Marker %d" % (list.size() + 1)
	list.append({"id": id, "name": nm, "at": at})
	return {"ok": true, "id": id, "name": nm}


func _free_id() -> String:
	var used := {}
	for m: Dictionary in list:
		used[str(m.id)] = true
	var i := 1
	while used.has("mk%d" % i):
		i += 1
	return "mk%d" % i


func remove(id: String) -> bool:
	for i in list.size():
		if str(list[i].id) == id:
			list.remove_at(i)
			return true
	return false


func find(id: String) -> Dictionary:
	for m: Dictionary in list:
		if str(m.id) == id:
			return m
	return {}


func is_full() -> bool:
	return list.size() >= MAX


## The save's form: [{id, name, x, z}].
func to_save() -> Array:
	var out := []
	for m: Dictionary in list:
		out.append({"id": str(m.id), "name": str(m.name), "x": snappedf((m.at as Vector2).x, 0.01), "z": snappedf((m.at as Vector2).y, 0.01)})
	return out


## Reads the save's form; a bad entry is left out with a reason, entries past MAX are dropped. Returns the reasons.
func from_save(v: Variant) -> Array[String]:
	var errs: Array[String] = []
	list = []
	if v == null:
		return errs
	if not (v is Array):
		errs.append("markers: not a list")
		return errs
	for e: Variant in v:
		if list.size() >= MAX:
			errs.append("markers: more than %d, the rest dropped" % MAX)
			break
		if not (e is Dictionary) or not ((e.get("x") is float or e.get("x") is int) and (e.get("z") is float or e.get("z") is int)):
			errs.append("markers: an entry without x and z")
			continue
		var at := Vector2(float(e.x), float(e.z))
		if not (is_finite(at.x) and is_finite(at.y)):
			errs.append("markers: an entry off the map")
			continue
		var nm := clean_name(str(e.get("name", "")))
		var id := str(e.get("id", ""))
		if id == "" or not find(id).is_empty():
			id = _free_id()
		list.append({"id": id, "name": nm if nm != "" else "Marker %d" % (list.size() + 1), "at": at})
	return errs


## The compass and minimap hook form: {id: {at: Vector2, colour: Color, name}}.
func custom(colour: Color) -> Dictionary:
	var out := {}
	for m: Dictionary in list:
		out[str(m.id)] = {"at": m.at, "colour": colour, "name": str(m.name)}
	return out


## The nearest pin within `radius` px of a screen point, or {}. pins: [{kind, id, screen: Vector2}]; on a tie the
## earlier pin wins (the caller lists custom markers first, then givers, landmarks and district labels).
static func pick(at: Vector2, pins: Array, radius: float) -> Dictionary:
	var best := {}
	var best_d := radius
	for p: Dictionary in pins:
		var d := at.distance_to(p.screen as Vector2)
		if d < best_d or (best.is_empty() and d <= radius):
			best = p
			best_d = d
	return best


## The straight plan distance in metres, as the card shows it ("640 m", "1.24 km").
static func fmt_m(m: float) -> String:
	if m < 1000.0:
		return "%d m" % int(round(maxf(0.0, m)))
	return "%.2f km" % (m / 1000.0)


## The cards of map_places.json by id.
static func cards_by_id(d: Variant) -> Dictionary:
	var out := {}
	if d is Dictionary and d.get("cards") is Array:
		for c: Variant in d.cards:
			if c is Dictionary and c.has("id"):
				out[str(c.id)] = c
	return out


## A pin's card: {kind, id, name_en, name_hi, what, sub} from the cards by id; a giver's card is giver_<who>, its sub
## line the mission name word key; a custom marker shows its own name and the word key marker_custom as what.
static func card_of(pin: Dictionary, cards: Dictionary) -> Dictionary:
	var kind := str(pin.get("kind", ""))
	var key := str(pin.get("id", ""))
	if kind == "giver":
		key = "giver_" + str(pin.get("who", ""))
	if kind == "custom":
		return {"kind": kind, "id": str(pin.id), "name_en": str(pin.get("name", "")), "name_hi": "", "what": "marker_custom", "sub": ""}
	var c: Dictionary = cards.get(key, {})
	return {"kind": kind, "id": str(pin.id), "name_en": str(c.get("name_en", pin.get("name", key))), "name_hi": str(c.get("name_hi", "")),
		"what": str(c.get("what", "")), "sub": str(pin.get("mission", "")) if kind == "giver" else ""}


## Checks map_places.json: each card has an id, a kind of KINDS, both names and a what line of WHAT_MAX characters
## at most; every district code and landmark id handed in has a card. Returns the problems.
static func validate_places(d: Variant, district_codes: Array, landmark_ids: Array) -> Array[String]:
	var errs: Array[String] = []
	if not (d is Dictionary) or not (d.get("cards") is Array):
		errs.append("map_places.json: no cards list")
		return errs
	var seen := {}
	for c: Variant in d.cards:
		if not (c is Dictionary):
			errs.append("a card is not an object")
			continue
		var id := str(c.get("id", ""))
		if id == "" or seen.has(id):
			errs.append("card '%s': no id or a second card with it" % id)
		seen[id] = true
		if not KINDS.has(str(c.get("kind", ""))):
			errs.append("card %s: kind '%s' is not one of %s" % [id, c.get("kind", ""), KINDS])
		for f in ["name_en", "name_hi", "what"]:
			if str(c.get(f, "")).strip_edges() == "":
				errs.append("card %s: no %s" % [id, f])
		if str(c.get("what", "")).length() > WHAT_MAX:
			errs.append("card %s: the what line is over %d characters" % [id, WHAT_MAX])
	for code: Variant in district_codes:
		if not seen.has(str(code)):
			errs.append("district %s has no card" % code)
	for lid: Variant in landmark_ids:
		if not seen.has(str(lid)):
			errs.append("landmark %s has no card" % lid)
	return errs

## Where the standing and sitting people of a zone go (P2-162, pure: unit tested in game/tests/test_people.gd). From a
## zone of game/data/people/zones.json: the light of an hour, how many people a path or a stand wants at that hour,
## and the layout of a stand: its people as small groups (alone, in twos facing each other, in threes and fours in a
## ring) put down inside the stand's ring or along its line wherever the world lets a body stand (`ok`, asked through
## people_scan.gd), each with a pose. The layout is drawn once when the zone wakes, from the zone's seed, so the same
## street has the same people in the same places on every run; the hour only decides how many of them are there.
extends RefCounted

const LIGHTS := ["day", "dusk", "night"]
## Hours of the day, dusk and night (GOLDEN_STREET.md section 5 "Lights") and the half width of the blend between
## two of them (game hours).
const DAY_FROM := 5.5
const DUSK_FROM := 17.0
const NIGHT_FROM := 19.5
const BLEND_H := 0.25
## A dusk count with no number of its own is the day's times this (the evening peak); a night one, the zone's share.
const DUSK_GAIN := 1.2
## Centre to centre: two people of a stand, and two groups.
const BODY_GAP := 0.62
const GROUP_GAP := 1.5
const TRIES := 60


## The weights of day, dusk and night at an hour: {day, dusk, night}, summing to 1.
static func light_weights(hour: float) -> Dictionary:
	var h := fposmod(hour, 24.0)
	var out := {"day": 0.0, "dusk": 0.0, "night": 0.0}
	var edges := [[DAY_FROM, "night", "day"], [DUSK_FROM, "day", "dusk"], [NIGHT_FROM, "dusk", "night"]]
	var name := "night"
	if h >= DAY_FROM and h < DUSK_FROM:
		name = "day"
	elif h >= DUSK_FROM and h < NIGHT_FROM:
		name = "dusk"
	out[name] = 1.0
	for e: Array in edges:
		var d := h - float(e[0])
		if absf(d) < BLEND_H:
			var k := (d + BLEND_H) / (2.0 * BLEND_H)
			out = {"day": 0.0, "dusk": 0.0, "night": 0.0}
			out[e[1]] = 1.0 - k
			out[e[2]] = k
	return out


static func light_name(hour: float) -> String:
	var w := light_weights(hour)
	var best := "day"
	for l: String in LIGHTS:
		if float(w[l]) > float(w[best]):
			best = l
	return best


## How many people a path or stand `def` ({n, dusk, night}) wants in each light; `night_share` is the zone's.
static func counts(def: Dictionary, night_share: float) -> Dictionary:
	var n := float(def.get("n", 0))
	return {"day": n, "dusk": float(def.get("dusk", roundf(n * DUSK_GAIN))), "night": float(def.get("night", roundf(n * night_share)))}


static func want(def: Dictionary, night_share: float, hour: float) -> int:
	var c := counts(def, night_share)
	var w := light_weights(hour)
	return roundi(float(c.day) * float(w.day) + float(c.dusk) * float(w.dusk) + float(c.night) * float(w.night))


static func most(def: Dictionary, night_share: float) -> int:
	var c := counts(def, night_share)
	return int(maxf(float(c.day), maxf(float(c.dusk), float(c.night))))


static func in_ring(ring: PackedVector2Array, p: Vector2) -> bool:
	return Geometry2D.is_point_in_polygon(p, ring)


## The slots of a stand, in the order they fill: [{pos: Vector2 (x, z), heading (compass radians), pose, group, of
## (the group's size)}]. `ring` or `line` are world metres (x, z); `ok(p: Vector2) -> bool` says a body may stand
## there. def: {groups: [sizes to draw from], poses: {pose: weight} for people alone, face: Vector2 (alone people
## look there) or null, gap (m between people along a line)}.
static func layout(def: Dictionary, ring: PackedVector2Array, line: PackedVector2Array, n: int, rng: RandomNumberGenerator, ok: Callable) -> Array:
	var out := []
	if n <= 0:
		return out
	if not line.is_empty():
		return _line(def, line, n, rng, ok)
	var lo := ring[0]
	var hi := ring[0]
	for p in ring:
		lo = lo.min(p)
		hi = hi.max(p)
	var sizes: Array = def.get("groups", [1, 1, 2])
	var centres: Array[Vector2] = []
	var radii: Array[float] = []
	var group := 0
	var guard := 0
	while out.size() < n and guard < n * 8:
		guard += 1
		var size := mini(int(sizes[rng.randi() % sizes.size()]), n - out.size())
		# two people talk about a metre apart; three and four stand in a ring a little wider
		var r := 0.0 if size == 1 else (0.5 if size == 2 else 0.6 + 0.1 * float(size - 3))
		var placed := false
		for attempt in TRIES:
			var c := Vector2(rng.randf_range(lo.x, hi.x), rng.randf_range(lo.y, hi.y))
			if not in_ring(ring, c):
				continue
			var clear := true
			for k in centres.size():
				if c.distance_to(centres[k]) < GROUP_GAP + r + radii[k]:
					clear = false
					break
			if not clear:
				continue
			var turn := rng.randf() * TAU
			var members := []
			for m in size:
				var a := turn + TAU * float(m) / float(size)
				var p := c + Vector2(sin(a), -cos(a)) * r
				if not ok.call(p):
					members.clear()
					break
				# alone: toward the stand's face point (a shop front, the fort) or any way; in a group: the middle
				var heading := a + PI + rng.randf_range(-0.2, 0.2)
				if size == 1:
					heading = rng.randf() * TAU
					var face: Variant = def.get("face")
					if face is Vector2:
						var d: Vector2 = (face as Vector2) - p
						heading = atan2(d.x, -d.y) + rng.randf_range(-0.45, 0.45)
				members.append({"pos": p, "heading": heading, "group": group, "of": size})
			if members.is_empty():
				continue
			# one of a group talks, the rest listen; a person alone draws from the stand's poses
			var talker := rng.randi() % size
			for m in size:
				members[m]["pose"] = _pose(def, rng) if size == 1 else ("talk" if m == talker else "listen")
				out.append(members[m])
			centres.append(c)
			radii.append(r)
			group += 1
			placed = true
			break
		if not placed and size == 1:
			break
	return out


## People along a line (a queue, a kerb, drivers by their autos): one about every `gap` metres, a little off the
## line, facing the stand's face point or across the line.
static func _line(def: Dictionary, line: PackedVector2Array, n: int, rng: RandomNumberGenerator, ok: Callable) -> Array:
	var out := []
	var length := 0.0
	for i in line.size() - 1:
		length += line[i].distance_to(line[i + 1])
	if length <= 0.0:
		return out
	var gap := maxf(BODY_GAP, float(def.get("gap", length / float(n))))
	var slots := mini(n * 3, int(length / gap) + 1)
	var order := range(slots)
	# fill from spread out places, not from one end
	for i in range(order.size() - 1, 0, -1):
		var j := rng.randi() % (i + 1)
		var tmp: int = order[i]
		order[i] = order[j]
		order[j] = tmp
	for k: int in order:
		if out.size() >= n:
			break
		var s := (float(k) + rng.randf_range(0.2, 0.8)) * length / float(slots)
		var at := line[0]
		var dir := Vector2(0, -1)
		var run := 0.0
		for i in line.size() - 1:
			var seg := line[i].distance_to(line[i + 1])
			if s <= run + seg or i == line.size() - 2:
				dir = (line[i + 1] - line[i]) / maxf(seg, 1e-6)
				at = line[i] + dir * clampf(s - run, 0.0, seg)
				break
			run += seg
		var p := at + Vector2(dir.y, -dir.x) * rng.randf_range(-0.25, 0.25)
		if not ok.call(p):
			continue
		var close := false
		for o: Dictionary in out:
			if (o.pos as Vector2).distance_to(p) < BODY_GAP:
				close = true
		if close:
			continue
		var heading := atan2(dir.y, dir.x) + rng.randf_range(-0.4, 0.4)
		var face: Variant = def.get("face")
		if face is Vector2:
			var d: Vector2 = (face as Vector2) - p
			heading = atan2(d.x, -d.y) + rng.randf_range(-0.35, 0.35)
		out.append({"pos": p, "heading": heading, "group": out.size(), "of": 1, "pose": _pose(def, rng)})
	return out


static func _pose(def: Dictionary, rng: RandomNumberGenerator) -> String:
	var poses: Dictionary = def.get("poses", {"idle": 1})
	var sum := 0.0
	for k: String in poses:
		sum += float(poses[k])
	var at := rng.randf() * sum
	for k: String in poses:
		at -= float(poses[k])
		if at <= 0.0:
			return k
	return "idle"


## Problems of a zones file, [] when it is sound.
static func validate(data: Dictionary) -> PackedStringArray:
	var bad := PackedStringArray()
	for zid: String in data.get("zones", {}):
		var z: Dictionary = data.zones[zid]
		for k in ["centre_km", "bounds_km"]:
			if not (z.get(k) is Array):
				bad.append("zone %s: %s is missing" % [zid, k])
		var ids := {}
		for p: Dictionary in z.get("paths", []):
			var id := str(p.get("id", ""))
			if id == "" or ids.has(id):
				bad.append("zone %s: path id %s is missing or repeated" % [zid, id])
			ids[id] = true
			if not (p.get("pts_km") is Array) or (p.pts_km as Array).size() < 2:
				bad.append("zone %s path %s: pts_km needs two points or more" % [zid, id])
			if float(p.get("half", 0.0)) < 0.4:
				bad.append("zone %s path %s: half must be 0.4 m or more" % [zid, id])
		for s: Dictionary in z.get("stands", []):
			var id := str(s.get("id", ""))
			if id == "" or ids.has(id):
				bad.append("zone %s: stand id %s is missing or repeated" % [zid, id])
			ids[id] = true
			var ring: Variant = s.get("ring_km")
			var line: Variant = s.get("line_km")
			if not ((ring is Array and (ring as Array).size() >= 3) or (line is Array and (line as Array).size() >= 2)):
				bad.append("zone %s stand %s: needs ring_km (3 points or more) or line_km (2 or more)" % [zid, id])
		for s: Dictionary in z.get("spots", []):
			if not (s.get("at_km") is Array) or str(s.get("id", "")) == "":
				bad.append("zone %s: a spot needs an id and at_km" % zid)
	return bad

## A traffic zone at run time (P2-161; game/data/traffic/zones.json holds the zones; the seed of the P3 traffic
## system): flows through a stretch of the lane model. Its sources put vehicles down at the start of a lane piece out
## of the player's sight, at a rate that follows the light of the day; the agents drive through on the lane followers
## of game/ai/traffic.gd (the zone answers which way an agent turns: through, unless the zone's `turns` say more) and
## are taken out past the zone's radius. At its start the zone fills the lanes along each source's way with the
## spacing the flow would give, so the street is never empty for the first minute. Counters count the agents that pass
## a line (the flow and mix of the life metric). Seeded: the same seed gives the same traffic on the same tiles.
extends RefCounted

const TG := preload("res://ai/traffic_geo.gd")
const Turns := preload("res://ai/traffic_turns.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")
const DATA := "res://data/traffic/zones.json"
## A deck of this many cards deals a mix (the shares hold after one deck).
const DECK := 20
## No agent is put down nearer the focus than this at the fill, metres.
const CLEAR_M := 30.0
## The fill puts this many vehicles down a tick (a body costs a millisecond or more to make).
const FILL_PER_TICK := 2
## (P2-517) Microseconds of filling after which a tick puts down no second vehicle.
const FILL_US := 1500

static var _zones := {}

var id := ""
var d := {}
var centre := Vector3.ZERO
var radius := 400.0
var traffic: Node = null
var lanes: RefCounted
## [{spec, next, deck, at, spawned, blocked}]
var sources: Array = []
## piece id -> [counter index, distance along the piece of the line]
var lines := {}
## [{id, n, kinds: {class: n}}]
var counters: Array = []
var seed := 7
var started := 0.0
## The fill still to put down: [[kind, piece id, distance]], and the spare bodies still to make: [kind].
var plan: Array = []
var spare: Array = []
## (P2-540) The kinds the fill and the sources put down: the first body of a costly one (traffic_bodies.gd warm) is
## made on the shelf alone in a tick before the fill (a stand-in shape's first node cost 22 ms in one frame, on top of
## the tick that put the fill down). Most were made as the game started (traffic_bodies.gd early).
var warm: Array = []
var _rng := RandomNumberGenerator.new()
var _off := Vector2.ZERO
var _box := Rect2()


## Every zone of zones.json by id (read once).
static func zones() -> Dictionary:
	if _zones.is_empty():
		var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA))
		_zones = (j as Dictionary).get("zones", {}) if j is Dictionary else {}
	return _zones


## Game km of the signed road map to world metres (`off`: the tile index offset).
static func km_world(km: Array, off: Vector2) -> Vector3:
	return Vector3(float(km[0]) * 1000.0 + off.x, 0.0, -(float(km[1]) * 1000.0) + off.y)


func setup(zone_id: String, traffic_node: Node, lanes_system: RefCounted, off: Vector2, zone_seed: int, now: float) -> bool:
	if not zones().has(zone_id):
		return false
	id = zone_id
	d = zones()[zone_id]
	traffic = traffic_node
	lanes = lanes_system
	_off = off
	seed = zone_seed
	_rng.seed = hash([zone_seed, zone_id])
	centre = km_world(d.centre_km, off)
	radius = float(d.get("radius", 400.0))
	if d.has("bounds_km"):
		# [west, south, east, north] in game km: an agent outside it is taken out too (a long side street's far end)
		var b: Array = d.bounds_km
		var sw := km_world([b[0], b[1]], off)
		var ne := km_world([b[2], b[3]], off)
		_box = Rect2(Vector2(sw.x, ne.z), Vector2(ne.x - sw.x, sw.z - ne.z))
	started = now
	for spec: Dictionary in d.get("sources", []):
		var s := {"spec": spec, "next": 0.0, "deck": [], "at": "", "spawned": 0, "blocked": 0, "kinds": {}}
		s.next = now + (float(spec.get("phase", 0.0)) if spec.has("everyS") else _headway(spec) * _rng.randf())
		sources.append(s)
	for c: Dictionary in d.get("counters", []):
		counters.append({"id": str(c.id), "n": 0, "kinds": {}, "spec": c})
	return true


## The light of the day clock: day (5.5 to 17 h), dusk (to 19.5 h) or night.
static func light_of(hour: float) -> String:
	return "day" if hour >= 5.5 and hour < 17.0 else "dusk" if hour >= 17.0 and hour < 19.5 else "night"


## The factor on a source's flow now.
func factor(spec: Dictionary) -> float:
	var clock := traffic.get_node_or_null("/root/DayClock")
	var light := light_of(float(clock.hour) if clock != null else 15.0)
	var table: Dictionary = spec.get("light", d.get("light", {}))
	return float(table.get(light, 1.0))


## Seconds between two vehicles of a source at the flow of the light now.
func _headway(spec: Dictionary) -> float:
	var f := maxf(0.01, factor(spec))
	if spec.has("everyS"):
		return float(spec.everyS) / f
	return 60.0 / maxf(0.01, float(spec.get("perMin", 1.0)) * f)


## The next kind of a source: its one kind, or the next card of its mix's deck.
func _deal(s: Dictionary) -> String:
	var spec: Dictionary = s.spec
	if spec.has("kind"):
		return str(spec.kind)
	var deck: Array = s.deck
	if deck.is_empty():
		var mix: Dictionary = (d.get("mixes", {}) as Dictionary).get(str(spec.get("mix", "")), {})
		var total := 0.0
		for k: String in mix:
			total += float(mix[k])
		# whole cards by the largest remainder
		var rest := []
		for k: String in mix:
			var want := float(mix[k]) / maxf(total, 1e-6) * DECK
			for n in floori(want):
				deck.append(k)
			rest.append([want - floorf(want), k])
		rest.sort_custom(func(a: Array, b: Array) -> bool: return a[0] > b[0] or (a[0] == b[0] and str(a[1]) < str(b[1])))
		var at := 0
		while deck.size() < DECK and not rest.is_empty():
			deck.append(rest[at % rest.size()][1])
			at += 1
		deck = spread(deck, _rng)
		s.deck = deck
	return str(deck.pop_back())


## A deck's cards spread through it (P2-292): each kind as evenly apart as its share lets it (a smooth weighted round
## robin), then neighbours swapped at random with `rng`. Any run of cards holds the mix's shares to a card or two, so a
## 2 minute count at a stand line reads the mix and not the luck of one shuffle (a full shuffle read two-wheelers 28
## and autos 36 percent of a 31 and 37 percent mix). Dealt from the back.
static func spread(deck: Array, rng: RandomNumberGenerator) -> Array:
	var counts := {}
	for k: Variant in deck:
		counts[k] = int(counts.get(k, 0)) + 1
	var kinds := counts.keys()
	kinds.sort()
	var credit := {}
	var order := []
	for n in deck.size():
		var best: Variant = null
		for k: Variant in kinds:
			credit[k] = float(credit.get(k, 0.0)) + float(counts[k])
			if best == null or float(credit[k]) > float(credit[best]):
				best = k
		credit[best] = float(credit[best]) - float(deck.size())
		order.append(best)
	for i in range(0, order.size() - 1, 2):
		if rng.randf() < 0.5:
			var tmp: Variant = order[i]
			order[i] = order[i + 1]
			order[i + 1] = tmp
	order.reverse()
	return order


## The first piece of a source that is loaded, or "".
func _piece_of(spec: Dictionary) -> String:
	for p: Variant in spec.get("at", []):
		if not lanes.piece(str(p)).is_empty():
			return str(p)
	return ""


## One sim tick: each source puts its next vehicle down when its time has come and the start of its piece is free.
func step(_dt: float, now: float) -> void:
	_lines()
	# (P2-517) a new body cost 3 to 20 ms (its paint and lamp pool made; about 1 ms since P2-540 shares the model's
	# mesh): a second one only when the first was cheap, or a car coming in at speed drops frames as the zone fills
	var t0 := Time.get_ticks_usec()
	# (P2-540) a costly kind's first body alone in its tick, before any body of the fill or the sources
	while not warm.is_empty():
		if Bodies.warm(traffic, str(warm.pop_back())):
			return
	for n in FILL_PER_TICK:
		if n > 0 and Time.get_ticks_usec() - t0 > FILL_US:
			break
		if not plan.is_empty():
			var f: Array = plan.pop_back()
			traffic.spawn(str(f[0]), str(f[1]), float(f[2]), 0.85, "fill")
		elif not spare.is_empty():
			traffic.spare(str(spare.pop_back()))
	for s: Dictionary in sources:
		if now < float(s.next):
			continue
		var pid := _piece_of(s.spec)
		if pid == "":
			s.next = now + 1.0
			continue
		var kind := str(s.get("held", ""))
		if kind == "":
			kind = _deal(s)
		if traffic.spawn(kind, pid, -1.0, 0.7, "source"):
			s.spawned = int(s.spawned) + 1
			s.kinds[kind] = int(s.kinds.get(kind, 0)) + 1
			s.at = pid
			s.erase("held")
			var gap := _headway(s.spec)
			s.next = now + (gap if (s.spec as Dictionary).has("everyS") else gap * _rng.randf_range(0.4, 1.6))
		else:
			# the queue reaches back to the source: the same vehicle tries again shortly
			s["held"] = kind
			s.blocked = int(s.blocked) + 1
			s.next = now + 0.5


## Plans the fill: the lanes along each source's way at the spacing its flow gives (the zone's first second is a
## street in use). step() puts the planned vehicles down a few a tick. Answers how many it planned.
func fill(focus: Vector3) -> int:
	var put := 0
	warm.clear()
	for s: Dictionary in sources:
		var sp: Dictionary = s.spec
		for k: String in ([sp.kind] if sp.has("kind") else (d.get("mixes", {}) as Dictionary).get(str(sp.get("mix", "")), {}).keys()):
			if not k in warm:
				warm.append(k)
	for kind: String in d.get("spares", {}):
		for n in int(d.spares[kind]):
			spare.append(kind)
	for s: Dictionary in sources:
		var spec: Dictionary = s.spec
		var pid := _piece_of(spec)
		if pid == "":
			continue
		var gap_s := _headway(spec)
		# the first vehicle somewhere in the first gap
		var probe := str(spec.get("kind", ""))
		var p: Dictionary = lanes.piece(pid)
		var s_on := 0.0
		var guard := 0
		while guard < 400:
			guard += 1
			var kind := probe if probe != "" else _deal(s)
			var k: Dictionary = Bodies.kind(kind)
			var speed := speed_of(kind, k)
			var step_m := speed * gap_s * (1.0 if spec.has("everyS") else _rng.randf_range(0.4, 1.6))
			if guard == 1:
				step_m *= _rng.randf() if not spec.has("everyS") else clampf(1.0 - float(spec.get("phase", 0.0)) / maxf(1.0, float(spec.everyS)), 0.05, 1.0)
			s_on += maxf(step_m, 2.0 * float((k.get("half", [2.0, 1.0]) as Array)[0]) + 3.0)
			# walk on to the piece that holds this distance, turning as an agent of the kind would
			var gone := false
			while s_on > float(p.length):
				var n: String = Turns.next_for(traffic, k, p)
				if n == "":
					gone = true
					break
				s_on -= float(p.length)
				pid = n
				p = lanes.piece(n)
			if gone:
				break
			var at: Vector3 = TG.frame(p, s_on, 0.0)[0]
			if outside(at):
				break
			if Vector2(at.x - focus.x, at.z - focus.z).length() < CLEAR_M:
				continue
			plan.append([kind, pid, s_on])
			if not kind in warm:
				warm.append(kind)
			put += 1
			s.spawned = int(s.spawned) + 1
			s.kinds[kind] = int(s.kinds.get(kind, 0)) + 1
	return put


## The cruise speed of a kind on this zone's roads: the zone's own when it names the kind, else the kind's.
func speed_of(kind_id: String, k: Dictionary) -> float:
	return float((d.get("speeds", {}) as Dictionary).get(kind_id, k.get("speed", 8.0)))


## True when a point is past the zone's radius, or outside its `bounds_km` box when it has one.
func outside(at: Vector3) -> bool:
	if Vector2(at.x - centre.x, at.z - centre.z).length() > radius:
		return true
	return _box.size.x > 0.0 and not _box.has_point(Vector2(at.x, at.z))


## The weight of taking piece `q_id` after a piece: the zone's `turns` when it lists the path, else 1 for the
## straightest way on (`straightest` true) and 0 for a turn.
func turn_weight(q_id: String, straightest: bool) -> float:
	var turns: Dictionary = d.get("turns", {})
	if turns.has(q_id):
		return float(turns[q_id])
	return 1.0 if straightest else 0.0


## Where each counter's line crosses its pieces, once their tile is loaded.
func _lines() -> void:
	for i in counters.size():
		var c: Dictionary = counters[i].spec
		var at := km_world(c.at_km, _off)
		for pid: Variant in c.get("pieces", []):
			if lines.has(str(pid)):
				continue
			var hit: Dictionary = lanes.closest_on(str(pid), at.x, 0.0, at.z)
			if not hit.is_empty():
				lines[str(pid)] = [i, float(hit.t)]


## Counts an agent that moved from s0 to its s on its piece across a counter's line.
func count(a: Dictionary, s0: float) -> void:
	var line: Variant = lines.get(a.piece)
	if line == null:
		return
	if s0 < float(line[1]) and float(a.s) >= float(line[1]):
		var c: Dictionary = counters[int(line[0])]
		c.n = int(c.n) + 1
		var cls := str((a.k as Dictionary).get("class", a.kind))
		c.kinds[cls] = int(c.kinds.get(cls, 0)) + 1


## Counters back to zero (a metric run counts from its own start).
func reset_counters() -> void:
	for c: Dictionary in counters:
		c.n = 0
		c.kinds = {}


func info(now: float) -> Dictionary:
	var src := []
	for s: Dictionary in sources:
		src.append({"id": str((s.spec as Dictionary).get("id", "")), "piece": s.at, "spawned": s.spawned, "blocked": s.blocked, "kinds": s.kinds, "factor": factor(s.spec)})
	var cnt := []
	for c: Dictionary in counters:
		cnt.append({"id": c.id, "n": c.n, "kinds": c.kinds})
	var clock := traffic.get_node_or_null("/root/DayClock")
	return {"id": id, "name": str(d.get("name", "")), "seed": seed, "light": light_of(float(clock.hour) if clock != null else 15.0), "runS": now - started,
		"centre": [centre.x, centre.z], "radius": radius, "sources": src, "counters": cnt}

## The ambient sound of the streamed city (P2-162, the seed of the P3 audio base; docs/ARCHITECTURE.md "Ambient sound
## (P2-162)"). A child of the city ("Ambience"). game/data/audio/ambience.json names the beds, the sounds and the
## zones. In a zone:
##   beds      an area's bed (the area profiles' sound.bed ids, sfx_amb_old_city_avenue and sfx_amb_fort_plaza here) is
##             a mix of looping layers with a level per light (day, dusk, night). Two beds meet across a line (the
##             road's median): the listener hears each by its side of the line, crossfaded over fade_m. When the
##             owner's own file for a bed id arrives in the manifest, it plays in place of the placeholder layers.
##   one-shots horns on the main road, cycle bells in the Chowk, vendor calls at the market, pigeons, a far dog:
##             each kind fires at its rate per minute for the light, at a point of its line near the listener, from a
##             small pool of 3D players.
## Every sound is an id: a delivered file of public/assets/manifest.json first, else its placeholder (free licensed
## recordings under game/audio/placeholder/, sources and licences in ambience.json `sounds` and game/data/credits.json).
## Everything plays on the bus "Ambience" (made here when the project has no bus layout yet). A harness run
## (--verify) mutes the Master bus so nothing sounds on the owner's machine; the Ambience bus still meters, and
## info() reads it (docs/GAME_HOOKS.md `audio`). Steps on SimClock.sim_tick.
extends Node

const Spots := preload("res://ai/people_spots.gd")
const AssetImages := preload("res://core/asset_images.gd")
const DATA := "res://data/audio/ambience.json"
const BUS := "Ambience"
const POOL := 6
## A layer's level follows its target at this rate (dB a second), so a bed change is never a step.
const SLEW_DB := 14.0
const OFF_DB := -70.0
## The bus counts as silent under this peak (dB).
const SILENT_DB := -55.0
## A one-shot's wait is its mean wait times a draw between these (keeps the count a minute inside its range).
const WAIT_MIN := 0.68
const WAIT_MAX := 1.58
## A one-shot kind's first sound after a wake or a restart: this many s ahead (P2-779: restart_counting).
const FIRST_MIN := 0.5
const FIRST_MAX := 4.0

var city: Node3D = null
var data := {}
var error := ""
var zone_id := ""
var zone := {}
var active := false
var time := 0.0
## Layer id -> {player: AudioStreamPlayer, db (now), target, placeholder, delivered}.
var layers := {}
## Bed id -> its weight at the listener now (0..1).
var bed_weights := {}
## One-shot kind -> {def, next (sim s), count, times: PackedFloat32Array (of the last minute), since_reset}.
var shots := {}
var missing: Array[String] = []
var silence_now := 0.0
var silence_longest := 0.0
var counted_s := 0.0

var _offset := Vector2.ZERO
var _bus := -1
var _pool: Array[AudioStreamPlayer3D] = []
var _streams := {}
var _rng := RandomNumberGenerator.new()
var _muted_master := false


func setup(world: Node3D) -> void:
	city = world
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA)) if FileAccess.file_exists(DATA) else null
	if not (d is Dictionary):
		error = "%s is missing or does not parse" % DATA
		return
	var bad := validate(d)
	if not bad.is_empty():
		error = "; ".join(bad)
		print("audio: %s" % error)
		return
	data = d
	var off: Array = city.index.raw.get("offset", [0.0, 0.0])
	_offset = Vector2(float(off[0]), float(off[1]))
	_rng.seed = 162


## Problems of an ambience file, [] when it is sound (unit tested).
static func validate(d: Dictionary) -> PackedStringArray:
	var bad := PackedStringArray()
	var sounds: Dictionary = d.get("sounds", {})
	for id: String in sounds:
		var s: Dictionary = sounds[id]
		if not id.begins_with("sfx_"):
			bad.append("sound %s: ids start with sfx_" % id)
		if (s.get("files", []) as Array).is_empty():
			bad.append("sound %s: no placeholder file" % id)
		for f: Dictionary in s.get("files", []):
			for k in ["file", "licence", "licenceUrl", "source", "author"]:
				if str(f.get(k, "")) == "":
					bad.append("sound %s: a file has no %s" % [id, k])
	for bid: String in d.get("beds", {}):
		var b: Dictionary = d.beds[bid]
		for l: String in Spots.LIGHTS:
			if not (b.get("layers", {}) as Dictionary).has(l):
				bad.append("bed %s: no mix for %s" % [bid, l])
				continue
			for layer: String in b.layers[l]:
				if not sounds.has(layer):
					bad.append("bed %s %s: layer %s is not a sound" % [bid, l, layer])
	for zid: String in d.get("zones", {}):
		var z: Dictionary = d.zones[zid]
		var split: Dictionary = z.get("split", {})
		for side in ["west", "east"]:
			if not (d.get("beds", {}) as Dictionary).has(str(split.get(side, ""))):
				bad.append("zone %s: split %s is not a bed" % [zid, side])
		for o: Dictionary in z.get("oneshots", []):
			for sid: Variant in o.get("sounds", []):
				if not sounds.has(str(sid)):
					bad.append("zone %s one-shot %s: %s is not a sound" % [zid, o.get("id", "?"), sid])
			if not (o.get("line_km") is Array) or (o.line_km as Array).size() < 2:
				bad.append("zone %s one-shot %s: line_km needs two points" % [zid, o.get("id", "?")])
	return bad


func _ready() -> void:
	if data.is_empty():
		return
	_bus = AudioServer.get_bus_index(BUS)
	if _bus < 0:
		# P3 (the audio base) brings the saved bus layout; until then the one bus this needs is made here
		AudioServer.add_bus()
		_bus = AudioServer.bus_count - 1
		AudioServer.set_bus_name(_bus, BUS)
		AudioServer.set_bus_send(_bus, "Master")
	var args := get_node_or_null("/root/GameArgs")
	if args != null and bool(args.get("verify")):
		AudioServer.set_bus_mute(0, true)
		_muted_master = true
	for i in POOL:
		var p := AudioStreamPlayer3D.new()
		p.bus = BUS
		p.attenuation_model = AudioStreamPlayer3D.ATTENUATION_INVERSE_DISTANCE
		p.max_polyphony = 1
		add_child(p)
		_pool.append(p)
	SimClock.sim_tick.connect(_tick)


func _exit_tree() -> void:
	if SimClock.sim_tick.is_connected(_tick):
		SimClock.sim_tick.disconnect(_tick)


func km(p: Variant) -> Vector2:
	return Vector2(float(p[0]) * 1000.0 + _offset.x, -(float(p[1]) * 1000.0) + _offset.y)


## The stream of a sound id: the delivered file of the manifest (public/assets), else placeholder `n` of its list.
## null (and the id on `missing`) when neither is there: the sound is skipped, nothing waits for audio.
func stream(id: String, n := 0) -> AudioStream:
	var key := "%s#%d" % [id, n]
	if _streams.has(key):
		return _streams[key]
	var out: AudioStream = delivered(id)
	if out == null:
		var files: Array = (data.sounds.get(id, {}) as Dictionary).get("files", [])
		if not files.is_empty():
			var path := str(files[n % files.size()].file)
			if ResourceLoader.exists(path):
				out = load(path)
	if out == null and not missing.has(id):
		missing.append(id)
	_streams[key] = out
	return out


static var _manifest_audio: Variant = null


## The path of the owner's file for a sound id (public/assets/manifest.json `audio`), "" when there is none.
static func delivered_file(id: String) -> String:
	var root := AssetImages.repo_root()
	if _manifest_audio == null:
		_manifest_audio = {}
		var man_path := root.path_join(AssetImages.MANIFEST)
		var man: Variant = JSON.parse_string(FileAccess.get_file_as_string(man_path)) if FileAccess.file_exists(man_path) else null
		if man is Dictionary and man.get("audio") is Dictionary:
			_manifest_audio = man.audio
	var e: Variant = (_manifest_audio as Dictionary).get(id)
	if not (e is Dictionary):
		return ""
	var file := root.path_join("public").path_join(str(e.get("path", "")))
	return file if FileAccess.file_exists(file) else ""


## The owner's file for a sound id as a stream, or null.
static func delivered(id: String) -> AudioStream:
	var file := delivered_file(id)
	if file == "":
		return null
	match file.get_extension().to_lower():
		"mp3":
			var s := AudioStreamMP3.new()
			s.data = FileAccess.get_file_as_bytes(file)
			return s
		"ogg":
			return AudioStreamOggVorbis.load_from_file(file)
		"wav":
			return AudioStreamWAV.load_from_file(file)
	return null


func _listener() -> Vector3:
	var cam := get_viewport().get_camera_3d()
	if cam != null:
		return cam.global_position
	var p := get_tree().get_first_node_in_group("player") as Node3D
	return p.global_position if p != null else Vector3.ZERO


func _tick(dt: float) -> void:
	if city == null or not city.booted:
		return
	time += dt
	var at := _listener()
	var here := Vector2(at.x, at.z)
	if not active:
		for zid: String in data.zones:
			var z: Dictionary = data.zones[zid]
			if here.distance_to(km(z.centre_km)) < float(z.get("radius_m", 300.0)) + float(z.get("fade_out_m", 100.0)):
				_wake(zid, z)
				break
		if not active:
			return
	var centre := km(zone.centre_km)
	var radius := float(zone.get("radius_m", 300.0))
	var fade := float(zone.get("fade_out_m", 100.0))
	var dist := here.distance_to(centre)
	if dist > radius + fade + 40.0:
		_sleep()
		return
	var zone_gain := 1.0 - clampf((dist - radius) / fade, 0.0, 1.0)
	var lights := Spots.light_weights(DayClock.hour)
	bed_weights = bed_mix(zone, here, func(p: Variant) -> Vector2: return km(p))
	# a bed the owner has delivered plays as its own file; the others as their placeholder layers
	var mixed := {}
	for bid: String in bed_weights:
		if not layers.has(bid):
			mixed[bid] = bed_weights[bid]
	var targets := layer_levels(data.beds, mixed, lights, zone_gain)
	for bid: String in bed_weights:
		if layers.has(bid):
			var own := layer_levels({bid: {"layers": own_mix(data.beds[bid], bid)}}, {bid: bed_weights[bid]}, lights, zone_gain)
			if own.has(bid):
				targets[bid] = own[bid]
	for id: String in layers:
		var l: Dictionary = layers[id]
		var target := float(targets.get(id, OFF_DB))
		l.target = target
		l.db = move_toward(float(l.db), target, SLEW_DB * dt)
		var player: AudioStreamPlayer = l.player
		if float(l.db) <= OFF_DB + 0.5:
			if player.playing:
				player.stop()
		else:
			player.volume_db = float(l.db)
			if not player.playing and player.stream != null:
				player.play(_rng.randf() * player.stream.get_length())
	_step_shots(at, lights, zone_gain)
	_meter(dt)


func _wake(zid: String, z: Dictionary) -> void:
	zone_id = zid
	zone = z
	active = true
	var want := {}
	for side in ["west", "east"]:
		var bed: Dictionary = data.beds[str(z.split[side])]
		for l: String in bed.layers:
			for layer: String in bed.layers[l]:
				want[layer] = true
	for side in ["west", "east"]:
		if delivered_file(str(z.split[side])) != "":
			want[str(z.split[side])] = true
	for id: String in want:
		if layers.has(id):
			continue
		var p := AudioStreamPlayer.new()
		p.bus = BUS
		var s := stream(id)
		if s != null:
			s = s.duplicate()
			if "loop" in s:
				s.set("loop", true)
			p.stream = s
		p.volume_db = OFF_DB
		add_child(p)
		layers[id] = {"player": p, "db": OFF_DB, "target": OFF_DB, "placeholder": delivered_file(id) == ""}
	shots.clear()
	for o: Dictionary in z.get("oneshots", []):
		shots[str(o.id)] = {"def": o, "next": first_at(time, _rng), "count": 0, "times": PackedFloat32Array(), "since_reset": 0, "last": {}}
	reset_counters()
	print("audio: zone %s awake, %d layers, %d one-shot kinds" % [zid, layers.size(), shots.size()])


func _sleep() -> void:
	for id: String in layers:
		var p: AudioStreamPlayer = layers[id].player
		p.stop()
		p.queue_free()
	layers.clear()
	shots.clear()
	bed_weights = {}
	active = false
	zone_id = ""
	zone = {}


## The weight of each of a zone's two beds for a listener at `here` (world x, z): by the side of the split line, over
## fade_m. Pure (unit tested); `to_world` turns a km point of the file into world metres.
static func bed_mix(z: Dictionary, here: Vector2, to_world: Callable) -> Dictionary:
	var split: Dictionary = z.split
	var line: Array = split.line_km
	var best := INF
	var side := 0.0
	for i in line.size() - 1:
		var a: Vector2 = to_world.call(line[i])
		var b: Vector2 = to_world.call(line[i + 1])
		var ab := b - a
		var l2 := ab.length_squared()
		var q := a + ab * clampf((here - a).dot(ab) / l2, 0.0, 1.0) if l2 > 1e-6 else a
		var d := here.distance_to(q)
		if d < best:
			best = d
			# the line runs south to north: the cross product is positive to its east (east +X, north -Z)
			side = signf(ab.x * (here.y - a.y) - ab.y * (here.x - a.x))
	var fade := maxf(1.0, float(split.get("fade_m", 30.0)))
	var east := clampf(0.5 + side * best / fade, 0.0, 1.0)
	return {str(split.west): 1.0 - east, str(split.east): east}


## A delivered bed's own level per light as a one layer mix: {light: {bed id: dB}} from the bed's `own` ({day, dusk,
## night} dB; -6 by day and dusk and -14 at night when the file says nothing).
static func own_mix(bed: Dictionary, bid: String) -> Dictionary:
	var own: Dictionary = bed.get("own", {})
	return {"day": {bid: float(own.get("day", -6.0))}, "dusk": {bid: float(own.get("dusk", -6.0))}, "night": {bid: float(own.get("night", -14.0))}}


## The level (dB) of every layer: each bed's mix for the light, weighted by the bed's weight, summed as power.
## Pure (unit tested). Layers under OFF_DB are left out.
static func layer_levels(beds: Dictionary, weights: Dictionary, lights: Dictionary, gain: float) -> Dictionary:
	var lin := {}
	for bid: String in weights:
		var bw := float(weights[bid])
		if bw <= 0.0 or not beds.has(bid):
			continue
		for l: String in lights:
			var lw := float(lights[l])
			if lw <= 0.0:
				continue
			var mix: Dictionary = (beds[bid].layers as Dictionary).get(l, {})
			for layer: String in mix:
				lin[layer] = float(lin.get(layer, 0.0)) + bw * lw * db_to_linear(float(mix[layer]))
	var out := {}
	for layer: String in lin:
		var db := linear_to_db(float(lin[layer]) * gain)
		if db > OFF_DB:
			out[layer] = db
	return out


## The mean wait (s) of a one-shot kind in this light, INF when it does not sound.
static func mean_wait(def: Dictionary, lights: Dictionary) -> float:
	var per_min := 0.0
	for l: String in lights:
		per_min += float(lights[l]) * float((def.get("perMin", {}) as Dictionary).get(l, 0.0))
	return 60.0 / per_min if per_min > 0.01 else INF


func _step_shots(at: Vector3, lights: Dictionary, zone_gain: float) -> void:
	for kind: String in shots:
		var s: Dictionary = shots[kind]
		if time < float(s.next):
			continue
		var def: Dictionary = s.def
		var mean := mean_wait(def, lights)
		if mean == INF:
			s.next = time + 5.0
			continue
		s.next = next_after(time, mean, _rng)
		if zone_gain <= 0.02:
			continue
		_fire(kind, s, at)


func _fire(kind: String, s: Dictionary, at: Vector3) -> void:
	var def: Dictionary = s.def
	var sounds: Array = def.sounds
	var sid := str(sounds[_rng.randi() % sounds.size()])
	var files: Array = (data.sounds.get(sid, {}) as Dictionary).get("files", [])
	var st := stream(sid, _rng.randi() % maxi(1, files.size()))
	var player: AudioStreamPlayer3D = null
	for p in _pool:
		if not p.playing:
			player = p
			break
	# a point of the kind's line within reach of the listener, never right on it
	var line: Array = def.line_km
	var here := Vector2(at.x, at.z)
	var reach := float(def.get("reach_m", 70.0))
	var pos := km(line[0])
	for attempt in 8:
		var i := _rng.randi() % (line.size() - 1)
		var cand := km(line[i]).lerp(km(line[i + 1]), _rng.randf())
		pos = cand
		var d := cand.distance_to(here)
		if d < reach and d > float(def.get("near_m", 6.0)):
			break
	var t: PackedFloat32Array = s.times
	t.append(time)
	s.times = t
	s.count = int(s.count) + 1
	s.since_reset = int(s.since_reset) + 1
	s.last = {"sound": sid, "at": [snappedf(pos.x, 0.1), snappedf(pos.y, 0.1)], "t": snappedf(time, 0.01), "played": st != null and player != null}
	if st == null or player == null:
		return
	player.stream = st
	player.unit_size = float(def.get("unit_m", 10.0))
	player.max_distance = reach * 1.6
	player.volume_db = float(def.get("gainDb", -6.0)) + _rng.randf_range(-2.0, 1.0)
	player.pitch_scale = _rng.randf_range(0.95, 1.05)
	player.global_position = Vector3(pos.x, at.y + float(def.get("height_m", 0.0)), pos.y)
	player.play()


func _meter(dt: float) -> void:
	if _bus < 0:
		return
	var peak := maxf(AudioServer.get_bus_peak_volume_left_db(_bus, 0), AudioServer.get_bus_peak_volume_right_db(_bus, 0))
	counted_s += dt
	if peak < SILENT_DB:
		silence_now += dt
		silence_longest = maxf(silence_longest, silence_now)
	else:
		silence_now = 0.0


func reset_counters() -> void:
	silence_now = 0.0
	silence_longest = 0.0
	counted_s = 0.0
	for kind: String in shots:
		shots[kind].since_reset = 0


## (P2-779) A fresh counting window as a zone's wake starts one: the counts and the silence start again and each
## one-shot kind's next sound is drawn 0.5 to 4 s ahead, as at wake. A plain reset left each kind's wait where it stood:
## a minute counted from an old wait's middle can hold one call of a kind that sounds 2.5 a minute (the vendor calls
## read 0.86 to 0.88 a minute in 3 day runs of golden_pd01_people, 2.6 or 3.4 in the others). audio('events', {reset})
## uses it; with it a 69 s window holds 2 to 4 vendor calls whatever the draws (first within 4 s, then 16 to 38 s apart).
func restart_counting() -> void:
	for kind: String in shots:
		shots[kind].next = first_at(time, _rng)
	reset_counters()


## When a one-shot kind first sounds after a wake or a restart (s of the ambience clock). Pure (unit tested).
static func first_at(t: float, rng: RandomNumberGenerator) -> float:
	return t + rng.randf_range(FIRST_MIN, FIRST_MAX)


## When a one-shot kind sounds next after sounding at t, its mean wait `mean` s. Pure (unit tested).
static func next_after(t: float, mean: float, rng: RandomNumberGenerator) -> float:
	return t + mean * rng.randf_range(WAIT_MIN, WAIT_MAX)


## The one-shot counts: {seconds (counted since the reset), kinds: {kind: {count, perMin, lastMinute, last}}}.
func events_info() -> Dictionary:
	var kinds := {}
	for kind: String in shots:
		var s: Dictionary = shots[kind]
		var recent := 0
		for t in (s.times as PackedFloat32Array):
			if t > time - 60.0:
				recent += 1
		kinds[kind] = {"count": int(s.since_reset), "perMin": snappedf(float(s.since_reset) * 60.0 / counted_s, 0.01) if counted_s > 1.0 else 0.0,
			"lastMinute": recent, "last": s.last, "sounds": s.def.sounds}
	return {"seconds": snappedf(counted_s, 0.1), "kinds": kinds, "silence": {"longestS": snappedf(silence_longest, 0.01), "nowS": snappedf(silence_now, 0.01), "underDb": SILENT_DB}}


func info() -> Dictionary:
	var ls := {}
	var playing := 0
	for id: String in layers:
		var l: Dictionary = layers[id]
		var p: AudioStreamPlayer = l.player
		ls[id] = {"db": snappedf(float(l.db), 0.1), "target": snappedf(float(l.target), 0.1), "playing": p.playing, "placeholder": l.placeholder, "stream": p.stream != null}
		if p.playing:
			playing += 1
	var voices := 0
	for p in _pool:
		if p.playing:
			voices += 1
	var hour: float = DayClock.hour
	var out := {"zone": zone_id, "active": active, "error": error, "hour": hour, "light": Spots.light_name(hour), "mix": Spots.light_weights(hour),
		"beds": bed_weights, "layers": ls, "voices": {"beds": playing, "oneShots": voices, "pool": POOL},
		"masterMuted": AudioServer.is_bus_mute(0), "mutedForHarness": _muted_master, "missing": missing, "events": events_info()}
	if _bus >= 0:
		out["bus"] = {"name": BUS, "index": _bus, "volumeDb": AudioServer.get_bus_volume_db(_bus), "mute": AudioServer.is_bus_mute(_bus),
			"peakDb": [snappedf(AudioServer.get_bus_peak_volume_left_db(_bus, 0), 0.1), snappedf(AudioServer.get_bus_peak_volume_right_db(_bus, 0), 0.1)]}
	var placeholders := 0
	var files := 0
	for id: String in data.get("sounds", {}):
		files += (data.sounds[id].get("files", []) as Array).size()
		if delivered_file(id) == "":
			placeholders += 1
	out["sounds"] = {"ids": (data.get("sounds", {}) as Dictionary).size(), "placeholders": placeholders, "files": files}
	return out

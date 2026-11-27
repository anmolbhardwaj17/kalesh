## The engine note of the player's platform car (P2-328, harness/design/VEHICLE_PLATFORM.md section 5): the engine's
## loop bank (game/data/audio/engine_<engine>.json, written by tools/audio/engine_synth.mjs) on two players, cross
## faded and pitched by rpm and load (engine_mix.gd), with a dip at each shift. Only the player's car makes one, and it
## steps only from the vehicle's sim tick (vehicle.gd), so a traffic car costs nothing here.
## Every loop is a sound id: the owner's recording (public/assets/manifest.json `audio`) when it has arrived, else the
## placeholder file. A missing file is skipped (its id goes on `missing`); nothing waits for audio.
## Plays on the bus "Engine" (made here when the project has no bus layout yet). A harness run (--verify) mutes the
## Master bus, as the ambience does; the Engine bus still meters, and info() reads it (docs/GAME_HOOKS.md car('audio')).
## The meter: each drawn frame the bus peak; a run under SILENT_DB is a gap (the longest is kept, in ms of real time).
extends Node

const EngineMix := preload("res://vehicles/platform/engine_mix.gd")
const Ambience := preload("res://audio/ambience.gd")
const BUS := "Engine"
const DATA := "res://data/audio/engine_%s.json"
const SILENT_DB := -50.0
## A voice's volume and pitch are set again only past these steps (dB, a share of the pitch).
const SET_DB := 0.15
const SET_PITCH := 0.002

var vehicle: Node = null
var mix := EngineMix.new()
var bank := {}
var engine_id := ""
var error := ""
var missing: Array[String] = []
var players: Array[AudioStreamPlayer] = []
var streams: Array = []
var placeholder := PackedByteArray()
## Script time of step() (µs), summed, and the ticks counted.
var step_us := 0
var steps := 0
## The meter: the longest gap (ms), the gap now, the frames counted and the shifts seen since reset().
var gap_ms := 0.0
var gap_now_ms := 0.0
var meter_frames := 0
var shifts := 0
var _bus := -1
var _idle := 800.0
var _was_shifting := false
var _last_us := 0
var _db := PackedFloat64Array([-999.0, -999.0])
var _playing := PackedByteArray([0, 0])
var _tick := 0
var _input: RefCounted = null
var _pitch := PackedFloat64Array([-1.0, -1.0])
## The build sheet's louder exhaust (P2-343, engine stage: 0, 2, 3.5, 5 dB over stock), on every voice.
var louder_db := 0.0


## The bank of an engine id: {data, errors} (the data validated: unit tested).
static func load_bank(id: String) -> Dictionary:
	var path := DATA % id
	if not id.is_valid_filename() or not FileAccess.file_exists(path):
		return {"data": {}, "errors": ["no engine bank %s" % path]}
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not (d is Dictionary):
		return {"data": {}, "errors": ["%s does not parse" % path]}
	return {"data": d, "errors": validate(d)}


## Problems of a bank file, [] when it is sound: eight loops, idle to high, each on and off, rising rpm, sfx ids.
static func validate(d: Dictionary) -> Array[String]:
	var bad: Array[String] = []
	var loops: Array = d.get("loops", [])
	if loops.size() != 8:
		bad.append("a bank has 8 loops, this one %d" % loops.size())
		return bad
	var last := 0.0
	for i in 8:
		var l: Dictionary = loops[i]
		var want_band: String = ["idle", "low", "mid", "high"][i / 2]
		var want_load: String = ["on", "off"][i % 2]
		if str(l.get("band", "")) != want_band or str(l.get("load", "")) != want_load:
			bad.append("loop %d is %s %s, want %s %s" % [i, l.get("band"), l.get("load"), want_band, want_load])
		if not str(l.get("id", "")).begins_with("sfx_engine_"):
			bad.append("loop %d id %s does not start with sfx_engine_" % [i, l.get("id")])
		var r := float(l.get("rpm", 0.0))
		if r <= 0.0 or (i % 2 == 0 and r <= last):
			bad.append("loop %d rpm %s does not rise" % [i, l.get("rpm")])
		if i % 2 == 1 and r != float(loops[i - 1].get("rpm", -1.0)):
			bad.append("loop %d rpm differs from its on load twin" % i)
		last = r
		if str(l.get("file", "")) == "":
			bad.append("loop %d has no placeholder file" % i)
	return bad


func setup(v: Node, eng_id: String) -> void:
	vehicle = v
	engine_id = eng_id
	var bs: Variant = (v.get("tune") as Resource).get_meta("build_sheet", {}) if v != null and v.get("tune") is Resource else {}
	louder_db = float((bs as Dictionary).get("exhaustDb", 0.0)) if bs is Dictionary else 0.0
	var b := load_bank(eng_id)
	if not (b.errors as Array).is_empty():
		error = "; ".join(b.errors)
		# a car without a bank is silent; a warning, not an error (nothing waits for audio)
		push_warning("engine audio: %s" % error)
		return
	bank = b.data
	var rpms := PackedFloat64Array()
	for i in range(0, 8, 2):
		rpms.append(float(bank.loops[i].rpm))
	mix.configure(rpms, float(bank.idleRpm), float(bank.redlineRpm))
	_idle = float(bank.idleRpm)
	_input = v.input
	for l: Dictionary in bank.loops:
		var st: AudioStream = Ambience.delivered(str(l.id))
		placeholder.append(1 if st == null else 0)
		if st == null:
			st = _placeholder(str(l.file))
		if st == null:
			missing.append(str(l.id))
		streams.append(st)


static func _placeholder(path: String) -> AudioStream:
	var st: AudioStream = null
	if ResourceLoader.exists(path):
		st = load(path)
	elif FileAccess.file_exists(path):
		st = AudioStreamWAV.load_from_file(path)
	var w := st as AudioStreamWAV
	if w != null and w.loop_mode == AudioStreamWAV.LOOP_DISABLED:
		w.loop_mode = AudioStreamWAV.LOOP_FORWARD
		w.loop_begin = 0
		w.loop_end = int(round(w.get_length() * w.mix_rate))
	return st


func _ready() -> void:
	_bus = AudioServer.get_bus_index(BUS)
	if _bus < 0:
		AudioServer.add_bus()
		_bus = AudioServer.bus_count - 1
		AudioServer.set_bus_name(_bus, BUS)
		AudioServer.set_bus_send(_bus, "Master")
	var args := get_node_or_null("/root/GameArgs")
	if args != null and bool(args.get("verify")):
		AudioServer.set_bus_mute(0, true)
	for i in 2:
		var p := AudioStreamPlayer.new()
		p.name = "Voice%d" % i
		p.bus = BUS
		p.volume_db = EngineMix.SILENT_DB
		add_child(p)
		players.append(p)


## One sim tick (from the vehicle's sim_step): the drivetrain's rpm, load and shift into the mix, the mix onto the players.
func step(dt: float) -> void:
	if _input == null or players.is_empty():
		return
	var t0 := Time.get_ticks_usec()
	var train: RefCounted = _input.train
	var rpm := _idle
	var eload := 0.0
	var shifting := false
	if train != null:
		rpm = train.rpm
		eload = train.engine_load
		shifting = train.shift_timer > 0.0
	if shifting and not _was_shifting:
		shifts += 1
	_was_shifting = shifting
	mix.step(rpm, eload, shifting, dt)
	_tick += 1
	var level := mix.level_db() + louder_db
	for v in 2:
		var p := players[v]
		var lp: int = mix.loops[v]
		var force := mix.restarted[v] == 1
		if force:
			p.stream = streams[lp] if lp >= 0 else null
			_playing[v] = 0
		var w: float = mix.weights[v]
		if w <= 0.0 or p.stream == null:
			if _playing[v] == 1:
				p.stop()
				_playing[v] = 0
			continue
		if _playing[v] == 0:
			p.play()
			_playing[v] = 1
			force = true
		# the player's setters reach the audio server: every other tick (30 a second), and only past a step the ear (and
		# the 3 percent pitch line) cannot tell; a new loop or a fade is set at once
		if not force and _tick % 2 == 1 and w >= 1.0:
			continue
		var db := level + linear_to_db(sqrt(w))
		if force or absf(db - _db[v]) > SET_DB:
			p.volume_db = db
			_db[v] = db
		var pitch := clampf(mix.sound_rpm / mix.band_rpm[lp / 2], EngineMix.PITCH_MIN, EngineMix.PITCH_MAX)
		if force or absf(pitch - _pitch[v]) > SET_PITCH * pitch:
			p.pitch_scale = pitch
			_pitch[v] = pitch
	step_us += Time.get_ticks_usec() - t0
	steps += 1


## A stopped engine (P2-338): every voice off; the next step() starts them again.
func silence() -> void:
	for v in players.size():
		if _playing[v] == 1:
			players[v].stop()
			_playing[v] = 0


func _process(_d: float) -> void:
	if _bus < 0:
		return
	var now := Time.get_ticks_usec()
	var dt_ms := 0.0 if _last_us == 0 else (now - _last_us) / 1000.0
	_last_us = now
	meter_frames += 1
	if peak_db() < SILENT_DB:
		gap_now_ms += dt_ms
		gap_ms = maxf(gap_ms, gap_now_ms)
	else:
		gap_now_ms = 0.0


func peak_db() -> float:
	return maxf(AudioServer.get_bus_peak_volume_left_db(_bus, 0), AudioServer.get_bus_peak_volume_right_db(_bus, 0))


func reset() -> void:
	gap_ms = 0.0
	gap_now_ms = 0.0
	meter_frames = 0
	shifts = 0
	step_us = 0
	steps = 0


## The note now (car('audio')): the engine and the sound rpm, each voice's loop, pitch and the rpm the pitch gives,
## level and whether it is heard, the bus peak, the meter.
func info() -> Dictionary:
	var train: RefCounted = vehicle.input.train if vehicle != null else null
	var rpm := float(train.rpm) if train != null else float(bank.get("idleRpm", 0.0))
	var voices := []
	var worst := 0.0
	for v in 2:
		var lp: int = mix.loops[v]
		var heard := lp >= 0 and mix.weights[v] > 0.0 and players[v].playing
		var row := {"voice": v, "loop": str(bank.loops[lp].id) if lp >= 0 else "", "weight": snappedf(mix.weights[v], 0.001),
			"db": snappedf(mix.voice_db(v), 0.01), "playing": players[v].playing, "audible": heard,
			"placeholder": lp >= 0 and placeholder[lp] == 1}
		if lp >= 0:
			var base := float(bank.loops[lp].rpm)
			row["loopRpm"] = base
			row["pitch"] = snappedf(players[v].pitch_scale, 0.0001)
			row["pitchRpm"] = snappedf(players[v].pitch_scale * base, 0.1)
			if heard and rpm > 0.0:
				var err := absf(players[v].pitch_scale * base - rpm) / rpm * 100.0
				row["pitchErrPct"] = snappedf(err, 0.01)
				worst = maxf(worst, err)
		voices.append(row)
	return {
		"engine": engine_id, "error": error, "missing": missing, "rpm": snappedf(rpm, 0.1), "soundRpm": snappedf(mix.sound_rpm, 0.1),
		"gear": int(train.gear) if train != null else 1, "load": snappedf(mix.load, 0.001), "onLoad": mix.on,
		"shifting": train != null and float(train.shift_timer) > 0.0, "band": ["idle", "low", "mid", "high"][mix.band],
		"levelDb": snappedf(mix.level_db() + louder_db, 0.01), "louderDb": louder_db, "dip": snappedf(mix.dip, 0.01), "voices": voices, "audible": mix.audible(),
		"playing": players.filter(func(p: AudioStreamPlayer) -> bool: return p.playing).size(), "pitchErrPct": snappedf(worst, 0.01),
		"busPeakDb": snappedf(peak_db(), 0.1) if _bus >= 0 else null, "masterMuted": AudioServer.is_bus_mute(0),
		"gapMs": snappedf(gap_ms, 0.1), "meterFrames": meter_frames, "shifts": shifts,
		"tickMs": snappedf(float(step_us) / maxf(1.0, float(steps)) / 1000.0, 0.0001), "ticks": steps,
	}

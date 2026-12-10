## The line player's pure logic (P2-1071, GAMEPLAY_TRACK.md GP-8; STORY.md "Terms and second language"). No nodes:
## the autoload Lines (lines.gd) feeds it lines and steps it on SimClock; tests drive it directly.
##   A line set is game/data/lines/<set>.json: {set, lines: [{id, speaker, hi, romanized, hinglish, en, sec, voice}]}.
##   hi is Devanagari, romanized the line as spoken (code-switched words stay as spoken), hinglish the caption the
##   player reads (Latin letters only, P2-1117: captions are Hinglish only; validate() refuses a line without one or
##   with a Devanagari letter in it), en the English gloss (never drawn), sec the time it shows in sim seconds, voice
##   the voice asset id (no audio until the voice files arrive).
##   Priority: MISSION over TALK over BARK. A higher line cuts the one playing at once; an equal or lower line waits
##   in the queue (in order); a bark never waits: it plays only when nothing is playing, else it is dropped. A
##   mission line also clears the barks and talk waiting behind it.
##   Lines play back to back on their sec timings: line n starts at the sum of the sec of the lines before it.
##   A missing line id plays its key ("<set>.<id>") for MISSING_SEC so the hole shows, and counts one warning.
## Events to `sink` (a Callable(type, data)): dialogue:line when a line starts (its fields plus seq and prio),
## dialogue:cut when a higher line cuts one, dialogue:end when the last line of the queue ends.
extends RefCounted

const BARK := 0
const TALK := 1
const MISSION := 2
const PRIO_NAMES := {"bark": BARK, "talk": TALK, "mission": MISSION}
const FIELDS: Array[String] = ["id", "speaker", "hi", "romanized", "hinglish", "en", "voice"]
const MISSING_SEC := 2.5
const MIN_SEC := 0.5
const MAX_SEC := 12.0

var sink := Callable()
## The line on screen ({} when none) and its sim seconds shown.
var current: Dictionary = {}
var elapsed := 0.0
var queue: Array[Dictionary] = []
## Lines started so far (the seq of the current line).
var seq := 0
var warnings := 0
var cuts := 0
var dropped := 0


## The checks a line set must pass: a list of error strings, empty when the set is good.
static func validate(d: Variant) -> Array[String]:
	var out: Array[String] = []
	if not (d is Dictionary) or not ((d as Dictionary).get("lines") is Array):
		out.append("a line set is {set, lines: [...]}")
		return out
	var ids := {}
	var i := 0
	for l: Variant in d.lines:
		i += 1
		if not (l is Dictionary):
			out.append("line %d is not an object" % i)
			continue
		for f in FIELDS:
			if not (l.get(f) is String) or (str(l.get(f)) == "" and f != "en"):
				out.append("line %d (%s): %s must be a non-empty string" % [i, l.get("id", "?"), f])
		var hg := str(l.get("hinglish", ""))
		for c in hg.length():
			if hg.unicode_at(c) >= 0x0900 and hg.unicode_at(c) <= 0x097F:
				out.append("line %d (%s): hinglish must be Latin letters only (a Devanagari letter at %d)" % [i, l.get("id", "?"), c])
				break
		var sec: Variant = l.get("sec")
		if not (sec is float or sec is int) or float(sec) < MIN_SEC or float(sec) > MAX_SEC:
			out.append("line %d (%s): sec must be %.1f to %.1f s" % [i, l.get("id", "?"), MIN_SEC, MAX_SEC])
		var id := str(l.get("id", ""))
		if ids.has(id):
			out.append("line %d: id %s is used twice" % [i, id])
		ids[id] = true
	return out


## The lines of a set by id.
static func index(d: Dictionary) -> Dictionary:
	var out := {}
	for l: Variant in d.get("lines", []):
		if l is Dictionary:
			out[str(l.get("id", ""))] = l
	return out


## The stand-in for a line id the set does not have: its key in the line row, nothing else.
static func missing_line(set_id: String, id: String) -> Dictionary:
	return {"id": id, "set": set_id, "speaker": "", "hi": "", "romanized": "%s.%s" % [set_id, id], "hinglish": "", "en": "",
		"sec": MISSING_SEC, "voice": "", "missing": true}


## Plays a line at a priority (BARK, TALK or MISSION). True when it plays now or waits; false when dropped.
func play(line: Dictionary, prio: int) -> bool:
	if line.get("missing", false):
		warnings += 1
	var l := line.duplicate()
	l["prio"] = prio
	if current.is_empty():
		_begin(l)
		return true
	if prio > int(current.prio):
		if prio == MISSION:
			queue = queue.filter(func(q: Dictionary) -> bool: return int(q.prio) == MISSION)
		cuts += 1
		_send("dialogue:cut", {"id": str(current.id), "seq": seq, "by": str(l.id)})
		_begin(l)
		return true
	if prio == BARK:
		dropped += 1
		return false
	# waits behind the lines of its own priority or higher
	var at := queue.size()
	for k in queue.size():
		if int(queue[k].prio) < prio:
			at = k
			break
	queue.insert(at, l)
	return true


## Steps sim seconds: ends lines on their sec and starts the next, carrying the left-over time so a run of lines keeps
## its timings exactly.
func step(dt: float) -> void:
	if current.is_empty():
		return
	elapsed += dt
	while not current.is_empty() and elapsed >= float(current.sec) - 1e-6:
		var over := elapsed - float(current.sec)
		if queue.is_empty():
			current = {}
			elapsed = 0.0
			_send("dialogue:end", {"seq": seq})
			return
		_begin(queue.pop_front())
		elapsed = maxf(0.0, over)


## Stops the line on screen and the queue (a mission quit, fail or retry stops its talk). prio_min: only lines of
## that priority or higher go.
func stop(prio_min := BARK) -> void:
	queue = queue.filter(func(q: Dictionary) -> bool: return int(q.prio) < prio_min)
	if not current.is_empty() and int(current.prio) >= prio_min:
		current = {}
		elapsed = 0.0
		_send("dialogue:end", {"seq": seq, "stopped": true})
		if not queue.is_empty():
			_begin(queue.pop_front())


func _begin(l: Dictionary) -> void:
	current = l
	elapsed = 0.0
	seq += 1
	var d := {"seq": seq, "id": str(l.get("id", "")), "set": str(l.get("set", "")), "speaker": str(l.get("speaker", "")),
		"romanized": str(l.get("romanized", "")), "en": str(l.get("en", "")), "hi": str(l.get("hi", "")),
		"sec": float(l.get("sec", 0.0)), "voice": str(l.get("voice", "")), "prio": int(l.prio),
		"missing": bool(l.get("missing", false))}
	_send("dialogue:line", d)


func _send(type: String, d: Dictionary) -> void:
	if sink.is_valid():
		sink.call(type, d)


func info() -> Dictionary:
	return {"current": {} if current.is_empty() else {"id": str(current.id), "set": str(current.get("set", "")),
		"prio": int(current.prio), "leftS": snappedf(float(current.sec) - elapsed, 0.01), "missing": bool(current.get("missing", false))},
		"queued": queue.map(func(q: Dictionary) -> String: return str(q.id)), "seq": seq, "warnings": warnings, "cuts": cuts,
		"dropped": dropped}

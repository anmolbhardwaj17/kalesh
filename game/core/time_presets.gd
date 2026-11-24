## The time of day presets of the pause menu picker and the L key (P2-319, owner 2026-11-24): dawn, morning, afternoon,
## evening (dusk) and night. Picking one sets the day clock (game/core/day_clock.gd) to its hour and pins it there, so
## the look (sky, sun, haze, lamps, lit signs and windows) relights to that hour and stays (decisions.md 2026-11-24
## "Time of day picker"). Pure (no nodes): tested in game/tests/test_time_presets.gd.
extends RefCounted

## In the order of the day; the L key steps through them and wraps from night to dawn.
const PRESETS := [
	{"id": "dawn", "name": "Dawn", "hour": 6.0},
	{"id": "morning", "name": "Morning", "hour": 9.0},
	{"id": "afternoon", "name": "Afternoon", "hour": 14.0},
	{"id": "evening", "name": "Evening", "hour": 18.5},
	{"id": "night", "name": "Night", "hour": 22.0},
]
## An hour this close to a preset's (half a game minute) is that preset.
const MATCH_H := 1.0 / 120.0


static func count() -> int:
	return PRESETS.size()


## The preset the hour is on (within MATCH_H, round midnight too), else -1.
static func index_of(hour: float) -> int:
	for i in PRESETS.size():
		var d := absf(fposmod(hour - float(PRESETS[i].hour) + 12.0, 24.0) - 12.0)
		if d <= MATCH_H:
			return i
	return -1


## The preset index of an id ("dawn" ... "night"), else -1.
static func index_of_id(id: String) -> int:
	for i in PRESETS.size():
		if PRESETS[i].id == id:
			return i
	return -1


## The preset `step` places on from the hour (step +1: the next one, -1: the one before). On a preset it moves along the
## list and wraps; between presets +1 is the next preset later in the day and -1 the last one earlier (both wrap round
## midnight), so the first press from a running clock never jumps back in the day.
static func cycled(hour: float, step: int) -> int:
	var n := PRESETS.size()
	var h := fposmod(hour, 24.0)
	var i := index_of(h)
	if i >= 0:
		return wrapi(i + step, 0, n)
	if step >= 0:
		for k in n:
			if float(PRESETS[k].hour) > h:
				return k
		return 0
	for k in range(n - 1, -1, -1):
		if float(PRESETS[k].hour) < h:
			return k
	return n - 1


## "Evening 18:30" for a preset index ("" for a bad index).
static func label(i: int) -> String:
	if i < 0 or i >= PRESETS.size():
		return ""
	return "%s %s" % [PRESETS[i].name, clock(float(PRESETS[i].hour))]


## "06:00" for an hour.
static func clock(h: float) -> String:
	var m := int(round(fposmod(h, 24.0) * 60.0)) % (24 * 60)
	return "%02d:%02d" % [floori(m / 60.0), m % 60]

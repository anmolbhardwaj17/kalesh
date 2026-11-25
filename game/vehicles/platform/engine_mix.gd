## The engine note's mixer (P2-328, harness/design/VEHICLE_PLATFORM.md section 5): which loops of the bank play, at
## what pitch and level, from the engine's rpm, load and shifts. Pure logic, unit tested (game/tests/test_exhaust.gd);
## engine_audio.gd applies it to two players.
## - The bank: bands (idle, low, mid, high), each made at its own rpm, on load and off load: loop = band * 2 + (0 on, 1
##   off). The band is the one whose rpm is nearest (switching past the geometric mean of two bands, with a hysteresis),
##   on load when the smoothed load is over ON_LOAD, off under OFF_LOAD.
## - Two voices, never more: the target loop fades up on one voice while the other fades out (equal power, FADE_S). A
##   new target waits until the fading voice is silent (it never swaps a loop that can be heard).
## - Pitch: each voice plays its loop at the sound rpm over the loop's rpm. The sound rpm follows the engine rpm at most
##   SLEW_RPM_S a second (a shift's rpm drop glides over about 0.1 s, inside the shift's pause).
## - Level: IDLE_DB at idle, RPM_DB more at the redline, LOAD_DB more at full load, SHIFT_DIP_DB less while the clutch is
##   out (the dip at each shift: the off load loop and this dip together, never silence).
extends RefCounted

const FADE_S := 0.08
const SLEW_RPM_S := 15000.0
const LOAD_ATTACK_S := 0.06
const LOAD_RELEASE_S := 0.12
const ON_LOAD := 0.35
const OFF_LOAD := 0.2
const HYST := 0.04
const IDLE_DB := -8.0
const RPM_DB := 5.0
const LOAD_DB := 4.0
const SHIFT_DIP_DB := -3.0
const DIP_S := 0.05
const SILENT_DB := -80.0
const PITCH_MIN := 0.5
const PITCH_MAX := 2.0

## The rpm each band was made at (ascending).
var band_rpm := PackedFloat64Array()
var idle := 800.0
var redline := 4500.0
var sound_rpm := 800.0
var load := 0.0
var on := false
var band := 0
var dip := 0.0
## Two voices: the loop each plays (-1 none) and its fade weight (0..1); `cur` is the one fading up.
var loops := PackedInt32Array([-1, -1])
var weights := PackedFloat64Array([0.0, 0.0])
var cur := 0
## Set when a voice took a new loop this step (the player restarts its stream): [voice0, voice1].
var restarted := PackedByteArray([0, 0])
var _started := false


func configure(rpms: PackedFloat64Array, idle_rpm: float, redline_rpm: float) -> void:
	band_rpm = rpms
	idle = idle_rpm
	redline = redline_rpm
	sound_rpm = idle
	band = 0
	_started = false
	loops = PackedInt32Array([-1, -1])
	weights = PackedFloat64Array([0.0, 0.0])


## The band for an rpm from the current one (the hysteresis keeps it from flapping at a boundary).
func pick_band(rpm: float, from: int) -> int:
	var b := clampi(from, 0, band_rpm.size() - 1)
	while b < band_rpm.size() - 1 and rpm > sqrt(band_rpm[b] * band_rpm[b + 1]) * (1.0 + HYST):
		b += 1
	while b > 0 and rpm < sqrt(band_rpm[b - 1] * band_rpm[b]) * (1.0 - HYST):
		b -= 1
	return b


## One tick: the engine rpm, its load (0..1), whether the clutch is out for a shift.
func step(rpm: float, eng_load: float, shifting: bool, dt: float) -> void:
	restarted[0] = 0
	restarted[1] = 0
	if band_rpm.is_empty():
		return
	if not _started:
		sound_rpm = rpm
		band = pick_band(rpm, 0)
	else:
		sound_rpm += clampf(rpm - sound_rpm, -SLEW_RPM_S * dt, SLEW_RPM_S * dt)
	var tau := LOAD_ATTACK_S if eng_load > load else LOAD_RELEASE_S
	load += (clampf(eng_load, 0.0, 1.0) - load) * minf(1.0, dt / tau)
	if load > ON_LOAD:
		on = true
	elif load < OFF_LOAD:
		on = false
	dip = clampf(dip + (dt / DIP_S) * (1.0 if shifting else -1.0), 0.0, 1.0)
	band = pick_band(sound_rpm, band)
	var tgt := band * 2 + (0 if on else 1)
	if not _started:
		_started = true
		loops[0] = tgt
		weights[0] = 1.0
		cur = 0
		restarted[0] = 1
		return
	if loops[cur] != tgt:
		var o := 1 - cur
		if loops[o] == tgt:
			cur = o
		elif weights[o] <= 0.0:
			loops[o] = tgt
			restarted[o] = 1
			cur = o
	var o2 := 1 - cur
	weights[cur] = minf(1.0, weights[cur] + dt / FADE_S)
	weights[o2] = maxf(0.0, weights[o2] - dt / FADE_S)


## The level of the engine now (dB) before the voices' fades.
func level_db() -> float:
	var rf := clampf((sound_rpm - idle) / maxf(1.0, redline - idle), 0.0, 1.0)
	return IDLE_DB + RPM_DB * rf + LOAD_DB * load + SHIFT_DIP_DB * dip


## A voice's volume (dB): the level and its equal power fade.
func voice_db(v: int) -> float:
	if loops[v] < 0 or weights[v] <= 0.0:
		return SILENT_DB
	return level_db() + linear_to_db(sqrt(weights[v]))


## A voice's pitch scale: the sound rpm over its loop's rpm.
func voice_pitch(v: int) -> float:
	if loops[v] < 0:
		return 1.0
	return clampf(sound_rpm / band_rpm[loops[v] / 2], PITCH_MIN, PITCH_MAX)


## How many voices can be heard (weight over 0).
func audible() -> int:
	var n := 0
	for v in 2:
		if loops[v] >= 0 and weights[v] > 0.0:
			n += 1
	return n


## The summed power of the voices relative to the level (1 when one voice is fully up; a crossfade keeps it at 1).
func power() -> float:
	return weights[0] * float(loops[0] >= 0) + weights[1] * float(loops[1] >= 0)

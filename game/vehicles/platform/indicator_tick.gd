## The indicator relay's tick in the player's car (P2-634): a click as the lamps come on and a softer one as they go
## off, the way a flasher relay sounds from the cabin. The sound id `sfx_indicator_tick` (the owner's recording,
## public/assets/manifest.json `audio`, when it arrives: harness/requests, assets.mjs); until then a procedural click
## made here once (a few ms of a damped 2.3 kHz ring over a noise burst). Plays on the Engine bus beside the engine note
## (the harness mutes Master, as for every sound). Counts its ticks (info) for the play scripts.
extends AudioStreamPlayer

const Ambience := preload("res://audio/ambience.gd")
const SFX_ID := "sfx_indicator_tick"
const RATE := 22050

static var _click: AudioStreamWAV = null
var ticks := 0
var tocks := 0
var source := ""


func _ready() -> void:
	var own := Ambience.delivered(SFX_ID)
	stream = own if own != null else click()
	source = "delivered" if own != null else "procedural"
	if AudioServer.get_bus_index("Engine") >= 0:
		bus = "Engine"
	volume_db = -9.0


## The lamps went on (`on`) or off: a tick, or a softer tock a little lower.
func relay(on: bool) -> void:
	if on:
		ticks += 1
		pitch_scale = 1.0
		volume_db = -9.0
	else:
		tocks += 1
		pitch_scale = 0.82
		volume_db = -14.0
	if is_inside_tree():
		play()


func info() -> Dictionary:
	return {"ticks": ticks, "tocks": tocks, "source": source, "id": SFX_ID}


## The placeholder click (16 bit mono, about 25 ms), made once.
static func click() -> AudioStreamWAV:
	if _click != null:
		return _click
	var n := int(RATE * 0.025)
	var data := PackedByteArray()
	data.resize(n * 2)
	var r := RandomNumberGenerator.new()
	r.seed = 634
	for i in n:
		var t := float(i) / RATE
		var ring := sin(TAU * 2300.0 * t) * exp(-t * 260.0) + 0.5 * sin(TAU * 4100.0 * t) * exp(-t * 400.0)
		var burst := r.randf_range(-1.0, 1.0) * exp(-t * 900.0)
		var v := clampf((ring * 0.6 + burst * 0.5) * 0.8, -1.0, 1.0)
		data.encode_s16(i * 2, int(v * 32000.0))
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = RATE
	w.stereo = false
	w.data = data
	_click = w
	return w

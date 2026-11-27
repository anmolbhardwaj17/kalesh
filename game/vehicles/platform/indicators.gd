## The turn indicators and hazards of a vehicle (P2-634, owner 2026-11-28: "also i hope car as indicators as well").
## Pure logic on the sim clock, shared by the player's car (assembler.gd, its role 5 lamps on vehicle_p) and the
## traffic (ai/traffic_indicators.gd): a state (off, left, right; hazards on top of it, as a real switch: the hazards win
## while on and the stalk's side comes back when they go off), a blink at BLINK_HZ that starts lit the moment it is
## switched on, and the player's stalk: the left or right key toggles that side (the other side's key switches across),
## the hazard key toggles the hazards, and a signalled side cancels itself when the steering has turned that way past
## ARM_RAD and come back under RELEASE_RAD (a turn, not a lane change's small steer). `step` answers true when the lit
## lamps changed (the relay's tick). No class_name: loaded by path.
extends RefCounted

## Flashes a second (UN R48: 1.5 +- 0.5 Hz), lit half of each period.
const BLINK_HZ := 1.5
## Front wheel angle (radians, the turn's side) that arms the self cancel, and the angle under which it cancels.
const ARM_RAD := 0.18
const RELEASE_RAD := 0.05

## -1 left, 0 off, 1 right (the stalk).
var side := 0
var hazard := false
## Time since the lamps were switched on (the blink's phase).
var t := 0.0
var _armed := false
## Lit now (after the blink).
var lit_l := false
var lit_r := false
## Key states of the last tick (edges only: a held key toggles once).
var _keys := {"left": false, "right": false, "hazard": false}
## Flashes counted since the game began (one per lit edge): the play scripts read it.
var flashes := 0


## The stalk: "left", "right" (a toggle; the other side switches across) or "off".
func signal_side(which: String) -> void:
	var want := -1 if which == "left" else (1 if which == "right" else 0)
	var was := active()
	side = 0 if want == side else want
	_armed = false
	if not was and active():
		t = 0.0


func set_hazard(on: bool) -> void:
	var was := active()
	hazard = on
	if not was and active():
		t = 0.0


func active() -> bool:
	return hazard or side != 0


## The keys of this tick (pressed or not): toggles on a press edge.
func keys(left: bool, right: bool, hz: bool) -> void:
	if left and not bool(_keys.left):
		signal_side("left")
	if right and not bool(_keys.right):
		signal_side("right")
	if hz and not bool(_keys.hazard):
		set_hazard(not hazard)
	_keys.left = left
	_keys.right = right
	_keys.hazard = hz


## One tick: the self cancel from the front wheels' angle `steer` (radians, positive right; NAN skips it, as for the
## traffic) and the blink. True when the lit lamps changed.
func step(dt: float, steer := NAN) -> bool:
	if side != 0 and not is_nan(steer):
		var toward := steer * float(side)
		if toward > ARM_RAD:
			_armed = true
		elif _armed and toward < RELEASE_RAD:
			side = 0
			_armed = false
	var l := false
	var r := false
	if active():
		t += dt
		var on := fmod(t, 1.0 / BLINK_HZ) < 0.5 / BLINK_HZ
		l = on and (hazard or side < 0)
		r = on and (hazard or side > 0)
	else:
		t = 0.0
	if l == lit_l and r == lit_r:
		return false
	if (l or r) and not (lit_l or lit_r):
		flashes += 1
	lit_l = l
	lit_r = r
	return true


func state() -> Dictionary:
	return {"side": ["left", "off", "right"][side + 1], "hazard": hazard, "litL": lit_l, "litR": lit_r, "armed": _armed, "flashes": flashes}

## The city's one wind on the day curve (P2-058, FIDELITY_BAR.md row 12): the strength the look sets as the project
## global kit_wind (render/shaders/wind.gdshaderinc), which the trees, hedges and the fort's flag sway by. Delhi's
## days: still air before dawn, a breeze that builds through the morning, strongest in the afternoon (the dust and
## loo hours), easing after sunset to a light night air. Pure: the hour in, the strength out (1 the plain breeze).
extends RefCounted

## The calm of the small hours, and the afternoon's peak.
const CALM := 0.45
const PEAK := 1.2
## The hour of the peak, and how wide the day's breeze is (hours either side to fall back to calm).
const PEAK_H := 15.0
const SPREAD_H := 9.0


## The wind strength at an hour of the day (0 to 24, wraps).
static func strength(hour: float) -> float:
	var h := fposmod(hour, 24.0)
	# the distance to the peak round the clock, a smooth bump from calm to the peak
	var d := absf(h - PEAK_H)
	d = minf(d, 24.0 - d)
	var k := clampf(1.0 - d / SPREAD_H, 0.0, 1.0)
	k = k * k * (3.0 - 2.0 * k)
	return lerpf(CALM, PEAK, k)

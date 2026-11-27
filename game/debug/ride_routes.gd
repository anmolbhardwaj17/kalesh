## The ride probe of the vehicle hook (P2-549): the player's vehicle crosses the course's ride lane (course.gd RIDE_*)
## at a held speed, input only (the InputMap actions the way a player's keys do, place() to stage it as teleport
## does): up a 0.15 m kerb onto a long slab, off it again, then over a 1.2 m raised median. Per event, from the tick the
## front tyres reach the edge: the peak heave of the body against the level it ends on (COM height, mm, and the rise
## over the highest ground a tyre stands on, the kerb's top: a launch), the peak pitch, the wheel travel each way, the ticks each wheel is off
## the ground, the bottomed ticks, and the settle: the time from the rear tyres' last edge until the body stays within
## SETTLE_MM of its level and SETTLE_DEG of its pitch, with the half swings past those bands (cycles = half swings / 2).
## Runs in the course scene.
extends RefCounted

const Course := preload("res://bench/physics/course.gd")

## The bands a settled body stays in (heave mm, pitch degrees).
const SETTLE_MM := 5.0
const SETTLE_DEG := 0.25
## How long an event is recorded after its front edge (s).
const EVENT_S := 3.0


static func ride(probe: Node, v: Node, o: Dictionary) -> Dictionary:
	var target := float(o.get("kmh", 40.0))
	var x := Course.RIDE_X
	var slab: Array = Course.RIDE_SLAB
	var med: Array = Course.RIDE_MEDIAN
	var h := Course.KERB
	# [name, front edge z, far edge z (the last edge the rear tyres cross), level change, the highest ground a tyre stands on
	# over the start level: a rise of the body over that much is a launch]
	var events := [["kerb_up", slab[3], slab[3], h, h], ["kerb_down", slab[2], slab[2], -h, 0.0], ["median", med[3], med[2], 0.0, h]]
	await probe._stage(v, x, 100.0)
	var n := v as Node3D
	var wc: int = v.wheel_count()
	var front_z := 0.0
	var rear_z := 0.0
	var nf := 0
	for i in wc:
		if v._front[i] == 1:
			front_z += v._hard[i].z
			nf += 1
		else:
			rear_z += v._hard[i].z
	front_z /= maxf(1.0, nf)
	rear_z /= maxf(1.0, wc - nf)
	var r_tyre: float = v.tune.radius
	var out := {"kmh": target, "events": {}}
	var t := 0
	var ei := 0
	# the record of the event in progress (packed arrays are values in GDScript: kept as locals, not in a Dictionary)
	var on := false
	var t0 := 0
	var t_end := -1
	var any_off := 0
	var b0 := 0
	var entry := 0.0
	var ys := PackedFloat64Array()
	var ps := PackedFloat64Array()
	var off := PackedInt32Array()
	var xmax := PackedFloat64Array()
	var xmin := PackedFloat64Array()
	var base_y := 0.0
	var base_p := 0.0
	var hist_y := PackedFloat64Array()
	var hist_p := PackedFloat64Array()
	var trace := []
	var trace_n := int(o.get("trace", 0))
	var trace_ev := str(o.get("traceEvent", "kerb_up"))
	while t < 60 * 90 and ei < events.size():
		var c: Vector2 = probe._hold(v, target)
		var p := n.global_position
		probe._drive(c.x, c.y, probe._steer_to(v, Vector3(x, 0.0, p.z - 12.0), 1.0))
		await probe._tick()
		t += 1
		p = n.global_position
		var b := n.global_transform.basis
		var pitch := rad_to_deg(asin(clampf(-b.z.y, -1.0, 1.0)))
		var ev: Array = events[ei]
		if not on:
			hist_y.append(p.y)
			hist_p.append(pitch)
			if hist_y.size() > 30:
				hist_y.remove_at(0)
				hist_p.remove_at(0)
			# the front tyres' leading edge reaches the edge
			if p.z + front_z - r_tyre <= float(ev[1]):
				on = true
				base_y = _mean(hist_y)
				base_p = _mean(hist_p)
				t0 = t
				t_end = -1
				any_off = 0
				b0 = v.bottomed
				entry = v.kmh()
				ys = PackedFloat64Array()
				ps = PackedFloat64Array()
				off = PackedInt32Array()
				off.resize(wc)
				off.fill(0)
				xmax = PackedFloat64Array()
				xmax.resize(wc)
				xmax.fill(0.0)
				xmin = PackedFloat64Array()
				xmin.resize(wc)
				xmin.fill(0.0)
			continue
		ys.append(p.y)
		ps.append(pitch)
		if trace_n > 0 and trace.size() < trace_n and str(ev[0]) == trace_ev:
			var row := [t - t0, snappedf(p.z, 0.01), snappedf(p.y, 0.001), snappedf(pitch, 0.01), snappedf((v as RigidBody3D).linear_velocity.y, 0.01)]
			for i in wc:
				row.append([v._hit[i], snappedf(v.susp_x[i], 0.001), roundf(v.susp_force[i]), snappedf(v._nrm[i].y, 0.01)])
			trace.append(row)
		var any := false
		for i in wc:
			if v._hit[i] == 0:
				off[i] += 1
				any = true
			else:
				xmax[i] = maxf(xmax[i], v.susp_x[i])
				xmin[i] = minf(xmin[i], v.susp_x[i])
		if any:
			any_off += 1
		# the rear tyres' trailing edge leaves the event's last edge
		if t_end < 0 and p.z + rear_z + r_tyre <= float(ev[2]):
			t_end = t - t0
		if t - t0 >= int(EVENT_S * 60.0):
			var rec := {"kmh": entry, "ys": ys, "ps": ps, "off": off, "xmax": xmax, "xmin": xmin, "tEnd": t_end,
				"anyOff": any_off, "bottomedEnd": int(v.bottomed) - b0}
			out.events[ev[0]] = _event(rec, base_y, base_p, float(ev[3]), float(ev[4]))
			on = false
			hist_y.clear()
			hist_p.clear()
			ei += 1
	probe._drive(0.0, 0.0, 0.0)
	out["finished"] = ei == events.size()
	if trace_n > 0:
		out["trace"] = trace
	out["bottomed"] = v.bottomed
	return out


static func _mean(a: PackedFloat64Array) -> float:
	var s := 0.0
	for y in a:
		s += y
	return s / maxf(1.0, a.size())


## One event's numbers from its record: heave against the level it ends on, the rise over the higher level, the pitch,
## the wheel travel, the airborne ticks and the settle after the rear tyres' last edge.
static func _event(rec: Dictionary, base_y: float, base_p: float, step: float, high: float) -> Dictionary:
	var ys: PackedFloat64Array = rec.ys
	var ps: PackedFloat64Array = rec.ps
	var level := base_y + step
	var top := base_y + high
	var t_end := maxi(0, int(rec.tEnd))
	var peak_heave := 0.0
	var rise := -1e9
	var peak_pitch := 0.0
	for k in ys.size():
		rise = maxf(rise, ys[k] - top)
		peak_pitch = maxf(peak_pitch, absf(ps[k] - base_p))
		if k >= t_end:
			peak_heave = maxf(peak_heave, absf(ys[k] - level))
	# settle: the last tick after the rear tyres' last edge outside either band
	var last := t_end
	var swings_y := _swings(ys, level, SETTLE_MM / 1000.0, t_end)
	var swings_p := _swings(ps, base_p, SETTLE_DEG, t_end)
	for k in range(t_end, ys.size()):
		if absf(ys[k] - level) > SETTLE_MM / 1000.0 or absf(ps[k] - base_p) > SETTLE_DEG:
			last = k + 1
	var off: PackedInt32Array = rec.off
	var xmax: PackedFloat64Array = rec.xmax
	var xmin: PackedFloat64Array = rec.xmin
	var off_a := []
	var bump_a := []
	var droop_a := []
	for i in off.size():
		off_a.append(off[i])
		bump_a.append(roundf(xmax[i] * 1000.0))
		droop_a.append(roundf(xmin[i] * 1000.0))
	var half := maxi(swings_y, swings_p)
	return {
		"entryKmh": snappedf(float(rec.kmh), 0.1), "stepMm": roundf(step * 1000.0),
		"heaveMm": snappedf(peak_heave * 1000.0, 0.1), "riseMm": snappedf(rise * 1000.0, 0.1),
		"pitchDeg": snappedf(peak_pitch, 0.01), "bumpMm": bump_a, "droopMm": droop_a, "offTicks": off_a,
		"anyOffTicks": int(rec.anyOff), "bottomedTicks": int(rec.get("bottomedEnd", 0)),
		"crossS": snappedf(t_end / 60.0, 0.001), "settleS": snappedf((last - t_end) / 60.0, 0.001),
		"halfSwingsHeave": swings_y, "halfSwingsPitch": swings_p, "cycles": half * 0.5,
		"settled": last < ys.size(),
	}


## Half swings of a trace about its level past a band from tick k0: each run outside the band on one side, once it
## has crossed to the other side, counts one (the first run counts too).
static func _swings(a: PackedFloat64Array, level: float, band: float, k0: int) -> int:
	var n := 0
	var side := 0
	for k in range(k0, a.size()):
		var d := a[k] - level
		var s := 0
		if d > band:
			s = 1
		elif d < -band:
			s = -1
		if s != 0 and s != side:
			n += 1
			side = s
	return n

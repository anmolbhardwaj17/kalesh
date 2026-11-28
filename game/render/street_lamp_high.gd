## The street lamp rig seen from a height (P2-669, owner 2026-11-28: lamp pools from above read as discs, the old city's
## galis black from 73 m; game/render/street_lamps.gd uses it). A camera high over the ground (HIGH_FROM to HIGH_TO
## metres, eased as the rig's `_high`) sees the city round the point its view meets the ground (the focus), not round
## itself: the rig places its lamps round that point, gives its real lights (HIGH_LIGHTS, lit by albedo, so a pool shows
## the asphalt, kerb, walk and cars under it and not a disc) to the heads in view nearest it within HIGH_LIGHT_R, and its
## decals (HIGH_DECALS, out to DECAL_HIGH_M) to the heads in view, nearest it first. A lit pole keeps HIGH_NEAR of its
## near decal there. A gali bulb's decal is its spill (street_lamp_meshes.gd spill_texture, spill_gain), SPILL_ALONG
## times longer from a height. Static: no state.
extends RefCounted

const HIGH_FROM := 18.0
const HIGH_TO := 45.0
const HIGH_LIGHTS := 24
const HIGH_LIGHT_R := 110.0
const HIGH_DECALS := 128
const DECAL_HIGH_M := 420.0
const HIGH_NEAR := 0.3
const SPILL_ALONG := 2.0
## (the focus is never further ahead than FOCUS_MAX_M over the ground)
const FOCUS_MAX_M := 300.0


## How high the camera at `c` looking along `fwd` is over the ground under it, eased from `high_now` (0 at eye level, 1
## from HIGH_TO metres), and the point where its view meets the ground (at most FOCUS_MAX_M ahead): [high, focus].
static func view(stream: Node, c: Vector3, fwd: Vector3, high_now: float) -> Array:
	var gy := c.y - 1.7
	if stream != null and is_instance_valid(stream) and stream.has_method("ground_at"):
		var g: Dictionary = stream.ground_at(c.x, c.z, c.y, true)
		if g.get("hit", false):
			gy = float(g.y)
	var want := smoothstep(HIGH_FROM, HIGH_TO, c.y - gy)
	var high := want if absf(want - high_now) > 0.5 else move_toward(high_now, want, 0.25)
	var focus: Vector3
	if fwd.y < -0.05:
		var t := minf((c.y - gy) / -fwd.y, FOCUS_MAX_M / maxf(Vector2(fwd.x, fwd.z).length(), 0.05))
		focus = c + fwd * t
	else:
		var h := Vector3(fwd.x, 0.0, fwd.z).normalized()
		focus = Vector3(c.x, gy, c.z) + h * FOCUS_MAX_M * 0.5
	return [high, focus]


## The heads the rig considers now, as [distance from the camera, head index], within `far_m` of the camera `c`: at eye
## level (`high` 0) nearest the camera first; from a height only those whose pool (its ground under the head, `pool[i].z`)
## or head is in view of `cam` (or within 30 m), nearest the focus first. `key` takes each head's rank. Answers the order.
static func order(heads: Array[Vector3], pool: Array[Vector3], c: Vector3, cam: Camera3D, focus: Vector3, high: float, far_m: float, key: Dictionary) -> Array:
	var out: Array = []
	for i in heads.size():
		var d := heads[i].distance_to(c)
		if d > far_m:
			continue
		if high > 0.001:
			var pc := Vector3(heads[i].x, pool[i].z, heads[i].z)
			if d > 30.0 and not cam.is_position_in_frustum(pc) and not cam.is_position_in_frustum(heads[i]):
				continue
			key[i] = lerpf(d, Vector2(pc.x - focus.x, pc.z - focus.z).length(), high)
		out.append([d, i])
	if high > 0.001:
		out.sort_custom(func(a: Array, b: Array) -> bool: return float(key[a[1]]) < float(key[b[1]]))
	else:
		out.sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])
	return out

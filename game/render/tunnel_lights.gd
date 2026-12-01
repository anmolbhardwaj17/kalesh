## The tunnel's LED strips on the cars (P2-732, owner note mmx19g0q1 2026-11-29: "when im in tunnel we ahve lights but
## i dont their effect on car, day or night anytime"). A roofed tunnel's surfaces light themselves from the strip lines
## per pixel (kit_tunnel_light.gd, tunnel_light.gdshaderinc: unshaded, the same at any hour), so nothing lit a car under
## them: it took the open sky's ambient and reflections by day and the street lamps above the roof by night. While the
## player is under a roof this rig stands in for the strips on everything the engine lights:
## - real OmniLights (no shadows) on the strip lines over the player's bore, at OFFSETS along the camera's heading from
##   the player: a row that moves with the car, as a continuous strip's highlight does on its paint; their energy takes
##   the scene's exposure back out like the tunnel's materials (infra.gd tick), so a car looks the same at any hour;
## - one ReflectionProbe round the player, interior (no sky) with a low warm ambient colour, so the tunnel's own
##   surfaces are what the paint and glass reflect and the sky's ambient leaves the car;
## - `under` (and `roof_y`) for the street lamp rig: it gives no real light to a head over the roof (street_lamps.gd).
## Made by stylised_b.gd next to the street lamps; places nothing without a world stream with an infra system.
extends Node3D

const TunnelLight := preload("res://world/infra/kit_tunnel_light.gd")
const WorldFrame := preload("res://geo/world_frame.gd")

## Along the camera's heading from the player (m): where the lights stand on each strip over the bore.
const OFFSETS := [-9.0, -3.5, 2.0, 7.5, 13.0, 20.0]
## A strip lights the bore of a sample point when it runs within SIDE_M of it in plan and ABOVE_M or more over it
## (the strips of the other carriageway stand behind the median wall, further off).
const SIDE_M := 6.5
const ABOVE_M := 1.5
## One light: its range, energy at exposure 1 (Godot's omni falloff with attenuation 1: 1/d inside the range window,
## the falloff of a line source), size (a softer, longer highlight than a point's) and colour (tunnel_light T_LIGHT).
const RANGE := 9.0
const ENERGY := 1.1
const SIZE := 0.8
const COLOUR := Color(1.0, 0.92, 0.78)
## The probe: box (across, up, along), its centre ahead of the player, its warm ambient (tunnel_light T_BOUNCE) at
## exposure 1, and how far the player moves before it is placed again.
const PROBE_SIZE := Vector3(16.0, 10.0, 56.0)
const PROBE_AHEAD := 6.0
const PROBE_MOVE_M := 14.0
const AMBIENT := Color(1.0, 0.86, 0.66)
const AMBIENT_E := 0.22
const PICK_S := 0.1

## True while the player stands under a tunnel roof; the street lamp rig reads it with roof_y.
var under := false
## The height over which the street lamps' heads are left unlit while `under` (the player's height + 3 m).
var roof_y := INF
var stats := {"under": false, "lights": 0, "strips": 0, "probe": false, "exposure": 1.0}
## (debug A/B) false leaves the rig off: no lights, no probe, `under` false
var enabled := true

var _lights: Array[OmniLight3D] = []
var _probe: ReflectionProbe
var _probe_at := Vector3(INF, INF, INF)
var _segs: Array = []
var _grid := {}
var _seg_key := ""
var _wait := 0.0
var _stream: Node = null


func _ready() -> void:
	add_to_group("tunnel_lights")
	for k in OFFSETS.size() * 2:
		var l := OmniLight3D.new()
		l.name = "TunnelStrip_%d" % k
		l.light_color = COLOUR
		l.omni_range = RANGE
		l.omni_attenuation = 1.0
		l.light_size = SIZE
		l.shadow_enabled = false
		l.light_volumetric_fog_energy = 0.0
		l.visible = false
		add_child(l)
		_lights.append(l)
	_probe = ReflectionProbe.new()
	_probe.name = "TunnelProbe"
	_probe.size = PROBE_SIZE
	_probe.interior = true
	_probe.enable_shadows = false
	_probe.box_projection = true
	_probe.update_mode = ReflectionProbe.UPDATE_ONCE
	_probe.ambient_mode = ReflectionProbe.AMBIENT_COLOR
	_probe.ambient_color = AMBIENT
	_probe.blend_distance = 3.0
	_probe.max_distance = 60.0
	_probe.visible = false
	add_child(_probe)


func _process(delta: float) -> void:
	_wait -= delta
	if _wait > 0.0:
		return
	_wait = PICK_S
	var focus := _focus()
	var cam := get_viewport().get_camera_3d() if is_inside_tree() else null
	if not enabled or focus.x == INF or cam == null or not _load_segs(focus):
		_off()
		return
	var fwd := -cam.global_transform.basis.z
	fwd.y = 0.0
	fwd = fwd.normalized() if fwd.length() > 1e-3 else Vector3.FORWARD
	var pts := place(_segs, _grid, focus, fwd)
	var at: Array = pts[1]
	if at.is_empty():
		_off()
		return
	# a strip ahead lights the car before it is under the roof (at a mouth); the probe and the lamp rig's roof only
	# once it is
	under = not (pts[0] as Array).is_empty()
	roof_y = focus.y + 3.0 if under else INF
	var exposure := _exposure()
	var comp := 1.0 / maxf(exposure, 0.05)
	for k in _lights.size():
		var l := _lights[k]
		if k >= at.size():
			l.visible = false
			continue
		l.visible = true
		l.position = (at[k] as Vector3) + Vector3(0.0, -0.12, 0.0)
		l.light_energy = ENERGY * comp
	if not under:
		_probe.visible = false
		_probe_at = Vector3(INF, INF, INF)
		stats = {"under": false, "lights": at.size(), "strips": _segs.size(), "probe": false, "exposure": snappedf(exposure, 0.001)}
		return
	# the probe round the player, along the bore, placed again when the player has moved on
	if not _probe.visible or (focus - _probe_at).length() > PROBE_MOVE_M:
		_probe_at = focus
		_probe.global_transform = Transform3D(Basis.looking_at(fwd, Vector3.UP), focus + fwd * PROBE_AHEAD + Vector3.UP * 2.5)
	_probe.ambient_color_energy = AMBIENT_E * comp
	_probe.visible = true
	stats = {"under": true, "lights": at.size(), "strips": _segs.size(), "probe": true, "exposure": snappedf(exposure, 0.001)}


## The light points of the strips over the bore round `p`: [the strip points over p itself, all the points]. For each
## offset along `fwd` the nearest strip point on each side of the sample (left and right of fwd) that runs within
## SIDE_M of it in plan and ABOVE_M over it. Pure.
static func place(segs: Array, grid: Dictionary, p: Vector3, fwd: Vector3) -> Array:
	var here := []
	var out := []
	for d: float in OFFSETS:
		var q := p + fwd * d
		var best := [INF, INF]
		var at := [Vector3.ZERO, Vector3.ZERO]
		for k: int in grid.get(Vector2i(floori(q.x / TunnelLight.CELL), floori(q.z / TunnelLight.CELL)), []):
			var s: Dictionary = segs[k]
			var a: Vector3 = s.a
			var b: Vector3 = s.b
			var dd := Vector2(b.x - a.x, b.z - a.z)
			var l2 := dd.length_squared()
			var t := 0.0 if l2 < 1e-8 else clampf(Vector2(q.x - a.x, q.z - a.z).dot(dd) / l2, 0.0, 1.0)
			var c := a.lerp(b, t)
			var plan := Vector2(c.x - q.x, c.z - q.z)
			var dist := plan.length()
			if dist > SIDE_M or c.y < q.y + ABOVE_M:
				continue
			var side := 0 if fwd.x * plan.y - fwd.z * plan.x < 0.0 else 1
			if dist < best[side]:
				best[side] = dist
				at[side] = c
		for side in 2:
			if best[side] < INF:
				out.append(at[side])
				if d == OFFSETS[2]:
					here.append(at[side])
	return [here, out]


## The player's vehicle (or body), else the camera; INF when neither.
func _focus() -> Vector3:
	var pl := get_tree().get_first_node_in_group("player") as Node3D
	if pl != null and pl.is_inside_tree():
		return pl.global_position
	var cam := get_viewport().get_camera_3d()
	return cam.global_position if cam != null else Vector3(INF, INF, INF)


## The strip segments of the live tiles round `p` and their plan grid, gathered again when the tile set changes.
## False when there is no stream, no infra or no strip near.
func _load_segs(p: Vector3) -> bool:
	if _stream == null or not is_instance_valid(_stream):
		_stream = get_tree().get_first_node_in_group("world_stream")
		if _stream == null:
			return false
	var inf: Variant = _stream.get("infra")
	var core: Variant = _stream.get("core")
	if inf == null or core == null or not (inf as Object).has_method("tunnel_strips"):
		return false
	var k0 := WorldFrame.tile_of(p.x - 60.0, p.z - 60.0)
	var k1 := WorldFrame.tile_of(p.x + 60.0, p.z + 60.0)
	var live := []
	for tx in range(k0.x, k1.x + 1):
		for tz in range(k0.y, k1.y + 1):
			if core.is_live(Vector2i(tx, tz)):
				live.append(WorldFrame.tile_id(Vector2i(tx, tz)))
	var key := ",".join(live)
	if key != _seg_key:
		_seg_key = key
		_segs = []
		for tid: String in live:
			_segs.append_array(inf.tunnel_strips(tid))
		_grid = TunnelLight.grid_of(_segs)
	return not _segs.is_empty()


func _exposure() -> float:
	var world := get_viewport().find_world_3d()
	var env := world.environment if world != null else null
	return env.tonemap_exposure if env != null else 1.0


func _off() -> void:
	under = false
	roof_y = INF
	for l in _lights:
		l.visible = false
	_probe.visible = false
	_probe_at = Vector3(INF, INF, INF)
	stats = {"under": false, "lights": 0, "strips": _segs.size(), "probe": false, "exposure": 1.0}

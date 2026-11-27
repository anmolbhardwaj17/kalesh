## The traffic's turn signals (P2-634, owner 2026-11-28): a zone agent signals before it moves over to the lane beside
## (the steered pass of P2-546 and P2-576: it signals LEAD_S, then pulls out, and keeps signalling until it is in its
## new lane), before a turn at a junction (from TURN_S of driving before its lane ends, through the junction path)
## and puts its hazards on when it stands in a lane with nothing ahead of it for HAZARD_S. The state is on the agent:
## a.ind (-1 left, 0 off, 1 right), a.hz (hazards), a.ind_t0 (when it switched on: the blink's phase), a.ind_at (the
## sim time a pass was asked for). Lamps: the delivered models carry no amber lamp class (vehicle_b), so the lit lamps
## are small amber cards (indicator_glow.gdshader) on each model's indicator spots (game/data/traffic/indicator_spots.json,
## tools/vehicles/indicator_spots.mjs), or on its body corners; every lit card of the city is one MultiMesh (one draw
## call), refilled each frame from the agents that signal near the camera. Static, called from traffic.gd and
## traffic_habits.gd (one line each); the glow is a child of the traffic node.
extends RefCounted

const TG := preload("res://ai/traffic_geo.gd")
const LaneRouter := preload("res://ai/lane_router.gd")
const SPOTS := "res://data/traffic/indicator_spots.json"
const SHADER := preload("res://ai/indicator_glow.gdshader")

## Seconds of signal before a pass pulls out (owner: 1 to 2 s).
const LEAD_S := 1.3
## A pass not taken this long after it was asked for is dropped (the lane beside filled up, or the body ahead went).
const GIVE_UP_S := 3.5
## A turn is signalled from this many seconds of driving before the lane's end (at least TURN_MIN_M metres).
const TURN_S := 3.0
const TURN_MIN_M := 12.0
## A junction path that turns the heading more than this (radians) is a turn.
const TURN_RAD := 0.45
## Hazards: standing this long in a lane, not at a red, with this much free road ahead.
const HAZARD_S := 12.0
const HAZARD_FREE_M := 8.0
## Flashes a second (as the player's car, platform/indicators.gd).
const BLINK_HZ := 1.5
## Cards drawn only for bodies this near the camera; the card's size (m).
const DRAW_M := 140.0
const CARD_M := 0.2
const MAX_CARDS := 256

static var _spots := {}
static var _off_read := false
static var _off := false


## The user arg --traffic-indicators=off turns the traffic's signals off (no delay before a pass, no early junction
## pick, no glow): the A/B of what they change in the traffic.
static func off() -> bool:
	if not _off_read:
		_off_read = true
		_off = "--traffic-indicators=off" in OS.get_cmdline_user_args()
	return _off


## Before a move over (traffic_habits.gd step): true when the agent has signalled long enough to pull out. The first
## call switches the signal on toward the free lane beside it (none free: true at once, so the move over looks and
## fails as before).
static func ready_over(t: Node, a: Dictionary, i: int) -> bool:
	if off():
		return true
	var now: float = t.now
	if a.has("ind_at"):
		if now - float(a.ind_at) < LEAD_S:
			return false
		a.erase("ind_at")
		return true
	var side := _free_side(t, a, i)
	if side == 0:
		return true
	a.ind_at = now
	_on(a, side, now)
	return false


## Each look of an agent (traffic.gd _think): the signal it should show now.
static func think(t: Node, a: Dictionary, p: Dictionary) -> void:
	if off():
		return
	var now: float = t.now
	var want := 0
	var hz := false
	if str(a.from) != "":
		# moving over: toward its place in the new lane (lat is metres left of the lane's middle)
		var d := float(a.bias) - float(a.lat)
		want = -1 if d > 0.0 else 1
		a.erase("ind_at")
	elif a.has("ind_at"):
		if now - float(a.ind_at) > GIVE_UP_S:
			a.erase("ind_at")
		else:
			want = int(a.get("ind", 0))
	if want == 0 and not a.has("ind_at"):
		want = _turn(t, a, p)
	if float(a.wait) > HAZARD_S and not bool(a.held) and float(a.get("free", 0.0)) > HAZARD_FREE_M:
		hz = true
	if hz != bool(a.get("hz", false)):
		a.hz = hz
		if hz:
			a.ind_t0 = now
	if want != int(a.get("ind", 0)):
		if want == 0:
			a.ind = 0
		else:
			_on(a, want, now)
	_glow(t)


static func _on(a: Dictionary, side: int, now: float) -> void:
	if int(a.get("ind", 0)) == 0 and not bool(a.get("hz", false)):
		a.ind_t0 = now
	a.ind = side
	a.ind_n = int(a.get("ind_n", 0)) + 1


## The side of the first lane beside the agent that is open and free (as _move_over looks), 0 for none.
static func _free_side(t: Node, a: Dictionary, i: int) -> int:
	var lanes: RefCounted = t.lanes
	var at: Vector3 = a.p
	var Habits: GDScript = load("res://ai/traffic_habits.gd")
	for sib: String in Habits.siblings(str(a.piece)):
		var q: Dictionary = lanes.piece(sib)
		if q.is_empty() or str(q.kind) != "lane" or not LaneRouter.usable(q, str(a.mode)):
			continue
		var c: Dictionary = lanes.closest_on(sib, at.x, at.y, at.z, 3.0)
		if c.is_empty():
			continue
		var shift := ((c.pos as Vector3) - at).dot(a.l)
		if absf(shift) < 1.5 or absf(shift) > 5.0:
			continue
		if not TG.side_free(i, t.bodies, t.grid, t.CELL_M, shift, 6.0 + maxf(0.0, 10.0 - float(a.speed)), 4.0):
			continue
		return -1 if shift > 0.0 else 1
	return 0


## The turn ahead of the agent: -1 left, 1 right, 0 straight on or none near. On a lane near its end, when its next
## piece is already picked (a signal's approach picks it early); on a junction path its turn until most of it is driven.
static func _turn(t: Node, a: Dictionary, p: Dictionary) -> int:
	var pts: PackedVector3Array = p.get("pts", PackedVector3Array())
	if pts.size() < 2:
		return 0
	var left := float(p.length) - float(a.s)
	if str(p.kind) == "path":
		if left < float(p.length) * 0.3:
			return 0
		return _bend(TG.dir(pts, false), TG.dir(pts, true))
	if left > maxf(TURN_MIN_M, float(a.speed) * TURN_S):
		return 0
	# only a pick already made (a signal's approach makes it early, traffic_signals.gd room): picking here would move the
	# traffic's seeded draws and so change every later agent's choices (P2-634 round 2)
	if str(a.nxt) == "":
		return 0
	var q: Dictionary = t.lanes.piece(str(a.nxt)) if str(a.nxt) != "" else {}
	var qp: PackedVector3Array = q.get("pts", PackedVector3Array())
	if qp.size() < 2:
		return 0
	return _bend(TG.dir(pts, true), TG.dir(qp, true))


## -1 when heading `b` is left of `a` by more than TURN_RAD (world x east, z south), 1 right, 0 else.
static func _bend(a: Vector2, b: Vector2) -> int:
	var ang := atan2(a.x * b.y - a.y * b.x, a.dot(b))
	if absf(ang) < TURN_RAD:
		return 0
	return -1 if ang < 0.0 else 1


## Lit now (the blink from when it switched on).
static func lit(a: Dictionary, now: float) -> bool:
	if int(a.get("ind", 0)) == 0 and not bool(a.get("hz", false)):
		return false
	return fmod(now - float(a.get("ind_t0", now)), 1.0 / BLINK_HZ) < 0.5 / BLINK_HZ


## The indicator spots of a model (model frame), by end: {front: {left: Vector3, right: Vector3}, rear: {...}}, the
## corners of its body for an end the data has none for.
static func spots(a: Dictionary) -> Dictionary:
	var id := str(a.get("model", ""))
	var key := "%s|%.2f|%.2f" % [id, float(a.hl), float(a.hw)]
	if _spots.has(key):
		return _spots[key]
	if not _spots.has("_data"):
		var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(SPOTS)) if FileAccess.file_exists(SPOTS) else null
		_spots["_data"] = (j as Dictionary).get("models", {}) if j is Dictionary else {}
	var hl := float(a.hl)
	var hw := float(a.hw)
	var hh := float(a.get("hh", 1.5))
	var two := hw < 0.5
	var out := {}
	for end: String in ["front", "rear"]:
		var zf := -1.0 if end == "front" else 1.0
		var corner := {
			"left": Vector3(-(0.17 if two else hw - 0.14), (0.95 if two else clampf(hh * 0.45, 0.6, 0.95)), zf * (hl - (0.25 if two and end == "front" else 0.03))),
			"right": Vector3((0.17 if two else hw - 0.14), (0.95 if two else clampf(hh * 0.45, 0.6, 0.95)), zf * (hl - (0.25 if two and end == "front" else 0.03)))}
		out[end] = corner
	for s: Dictionary in (_spots["_data"] as Dictionary).get(id, []):
		var pos: Array = s.pos
		out[str(s.end)][str(s.side)] = Vector3(float(pos[0]), float(pos[1]), float(pos[2]))
	_spots[key] = out
	return out


## Makes the glow node the first time an agent thinks (indicator_glow.gd refills it every drawn frame).
static func _glow(t: Node) -> void:
	if t.get_node_or_null("IndicatorGlow") != null:
		return
	var mmi: MultiMeshInstance3D = (load("res://ai/indicator_glow.gd") as GDScript).new()
	mmi.name = "IndicatorGlow"
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	var q := QuadMesh.new()
	q.size = Vector2(1.0, 1.0)
	var m := ShaderMaterial.new()
	m.shader = SHADER
	q.material = m
	mm.mesh = q
	mm.instance_count = MAX_CARDS
	mm.visible_instance_count = 0
	mm.custom_aabb = AABB(Vector3(-1e5, -1e3, -1e5), Vector3(2e5, 2e3, 2e5))
	mmi.multimesh = mm
	mmi.top_level = true
	t.add_child(mmi)


## The cards of every lit lamp near the camera (each drawn frame, indicator_glow.gd).
static func fill(t: Node, mmi: MultiMeshInstance3D) -> void:
	var cam := t.get_viewport().get_camera_3d() if t.is_inside_tree() else null
	var mm := mmi.multimesh
	if cam == null or off():
		mm.visible_instance_count = 0
		return
	var eye := cam.global_position
	var now: float = t.now
	var n := 0
	var lit_bodies := 0
	for a: Dictionary in t.agents:
		if n >= MAX_CARDS - 4:
			break
		if not bool(a.get("vis", false)) or not is_instance_valid(a.get("node")) or not lit(a, now):
			continue
		var xf: Transform3D = (a.node as Node3D).global_transform
		if xf.origin.distance_to(eye) > DRAW_M:
			continue
		var sp := spots(a)
		var ind := int(a.get("ind", 0))
		var hz := bool(a.get("hz", false))
		lit_bodies += 1
		for end: String in ["front", "rear"]:
			for side: String in ["left", "right"]:
				if not hz and (ind < 0) != (side == "left"):
					continue
				var pos: Vector3 = sp[end][side]
				# a little proud of the lamp face along the body's length; the body's basis rides along (the shader reads the
				# way the lamp faces from it and fades the card where the lamp turns away from the eye)
				var zs := -1.0 if end == "front" else 1.0
				var at := xf * (pos + Vector3(0.0, 0.0, zs * 0.03))
				mm.set_instance_transform(n, Transform3D(xf.basis.orthonormalized().scaled(Vector3.ONE * CARD_M), at))
				mm.set_instance_custom_data(n, Color(1.0, zs, 0.0, 0.0))
				n += 1
	mm.visible_instance_count = n
	mmi.set_meta("cards", n)
	mmi.set_meta("bodies", lit_bodies)


## The glow's last fill (traffic('info') indicators): cards drawn, lit bodies, agents signalling and with hazards.
static func info(t: Node) -> Dictionary:
	var mmi := t.get_node_or_null("IndicatorGlow") as MultiMeshInstance3D
	var sig := 0
	var hz := 0
	for a: Dictionary in t.agents:
		sig += 1 if int(a.get("ind", 0)) != 0 else 0
		hz += 1 if bool(a.get("hz", false)) else 0
	return {"off": off(), "cards": int(mmi.get_meta("cards", 0)) if mmi != null else 0, "litBodies": int(mmi.get_meta("bodies", 0)) if mmi != null else 0,
		"visible": mmi.multimesh.visible_instance_count if mmi != null else 0, "signalling": sig, "hazards": hz}

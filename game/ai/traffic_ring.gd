## The ring mode of the traffic (P2-045, P2-096; game/ai/traffic.gd start({count, radius, ...})): the old stand-in,
## kept for the scenarios and probes that ask for a fixed number of vehicles round a point. Agents are put down on
## random lane pieces their mode may use, CLEAR_M to `radius` m from the focus, never inside a body or right behind
## one; an agent that falls far behind the focus, runs out of road or stands too long behind a body that never moves
## is put down again elsewhere. No signals and no lane changes. Static: the traffic node holds the state.
extends RefCounted

const LaneRouter := preload("res://ai/lane_router.gd")
const TG := preload("res://ai/traffic_geo.gd")
const Buildings := preload("res://world/systems/buildings.gd")
const Solid := preload("res://ai/traffic_solid.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")

## No agent is put down nearer the focus than this.
const CLEAR_M := 30.0
## An agent held this long by a body that never moves (a jam of crossing paths) and far from the player is put down
## again elsewhere, seconds.
const STUCK_S := 14.0
const GAP_M := 1.6
const SIDE_M := 0.3


static func pick_mode(t: Node) -> String:
	var mix: Dictionary = t.opts.mix
	var total := 0.0
	for k: String in mix:
		total += float(mix[k])
	var r: float = t.rng.randf() * total
	for k: String in ["car", "auto", "two_wheeler"]:
		if not mix.has(k):
			continue
		r -= float(mix[k])
		if r <= 0.0:
			return k
	return "car"


## Far behind the focus: put down again near it (the ring moves on).
static func after_step(t: Node, a: Dictionary, focus: Vector3) -> void:
	if bool(a.vis) and Vector2((a.p as Vector3).x - focus.x, (a.p as Vector3).z - focus.z).length() > float(t.opts.radius) + 160.0:
		put_down(t, a)


## True when the agent stood too long and was put down again.
static func stuck(t: Node, a: Dictionary, focus: Vector3) -> bool:
	if float(a.wait) > STUCK_S and bool(a.vis):
		var np: Vector3 = a.p
		if Vector2(np.x - focus.x, np.z - focus.z).length() > CLEAR_M * 1.5:
			a.wait = 0.0
			put_down(t, a)
			return true
	return false


## Puts an agent down on a random lane piece its mode may use, CLEAR_M to `radius` m from the focus. False when none.
static func put_down(t: Node, a: Dictionary) -> bool:
	var lanes: RefCounted = t.lanes
	var rng: RandomNumberGenerator = t.rng
	var focus: Vector3 = t._focus()
	var cands: Array = []
	for id: String in lanes.near(focus.x, focus.z, float(t.opts.radius)):
		var p: Dictionary = lanes.piece(id)
		# (P2-468) no agent starts on a frame piece of the composite city (id prefix "f:"): traffic keeps to the pilot
		if id.begins_with("f:") or str(p.kind) != "lane" or float(p.length) < 12.0 or not LaneRouter.usable(p, a.mode) or not (p.next as Array).size():
			continue
		var mid: Vector3 = (p.pts as PackedVector3Array)[(p.pts as PackedVector3Array).size() / 2]
		var d := Vector2(mid.x - focus.x, mid.z - focus.z).length()
		if d >= CLEAR_M and d <= float(t.opts.radius):
			cands.append(id)
	if cands.is_empty():
		_hide(a)
		return false
	cands.sort()
	# a free spot: never inside a body or right behind one (a few tries, then the last spot drawn)
	var others := []
	for b: Dictionary in t.agents:
		if b.id != a.id and bool(b.vis):
			others.append({"p": b.p, "f": b.f, "l": b.l, "hl": float(b.hl) + GAP_M, "hw": float(b.hw) + SIDE_M})
	# a new agent gets its body first (picked for the area kit of a candidate piece), so the free spot is checked
	# with its real size (a 12 m bus, not a car)
	if not is_instance_valid(a.node):
		var first: Dictionary = lanes.piece(cands[rng.randi_range(0, cands.size() - 1)])
		# (P2-1104) the model for that piece's kit, picked again before the body is made or any spot is judged
		Bodies.pick(a, int(t.opts.get("seed", 7)), Buildings.kit_of_tile(first.get("tile")))
		t.body(a, Buildings.kit_of_tile(first.get("tile")))
	var pick := ""
	var p2 := {}
	var s0 := 0.0
	var found := false
	for attempt in 16:
		pick = cands[rng.randi_range(0, cands.size() - 1)]
		p2 = lanes.piece(pick)
		s0 = rng.randf_range(0.0, float(p2.length) * 0.6)
		var fr := TG.frame(p2, s0, float(a.hw), TG.keeps_left(lanes, p2))
		var dir: Vector3 = fr[1]
		dir.y = 0.0
		dir = dir.normalized() if dir.length_squared() > 1e-6 else Vector3.FORWARD
		var me := {"p": fr[0], "f": dir, "l": Vector3(dir.z, 0.0, -dir.x), "hl": float(a.hl), "hw": float(a.hw)}
		found = true
		for o: Dictionary in others:
			if absf((o.p as Vector3).y - (me.p as Vector3).y) < 3.0 and TG.box_overlap(me, o, 0.0) > 0.0:
				found = false
				break
		if found:
			break
		t.audit.spawnRetries = int(t.audit.get("spawnRetries", 0)) + 1
	if not found:
		# no free spot this time: hidden, and tried again a little later (traffic.gd _step)
		t.audit.spawnSkipped = int(t.audit.get("spawnSkipped", 0)) + 1
		a.piece = ""
		a.retry = 1.0
		_hide(a)
		return false
	a.piece = pick
	a.nxt = ""
	a.s = s0
	a.speed = float((a.k as Dictionary).speed) * 0.5
	(a.node as Node3D).visible = true
	t.audit.putDown += 1
	t.audit.spawned[a.mode] = int(t.audit.spawned.get(a.mode, 0)) + 1
	t.count_entry(a, p2)
	t.place(a, p2)
	return true


static func _hide(a: Dictionary) -> void:
	a.vis = false
	if is_instance_valid(a.node):
		(a.node as Node3D).visible = false
		Solid.off(a.node)

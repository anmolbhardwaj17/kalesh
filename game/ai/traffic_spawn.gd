## (P2-1110, harness/design/TRAFFIC_FOUNDATION.md 3.9) Spawn through the space ledger (traffic_space.gd) for the new
## live ring: traffic_live.gd put() comes here when the ring's state holds a ledger (ls.space; nothing in play sets it
## yet, the old put and _free stay for the old ring until the cleanup task). Each attempt draws its numbers first,
## DRAWS of the traffic's rng (the piece, the kind, the spot, the speed spread and the model), and draws nothing more
## whatever comes of it, refused or granted (P2-1095: refused spots changed the stream, so two seeds' runs could not be
## compared). The model is picked by its drawn number (Bodies.pick `draw`), so the n-th attempt of a seed is the same
## piece, spot, kind and model in every run. The spot keeps the body's whole window on its piece: its real size (the
## drawn model, P2-1104) with the ledger's pose margin, the spawn gap behind, and the gap plus its stopping run ahead.
## That window must be free on the ledger (invariants L and C, and no foreign body: a spawn never passes beside one);
## then the body span is entered and the run ahead claimed. Refused, the next attempt. traffic_live.gd drop() gives
## back every span of the body at once (Space.drop). The spawn never edits a zone: the zones' circles stay out as before.
extends RefCounted

const LaneRouter := preload("res://ai/lane_router.gd")
const TG := preload("res://ai/traffic_geo.gd")
const Bodies := preload("res://ai/traffic_bodies.gd")
const Live := preload("res://ai/traffic_live.gd")
const Space := preload("res://ai/traffic_space.gd")
const Buildings := preload("res://world/systems/buildings.gd")
const Density := preload("res://ai/traffic_jx_density.gd")

## The draws of one attempt: piece, kind, spot, speed spread, model.
const DRAWS := 5
## Attempts per put (traffic_live.gd put: 8).
const TRIES := 8
## The share of its cruise a new body starts at (traffic_live.gd put).
const START_K := 0.6
## Its stopping run ahead is its speed times this, seconds (traffic_live.gd _free: speed x 0.6).
const STOP_S := 0.6


## Puts one new agent down through the ledger ls.space: up to TRIES attempts. True when one was granted.
static func put(t: Node, ls: Dictionary, c: Dictionary, focus: Vector3) -> bool:
	if (ls.cands as PackedStringArray).is_empty():
		return false
	for _i in TRIES:
		if bool(attempt(t, ls, c, focus).ok):
			return true
	t.audit.spawnSkipped = int(t.audit.get("spawnSkipped", 0)) + 1
	return false


## The numbers of one attempt, DRAWS randf of the rng: [piece, kind, spot, spread] in [0, 1) and the model's draw (an
## int 0 or more).
static func draw(rng: RandomNumberGenerator) -> Array:
	return [rng.randf(), rng.randf(), rng.randf(), rng.randf(), int(rng.randf() * 2147483647.0)]


## One attempt: {ok, why ("" when granted; piece, dense (P2-1135), kind, way, short, sight or the ledger's L, C or foreign), piece, s,
## kind, model, agent (the new agent when granted)}. Exactly DRAWS draws of t.rng whatever the outcome.
static func attempt(t: Node, ls: Dictionary, c: Dictionary, focus: Vector3) -> Dictionary:
	var rng: RandomNumberGenerator = t.rng
	var d := draw(rng)
	var st := rng.state
	var out := _try(t, ls, c, focus, d)
	# whatever the grant made (a long body's chord may choose its next piece, a draw), the stream stays DRAWS an attempt
	rng.state = st
	if not bool(out.ok):
		t.audit.spawnRetries = int(t.audit.get("spawnRetries", 0)) + 1
	return out


static func _try(t: Node, ls: Dictionary, c: Dictionary, focus: Vector3, d: Array) -> Dictionary:
	var cands: PackedStringArray = ls.cands
	var p: Dictionary = t.lanes.piece(cands[Live.pick_index(ls.cum, float(d[0]) * float(ls.total))])
	var out := {"ok": false, "why": "piece", "piece": str(p.get("id", "")), "s": -1.0, "kind": "", "model": ""}
	if p.is_empty() or (p.pts as PackedVector3Array).size() < 2:
		return out
	# (P2-1135) the space ring puts no new body upstream of a saturated junction (but ring.json junction.density.keep)
	out.why = "dense"
	if ls.has("dense") and Density.holds(ls, str(p.id), float(d[2]), float(Density.conf(c).keep)):
		return out
	var kind := Live.kind_of((c.mix as Dictionary).get(Live.group_of(c, str(p.cls)), {}), float(d[1]))
	if kind == "" or not LaneRouter.usable(p, str(Bodies.kind(kind).get("mode", "car"))):
		kind = "two_wheeler"
	out.kind = kind
	out.why = "kind"
	if not LaneRouter.usable(p, str(Bodies.kind(kind).get("mode", "car"))):
		return out
	# (P2-1111) the live ring on the ledger puts down only on pieces whose conflict table is built
	out.why = "table"
	if ls.has("jn") and not p.has("cfb"):
		return out
	out.why = "way"
	if not Live._goes_on(t, p, str(Bodies.kind(kind).get("mode", "car")), Live.DEPTH):
		return out
	var kit := Buildings.kit_of_tile(p.get("tile"))
	var a: Dictionary = t.new_agent(kind, kit, int(d[4]))
	out.model = str(a.model)
	var k: Dictionary = a.k
	var vary: Array = k.get("vary", [0.9, 1.1])
	a.v0 = lerpf(float(vary[0]), float(vary[1]), float(d[3]))
	a.speed = float(k.get("speed", 8.0)) * float(a.v0) * START_K
	var w := window(float(a.hl), float(a.speed))
	# the spot: the whole window on the piece (a refusal past here is the piece being too short for the body)
	var lo := float(w[0])
	var hi := float(p.length) - float(w[1])
	out.why = "short"
	if hi < lo:
		return _back(t, out)
	var s := lerpf(lo, hi, float(d[2]))
	out.s = s
	var at: Vector3 = TG.frame(p, s, float(a.hw))[0]
	var dist := Vector2(at.x - focus.x, at.z - focus.z).length()
	out.why = "sight"
	if dist < float(c.clear_m) or dist > float(c.radius_m) or Live.in_zones(at.x, at.z, ls.zones) or t._in_sight(at, float(c.sight_m)):
		return _back(t, out)
	var sp: RefCounted = ls.space
	var b: Dictionary = sp.blocker(a.id, [[str(p.id), s - float(w[0]), s + float(w[1])]], float(a.hw))
	if b.has("by") or b.has("pass"):
		out.why = str(b.get("why", "foreign"))
		out["by"] = b.get("by")
		return _back(t, out)
	# granted: the body span (Space.enter adds its pose margin) and the run ahead, both inside the window just checked
	var e: Dictionary = sp.enter(a.id, PackedStringArray([str(p.id)]), s, float(a.hl), float(a.hw))
	if not bool(e.ok):
		out.why = str(e.get("why", "L"))
		return _back(t, out)
	sp.reach(a.id, s + float(w[1]))
	a.piece = str(p.id)
	a.s = s
	if ls.has("jn"):
		load(Live.SPACE_RING).joined(ls, a)
	t.body(a, kit)
	t.place(a, p)
	(a.node as Node3D).visible = true
	t.agents.append(a)
	t._dirty = true
	t.audit.putDown += 1
	t.audit.spawned[a.mode] = int(t.audit.spawned.get(a.mode, 0)) + 1
	t.audit.kinds[kind] = int(t.audit.kinds.get(kind, 0)) + 1
	ls.byClass[str(p.cls)] = int((ls.byClass as Dictionary).get(str(p.cls), 0)) + 1
	ls.frame = int(ls.frame) + (1 if str(p.id).begins_with("f:") else 0)
	t.count_entry(a, p)
	out.ok = true
	out.why = ""
	out["agent"] = a
	return out


## [behind, ahead]: how far a body of half length hl at speed v needs its piece free from its middle: its half length
## and the ledger's pose margin, plus the spawn gap behind and the gap and its stopping run ahead.
static func window(hl: float, v: float) -> Array:
	return [hl + Space.E_M + Live.GAP_M, hl + Space.E_M + Live.GAP_M + v * STOP_S]


## A refused attempt made an agent for its size: its id is given back (ids stay the granted bodies' count) and it has
## no body yet, so nothing else is left behind.
static func _back(t: Node, out: Dictionary) -> Dictionary:
	t._next_id -= 1
	return out

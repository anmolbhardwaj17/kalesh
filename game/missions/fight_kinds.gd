## The fight objectives and fails of a mission (P2-1169, GAMEPLAY_TRACK.md section 7 "M03 and M04 block"). Pure: no
## scene, node or autoload access. The world adapter (world_adapter.gd, through missions/actors/fight_actors.gd) reads
## the facts of the scene once a tick and asks done() and failing(); tests pass facts of their own.
##
## Facts (a Dictionary; every key optional):
##   beaten     {actor id: true} the mission fighters out of the fight (knocked out, surrendered or broken and fled)
##   dist       {actor id: metres} flat distance from the player's feet to each mission fighter that stands
##   stagger    {actor id: true} the fighters in the stagger phase now
##   arrested   {actor id: true} the fighters an arrest event named (player:arrest and any *:arrest {target})
##   wanted     the wanted level (0 to 3)
##   player_out true once the player's fighter is out (health 0: 'You were beaten')
##   busted     true once the wanted core's outcome is busted ('The police got you')
##   civilians_killed   civilian_killed crimes since the checkpoint
##   mode       "foot" or "vehicle"
##
## Kinds (objective `kind`):
##   fight        done once `n` (default: all) of the fighters in `actors` (or the one `actor`) are beaten
##   catch        done once the player, on foot, is within `within_m` (default CATCH_M) of `actor`, or it staggers or is
##                beaten (a fleeing actor reached or hit)
##   arrest       done once an arrest event named `actor`
##   lose_wanted  done once the wanted level is 0
## Fails (fail `when`):
##   player_down          the player's fighter is out
##   busted               the wanted core's outcome is busted
##   civilian_killed      a civilian was killed since the checkpoint
##   actor_away_on_foot   the player was over `m` (default AWAY_M) from `actor` for `s` (default AWAY_S) seconds; the
##                        foot version of 'He got away'. Its time is counted in step() and starts again at a retry.
extends RefCounted

const KINDS: Array[String] = ["fight", "catch", "arrest", "lose_wanted"]
const FAILS: Array[String] = ["player_down", "busted", "civilian_killed", "actor_away_on_foot"]
## Kinds that name actors of kind fighter.
const ACTOR_KINDS: Array[String] = ["fight", "catch", "arrest"]
const CATCH_M := 2.0
const AWAY_M := 60.0
const AWAY_S := 10.0
## A count reaches its limit at count + EPS >= limit (60 steps of 1/60 s make 1 s; knowledge P2-1147).
const EPS := 1e-6

## "<actor>|<m>|<s>" -> seconds the player has been over m from the actor.
var away := {}


## Every fighter id an objective names: its `actors` list, else its `actor`.
static func ids_of(o: Dictionary) -> Array[String]:
	var out: Array[String] = []
	var a: Variant = o.get("actors")
	if a is Array:
		for x: Variant in a:
			out.append(str(x))
	elif str(o.get("actor", "")) != "":
		out.append(str(o.actor))
	return out


## True when the objective of a fight kind is done on these facts.
static func done(kind: String, o: Dictionary, f: Dictionary) -> bool:
	var beaten: Dictionary = f.get("beaten", {})
	match kind:
		"fight":
			var ids := ids_of(o)
			var need := int(o.get("n", ids.size()))
			var n := 0
			for id in ids:
				if bool(beaten.get(id, false)):
					n += 1
			return not ids.is_empty() and n >= need
		"catch":
			var id := str(o.get("actor", ""))
			if id == "":
				return false
			if bool(beaten.get(id, false)) or bool((f.get("stagger", {}) as Dictionary).get(id, false)):
				return true
			var d := float((f.get("dist", {}) as Dictionary).get(id, INF))
			return str(f.get("mode", "foot")) == "foot" and d <= float(o.get("within_m", CATCH_M)) + EPS
		"arrest":
			return bool((f.get("arrested", {}) as Dictionary).get(str(o.get("actor", "")), false))
		"lose_wanted":
			return int(f.get("wanted", 0)) <= 0
	return false


## One step of the timed fails in `fails` (the running objective's and the mission's): each actor_away_on_foot counts
## the seconds the player is over its distance from its actor, and starts again inside it.
func step(dt: float, fails: Array, f: Dictionary) -> void:
	var dist: Dictionary = f.get("dist", {})
	var beaten: Dictionary = f.get("beaten", {})
	for x: Variant in fails:
		if not (x is Dictionary) or str(x.get("when", "")) != "actor_away_on_foot":
			continue
		var id := str(x.get("actor", ""))
		var k := _away_key(x)
		var d := float(dist.get(id, INF))
		# a beaten actor is not getting away; one with no body (not spawned yet) neither
		if bool(beaten.get(id, false)) or not dist.has(id) or d <= float(x.get("m", AWAY_M)):
			away[k] = 0.0
		else:
			away[k] = float(away.get(k, 0.0)) + dt


## True when the fail `x` ({when, ...}) holds on these facts.
func failing(x: Dictionary, f: Dictionary) -> bool:
	match str(x.get("when", "")):
		"player_down":
			return bool(f.get("player_out", false))
		"busted":
			return bool(f.get("busted", false))
		"civilian_killed":
			return int(f.get("civilians_killed", 0)) > 0
		"actor_away_on_foot":
			return float(away.get(_away_key(x), 0.0)) + EPS >= float(x.get("s", AWAY_S))
	return false


## Any fail of `when` among `fails` holds (the adapter's failing(when, objective) answer).
func any_failing(when: String, fails: Array, f: Dictionary) -> bool:
	for x: Variant in fails:
		if x is Dictionary and str(x.get("when", "")) == when and failing(x, f):
			return true
	return false


func reset() -> void:
	away.clear()


static func _away_key(x: Dictionary) -> String:
	return "%s|%s|%s" % [x.get("actor", ""), x.get("m", AWAY_M), x.get("s", AWAY_S)]

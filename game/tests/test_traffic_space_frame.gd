## (P2-1191) Both causes of test_traffic_space_drawn.gd counted over the whole frame lane graph (every tile of the
## composite city set "frame", read as the ring reads it; the tiles are gitignored, so the test skips without them):
## - claim: every shallow pair two cars cannot pass abreast, two cars put down abreast with their fronts at its
##   stretch's start and driven on 2 s as the ledger ring drives them; an instance is a tick with invariant C broken
##   between them (the leapfrog). Boxes over OVER_M inside each other with C kept are printed apart (another class).
## - drawn gap: every pair the table compares by width (lines apart or opposite) whose stretch reaches a piece end where
##   the lanes turn or jog, a car or an auto drawn with its middle within its half length and the pad of that end
##   against a car or an auto drawn along the other piece's stretch; an instance is a pose the ledger grants (both put
##   down, no invariant broken) with the drawn boxes over OVER_M inside each other and their middles within 3 m of height
##   (the soak's level, traffic_geo.gd overlaps).
## Counts printed (main's ledger: both over 0); 0 after the fix.
extends RefCounted

const Space := preload("res://ai/traffic_space.gd")
const Conf := preload("res://ai/traffic_conflicts.gd")
const Follow := preload("res://ai/traffic_follow.gd")
const TG := preload("res://ai/traffic_geo.gd")
const Drawn := preload("res://tests/test_traffic_space_drawn.gd")
const Lanes := preload("res://world/systems/lanes.gd")
const TileIndex := preload("res://world/streaming/tile_index.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const CityIndex := preload("res://world/streaming/city_index.gd")
const Check := preload("res://tests/check.gd")

var t
var tree: SceneTree

## A joint whose pieces turn more than this (radians) or jog more than JOG_M is one a box runs on past.
const KINK := 0.035
const JOG_M := 0.05
## Rows printed of each cause.
const ROWS := 8
## Two bodies further apart in height than this stand on two levels (traffic_geo.gd overlaps), metres.
const LEVEL_M := 3.0


func test_both_causes_over_every_frame_tile() -> void:
	var index: RefCounted = TileIndex.open(CityIndex.CITY_DIR)
	if index.error != "" or str(index.stage) != "city":
		t.skip("no composite city tiles here (%s): npm run rimtiles in the main checkout" % index.error)
		return
	var t0 := Time.get_ticks_msec()
	var lanes: RefCounted = Lanes.new()
	var keys: Array[Vector2i] = []
	for key: Vector2i in index.tiles:
		if str(index.sets.get(key, "")) == "frame":
			keys.append(key)
			lanes.prefix[key] = CityIndex.lane_prefix(index, key)
	lanes.add_bridges(index.bridges)
	for key in keys:
		var tile: Dictionary = TileReader.read(index.path(key))
		if tile.ok:
			lanes.attach(tile, lanes.prepare(tile))
	var ids := PackedStringArray()
	for id: String in lanes.pieces:
		if id.begins_with("f:") and (lanes.pieces[id].get("pts", PackedVector3Array()) as PackedVector3Array).size() >= 2:
			ids.append(id)
	var t1 := Time.get_ticks_msec()
	Conf.build(lanes, ids)
	var t2 := Time.get_ticks_msec()
	var ab := _abreast(lanes, ids)
	var t3 := Time.get_ticks_msec()
	var run := _run_on(lanes, ids)
	var t4 := Time.get_ticks_msec()
	print("    every frame tile: %d tiles, %d pieces (read %.1f s, table %.1f s); %s" % [keys.size(), ids.size(), (t1 - t0) / 1000.0, (t2 - t1) / 1000.0, str(Check.machine_load().line)])
	print("    claim: %d shallow pairs two cars cannot pass abreast, %d driven, %d instances (%.1f s)%s" % [int(ab.pairs), int(ab.driven), int(ab.n), (t3 - t2) / 1000.0, _rows(ab.list)])
	print("    claim pairs whose boxes met with C kept (not this cause): %d%s" % [(ab.other as Array).size(), _rows(ab.other)])
	print("    drawn gap: %d width compared pairs at a piece end that turns or jogs, %d poses granted, %d instances (%.1f s)%s" % [int(run.pairs), int(run.poses), int(run.n), (t4 - t3) / 1000.0, _rows(run.list)])
	t.ok(ids.size() > 10000, "the whole frame lane graph read (%d pieces)" % ids.size())
	t.ok(int(ab.driven) > 20 and int(run.pairs) > 20, "both causes had places to look (%d pairs driven, %d pairs at a kink)" % [int(ab.driven), int(run.pairs)])
	t.ok(int(ab.n) == 0, "no two cars abreast leapfrog into a narrow shallow pair (%d: %s)" % [int(ab.n), ab.list])
	t.ok(int(run.n) == 0, "no pose at a kinked piece end granted with two boxes inside each other (%d: %s)" % [int(run.n), run.list])


static func _rows(list: Array) -> String:
	return "" if list.is_empty() else ":\n      " + "\n      ".join(PackedStringArray(list))


## The claim cause over pieces `ids`: {pairs, driven, n, list}.
static func _abreast(lanes: RefCounted, ids: PackedStringArray) -> Dictionary:
	var out := {"pairs": 0, "driven": 0, "n": 0, "list": [], "other": []}
	var sp0: RefCounted = Space.new(lanes)
	var hl := float(Drawn.CAR_ANY[0])
	var hw := float(Drawn.CAR_ANY[1])
	for xid in ids:
		var X: Dictionary = lanes.piece(xid)
		for c: Dictionary in Conf.of(X):
			var qid := str(c.q)
			if qid < xid or not qid.begins_with("f:"):
				continue
			var fw: Dictionary = Follow.pair(sp0, xid, c)
			if fw.is_empty():
				continue
			var Q: Dictionary = lanes.piece(qid)
			var ap: Dictionary = Follow.apart(sp0, xid, c)
			if not ap.is_empty() and float(ap.gap) >= 2.0 * hw + Follow.OPP_PASS_M + Follow.cov_of(X, hl) + Follow.cov_of(Q, hl):
				continue
			out.pairs = int(out.pairs) + 1
			# fronts abreast at the stretch's start (mapped onto the pair's axis), each body wholly before it
			var u: Vector2 = fw.u
			var at := Follow.along(X, float(c.s0), u)
			var q := Follow.first_at(Q, 0.0, float(Q.length), u, at)
			if absf(Follow.along(Q, q, u) - at) > 0.3 or q > float(c.q0) + 0.3:
				continue
			var rx: Array = round_route(lanes, xid, 12.0, 20.0)
			var rq: Array = round_route(lanes, qid, 12.0, 20.0)
			var ua := float(rx[1]) + float(c.s0) - hl - Space.E_M
			var ub := float(rq[1]) + q - hl - Space.E_M
			if ua < hl + Space.E_M or ub < hl + Space.E_M:
				continue
			var r: Dictionary = Drawn.drive_two(lanes, rx[0], ua, Drawn.CAR_ANY, rq[0], ub, Drawn.CAR_ANY, 2.0, 3.2)
			if not bool(r.put):
				continue
			out.driven = int(out.driven) + 1
			var row := "%s ~ %s: C breaks %d (first %s), worst %.2f m (%s)" % [xid, qid, int(r.breaks), r.firstBreak, float(r.worst), r.worstAt]
			if int(r.breaks) > 0:
				out.n = int(out.n) + 1
				if (out.list as Array).size() < ROWS:
					(out.list as Array).append(row)
			elif float(r.worst) > Drawn.OVER_M:
				(out.other as Array).append(row)
	return out


## The drawn gap cause over pieces `ids`: {pairs, poses, n, list}.
static func _run_on(lanes: RefCounted, ids: PackedStringArray) -> Dictionary:
	var out := {"pairs": 0, "poses": 0, "n": 0, "list": []}
	var sp0: RefCounted = Space.new(lanes)
	for xid in ids:
		var X: Dictionary = lanes.piece(xid)
		var lx := float(X.length)
		var kn_end := _kinked(lanes, X, true)
		var kn_start := _kinked(lanes, X, false)
		if kn_end == "" and kn_start == "":
			continue
		for c: Dictionary in Conf.of(X):
			var qid := str(c.q)
			if not qid.begins_with("f:") or not Follow.pair(sp0, xid, c).is_empty():
				continue
			if Follow.apart(sp0, xid, c).is_empty() and Follow.opp(sp0, xid, c).is_empty():
				continue
			var Q: Dictionary = lanes.piece(qid)
			for at_end: bool in [true, false]:
				var jid := kn_end if at_end else kn_start
				if jid == "" or (at_end and float(c.s1) < lx - 0.05) or (not at_end and float(c.s0) > 0.05):
					continue
				out.pairs = int(out.pairs) + 1
				var hit := _run_pair(lanes, X, at_end, jid, Q, c, out)
				if hit != "":
					out.n = int(out.n) + 1
					if (out.list as Array).size() < ROWS:
						(out.list as Array).append("%s %s %s beside %s: %s" % [xid, "->" if at_end else "<-", jid, qid, hit])
	return out


## The piece past X's end (at_end) or before its start that turns more than KINK or jogs more than JOG_M ("": none).
static func _kinked(lanes: RefCounted, X: Dictionary, at_end: bool) -> String:
	var xp: PackedVector3Array = X.pts
	var e := xp[xp.size() - 1] if at_end else xp[0]
	var dx := _end_dir(X, at_end)
	for nid: Variant in X.get("next" if at_end else "back", []):
		var N: Dictionary = lanes.piece(str(nid))
		if N.is_empty() or not str(nid).begins_with("f:") or (N.pts as PackedVector3Array).size() < 2:
			continue
		var np: PackedVector3Array = N.pts
		var n0 := np[0] if at_end else np[np.size() - 1]
		if absf(dx.angle_to(_end_dir(N, not at_end))) >= KINK or Vector2(n0.x - e.x, n0.z - e.z).length() >= JOG_M:
			return str(nid)
	return ""


## One kinked end of X against Q: the first granted pose with the drawn boxes inside each other ("" when none). The
## body on X has its middle within its half length and the pad of the end; the other along Q's stretch (3 m more each
## way). Geometry first (both drawn on their lines, keep left, no clamp), the ledger only for boxes that overlap.
static func _run_pair(lanes: RefCounted, X: Dictionary, at_end: bool, jid: String, Q: Dictionary, c: Dictionary, out: Dictionary) -> String:
	var xid := str(X.id)
	var lx := float(X.length)
	var head: Array = round_route(lanes, xid if at_end else jid, 6.0, 0.0)
	var tail: Array = round_route(lanes, jid if at_end else xid, 0.0, 8.0)
	var route: Array = (head[0] as Array) + (tail[0] as Array)
	var x0 := float(head[1]) + (0.0 if at_end else float(lanes.piece(jid).length))
	var rq: Array = round_route(lanes, str(Q.id), 6.0, 6.0)
	var lq := float(Q.length)
	for ka: Array in [Drawn.CAR_247, Drawn.AUTO_273]:
		var reach := float(ka[0]) + Follow.RUN_PAD
		var sa := lx - reach if at_end else 0.0
		var sa1 := lx if at_end else reach
		while sa <= sa1 + 1e-6:
			var A := _drawn_at(lanes, X, sa, ka)
			for kb: Array in [Drawn.CAR_247, Drawn.AUTO_273]:
				var sb := maxf(0.0, float(c.q0) - 3.0)
				while sb <= minf(lq, float(c.q1) + 3.0) + 1e-6:
					var Bq := _drawn_at(lanes, Q, sb, kb)
					if absf((Bq.p as Vector3).y - (A.p as Vector3).y) <= LEVEL_M and TG.box_overlap(A, Bq, 0.0) > Drawn.OVER_M:
						var r: Dictionary = Drawn.put_two(lanes, route, x0 + sa, ka, rq[0], float(rq[1]) + sb, kb)
						if bool(r.admitted):
							out.poses = int(out.poses) + 1
							if float(r.depth) > Drawn.OVER_M and absf((r.A.p as Vector3).y - (r.B.p as Vector3).y) <= LEVEL_M:
								return "%.2f m deep (A %s s %.2f, B s %.2f)" % [float(r.depth), r.A.piece, float(r.A.s), sb]
					sb += 0.5
			sa += 0.25
	return ""


## A route round piece `pid`: its first backs while they reach `back_m` behind its start, then it, then its first nexts
## while they reach `on_m` past its end. [route, route metres of pid's start].
static func round_route(lanes: RefCounted, pid: String, back_m: float, on_m: float) -> Array:
	var route := [pid]
	var off := 0.0
	var at: Dictionary = lanes.piece(pid)
	while off < back_m and route.size() < 6:
		var bk: Array = at.get("back", [])
		if bk.is_empty() or lanes.piece(str(bk[0])).is_empty() or str(bk[0]) in route:
			break
		at = lanes.piece(str(bk[0]))
		route.push_front(str(at.id))
		off += float(at.length)
	var ahead := 0.0
	at = lanes.piece(pid)
	while ahead < on_m and route.size() < 10:
		var nx: Array = at.get("next", [])
		if nx.is_empty() or lanes.piece(str(nx[0])).is_empty() or str(nx[0]) in route:
			break
		at = lanes.piece(str(nx[0]))
		route.append(str(at.id))
		ahead += float(at.length)
	return [route, off]


static func _end_dir(P: Dictionary, at_end: bool) -> Vector2:
	var pts: PackedVector3Array = P.pts
	var a := pts[pts.size() - 2] if at_end else pts[0]
	var b := pts[pts.size() - 1] if at_end else pts[1]
	return Vector2(b.x - a.x, b.z - a.z).normalized()


## A short body's box drawn centred on Q at s with the keep left (the ledger's clamp left out: a looser test pose).
static func _drawn_at(lanes: RefCounted, Q: Dictionary, s: float, k: Array) -> Dictionary:
	var fr: Array = TG.frame(Q, s, float(k[1]), TG.keeps_left(lanes, Q))
	var dir: Vector3 = fr[1]
	var flat := Vector3(dir.x, 0.0, dir.z).normalized()
	return {"p": fr[0], "f": flat, "l": Vector3(flat.z, 0.0, -flat.x), "hl": float(k[0]), "hw": float(k[1]), "vis": true}

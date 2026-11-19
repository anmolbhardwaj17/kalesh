## The placement layer resolver (P2-076 round 4, harness/design/WORLD_LOGIC.md "Coplanar layers", the placement
## half of the mesh finish step): the finish keeps the faces of one mesh out of each other's plane; this keeps two
## placements out of each other's plane. Any two placed meshes of a tile (facade modules and kit pieces, as
## buildings.gd cells_of places them) whose faces face the same way within 1 degree, lie within NEAR_M of one plane
## and overlap are resolved by themselves, once for every site:
##   1. one wins and the other steps off the shared plane along its normal by the shared layer table (layers.gd STEP,
##      whole steps until it clears every face near it): a piece steps out in front of what it is fixed on; of two
##      modules the later steps, with its whole wall column (every storey at that bay and their pieces move together,
##      so no storey seam opens) and never along its wall (that would open a seam with the next bay);
##   2. a piece that cannot step clear (it would land on another face) is left out, and so is the later of two modules
##      that cannot part (back to back on a party wall, or two buildings' fronts on one line: the shell behind draws its
##      own facade there; counted in `modules_out`).
## Only the faces near the two placements' shared box are judged (placement_audit.gd). The steps are gap arithmetic on
## the near face pairs (within NEAR_RANGE), then the whole tile is judged again with the steps applied, up to ROUNDS;
## what still fights after the last round is left out (never a new fight).
## Run by the placement pass (game/world/kits/tools/placement_pass.gd, node harness/bin/shimmer.mjs layers) over the
## baked tiles; its result is a small layers file per tile (game/data/layers/<tile folder>/<id>.json) that cells_of
## applies, so the streaming path pays nothing. game/tests/test_placement_layers.gd fails on any coplanar placement.
extends RefCounted

const LAYER := preload("res://world/kits/layers.gd")
## the committed layers files: one folder per tile folder (its name), a file per tile and an index.json
const DATA := "res://data/layers/"
const AUDIT := preload("res://world/kits/placement_audit.gd")
const FINISH := preload("res://world/kits/mesh_finish.gd")
const TILE_MESH := preload("res://world/systems/tile_mesh.gd")
## two faces nearer than this along their normal are a fight (mesh_finish.gd NEAR_M: the flicker scan flags 2 mm)
const NEAR_M := 0.003
## the face pairs kept for the step arithmetic: a step of up to MAX_OFF_PIECE can bring a face this near into a fight
const NEAR_RANGE := 0.03
## whole-tile judgements with the steps applied
const ROUNDS := 10
## the most a wall column steps off where it was baked: 1.25 cm out of its wall (a column that much proud of the next
## reads as the same wall), 2.5 cm up or down (a corner's two floor lines that far apart read as one)
const MAX_OFF := 0.0125
const MAX_OFF_UP := 0.025
## how far the steps of one placement may add up (the box pairs are found once, grown by this)
const GROW_M := 0.05
## steps tried, in layer steps along the shared normal (in front first)
## the step search: steps of half a millimetre
const SOLVE_M := 0.0005
## the most a piece steps off where it was baked (a sign board 2.5 cm proud of its wall still reads as fixed on it)
const MAX_OFF_PIECE := 0.025


## Placements of a cells_of result: [{mesh, xf, id, key, uid, piece, col}] (col: the wall column of a module, the
## column of the module a piece is fixed on).
static func placements(cells: Dictionary, types: Dictionary) -> Array:
	var out := []
	var host := {}
	for g: Dictionary in cells.groups:
		var buf: PackedFloat32Array = g.buffer
		var keys: PackedInt32Array = g.keys
		var piece := not types.has(str(g.id).get_slice(".", 0))
		for k in int(g.count):
			var o := k * 16
			var xf := Transform3D(Basis(Vector3(buf[o], buf[o + 4], buf[o + 8]), Vector3(buf[o + 1], buf[o + 5], buf[o + 9]), Vector3(buf[o + 2], buf[o + 6], buf[o + 10])), Vector3(buf[o + 3], buf[o + 7], buf[o + 11]))
			var p := {"mesh": g.mesh, "xf": xf, "id": str(g.id), "key": keys[k], "uid": "%s|%d" % [g.id, keys[k]], "piece": piece, "col": ""}
			if not piece:
				var bx := xf.basis.x.normalized()
				p.col = "%d:%d:%d" % [roundi(xf.origin.x * 20.0), roundi(xf.origin.z * 20.0), roundi(atan2(bx.z, bx.x) * 50.0)]
				host[keys[k]] = p.col
			out.append(p)
	for p: Dictionary in out:
		if p.piece:
			p.col = "p" + str(host.get(p.key, p.uid))
	return out


## The tile's building shells as one fixed placement (never stepped, never left out): put first, so a module or piece
## that lies in a shell wall's plane is the one that steps. {} when the tile has no shell.
static func shell_of(tile: Dictionary) -> Dictionary:
	var built := TILE_MESH.build(tile, {"building": null, TILE_MESH.OTHER: null}, ["building"], [])
	var m: Mesh = built.get("mesh")
	if m == null or m.get_surface_count() == 0:
		return {}
	return {"mesh": m, "xf": Transform3D.IDENTITY, "id": "shell", "key": -1, "uid": "shell|-1", "piece": false, "col": "shell", "fixed": true}


## Resolves the placements: {moves: {uid: [dx, dy, dz]}, drops: {uid: true}, left (fights not resolved), fights (at
## the start), rounds, ms}. `insts` from placements(); not changed.
static func resolve(insts: Array) -> Dictionary:
	var t0 := Time.get_ticks_msec()
	var n := insts.size()
	var off := PackedVector3Array()
	off.resize(n)
	var drop := PackedByteArray()
	drop.resize(n)
	var cols := {}
	for i in n:
		var c: String = insts[i].col
		if not cols.has(c):
			cols[c] = PackedInt32Array()
		var l: PackedInt32Array = cols[c]
		l.append(i)
		cols[c] = l
	# a module's own pieces (same instance key)
	var keyed := {}
	for i in n:
		var k: int = insts[i].key
		if not keyed.has(k):
			keyed[k] = PackedInt32Array()
		var kl: PackedInt32Array = keyed[k]
		kl.append(i)
		keyed[k] = kl
	var au := AUDIT.new()
	# the box pairs once (grown by what the steps can add up to); each round judges again only the pairs with a member
	# stepped since the last
	au.index(insts, NEAR_RANGE + GROW_M)
	var pairs := au.box_pairs()
	var of_pair := []
	of_pair.resize(pairs.size())
	var pairs_of := []
	pairs_of.resize(n)
	for i in n:
		pairs_of[i] = PackedInt32Array()
	for pi in pairs.size():
		var p: Vector2i = pairs[pi]
		var la: PackedInt32Array = pairs_of[p.x]
		la.append(pi)
		pairs_of[p.x] = la
		var lb: PackedInt32Array = pairs_of[p.y]
		lb.append(pi)
		pairs_of[p.y] = lb
	var dirty := PackedInt32Array()
	dirty.resize(pairs.size())
	dirty.fill(1)
	var fights0 := -1
	var left := 0
	var rounds := 0
	var judged := 0
	var trace := []
	var left_list := []
	var dropped_modules := 0
	for r in ROUNDS:
		rounds = r + 1
		var base := off.duplicate()
		for pi in pairs.size():
			if not dirty[pi]:
				continue
			dirty[pi] = 0
			var p: Vector2i = pairs[pi]
			of_pair[pi] = []
			if drop[p.x] or drop[p.y]:
				continue
			judged += 1
			var ca := _at(insts[p.x], off[p.x])
			var cb := _at(insts[p.y], off[p.y])
			var box := au.boxes[p.x].intersection(au.boxes[p.y])
			var seen := {}
			var list := []
			for fp: Array in au.face_pairs(ca, cb, box, NEAR_RANGE):
				var nv: Vector3 = fp[3]
				var sk := "%d:%d:%d:%d" % [roundi(nv.x * 50.0), roundi(nv.y * 50.0), roundi(nv.z * 50.0), roundi(float(fp[2]) * 2000.0)]
				if seen.has(sk):
					seen[sk][4] += float(fp[4])
					continue
				var rec := [p.x, p.y, nv, float(fp[2]), float(fp[4])]
				seen[sk] = rec
				list.append(rec)
			of_pair[pi] = list
		# near face pairs, one record per two placements, normal and gap: [a, b, n, g, area]
		var by := []
		by.resize(n)
		for i in n:
			by[i] = []
		var fights := []
		for pi in pairs.size():
			for rec: Array in of_pair[pi]:
				(by[rec[0]] as Array).append(rec)
				(by[rec[1]] as Array).append(rec)
				if absf(rec[3]) <= NEAR_M and not drop[rec[0]] and not drop[rec[1]]:
					fights.append(rec)
		if fights0 < 0:
			fights0 = fights.size()
		trace.append(fights.size())
		left = fights.size()
		left_list.clear()
		for rec: Array in fights.slice(0, 20):
			left_list.append("%s / %s n %s gap %.4f" % [insts[rec[0]].uid, insts[rec[1]].uid, str((rec[2] as Vector3).snapped(Vector3.ONE * 0.01)), float(rec[3])])
		if fights.is_empty():
			break
		if r == ROUNDS - 1:
			# the last round steps nothing (a step could start a new fight): what still fights is left out, which
			# never starts one (a piece, else the later module with its pieces)
			for rec: Array in fights:
				var a: int = rec[0]
				var b: int = rec[1]
				if drop[a] or drop[b]:
					continue
				var mv := _movers(insts, a, b)
				if insts[mv[0]].piece:
					drop[mv[0]] = 1
				else:
					for g: int in _own(insts, keyed, b):
						drop[g] = 1
					dropped_modules += 1
			left = 0
			left_list.clear()
			break
		# the largest overlaps first
		fights.sort_custom(func(x: Array, y: Array) -> bool: return float(x[4]) > float(y[4]))
		for rec: Array in fights:
			var a: int = rec[0]
			var b: int = rec[1]
			if drop[a] or drop[b] or absf(_gap(rec, off, base)) > NEAR_M:
				continue
			var movers := _movers(insts, a, b)
			var done := false
			for m: int in movers:
				if insts[m].get("fixed", false):
					continue
				var grp := _group(insts, cols, m)
				var nv: Vector3 = rec[2]
				if not insts[m].piece and absf((insts[m].xf as Transform3D).basis.x.normalized().dot(nv)) > 0.7:
					continue
				# a piece laid on a wall (the shared normal is its own out of the wall) only steps out in front of it;
				# a face across the wall (a stair's or a blade sign's side) steps either way
				var laid: bool = insts[m].piece and absf((insts[m].xf as Transform3D).basis.z.normalized().dot(nv)) > 0.7
				var most := MAX_OFF_PIECE if insts[m].piece else (MAX_OFF_UP if absf(nv.y) > 0.9 else MAX_OFF)
				var st := _step(grp, nv, by, off, base, drop, rec, m, laid, most)
				if is_nan(st) and not insts[m].piece and absf(nv.y) < 0.9:
					# no clear step for the whole column out of its wall: the module alone with its pieces (a storey
					# line of a few mm shows, never a fight)
					grp = _own(insts, keyed, m)
					st = _step(grp, nv, by, off, base, drop, rec, m, laid, most)
				if not is_nan(st):
					var d: Vector3 = nv * st
					for g: int in grp:
						off[g] += d
						for pi: int in pairs_of[g]:
							dirty[pi] = 1
					done = true
				if done:
					break
			if not done:
				var pc := -1
				for m: int in movers:
					if insts[m].piece:
						pc = m
						break
				if pc >= 0:
					drop[pc] = 1
				else:
					# two modules that cannot part: back to back on one wall line (a party wall, each looking into the
					# other's building) or one over the other (two buildings' fronts on one line). The later one and its
					# pieces are left out; the building shell behind it draws its own facade there
					for g: int in _own(insts, keyed, b):
						drop[g] = 1
					dropped_modules += 1
	var moves := {}
	var drops := {}
	for i in n:
		if drop[i]:
			drops[insts[i].uid] = true
		elif off[i] != Vector3.ZERO:
			var o := off[i]
			moves[insts[i].uid] = [snappedf(o.x, 1e-5), snappedf(o.y, 1e-5), snappedf(o.z, 1e-5)]
	return {"moves": moves, "drops": drops, "left": left, "fights": maxi(fights0, 0), "rounds": rounds, "judged": judged, "trace": trace, "left_list": left_list, "modules_out": dropped_modules, "ms": Time.get_ticks_msec() - t0}


## A placement with its offset (a copy with xf moved, or itself).
static func _at(p: Dictionary, o: Vector3) -> Dictionary:
	if o == Vector3.ZERO:
		return p
	var q := p.duplicate()
	q.xf = (p.xf as Transform3D).translated(o)
	return q


## The gap of a record now: its gap when judged plus the steps since.
static func _gap(rec: Array, off: PackedVector3Array, base: PackedVector3Array) -> float:
	var a: int = rec[0]
	var b: int = rec[1]
	var nv: Vector3 = rec[2]
	return float(rec[3]) + ((off[b] - base[b]) - (off[a] - base[a])).dot(nv)


## Which of two fighting placements steps, in the order to try: a piece before a module (the piece is laid on it),
## of two pieces the smaller, of two modules the later.
static func _movers(insts: Array, a: int, b: int) -> Array:
	var pa: bool = insts[a].piece
	var pb: bool = insts[b].piece
	if pa and not pb:
		return [a, b]
	if pb and not pa:
		return [b, a]
	if pa and pb:
		var va: float = (insts[a].mesh as Mesh).get_aabb().get_volume()
		var vb: float = (insts[b].mesh as Mesh).get_aabb().get_volume()
		return [a, b] if va < vb else [b, a]
	return [b, a]


## What moves with a placement: a piece alone; a module with its wall column and every piece on that column.
static func _group(insts: Array, cols: Dictionary, m: int) -> PackedInt32Array:
	if insts[m].piece:
		return PackedInt32Array([m])
	var c: String = insts[m].col
	var out: PackedInt32Array = (cols.get(c, PackedInt32Array([m])) as PackedInt32Array).duplicate()
	if cols.has("p" + c):
		out.append_array(cols["p" + c])
	return out


## A module with the pieces fixed on it (its instance key), without the rest of its wall column.
static func _own(insts: Array, keyed: Dictionary, m: int) -> PackedInt32Array:
	var out := PackedInt32Array([m])
	for i: int in keyed.get(insts[m].key, PackedInt32Array()):
		if i != m and insts[i].piece:
			out.append(i)
	return out


## The smallest step (m, along `nv`, in SOLVE_M steps up to `most` off where it was baked) that moves the group clear
## of the record `rec` and brings no near face pair of a group member and a placement outside the group into a fight
## (a fight along another normal stays for its own step); NAN when none. Each near face pair bans an open range of
## steps (its gap within NEAR_M + 0.5 mm); a `front` step only goes out, leaving the mover in front.
static func _step(grp: PackedInt32Array, nv: Vector3, by: Array, off: PackedVector3Array, base: PackedVector3Array, drop: PackedByteArray, rec: Array, m: int, front: bool, most: float) -> float:
	var inside := {}
	for g: int in grp:
		inside[g] = true
	# a group that holds both of the fighting placements (a piece and the wall it is on) cannot part them
	if inside.has(rec[0]) and inside.has(rec[1]):
		return NAN
	var t := NEAR_M + 0.0005
	var bans := PackedFloat64Array()
	for g: int in grp:
		for r: Array in by[g]:
			var a: int = r[0]
			var b: int = r[1]
			if (inside.has(a) and inside.has(b)) or drop[a] or drop[b]:
				continue
			var g1 := _gap(r, off, base)
			var own := is_same(r, rec)
			if not own and absf(g1) <= NEAR_M:
				continue
			var c := (1.0 if inside.has(b) else -1.0) * nv.dot(r[2])
			if absf(c) < 0.02:
				if own:
					return NAN
				continue
			var lo := (-t - g1) / c
			var hi := (t - g1) / c
			bans.append(minf(lo, hi))
			bans.append(maxf(lo, hi))
	var mover_b: bool = inside.has(rec[1])
	var cr: float = (1.0 if mover_b else -1.0) * nv.dot(rec[2])
	var g0 := _gap(rec, off, base)
	for i in range(1, int(most / SOLVE_M) + 1):
		for sg: float in ([1.0] if front else [1.0, -1.0]):
			var st := sg * SOLVE_M * float(i)
			if (off[m] + nv * st).length() > most:
				continue
			if front:
				# the mover ends in front of the other along the shared normal
				var g3 := g0 + st * cr
				if (mover_b and g3 <= 0.0) or (not mover_b and g3 >= 0.0):
					continue
			var ok := true
			for k in range(0, bans.size(), 2):
				if st > bans[k] and st < bans[k + 1]:
					ok = false
					break
			if ok:
				return st
	return NAN


## The layers folder of a tile folder (res://world/tiles/ -> res://data/layers/tiles/).
static func dir_of(tiles_dir: String) -> String:
	return DATA + tiles_dir.trim_suffix("/").get_file() + "/"


## The layers folder to read for a tile folder of bake `bake`: "" (with a warning) when its index.json was written for
## another bake or is missing, so a rebake without the pass draws as baked rather than with steps of other tiles.
static func source(tiles_dir: String, bake: String) -> String:
	var d := dir_of(tiles_dir)
	var f := d + "index.json"
	if not FileAccess.file_exists(f):
		push_warning("placement layers: no %s; run node harness/bin/shimmer.mjs layers (placements draw as baked)" % f)
		return ""
	var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(f))
	var got := str((j as Dictionary).get("bakeHash", "")) if j is Dictionary else ""
	if got != bake:
		push_warning("placement layers: %s is for bake %s, the tiles are %s; run node harness/bin/shimmer.mjs layers" % [f, got, bake])
		return ""
	return d


## The layers of one tile (decode: by module id and instance key; {} when the folder has no file for it).
static func read(dir: String, id: String) -> Dictionary:
	if dir == "":
		return {}
	var f := dir + id + ".json"
	if not FileAccess.file_exists(f):
		return {}
	var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(f))
	return decode(j) if j is Dictionary else {}


## A resolve() result as a compact file: moves {module id: [key, dx, dy, dz, ...]} in 0.01 mm, drops {id: [keys]}.
static func encode(res: Dictionary) -> Dictionary:
	var mv := {}
	for uid: String in res.moves:
		var id := uid.get_slice("|", 0)
		if not mv.has(id):
			mv[id] = []
		var o: Array = res.moves[uid]
		(mv[id] as Array).append_array([int(uid.get_slice("|", 1)), roundi(float(o[0]) * 1e5), roundi(float(o[1]) * 1e5), roundi(float(o[2]) * 1e5)])
	var dr := {}
	for uid: String in res.drops:
		var id := uid.get_slice("|", 0)
		if not dr.has(id):
			dr[id] = []
		(dr[id] as Array).append(int(uid.get_slice("|", 1)))
	return {"moves": mv, "drops": dr}


## A layers file as cells_of reads it: {moves {module id: {key: Vector3}}, drops {module id: {key: true}}}.
static func decode(j: Dictionary) -> Dictionary:
	var moves := {}
	var drops := {}
	var mv: Dictionary = j.get("moves", {})
	for id: String in mv:
		var l: Array = mv[id]
		var m := {}
		for i in range(0, l.size() - 3, 4):
			m[int(l[i])] = Vector3(float(l[i + 1]), float(l[i + 2]), float(l[i + 3])) * 1e-5
		moves[id] = m
	var dr: Dictionary = j.get("drops", {})
	for id: String in dr:
		var d := {}
		for k: Variant in dr[id]:
			d[int(k)] = true
		drops[id] = d
	return {"moves": moves, "drops": drops}


## A resolve() result as cells_of reads it (decode of encode, without the rounding).
static func by_id(res: Dictionary) -> Dictionary:
	var moves := {}
	var drops := {}
	for uid: String in res.moves:
		var id := uid.get_slice("|", 0)
		if not moves.has(id):
			moves[id] = {}
		var o: Array = res.moves[uid]
		moves[id][int(uid.get_slice("|", 1))] = Vector3(float(o[0]), float(o[1]), float(o[2]))
	for uid: String in res.drops:
		var id := uid.get_slice("|", 0)
		if not drops.has(id):
			drops[id] = {}
		drops[id][int(uid.get_slice("|", 1))] = true
	return {"moves": moves, "drops": drops}


## A short fingerprint of the module library's geometry (every mesh id, its surfaces' vertex counts and box): a
## layers file made with another library is stale (the bake test says so).
static func fingerprint(meshes: Dictionary) -> String:
	var ids := meshes.keys()
	ids.sort()
	var parts := PackedStringArray()
	for id: String in ids:
		var m: Mesh = meshes[id]
		var vc := 0
		for s in m.get_surface_count():
			vc += m.surface_get_array_len(s)
		var b := m.get_aabb()
		parts.append("%s:%d:%d:%.3f,%.3f,%.3f,%.3f,%.3f,%.3f" % [id, m.get_surface_count(), vc, b.position.x, b.position.y, b.position.z, b.size.x, b.size.y, b.size.z])
	return "%08x" % ("|".join(parts).hash())

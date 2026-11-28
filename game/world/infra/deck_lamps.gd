## The deck kit lamps' places (P2-673, P2-725), pure: where a deck's lamp poles stand on a world grid (stations), what
## lies over the decks of a tile as plan strips (overs: soffits, rail beds, metro and foot bridge decks, piers, portal
## beams and, from infra.gd with_near, the neighbouring tiles' strips), and each pole kept, hung under the deck over it,
## or left out (lamps_of, blocked, under). The road kit (kit_road.gd _lamps) draws them, the street lamp rig
## (street_lamp_place.gd, through infra.gd deck_lamps) lights their heads: both read lamps_of. clearance.mjs mirrors it.
extends RefCounted

const K := preload("res://world/infra/infra_kit.gd")

const LAMP_EVERY_M := 36.0
## (P2-725) stations(): a side's grid STAGGER of a spacing on; MIN_GAP of a spacing from the edge's last lamp.
const STAGGER := 0.5
const MIN_GAP := 0.6
## The deck lamp: its pole on the barrier, its arm in over the carriageway, its lens under the housing (P2-673: the
## street lamp rig lights it there).
const LAMP_H := 9.5
const LAMP_ARM := 2.2
const HEAD_DROP := 0.06
## (P2-673) A soffit fitting hangs only where the deck over stands this high over the road (else no lamp there).
const HANG_MIN := 4.6
## (P2-725) The pole column's footprint probed round its foot (blocked()).
const COLUMN_R := 0.3
## (P2-725) The Loha Pul's trusses stand 3.3 m out from its track (kit_rail.gd _truss), wider than RAIL_HALF.
const TRUSS_HALF := 3.6
const SLAB := 0.85
const RAIL_HALF := 2.6
const RAIL_BED := 1.15
const METRO_DEPTH := 2.2


## (P2-673) The kit lamps of one edge record (none on a foot bridge or a small bridge): [road (the edge at the lane top
## under the lamp), foot (the pole's foot on the barrier), out (unit, toward the carriageway), head (the lens centre the
## street lamp rig lights, under the head housing), the energy share, hung (a soffit fitting), the top of its drop rod
## (the solid face over the underside)]. A pole whose column or arm meets another deck of `ov` (overs()) becomes a fitting under it, hung over the
## carriageway when that underside stands HANG_MIN over the road, else it is left out. Pure: the kit and the street lamp
## rig (street_lamp_place.gd) read the same list.
static func lamps_of(e: Dictionary, ov: Array) -> Array:
	var out := []
	var v := str(e.v)
	if v.begins_with("FOB") or v == "BRI-MIN":
		return out
	var pts := K.points(e.p, 7)
	for st: Vector2 in stations(pts):
		var i := int(st.x)
		var f := st.y
		var qa: Array = pts[i]
		var qb: Array = pts[i + 1]
		var a := Vector3(float(qa[0]), float(qa[1]), float(qa[2]))
		var b := Vector3(float(qb[0]), float(qb[1]), float(qb[2]))
		var h := lerpf(maxf(0.05, float(qa[3]) - float(qa[1])), maxf(0.05, float(qb[3]) - float(qb[1])), f)
		if h > 0.6:
			var o := Vector3(float(qa[5]), 0.0, float(qa[6]))
			var road := a.lerp(b, f)
			var foot := road - o * 0.12 + Vector3.UP * h
			var tip := foot - o * LAMP_ARM
			var u := blocked(foot, o, ov)
			if is_nan(u.x):
				out.append([road, foot, -o, tip - o * 0.3 + Vector3.UP * (LAMP_H + 0.3 - HEAD_DROP), 1.0, false, NAN])
			else:
				# the underside where the head hangs: over the carriageway where the arm's head was, else nearer the
				# barrier (a deck over narrower than the one under: the rail deck of the Loha Pul)
				var at := Vector3.ZERO
				var uh := Vector2(NAN, 0.0)
				for k: float in [1.14, 0.5, 0.0]:
					if is_nan(uh.x):
						at = Vector3(foot.x, road.y, foot.z) - o * (LAMP_ARM + 0.3) * k
						uh = under(at, ov, 0.4, 40.0)
				if not is_nan(uh.x) and uh.x - road.y >= HANG_MIN:
					var y := uh.x - 0.45
					out.append([road, foot, -o, Vector3(at.x, y - HEAD_DROP, at.z), clampf((y - road.y) / (LAMP_H + h), 0.45, 1.0), true, uh.x + uh.y])
	return out


## (P2-725 round 2) What a deck pole at `foot` with its arm in along -`o` meets in `ov` (as under()): its column (the foot
## and COLUMN_R round it, from 0.4 m) and its arm and head (half way, the arm's end and the head, from 1.5 m under the
## top), so a rail bed or a pier beside the pole counts as well as one straight over its foot.
static func blocked(foot: Vector3, o: Vector3, ov: Array) -> Vector2:
	var side := Vector3(-o.z, 0.0, o.x)
	for d: Vector3 in [Vector3.ZERO, o * COLUMN_R, -o * COLUMN_R, side * COLUMN_R, -side * COLUMN_R]:
		var u := under(foot + d, ov, 0.4, LAMP_H + 0.5)
		if not is_nan(u.x):
			return u
	for k: float in [0.5, 1.0, (LAMP_ARM + 0.3) / LAMP_ARM]:
		var u := under(foot - o * LAMP_ARM * k, ov, LAMP_H - 1.5, LAMP_H + 0.5)
		if not is_nan(u.x):
			return u
	return Vector2(NAN, 0.0)


## (P2-725, owner: poles in pairs across a flyover) One edge's lamp stations [segment, share]: where it crosses a world
## grid of x (east-west runs) or z every LAMP_EVERY_M, STAGGER on for a face looking south or west, so a deck's sides
## and twin decks' facing sides stagger however points run or tiles cut (not the chord: drifts far out). Pure; clearance.mjs mirrors it.
static func stations(pts: Array) -> Array[Vector2]:
	var out: Array[Vector2] = []
	if pts.size() < 2:
		return out
	var a0: Array = pts[0]
	var a1: Array = pts[pts.size() - 1]
	var zrun := absf(float(a1[2]) - float(a0[2])) > absf(float(a1[0]) - float(a0[0]))
	var ax := 2 if zrun else 0
	var phase := LAMP_EVERY_M * (STAGGER if (-float(a0[5]) if zrun else float(a0[6])) > 0.0 else 0.0)
	var walk := 0.0
	var last := -INF
	for i in pts.size() - 1:
		var qa: Array = pts[i]
		var qb: Array = pts[i + 1]
		var ga := float(qa[ax])
		var gb := float(qb[ax])
		var len := Vector2(float(qb[0]) - float(qa[0]), float(qb[2]) - float(qa[2])).length()
		if absf(gb - ga) > 1e-5:
			var fs: Array[float] = []
			var k := ceili((minf(ga, gb) - phase) / LAMP_EVERY_M)
			while phase + k * LAMP_EVERY_M < maxf(ga, gb):
				fs.append((phase + k * LAMP_EVERY_M - ga) / (gb - ga))
				k += 1
			fs.sort()
			for f: float in fs:
				if walk + f * len - last >= LAMP_EVERY_M * MIN_GAP:
					out.append(Vector2(i, f))
					last = walk + f * len
		walk += len
	return out


## (P2-673) What lies over the decks of one tile's records, as plan strips: [ax, az, bx, bz, half width, lowest
## underside y at a, at b, the solid face over it, its depth to the top (m)]: every deck's underside (soffits: the T beams' feet, the slab
## SLAB over them), a rail bridge's deck (tracks on a bridge, kit_rail.gd _bridge: its girders' feet RAIL_BED under the
## sleepers, the plate 0.12), a metro deck (its girder METRO_DEPTH under the rail) and a foot bridge (1 m under its walk).
static func overs(recs: Dictionary) -> Array:
	var out := []
	for s: Dictionary in recs.get("soffits", []):
		var p: Array = s.p
		for i in range(0, p.size() - 11, 6):
			var wa := Vector2(float(p[i + 3]) - float(p[i]), float(p[i + 5]) - float(p[i + 2])).length()
			var wb := Vector2(float(p[i + 9]) - float(p[i + 6]), float(p[i + 11]) - float(p[i + 8])).length()
			out.append([(float(p[i]) + float(p[i + 3])) * 0.5, (float(p[i + 2]) + float(p[i + 5])) * 0.5, (float(p[i + 6]) + float(p[i + 9])) * 0.5,
				(float(p[i + 8]) + float(p[i + 11])) * 0.5, maxf(wa, wb) * 0.5, minf(float(p[i + 1]), float(p[i + 4])), minf(float(p[i + 7]), float(p[i + 10])), SLAB, SLAB + 0.5])
	for t: Dictionary in recs.get("tracks", []):
		var p: Array = t.p
		if int(t.get("b", 0)) == 0:
			continue
		for i in range(0, p.size() - 9, 5):
			if int(p[i + 4]) == 2 or int(p[i + 9]) == 2:
				var truss := str(t.get("v", "")) == "RBR-Y1"
				out.append([float(p[i]), float(p[i + 2]), float(p[i + 5]), float(p[i + 7]), TRUSS_HALF if truss else RAIL_HALF, float(p[i + 1]) - RAIL_BED,
					float(p[i + 6]) - RAIL_BED, RAIL_BED - 0.12, RAIL_BED + (8.7 if truss else 0.3)])
	for m: Dictionary in recs.get("metro", []):
		var p: Array = m.p
		for i in range(0, p.size() - 7, 4):
			out.append([float(p[i]), float(p[i + 2]), float(p[i + 4]), float(p[i + 6]), 4.6 if int(m.get("twin", 0)) == 1 else 2.8, float(p[i + 1]) - METRO_DEPTH, float(p[i + 5]) - METRO_DEPTH, 0.3, METRO_DEPTH + 0.5])
	for fb: Dictionary in recs.get("fobs", []):
		var p: Array = fb.p
		for i in range(0, p.size() - 3, 2):
			out.append([float(p[i]), float(p[i + 1]), float(p[i + 2]), float(p[i + 3]), float(fb.w) * 0.5, float(fb.h) - 1.0, float(fb.h) - 1.0, 0.3, 1.2])
	out.append_array(pier_strips(recs))
	# (P2-725) a portal pier's cross beam over the road under it: its underside y0, up to its top
	for b: Dictionary in recs.get("beams", []):
		var r: Array = b.get("r", [])
		if r.size() >= 8:
			var p0 := Vector2(float(r[0]), float(r[1]))
			var p1 := Vector2(float(r[2]), float(r[3]))
			var p2 := Vector2(float(r[4]), float(r[5]))
			var p3 := Vector2(float(r[6]), float(r[7]))
			var a := (p0 + p3) * 0.5
			var c := (p1 + p2) * 0.5
			out.append([a.x, a.y, c.x, c.y, maxf(p0.distance_to(p3), p1.distance_to(p2)) * 0.5, float(b.y0), float(b.y0), float(b.y1) - float(b.y0), float(b.y1) - float(b.y0)])
	# (P2-725) the strips of the neighbouring tiles that reach this tile's edges (infra.gd with_near): a rail bed or a
	# deck cut at the tile's side still stands over a pole near it
	out.append_array(recs.get("ov_near", []))
	return out


## (P2-725) Every pier's column as a plan strip in overs()'s form: its underside its foot (y0), its depth up to its top
## (y1), so a pole whose column stands in or against it (blocked()) is left out, or hung under the deck over.
static func pier_strips(recs: Dictionary) -> Array:
	var out := []
	for p: Dictionary in recs.get("piers", []):
		var c := Vector2(float(p.x), float(p.z))
		var nn := Vector2(-float(p.dz), float(p.dx)).normalized()
		var y0 := float(p.y0)
		var y1 := float(p.y1)
		var w := float(p.w)
		var reach := 0.0
		var half := 0.6
		match str(p.s):
			"portal":
				var flat: Array = p.get("ring", [])
				if flat.size() >= 6:
					var cc := Vector2.ZERO
					for k in flat.size() / 2:
						cc += Vector2(float(flat[k * 2]), float(flat[k * 2 + 1]))
					c = cc / float(flat.size() / 2)
					half = 0.0
					for k in flat.size() / 2:
						half = maxf(half, c.distance_to(Vector2(float(flat[k * 2]), float(flat[k * 2 + 1]))))
			"twin":
				reach = w * 0.5 - 0.6
				half = 0.8
			"single":
				reach = minf(w * 0.5, 1.1)
			"round":
				half = 0.5
			_:
				reach = maxf(0.0, maxf(0.6, w * 0.5) - 0.5)
		out.append([c.x - nn.x * reach, c.y - nn.y * reach, c.x + nn.x * reach, c.y + nn.y * reach, half, y0, y0, 0.0, y1 - y0])
	return out


## (P2-673) The lowest underside of `ov` over the plan point of `p` (within its strip's half width and 0.3 m) between
## `from` and `to` metres over p.y (or its top over `from`: a deck that overlaps the lamp's own), as (its y, its solid
## face over it), x NAN for none.
static func under(p: Vector3, ov: Array, from: float, to: float) -> Vector2:
	var best := Vector2(NAN, 0.0)
	for s: Array in ov:
		var a := Vector2(float(s[0]), float(s[1]))
		var d := Vector2(float(s[2]), float(s[3])) - a
		var l2 := d.length_squared()
		var f := clampf((Vector2(p.x, p.z) - a).dot(d) / l2, 0.0, 1.0) if l2 > 1e-6 else 0.0
		if (a + d * f).distance_to(Vector2(p.x, p.z)) > float(s[4]) + 0.3:
			continue
		var y := lerpf(float(s[5]), float(s[6]), f)
		if y + float(s[8]) - p.y > from and y - p.y < to and (is_nan(best.x) or y < best.x):
			best = Vector2(y, float(s[7]))
	return best

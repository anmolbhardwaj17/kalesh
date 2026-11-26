## The dent field of one car (P2-336, harness/design/VEHICLE_PLATFORM.md section 11 "Dents"): pure data, no nodes.
## A dent is a ball of influence in the car's Lean frame (the body mesh's own frame): centre `c`, radius `r`, push
## direction `dir` (unit, into the car), depth `depth` (m at the centre, before the part's cap), scrape amount `scrape`
## (0..1) and its direction `sdir` (unit, along the car's surface: the streaks run this way).
## - add(c, r, dir, depth, scrape, sdir): a hit. Within MERGE (0.6) of the larger radius of an old dent it deepens and
##   widens that dent; past `cap` dents the two nearest merge. Answers {id, base_depth, base_r} (the dent's depth and
##   radius before this hit: 0 for a new dent), so one impact over several ticks can set its dent again (grow).
## - grow(id, depth, r, scrape, sdir): a dent's depth and radius set to at least these (an impact that goes on).
## - offset(p, w, n): the move of a vertex at p with dent weight w (CUSTOM0.g) and its normal n (turned out of the body,
##   dent_bake.gd outward): the same sum the bake draws (dent_bake.gdshader), so tests and probes read what is drawn.
##   P2-465 round 2: the shape is metal, not cloth: a push is a stiff shoulder (shoulder(): the middle pushed in flat, a
##   steep wall towards its rim), its creases are kinked folds (an uneven triangle wave: flat facets, sharp lines) and a
##   face the push runs along (the bonnet and the wings on a head-on) buckles out in a tent ridge across it; the folds
##   and the tent move a vertex along its normal (none without one: n zero).
## - pack() / unpack(bytes): DENT_BYTES a dent, quantised (mm, 10 um depth); uniforms(): the shader's arrays (and the
##   bake's, dent_bake.gd: each vertex's move is baked once from them when the field changes).
## The part's cap: the shader moves a vertex by at most CAP_M times its dent weight (the body intake writes the weight
## as the part's max dent over CAP_M, tools/vehicles/body/intake.mjs), so a dent never goes past its part's cap.
## No class_name: loaded by path.
extends RefCounted

## A hit within this share of the larger radius of an old dent deepens that dent.
const MERGE := 0.6
## The shader's per vertex cap (a dent weight of 1 moves 0.12 m at most; intake.mjs dent_m / 0.12).
const CAP_M := 0.12
## The deepest a dent's centre gets (a weight 1 panel at its cap).
const DEPTH_MAX := 0.12
const R_MIN := 0.18
## P2-465: 0.95 (was 0.7): a 60 km/h head-on with its contacts spread across the nose reaches the bonnet's front and
## the wings, as a crushed nose does; a hit with no spread keeps 0.7 at 60 km/h (radius_for).
const R_MAX := 0.95
## Depth grows with the speed change from MIN_KMH to FULL_KMH (section 11).
const MIN_KMH := 4.0
const FULL_KMH := 60.0
const DEPTH_POW := 1.4
## Bytes a dent packs to: centre 3 x int16 mm, radius uint16 mm, depth uint16 in 10 um, dir 3 x int8, scrape uint8,
## scrape dir 3 x int8.
const DENT_BYTES := 17
const PLAYER_CAP := 16
## The shape (P2-465 round 2; vehicle_p.gdshader dent_slope and dent_bake.gdshader use the same numbers): the creases'
## height over the dent's depth times its envelope, the share of a crease's period its steep face takes (a kink, not a
## wave), the tent's height over the depth, its ridge (in s, the squared distance over the squared radius), its half
## width (in s) and how far the creases' second wave bends it.
const FOLD := 1.3
const RISE := 0.3
const TENT := 0.5
const TENT_S0 := 0.35
const TENT_W := 0.3
const TENT_BEND := 0.12
const SHOULDER := 0.45

var cap := PLAYER_CAP
## [{id, c, r, dir, depth, scrape, sdir}]
var dents: Array[Dictionary] = []
## A dent merged into another answers the other's id.
var _alias := {}
var _next_id := 1
## Bumped on every change: the material uploads only a changed field.
var version := 0


func _init(n := PLAYER_CAP) -> void:
	cap = n


## The depth at the centre for a speed change (km/h): 0 at MIN_KMH, DEPTH_MAX at FULL_KMH, growing faster with
## speed between (t^DEPTH_POW: the energy of a hit grows with the square of its speed; a 30 km/h dent is about a third
## of a 60 km/h one).
static func depth_for(kmh: float) -> float:
	return DEPTH_MAX * pow(clampf((kmh - MIN_KMH) / (FULL_KMH - MIN_KMH), 0.0, 1.0), DEPTH_POW)


## The radius for a speed change and the spread of the contact points (m): a wide flat hit dents a wider patch; a
## 60 km/h hit takes the whole nose (0.7 m).
static func radius_for(kmh: float, spread := 0.0) -> float:
	var t := clampf((kmh - MIN_KMH) / (FULL_KMH - MIN_KMH), 0.0, 1.0)
	return clampf(0.24 + 0.46 * t + spread * 0.6, R_MIN, R_MAX)


## Two depths together: the deeper plus half the shallower, never past DEPTH_MAX.
static func combine(a: float, b: float) -> float:
	return minf(DEPTH_MAX, maxf(a, b) + 0.5 * minf(a, b))


func size() -> int:
	return dents.size()


func clear() -> void:
	dents.clear()
	_alias.clear()
	version += 1


func index_of(id: int) -> int:
	var k := id
	for i in 8:
		if not _alias.has(k):
			break
		k = int(_alias[k])
	for i in dents.size():
		if int(dents[i].id) == k:
			return i
	return -1


func add(c: Vector3, r: float, dir: Vector3, depth: float, scrape := 0.0, sdir := Vector3.ZERO) -> Dictionary:
	r = clampf(r, R_MIN, R_MAX)
	depth = clampf(depth, 0.0, DEPTH_MAX)
	scrape = clampf(scrape, 0.0, 1.0)
	var best := -1
	var best_d := INF
	for i in dents.size():
		var o: Dictionary = dents[i]
		var d := (o.c as Vector3).distance_to(c)
		if d < MERGE * maxf(float(o.r), r) and d < best_d:
			best = i
			best_d = d
	version += 1
	if best >= 0:
		var o: Dictionary = dents[best]
		var out := {"id": int(o.id), "base_depth": float(o.depth), "base_r": float(o.r), "merged": true}
		_fold(o, c, r, dir, depth, scrape, sdir, true)
		_snap(o)
		return out
	var nd := {"id": _next_id, "c": c, "r": r, "dir": _unit(dir, Vector3.BACK), "depth": depth, "scrape": scrape,
		"sdir": _unit(sdir, Vector3.ZERO)}
	_next_id += 1
	_snap(nd)
	dents.append(nd)
	var id := int(nd.id)
	if dents.size() > cap:
		_merge_nearest()
	return {"id": id, "base_depth": 0.0, "base_r": 0.0, "merged": false}


## Sets a dent's depth, radius and scrape to at least these (one impact over several ticks, its newest numbers).
func grow(id: int, depth: float, r: float, scrape := 0.0, sdir := Vector3.ZERO) -> void:
	var i := index_of(id)
	if i < 0:
		return
	var o: Dictionary = dents[i]
	var nd := clampf(depth, 0.0, DEPTH_MAX)
	var nr := clampf(r, R_MIN, R_MAX)
	if nd <= float(o.depth) and nr <= float(o.r) and scrape <= float(o.scrape):
		return
	o.depth = maxf(float(o.depth), nd)
	o.r = maxf(float(o.r), nr)
	if scrape > float(o.scrape) and sdir.length_squared() > 1e-6:
		o.sdir = _unit((o.sdir as Vector3) * float(o.scrape) + sdir.normalized() * (scrape - float(o.scrape)), sdir.normalized())
	o.scrape = maxf(float(o.scrape), clampf(scrape, 0.0, 1.0))
	_snap(o)
	version += 1


## Folds a hit into dent o: deepens (combine), widens, turns its direction by the depths.
func _fold(o: Dictionary, c: Vector3, r: float, dir: Vector3, depth: float, scrape: float, sdir: Vector3, near: bool) -> void:
	var d0 := float(o.depth)
	var w := depth / maxf(d0 + depth, 1e-6)
	o.c = (o.c as Vector3).lerp(c, w * (0.5 if near else 1.0))
	o.r = minf(R_MAX, maxf(float(o.r), r) * (1.15 if near else 1.0))
	o.dir = _unit((o.dir as Vector3) * d0 + _unit(dir, o.dir) * depth, o.dir)
	o.depth = combine(d0, depth)
	if sdir.length_squared() > 1e-6 and scrape > 0.0:
		o.sdir = _unit((o.sdir as Vector3) * float(o.scrape) + sdir.normalized() * scrape, sdir.normalized())
	o.scrape = maxf(float(o.scrape), scrape)


## The two nearest dents become one (the cap): the deeper keeps its id, the other's id answers it.
func _merge_nearest() -> void:
	var bi := 0
	var bj := 1
	var bd := INF
	for i in dents.size():
		for j in range(i + 1, dents.size()):
			var d := (dents[i].c as Vector3).distance_to(dents[j].c)
			if d < bd:
				bd = d
				bi = i
				bj = j
	var keep := bi if float(dents[bi].depth) >= float(dents[bj].depth) else bj
	var drop := bj if keep == bi else bi
	var a: Dictionary = dents[keep]
	var b: Dictionary = dents[drop]
	var r := minf(R_MAX, maxf(float(a.r), float(b.r)) + bd * 0.5)
	_fold(a, b.c, float(b.r), b.dir, float(b.depth), float(b.scrape), b.sdir, false)
	a.r = r
	_snap(a)
	_alias[int(b.id)] = int(a.id)
	dents.remove_at(drop)


## The dents' move of a point p with normal n (out of the body; zero: the push only), before its dent weight: each dent
## pushes along its direction by depth shoulder(s) (s the squared distance over the squared radius; a scrape's soft bowl
## (1 - s)^2), its kinked creases (their share by the push squared, so crossing creases never add up) and its tent move
## the point along n; the sum held to CAP_M. Mirrors dent_bake.gdshader and vehicle_p.gdshader dent_slope.
func field(p: Vector3, n := Vector3.ZERO) -> Vector3:
	var off := Vector3.ZERO
	var use_n := n.length_squared() > 0.25
	var bk_sum := 0.0
	var q_sum := 0.0
	var tent := 0.0
	for o: Dictionary in dents:
		var d := p - (o.c as Vector3)
		var r := float(o.r)
		var s := d.length_squared() / (r * r)
		if s < 1.0:
			var k := 1.0 - s
			var sc := float(o.scrape)
			var depth := float(o.depth)
			var h := depth * lerpf(shoulder(s), k * k, sc)
			off += (o.dir as Vector3) * h
			if use_n and sc < 1.0:
				var wv: Array = _waves(o)
				var fw: Vector4 = wv[0]
				var fe: Vector4 = wv[1]
				var v := d.dot(Vector3(fe.x, fe.y, fe.z)) + fe.w
				var sv := sin(v)
				var u := d.dot(Vector3(fw.x, fw.y, fw.z)) + fw.w + 1.6 * sv
				var f := u * INV_TAU - floorf(u * INV_TAU)
				var tw := f * (2.0 / RISE) - 1.0 if f < RISE else 1.0 - (f - RISE) * (2.0 / (1.0 - RISE))
				var am := 0.6 + 0.4 * cos(v)
				var hk := h * k
				var q := hk * hk + 1e-12
				bk_sum += FOLD * (1.0 - sc) * hk * tw * 0.4 * am * q
				q_sum += q
				var x := (s - TENT_S0 - TENT_BEND * sv) / TENT_W
				if absf(x) < 1.0:
					tent += TENT * depth * (1.0 - absf((o.dir as Vector3).dot(n))) * (1.0 - sc) * (1.0 - absf(x)) * (1.0 - absf(x))
	if q_sum > 0.0:
		off += n * (tent - bk_sum / q_sum)
	elif tent != 0.0:
		off += n * tent
	var l := off.length()
	return off * (CAP_M / l) if l > CAP_M else off


const INV_TAU := 1.0 / TAU


## A push's profile over s (the squared distance over the squared radius): flat in the middle to SHOULDER, then a steep
## smooth wall to the rim (no hard ring where it starts or ends: round 2's 1 - s^3 drew a ring over the bonnet).
static func shoulder(s: float) -> float:
	var e := clampf((s - SHOULDER) / (1.0 - SHOULDER), 0.0, 1.0)
	return 1.0 - e * e * (3.0 - 2.0 * e)


## The move of a vertex at p (Lean frame) with dent weight w (CUSTOM0.g) and normal n: field() times w, so never past
## w x CAP_M (the part's cap).
func offset(p: Vector3, w: float, n := Vector3.ZERO) -> Vector3:
	if w <= 0.0 or dents.is_empty():
		return Vector3.ZERO
	return field(p, n) * w


## A dent's two crease waves (uniforms d and e), worked out once a change (_snap clears them).
static func _waves(o: Dictionary) -> Array:
	if o.has("_w"):
		return o._w
	var c: Vector3 = o.c
	var dr: Vector3 = o.dir
	var sd: Vector3 = o.sdir
	var sc := float(o.scrape)
	var side := dr.cross(Vector3.UP)
	var fv := (side * 0.45 + Vector3(0.0, 0.8, 0.0) + dr * 1.2).lerp(sd.cross(dr) * 1.3, sc) * 11.0
	# a push's creases start where its centre falls; a scrape's run in one phase over the car (P2-336 round 2: the rows
	# of a scrape along a wall overlap, and their folds out of phase drew zig-zag highlights on the front wing)
	var ph := fposmod(c.dot(Vector3(12.9898, 78.233, 37.719)), 1.0) * TAU * (1.0 - sc)
	var ev := (side * 0.9 - Vector3(0.0, 0.3, 0.0) + dr * 0.5) * 9.0
	var pe := fposmod(c.dot(Vector3(39.346, 11.135, 73.156)), 1.0) * TAU
	var out := [Vector4(fv.x, fv.y, fv.z, ph), Vector4(ev.x, ev.y, ev.z, pe)]
	o["_w"] = out
	return out


## The shader's arrays: a (centre, 1 / radius squared), b (dir, depth), c (scrape dir, scrape), d (the creases' wave: a
## vector across the dent, upright creases a little slanted and along the push too, so the faces the push runs along
## buckle into creases across them (the bonnet and the wings on a head-on); along the scrape on a scraped dent; 11 per
## metre, and a phase
## from the centre), e (P2-465: the second wave that bends the creases and fades them along their length, about 9 per
## metre, its own phase), n.
func uniforms() -> Dictionary:
	var a := PackedVector4Array()
	var b := PackedVector4Array()
	var cc := PackedVector4Array()
	var dd := PackedVector4Array()
	var ee := PackedVector4Array()
	for o: Dictionary in dents:
		var c: Vector3 = o.c
		var dr: Vector3 = o.dir
		var sd: Vector3 = o.sdir
		var sc := float(o.scrape)
		var r := float(o.r)
		a.append(Vector4(c.x, c.y, c.z, 1.0 / (r * r)))
		b.append(Vector4(dr.x, dr.y, dr.z, float(o.depth)))
		cc.append(Vector4(sd.x, sd.y, sd.z, sc))
		var wv: Array = _waves(o)
		dd.append(wv[0])
		ee.append(wv[1])
	for i in range(dents.size(), PLAYER_CAP):
		a.append(Vector4(0.0, 0.0, 0.0, 0.0))
		b.append(Vector4.ZERO)
		cc.append(Vector4.ZERO)
		dd.append(Vector4.ZERO)
		ee.append(Vector4.ZERO)
	return {"a": a, "b": b, "c": cc, "d": dd, "e": ee, "n": dents.size()}


func pack() -> PackedByteArray:
	var out := PackedByteArray()
	out.resize(1 + dents.size() * DENT_BYTES)
	out[0] = dents.size()
	var at := 1
	for o: Dictionary in dents:
		var c: Vector3 = o.c
		for k in 3:
			out.encode_s16(at + k * 2, clampi(roundi(c[k] * 1000.0), -32767, 32767))
		out.encode_u16(at + 6, clampi(roundi(float(o.r) * 1000.0), 0, 65535))
		out.encode_u16(at + 8, clampi(roundi(float(o.depth) * 100000.0), 0, 65535))
		var dr: Vector3 = o.dir
		var sd: Vector3 = o.sdir
		for k in 3:
			out.encode_s8(at + 10 + k, clampi(roundi(dr[k] * 127.0), -127, 127))
		out[at + 13] = clampi(roundi(float(o.scrape) * 255.0), 0, 255)
		for k in 3:
			out.encode_s8(at + 14 + k, clampi(roundi(sd[k] * 127.0), -127, 127))
		at += DENT_BYTES
	return out


func unpack(bytes: PackedByteArray) -> bool:
	clear()
	if bytes.is_empty():
		return true
	var n := int(bytes[0])
	if bytes.size() < 1 + n * DENT_BYTES:
		return false
	var at := 1
	for i in mini(n, cap):
		var c := Vector3(bytes.decode_s16(at) / 1000.0, bytes.decode_s16(at + 2) / 1000.0, bytes.decode_s16(at + 4) / 1000.0)
		var dr := Vector3(bytes.decode_s8(at + 10), bytes.decode_s8(at + 11), bytes.decode_s8(at + 12)) / 127.0
		var sd := Vector3(bytes.decode_s8(at + 14), bytes.decode_s8(at + 15), bytes.decode_s8(at + 16)) / 127.0
		dents.append({"id": _next_id, "c": c, "r": bytes.decode_u16(at + 6) / 1000.0, "dir": dr,
			"depth": bytes.decode_u16(at + 8) / 100000.0, "scrape": bytes[at + 13] / 255.0, "sdir": sd})
		_next_id += 1
		at += DENT_BYTES
	version += 1
	return true


func report() -> Array:
	var out := []
	for o: Dictionary in dents:
		var c: Vector3 = o.c
		var dr: Vector3 = o.dir
		out.append({"id": o.id, "c": [snappedf(c.x, 0.001), snappedf(c.y, 0.001), snappedf(c.z, 0.001)], "r": snappedf(float(o.r), 0.001),
			"dir": [snappedf(dr.x, 0.01), snappedf(dr.y, 0.01), snappedf(dr.z, 0.01)], "depthMm": snappedf(float(o.depth) * 1000.0, 0.01),
			"scrape": snappedf(float(o.scrape), 0.01)})
	return out


## A dent's numbers on the packed steps (mm, 10 um, 1/127, 1/255): what is drawn is what a save gives back, exactly.
static func _snap(o: Dictionary) -> void:
	o.erase("_w")
	o.c = ((o.c as Vector3) * 1000.0).round() / 1000.0
	o.r = roundf(float(o.r) * 1000.0) / 1000.0
	o.depth = roundf(float(o.depth) * 100000.0) / 100000.0
	o.dir = ((o.dir as Vector3) * 127.0).round() / 127.0
	o.sdir = ((o.sdir as Vector3) * 127.0).round() / 127.0
	o.scrape = roundf(float(o.scrape) * 255.0) / 255.0


static func _unit(v: Vector3, fallback: Vector3) -> Vector3:
	return v.normalized() if v.length_squared() > 1e-8 else fallback

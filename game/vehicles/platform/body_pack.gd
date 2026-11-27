## The body pack (harness/design/VEHICLE_PLATFORM.md section 6, P2-329): everything after it (assembly, levels of
## detail, damage, mods, save) reads only the pack, so the platform does not care where a body's meshes come from
## (source `code`: built by a script in packs/<id>.gd; source `import`: a model file through the body intake, P2-344).
## A pack is a Dictionary in pack space: x right, y up from the ground at the ride position, z back, metres, the origin
## on the ground under the front axle's centre (assembler.gd moves it onto the fitted chassis).
##   {id, source: {kind, licence, credit}, needs (body_needs.gd), order: [part ids, in id order],
##    parts: {<id>: {idx (1..254, the CUSTOM0 part id), glass (bool), levels: [arrays], mount: {kind, pivot, axis,
##            limits_deg, parent (the part it is mounted on: it moves with it; required for kind `in`)}, damage: {dent_m, breaks, hold_n, mass_kg}, budget (level 0 triangles; 0: by kind),
##            hull ("lower", "upper" or "")}},
##    mounts: {<name>: {pos, dir, colour}}, hulls: [lower points, upper points], far (P2-330: one far proxy of the whole
##    body in the level format, part id 0; pack_models.gd needs it)}
## A level is the raw arrays of pack_geo.gd: {verts, norms, cols, uv2s, custom (4 bytes a vertex), idx}.
## `check(pack)` is body_pack_check: the parts a car must have, mount kinds, pivots inside their parts, hinge axes and
## limits, parents, levels, triangle budgets (per part and the whole car), classes 0 to 11, every loose edge flanged
## (both its ends in the dark class), CUSTOM0 part ids, damage blocks, mounts, the two hulls. It answers {ok, errors,
## stats}; every error is named `pack_<what>:<part or mount>[:detail]`.
## `load_id(id, ctx)` builds (and caches) a code pack, or reads an imported one (pack_import.gd, P2-335); `mesh(pack, ids, level)` merges parts into one surface.
## No class_name: loaded by path.
extends RefCounted

const BodyNeeds := preload("res://vehicles/platform/body_needs.gd")

const PACK_DIR := "res://vehicles/platform/packs/"
const MOUNT_KINDS := ["fixed", "hinge", "clips", "bonded", "in", "screws", "slide"]
## A sliding door (P2-451): this share of its travel (amount 0..SLIDE_POP) steps it out from the body, the rest slides it
## back along its track.
const SLIDE_POP := 0.2
const BREAKS := ["hang_fall", "flap_fly", "swing_fall", "bounce_fall", "dent_only", "crack_stay", "crack_shatter", "crack_dead", "fold_fall", "crack_fall", "fall", "none"]
const CLASS_MAX := 11
const CLS_DARK := 2
const MAX_LEVELS := 4
## The player's car (section 9, FIDELITY_BAR row 2): 40,000 triangles less the wheels (7,200) and the running gear
## (4,500): the whole body pack at level 0.
const CAR_TRIS := 28300
## A pack may carry its own level 0 budget `car_tris` (2026-11-26, orchestrator and owner: the player's own car up to
## 80,000 triangles with its wheels; P2-344 round 2, orchestrator 2026-11-26: an imported body's player level is a
## gentle cut of 200,000 to 300,000 triangles with its wheels, since only one is on screen), at most this: 300,000 less
## four imported wheels of about 4,900 and the running gear (about 6,300). P2-460: 277,000, as the Bichhoo's wheels and
## running gear measure about 23,900 (platform_bichhoo wholeCar 297,642 with a 273,700 body); its handle recesses and
## fuel flap cut finer (tools/vehicles/bodies/suv_bichhoo.parts.json gentle.fine) need about 2,000 more.
const CAR_TRIS_MAX := 277000
## The parts every car body has; one of REAR closes the back.
const REQUIRED_PARTS := ["bumper_f", "bumper_r", "bonnet", "door_fl", "door_fr", "roof", "glass_screen", "lamp_head_l",
	"lamp_head_r", "lamp_tail_l", "lamp_tail_r"]
const REAR := ["tailgate", "boot"]
## The mount points every body gives (section 7); a door also needs its handle mount `handle_<door>`.
const REQUIRED_MOUNTS := ["arch_fl", "arch_fr", "arch_rl", "arch_rr", "frame_f", "frame_r", "seat_driver", "seat_front",
	"seat_rear_l", "seat_rear_c", "seat_rear_r", "steering_wheel", "eye_driver", "lamp_head_l", "lamp_head_r",
	"lamp_tail_l", "lamp_tail_r", "plate_f", "plate_r", "exhaust", "fuel_filler", "tow_f", "tow_r", "roof_rack",
	"bull_bar", "camera"]
## Level 0 triangle budgets by part kind (the part id's prefix, longest first wins).
const BUDGETS := {"door": 3000, "bonnet": 2500, "tailgate": 2500, "boot": 2500, "roof_rails": 600, "roof": 2500,
	"bumper": 2500, "wing": 2000, "quarter": 2500, "sill": 900, "pillar": 600, "glass": 500, "lamp": 1200, "ind": 300,
	"mirror": 900, "grille": 1500, "plate": 200, "clad": 1200, "arch_liner": 600, "interior": 3500, "wipers": 400,
	"handle": 200}
## A pivot may sit this far outside its part's box (a hinge line on the part's skin).
const PIVOT_SLACK_M := 0.01


## Where a sliding door's pivot goes at amount a (0 shut, 1 open), from its shut place (P2-451): out to its side by
## out_m over the first SLIDE_POP of the amount, then along its track (axis) by travel_m.
static func slide_offset(mount: Dictionary, a: float) -> Vector3:
	var out := clampf(a / SLIDE_POP, 0.0, 1.0) * float(mount.get("out_m", 0.0)) * signf(float(mount.get("side", 1.0)))
	var run := clampf((a - SLIDE_POP) / (1.0 - SLIDE_POP), 0.0, 1.0) * float(mount.get("travel_m", 0.0))
	return Vector3(out, 0.0, 0.0) + (mount.get("axis", Vector3.BACK) as Vector3) * run


## The part kind of an id: its BUDGETS prefix ("" when none fits).
static func kind_of(id: String) -> String:
	var best := ""
	for k: String in BUDGETS:
		if id.begins_with(k) and k.length() > best.length():
			best = k
	return best


static func budget_of(part: Dictionary, id: String) -> int:
	var b := int(part.get("budget", 0))
	return b if b > 0 else int(BUDGETS.get(kind_of(id), 1500))


static func tris(level: Dictionary) -> int:
	return (level.idx as PackedInt32Array).size() / 3


## body_pack_check: {ok, errors, stats}.
static func check(pack: Dictionary) -> Dictionary:
	var errs: Array[String] = []
	var src: Variant = pack.get("source")
	if not (src is Dictionary) or not (str(src.get("kind", "")) in ["code", "import"]):
		errs.append("pack_bad_source:%s" % (src.get("kind", "") if src is Dictionary else "none"))
	elif str(src.kind) == "import" and (str(src.get("licence", "")) == "" or str(src.get("credit", "")) == ""):
		errs.append("pack_import_licence:%s" % pack.get("id", ""))
	var nb: Variant = pack.get("needs")
	if not (nb is Dictionary):
		errs.append("pack_needs:missing")
	else:
		for e: String in BodyNeeds.read(nb).errors:
			errs.append("pack_needs:" + e)
	var parts: Dictionary = pack.get("parts", {})
	if parts.is_empty():
		errs.append("pack_no_parts:%s" % pack.get("id", ""))
	for id: String in REQUIRED_PARTS:
		if not parts.has(id):
			errs.append("pack_missing_part:" + id)
	if not REAR.any(func(r: String) -> bool: return parts.has(r)):
		errs.append("pack_missing_part:tailgate_or_boot")
	var total := 0
	var ids := {}
	for id: String in parts:
		var p: Dictionary = parts[id]
		# an imported pack flanges the edges its parts map cut (`flange` "cut", P2-344): the file's own open borders are
		# the artist's and are not counted; tools/vehicles/body/audit.mjs checks the cut edges
		total += _check_part(id, p, parts, errs, bool(pack.get("raw", false)), str(pack.get("flange", "")) == "cut")
		var ix := int(p.get("idx", 0))
		if ix < 1 or ix > 254 or ids.has(ix):
			errs.append("pack_part_id:%s:%d" % [id, ix])
		ids[ix] = id
	var car := mini(int(pack.get("car_tris", CAR_TRIS)), CAR_TRIS_MAX)
	# a raw pack (P2-344, owner 2026-11-26: the full imported file for one car on screen, to get a feel) has no budgets
	# and no flanges; everything else is checked as for any pack
	var raw := bool(pack.get("raw", false))
	if total > car and not raw:
		errs.append("pack_over_budget:car:%d/%d" % [total, car])
	var mounts: Dictionary = pack.get("mounts", {})
	var want: Array = REQUIRED_MOUNTS.duplicate()
	for id: String in parts:
		if id.begins_with("door_"):
			want.append("handle_" + id)
	for m: String in want:
		var mv: Variant = mounts.get(m)
		if not (mv is Dictionary) or not ((mv as Dictionary).get("pos") is Vector3):
			errs.append("pack_missing_mount:" + m)
	var hulls: Variant = pack.get("hulls")
	if not (hulls is Array) or (hulls as Array).size() != 2:
		errs.append("pack_hulls:count")
	else:
		for k in 2:
			var pts: Variant = hulls[k]
			if not (pts is PackedVector3Array) or (pts as PackedVector3Array).size() < 4:
				errs.append("pack_hulls:%d:points" % k)
				continue
			var ab := _aabb(pts)
			if ab.size.x < 0.1 or ab.size.y < 0.1 or ab.size.z < 0.1:
				errs.append("pack_hulls:%d:flat" % k)
	return {"ok": errs.is_empty(), "errors": errs, "stats": {"parts": parts.size(), "tris": total, "mounts": mounts.size(), "raw": raw}}


## One part's checks; answers its level 0 triangles.
static func _check_part(id: String, p: Dictionary, parts: Dictionary, errs: Array[String], raw := false, cut_only := false) -> int:
	var levels: Array = p.get("levels", [])
	if levels.is_empty() or levels.size() > MAX_LEVELS:
		errs.append("pack_levels:%s:%d" % [id, levels.size()])
		return 0
	var l0: Dictionary = levels[0]
	var t0 := tris(l0)
	var last := t0
	for k in range(1, levels.size()):
		var t := tris(levels[k])
		if t > last:
			errs.append("pack_levels:%s:level %d has more triangles than the one before" % [id, k])
		last = t
	var bud := budget_of(p, id)
	if t0 > bud and not raw:
		errs.append("pack_part_over_budget:%s:%d/%d" % [id, t0, bud])
	var verts: PackedVector3Array = l0.verts
	var uv2s: PackedVector2Array = l0.uv2s
	var custom: PackedByteArray = l0.custom
	if verts.is_empty() or uv2s.size() != verts.size() or custom.size() != verts.size() * 4:
		errs.append("pack_arrays:%s" % id)
		return t0
	var bad := {}
	for uv: Vector2 in uv2s:
		var c := int(fposmod(uv.x, 16.0) + 0.01) if uv.x >= 0.0 else -1
		if c < 0 or c > CLASS_MAX or uv.x >= 64.0:
			bad[c if uv.x >= 0.0 and uv.x < 64.0 else int(uv.x)] = true
	for c: int in bad:
		errs.append("pack_bad_class:%s:%d" % [id, c])
	var ix := int(p.get("idx", 0))
	for i in verts.size():
		if custom[i * 4] != ix:
			errs.append("pack_part_id:%s:vertex %d carries %d" % [id, i, custom[i * 4]])
			break
	var loose := 0 if raw or cut_only else loose_edges(l0)
	if loose > 0:
		errs.append("pack_loose_edge:%s:%d" % [id, loose])
	var mount: Variant = p.get("mount")
	if not (mount is Dictionary) or not (str(mount.get("kind", "")) in MOUNT_KINDS):
		errs.append("pack_bad_mount_kind:%s:%s" % [id, mount.get("kind", "") if mount is Dictionary else "none"])
	else:
		var mk := str(mount.kind)
		if mk == "hinge":
			var pv: Variant = mount.get("pivot")
			var ax: Variant = mount.get("axis")
			if not (pv is Vector3) or not _aabb(verts).grow(PIVOT_SLACK_M).has_point(pv):
				errs.append("pack_pivot_outside:%s" % id)
			if not (ax is Vector3) or absf((ax as Vector3).length() - 1.0) > 0.01:
				errs.append("pack_bad_axis:%s" % id)
			var lim: Variant = mount.get("limits_deg")
			if not (lim is Array) or (lim as Array).size() != 2 or float(lim[0]) > float(lim[1]) or float(lim[1]) > 180.0:
				errs.append("pack_bad_limits:%s" % id)
		elif mk == "slide":
			var spv: Variant = mount.get("pivot")
			var sax: Variant = mount.get("axis")
			if not (spv is Vector3) or not _aabb(verts).grow(PIVOT_SLACK_M).has_point(spv):
				errs.append("pack_pivot_outside:%s" % id)
			if not (sax is Vector3) or absf((sax as Vector3).length() - 1.0) > 0.01:
				errs.append("pack_bad_axis:%s" % id)
			var tr := float(mount.get("travel_m", -1.0))
			var om := float(mount.get("out_m", -1.0))
			if tr <= 0.0 or tr > 2.0 or om < 0.0 or om > 0.2 or absf(float(mount.get("side", 0.0))) != 1.0:
				errs.append("pack_bad_slide:%s" % id)
		var par := str(mount.get("parent", ""))
		if (mk == "in" and not parts.has(par)) or (par != "" and not parts.has(par)) or par == id:
			errs.append("pack_bad_parent:%s:%s" % [id, mount.get("parent", "")])
	var dm: Variant = p.get("damage")
	if not (dm is Dictionary) or not (str(dm.get("breaks", "")) in BREAKS) or float(dm.get("dent_m", -1.0)) < 0.0 \
			or float(dm.get("mass_kg", -1.0)) < 0.0:
		errs.append("pack_bad_damage:%s" % id)
	return t0


## Edges of a level used by one triangle only (vertices welded by position to 0.1 mm) whose two ends are not both in
## the dark class: an open edge with no flange. A welded point is dark when any vertex there is (P2-335: an imported
## part's flange starts on its border, so its root shares the point with the surface vertex; the first vertex's class
## alone made the answer depend on the vertex order).
static func loose_edges(level: Dictionary) -> int:
	var verts: PackedVector3Array = level.verts
	var uv2s: PackedVector2Array = level.uv2s
	var idx: PackedInt32Array = level.idx
	var weld := PackedInt32Array()
	weld.resize(verts.size())
	var keys := {}
	var dark := {}
	for i in verts.size():
		var k := Vector3i((verts[i] * 10000.0).round())
		if not keys.has(k):
			keys[k] = i
		weld[i] = keys[k]
		if int(fposmod(uv2s[i].x, 16.0) + 0.01) == CLS_DARK:
			dark[keys[k]] = true
	var count := {}
	for t in idx.size() / 3:
		for e in 3:
			var a := weld[idx[t * 3 + e]]
			var b := weld[idx[t * 3 + (e + 1) % 3]]
			var key := Vector2i(mini(a, b), maxi(a, b))
			count[key] = int(count.get(key, 0)) + 1
	var loose := 0
	for key: Vector2i in count:
		if int(count[key]) == 1 and not (dark.has(key.x) and dark.has(key.y)):
			loose += 1
	return loose


static func _aabb(pts: PackedVector3Array) -> AABB:
	var ab := AABB(pts[0], Vector3.ZERO)
	for q: Vector3 in pts:
		ab = ab.expand(q)
	return ab


## The box of a part's level (pack space).
static func part_aabb(part: Dictionary, level := 0) -> AABB:
	return _aabb((part.levels[level] as Dictionary).verts)


## The parts mounted on a part (their mount's parent), and theirs, in pack order.
static func children(pack: Dictionary, id: String) -> Array[String]:
	var out: Array[String] = []
	for c: String in pack.order:
		var m: Dictionary = pack.parts[c].mount
		if str(m.get("parent", "")) == id:
			out.append(c)
			out.append_array(children(pack, c))
	return out


## One surface of the parts `ids` at a level (CUSTOM0 RGBA8), moved by `offset` (pack space to the node's frame), its
## material set; null when the parts have no triangles.
static func mesh(pack: Dictionary, ids: Array, level: int, mat: Material, offset := Vector3.ZERO, name := "") -> ArrayMesh:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var u := PackedVector2Array()
	var cu := PackedByteArray()
	var at := PackedVector2Array()
	var ix := PackedInt32Array()
	for id: String in ids:
		var levels: Array = pack.parts[id].levels
		var l: Dictionary = levels[mini(level, levels.size() - 1)]
		var base := v.size()
		for p: Vector3 in l.verts:
			v.append(p + offset)
		n.append_array(l.norms)
		c.append_array(l.cols)
		u.append_array(l.uv2s)
		cu.append_array(l.custom)
		# the atlas UV (the plate sheet, P2-333): a level without one reads zero (the shader samples it only on a
		# textured class)
		var luv: Variant = l.get("uvs")
		if luv is PackedVector2Array and (luv as PackedVector2Array).size() == (l.verts as PackedVector3Array).size():
			at.append_array(luv)
		else:
			var z := PackedVector2Array()
			z.resize((l.verts as PackedVector3Array).size())
			at.append_array(z)
		for i: int in l.idx:
			ix.append(base + i)
	if ix.is_empty():
		return null
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = v
	arrays[Mesh.ARRAY_NORMAL] = n
	arrays[Mesh.ARRAY_COLOR] = c
	arrays[Mesh.ARRAY_TEX_UV] = at
	arrays[Mesh.ARRAY_TEX_UV2] = u
	arrays[Mesh.ARRAY_CUSTOM0] = cu
	arrays[Mesh.ARRAY_INDEX] = ix
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], {}, Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	m.surface_set_material(0, mat)
	m.resource_name = name
	return m


## The parts of a pack that draw in the glass surface, and the rest.
static func split(pack: Dictionary) -> Dictionary:
	var glass: Array[String] = []
	var body: Array[String] = []
	for id: String in pack.order:
		if bool(pack.parts[id].get("glass", false)):
			glass.append(id)
		else:
			body.append(id)
	return {"glass": glass, "body": body}


static var _cache := {}


## A code pack by id, built for a context (ctx: what its builder may need of the fitted car, e.g. frontAxleZ), cached
## per id and context. {} with an error printed when there is no builder.
static func load_id(id: String, ctx: Dictionary = {}) -> Dictionary:
	var key := "%s|%s" % [id, JSON.stringify(ctx)]
	if _cache.has(key):
		return _cache[key]
	var path := PACK_DIR + id + ".gd"
	if id == "" or not id.is_valid_filename() or not ResourceLoader.exists(path):
		# an imported pack (P2-335): the body intake's .glb, the same for every context
		var PackImport: GDScript = load("res://vehicles/platform/pack_import.gd")
		if PackImport.call("exists", id):
			var ip: Dictionary = PackImport.call("load_pack", id)
			_cache[key] = ip
			return ip
		push_error("body pack %s: no builder at %s and no imported pack" % [id, path])
		return {}
	var pack: Dictionary = (load(path) as GDScript).call("build", ctx)
	_cache[key] = pack
	return pack

## The buildings inside the Red Fort's walls (P2-364, owner 2026-11-25: "you have just made red blocks. Those are
## actually buildings inside Red Fort ... some of them are offices, some are like museums, some are like canteens, some
## are like reconstruction workplaces"). The bake hands every footprint inside the outer wall line and every marker
## structure placed there to the fort's kit as `interior` (tools/bake/landmarks/fortinterior.ts); the footprints stay
## where the map has them. Each is named and given its kind by game/data/red_fort_interior.json (by id), else by the
## rules there (its floors, size and class), and built by the kind's recipe beside this one: the British barracks
## (fort_barrack.gd), the Diwan-i-Aam, the Naubat Khana, the marble palaces, the Moti Masjid and the Shahi Burj
## (fort_diwan_i_aam.gd, fort_naubat_khana.gd, fort_marble_palace.gd), Chhatta Chowk (fort_chhatta_chowk.gd) and the
## ASI workshops, stores, posts, the canteen and a ruin (fort_workshop.gd). Built as a landmark of its own beside the
## fort (kit_build.gd `interior_of`): the fort's 8 parts are full with its wall. Parts by group, each building into its
## group's lightest part: 3 of palaces (floodlit at night as the real ones are), 4 of barracks (a softer wash), 1 of the
## workshops (dark).
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const F := preload("res://world/landmarks/recipes/red_fort_facade.gd")
const Barrack := preload("res://world/landmarks/recipes/fort_barrack.gd")
const Palace := preload("res://world/landmarks/recipes/fort_marble_palace.gd")
const Diwan := preload("res://world/landmarks/recipes/fort_diwan_i_aam.gd")
const Naubat := preload("res://world/landmarks/recipes/fort_naubat_khana.gd")
const Chhatta := preload("res://world/landmarks/recipes/fort_chhatta_chowk.gd")
const Works := preload("res://world/landmarks/recipes/fort_workshop.gd")

const DATA := "res://data/red_fort_interior.json"
## The parts of each group (8 in all, the hero rule).
const GROUPS := {"palace": 3, "barrack": 4, "works": 1}
## The night wash of each group's parts (lib_surface `flood`, landmarks.gd).
## (round 1: 1.8 blew the marble out white at 22:00)
const FLOOD := {"palace": 1.25, "barrack": 0.9}
## A part takes no more buildings once it holds this many triangles: the largest building (a long barrack, about
## 9,500) still lands under the hero rule's 25,000.
const PART_ROOM := 15400

static var _data := {}


static func data() -> Dictionary:
	if _data.is_empty():
		var f := FileAccess.open(DATA, FileAccess.READ)
		if f != null:
			var d = JSON.parse_string(f.get_as_text())
			if d is Dictionary:
				_data = d
	return _data


## Every interior footprint with its kind, name, group and photo: [{b, kind, name, group, photo, recipe, spec, area}],
## largest first.
static func classify(kit: Dictionary) -> Array:
	var d := data()
	var kinds: Dictionary = d.get("kinds", {})
	var named: Dictionary = d.get("buildings", {})
	var out := []
	var count := {}
	var list: Array = kit.get("interior", [])
	var rows := []
	for b: Dictionary in list:
		var poly := F.poly(b.get("ring", []))
		rows.append({"b": b, "area": absf(KitMesh._area(poly)) if poly.size() >= 3 else 0.0})
	rows.sort_custom(func(a: Dictionary, c: Dictionary) -> bool: return float(a.area) > float(c.area) or (float(a.area) == float(c.area) and str(a.b.id) < str(c.b.id)))
	for row: Dictionary in rows:
		var b: Dictionary = row.b
		var id := str(b.id)
		var spec: Dictionary = named.get(id, {})
		var kind := str(spec.get("kind", ""))
		if kind == "":
			kind = _rule(b, float(row.area))
		if kind == "skip":
			continue
		var k: Dictionary = kinds.get(kind, kinds.get("workshop", {}))
		var name := str(spec.get("name", ""))
		if name == "":
			name = str(b.get("name", "")) if b.get("name") != null else ""
		if name == "":
			count[kind] = int(count.get(kind, 0)) + 1
			name = "%s %d" % [str(k.get("what", kind)), int(count[kind])]
		out.append({"b": b, "kind": kind, "name": name, "group": str(k.get("group", "works")), "photo": str(k.get("photo", "")), "recipe": str(k.get("recipe", "")), "spec": spec, "area": row.area})
	return out


## The kind of a footprint the table does not name (game/data/red_fort_interior.json `rules`).
static func _rule(b: Dictionary, area: float) -> String:
	var lv = b.get("levels")
	var levels := int(lv) if lv != null else 0
	if str(b.get("cls", "")) == "ruins":
		return "ruin"
	if levels >= 3:
		return "victorian"
	if levels == 2 or area >= 700.0:
		return "lime"
	if area < 45.0:
		return "post"
	return "workshop"


static func build(m: KitMesh, kit: Dictionary, lm: Dictionary, lod: int) -> Dictionary:
	var list := classify(kit)
	var names := []
	for g: String in GROUPS:
		for k in int(GROUPS[g]):
			names.append("%s%d" % [g, k])
	var tallest := 0.0
	var seed := 0
	var centres := {}
	for g: String in GROUPS:
		centres[g] = _cluster(list, g, int(GROUPS[g]))
	for row: Dictionary in list:
		var b: Dictionary = row.b
		var g: String = row.group
		if lod >= 3 and float(row.area) < 1000.0:
			continue
		# (round 1, the cost check: parts filled lightest first spanned the whole fort, so every part kept level 0 to
		# 350 m past its middle plus half the fort) the part of its group whose middle is nearest, while it has room
		var c := _middle(b)
		var order := range(int(GROUPS.get(g, 1)))
		var mids: Array = centres[g]
		order.sort_custom(func(i: int, j: int) -> bool: return c.distance_to(mids[i]) < c.distance_to(mids[j]))
		# (none with room: the lightest of the group)
		var best := ""
		for k: int in order:
			if m.count("%s%d" % [g, k]) < PART_ROOM:
				best = "%s%d" % [g, k]
				break
		if best == "":
			best = "%s0" % g
			for k: int in order:
				if m.count("%s%d" % [g, k]) < m.count(best):
					best = "%s%d" % [g, k]
		m.use(best, "matte")
		var spec: Dictionary = row.spec
		var front := {}
		match str(row.kind):
			"victorian":
				front = Barrack.build(m, b, "victorian", int(spec.get("floors", 3)), lod)
			"lime", "office":
				front = Barrack.build(m, b, "lime", int(spec.get("floors", 2)), lod)
			"diwan_i_aam":
				front = Diwan.build(m, b, float(spec.get("front", 270.0)), lod)
			"naubat_khana":
				front = Naubat.build(m, b, float(spec.get("axis", 90.0)), lod)
			"chhatta_chowk":
				front = Chhatta.build(m, b, float(spec.get("axis", 90.0)), lod)
			"marble", "red_pavilion", "masjid", "burj":
				var s := spec.duplicate()
				s["style"] = {"marble": "marble", "red_pavilion": "red", "masjid": "masjid", "burj": "burj"}[str(row.kind)]
				front = Palace.build(m, b, s, lod)
			"canteen", "workshop", "yard", "post", "ruin":
				Works.build(m, b, str(row.kind), seed, lod)
			_:
				Works.build(m, b, "workshop", seed, lod)
		seed += 1
		# the ground floods of a floodlit building (palaces, barracks) at level 0, along its front
		if lod == 0 and FLOOD.has(g) and not front.is_empty() and front.has("o"):
			var every := 12.0 if g == "palace" else 20.0
			F.floods(m, front, float(b.base) + 0.05, every, 4.0, 5.0)
		tallest = maxf(tallest, m.top)
	var flood := {}
	for n: String in m.part_names():
		for g: String in FLOOD:
			if n.begins_with(g):
				flood[n] = FLOOD[g]
	return {"heightM": 0.0, "heightPart": "the buildings inside the walls", "flood": flood}


## The middle of a footprint (the mean of its ring).
static func _middle(b: Dictionary) -> Vector2:
	var c := Vector2.ZERO
	var ring: Array = b.get("ring", [])
	for q: Array in ring:
		c += Vector2(float(q[0]), float(q[1]))
	return c / maxf(1.0, ring.size())


## `k` middles for the buildings of group `g` (a few rounds of k-means from seeds spread along x + z, weighted by
## floor area): the group's parts each hold the buildings round one middle, so a part's box stays small.
static func _cluster(list: Array, g: String, k: int) -> Array:
	var pts := []
	for row: Dictionary in list:
		if row.group == g:
			pts.append([_middle(row.b), maxf(10.0, float(row.area))])
	if pts.is_empty():
		var none := []
		for i in k:
			none.append(Vector2.ZERO)
		return none
	pts.sort_custom(func(a: Array, b2: Array) -> bool: return (a[0] as Vector2).x + (a[0] as Vector2).y < (b2[0] as Vector2).x + (b2[0] as Vector2).y)
	var mids := []
	for i in k:
		mids.append(pts[mini(pts.size() - 1, int((i + 0.5) * pts.size() / float(k)))][0])
	for it in 8:
		var sum := []
		var wt := []
		for i in k:
			sum.append(Vector2.ZERO)
			wt.append(0.0)
		for p: Array in pts:
			var best := 0
			for i in k:
				if (p[0] as Vector2).distance_to(mids[i]) < (p[0] as Vector2).distance_to(mids[best]):
					best = i
			sum[best] += (p[0] as Vector2) * float(p[1])
			wt[best] += float(p[1])
		for i in k:
			if float(wt[i]) > 0.0:
				mids[i] = (sum[i] as Vector2) / float(wt[i])
	return mids


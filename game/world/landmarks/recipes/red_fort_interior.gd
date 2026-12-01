## The buildings inside the Red Fort's walls (P2-364, owner 2026-11-25: "you have just made red blocks. Those are
## actually buildings inside Red Fort ... some of them are offices, some are like museums, some are like canteens, some
## are like reconstruction workplaces"). The bake hands every footprint inside the outer wall line and every marker
## structure placed there to the fort's kit as `interior` (tools/bake/landmarks/fortinterior.ts); the footprints stay
## where the map has them. Each is named and given its kind by game/data/red_fort_interior.json (by id), else by the
## rules there (its floors, size and class), and built by the kind's recipe beside this one: the British barracks
## (fort_barrack.gd), the Diwan-i-Aam, the Naubat Khana, the marble palaces, the Moti Masjid and the Shahi Burj
## (fort_diwan_i_aam.gd, fort_naubat_khana.gd, fort_marble_palace.gd), Chhatta Chowk (fort_chhatta_chowk.gd) and the
## ASI workshops, stores, posts, the canteen and a ruin (fort_workshop.gd). Built as two landmarks beside the fort
## (kit_build.gd `interiors_of`, the fort's 8 parts are full with its wall): the palaces, the bazaar and the works, and
## the barracks. Parts by group (GROUPS), each building into the part of its group whose middle is nearest: the
## palaces (washed at night by their ground floods), the barracks (a softer wash, lanterns at the doors), the workshops
## (dark). The doors, windows, jali, rails, boards and lamps: red_fort_fittings.gd.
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
## The parts of each group. (Round 2) Three landmarks (kit_build.gd INTERIOR), each in the hero rule's 8 parts: the
## palaces with the bazaar, the barracks and the works, each part the buildings round one place (`_parts`).
## (P2-742) The palaces share 7: their landmark's eighth part is "lamp", the Chhatta Chowk's bay lanterns and shop tubes
## the look lights (fort_chhatta_chowk.gd), within the hero rule's 8 parts (landmark_heroes).
const GROUPS := {"palace": 7, "barrack": 8, "works": 8}
## (round 2) The level 0 triangles a metre of footprint outline of each kind about costs (its faces run along its
## outline; measured with fort_interior_list.gd, a tenth added), so the buildings share the parts of their group before
## any is built, the same at every level (`_parts`).
const COST := {"victorian": 66.0, "lime": 45.0, "office": 45.0, "marble": 72.0, "red_pavilion": 70.0, "masjid": 28.0, "burj": 14.0, "diwan_i_aam": 44.0, "naubat_khana": 75.0, "chhatta_chowk": 70.0, "workshop": 10.0, "yard": 30.0, "canteen": 40.0, "post": 10.0, "ruin": 10.0}
## A part takes a building while its estimated triangles stay under this (the hero rule's 25,000, a margin kept); a
## building opens an empty part rather than join one whose middle is further than PART_NEW_M.
const PART_CAP := 20000.0
const PART_NEW_M := 70.0
## The night wash of each group's parts per surface (lib_surface `flood`, landmarks.gd; `far` the far levels' wash).
## (round 1: 1.8 blew the marble out white at 22:00; round 2, the critic: "night walls are overbright cream with
## nothing lighting them", "the vault reads sunlit") The wash is the light of the ground floods drawn at the fronts,
## kept to what they would throw: white marble and lime take a fraction of the sandstone's strength (their albedo is
## three times the sandstone's), and the bazaar's lime inside the vault next to nothing: it is lit by its shops' bulbs.
## (P2-422) The sandstone's wash was tuned on the inside's own brighter stone (#9a5341, linear luminance 0.134); the
## inside now takes the fort's one stone (red_fort_gate.gd RED), so its wash is raised by the ratio of the two and the
## night reads as before.
const STONE_WAS := 0.134
static var STONE_UP: float = STONE_WAS / _lum(F.RED)
static var FLOOD := {
	"palace": {"matte": 1.1 * STONE_UP, "marble": 0.34, "plaster": 0.08, "far": 0.45, "fit": 1.0},
	"barrack": {"matte": 0.5 * STONE_UP, "plaster": 0.22, "far": 0.3, "fit": 1.0},
}


## A colour's linear luminance (Rec. 709).
static func _lum(c: Color) -> float:
	var l := c.srgb_to_linear()
	return 0.2126 * l.r + 0.7152 * l.g + 0.0722 * l.b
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
	# (round 2) the groups this landmark builds (kit_build.gd INTERIOR), all when the kit names none
	var only: Array = kit.get("groups", GROUPS.keys())
	var list := []
	for row: Dictionary in classify(kit):
		if str(row.group) in only:
			list.append(row)
	var tallest := 0.0
	var seed := 0
	var parts := _parts(list)
	for row: Dictionary in list:
		var b: Dictionary = row.b
		var g: String = row.group
		if lod >= 3 and float(row.area) < 1000.0:
			continue
		# (round 1, the cost check: parts filled lightest first spanned the whole fort, so every part kept level 0 to
		# 350 m past its middle plus half the fort; round 2: a full part sent the next building to the nearest part with
		# room, often across the fort, and the widest part, 943 m, set the reach of every part, landmarks.gd set_ranges)
		m.use(str(parts[str(b.id)]), "matte")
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
		# the ground floods of a floodlit building (palaces, barracks) at level 0, round every side the wash lands on
		# (P2-441: along its front only, its other sides were lit with no source)
		if lod == 0 and FLOOD.has(g):
			var every := 12.0 if g == "palace" else 20.0
			# (P2-661) round the built box when the recipe returns one (the Diwan-i-Aam: round its footprint, floods stood
			# inside the hall at its back wall)
			F.floods_round(m, front.get("ring", b.get("ring", [])), float(b.base) + 0.05, every, 4.0, 5.0)
		tallest = maxf(tallest, m.top)
	var flood := {}
	for n: String in m.part_names():
		for g: String in FLOOD:
			if n.begins_with(g):
				flood[n] = FLOOD[g]
	var out := {"heightM": 0.0, "heightPart": "the buildings inside the walls", "flood": flood}
	# (P2-742) the Chhatta Chowk's bay lanterns and shop tubes: the look lights the part "lamp" from them
	if m.has_meta("lamp_list"):
		out["lamps"] = {"lamp": m.get_meta("lamp_list")}
	return out


## The part of every building ({id: part name}), the same at every level: largest first, each building joins the
## part whose middle (of the buildings it holds so far) is nearest and that has room for its estimated triangles
## (COST by its outline, under PART_CAP); a part further off than PART_NEW_M loses to an empty one, so a part holds only
## the buildings round one place; with no room left anywhere, the nearest part.
static func _parts(list: Array) -> Dictionary:
	var out := {}
	for g: String in GROUPS:
		var k_parts := int(GROUPS[g])
		var sums := []
		var counts := []
		var load := []
		for k in k_parts:
			sums.append(Vector2.ZERO)
			counts.append(0)
			load.append(0.0)
		for row: Dictionary in list:
			if row.group != g:
				continue
			var c := _middle(row.b)
			var ring: Array = row.b.get("ring", [])
			var outline := 0.0
			for i in ring.size():
				var a: Array = ring[i]
				var b2: Array = ring[(i + 1) % ring.size()]
				outline += Vector2(float(a[0]), float(a[1])).distance_to(Vector2(float(b2[0]), float(b2[1])))
			var cost := outline * float(COST.get(str(row.kind), 50.0))
			var pick := -1
			var best := INF
			var nearest := 0
			var nearest_d := INF
			for k in k_parts:
				var d := PART_NEW_M if int(counts[k]) == 0 else c.distance_to((sums[k] as Vector2) / float(counts[k]))
				if int(counts[k]) > 0 and d < nearest_d:
					nearest_d = d
					nearest = k
				if float(load[k]) + cost <= PART_CAP and d < best:
					best = d
					pick = k
			if pick < 0:
				pick = nearest
			sums[pick] = (sums[pick] as Vector2) + c
			counts[pick] = int(counts[pick]) + 1
			load[pick] = float(load[pick]) + cost
			out[str(row.b.id)] = "%s%d" % [g, pick]
	return out


## The middle of a footprint (the mean of its ring).
static func _middle(b: Dictionary) -> Vector2:
	var c := Vector2.ZERO
	var ring: Array = b.get("ring", [])
	for q: Array in ring:
		c += Vector2(float(q[0]), float(q[1]))
	return c / maxf(1.0, ring.size())

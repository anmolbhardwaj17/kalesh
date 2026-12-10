## The composite city's joins (P2-468, city_index.gd): what the city scene adds when its index holds more than one
## set. The lane graph reads a frame tile's ids with the frame prefix and takes the bridge links across the pilot
## outline (lanes.gd prefix, add_bridges); the frame set's edge layer (exits, closed arms, closures, map edge) is
## built off the boot path for the tiles off the pilot (game/world/systems/city_edges.gd). Traffic and people keep to
## the pilot set in this pass (traffic_ring.gd puts no agent down on a frame piece; the people zones are pilot zones).
## The frame tiles' plain building masses (P2-475, game/world/systems/masses.gd) stream as one more system, and the kit
## pieces on them by zone family (P2-959, game/world/systems/mass_pieces.gd) as another.
extends RefCounted

const CityIndex := preload("res://world/streaming/city_index.gd")
const CityEdges := preload("res://world/systems/city_edges.gd")
const Masses := preload("res://world/systems/masses.gd")
const MassPieces := preload("res://world/systems/mass_pieces.gd")


## Sets up the joins on a city whose systems exist (before its first tile is read). Nothing for a one-set index.
static func attach(city: Node3D) -> void:
	var index: RefCounted = city.index
	if index.sets.is_empty():
		return
	for key: Vector2i in index.sets:
		var pre := CityIndex.lane_prefix(index, key)
		if pre != "":
			city.lanes.prefix[key] = pre
	city.lanes.add_bridges(index.bridges)
	city.lanes.sets = index.sets
	var edges: Node3D = CityEdges.new()
	edges.start(city, CityIndex.FRAME_DIR, index.frame_bake_hash)
	city.add_child(edges)
	city.set_meta("city_edges", edges)
	# (P2-475) the frame tiles' plain building masses (masses.gd); `--style-off=masses` leaves them out
	var ga: Node = (Engine.get_main_loop() as SceneTree).root.get_node_or_null("GameArgs")
	var off := str(ga.get("style_off")) if ga != null else ""
	if not bool(city.get("grey")) and not "masses" in off.split(","):
		var masses: RefCounted = Masses.new(city)
		if masses.setup(index.sets, index.frame_bake_hash):
			city.core.register(masses)
			city.set_meta("masses", masses)
			# (P2-959) the kit pieces on the masses by zone family (mass_pieces.gd); `--style-off=pieces` leaves them out
			if not "pieces" in off.split(","):
				var pieces: RefCounted = MassPieces.new(city, masses)
				if pieces.call("usable"):
					city.core.register(pieces)
					city.set_meta("mass_pieces", pieces)


## What state().world.city reports: tiles by set, the hashes, the bridges and the edge layer; null for one set.
static func info(city: Node3D) -> Variant:
	var index: RefCounted = city.index
	if index.sets.is_empty():
		return null
	var by := {}
	for key: Vector2i in index.sets:
		var s := str(index.sets[key])
		by[s] = int(by.get(s, 0)) + 1
	var live := {}
	for id: Variant in city.core.live_ids():
		var p := str(id).split("_")
		var s := str(index.sets.get(Vector2i(int(p[0]), int(p[1])), ""))
		live[s] = int(live.get(s, 0)) + 1
	var edges: Variant = city.get_meta("city_edges", null)
	var masses: Variant = city.get_meta("masses") if city.has_meta("masses") else null  # a null default still errors
	var pieces: Variant = city.get_meta("mass_pieces") if city.has_meta("mass_pieces") else null
	return {"masses": (masses as RefCounted).call("info") if masses != null else null, "pieces": (pieces as RefCounted).call("info") if pieces != null else null, "sets": by, "live": live, "compositeHash": index.composite_hash, "pilotBake": index.bake_hash, "frameBake": index.frame_bake_hash,
		"bridges": index.bridges.size(), "edges": (edges as Node).call("info") if edges != null and is_instance_valid(edges) else null}

## The skyline marks of the rim (P2-1021, tools/bake/lod/rim.ts, harness/data/landmark_list.json `skyline`): when the
## composite city's far meshes carry the rim (lod/index.json `rim`), each mark is drawn once, at its real bearing from
## India Gate: a mark the rim draws, or one drawn by nobody (drawnBy none: no sourced silhouette reads as it yet), loses
## its old backdrop silhouette (the landmarks' far stand-in), and a mark drawn by its infra kit (the Signature Bridge) is moved to the rim's place before
## the kit and its lamps are built. Without the rim (`--style-off=far` or `rim`, or a stale bake) nothing changes.
extends RefCounted

const CITY_LOD := "res://world/tiles_city/lod/index.json"


## The rim's marks of the composite city ({} when there is no rim for this city).
static func marks(composite_hash: String, off: PackedStringArray) -> Dictionary:
	if composite_hash == "" or "far" in off or "rim" in off or "farcity" in off or not FileAccess.file_exists(CITY_LOD):
		return {}
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(CITY_LOD))
	if typeof(parsed) != TYPE_DICTIONARY or str(parsed.get("bakeHash", "")) != composite_hash or not (parsed.get("rim") is Dictionary):
		return {}
	var out := {}
	for k: Variant in (parsed.rim as Dictionary).get("marks", []):
		if k is Dictionary:
			out[str(k.id)] = k
	return out


## Moves the infra-drawn marks in the skyline list (before Infra.skyline and the beacons read it).
static func place_infra(list: Array, rim_marks: Dictionary) -> void:
	for k: Dictionary in list:
		var m: Variant = rim_marks.get(str(k.get("id", "")))
		if m is Dictionary and str(m.get("drawnBy", "")) == "infra":
			var p: Array = m.pos
			# on the map's ground at the edge, as the rim stands its silhouettes (rim.ts baseY)
			k["pos"] = [float(p[0]), float(m.get("groundY", (k.pos as Array)[1])), float(p[1])]


## Drops the landmarks' far silhouettes of the marks the rim draws (never drawn twice), once the landmarks have built
## them (their _ready, which runs when the world enters the tree).
static func drop_far_when_ready(landmarks: Node, rim_marks: Dictionary) -> void:
	if rim_marks.is_empty():
		return
	if landmarks.is_node_ready():
		drop_far(landmarks.get("far_nodes"), rim_marks)
	else:
		landmarks.ready.connect(func() -> void: drop_far(landmarks.get("far_nodes"), rim_marks), CONNECT_ONE_SHOT)


static func drop_far(far_nodes: Array, rim_marks: Dictionary) -> void:
	for mi: Node3D in far_nodes.duplicate():
		var m: Variant = rim_marks.get(str(mi.get_meta("landmark", "")))
		# a mark the rim draws, or one drawn by nobody until a sourced silhouette reads as it (no mark beats a wrong one)
		if m is Dictionary and str(m.get("drawnBy", "")) in ["rim", "none"]:
			far_nodes.erase(mi)
			mi.queue_free()

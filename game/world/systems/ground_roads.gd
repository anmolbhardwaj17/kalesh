## Streamed system: the ground and the roads of a tile (every drawn mesh but the building shells: ground, plots,
## lawns, roads, markings, kerbs, footpaths, medians, walls, piers, deck undersides, the river bed and water),
## merged into one mesh with a surface per material. Built on a worker thread, attached in one step.
## Budget: one mesh step a tile; GPU 1.0 ms for roads and ground (perf_budgets.json world.gpuMs.roadsAndGround).
## Sun shadows (P2-1190): the drawn mesh casts none; one shadow-only mesh a tile does (tile_casters.gd ground: the raised
## parts, the flat ground at grade left out), ground_roads_casters_<tile>. `casters` false (--style-off=casters, the A/B)
## keeps the drawn mesh casting with every surface.
extends RefCounted

const TileMesh := preload("res://world/systems/tile_mesh.gd")
const TileCasters := preload("res://world/systems/tile_casters.gd")
const SKIP := ["building"]
## The plain shapes the infrastructure kits stand on (P2-034): colliders only when the folder has infra.json. The side
## walls of cuts and tunnels and a tunnel's ceiling are the tunnel kit's (P2-032, game/world/infra/kit_tunnel.gd).
const KIT_ENVELOPES := ["barrier", "fascia", "retaining", "abutment", "pier", "underside", "railbed", "fob", "platform", "wall", "ceiling"]

var id := "ground_roads"
var lane := "mesh"
var exclusive := true
var per_frame := 0
var budget_ms := 0.3
var root: Node3D
var materials: Dictionary
var live := 0
var triangles := 0
var skip: Array = SKIP.duplicate()
var casters := true
## Caster triangles of the live tiles (the merged shadow-only meshes).
var caster_triangles := 0


func _init(parent: Node3D, stand_ins: Dictionary) -> void:
	root = parent
	materials = stand_ins


func prepare(tile: Dictionary) -> Variant:
	if not casters:
		return TileMesh.build(tile, materials, [], skip)
	var sink := []
	var part := TileMesh.build(tile, materials, [], skip, Callable(), Callable(), sink)
	if part.get("mesh") != null:
		var c := TileCasters.ground(sink, (part.mesh as ArrayMesh).get_aabb())
		part["casters"] = c.mesh
		part["caster_triangles"] = int(c.triangles)
	return part


func attach(tile: Dictionary, part: Variant) -> bool:
	TileMesh.attach(root, id, tile, part)
	if part.has("casters") and part.node != null:
		(part.node as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		part["caster_node"] = TileCasters.node(root, "%s_%s_%s" % [id, TileCasters.NAME, tile.id], tile.origin, part.casters)
		caster_triangles += int(part.caster_triangles)
	part["on"] = true
	live += 1
	triangles += int(part.triangles)
	return true


func dispose(_tile: Dictionary, part: Variant) -> bool:
	if part.get("on", false):
		part["on"] = false
		live -= 1
		triangles -= int(part.triangles)
		if part.get("caster_node") != null:
			caster_triangles -= int(part.caster_triangles)
	var cn: Variant = part.get("caster_node")
	if cn != null and is_instance_valid(cn):
		if (cn as Node).is_inside_tree():
			(cn as Node).free()
		else:
			(cn as Node).queue_free()
	part["caster_node"] = null
	part["casters"] = null
	TileMesh.dispose(part)
	return true


func info() -> Dictionary:
	return {"tiles": live, "triangles": triangles, "casterTriangles": caster_triangles}

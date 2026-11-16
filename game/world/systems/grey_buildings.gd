## Streamed system of the grey drivable test (P2-200, --grey): the pilot's own baked building shells, as plain grey
## boxes, under one node the building key (B, game/ui/grey_hud.gd) hides or shows. Hidden by default: the grey test is
## about roads and terrain (owner 2026-11-16). Their collider faces are split off by colliders.gd `split_material`
## and leave the physics space with them, so a hidden building is never an invisible wall.
## Built on a worker thread like ground_roads.gd (TileMesh.build with only the `building` material), attached in one step.
extends RefCounted

const TileMesh := preload("res://world/systems/tile_mesh.gd")
const MATERIAL := "building"

var id := "grey_buildings"
var lane := "mesh"
var exclusive := true
var per_frame := 0
var budget_ms := 0.3
## The node every building mesh hangs under; its `visible` is the key's state.
var root: Node3D
var materials: Dictionary
var live := 0
var triangles := 0


## The caller adds `root` to the world after the streaming core (the core stays the world's first child).
func _init(stand_ins: Dictionary, shown: bool) -> void:
	root = Node3D.new()
	root.name = "GreyBuildings"
	root.visible = shown
	materials = stand_ins


func prepare(tile: Dictionary) -> Variant:
	return TileMesh.build(tile, materials, [MATERIAL], [])


func attach(tile: Dictionary, part: Variant) -> bool:
	TileMesh.attach(root, id, tile, part)
	part["on"] = true
	live += 1
	triangles += int(part.triangles)
	return true


func dispose(_tile: Dictionary, part: Variant) -> bool:
	if part.get("on", false):
		part["on"] = false
		live -= 1
		triangles -= int(part.triangles)
	TileMesh.dispose(part)
	return true


func shown() -> bool:
	return root.visible


func set_shown(on: bool) -> void:
	root.visible = on


func info() -> Dictionary:
	return {"shown": root.visible, "tiles": live, "meshes": root.get_child_count(), "triangles": triangles}

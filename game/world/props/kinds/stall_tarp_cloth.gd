## A variant of the pavement stall under a tarp (P2-772, owner photo 04 of Netaji Subhash Marg, Street View 2025-10:
## the stall market on the sand strip of the market side): clothes stall: folded shirts, sweaters and shawls in stacks on the takht and jackets on hangers from the front beam, under a new blue tarp on a tall frame.
## The mesh is stall_tarp's own build (stall_tarp.gd build_variant with P below); its asset library entry names
## stall_tarp as the kind it is a variant of (`variantOf`). At night it is drawn shut: NIGHT, the same frame with the
## tarp pulled down over the goods (game/world/systems/dressing.gd swaps the meshes; no bulb, so no light).
## Wear recipe: stall_tarp's (bamboo grey and split at its foot, the bed's edge polished, the sheet bleached on top).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const STALL := preload("res://world/props/kinds/stall_tarp.gd")
const SOURCE := "code_model"
const LOD_M := STALL.LOD_M
const SHADOW := STALL.SHADOW
const OPTS := STALL.OPTS
const IMAGES := STALL.IMAGES
const BAKE := STALL.BAKE
const COLLISION := STALL.COLLISION
const SEE_THROUGH := true
const NIGHT := "stall_tarp_cloth_shut"
## Where its seller stands by day: behind the bed at the back, facing the customers (the crowd's stall spots).
const VENDOR := STALL.VENDOR
const P := {"tarp": Color("#2b57a6"), "faded": Color("#6f8db8"), "hf": 2.3, "hb": 2.6, "base": "takht", "goods": "cloth", "patches": false, "bulb": false, "seed": 3}


static func build(lod: int) -> PM:
	return STALL.build_variant(lod, P)


static func high() -> PH:
	return STALL.high_variant(P)

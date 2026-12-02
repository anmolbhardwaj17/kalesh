## stall_tarp_orange shut for the night (P2-772): the same frame with its tarp pulled down over the front, the sides and the back
## to the paving, roped round the front poles and weighted with stones (stall_tarp.gd build_variant, `shut`). Drawn in
## place of stall_tarp_orange by night (dressing.gd, the day kind's NIGHT); never placed on its own.
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const PH := preload("res://world/props/prop_high.gd")
const STALL := preload("res://world/props/kinds/stall_tarp.gd")
const DAY := preload("res://world/props/kinds/stall_tarp_orange.gd")
const SOURCE := "code_model"
const LOD_M := STALL.LOD_M
const SHADOW := STALL.SHADOW
const OPTS := STALL.OPTS
const IMAGES := STALL.IMAGES
const BAKE := STALL.BAKE
const COLLISION := STALL.COLLISION


static func build(lod: int) -> PM:
	return STALL.build_variant(lod, _p())


static func high() -> PH:
	return STALL.high_variant(_p())


static func _p() -> Dictionary:
	var v: Dictionary = DAY.P.duplicate()
	v["shut"] = true
	return v

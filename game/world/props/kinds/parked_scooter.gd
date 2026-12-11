## Parked scooter (P2-850, B8; Street View 03 of Netaji Subhash Marg, 2025-10: black, white and grey scooters parked
## nose in among the commuter bikes). No code build: the mesh is the OLA Electric Activa of the traffic set (nijjar
## creative, Sketchfab, CC BY 4.0, credits veh_ola_scooter) rebuilt for parking by tools/assets/two_wheelers_model.mjs
## (repainted part by part with no source texture or badge, 1.83 m as modelled, on its centre stand, Delhi plates,
## wear baked in three states) and taken in by the intake as parked_scooter_baked.glb. This script only says how the
## game draws it; the street places it once its model is approved (game/data/props_baked.json). Its nose points -Z.
## No two in a row alike (VARY, prop_baked.gdshader): the wear state a step either way, the body panels in the baked
## grey or one of PAINTS (black, pearl white, red), and a helmet hung by its strap from the left grip (black) or the
## right one (white) on half of them (ADDONS: the model's helmet boxes in Godot's space, min x, y, z, max x, y, z;
## tools/assets/two_wheelers_model.test.mjs checks them). Collision: the model's own box (OMI physics in the glb).
extends RefCounted

const SOURCE := "blender_model"
const LOD_M := [25.0, 70.0, 180.0]
const SHADOW := [true, true, false]
const OPTS := {"metal_painted": {}, "metal_painted_dark": {}, "plastic_moulded": {}, "metal_galvanised": {}, "print_sign": {}}
const COLLISION := {}
const PAINT := "#7f8286"
const PAINTS := ["#2b2c2e", "#cfccc4", "#7a1d20"]
const ADDONS := [[-0.51, 0.743, -0.406, -0.26, 1.02, -0.126], [0.236, 0.743, -0.406, 0.486, 1.02, -0.126]]
## the look-dev stack's parking rows (lookdev_stack.gd): bikes 0.95 m apart side by side, rows 2.5 m apart
const STACK_STEP := [0.95, 2.5]
const VARY := {
	"all": {"addons": ADDONS},
	"metal_painted": {"wear": true, "paint": PAINT, "paints": PAINTS},
	"metal_painted_dark": {"wear": true},
	"metal_galvanised": {"wear": true},
	"plastic_moulded": {"wear": true},
	"print_sign": {"wear": true},
}

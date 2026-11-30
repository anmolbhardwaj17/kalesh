## The tunnel strips' light on the cars (P2-732, game/render/tunnel_lights.gd): under a roof the rig stands its lights on
## the two strip lines over the player's bore, along the heading; the strips of the other bore (past SIDE_M) and a
## point out of the tunnel get none.
extends RefCounted

const TunnelLights := preload("res://render/tunnel_lights.gd")
const TunnelLight := preload("res://world/infra/kit_tunnel_light.gd")

var t
var tree: SceneTree


## A straight bore running east 100 m at y 200, its strips 5.5 m up, 2 m either side of its middle (z 0); the other
## bore's strips 12 m south.
static func bores() -> Array:
	var segs := []
	var line := 0
	for z: float in [-2.0, 2.0, 10.0, 14.0]:
		for i in 10:
			segs.append({"a": Vector3(i * 10.0, 205.5, z), "b": Vector3(i * 10.0 + 10.0, 205.5, z), "line": line})
		line += 1
	return segs


func test_tunnel_lights_on_the_bore_strips() -> void:
	var segs := bores()
	var grid := TunnelLight.grid_of(segs)
	var r: Array = TunnelLights.place(segs, grid, Vector3(50.0, 200.0, 0.0), Vector3(1, 0, 0))
	var here: Array = r[0]
	var all: Array = r[1]
	t.ok(here.size() == 2, "both strips over the car light it (%d)" % here.size())
	t.ok(all.size() == TunnelLights.OFFSETS.size() * 2, "a light on each strip at every offset (%d)" % all.size())
	var zs := {}
	for p: Vector3 in all:
		zs[p.z] = true
		t.near(p.y, 205.5, 1e-3, "on the strip's height")
	t.ok(zs.size() == 2 and zs.has(-2.0) and zs.has(2.0), "only the strips of the player's bore, not the other bore's (%s)" % str(zs.keys()))
	var xs := all.map(func(p: Vector3) -> float: return p.x)
	t.near(xs.min(), 50.0 + TunnelLights.OFFSETS[0], 1e-3, "the row starts behind the car")
	t.near(xs.max(), 50.0 + TunnelLights.OFFSETS[-1], 1e-3, "and runs ahead of it along the heading")


func test_tunnel_lights_none_outside() -> void:
	var segs := bores()
	var grid := TunnelLight.grid_of(segs)
	# past the mouth (the strips end at x 100) and on the road over the roof
	var past: Array = TunnelLights.place(segs, grid, Vector3(140.0, 200.0, 0.0), Vector3(1, 0, 0))
	t.ok((past[0] as Array).is_empty() and (past[1] as Array).is_empty(), "40 m past the mouth: no strip light")
	var over: Array = TunnelLights.place(segs, grid, Vector3(50.0, 207.0, 0.0), Vector3(1, 0, 0))
	t.ok((over[0] as Array).is_empty(), "on the road over the roof: not under it")

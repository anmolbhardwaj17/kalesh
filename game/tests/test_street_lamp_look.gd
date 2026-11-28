## The street lamp look tests (split out of test_style.gd in P2-669, no change): kerb points of the stand-in rig, lamp
## colours by area, the pool and spill decal textures, the high fade and the spill gain.
extends RefCounted

const StreetLamps := preload("res://render/street_lamps.gd")
const StreetLampMeshes := preload("res://render/street_lamp_meshes.gd")

var t
var tree: SceneTree


## Lamp feet along a lane: one every spacing metres on each side, set out by half the width plus 1.3 m, facing the lane.
func test_street_lamp_kerb_points() -> void:
	# a lane running north (-Z) along x = 0, 100 m long, 3.5 m wide
	var pts := PackedVector3Array([Vector3(0, 0, 0), Vector3(0, 0, -50), Vector3(0, 0, -100)])
	var f: Array = StreetLampMeshes.kerb_points(pts, 3.5, 30.0)
	t.ok(f.size() == 6, "3 stations, 2 sides (%d)" % f.size())
	var q: Vector3 = f[0][0]
	t.near(q.x, -(1.75 + 1.3), 1e-4, "the kerb side of a north lane is west (left when traffic keeps left)")
	t.near(q.z, -15.0, 1e-4, "the first station half a spacing in")
	t.ok((f[0][1] as Vector3).is_equal_approx(Vector3(1, 0, 0)), "the kerb lamp faces the lane (east)")
	t.near((f[1][0] as Vector3).x, 1.75 + 1.3, 1e-4, "the right side lamp is east")
	t.near((f[4][0] as Vector3).z, -75.0, 1e-4, "spacing carries over the segment joint")


## Lamp colours by area (P2-075): warm white LED outside the old city (arterials, CP, Lutyens), part sodium on the old
## city poles and warm bulbs in its galis; the decal pool texture falls off from a bright middle to nothing at the rim.
func test_street_lamp_colours_by_area() -> void:
	var led := 0
	var sodium := 0
	for k in 100:
		var h := (k + 0.5) / 100.0
		var c: Color = StreetLamps.lamp_colour(false, false, h)
		t.ok(c == StreetLamps.LED_4000 or c == StreetLamps.LED_3500, "outside the old city every pole is LED (%.2f)" % h)
		if StreetLamps.lamp_colour(true, false, h) == StreetLamps.SODIUM:
			sodium += 1
		else:
			led += 1
	t.ok(sodium >= 6 and sodium <= 20, "about 1 in 8 old city poles is sodium, an accent (%d)" % sodium)
	t.ok(StreetLamps.lamp_colour(true, true, 0.1) == StreetLamps.BULB, "an old city gali bracket is a warm bulb")
	# LED warm white is far less saturated than sodium (3500 to 4000 K against about 2000 K)
	var sat := func(c: Color) -> float: return (c.r - c.b) / c.r
	t.ok(sat.call(StreetLamps.LED_4000) < 0.35 and sat.call(StreetLamps.SODIUM) > 0.6, "LED is near white, sodium orange")
	var tex: ImageTexture = StreetLampMeshes.pool_texture(32)
	var img := tex.get_image()
	t.ok(img.get_pixel(16, 16).r > 0.7, "the pool is bright in the middle")
	t.ok(img.get_pixel(0, 16).r < 0.03 and img.get_pixel(0, 0).r < 0.01, "and nothing at the rim")
	# P2-663: a cone's footprint with a defined edge, faint from high up. P2-669: shaped by the optic and the ground, not
	# a disc: longer along the road than across, under half behind the kerb line (the house-side shield)
	var big: Image = StreetLampMeshes.pool_texture(100).get_image()
	var along_px := big.get_pixel(90, 50).r
	var across_px := big.get_pixel(50, 90).r
	var road_px := big.get_pixel(50, 81).r
	var house_px := big.get_pixel(50, 18).r
	t.ok(along_px > across_px * 1.5 and house_px < road_px * 0.6 and big.get_pixel(99, 50).r < 0.02 and big.get_pixel(50, 99).r < 0.02 and StreetLampMeshes.high_fade(1.7) == 1.0 and StreetLampMeshes.high_fade(94.0) < 0.6, "a pole's pool: an oblong along the road (%.2f along, %.2f across), the house side dim (%.2f against %.2f), a defined edge, faded from high up" % [along_px, across_px, house_px, road_px])
	# P2-669: a gali bulb's spill holds to the walls across the gali and rises from a height
	var sp: Image = StreetLampMeshes.spill_texture(64).get_image()
	t.ok(sp.get_pixel(32, 54).r > sp.get_pixel(32, 32).r * 0.55 and sp.get_pixel(63, 32).r < 0.02 and StreetLampMeshes.spill_gain(1.7) == 1.0 and StreetLampMeshes.spill_gain(73.0) > 2.0, "a gali spill reaches its walls (%.2f of %.2f) and gains from a height" % [sp.get_pixel(32, 54).r, sp.get_pixel(32, 32).r])
	# a few dead and flickering lamps per long street, the rest lit; a flicker stays in 0..1 and dips sometimes
	var dead := 0
	var flick := 0
	for k in 1000:
		var st := StreetLampMeshes.lamp_state((k + 0.5) / 1000.0)
		dead += 1 if st == StreetLampMeshes.DEAD else 0
		flick += 1 if st == StreetLampMeshes.FLICKER else 0
	t.ok(dead >= 15 and dead <= 40 and flick >= 10 and flick <= 30, "about 1 in 40 dead, 1 in 50 flickering (%d, %d)" % [dead, flick])
	var lo := 1.0
	for k in 600:
		var f := StreetLampMeshes.flicker(k * 0.05, 7)
		t.ok(f >= 0.0 and f <= 1.0, "flicker in 0..1")
		lo = minf(lo, f)
	t.ok(lo < 0.2, "a flickering lamp blinks out now and then (%.2f)" % lo)

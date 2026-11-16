## The map key's projection (P2-200): where a world point lands on the design map of the grey test
## (game/ui/maps/grey_map.png, the road map roads_final_overview.png scaled) and back. The numbers come from
## game/data/grey_map.json, written with the image by tools/fixtures/gen_grey_fly.mjs from the overview's own frame.
## World metres (east +X, north -Z) to design km from India Gate (x east, y north): minus the pilot's pivot, z negated.
## Pure apart from reading the file, so game/tests/test_grey.gd checks it directly.
extends RefCounted

const PATH := "res://data/grey_map.json"


## The parsed calibration, {} when the file cannot be read or misses a field.
static func load_cal(path := PATH) -> Dictionary:
	var text := FileAccess.get_file_as_string(path)
	if text == "":
		return {}
	var d: Variant = JSON.parse_string(text)
	if not (d is Dictionary):
		return {}
	for k: String in ["image", "width", "height", "view", "pxPerKmX", "pxPerKmY", "padL", "padT", "pivot"]:
		if not (d as Dictionary).has(k):
			return {}
	return d


## Image pixel (u right, v down) of world (x, z). Pure.
static func world_to_px(cal: Dictionary, x: float, z: float) -> Vector2:
	var xk := (x - float(cal.pivot[0])) / 1000.0
	var yk := -(z - float(cal.pivot[1])) / 1000.0
	return Vector2(float(cal.padL) + (xk - float(cal.view[0])) * float(cal.pxPerKmX),
		float(cal.padT) + (float(cal.view[3]) - yk) * float(cal.pxPerKmY))


## World (x, z) of an image pixel, as Vector2(x, z). Pure.
static func px_to_world(cal: Dictionary, u: float, v: float) -> Vector2:
	var xk := (u - float(cal.padL)) / float(cal.pxPerKmX) + float(cal.view[0])
	var yk := float(cal.view[3]) - (v - float(cal.padT)) / float(cal.pxPerKmY)
	return Vector2(xk * 1000.0 + float(cal.pivot[0]), -yk * 1000.0 + float(cal.pivot[1]))


## The marker's turn on screen for a compass heading (0 north, clockwise, radians): the map is north up, so the
## arrow drawn pointing up turns by the heading itself. Pure.
static func marker_rotation(heading: float) -> float:
	return wrapf(heading, -PI, PI)

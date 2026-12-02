## (P2-435) The shop hours of game/render/shaders/shop_hours.gdshaderinc in GDScript, for the census (debug hook
## city('shops'), game/debug/shop_census.gd) and the tests: the project global kit_shut for an hour's light, and how far
## each shop's shutter is down from its bay's place and its trade. The shader stays the one that draws; this copy must
## give the same answer (test_shop_hours.gd reads the shader's tables and compares them with these).
extends RefCounted

## the share of each trade (interior_rooms.gd ROOMS order) still open at night, and already open at first light: the
## same numbers as SHOP_LATE and SHOP_EARLY of shop_hours.gdshaderinc
const SHOP_LATE := [0.3, 0.8, 0.5, 0.45, 0.3, 0.0, 1.0, 0.45, 0.2, 0.65, 0.9, 0.4, 0.95, 0.4, 0.35]
## (P2-435) each kit's share of SHOP_LATE (the kit materials' shop_late): the Chowk's bazaar about half its shops open at
## night (owner photo 02, P2-313), the market fronts of Netaji Subhash Marg and the hardware lanes few (GOLDEN_STREET.md:
## "a few shop interiors glow", the Radio Market's shutters down with 1 to 3 left open)
const KIT_LATE := {"market": 0.5, "hardware": 0.5}
## (P2-781, owner call 2026-12-02 "P2-781 board lamps after closing") each kit's share of its shut shops that keep their
## board lamps on until SIGNS_LATE_UNTIL (the kit materials' board_late; shop_hours.gdshaderinc lamp_kept), picked by the
## shop's place, never its trade: the golden market fronts about four in ten
const KIT_BOARD_LATE := {"market": 0.4}
const SIGNS_LATE_UNTIL := 23.5
## the shader's salt for that pick (LAMP_SALT of shop_hours.gdshaderinc)
const LAMP_SALT := Vector2(5.3, 29.1)
const SHOP_EARLY := [0.0, 0.35, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.6, 0.0, 0.95, 0.0, 0.0]
## interior_rooms.gd FOLD: a shop drawn as a folded room carries its room code plus this
const ROOM_FOLD := 32
## (P2-767) the hour's kit_shut as the style last set the project global (stylised_b.gd): door_goods.gd tick reads it
static var current := 0.0


## The shader's hash12 (Dave Hoskins) in the shader's own single floats. (P2-767) GDScript does `p.x * 0.1031` and the
## last product in 64-bit floats, the GPU in 32-bit: at the golden street's 4 km coordinates the two gave different
## hashes (the jeweller at 1292.03, -4324.57: h3 0.54 here, 0.26 in the shader), so the census called shut a shop the
## shader drew open and lit. Every step is now rounded to a 32-bit float (`f32`) in the shader's order.
static func hash12(p: Vector2) -> float:
	var px := f32(p.x)
	var py := f32(p.y)
	var k := f32(0.1031)
	var s := f32(33.33)
	var a := f32(_fract(f32(px * k)))
	var b := f32(_fract(f32(py * k)))
	var c := a
	var d := f32(f32(f32(a * f32(b + s)) + f32(b * f32(c + s))) + f32(c * f32(a + s)))
	a = f32(a + d)
	b = f32(b + d)
	c = f32(c + d)
	return f32(_fract(f32(f32(a + b) * c)))


## A value rounded to a 32-bit float (a shader float).
static func f32(x: float) -> float:
	var a := PackedFloat32Array([x])
	return a[0]


## GLSL fract: x - floor(x).
static func _fract(x: float) -> float:
	return x - floor(x)


## The shop room of a bay's custom data (its fourth float), or -1.
static func shop_room(custom_a: float) -> int:
	var r := int(floor(custom_a * 0.5)) - 1 if custom_a >= 2.0 else -1
	return r - ROOM_FOLD if r >= ROOM_FOLD else r


## How far down a shop's shutter is (0 open, 1 shut) at the global kit_shut, as shop_shut() of the shader.
static func late_of(kit: String) -> float:
	return float(KIT_LATE.get(kit, 1.0))


static func board_late_of(kit: String) -> float:
	return float(KIT_BOARD_LATE.get(kit, 0.0))


## The project global kit_signs_late at an hour: 1 from noon until SIGNS_LATE_UNTIL (the kept board lamps burn), else 0.
static func signs_late(hour: float) -> float:
	var h := fposmod(hour, 24.0)
	return 1.0 if h >= 12.0 and h < SIGNS_LATE_UNTIL else 0.0


## Does a shut shop at `o` keep its board lamps on (lamp_kept of the shader)?
static func lamp_kept(o: Vector3, board_late: float, signs: float) -> bool:
	var c := Vector2(floor(o.x * 4.0), floor(o.z * 4.0))
	return signs > 0.5 and hash12(c * 0.37 + LAMP_SALT) < board_late


static func shut(o: Vector3, custom_a: float, kit_shut: float, late_k := 1.0) -> float:
	var c := Vector2(floor(o.x * 4.0), floor(o.z * 4.0))
	var h1 := hash12(c * 0.71 + Vector2(11.3, 4.7))
	var h2 := hash12(c * 0.43 + Vector2(2.9, 17.1))
	var h3 := hash12(c * 0.29 + Vector2(23.5, 8.3))
	var room := shop_room(custom_a)
	var known := room >= 0 and room < SHOP_LATE.size()
	var day := 1.0 if h1 <= 0.04 else 0.0
	var t0 := 0.05 + 0.85 * h2
	if kit_shut > 1.0:
		var early: float = SHOP_EARLY[room] if known else 0.2
		return maxf(day, (1.0 if h3 >= early else 0.0) * smoothstep(t0, t0 + 0.05, kit_shut - 1.0))
	var late: float = (SHOP_LATE[room] if known else 0.2) * late_k
	return maxf(day, (1.0 if h3 >= late else 0.0) * smoothstep(t0, t0 + 0.05, kit_shut))


## The dawn weight of a light preset (stylised_b.gd _dawn_weight): 1 at first light, 0 by mid morning and by night.
static func dawn_weight(light: Resource) -> float:
	if float(light.sun_azimuth_deg) > 180.0 or float(light.sun_elevation_deg) < -5.0:
		return 0.0
	return clampf((20.0 - float(light.sun_elevation_deg)) / 13.0, 0.0, 1.0) * clampf((0.7 - float(light.night)) / 0.3, 0.0, 1.0)


## The project global kit_shut for a light preset (stylised_b.gd light_environment sets it from this): 0 by day, rising
## to 1 as the night comes, 1 plus the dawn left from first light.
static func kit_shut(light: Resource) -> float:
	# (P2-435) the shops close from 20:00 (night 0.935 on the day curve) to 20:30 (night 1): the market's fronts stay open
	# through the dusk and the early evening, three in four or more until 20:00 (they shut from 19:00 before)
	var shut_night := clampf((float(light.night) - 0.93) / 0.07, 0.0, 1.0)
	var shut_dawn := dawn_weight(light)
	return shut_night if shut_night >= shut_dawn else 1.0 + shut_dawn

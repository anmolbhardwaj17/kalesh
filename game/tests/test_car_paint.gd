## The paint of a platform car (P2-341, game/vehicles/platform/car_paint.gd): a build sheet with a paint list of the
## vehicle set takes one colour of it by a seed; 100 seeds give 5 or more colours of the suv list, each one of the list;
## the same seed always gives the same colour; the Bichhoo's sheet names the suv list and a light wear; the assembler's
## paint_of gives a caller's colour first, then the list by the vehicle's paint_seed.
extends RefCounted

const CarPaint := preload("res://vehicles/platform/car_paint.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const Assembler := preload("res://vehicles/platform/assembler.gd")

var t
var tree: SceneTree


func test_hundred_seeds_give_five_colours() -> void:
	var list := CarPaint.colours("suv")
	t.ok(list.size() >= 5, "the suv list has %d colours (5 or more)" % list.size())
	var seen := {}
	var off_list := 0
	for s in 100:
		var c := CarPaint.pick("suv", s)
		seen[c.to_html(false)] = true
		if not list.has(c):
			off_list += 1
	t.ok(seen.size() >= 5, "100 seeds give %d colours of the suv list (5 or more): %s" % [seen.size(), seen.keys()])
	t.ok(off_list == 0, "every pick is a colour of the list (%d off it)" % off_list)
	t.ok(CarPaint.pick("suv", 7) == CarPaint.pick("suv", 7), "the same seed gives the same colour")
	t.ok(CarPaint.pick("no_such_list", 3).a == 0.0, "an unknown list gives no colour")


func test_bichhoo_sheet_names_the_suv_list() -> void:
	var r := PlatformCars.build("suv_bichhoo")
	t.ok(r.ok, "suv_bichhoo fits (%s)" % r.error)
	if not r.ok:
		return
	var tune: Resource = r.tune
	t.ok(str(tune.get_meta("paints", "")) == "suv", "the sheet's paint list is suv")
	t.near(float(tune.get_meta("wear", -1.0)), 0.1, 0.0001, "the sheet's light wear 0.1")
	t.ok(CarPaint.colours("suv").has(tune.paint), "the tune's own paint is a colour of the list (%s)" % tune.paint.to_html(false))


## P2-460: the sheet's weights (the suv list's two near whites and the silver at a lower share): over 600 seeds the
## light colours (the whites and the silver) come up a third of the time or less, every colour still comes up.
func test_weights_thin_the_whites() -> void:
	var r := PlatformCars.build("suv_bichhoo")
	if not r.ok:
		t.ok(false, "suv_bichhoo fits")
		return
	var wts: Array = r.tune.get_meta("paint_weights", [])
	var list := CarPaint.colours("suv")
	t.ok(wts.size() == list.size(), "the sheet weights every colour of the suv list (%d of %d)" % [wts.size(), list.size()])
	var light := 0
	var seen := {}
	for s in 600:
		var c := CarPaint.pick("suv", s, wts)
		seen[c.to_html(false)] = true
		if c.get_luminance() > 0.6:
			light += 1
	t.ok(light <= 210, "light paints %d of 600 (a third or less)" % light)
	t.ok(seen.size() == list.size(), "every colour of the list still comes up (%d)" % seen.size())


func test_paint_of_seed_and_caller() -> void:
	var r := PlatformCars.build("suv_bichhoo")
	if not r.ok:
		t.ok(false, "suv_bichhoo fits")
		return
	var v := Node3D.new()
	v.set_meta("paint_seed", 42)
	var got := Assembler.paint_of(v, r.tune, Color.RED)
	var wts: Array = r.tune.get_meta("paint_weights", [])
	t.ok(got == CarPaint.pick("suv", 42, wts), "a vehicle's paint_seed picks from the list (%s)" % got.to_html(false))
	var seeds := {}
	for s in 100:
		v.set_meta("paint_seed", s)
		seeds[Assembler.paint_of(v, r.tune, Color.RED).to_html(false)] = true
	t.ok(seeds.size() >= 5, "100 cars of the sheet take %d colours (5 or more)" % seeds.size())
	v.free()

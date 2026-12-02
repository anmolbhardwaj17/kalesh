## Shop fronts by the hour (P2-435): no sign throws a glow quad on its wall (the white ovals round the blades of the
## look-judge PD-01, v04 and v17), an open shop puts its light on the pavement, the GDScript copy of the shop hours
## (game/world/kits/shop_hours.gd) carries the shader's tables, and the hours themselves: the fronts open by day, three
## in four or more still open at 20:00, at 22:00 about half in the Chowk and a few on the market fronts, and the morning.
extends RefCounted

const Library := preload("res://world/kits/module_library.gd")
const Buildings := preload("res://world/systems/buildings.gd")
const ShopHours := preload("res://world/kits/shop_hours.gd")
const DayCycle := preload("res://render/day_cycle.gd")
const Rooms := preload("res://world/kits/interior_rooms.gd")

var t
var tree: SceneTree


## The quads of a module's additive light surface by kind: [wall glows (white, upright), ground pools (white, flat),
## halos (a lamp's corona, painted black or green)].
static func _light_kinds(mesh: Mesh) -> Array:
	var kinds := [0, 0, 0]
	for si in mesh.get_surface_count():
		if mesh.surface_get_name(si) != "light":
			continue
		var a := mesh.surface_get_arrays(si)
		var n: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
		var c: PackedColorArray = a[Mesh.ARRAY_COLOR]
		var verts := [0, 0, 0]
		for i in n.size():
			if c[i].r < 0.5:
				verts[2] += 1
			elif absf(n[i].y) > 0.5:
				verts[1] += 1
			else:
				verts[0] += 1
		# (a quad is four corners)
		for k in 3:
			kinds[k] += ceili(float(verts[k]) / 4.0)
	return kinds


func test_no_sign_throws_a_glow_on_its_wall() -> void:
	var lib: Library = Buildings.library()
	var seen := {}
	var signs := 0
	var wall := 0
	var pools := 0
	for id: String in lib.meshes:
		var mesh: Mesh = lib.meshes[id]
		if seen.has(mesh):
			continue
		seen[mesh] = true
		var design: String = lib.design_of[id]
		if design == "door":
			continue
		var k := _light_kinds(mesh)
		wall += int(k[0])
		if Library.POOLS.has(design):
			signs += 1
			pools += int(k[1])
		if design in ["vboard", "vsign", "blade"]:
			t.ok(not lib.light_meshes.has(mesh), "%s: a vertical sign has no light surface (no spill on its wall)" % id)
	print("    sign light meshes %d, ground pools %d, wall glow quads %d" % [signs, pools, wall])
	t.ok(signs > 0 and pools >= signs, "every lit front board keeps its pool on the pavement (%d pools, %d boards)" % [pools, signs])
	t.ok(wall == 0, "no sign or shop light quad stands on a wall (%d)" % wall)


func test_an_open_shop_lights_the_pavement_in_front() -> void:
	var lib: Library = Buildings.library()
	var shops := 0
	var lit := 0
	for id: String in lib.meshes:
		if lib.design_of[id] != "shop":
			continue
		shops += 1
		var mesh: Mesh = lib.meshes[id]
		var k := _light_kinds(mesh) if lib.light_meshes.has(mesh) else [0, 0, 0]
		if int(k[1]) >= 1 and int(k[0]) == 0:
			lit += 1
	var tube: ShaderMaterial = lib.tube_light_material()
	t.ok(lit > 0, "shop fronts with tubes carry a pool on the pavement (%d of %d)" % [lit, shops])
	t.ok(float(tube.get_shader_parameter("gain")) > 0.2, "the tube light material lights its pool")
	# (the A/B setting: --shop-pool=off, or set_shop_pool live, drops the pool and keeps the tube halos)
	var was: bool = lib.shop_pool
	lib.set_shop_pool(false)
	t.ok(int(tube.get_shader_parameter("pool_on")) == 0, "set_shop_pool(false) turns the pool off on the kit's tube material")
	lib.set_shop_pool(was)
	t.ok(int(tube.get_shader_parameter("pool_on")) == (1 if was else 0), "and back")


func test_the_gdscript_hours_carry_the_shader_tables() -> void:
	var src := FileAccess.get_file_as_string("res://render/shaders/shop_hours.gdshaderinc")
	for pair: Array in [["SHOP_LATE", ShopHours.SHOP_LATE], ["SHOP_EARLY", ShopHours.SHOP_EARLY]]:
		var n := Rooms.ROOMS.size()
		var at := src.find("const float %s[%d] = {" % [pair[0], n])
		t.ok(at >= 0, "%s is in the shader" % pair[0])
		var body := src.substr(src.find("{", at) + 1, src.find("}", at) - src.find("{", at) - 1)
		var vals := body.split(",")
		var same := vals.size() == n and (pair[1] as Array).size() == n
		for i in mini(vals.size(), n):
			same = same and absf(float(vals[i].strip_edges()) - float(pair[1][i])) < 1e-6
		t.ok(same, "%s of shop_hours.gd is the shader's" % pair[0])


## The open share of a grid of shops of the corridor's trades at an hour (a stand-in for the live census: the same rule
## over 2,000 bays at 0.75 m pitch along a street).
static func _open_share(hour: float, kit := "") -> float:
	var ks := ShopHours.kit_shut(DayCycle.at(hour))
	var mix := ["cloth", "cloth", "jeweller", "utensils", "hardware", "phones", "dryfruit", "bookshop", "sweet", "tailor",
		"tea_stall", "chemist", "cloth", "jeweller", "utensils", "phones"]
	var open := 0
	var n := 2000
	for i in n:
		var room := Rooms.index_of(mix[i % mix.size()])
		var ca := Rooms.encode(0.5, room)
		var o := Vector3(1300.0 + 0.75 * float(i % 400), 216.0, -4300.0 + 7.0 * float(i / 400))
		if ShopHours.shut(o, ca, ks, ShopHours.late_of(kit)) < 0.5:
			open += 1
	return float(open) / float(n)


func test_the_fronts_open_by_day_and_few_at_night_on_the_market() -> void:
	var line := ""
	for h: float in [10.0, 12.0, 15.0, 18.0, 19.0, 20.0]:
		for kit: String in ["bazaar", "market"]:
			var s := _open_share(h, kit)
			t.ok(s >= 0.75, "%02d:00 %s: three in four fronts or more open (%.2f)" % [int(h), kit, s])
		line += " %02d:00 %.2f" % [int(h), _open_share(h, "market")]
	# (the Chowk keeps about half lit, owner photo 02 and P2-313; the market fronts a few, GOLDEN_STREET.md)
	var chowk := _open_share(22.0, "bazaar")
	var market := _open_share(22.0, "market")
	line += " 22:00 market %.2f, bazaar %.2f" % [market, chowk]
	t.ok(chowk >= 0.4 and chowk <= 0.6, "22:00: about half the Chowk's fronts open (%.2f)" % chowk)
	t.ok(market >= 0.15 and market <= 0.35, "22:00: a few of the market's fronts open (%.2f)" % market)
	var dawn := _open_share(6.5, "bazaar")
	line += " 06:30 %.2f" % dawn
	t.ok(dawn < chowk, "first light: fewer open than late at night, the bazaar opens through the morning (%.2f)" % dawn)
	t.ok(FileAccess.get_file_as_string("res://render/shaders/shop_hours.gdshaderinc").contains("* shop_late"),
		"the shader scales the late share by the kit's shop_late")
	print("    open share by hour:" + line)


## (P2-781, owner call 2026-12-02 "P2-781 board lamps after closing") about four in ten shut shops on the market fronts keep
## their board lamps on until 23:30, picked by place, never by trade; the rest go dark with the shutter; both copies agree.
func test_some_shut_shops_keep_their_board_lamps_until_half_past_eleven() -> void:
	var src := FileAccess.get_file_as_string("res://render/shaders/shop_hours.gdshaderinc")
	var salt := "const vec2 LAMP_SALT = vec2(%.1f, %.1f);" % [ShopHours.LAMP_SALT.x, ShopHours.LAMP_SALT.y]
	t.ok(src.contains(salt) and src.contains("floor(o.xz * 4.0) * 0.37 + LAMP_SALT) < board_late"), "the shader picks the kept lamps as shop_hours.gd does (%s)" % salt)
	var lib: Library = Buildings.library()
	t.ok(absf(float(lib.material("market").get_shader_parameter("board_late")) - 0.4) < 1e-6
		and float(lib.material("bazaar").get_shader_parameter("board_late")) == 0.0, "the market fronts keep 0.4 of their lamps, other kits none")
	t.ok(ShopHours.signs_late(22.0) == 1.0 and ShopHours.signs_late(23.4) == 1.0 and ShopHours.signs_late(23.6) == 0.0
		and ShopHours.signs_late(1.0) == 0.0, "the kept lamps burn until 23:30, not after")
	var ks := ShopHours.kit_shut(DayCycle.at(22.0))
	var trades := ["cloth", "jeweller", "utensils", "phones", "bookshop", "tailor"]
	var line := ""
	var all_shut := 0
	var all_kept := 0
	for tr: String in trades:
		var room := Rooms.index_of(tr)
		var shut := 0
		var kept := 0
		for i in 2000:
			var o := Vector3(1300.0 + 0.75 * float(i % 400), 216.0, -4300.0 + 7.0 * float(i / 400))
			if ShopHours.shut(o, Rooms.encode(0.5, room), ks, ShopHours.late_of("market")) >= 0.5:
				shut += 1
				if ShopHours.lamp_kept(o, ShopHours.board_late_of("market"), ShopHours.signs_late(22.0)):
					kept += 1
		var share := float(kept) / float(maxi(shut, 1))
		line += " %s %.2f" % [tr, share]
		t.ok(share > 0.28 and share < 0.52, "22:00 %s: about four in ten shut shops keep their lamps (%.2f)" % [tr, share])
		all_shut += shut
		all_kept += kept
	var late := 0
	for i in 2000:
		var o := Vector3(1300.0 + 0.75 * float(i % 400), 216.0, -4300.0 + 7.0 * float(i / 400))
		if ShopHours.lamp_kept(o, ShopHours.board_late_of("market"), ShopHours.signs_late(23.75)):
			late += 1
	t.ok(late == 0, "23:45: every shut shop's lamps are off (%d)" % late)
	print("    kept lamp share of shut market shops at 22:00:%s, all %.2f" % [line, float(all_kept) / float(maxi(all_shut, 1))])


## (P2-767) The shop hours of a folded shop agree with the shader. The shader hashes in 32-bit floats; the GDScript copy
## once hashed in 64-bit and, at the golden street's 4 km coordinates, called the folded jeweller at 1292.03, -4324.57
## shut at 22:00 while the kit shader drew it open and lit (its door goods hid in front of a lit room). The reference
## hashes are the shader's hash12 run step by step in 32-bit floats (Math.fround, P2-767), for three folded bazaar shops
## of the Chowk mouth; the copy must give them and the same open or shut answer, folded or not.
func test_a_folded_shop_keeps_the_shaders_hours() -> void:
	var src := FileAccess.get_file_as_string("res://render/shaders/surface_b.gdshaderinc")
	t.ok(src.contains("vec3 p3 = fract(vec3(p.xyx) * 0.1031);") and src.contains("p3 += dot(p3, p3.yzx + 33.33);")
		and src.contains("return fract((p3.x + p3.y) * p3.z);"), "the shader's hash12 is the one the reference copies")
	# [x, z, trade, h1, h2, h3] (the shader's hashes of the shop's place)
	var shops := [[1292.03, -4324.57, "jeweller", 0.7551, 0.2715, 0.2646], [1295.35, -4324.22, "tailor", 0.4365, 0.5469, 0.7690],
		[1298.67, -4323.87, "chemist", 0.7498, 0.3877, 0.1758]]
	var ks := ShopHours.kit_shut(DayCycle.at(22.0))
	for s: Array in shops:
		var o := Vector3(float(s[0]), 216.0, float(s[1]))
		var c := Vector2(floor(o.x * 4.0), floor(o.z * 4.0))
		var h := [ShopHours.hash12(c * 0.71 + Vector2(11.3, 4.7)), ShopHours.hash12(c * 0.43 + Vector2(2.9, 17.1)), ShopHours.hash12(c * 0.29 + Vector2(23.5, 8.3))]
		var near := absf(h[0] - float(s[3])) < 2e-4 and absf(h[1] - float(s[4])) < 2e-4 and absf(h[2] - float(s[5])) < 2e-4
		t.ok(near, "%s at %.2f, %.2f: the shader's hashes (%.4f %.4f %.4f, want %.4f %.4f %.4f)" % [s[2], s[0], s[1], h[0], h[1], h[2], s[3], s[4], s[5]])
		var room := Rooms.index_of(str(s[2]))
		var want := float(s[5]) >= float(ShopHours.SHOP_LATE[room]) * ShopHours.late_of("bazaar")
		var flat := ShopHours.shut(o, Rooms.encode(0.3, room), ks, ShopHours.late_of("bazaar")) > 0.5
		var folded := ShopHours.shut(o, Rooms.encode(0.3, room + Rooms.FOLD), ks, ShopHours.late_of("bazaar")) > 0.5
		t.ok(flat == want and folded == want, "%s at 22:00: %s as the shader draws it, folded or not" % [s[2], "shut" if want else "open"])

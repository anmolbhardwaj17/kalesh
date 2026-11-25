## The fixture body pack `mule_suv` (P2-329, harness/design/VEHICLE_PLATFORM.md sections 6 and 7): a five door SUV of
## chamfered boxes, one or a few per part of the section 7 table, inside the mule body's needs box (1.82 x 1.20 x
## 4.40 m, its bottom at the sill clearance, centred on the car's centre of mass along its length). It proves the
## contract, the assembler and the platform shader before the lofted body (P2-331) exists; it is not the look. Its
## parts carry four levels and the pack one far proxy (P2-330: the traffic and parked versions, pack_models.gd).
## Each part carries its CUSTOM0 part id, dent weight (zero near hinges, on glass and lamps), edge nearness and lamp
## role, its mount (hinges with pivot on the hinge line's vertices, axis and limits) and its damage setup. The wheel
## openings are rectangles round the arch circle of the fit (the arch drawn round the wheel at full bump).
## ctx (assembler.gd): frontAxleZ (Lean frame), tyreR, archUpF, archUpR. Pack space: x right, y up from the ground at
## ride, z back, the origin under the front axle. India drives on the left: the driver sits on the right (x > 0).
## No class_name: loaded by path (body_pack.gd load_id).
extends RefCounted

const Geo := preload("res://vehicles/platform/pack_geo.gd")
const BodyNeeds := preload("res://vehicles/platform/body_needs.gd")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")

## Classes (vehicle_p.gdshader).
const PAINT := 0
const TRIM := 1
const DARK := 2
const INTERIOR := 4
const HEAD := 5
const TAIL := 6
const AMBER := 7
const PLATE := 8
const CLAD := 9
## Colours (sRGB). Paint is neutral grey: the shader repaints it relative to PAINT_REF.
const COL := {PAINT: Color(0.7, 0.7, 0.7), TRIM: Color(0.13, 0.13, 0.14), DARK: Color(0.04, 0.04, 0.045),
	INTERIOR: Color(0.2, 0.19, 0.18), HEAD: Color(0.86, 0.88, 0.9), TAIL: Color(0.62, 0.05, 0.04),
	AMBER: Color(0.9, 0.5, 0.08), PLATE: Color(0.93, 0.93, 0.9), CLAD: Color(0.17, 0.17, 0.18)}
const GLASS_COL := Color(0.1, 0.12, 0.14)
## The shader's paint_ref for COL[PAINT] (its linear luminance).
const PAINT_REF := 0.4479
const R := 0.008
## The parts left out of level 3 (the traffic mesh's level 2: small at 60 m and over).
const DROP_L3 := ["handle", "wipers", "interior", "arch_liner", "ind_", "lamp_fog", "plate", "grille"]
## The arch cladding keeps only its band over the arch at level 3 (it shapes the wheel opening's outline).
const CLAD_L3_BOX := 1
const BELT := 1.0
## Damage by part kind (section 7): max dent, how it breaks, how strongly it holds (N), mass (kg).
const DAMAGE := {"bumper": [0.06, "hang_fall", 1500, 6.0], "bonnet": [0.12, "flap_fly", 3000, 14.0],
	"door": [0.08, "swing_fall", 4000, 22.0], "tailgate": [0.08, "bounce_fall", 4000, 25.0],
	"wing": [0.08, "dent_only", 8000, 5.0], "quarter": [0.08, "dent_only", 8000, 9.0], "roof": [0.10, "dent_only", 9000, 15.0],
	"sill": [0.04, "dent_only", 9000, 4.0], "pillar": [0.02, "dent_only", 9000, 3.0], "glass_screen": [0.0, "crack_stay", 5000, 12.0],
	"glass": [0.0, "crack_shatter", 1500, 3.0], "lamp": [0.0, "crack_dead", 800, 1.2], "ind": [0.0, "crack_dead", 400, 0.2],
	"mirror": [0.0, "fold_fall", 300, 1.5], "grille": [0.03, "crack_fall", 600, 2.0], "plate": [0.0, "hang_fall", 200, 0.5],
	"clad": [0.03, "fall", 400, 1.0], "arch_liner": [0.0, "none", 9000, 0.8], "interior": [0.0, "none", 9000, 40.0],
	"roof_rails": [0.0, "none", 9000, 3.0], "wipers": [0.0, "none", 9000, 0.6], "handle": [0.0, "none", 9000, 0.2]}

var parts := {}
var order: Array[String] = []
## Where the quarter glass ends (pack z): the level 3 side glass runs to it.
var side_glass_end := 0.0


static func build(ctx: Dictionary) -> Dictionary:
	var b: RefCounted = (load("res://vehicles/platform/packs/mule_suv.gd") as GDScript).new()
	return b.make(ctx)


func make(ctx: Dictionary) -> Dictionary:
	var body := BodyNeeds.load_id("mule_suv")
	var n: Dictionary = body.needs
	var box := BodyNeeds.box(n)
	var fz := float(ctx.get("frontAxleZ", -1.232))
	var tr := float(ctx.get("tyreR", 0.369))
	var wb := float(n.wheelbase_m)
	var F := -box.z * 0.5 - fz
	var Rz := box.z * 0.5 - fz
	side_glass_end = Rz - 0.205
	var W := box.x * 0.5
	var y0 := float(n.sill_clearance_m)
	var top := y0 + box.y
	var ar := float(n.arch_radius_m)
	var cyf := tr + float(ctx.get("archUpF", 0.10))
	var cyr := tr + float(ctx.get("archUpR", 0.11))
	# the rectangular openings round the arch circles: z within the circle's radius less the lip, the top under its crown
	var atf := cyf + ar - 0.03
	var atr := cyr + ar - 0.03
	var ah := ar - 0.005
	var rf := wb
	var roof0 := top - 0.06
	var rake := deg_to_rad(19.0)
	var scr := Basis(Vector3.RIGHT, rake)
	var scr_c := Vector3(0.0, (BELT + roof0) * 0.5, 0.62 + (roof0 - BELT) * 0.5 * tan(rake))
	var scr_len := (roof0 - BELT) / cos(rake) + 0.02

	# front
	_part("bumper_f", {"cls": PAINT, "mount": {"kind": "clips", "count": 4}, "hull": "lower"}, [[Vector3(-W + 0.01, 0.26, F), Vector3(W - 0.01, 0.60, F + 0.30)]])
	_part("grille", {"cls": TRIM, "mount": {"kind": "clips", "count": 6}, "hull": "lower"}, [[Vector3(-0.58, 0.604, F + 0.03), Vector3(0.58, 0.946, F + 0.09)]])
	_part("plate_f", {"cls": PLATE, "mount": {"kind": "screws", "count": 2, "parent": "bumper_f"}, "hull": "lower"}, [[Vector3(-0.26, 0.40, F - 0.012), Vector3(0.26, 0.52, F + 0.004)]])
	_lr("lamp_head_l", {"cls": HEAD, "mount": {"kind": "fixed"}, "hull": "lower"}, [
		[Vector3(-0.88, 0.70, F + 0.02), Vector3(-0.745, 0.92, F + 0.066), 1], [Vector3(-0.741, 0.70, F + 0.02), Vector3(-0.60, 0.92, F + 0.066), 2]])
	_lr("ind_fl", {"cls": AMBER, "mount": {"kind": "fixed"}, "hull": "lower"}, [[Vector3(-0.88, 0.635, F + 0.035), Vector3(-0.70, 0.69, F + 0.066), 5]])
	_lr("lamp_fog_l", {"cls": HEAD, "mount": {"kind": "in", "parent": "bumper_f"}, "hull": "lower"}, [[Vector3(-0.80, 0.32, F - 0.006), Vector3(-0.66, 0.40, F + 0.03), 6]])
	_part("bonnet", {"cls": PAINT, "hull": "lower", "mount": {"kind": "hinge", "pivot": Vector3(0.0, 0.996, 0.596 - R), "axis": Vector3.RIGHT, "limits_deg": [0.0, 55.0], "latch": "front"}},
		[[Vector3(-0.856, 0.95, F + 0.064), Vector3(0.856, 0.996, 0.596)]])
	_lr("wing_fl", {"cls": PAINT, "mount": {"kind": "fixed"}, "hull": "lower"}, [
		[Vector3(-W, 0.604, F + 0.06), Vector3(-0.584, 0.946, F + 0.30)], [Vector3(-W, 0.946, F + 0.06), Vector3(-0.86, 0.996, F + 0.30)],
		[Vector3(-W, 0.40, F + 0.302), Vector3(-0.86, 0.996, -ah)],
		[Vector3(-W, atf, -ah), Vector3(-0.86, 0.996, ah)], [Vector3(-W, 0.36, ah), Vector3(-0.86, 0.996, 0.62)]])
	_lr("arch_liner_fl", {"cls": DARK, "mount": {"kind": "fixed"}, "hull": ""}, [[Vector3(-0.86, atf, -ah), Vector3(-0.60, atf + 0.02, ah)]])
	_lr("clad_arch_fl", {"cls": CLAD, "mount": {"kind": "clips", "count": 5}, "hull": "lower"}, [
		[Vector3(-W - 0.016, 0.40, -ar - 0.05), Vector3(-W + 0.004, atf, -ah + 0.009)], [Vector3(-W - 0.016, atf - 0.012, -ar - 0.05), Vector3(-W + 0.004, atf + 0.05, ar + 0.05)],
		[Vector3(-W - 0.016, 0.36, ah - 0.009), Vector3(-W + 0.004, atf, ar + 0.05)]])
	_part("wipers", {"cls": DARK, "mount": {"kind": "fixed"}, "hull": ""}, [[Vector3(-0.62, BELT + 0.004, 0.63), Vector3(-0.08, BELT + 0.02, 0.655)], [Vector3(0.06, BELT + 0.004, 0.63), Vector3(0.60, BELT + 0.02, 0.655)]])
	_part("glass_screen", {"glass": true, "mount": {"kind": "bonded"}, "hull": "upper"}, [{"c": scr_c, "size": Vector3(1.70, scr_len, 0.012), "basis": scr}])
	_lr("pillar_a_l", {"cls": PAINT, "mount": {"kind": "fixed"}, "hull": "upper"}, [{"c": Vector3(-0.875, scr_c.y, scr_c.z + 0.03), "size": Vector3(0.07, scr_len, 0.12), "basis": scr}])
	# the sides: doors hinge on their front edge (the outer face's front edge vertices), outward
	var dz := [[0.624, 1.62], [1.624, 2.204]]
	for k in 2:
		var d0: float = dz[k][0]
		var d1: float = dz[k][1]
		var dn := "door_fl" if k == 0 else "door_rl"
		_lr(dn, {"cls": PAINT, "hull": "lower", "mount": {"kind": "hinge", "pivot": Vector3(-W, 0.70, d0 + R), "axis": Vector3.DOWN, "limits_deg": [0.0, 68.0]}},
			[[Vector3(-W, 0.36, d0), Vector3(-0.87, 0.996, d1)]])
		_lr("glass_" + dn, {"glass": true, "mount": {"kind": "in", "parent": dn}, "hull": "upper"}, [[Vector3(-0.895, BELT, d0 + (0.07 if k == 0 else 0.066)), Vector3(-0.885, roof0 - 0.02, d1 - 0.024)]])
		_lr("handle_" + dn, {"cls": TRIM, "mount": {"kind": "in", "parent": dn}, "hull": ""}, [[Vector3(-W - 0.016, 0.86, d1 - 0.20), Vector3(-W + 0.001, 0.895, d1 - 0.06)]])
	_lr("mirror_l", {"cls": PAINT, "mount": {"kind": "clips", "count": 3, "parent": "door_fl"}, "hull": ""}, [
		[Vector3(-1.10, 1.03, 0.72), Vector3(-0.96, 1.15, 0.80)], [Vector3(-0.97, 1.06, 0.74), Vector3(-0.892, 1.10, 0.78)]])
	_lr("sill_l", {"cls": CLAD, "mount": {"kind": "fixed"}, "hull": "lower"}, [[Vector3(-W, y0, ah + 0.004), Vector3(-0.866, 0.356, rf - ah - 0.004)]])
	_lr("pillar_b_l", {"cls": TRIM, "mount": {"kind": "fixed"}, "hull": "upper"}, [[Vector3(-W, BELT, 1.584), Vector3(-0.86, roof0, 1.684)]])
	_lr("pillar_c_l", {"cls": PAINT, "mount": {"kind": "fixed"}, "hull": "upper"}, [[Vector3(-W, BELT, 2.17), Vector3(-0.86, roof0, 2.36)]])
	_lr("glass_quarter_l", {"glass": true, "mount": {"kind": "in", "parent": "quarter_l"}, "hull": "upper"}, [[Vector3(-0.895, BELT, 2.356), Vector3(-0.885, roof0 - 0.02, Rz - 0.205)]])
	_lr("pillar_d_l", {"cls": PAINT, "mount": {"kind": "fixed"}, "hull": "upper"}, [[Vector3(-W, BELT, Rz - 0.21), Vector3(-0.684, roof0, Rz - 0.006)]])
	# the rear: the quarter over and behind the arch with the rear corner, the tail lamps on the corners
	_lr("quarter_l", {"cls": PAINT, "mount": {"kind": "fixed"}, "hull": "lower"}, [
		[Vector3(-W, atr, rf - ah), Vector3(-0.86, 0.996, rf + ah)], [Vector3(-W, 0.36, 2.208), Vector3(-0.86, 0.996, rf - ah)],
		[Vector3(-W, 0.604, rf + ah), Vector3(-0.684, 0.996, Rz - 0.006)], [Vector3(-W, 0.40, rf + ah), Vector3(-0.86, 0.604, Rz - 0.264)]])
	_lr("arch_liner_rl", {"cls": DARK, "mount": {"kind": "fixed"}, "hull": ""}, [[Vector3(-0.86, atr, rf - ah), Vector3(-0.60, atr + 0.02, rf + ah)]])
	_lr("clad_arch_rl", {"cls": CLAD, "mount": {"kind": "clips", "count": 5}, "hull": "lower"}, [
		[Vector3(-W - 0.016, 0.36, rf - ar - 0.05), Vector3(-W + 0.004, atr, rf - ah + 0.009)], [Vector3(-W - 0.016, atr - 0.012, rf - ar - 0.05), Vector3(-W + 0.004, atr + 0.05, rf + ar + 0.05)],
		[Vector3(-W - 0.016, 0.40, rf + ah - 0.009), Vector3(-W + 0.004, atr, rf + ar + 0.05)]])
	_lr("lamp_tail_l", {"cls": TAIL, "mount": {"kind": "fixed"}, "hull": "lower"}, [
		[Vector3(-0.89, 1.02, Rz - 0.03), Vector3(-0.70, 1.24, Rz + 0.006), 3, TAIL], [Vector3(-0.89, 0.94, Rz - 0.03), Vector3(-0.70, 1.016, Rz + 0.006), 5, AMBER],
		[Vector3(-0.89, 0.84, Rz - 0.03), Vector3(-0.70, 0.936, Rz + 0.006), 4, HEAD]])
	_part("tailgate", {"cls": PAINT, "hull": "lower", "mount": {"kind": "hinge", "pivot": Vector3(0.68 - R, 0.98, Rz), "axis": Vector3.UP, "limits_deg": [0.0, 85.0], "side": "right"}},
		[[Vector3(-0.68, 0.62, Rz - 0.05), Vector3(0.68, roof0 - 0.004, Rz)]])
	_part("glass_rear", {"glass": true, "mount": {"kind": "in", "parent": "tailgate"}, "hull": "upper"}, [[Vector3(-0.60, BELT + 0.02, Rz - 0.012), Vector3(0.60, roof0 - 0.03, Rz + 0.004)]])
	_part("plate_r", {"cls": PLATE, "mount": {"kind": "screws", "count": 2, "parent": "tailgate"}, "hull": "lower"}, [[Vector3(-0.26, 0.66, Rz - 0.002), Vector3(0.26, 0.78, Rz + 0.01)]])
	_part("bumper_r", {"cls": PAINT, "mount": {"kind": "clips", "count": 4}, "hull": "lower"}, [[Vector3(-W + 0.01, 0.26, Rz - 0.26), Vector3(W - 0.01, 0.60, Rz + 0.03)]])
	_part("roof", {"cls": PAINT, "mount": {"kind": "fixed"}, "hull": "upper"}, [[Vector3(-0.89, roof0, 0.70), Vector3(0.89, top, Rz - 0.004)]])
	_part("roof_rails", {"cls": TRIM, "mount": {"kind": "fixed"}, "hull": ""}, [[Vector3(-0.76, top - 0.002, 1.0), Vector3(-0.72, top + 0.05, Rz - 0.4)], [Vector3(0.72, top - 0.002, 1.0), Vector3(0.76, top + 0.05, Rz - 0.4)]])
	_part("interior", {"cls": INTERIOR, "mount": {"kind": "fixed"}, "hull": "", "cell": 0.45}, [
		[Vector3(-0.86, 0.36, 0.64), Vector3(0.86, 0.40, Rz - 0.3)], [Vector3(-0.85, 0.78, 0.64), Vector3(0.85, 0.99, 0.92)],
		[Vector3(0.20, 0.45, 1.15), Vector3(0.70, 0.62, 1.60)], [Vector3(0.22, 0.62, 1.55), Vector3(0.68, 1.22, 1.68)],
		[Vector3(-0.70, 0.45, 1.15), Vector3(-0.20, 0.62, 1.60)], [Vector3(-0.68, 0.62, 1.55), Vector3(-0.22, 1.22, 1.68)],
		[Vector3(-0.75, 0.45, 2.00), Vector3(0.75, 0.60, 2.45)], [Vector3(-0.75, 0.60, 2.38), Vector3(0.75, 1.15, 2.50)],
		[Vector3(0.28, 0.93, 1.00), Vector3(0.62, 1.21, 1.035)]])

	var far := _far(F, Rz, W, y0, top, roof0, rake)
	var hulls := _hulls()
	var mounts := _mounts(F, Rz, W, wb, cyf, cyr, n)
	return {"id": "mule_suv", "source": {"kind": "code", "licence": "", "credit": ""}, "needs": n, "parts": parts,
		"order": order, "mounts": mounts, "hulls": hulls, "paint_ref": PAINT_REF, "far": far}


## One part of boxes: [lo, hi] or [lo, hi, lamp role] or [lo, hi, role, class], or {c, size, basis} for a turned box.
## Four levels (P2-330, built again, never cut down): 0 the player's (chamfered, gridded for dents), 1 chamfered with
## one quad a face (the traffic mesh), 2 plain boxes, 3 plain boxes with the small parts left out (DROP_L3).
func _part(id: String, spec: Dictionary, boxes: Array) -> void:
	var kind := BodyPack.kind_of(id)
	if id == "glass_screen":
		kind = "glass_screen"
	var dm: Array = DAMAGE.get(kind, [0.0, "none", 9000, 1.0])
	var idx := order.size() + 1
	var glass := bool(spec.get("glass", false))
	var cell := float(spec.get("cell", 0.15))
	var cls := int(spec.get("cls", PAINT))
	var mount: Dictionary = spec.mount
	var levels := []
	for lv in 4:
		var g := Geo.new()
		if str(mount.kind) == "hinge":
			g.hinge_at = mount.pivot
			g.hinge_axis = mount.axis
		if lv == 3 and DROP_L3.any(func(k: String) -> bool: return id.begins_with(k)):
			levels.append(g.arrays())
			continue
		# level 3: each side's glass is one sheet from the front door's glass to the quarter glass's end (carried by the
		# front door's glass; the rear door's and the quarter's are empty there)
		if lv == 3 and (id.begins_with("glass_door_r") or id.begins_with("glass_quarter")):
			levels.append(g.arrays())
			continue
		if lv == 3 and id.begins_with("glass_door_f"):
			var a0: Array = boxes[0]
			g.set_paint(GLASS_COL, cls, 1.0)
			g.set_part(idx, 0.0, 0)
			_pane(g, a0[0], Vector3((a0[1] as Vector3).x, (a0[1] as Vector3).y, side_glass_end), 1)
			levels.append(g.arrays())
			continue
		for bi in boxes.size():
			var bx: Variant = boxes[bi]
			if lv == 3 and id.begins_with("clad_arch") and bi != CLAD_L3_BOX:
				continue
			if bx is Dictionary:
				g.xf = Transform3D(bx.basis, bx.c)
				g.set_paint(GLASS_COL if glass else COL[cls], cls, 1.0)
				g.set_part(idx, 0.0 if glass else float(dm[0]) / 0.12, 0)
				var h: Vector3 = (bx.size as Vector3) * 0.5
				_box(g, -h, h, 0.004 if glass else R, cell, lv, glass)
				g.xf = Transform3D.IDENTITY
				continue
			var a: Array = bx
			var role: int = int(a[2]) if a.size() > 2 else 0
			var c := int(a[3]) if a.size() > 3 else cls
			g.set_paint(GLASS_COL if glass else COL[c], c, 1.0 if c != DARK else 0.6)
			var lamp := role > 0 or c in [HEAD, TAIL, AMBER]
			g.set_part(idx, 0.0 if (glass or lamp) else float(dm[0]) / 0.12, role)
			_box(g, a[0], a[1], 0.004 if glass or (a[1] - a[0]).length() < 0.2 else R, cell, lv, glass)
		levels.append(g.arrays())
	var p := {"idx": idx, "glass": glass, "levels": levels, "mount": mount, "hull": str(spec.get("hull", "")),
		"damage": {"dent_m": float(dm[0]), "breaks": str(dm[1]), "hold_n": float(dm[2]), "mass_kg": float(dm[3])}}
	parts[id] = p
	order.append(id)


## A box at a level: chamfered and gridded (0), chamfered with one quad a face (1), plain (2 and 3). A pane of glass
## from level 1 on is one sheet on its broad face (the glass draws both sides: a closed box is two or three layers of
## see-through fragments), split 2 by 2 at level 1 so each level keeps fewer triangles than the one before.
static func _box(g: Geo, lo: Vector3, hi: Vector3, r: float, cell: float, lv: int, glass := false) -> void:
	if lv == 0:
		g.cbox(lo, hi, r, cell)
	elif glass:
		_pane(g, lo, hi, 2 if lv == 1 else 1)
	elif lv == 1:
		g.cbox(lo, hi, r, 99.0)
	else:
		g.box(lo, hi)


## A pane's sheet: the box's thinnest axis's outer face (the larger coordinate), n by n quads.
static func _pane(g: Geo, lo: Vector3, hi: Vector3, n: int) -> void:
	var sz := hi - lo
	var a := 0 if sz.x <= sz.y and sz.x <= sz.z else (1 if sz.y <= sz.z else 2)
	var u := (a + 1) % 3
	var v := (a + 2) % 3
	var nrm := Vector3.ZERO
	nrm[a] = 1.0
	for i in n:
		for j in n:
			var q := []
			for k in 4:
				var p := Vector3.ZERO
				p[a] = (lo[a] + hi[a]) * 0.5
				p[u] = lerpf(lo[u], hi[u], float(i + (1 if k == 1 or k == 2 else 0)) / n)
				p[v] = lerpf(lo[v], hi[v], float(j + (1 if k >= 2 else 0)) / n)
				q.append(p)
			g.quad(q[0], q[1], q[2], q[3], nrm)


## The far proxy (P2-330, one for the whole body): the lower body as two boxes (bumper line and sills) with its lamps as
## flat lenses, the glasshouse a dark box under a thin painted roof, the roof rails and the mirrors. Pack space like the parts; part id 0 (never masked).
func _far(F: float, Rz: float, W: float, y0: float, top: float, roof0: float, rake: float) -> Dictionary:
	var g := Geo.new()
	g.set_part(0, 0.0, 0)
	g.set_paint(COL[PAINT], PAINT, 1.0)
	g.box(Vector3(-W + 0.01, 0.26, F), Vector3(W - 0.01, 0.996, Rz))
	g.box(Vector3(-W, y0, F + 0.3), Vector3(W, 0.4, Rz - 0.26))
	var zf := 0.62
	var zt := zf + (roof0 - BELT) * tan(rake)
	g.set_paint(GLASS_COL, DARK, 1.0)
	g.hexa([Vector3(-0.9, 0.996, zf), Vector3(0.9, 0.996, zf), Vector3(0.88, roof0, zt), Vector3(-0.88, roof0, zt),
		Vector3(-0.9, 0.996, Rz), Vector3(0.9, 0.996, Rz), Vector3(0.88, roof0, Rz), Vector3(-0.88, roof0, Rz)])
	g.set_paint(COL[PAINT], PAINT, 1.0)
	g.box(Vector3(-0.89, roof0, zt), Vector3(0.89, top, Rz))
	# the roof rails and the mirrors: they stand out of the outline (P2-330: under 3 percent of its pixels at 160 m)
	g.set_paint(COL[TRIM], TRIM, 1.0)
	for sx: float in [-1.0, 1.0]:
		g.box(Vector3(sx * 0.74 - 0.02, top - 0.002, 1.0), Vector3(sx * 0.74 + 0.02, top + 0.05, Rz - 0.4))
		g.box(Vector3(minf(sx * 1.10, sx * 0.892), 1.03, 0.72), Vector3(maxf(sx * 1.10, sx * 0.892), 1.15, 0.80))
	for sx: float in [-1.0, 1.0]:
		g.set_paint(COL[HEAD], HEAD, 1.0)
		g.set_part(0, 0.0, 1)
		g.quad(Vector3(sx * 0.6, 0.70, F - 0.004), Vector3(sx * 0.88, 0.70, F - 0.004), Vector3(sx * 0.88, 0.92, F - 0.004), Vector3(sx * 0.6, 0.92, F - 0.004), Vector3.FORWARD)
		g.set_paint(COL[TAIL], TAIL, 1.0)
		g.set_part(0, 0.0, 3)
		g.quad(Vector3(sx * 0.7, 1.02, Rz + 0.004), Vector3(sx * 0.89, 1.02, Rz + 0.004), Vector3(sx * 0.89, 1.24, Rz + 0.004), Vector3(sx * 0.7, 1.24, Rz + 0.004), Vector3.BACK)
	return g.arrays()


## A left part and its mirror (the `_l` / `fl` / `rl` id gets `_r` / `fr` / `rr`): x negated, a hinge axis reflected.
func _lr(id: String, spec: Dictionary, boxes: Array) -> void:
	_part(id, spec, boxes)
	var rid := _right(id)
	var rs := spec.duplicate(true)
	var m: Dictionary = rs.mount
	if m.has("pivot"):
		var pv: Vector3 = m.pivot
		m["pivot"] = Vector3(-pv.x, pv.y, pv.z)
		var ax: Vector3 = m.axis
		m["axis"] = Vector3(ax.x, -ax.y, -ax.z)
	if m.has("parent"):
		m["parent"] = _right(str(m.parent))
	var rb := []
	for bx: Variant in boxes:
		if bx is Dictionary:
			var c: Vector3 = bx.c
			var b: Basis = bx.basis
			rb.append({"c": Vector3(-c.x, c.y, c.z), "size": bx.size, "basis": b})
			continue
		var a: Array = (bx as Array).duplicate()
		var lo: Vector3 = a[0]
		var hi: Vector3 = a[1]
		a[0] = Vector3(-hi.x, lo.y, lo.z)
		a[1] = Vector3(-lo.x, hi.y, hi.z)
		rb.append(a)
	_part(rid, rs, rb)


static func _right(id: String) -> String:
	for pair: Array in [["_fl", "_fr"], ["_rl", "_rr"], ["_l", "_r"]]:
		if id.ends_with(pair[0]):
			return id.substr(0, id.length() - (pair[0] as String).length()) + pair[1]
	return id


## The two convex hulls from the parts' vertices: the body under the belt line, the glasshouse over it (parts with no
## hull, the mirrors, handles, rails, wipers, liners and the interior, stay out). Points reduced to the hull's own.
func _hulls() -> Array:
	var lower := PackedVector3Array()
	var upper := PackedVector3Array()
	for id: String in order:
		var p: Dictionary = parts[id]
		if str(p.hull) == "":
			continue
		for q: Vector3 in (p.levels[0] as Dictionary).verts:
			if q.y <= BELT + 0.0005:
				lower.append(q)
			if q.y >= BELT - 0.0005:
				upper.append(q)
	return [_reduce(lower), _reduce(upper)]


static func _reduce(pts: PackedVector3Array) -> PackedVector3Array:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = pts
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_POINTS, arrays)
	var sh := m.create_convex_shape(true, false)
	return sh.points if sh != null and sh.points.size() >= 4 else pts


func _mounts(F: float, Rz: float, W: float, wb: float, cyf: float, cyr: float, n: Dictionary) -> Dictionary:
	var ex: Array = n.get("exhaust_exit_m", [])
	var exit := Vector3(float(ex[0]), float(ex[1]), Rz + float(ex[2])) if ex.size() == 3 else Vector3(0.5, 0.17, Rz)
	var tf := float(n.track_front_m) * 0.5
	var trr := float(n.track_rear_m) * 0.5
	var m := {
		"arch_fl": {"pos": Vector3(-tf, cyf, 0.0)}, "arch_fr": {"pos": Vector3(tf, cyf, 0.0)},
		"arch_rl": {"pos": Vector3(-trr, cyr, wb)}, "arch_rr": {"pos": Vector3(trr, cyr, wb)},
		"frame_f": {"pos": Vector3(0.0, 0.36, 0.25)}, "frame_r": {"pos": Vector3(0.0, 0.36, wb - 0.3)},
		"seat_driver": {"pos": Vector3(0.45, 0.62, 1.42), "dir": Vector3.FORWARD}, "seat_front": {"pos": Vector3(-0.45, 0.62, 1.42), "dir": Vector3.FORWARD},
		"seat_rear_l": {"pos": Vector3(-0.48, 0.60, 2.30), "dir": Vector3.FORWARD}, "seat_rear_c": {"pos": Vector3(0.0, 0.60, 2.30), "dir": Vector3.FORWARD},
		"seat_rear_r": {"pos": Vector3(0.48, 0.60, 2.30), "dir": Vector3.FORWARD},
		"steering_wheel": {"pos": Vector3(0.45, 1.07, 1.02), "dir": Vector3.BACK}, "eye_driver": {"pos": Vector3(0.45, 1.24, 1.45), "dir": Vector3.FORWARD},
		"lamp_head_l": {"pos": Vector3(-0.74, 0.81, F + 0.02), "dir": Vector3.FORWARD, "colour": Color(1.0, 0.95, 0.85)},
		"lamp_head_r": {"pos": Vector3(0.74, 0.81, F + 0.02), "dir": Vector3.FORWARD, "colour": Color(1.0, 0.95, 0.85)},
		"lamp_tail_l": {"pos": Vector3(-0.795, 1.13, Rz + 0.006), "dir": Vector3.BACK, "colour": Color(1.0, 0.08, 0.04)},
		"lamp_tail_r": {"pos": Vector3(0.795, 1.13, Rz + 0.006), "dir": Vector3.BACK, "colour": Color(1.0, 0.08, 0.04)},
		"plate_f": {"pos": Vector3(0.0, 0.46, F - 0.012), "dir": Vector3.FORWARD}, "plate_r": {"pos": Vector3(0.0, 0.72, Rz + 0.01), "dir": Vector3.BACK},
		"exhaust": {"pos": exit, "dir": Vector3.BACK}, "fuel_filler": {"pos": Vector3(-W, 0.86, wb + 0.55), "dir": Vector3.LEFT},
		"tow_f": {"pos": Vector3(0.0, 0.30, F - 0.01)}, "tow_r": {"pos": Vector3(0.0, 0.30, Rz + 0.03)},
		"roof_rack": {"pos": Vector3(0.0, float(n.sill_clearance_m) + BodyNeeds.box(n).y + 0.05, wb * 0.6)}, "bull_bar": {"pos": Vector3(0.0, 0.55, F - 0.04)},
		"camera": {"pos": Vector3(0.0, 1.45, wb * 0.5), "dir": Vector3.FORWARD},
	}
	for d: String in ["door_fl", "door_fr", "door_rl", "door_rr"]:
		var ab := BodyPack.part_aabb(parts["handle_" + d])
		m["handle_" + d] = {"pos": ab.get_center(), "dir": Vector3.LEFT if d.ends_with("l") else Vector3.RIGHT}
	return m

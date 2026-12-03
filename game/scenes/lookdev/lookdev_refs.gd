## The look-dev stage's reference objects (P2-825): a matte grey ball, a chrome ball, the 24 patch colour chart and the
## 1.75 m scale figure. Plain StandardMaterial3D with no kit key, so the style runner leaves them as they are (the
## refs must read the light, not the look). Static builders; the stage (lookdev_stage.gd) places them.
extends RefCounted

const Kit := preload("res://scenes/standin/kit.gd")
const Geo := preload("res://scenes/standin/geo.gd")
## The kit reference figure's height (kit.gd hero_character), scaled to the stage's figure height.
const KIT_FIGURE_M := 1.74
## The 24 patches of the classic colour chart (X-Rite ColorChecker, sRGB, the 2014 published values), row by row
## from dark skin to black, as the chart hangs (4 rows of 6).
const CHART := [
	[115, 82, 68], [194, 150, 130], [98, 122, 157], [87, 108, 67], [133, 128, 177], [103, 189, 170],
	[214, 126, 44], [80, 91, 166], [193, 90, 99], [94, 60, 108], [157, 188, 64], [224, 163, 46],
	[56, 61, 150], [70, 148, 73], [175, 54, 60], [231, 199, 31], [187, 86, 149], [8, 133, 161],
	[243, 243, 242], [200, 200, 200], [160, 160, 160], [122, 122, 121], [85, 85, 85], [52, 52, 52],
]
## Patch size and gap of the chart (m): a large chart, readable at 10 m.
const PATCH_M := 0.1
const GAP_M := 0.012


static func matte(c: Color, rough := 0.95) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = rough
	m.metallic = 0.0
	m.metallic_specular = 0.5
	return m


## A grey ball (sRGB `grey`, matte) and a chrome ball side by side on a thin dark stand, the balls' centres at `y`.
static func balls(d: float, y: float, grey: int) -> Node3D:
	var root := Node3D.new()
	root.name = "Balls"
	var g := float(grey) / 255.0
	var chrome := StandardMaterial3D.new()
	chrome.albedo_color = Color(0.92, 0.92, 0.92)
	chrome.metallic = 1.0
	chrome.roughness = 0.03
	var stand := matte(Color(0.08, 0.08, 0.08), 0.6)
	for k in 2:
		var x := (float(k) - 0.5) * (d + 0.08)
		var s := SphereMesh.new()
		s.radius = d * 0.5
		s.height = d
		s.radial_segments = 48
		s.rings = 24
		var mi := MeshInstance3D.new()
		mi.name = "lookdevref_ball_%s" % ("grey" if k == 0 else "chrome")
		mi.mesh = s
		mi.material_override = matte(Color(g, g, g), 0.9) if k == 0 else chrome
		mi.position = Vector3(x, y, 0.0)
		root.add_child(mi)
		var c := CylinderMesh.new()
		c.top_radius = 0.012
		c.bottom_radius = 0.012
		c.height = y - d * 0.5
		var p := MeshInstance3D.new()
		p.name = "lookdevref_post_%d" % k
		p.mesh = c
		p.material_override = stand
		p.position = Vector3(x, c.height * 0.5, 0.0)
		root.add_child(p)
	return root


## The 24 patch chart on a black board, both faces (a back view reads it too), its centre at `y`, on a thin post.
static func chart(y: float) -> Node3D:
	var root := Node3D.new()
	root.name = "Chart"
	var w := 6.0 * PATCH_M + 7.0 * GAP_M
	var h := 4.0 * PATCH_M + 5.0 * GAP_M
	var board := BoxMesh.new()
	board.size = Vector3(w, h, 0.012)
	var bi := MeshInstance3D.new()
	bi.name = "lookdevref_chart_board"
	bi.mesh = board
	bi.material_override = matte(Color(0.03, 0.03, 0.03), 0.9)
	bi.position = Vector3(0.0, y, 0.0)
	root.add_child(bi)
	var patch := QuadMesh.new()
	patch.size = Vector2(PATCH_M, PATCH_M)
	for i in CHART.size():
		var c: Array = CHART[i]
		var col := Color8(int(c[0]), int(c[1]), int(c[2]))
		var row := i / 6
		var colm := i % 6
		var px := -w * 0.5 + GAP_M + PATCH_M * 0.5 + colm * (PATCH_M + GAP_M)
		var py := y + h * 0.5 - GAP_M - PATCH_M * 0.5 - row * (PATCH_M + GAP_M)
		for side: float in [1.0, -1.0]:
			var mi := MeshInstance3D.new()
			mi.name = "lookdevref_patch_%d_%s" % [i, "f" if side > 0 else "b"]
			mi.mesh = patch
			mi.material_override = matte(col)
			# the back face mirrors the columns so it reads the same way round from behind
			var bx := px if side > 0 else -px
			mi.transform = Transform3D(Basis(Vector3.UP, 0.0 if side > 0 else PI), Vector3(bx, py, side * 0.0065))
			root.add_child(mi)
	var post := CylinderMesh.new()
	post.top_radius = 0.015
	post.bottom_radius = 0.015
	post.height = y - h * 0.5
	var pi := MeshInstance3D.new()
	pi.name = "lookdevref_chart_post"
	pi.mesh = post
	pi.material_override = matte(Color(0.08, 0.08, 0.08), 0.6)
	pi.position = Vector3(0.0, post.height * 0.5, -0.02)
	root.add_child(pi)
	return root


## The kit reference figure scaled to `height_m` (the stand-in kit's materials, restyled like any kit mesh).
static func figure(height_m: float, yaw: float) -> MeshInstance3D:
	var s := Geo.Sink.new()
	Kit.hero_character(s)
	var mi := MeshInstance3D.new()
	mi.name = "lookdevref_figure_0"
	mi.mesh = s.to_mesh(Kit.materials())
	var k := height_m / KIT_FIGURE_M
	mi.transform = Transform3D(Basis(Vector3.UP, yaw).scaled(Vector3(k, k, k)), Vector3.ZERO)
	return mi

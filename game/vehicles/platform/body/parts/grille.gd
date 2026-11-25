## The grille (P2-333, harness/design/VEHICLE_PLATFORM.md section 8 step 6): a frame round a recess and slats across
## it, set back in the recess, built from data so any body can use it (the panel cutter's grille pocket, or a pocket of
## a lofted bumper for a lower intake).
## spec: {idx, x: [lo, hi], y: [lo, hi] (the recess on the face, pack space), depth, end (nose or tail), face_z,
##        slats (count), slat_m (thickness), frame_m (frame width), cls (1 trim, 3 metal), colour, mesh (true: a
##        mesh of crossing bars in place of slats, for an intake)}
## Level 0: the frame (four chamfered bars standing FRAME_OUT proud of the face, overlapping the pocket's rolled rim),
## the slats (chamfered bars across, set back SLAT_IN, sloped a little so the light catches their tops) and two
## upright mullions behind them; levels 1 to 3: one thin box proud of the face (no pocket there). Answers {levels,
## tris}. No class_name: loaded by path.
extends RefCounted

const Geo := preload("res://vehicles/platform/pack_geo.gd")
const Lamp := preload("res://vehicles/platform/body/parts/lamp.gd")

const FRAME_OUT := 0.004
const SLAT_IN := 0.012
const STAND_OUT := 0.006


static func build(spec: Dictionary) -> Dictionary:
	var levels := []
	for lv in 4:
		var g: Geo = Lamp._geo(spec, int(spec.idx))
		var col: Color = spec.get("colour", Color(0.12, 0.12, 0.13))
		var cls := int(spec.get("cls", 1))
		g.set_paint(col, cls, 0.9)
		var x0 := float(spec.x[0])
		var x1 := float(spec.x[1])
		var y0 := float(spec.y[0])
		var y1 := float(spec.y[1])
		if lv == 0:
			_level0(g, spec, x0, x1, y0, y1, col, cls)
		else:
			g.set_paint(col.darkened(0.3), cls, 0.7)
			g.box(Vector3(x0, y0, -STAND_OUT), Vector3(x1, y1, 0.02))
		levels.append(g.arrays())
	return {"levels": levels, "tris": (levels[0].idx as PackedInt32Array).size() / 3}


static func _level0(g: Geo, spec: Dictionary, x0: float, x1: float, y0: float, y1: float, col: Color, cls: int) -> void:
	var fw := float(spec.get("frame_m", 0.012))
	var D := float(spec.depth)
	var r := 0.003
	# the frame: over the pocket's rim (the roll is 3 mm), from FRAME_OUT proud into the pocket
	var zf0 := -FRAME_OUT
	var zf1 := 0.008
	var m := -0.0012
	g.cbox(Vector3(x0 - m, y1 - fw + m, zf0), Vector3(x1 + m, y1 + m, zf1), r, 0.5)
	g.cbox(Vector3(x0 - m, y0 - m, zf0), Vector3(x1 + m, y0 + fw - m, zf1), r, 0.5)
	g.cbox(Vector3(x0 - m, y0 + fw - m + 0.001, zf0), Vector3(x0 + fw - m, y1 - fw + m - 0.001, zf1), r, 0.5)
	g.cbox(Vector3(x1 - fw + m, y0 + fw - m + 0.001, zf0), Vector3(x1 + m, y1 - fw + m - 0.001, zf1), r, 0.5)
	var ix0 := x0 + fw - m + 0.001
	var ix1 := x1 - fw + m - 0.001
	var iy0 := y0 + fw - m
	var iy1 := y1 - fw + m
	var n := int(spec.get("slats", 4))
	var t := float(spec.get("slat_m", 0.008))
	g.set_paint(col.lightened(0.05), cls, 0.85)
	if bool(spec.get("mesh", false)):
		# an intake mesh: crossing bars, the uprights a little deeper
		var nu := maxi(2, int(round((ix1 - ix0) / ((iy1 - iy0) / (n + 1)))))
		for k in n:
			var y := lerpf(iy0, iy1, float(k + 1) / (n + 1))
			g.cbox(Vector3(ix0, y - t * 0.5, SLAT_IN), Vector3(ix1, y + t * 0.5, SLAT_IN + 0.01), 0.0015, 0.5)
		for k in nu - 1:
			var x := lerpf(ix0, ix1, float(k + 1) / nu)
			g.cbox(Vector3(x - t * 0.4, iy0, SLAT_IN + 0.008), Vector3(x + t * 0.4, iy1, SLAT_IN + 0.02), 0.0015, 0.5)
		return
	for k in n:
		var y := lerpf(iy0, iy1, float(k + 1) / (n + 1))
		# a slat sloped 20 degrees, its top edge to the front
		var c := Vector3((ix0 + ix1) * 0.5, y, SLAT_IN + 0.006)
		var b := Basis(Vector3.RIGHT, deg_to_rad(-20.0))
		g.xf = g.xf * Transform3D(b, c)
		g.box(Vector3(-(ix1 - ix0) * 0.5, -t * 0.5, -0.006), Vector3((ix1 - ix0) * 0.5, t * 0.5, 0.006))
		g.xf = g.xf * Transform3D(b, c).affine_inverse()
	# two mullions behind the slats
	g.set_paint(col.darkened(0.35), cls, 0.6)
	for f in [0.33, 0.67]:
		var x := lerpf(ix0, ix1, f)
		g.box(Vector3(x - 0.004, iy0, SLAT_IN + 0.014), Vector3(x + 0.004, iy1, minf(D - 0.004, SLAT_IN + 0.03)))

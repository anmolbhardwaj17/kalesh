## Mesh builder of a body pack's parts (P2-329, harness/design/VEHICLE_PLATFORM.md section 8 "Format"): the running
## gear's builder (rig/rig_geo.gd: COLOR sRGB, class and occlusion in UV2, faces wound for Godot, `xf` and `mirror`)
## plus CUSTOM0, four bytes per vertex: the part id, the dent weight, the nearness to a panel edge and the lamp role.
## - set_part(id, dent, role): what the vertices that follow carry; `hinge_at` and `hinge_axis` zero the dent weight
##   within HINGE_M of a hinge line (a panel never dents at its hinge).
## - cbox(lo, hi, r, cell): a chamfered box in the builder's frame: the six faces inset by r and gridded about every
##   `cell` metres, twelve chamfer strips gridded the same way (welded by position the box is closed, so it has no
##   loose edge) and eight corner triangles. Edge nearness is 1 on the chamfers and falls to 0 EDGE_M into a face.
## - arrays(): the part's raw arrays {verts, norms, cols, uv2s, custom, idx, uvs}, the pack's level format (`uv` sets the
##   atlas UV of the vertices that follow: the plate sheet, P2-333).
## Units: metres. No class_name: loaded by path.
extends "res://vehicles/platform/rig/rig_geo.gd"

const HINGE_M := 0.08
const EDGE_M := 0.06

var custom := PackedByteArray()
## The atlas UV of each vertex (the plate sheet, parts/plate_sheet.gd; zero elsewhere) and of the vertices that follow.
var uvs := PackedVector2Array()
var uv := Vector2.ZERO
var part_id := 0
var dent := 0.0
var role := 0
## The nearness to a panel edge of the vertices that follow (cbox sets it per vertex).
var edge := 1.0
var hinge_at := Vector3(NAN, NAN, NAN)
var hinge_axis := Vector3.ZERO


func set_part(id: int, dent_w: float, lamp_role := 0) -> void:
	part_id = id
	dent = dent_w
	role = lamp_role


func vert(p: Vector3, n: Vector3, occ := -1.0) -> int:
	var i := super(p, n, occ)
	uvs.append(uv)
	var w := dent
	if w > 0.0 and not is_nan(hinge_at.x):
		var q := verts[i] - hinge_at
		var d := (q - hinge_axis * q.dot(hinge_axis)).length()
		w *= smoothstep(0.0, HINGE_M, d)
	custom.append_array([part_id, int(roundf(clampf(w, 0.0, 1.0) * 255.0)), int(roundf(clampf(edge, 0.0, 1.0) * 255.0)), role])
	return i


## A chamfered box from lo to hi (the builder's frame), chamfer r, faces gridded about every `cell` metres.
func cbox(lo: Vector3, hi: Vector3, r := 0.008, cell := 0.15) -> void:
	var h := (hi - lo) * 0.5
	var c := (hi + lo) * 0.5
	r = minf(r, minf(h.x, minf(h.y, h.z)) * 0.45)
	var n := Vector3i(_div(h.x, r, cell), _div(h.y, r, cell), _div(h.z, r, cell))
	var old_edge := edge
	for a in 3:
		var u := (a + 1) % 3
		var v := (a + 2) % 3
		for s: float in [-1.0, 1.0]:
			var nrm := Vector3.ZERO
			nrm[a] = s
			var rows := []
			for j in n[v] + 1:
				var row: Array[int] = []
				for i in n[u] + 1:
					var p := Vector3.ZERO
					p[a] = s * h[a]
					p[u] = lerpf(-h[u] + r, h[u] - r, float(i) / n[u])
					p[v] = lerpf(-h[v] + r, h[v] - r, float(j) / n[v])
					var du := minf(p[u] + h[u], h[u] - p[u])
					var dv := minf(p[v] + h[v], h[v] - p[v])
					edge = 1.0 - clampf((minf(du, dv) - r) / EDGE_M, 0.0, 1.0)
					row.append(vert(c + p, nrm))
				rows.append(row)
			for j in n[v]:
				for i in n[u]:
					var r0: Array = rows[j]
					var r1: Array = rows[j + 1]
					tri(r0[i], r0[i + 1], r1[i + 1], nrm)
					tri(r0[i], r1[i + 1], r1[i], nrm)
	edge = 1.0
	# the chamfer strips along each axis k, between the faces of the two other axes
	for k in 3:
		var a := (k + 1) % 3
		var b := (k + 2) % 3
		for sa: float in [-1.0, 1.0]:
			for sb: float in [-1.0, 1.0]:
				var nrm := Vector3.ZERO
				nrm[a] = sa
				nrm[b] = sb
				var ia: Array[int] = []
				var ib: Array[int] = []
				for t in n[k] + 1:
					var p := Vector3.ZERO
					p[k] = lerpf(-h[k] + r, h[k] - r, float(t) / n[k])
					var pa := p
					pa[a] = sa * h[a]
					pa[b] = sb * (h[b] - r)
					var pb := p
					pb[a] = sa * (h[a] - r)
					pb[b] = sb * h[b]
					ia.append(vert(c + pa, nrm, ao * 0.92))
					ib.append(vert(c + pb, nrm, ao * 0.92))
				for t in n[k]:
					tri(ia[t], ia[t + 1], ib[t + 1], nrm)
					tri(ia[t], ib[t + 1], ib[t], nrm)
	for sx: float in [-1.0, 1.0]:
		for sy: float in [-1.0, 1.0]:
			for sz: float in [-1.0, 1.0]:
				var nrm := Vector3(sx, sy, sz)
				var i0 := vert(c + Vector3(sx * h.x, sy * (h.y - r), sz * (h.z - r)), nrm, ao * 0.9)
				var i1 := vert(c + Vector3(sx * (h.x - r), sy * h.y, sz * (h.z - r)), nrm, ao * 0.9)
				var i2 := vert(c + Vector3(sx * (h.x - r), sy * (h.y - r), sz * h.z), nrm, ao * 0.9)
				tri(i0, i1, i2, nrm)
	edge = old_edge


static func _div(half: float, r: float, cell: float) -> int:
	return maxi(1, ceili((half - r) * 2.0 / cell - 0.01))


## The part's raw arrays (the pack's level format; body_pack.gd merges them).
func arrays() -> Dictionary:
	return {"verts": verts, "norms": norms, "cols": cols, "uv2s": uv2s, "custom": custom, "idx": idx, "uvs": uvs}


## A chamfered box of size sz centred at c, turned by basis b (a plain box when r is 0), in the builder's frame.
func cbox_in(b: Basis, c: Vector3, sz: Vector3, r := 0.004, cell := 0.5) -> void:
	var old := xf
	xf = old * Transform3D(b, c)
	if r <= 0.0:
		box(-sz * 0.5, sz * 0.5)
	else:
		cbox(-sz * 0.5, sz * 0.5, r, cell)
	xf = old

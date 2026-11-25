## The panel cutter's parts in the body pack format (P2-332, body_pack.gd): per part its levels (the platform vertex
## format: COLOR, UV2 class and occlusion, CUSTOM0 part id, dent weight, edge nearness, lamp role), its mount (hinges
## from the body file's `panels.hinges`: the pivot on the turning edge, the axis that opens it outward or up; glass
## bonded or in its door), damage by kind (mule_suv.gd DAMAGE), budget, and the player level's border chains for the
## checks (panel_check.gd). No class_name: loaded by path.
extends RefCounted

const PMesh := preload("res://vehicles/platform/body/panel_mesh.gd")
const Mule := preload("res://vehicles/platform/packs/mule_suv.gd")

## Dent weight is 0 within HINGE_ZERO of a hinge line and full past HINGE_FULL.
const HINGE_ZERO := 0.03
const HINGE_FULL := 0.08


static func _rect_of(rects: Array, part: String) -> Dictionary:
	for r: Dictionary in rects:
		if str(r.part) == part or str(r.get("left", "")) == part:
			return r
	return {}


## The pack order: skin parts, then glass, then liners (CUSTOM0 part ids follow it from 1).
static func _order(ids: Array) -> Array:
	var first := ["bumper_f", "panel_f", "bonnet", "wing_fl", "wing_fr", "door_fl", "door_fr", "door_rl", "door_rr", "sill_l", "sill_r",
		"roof", "quarter_l", "quarter_r", "boot", "tailgate", "panel_r", "bumper_r", "glass_screen", "glass_door_fl", "glass_door_fr",
		"glass_door_rl", "glass_door_rr", "glass_quarter_l", "glass_quarter_r", "glass_rear", "arch_liner_fl", "arch_liner_fr", "arch_liner_rl", "arch_liner_rr"]
	var out := []
	for id: String in first:
		if id in ids:
			out.append(id)
	var rest := []
	for id: String in ids:
		if not id in out:
			rest.append(id)
	rest.sort()
	out.append_array(rest)
	return out


## A part's levels in the pack format, its mount, damage and hull.
static func _finish(pid: String, idx: int, meshes: Array, lay: Dictionary, offset: Vector3) -> Dictionary:
	var kind := pid
	for k: String in Mule.DAMAGE:
		if pid.begins_with(k) and (kind == pid or k.length() > kind.length()):
			kind = k
	if pid == "glass_screen":
		kind = "glass_screen"
	if kind == "boot":
		kind = "tailgate"
	var dm: Array = Mule.DAMAGE.get(kind, [0.0, "none", 9000, 1.0])
	var glass := pid.begins_with("glass_")
	var hinges: Dictionary = lay.get("hinges", {})
	var hk := pid
	if not hinges.has(hk) and pid.ends_with("l"):
		hk = pid.substr(0, pid.length() - 1) + "r"
	var mount := {"kind": "fixed"}
	if glass:
		var r := _rect_of(lay.rects, pid)
		if r.has("parent"):
			var par := str(r.parent)
			if pid.ends_with("l") and r.has("left") and str(r.left) == pid:
				par = par.substr(0, par.length() - 1) + "l"
			mount = {"kind": "in", "parent": par}
		else:
			mount = {"kind": "bonded"}
	var m0: PMesh = meshes[0]
	if hinges.has(hk):
		mount = _hinge(m0, hinges[hk], pid, offset)
	elif pid.begins_with("bumper"):
		mount = {"kind": "clips", "count": 4}
	var base := 0.0 if glass else float(dm[0]) / 0.12
	var levels := []
	for li in meshes.size():
		var m: PMesh = meshes[li]
		if m == null:
			levels.append(_empty())
			continue
		levels.append(_arrays(m, idx, base, mount, offset))
	var hull := ""
	if not pid.begins_with("arch_liner"):
		hull = "lower"
	var out := {"idx": idx, "glass": glass, "levels": levels, "mount": mount, "hull": hull, "kind": kind,
		"damage": {"dent_m": float(dm[0]), "breaks": str(dm[1]), "hold_n": float(dm[2]), "mass_kg": float(dm[3])},
		"chains": _chains(m0, offset)}
	# budgets over the kind's (body_pack.gd BUDGETS): the glass carries its edge, the roof the pillars and six openings'
	# rubber, a bumper the end face, its pockets and the end corners (the car's 28,300 still holds)
	var rr := _rect_of(lay.rects, pid)
	if rr.has("budget"):
		out["budget"] = int(rr.budget)
	elif glass:
		out["budget"] = 900
	elif pid == "roof":
		out["budget"] = 4000
	elif pid.begins_with("bumper"):
		# a lofted bumper (P2-334, parts/bumper.gd) holds 1,500; a skin bumper carries the end face and its pockets
		out["budget"] = 1500 if rr.has("loft") else 4500
	return out


static func _empty() -> Dictionary:
	return {"verts": PackedVector3Array(), "norms": PackedVector3Array(), "cols": PackedColorArray(), "uv2s": PackedVector2Array(),
		"custom": PackedByteArray(), "idx": PackedInt32Array(), "uvs": PackedVector2Array(), "strip": PackedByteArray()}


## The hinge mount of a part: the pivot on its turning edge (the outermost point of a door's front edge, the highest
## point of a bonnet's rear edge or a boot's front edge), the axis so it opens outward or up.
static func _hinge(m: PMesh, h: Dictionary, pid: String, offset: Vector3) -> Dictionary:
	var edge := str(h.get("edge", "front"))
	var zmin := INF
	var zmax := -INF
	var ylo := INF
	var yhi := -INF
	for v in m.pos.size():
		var p: Vector3 = m.pos[v]
		zmin = minf(zmin, p.z)
		zmax = maxf(zmax, p.z)
		ylo = minf(ylo, p.y)
		yhi = maxf(yhi, p.y)
	var front := edge == "front"
	var zl := zmin if front else zmax
	var best := Vector3.ZERO
	var found := false
	var door := pid.begins_with("door")
	for v in m.pos.size():
		var p: Vector3 = m.pos[v]
		if absf(p.z - zl) > 0.05:
			continue
		if door:
			if not found or absf(p.x) > absf(best.x):
				best = p
				found = true
		elif not found or p.y > best.y:
			best = p
			found = true
	var pivot: Vector3
	var axis: Vector3
	if door:
		pivot = Vector3(best.x, (ylo + yhi) * 0.5, zl)
		axis = Vector3.UP if best.x > 0.0 else Vector3.DOWN
	else:
		pivot = Vector3(0.0, best.y, zl)
		axis = Vector3.LEFT if front else Vector3.RIGHT
	return {"kind": "hinge", "pivot": pivot + offset, "axis": axis, "limits_deg": h.get("limits_deg", [0, 60]), "edge": edge}


static func _arrays(m: PMesh, idx: int, base: float, mount: Dictionary, offset: Vector3) -> Dictionary:
	var verts := PackedVector3Array()
	var uv2s := PackedVector2Array()
	var custom := PackedByteArray()
	var hinge := str(mount.get("kind", "")) == "hinge"
	var piv: Vector3 = (mount.pivot as Vector3) - offset if hinge else Vector3.ZERO
	var ax: Vector3 = mount.axis if hinge else Vector3.ZERO
	for v in m.pos.size():
		var p: Vector3 = m.pos[v]
		verts.append(p + offset)
		uv2s.append(Vector2(float(m.cls[v]), float(m.occ[v])))
		var w := base
		if hinge and w > 0.0:
			var q := p - piv
			w *= smoothstep(HINGE_ZERO, HINGE_FULL, (q - ax * q.dot(ax)).length())
		custom.append_array([idx, int(roundf(clampf(w, 0.0, 1.0) * 255.0)), int(roundf(clampf(float(m.edge[v]), 0.0, 1.0) * 255.0)), 0])
	return {"verts": verts, "norms": m.nrm, "cols": m.col, "uv2s": uv2s, "custom": custom, "idx": m.tris, "uvs": m.uv, "strip": m.strip}


## The player level's border chains in pack space: [{kind, across, pts: [the six points], N}].
static func _chains(m: PMesh, offset: Vector3) -> Array:
	var out := []
	for ch: Dictionary in m.chains:
		var pts := []
		for k: int in ch.pts:
			pts.append((m.pos[k] as Vector3) + offset)
		var row := {"kind": ch.kind, "across": ch.get("across", ""), "pts": pts, "N": ch.N, "T": ch.T, "v": ch.v, "loop": ch.loop}
		if str(ch.kind) == "lip":
			row["flare"] = ch.flare
			row["crown"] = (m.pos[ch.v] as Vector3).y >= float(ch.crown_y) - 1e-4
		out.append(row)
	return out

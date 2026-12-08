## Streamed system: the street dressing of a tile (P2-013), library props placed by recipe from dress/<id>.json of the
## tile folder (tools/plots/place_recipes.ts, dress_write.mjs; recipes in harness/data/dressing.json): bollards, bins,
## benches, barricades, cones, signs, electric boxes, stalls, carts, the Chowk's planters, jaali screens, heritage
## lamps and kiosks. Each kind is the asset library's model (prop_library.gd: its levels, materials and collision
## shape), drawn as one MultiMesh per kind and level a tile (nodes Dress_<kind>_lod<n>_<x>_<y>, so the stream layers
## hook can hide `Dress*` for the cost A/B). The level is chosen per CELL_M cell of the tile by the camera's distance to
## the cell's props (`tick`, round 2 of P2-013): a MultiMesh's own visibility range is measured to the middle of the
## whole tile's props of that kind, which drew a stall at 2 m with its far level. Each level is culled by the box of
## its drawn cells (`drawn_box`, P2-296), never the engine's box of the whole buffer. Every kind's nearest level casts
## the sun's shadow (owner 2026-11-21, rule lk_prop_near_shadow, DELHI_WORLD.md 5: a planter, bollard or jaali a player
## walks up to is grounded by its shadow); its far levels never do (P2-160).
## The props are solid: one static body a tile, the kind's shape per instance (layer 1, the world). At night the lamp
## lenses glow (prop_library.gd set_night) and the nearest lamp and stall heads get a real light (LIGHTS of the kind,
## at most MAX_LIGHTS within LIGHT_M of the camera): every glow has its pool. The life points of the file are data for
## the crowd system of P3 (counted, never drawn). Built on a worker thread, attached a few nodes a step.
extends RefCounted

const PropLib := preload("res://world/props/prop_library.gd")
const Kinds := preload("res://world/props/prop_kinds.gd")
const GameArgs := preload("res://core/game_args.gd")
const NODES_PER_STEP := 4
## Metres from the camera within which a prop casts the sun's shadow (rule lk_prop_near_shadow): a kind whose nearest
## level ends nearer than this casts from its second level too.
const NEAR_SHADOW_M := 30.0
## The kinds that cast before the rule (P2-013 to P2-160): a debug rule only (set_shadow_rule), for the before count.
const OLD_SHADOW_KINDS := ["cc_kiosk_sandstone", "stall_tarp", "tea_stall", "bus_stop", "police_booth", "cc_lamp_heritage"]
## Level bands: cells of CELL_M m, chosen again when the camera has moved REBAND_M (TILES_PER_TICK tiles a frame), with
## HYST_M of hysteresis at a level's end. A cell past its kind's last level end draws nothing.
const CELL_M := 8.0
## The dressing draws a kind's levels a little nearer than the props street does (LEVEL_SCALE of each end but the last)
## and nothing past FAR_CAP_M: the whole Chowk is dressed, and its far props cost more than they show (P2-013 round 2,
## city_dressing_busiest at the Chowk mouth).
const LEVEL_SCALE := 0.85
const FAR_CAP_M := 150.0
## Floats per cell in a kind's cell table: start row, count, min x, min z, max x, max z, mean y, min y, max y.
const CELL_F := 9
## The largest scale a recipe gives a prop (dressing.json scale spreads stay under 1.15): the drawn box's margin.
const SCALE_MAX := 1.2
const REBAND_M := 2.0
const HYST_M := 2.0
const TILES_PER_TICK := 2
## Real lights at night: at most MAX_LIGHTS heads within LIGHT_M of the camera, chosen again every RELIGHT_S seconds.
## P2-374: 16 heads to 60 m, the ones ahead of the camera first (a head behind it more than BEHIND_M away waits for the
## free slots): on the Chowk the heritage posts stand 12 to 15 m apart on both fronts, and 6 heads (3 posts) left the
## lanterns from 20 m on glowing over dark paving (no pool under a lit globe; pool over midway 0.35 at 28 m).
const MAX_LIGHTS := 16
const LIGHT_M := 60.0
const BEHIND_M := 12.0
const RELIGHT_S := 0.5
const WARM := Color(1.0, 0.82, 0.62)

var id := "dressing"
var lane := "mesh"
var exclusive := true
var per_frame := 0
var budget_ms := 0.3
var root: Node3D
var folder := ""
## The folder's dress.json `tiles`: id -> [props, life points].
var tiles := {}
var bake_hash := ""
## kind -> prop_library kind() result (loaded on the main thread at setup).
var kinds := {}
## kind -> its LIGHTS (local head points) and LIGHT spec from the kind script.
var lights_of := {}
## (P2-772) kind -> the prop_library kind() of its NIGHT kind (a stall drawn shut by night: the same levels, the tarp
## pulled down), and kind -> the VENDOR point of a stall (local, where its seller stands by day).
var night_of := {}
var vendor_of := {}
## Night state of the swapped kinds: true from night 0.5 (about 19:05) to the morning's 0.5 (about 5:30).
var _shut := false
## tile key -> the stall spots of its props: [[world point, heading (rad, 0 north, clockwise), open at night]].
var _vendors := {}
var live := 0
var props := 0
var life := 0
var nodes := 0
var bodies := 0
var _heads := {}  # tile key -> [[world head position, range, energy, colour (the kind's LIGHT color, else WARM)]]
var _pool: Array[OmniLight3D] = []
var _night := -1.0
var _next_light := 0.0
var _life_kinds := {}
var _bodies: Array[RID] = []
## body rid -> the kind of each of its shapes, in shape order (kind_at: what a ray hit).
var _body_kinds := {}
## The bodies of the kinds the eye sees through (_body) and those kinds (kind -> true).
var _open_bodies: Array[RID] = []
var see_through := {}
## Live tiles with banded groups (tile key -> part), the tiles waiting for a band pass and where the camera was.
var _banded := {}
## The shadow rule the props draw with: "near" (the game's) or "big" (debug only, set_shadow_rule).
var shadow_rule := "near"
var _band_queue := []
var _band_from := Vector3(INF, INF, INF)
var _band_passes := 0
## (P2-1041) the wire mass (dress records `m`, the index's massKinds) drawn: only with the game arg --wire-mass=on
var mass := false


func _init(parent: Node3D, dir: String, data: Dictionary) -> void:
	root = parent
	folder = dir
	tiles = data.get("tiles", {})
	bake_hash = str(data.get("bakeHash", ""))
	mass = mass_on(OS.get_cmdline_user_args())
	var names: Array = (data.get("kinds", {}) as Dictionary).keys()
	if mass:
		for k: String in (data.get("massKinds", {}) as Dictionary):
			if not names.has(k):
				names.append(k)
	# the models and their materials load here on the main thread, never first on a tile worker
	for k: String in names:
		var kd := PropLib.kind(k)
		if kd.is_empty():
			continue
		kinds[k] = kd
		var s := Kinds.script_of(k)
		var c := s.get_script_constant_map() if s != null else {}
		if bool(c.get("SEE_THROUGH", false)):
			see_through[k] = true
		if c.has("LIGHTS"):
			lights_of[k] = {"at": c.LIGHTS, "spec": c.get("LIGHT", {"energy": 2.0, "range": 9.0})}
		if c.has("NIGHT"):
			var nk := PropLib.kind(str(c.NIGHT))
			if not nk.is_empty() and (nk.lods as Array).size() == (kd.lods as Array).size():
				night_of[k] = nk
		if c.has("VENDOR"):
			vendor_of[k] = c.VENDOR


## (P2-1041) Whether the street draws the wire mass: the game arg --wire-mass=on (any other value or none: off).
static func mass_on(args: PackedStringArray) -> bool:
	return str(GameArgs.parse(args).get("wire_mass", "")) == "on"


## The folder's dress.json, or {} when it has none (a bake without the recipe pass).
static func load_index(dir: String) -> Dictionary:
	var f := dir + "dress.json"
	if not FileAccess.file_exists(f):
		return {}
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(f))
	return d if typeof(d) == TYPE_DICTIONARY else {}


func prepare(tile: Dictionary) -> Variant:
	var tid := "%d_%d" % [tile.key.x, tile.key.y]
	var part := {"groups": [], "banded": [], "props": 0, "life": 0, "nodes": [], "next": 0, "shapes": [], "heads": [], "lifeKinds": {}, "vendors": []}
	if not tiles.has(tid):
		return part
	var path := folder + "dress/%s.json" % tid
	if not FileAccess.file_exists(path):
		return part
	var rec: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if typeof(rec) != TYPE_DICTIONARY:
		return part
	var by := {}
	var recs: Array = rec.get("d", [])
	if mass:
		recs = recs + (rec.get("m", []) as Array)
	for d: Array in recs:
		var k := str(d[0])
		if not kinds.has(k):
			continue
		var xf := record_xf(d)
		if not by.has(k):
			by[k] = []
		(by[k] as Array).append(xf)
		var kd: Dictionary = kinds[k]
		if kd.get("shape") != null:
			part.shapes.append([kd.shape, xf * (kd.shape_xf as Transform3D), k])
		if lights_of.has(k):
			var spec: Dictionary = lights_of[k].spec
			for local: Vector3 in lights_of[k].at:
				part.heads.append([tile.origin + xf * (local + Vector3(0, -0.12, 0)), float(spec.get("range", 9.0)), float(spec.get("energy", 2.0)), spec.get("color", WARM)])
		if vendor_of.has(k):
			var f := xf.basis * Vector3(0, 0, -1)
			part.vendors.append([tile.origin + xf * (vendor_of[k] as Vector3), atan2(f.x, -f.z), not night_of.has(k)])
		part.props += 1
	for k: String in by:
		var kd: Dictionary = kinds[k]
		var xfs: Array = by[k]
		# the instances in cell order, each cell a run of rows with the box of its props (tile metres)
		var cell_of := {}
		for xf: Transform3D in xfs:
			var c := Vector2i(floori(xf.origin.x / CELL_M), floori(xf.origin.z / CELL_M))
			if not cell_of.has(c):
				cell_of[c] = []
			(cell_of[c] as Array).append(xf)
		# (P2-1004) a Blender-made kind's rows carry its wear state as custom data (16 floats a row, else 12)
		var own := bool(kd.get("own", false))
		var stride := 16 if own else 12
		var buf := PackedFloat32Array()
		buf.resize(xfs.size() * stride)
		var cells := PackedFloat32Array()  # per cell (CELL_F): start, count, min x, min z, max x, max z, mean y, min y, max y
		var i := 0
		for c: Vector2i in cell_of:
			var list: Array = cell_of[c]
			var lo := Vector2(INF, INF)
			var hi := Vector2(-INF, -INF)
			var ys := 0.0
			var ylo := INF
			var yhi := -INF
			var start := i
			for xf: Transform3D in list:
				var b := xf.basis
				var o := i * stride
				if own:
					var wc := PropLib.wear_custom(PropLib.wear_state(tile.origin + xf.origin))
					buf[o + 12] = wc.r; buf[o + 13] = wc.g; buf[o + 14] = wc.b; buf[o + 15] = wc.a
				buf[o] = b.x.x; buf[o + 1] = b.y.x; buf[o + 2] = b.z.x; buf[o + 3] = xf.origin.x
				buf[o + 4] = b.x.y; buf[o + 5] = b.y.y; buf[o + 6] = b.z.y; buf[o + 7] = xf.origin.y
				buf[o + 8] = b.x.z; buf[o + 9] = b.y.z; buf[o + 10] = b.z.z; buf[o + 11] = xf.origin.z
				lo = Vector2(minf(lo.x, xf.origin.x), minf(lo.y, xf.origin.z))
				hi = Vector2(maxf(hi.x, xf.origin.x), maxf(hi.y, xf.origin.z))
				ys += xf.origin.y
				ylo = minf(ylo, xf.origin.y)
				yhi = maxf(yhi, xf.origin.y)
				i += 1
			cells.append_array(PackedFloat32Array([start, list.size(), lo.x, lo.y, hi.x, hi.y, ys / list.size(), ylo, yhi]))
		var mms := []
		for lod in (kd.lods as Array).size():
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.use_custom_data = own
			mm.mesh = night_of[k].lods[lod] if _shut and night_of.has(k) else kd.lods[lod]
			mm.instance_count = xfs.size()
			mm.buffer = buf
			mm.visible_instance_count = 0
			mms.append(mm)
			part.groups.append({"mm": mm, "kind": k, "lod": lod})
		# a hung bay stretched pole to pole reaches as far as its chord (P2-353)
		var reach0 := reach_of(kd)
		var reach := reach0
		for xf: Transform3D in xfs:
			reach = reach.max(Vector3(reach0.x * xf.basis.x.length(), reach0.y * xf.basis.y.y, reach0.z * xf.basis.y.y))
		var bands := PackedByteArray()
		bands.resize(cells.size() / CELL_F)
		bands.fill(254)
		var ends := PackedFloat32Array(kd.lod_m)
		for e in ends.size():
			ends[e] = minf(ends[e] * (LEVEL_SCALE if e < ends.size() - 1 else 1.0), FAR_CAP_M)
		part.banded.append({"kind": k, "stride": stride, "mms": mms, "rows": buf, "cells": cells, "band": bands, "ends": ends, "reach": reach})
	for l: Array in rec.get("life", []):
		part.life += 1
		var lk := str(l[0])
		part.lifeKinds[lk] = int(part.lifeKinds.get(lk, 0)) + 1
	return part


## A few MultiMesh nodes a step, then the tile's static body.
func attach(tile: Dictionary, part: Variant) -> bool:
	var at := int(part.get("next", 0))
	var end := mini(at + NODES_PER_STEP, part.groups.size())
	for i in range(at, end):
		var g: Dictionary = part.groups[i]
		var kd: Dictionary = kinds[g.kind]
		var lod := int(g.lod)
		var ends: Array = kd.lod_m
		var mi := MultiMeshInstance3D.new()
		mi.name = "Dress_%s_lod%d_%d_%d" % [g.kind, lod, tile.key.x, tile.key.y]
		# no multimesh until a band pass gives it instances: an empty level is no draw call (its visibility stays the
		# stream layers hook's)
		mi.multimesh = null
		mi.position = tile.origin
		# the level is chosen per cell (tick); the node only stops past the tile's reach of its kind's last level
		mi.visibility_range_end = float(ends[ends.size() - 1]) + 180.0
		mi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if _casts(g.kind, kd, lod) else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.set_meta("prop_kind", g.kind)
		mi.set_meta("prop_lod", lod)
		root.add_child(mi)
		part.nodes.append(mi)
		g["mi"] = mi
	part["next"] = end
	if end < part.groups.size():
		return false
	part["body"] = _body(part.shapes, tile.origin)
	part["origin"] = tile.origin
	for bg: Dictionary in part.banded:
		var mis := []
		mis.resize((bg.mms as Array).size())
		bg["mis"] = mis
	for gg: Dictionary in part.groups:
		for bg: Dictionary in part.banded:
			if str(bg.kind) == str(gg.kind) and gg.has("mi"):
				(bg.mis as Array)[int(gg.lod)] = gg.mi
	if not (part.banded as Array).is_empty():
		_banded[tile.key] = part
		var cam := root.get_viewport().get_camera_3d() if root.is_inside_tree() else null
		if cam != null:
			_band_part(part, cam.global_position)
	_heads[tile.key] = part.heads
	_vendors[tile.key] = part.vendors
	live += 1
	props += int(part.props)
	life += int(part.life)
	nodes += part.nodes.size()
	bodies += 1 if not (part.body as Dictionary).is_empty() else 0
	for k: String in part.lifeKinds:
		_life_kinds[k] = int(_life_kinds.get(k, 0)) + int(part.lifeKinds[k])
	part["on"] = true
	return true


## The static bodies of the tile's props: every instance adds its kind's shape (shared, never freed here). The kinds
## the eye sees through (SEE_THROUGH of the kind script: a stall's open frame, whose shape is a closed box so nobody
## walks through it) go in a second body, which a sight line leaves out (sight_skip_rids, P2-299).
func _body(shapes: Array, origin: Vector3) -> Dictionary:
	if shapes.is_empty() or not root.is_inside_tree():
		return {}
	var solid := []
	var open := []
	for s: Array in shapes:
		(open if see_through.has(str(s[2])) else solid).append(s)
	var rids: Array[RID] = []
	for list: Array in [solid, open]:
		if list.is_empty():
			continue
		var body := PhysicsServer3D.body_create()
		PhysicsServer3D.body_set_mode(body, PhysicsServer3D.BODY_MODE_STATIC)
		PhysicsServer3D.body_set_collision_layer(body, 1)
		PhysicsServer3D.body_set_collision_mask(body, 0)
		PhysicsServer3D.body_set_state(body, PhysicsServer3D.BODY_STATE_TRANSFORM, Transform3D(Basis.IDENTITY, origin))
		var names := PackedStringArray()
		for s: Array in list:
			PhysicsServer3D.body_add_shape(body, (s[0] as Shape3D).get_rid(), s[1])
			names.append(str(s[2]))
		PhysicsServer3D.body_set_space(body, root.get_world_3d().space)
		_bodies.append(body)
		_body_kinds[body] = names
		if list == open:
			_open_bodies.append(body)
		rids.append(body)
	return {"bodies": rids, "n": shapes.size()}


func dispose(tile: Dictionary, part: Variant) -> bool:
	if part.get("on", false):
		part["on"] = false
		live -= 1
		props -= int(part.props)
		life -= int(part.life)
		nodes -= part.nodes.size()
		for k: String in part.lifeKinds:
			_life_kinds[k] = int(_life_kinds.get(k, 0)) - int(part.lifeKinds[k])
		if not (part.get("body", {}) as Dictionary).is_empty():
			bodies -= 1
	for n: Node in part.nodes:
		if is_instance_valid(n):
			if n.is_inside_tree():
				n.free()
			else:
				n.queue_free()
	part.nodes.clear()
	var b: Dictionary = part.get("body", {})
	if not b.is_empty():
		for rid: RID in b.bodies:
			_bodies.erase(rid)
			_open_bodies.erase(rid)
			_body_kinds.erase(rid)
			PhysicsServer3D.free_rid(rid)
		b.clear()
	part.groups = []
	part.banded = []
	part.shapes = []
	_heads.erase(tile.key)
	_vendors.erase(tile.key)
	_banded.erase(tile.key)
	return true


## Night: the lenses glow with the day clock and the nearest heads get a real light. Called every frame by the stream.
func tick() -> void:
	_band_tick()
	var now := Time.get_ticks_msec() / 1000.0
	if now < _next_light:
		return
	_next_light = now + RELIGHT_S
	var clock := root.get_node_or_null("/root/DayClock")
	var h: float = float(clock.get("hour")) if clock != null else 15.0
	var night := clampf(maxf(inverse_lerp(18.4, 19.8, h), inverse_lerp(6.2, 4.8, h)), 0.0, 1.0)
	if absf(night - _night) > 0.01:
		_night = night
		PropLib.set_night(night)
	if (night >= 0.5) != _shut:
		_shut = night >= 0.5
		_swap_night()
	_place_lights(night)


## Bands the live tiles' props by camera distance: when the camera has moved REBAND_M every live tile is queued, and
## TILES_PER_TICK of them are banded a frame (a kind's buffers are rewritten only when one of its cells changed level).
func _band_tick() -> void:
	if _banded.is_empty():
		return
	var cam := root.get_viewport().get_camera_3d() if root.is_inside_tree() else null
	if cam == null:
		return
	var at := cam.global_position
	if _band_queue.is_empty() and at.distance_to(_band_from) > REBAND_M:
		_band_from = at
		_band_queue = _banded.keys()
	for _t in TILES_PER_TICK:
		if _band_queue.is_empty():
			return
		var part: Variant = _banded.get(_band_queue.pop_back())
		if part != null:
			_band_part(part, at)


func _band_part(part: Dictionary, cam: Vector3) -> void:
	_band_passes += 1
	var origin: Vector3 = part.origin
	var c := cam - origin
	for g: Dictionary in part.banded:
		var cells: PackedFloat32Array = g.cells
		var bands: PackedByteArray = g.band
		var ends: PackedFloat32Array = g.ends
		var changed := false
		for k in bands.size():
			var o := k * CELL_F
			# the camera's distance to the nearest of the cell's props (its box), with the height between
			var dx := maxf(maxf(cells[o + 2] - c.x, c.x - cells[o + 4]), 0.0)
			var dz := maxf(maxf(cells[o + 3] - c.z, c.z - cells[o + 5]), 0.0)
			var dy := c.y - cells[o + 6]
			var d := sqrt(dx * dx + dz * dz + dy * dy)
			var want := 255
			for lod in ends.size():
				if d < ends[lod]:
					want = lod
					break
			var cur := bands[k]
			if cur < 254 and want != cur and absi(int(want) - int(cur)) == 1:
				# hysteresis: a cell keeps its level within HYST_M past the end between the two (only between neighbouring
				# levels: after a jump of the camera a cell two levels off takes its level at once; P2-160 found a planter
				# 19 m away still drawn with its far level after a teleport)
				var edge := ends[mini(want, cur)] if mini(want, cur) < ends.size() else INF
				if absf(d - edge) < HYST_M:
					want = cur
			if want != cur:
				bands[k] = want
				changed = true
		if not changed:
			continue
		g.band = bands
		var rows: PackedFloat32Array = g.rows
		var stride := int(g.get("stride", 12))
		for lod in (g.mms as Array).size():
			var buf := PackedFloat32Array()
			var sel := PackedInt32Array()
			for k in bands.size():
				if bands[k] == lod:
					var o := k * CELL_F
					var a := int(cells[o]) * stride
					buf.append_array(rows.slice(a, a + int(cells[o + 1]) * stride))
					sel.append(k)
			var mm: MultiMesh = g.mms[lod]
			var n := buf.size() / stride
			mm.visible_instance_count = 0
			if n > 0:
				# the box the level is culled by: only its drawn cells (P2-296). The engine's own box spans every row
				# of the buffer, the unused ones too (zero rows at the tile origin), so a level kept every tile's
				# node in the view and its shadow pass: about a third of the dressing's draw calls at the Chowk mouth
				mm.custom_aabb = drawn_box(cells, sel, g.reach)
				buf.resize(mm.instance_count * stride)
				mm.buffer = buf
			mm.visible_instance_count = n
			var mi: Variant = (g.mis as Array)[lod]
			if mi != null and is_instance_valid(mi):
				(mi as MultiMeshInstance3D).multimesh = mm if n > 0 else null


## (P2-772) Draws every live stall of a kind with a NIGHT kind shut (night) or open (day): the same rows, the other
## kind's level meshes.
func _swap_night() -> void:
	for key: Variant in _banded:
		for g: Dictionary in (_banded[key] as Dictionary).groups:
			var k := str(g.kind)
			if night_of.has(k):
				(g.mm as MultiMesh).mesh = (night_of[k] if _shut else kinds[k]).lods[int(g.lod)]


## (P2-772) The stall spots of the live tiles, for the crowd (people_layout.gd): [[world point, heading, open at night]].
func vendor_spots() -> Array:
	var out := []
	for key: Variant in _vendors:
		out.append_array(_vendors[key])
	return out


## (P2-772) The stalls (kinds stall_tarp*) of the live tiles within `r` m of `at` (x, z): [[kind drawn now, x, z, yaw, y]];
## a kind with a NIGHT kind names that one while the stalls are shut (debug, stream('dressing', {stalls})).
func stalls_near(at: Vector2, r: float) -> Array:
	var out := []
	for key: Variant in _banded:
		var part: Dictionary = _banded[key]
		var o: Vector3 = part.origin
		for g: Dictionary in part.banded:
			var k := str(g.kind)
			if not k.begins_with("stall_tarp"):
				continue
			var rows: PackedFloat32Array = g.rows
			var sd := int(g.get("stride", 12))
			for i in rows.size() / sd:
				var x := o.x + rows[i * sd + 3]
				var z := o.z + rows[i * sd + 11]
				if Vector2(x, z).distance_to(at) <= r:
					var drawn := str(Kinds.script_of(k).get_script_constant_map().get("NIGHT", k)) if _shut and night_of.has(k) else k
					out.append([drawn, x, z, atan2(-rows[i * sd + 2], rows[i * sd + 10]), o.y + rows[i * sd + 7]])
	return out


## Whether the stalls are drawn shut (night).
func stalls_shut() -> bool:
	return _shut


## A record's transform: [kind, x, y, z, yaw, scale] turned and scaled; a hung bay (P2-353, its eighth field the chord
## over the bay [x, y, z] and its vertical scale) sheared along its chord, its sag vertical and its width unscaled.
static func record_xf(d: Array) -> Transform3D:
	var s := float(d[5])
	var b := Basis(Vector3.UP, float(d[4])).scaled(Vector3(s, s, s))
	if d.size() > 7 and d[7] is Array and (d[7] as Array).size() == 4:
		var sp: Array = d[7]
		b = Basis(Vector3(float(sp[0]), float(sp[1]), float(sp[2])), Vector3(0.0, float(sp[3]), 0.0), b.z)
	return Transform3D(b, Vector3(float(d[1]), float(d[2]), float(d[3])))


## How far a kind's model reaches from its instance origin at the largest recipe scale: x the radius on the ground
## (any yaw), y below the origin, z above it (level 0's box, the largest of the levels).
static func reach_of(kd: Dictionary) -> Vector3:
	var box: AABB = kd.get("aabb", AABB())
	var r := 0.0
	for cx: float in [box.position.x, box.end.x]:
		for cz: float in [box.position.z, box.end.z]:
			r = maxf(r, Vector2(cx, cz).length())
	return Vector3(r, maxf(-box.position.y, 0.0), maxf(box.end.y, 0.0)) * SCALE_MAX


## The box (tile metres) of the props of the cells `sel` of a cell table (CELL_F floats a cell), grown by the kind's
## reach: what a level's MultiMesh is culled by, the camera's view and the sun's shadow pass alike.
static func drawn_box(cells: PackedFloat32Array, sel: PackedInt32Array, reach: Vector3) -> AABB:
	var lo := Vector3(INF, INF, INF)
	var hi := Vector3(-INF, -INF, -INF)
	for k in sel:
		var o := k * CELL_F
		lo = Vector3(minf(lo.x, cells[o + 2]), minf(lo.y, cells[o + 7]), minf(lo.z, cells[o + 3]))
		hi = Vector3(maxf(hi.x, cells[o + 4]), maxf(hi.y, cells[o + 8]), maxf(hi.z, cells[o + 5]))
	lo -= Vector3(reach.x, reach.y, reach.x)
	hi += Vector3(reach.x, reach.z, reach.x)
	return AABB(lo, hi - lo)


func _place_lights(night: float) -> void:
	if _pool.is_empty() and night > 0.05 and root.is_inside_tree():
		for i in MAX_LIGHTS:
			var l := OmniLight3D.new()
			l.name = "DressLight_%d" % i
			l.light_color = WARM
			l.omni_attenuation = 1.2
			l.shadow_enabled = false
			l.visible = false
			root.add_child(l)
			_pool.append(l)
	if _pool.is_empty():
		return
	var cam := root.get_viewport().get_camera_3d() if root.is_inside_tree() else null
	var heads := []
	if night > 0.05 and cam != null:
		var c := cam.global_position
		var fwd := -cam.global_transform.basis.z
		for key: Vector2i in _heads:
			for hd: Array in _heads[key]:
				var to := (hd[0] as Vector3) - c
				var d := to.length()
				if d <= LIGHT_M:
					var behind := d > BEHIND_M and to.dot(fwd) < 0.0
					heads.append([d + (LIGHT_M if behind else 0.0), hd])
		heads.sort_custom(func(a: Array, b: Array) -> bool: return float(a[0]) < float(b[0]))
	for i in _pool.size():
		var l := _pool[i]
		if i < heads.size():
			var hd: Array = heads[i][1]
			l.global_position = hd[0]
			l.omni_range = float(hd[1])
			l.light_energy = float(hd[2]) * night
			l.light_color = hd[3] if hd.size() > 3 else WARM
			l.visible = true
		else:
			l.visible = false


## (debug, P2-780) The heads lit now: [x, y, z, energy, range] of each visible pool light (stream('dressing', {lights})).
func lit_heads() -> Array:
	var out := []
	for l in _pool:
		if l.visible:
			var p := l.global_position
			out.append([snappedf(p.x, 0.01), snappedf(p.y, 0.01), snappedf(p.z, 0.01), snappedf(l.light_energy, 0.01), l.omni_range])
	return out


## The static bodies of the live tiles (the street props' colliders): a probe of the tiles' own colliders leaves them out
## (world_stream.gd ground_at tiles_only).
func body_rids() -> Array[RID]:
	return _bodies.duplicate()


## The bodies of the props the eye sees through (a stall's open frame): a sight line (who the camera sees, P2-299)
## leaves them out; a body, a walker and the ground probe never do.
func sight_skip_rids() -> Array[RID]:
	return _open_bodies.duplicate()


## The kind of the dressing prop a physics hit names (its `rid` and `shape` index), or "" when the hit is not a
## dressing body.
func kind_at(rid: RID, shape: int) -> String:
	var names: Variant = _body_kinds.get(rid)
	if names == null or shape < 0 or shape >= (names as PackedStringArray).size():
		return ""
	return (names as PackedStringArray)[shape]


func info() -> Dictionary:
	var lit := 0
	for l in _pool:
		if l.visible:
			lit += 1
	var drawn := [0, 0, 0, 0]
	var drawn_nodes := 0
	for key: Vector2i in _banded:
		for g: Dictionary in _banded[key].banded:
			for lod in mini((g.mms as Array).size(), 4):
				drawn[lod] += (g.mms[lod] as MultiMesh).visible_instance_count
			for mi: Variant in g.get("mis", []):
				if mi != null and is_instance_valid(mi) and (mi as MultiMeshInstance3D).multimesh != null:
					drawn_nodes += 1
	var shade := near_shadow()
	return {"tiles": live, "props": props, "life": life, "lifeKinds": _life_kinds, "nodes": nodes, "drawnNodes": drawn_nodes, "bodies": bodies, "kinds": kinds.size(), "lights": lit, "bakeHash": bake_hash, "drawnByLod": drawn, "bandPasses": _band_passes,
		"nearCast": shade.cast, "nearNoShadow": shade.none, "nearNoShadowKinds": shade.kinds, "stallsShut": _shut, "stallSpots": vendor_spots().size()}


## Whether a kind's level casts the sun's shadow. Rule lk_prop_near_shadow: the nearest level of every kind casts,
## unless the kind's own SHADOW says its near level never does; a level casts when it begins inside NEAR_SHADOW_M (and
## a cell more: a level is chosen per CELL_M cell, so a prop at the edge of a nearer cell can draw with the next level);
## the far levels never cast. Under the debug rule "big" (set_shadow_rule) only OLD_SHADOW_KINDS' nearest level casts.
func _casts(kind: String, kd: Dictionary, lod: int) -> bool:
	if shadow_rule == "big":
		return lod == 0 and kind in OLD_SHADOW_KINDS
	var ends: Array = kd.lod_m
	var sh: Array = kd.get("shadow", [true])
	var begin := 0.0 if lod == 0 else float(ends[lod - 1]) * LEVEL_SCALE
	return begin < NEAR_SHADOW_M + CELL_M and (sh.is_empty() or bool(sh[0]))


## (debug, P2-301) Draws the props under a shadow rule: "near" (the game's, rule lk_prop_near_shadow) or "big" (the rule
## before P2-160, the owner's note mmwqkzs65: only the big kinds cast), so the golden audit counts both in one session
## (stream('dressing', {shadowRule}), game/debug/stream_probe.gd). Answers near_shadow() under it.
func set_shadow_rule(rule: String) -> Dictionary:
	shadow_rule = "big" if rule == "big" else "near"
	for n: Node in root.get_children():
		if n is MultiMeshInstance3D and n.has_meta("prop_kind") and n.has_meta("prop_lod") and kinds.has(n.get_meta("prop_kind")):
			var c := _casts(str(n.get_meta("prop_kind")), kinds[n.get_meta("prop_kind")], int(n.get_meta("prop_lod")))
			(n as MultiMeshInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if c else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var out := near_shadow()
	out["rule"] = shadow_rule
	return out


## The check of rule lk_prop_near_shadow (P2-302): the props drawn within NEAR_SHADOW_M of the camera, how many by a level
## that casts the sun's shadow and how many by one that does not (0 allowed), with the kinds of the latter.
func near_shadow() -> Dictionary:
	var out := {"cast": 0, "none": 0, "kinds": {}}
	var cam := root.get_viewport().get_camera_3d() if root.is_inside_tree() else null
	if cam == null:
		return out
	var at := cam.global_position
	for key: Vector2i in _banded:
		var part: Dictionary = _banded[key]
		var origin: Vector3 = part.get("origin", Vector3.ZERO)
		for g: Dictionary in part.banded:
			var mis: Array = g.get("mis", [])
			for lod in mini((g.mms as Array).size(), mis.size()):
				var mm := g.mms[lod] as MultiMesh
				var mi: Variant = mis[lod]
				if mm == null or mi == null or not is_instance_valid(mi):
					continue
				var casts := (mi as MultiMeshInstance3D).cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
				for i in mm.visible_instance_count:
					if (origin + mm.get_instance_transform(i).origin).distance_to(at) > NEAR_SHADOW_M:
						continue
					if casts:
						out.cast += 1
					else:
						out.none += 1
						var kk := "%s@lod%d" % [g.kind, lod]
						out.kinds[kk] = int(out.kinds.get(kk, 0)) + 1
	return out

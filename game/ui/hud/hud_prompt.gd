## The interaction prompt's parts (P2-1067, split from hud.gd): the usable things near the character, their names,
## the key glyph of an action and the prompt's verb rows. Static; hud.gd draws with them.
extends RefCounted

const Model := preload("res://ui/hud/hud_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const PlayerMode := preload("res://characters/player_mode.gd")

const INK := Color(0.95, 0.95, 0.92)
## The prompt sits this far above the roof of a vehicle (m), over the side of its nearest door.
const PROMPT_UP_M := 0.2


## The usable things near the character: stopped vehicles (their nearest side door, the reach PlayerMode's F uses)
## and nodes of the group "usable" with usable() -> {name, verbs: [{action, verb}], reach, anchor (Vector3)}.
static func items(tree: SceneTree, player: Node3D) -> Array:
	var out := []
	if player == null:
		return out
	var at := player.global_position
	for v in tree.get_nodes_in_group("vehicles"):
		var n := v as Node3D
		if n == null or not n.is_inside_tree() or not ("speed" in n) or absf(float(n.get("speed"))) > 2.0:
			continue
		if Vector2(n.global_position.x - at.x, n.global_position.z - at.z).length() > Model.DOT_M + 6.0:
			continue
		var best := INF
		var door := n.global_position
		for d in PlayerMode.doors(n).slice(0, 2):
			var p: Vector3 = d[1]
			var dd := Vector2(p.x - at.x, p.z - at.z).length()
			if dd < best:
				best = dd
				door = p
		var half: Vector3 = n.tune.box_half if "tune" in n and n.tune != null else Vector3(0.9, 0.7, 2.2)
		var tid := str(n.tune.id) if "tune" in n and n.tune != null else "vehicle"
		out.append({"id": str(n.name), "name": thing(tid), "dist": snappedf(best, 0.01), "reach": PlayerMode.ENTER_REACH,
			"verbs": [{"action": "enter_exit", "verb": "verb_get_in"}], "anchor": roof_anchor(n.global_position, door, half.y)})
	for u in tree.get_nodes_in_group("usable"):
		if not (u is Node3D) or not u.has_method("usable"):
			continue
		var info: Dictionary = u.usable()
		var a: Vector3 = info.get("anchor", (u as Node3D).global_position)
		out.append({"id": str(u.name), "name": str(info.get("name", u.name)), "reach": float(info.get("reach", Model.PROMPT_M)),
			"dist": snappedf(Vector2(a.x - at.x, a.z - at.z).length(), 0.01), "verbs": info.get("verbs", []), "anchor": a})
	return out


## (P2-1073) The usable things a player in a stopped vehicle may use (a giver's ring): nodes of the group "usable"
## whose usable() has `ride` true, their distance less `ride_slack` (the vehicle's centre stands off the kerb). None
## while the vehicle moves faster than `stop_kmh`.
static func ride_items(tree: SceneTree, player: Node3D, kmh: float, stop_kmh: float) -> Array:
	var out := []
	if player == null or kmh > stop_kmh:
		return out
	var at := player.global_position
	for u in tree.get_nodes_in_group("usable"):
		if not (u is Node3D) or not u.has_method("usable"):
			continue
		var info: Dictionary = u.usable()
		if not bool(info.get("ride", false)):
			continue
		var a: Vector3 = info.get("anchor", (u as Node3D).global_position)
		var d := maxf(0.0, Vector2(a.x - at.x, a.z - at.z).length() - float(info.get("ride_slack", 0.0)))
		out.append({"id": str(u.name), "name": str(info.get("name", u.name)), "reach": float(info.get("reach", Model.PROMPT_M)),
			"dist": snappedf(d, 0.01), "verbs": info.get("verbs", []), "anchor": a})
	return out


## Where a vehicle's prompt sits: over the roof edge on the side of its nearest door (half way from the door point to
## the body's centre), PROMPT_UP_M above the roof. The door point is at the foot of the vehicle, so the roof is
## 2 * half_y above it.
static func roof_anchor(centre: Vector3, door: Vector3, half_y: float) -> Vector3:
	return Vector3(lerpf(door.x, centre.x, 0.5), door.y + half_y * 2.0 + PROMPT_UP_M, lerpf(door.z, centre.z, 0.5))


static func thing(tune_id: String) -> String:
	var key := "thing_" + tune_id
	var w := Words.word(key)
	if w == key:
		for part in ["auto", "car"]:
			if part in tune_id:
				return Words.word("thing_" + part)
		return Words.word("thing_vehicle")
	return w


## The key name of an action's first key ("F"), or the action name.
static func glyph(action: String) -> String:
	if not InputMap.has_action(action):
		return action
	for e in InputMap.action_get_events(action):
		if e is InputEventKey:
			var kc: int = (e as InputEventKey).keycode
			if kc == 0:
				kc = (e as InputEventKey).physical_keycode
			return OS.get_keycode_string(kc)
	return action


## One row per verb: the key glyph in a light square, then the verb; the second verb dimmed.
static func fill_rows(prompt_rows: VBoxContainer, verbs: Array, k: float) -> void:
	var rows := prompt_rows.get_children()
	while rows.size() < verbs.size():
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", int(8 * k))
		var key := PanelContainer.new()
		var st := StyleBoxFlat.new()
		st.bg_color = Color(0.93, 0.93, 0.9)
		st.set_corner_radius_all(5)
		key.add_theme_stylebox_override("panel", st)
		var kl := label(key, Color(0.08, 0.08, 0.09), HORIZONTAL_ALIGNMENT_CENTER)
		kl.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0))
		row.add_child(key)
		label(row, INK)
		prompt_rows.add_child(row)
		rows.append(row)
	for i in rows.size():
		var row := rows[i] as HBoxContainer
		row.visible = i < verbs.size()
		if not row.visible:
			continue
		var key := row.get_child(0) as PanelContainer
		var st := key.get_theme_stylebox("panel") as StyleBoxFlat
		st.content_margin_left = 7 * k
		st.content_margin_right = 7 * k
		st.content_margin_top = 1 * k
		st.content_margin_bottom = 1 * k
		var kl := key.get_child(0) as Label
		var vl := row.get_child(1) as Label
		kl.add_theme_font_size_override("font_size", int(round(20 * k)))
		vl.add_theme_font_size_override("font_size", int(round(22 * k)))
		kl.text = glyph(str(verbs[i].action))
		vl.text = Words.word(str(verbs[i].verb))
		row.modulate.a = 1.0 if i == 0 else 0.6


static func label(parent: Control, colour: Color, align := HORIZONTAL_ALIGNMENT_LEFT) -> Label:
	var l := Label.new()
	l.add_theme_color_override("font_color", colour)
	l.horizontal_alignment = align
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(l)
	return l

## The interaction prompt's parts (P2-1067, split from hud.gd): the usable things near the character, their names,
## the key glyph of an action and the prompt's verb rows. Static; hud.gd draws with them.
## P2-1118 (owner direction 2026-12-10, caption_and_prompt.png "OPEN FOR LUCIA"): the world prompt like GTA VI. It sits
## in the world beside its target (a person: beside the chest, never over the head; a vehicle: at its nearest door), a
## white ring with the button glyph inside (hud_style.gd icons key_ring and pad_*; the key from the InputMap, so a
## remap shows the next frame; a pad button when a pad is in use), then the action in white condensed bold capitals
## (hud_style.gd "prompt") from the ui.csv prompt_* rows, verb plus who ("TALK TO CHACHA", "GET IN AUTO"), soft shadow,
## no panel, at most 2 verbs, the second under the first. Pure parts tested in game/tests/test_hud_prompt.gd.
extends RefCounted

const Model := preload("res://ui/hud/hud_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const Style := preload("res://ui/hud/hud_style.gd")
const Ring := preload("res://ui/hud/prompt_ring.gd")
const PlayerMode := preload("res://characters/player_mode.gd")

const INK := Color(0.95, 0.95, 0.92)
## The usable dot sits this far above the roof of a vehicle (m), over the side of its nearest door.
const PROMPT_UP_M := 0.2
## The ring and its gap to the words at 1080p (px; the reference ring is about 1.7 times the words' cap height).
const RING_PX := 34.0
const RING_GAP_PX := 9.0
## The words at 1080p (reader round 2026-12-10: cap height 18 to 20 px at the play camera, so larger than the kit's
## 18 px "prompt" style): Oswald at its heaviest weight, a 1 px white outline for the reference's heavy bold, letter
## spacing, and a stronger soft dark shadow than the kit's (it must hold on a pale yellow roof by day). The key letter
## inside the ring is KEY_SHARE of the ring.
const WORDS_PX := 25.0
const WORDS_WEIGHT := 700
const WORDS_BOLD_PX := 1.0
const WORDS_SPACING_PX := 1.0
const KEY_SHARE := 0.6
## [grow px, alpha, offset down px] at 1080p: a tight dark edge (2 px, 65 percent) over a soft spread (6 and 12 px):
## about 85 percent black at the glyph edge, fading over 12 px.
const WORDS_SHADOW := [[12.0, 0.26, 2.0], [6.0, 0.40, 1.0], [2.0, 0.65, 0.0]]
## hud('demo', {promptVerbs}) (display only): verb rows shown on the current prompt in place of its own, so a sheet can
## show the two verb stack; [] clears.
static var demo_verbs: Array = []
## The gap between the target's side and the ring (px at 1080p), and between two verb rows.
const SIDE_GAP_PX := 6.0
const ROW_GAP_PX := 6.0
## A person's prompt: the chest at this share of the body height, the head box from HEAD_FROM of the height to
## HEAD_TOP_M over it and HEAD_HALF_M to each side, the ring beside the body (BODY_HALF_M from the centre line).
const CHEST := 0.72
const HEAD_FROM := 0.83
const HEAD_TOP_M := 0.08
const HEAD_HALF_M := 0.16
const BODY_HALF_M := 0.3
## The on-foot player's height for the box the prompt keeps off (m).
const PLAYER_H_M := 1.75
## A vehicle's prompt: on its side at the nearest door (DOOR_IN of the way from the door point, which stands out from
## the body, to the centre line), DOOR_UP of the body height up.
const DOOR_IN := 0.4
const DOOR_UP := 0.55
## The pad ring of a joypad button index (SDL layout: south, east, west, north).
const PAD_RINGS := {0: "pad_south", 1: "pad_east", 2: "pad_west", 3: "pad_north"}
## The ui.csv prompt row of a verb row (verb plus who; %s takes the name).
const VERB_PROMPTS := {"verb_talk": "prompt_talk_to", "verb_get_in": "prompt_get_in", "verb_get_out": "prompt_get_out",
	"verb_pick_up": "prompt_pick_up", "verb_open": "prompt_open"}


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
			"verbs": [{"action": "enter_exit", "verb": "verb_get_in"}], "anchor": roof_anchor(n.global_position, door, half.y),
			"target": door_target(n.global_position, door, half.y), "kind": "vehicle"})
	for u in tree.get_nodes_in_group("usable"):
		if not (u is Node3D) or not u.has_method("usable"):
			continue
		var info: Dictionary = u.usable()
		var a: Vector3 = info.get("anchor", (u as Node3D).global_position)
		out.append(_usable_item(u, info, a, snappedf(Vector2(a.x - at.x, a.z - at.z).length(), 0.01)))
	return out


## One usable node's item: its anchor (the dot), its prompt target (a person's chest; else the anchor), busy (a person
## talking to the player: no dot, closes R-085).
static func _usable_item(u: Node, info: Dictionary, a: Vector3, dist: float) -> Dictionary:
	var it := {"id": str(u.name), "name": str(info.get("name", u.name)), "reach": float(info.get("reach", Model.PROMPT_M)),
		"dist": dist, "verbs": info.get("verbs", []), "anchor": a, "target": a, "kind": str(info.get("kind", "thing")),
		"busy": bool(info.get("busy", false))}
	if info.get("feet") is Vector3 and float(info.get("height", 0.0)) > 0.0:
		var feet: Vector3 = info.feet
		var hgt := float(info.height)
		it["target"] = feet + Vector3(0.0, hgt * CHEST, 0.0)
		it["feet"] = feet
		it["height"] = hgt
	return it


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
		out.append(_usable_item(u, info, a, snappedf(d, 0.01)))
	return out


## The usable dots: the items that are not busy (a person talking to the player shows none, closes R-085). Pure.
static func dot_items(dots: Array) -> Array:
	return dots.filter(func(i: Dictionary) -> bool: return not bool(i.get("busy", false)))


## A vehicle's prompt target: on its side at the nearest door (DOOR_IN of the way from the door point to the centre),
## DOOR_UP of the body height up. Pure.
static func door_target(centre: Vector3, door: Vector3, half_y: float) -> Vector3:
	return Vector3(lerpf(door.x, centre.x, DOOR_IN), door.y + half_y * 2.0 * DOOR_UP, lerpf(door.z, centre.z, DOOR_IN))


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
			var ek := e as InputEventKey
			var kc: int = ek.keycode
			if kc == 0:
				kc = ek.physical_keycode
			return OS.get_keycode_string(kc)
	return action


## The ring of an action: {ring: icon id, key: the letter drawn in it ("" for a pad ring), pad: bool}. With `pad` the
## action's first joypad button's ring (PAD_RINGS), else (or when it has none) the key ring with its key.
static func ring_of(action: String, pad: bool) -> Dictionary:
	if pad and InputMap.has_action(action):
		for e in InputMap.action_get_events(action):
			if e is InputEventJoypadButton and PAD_RINGS.has(int((e as InputEventJoypadButton).button_index)):
				return {"ring": PAD_RINGS[int((e as InputEventJoypadButton).button_index)], "key": "", "pad": true}
	return {"ring": "key_ring", "key": glyph(action), "pad": false}


## The words of one verb row: its ui.csv prompt_* row (a row's own "prompt" key, else VERB_PROMPTS) with the name filled
## in, verb plus who ("Talk to Chacha"); the verb word alone when there is no prompt row. Sentence case: the label sets
## the capitals.
static func words(verb: Dictionary, name: String) -> String:
	var key := str(verb.get("prompt", VERB_PROMPTS.get(str(verb.get("verb", "")), "")))
	if key != "":
		var row := Words.word(key)
		if row != key:
			if row.contains("%s"):
				return (row % name).strip_edges() if name != "" else row.replace("%s", "").strip_edges()
			return row
	return Words.word(str(verb.get("verb", "")))


## Where the prompt goes (screen px): the first ring's centre `side_px` beside the target point on the right (the words
## running away from the target), or mirrored on the left (the words ending `side_px` before it) when the right runs
## past the safe edge or covers `avoid` (the player's body on screen) more than the left does; clamped into the safe
## area. `size` is the prompt's size, `ring` the ring's diameter. Answers {pos (top left), side}. Pure.
static func place(target: Vector2, side_px: float, size: Vector2, ring: float, screen: Vector2, margin: Vector2,
		avoid := Rect2()) -> Dictionary:
	var y := target.y - ring * 0.5
	var right := _clamped(Vector2(target.x + side_px, y), size, screen, margin)
	var left := _clamped(Vector2(target.x - side_px - size.x, y), size, screen, margin)
	var r_cost := overlap_px(Rect2(right, size), avoid) + (1e9 if target.x + side_px + size.x > screen.x - margin.x else 0.0)
	var l_cost := overlap_px(Rect2(left, size), avoid) + (1e9 if target.x - side_px - size.x < margin.x else 0.0)
	if l_cost < r_cost:
		return {"pos": left, "side": "left"}
	return {"pos": right, "side": "right"}


static func _clamped(pos: Vector2, size: Vector2, screen: Vector2, margin: Vector2) -> Vector2:
	return Vector2(clampf(pos.x, margin.x, maxf(margin.x, screen.x - margin.x - size.x)),
		clampf(pos.y, margin.y, maxf(margin.y, screen.y - margin.y - size.y)))


## Where the prompt of item `p` stands this frame: `at` is its target on screen. A person's ring sits BODY_HALF_M (on
## screen) plus SIDE_GAP_PX beside the chest; a thing's ring is centred on its target. It keeps off the player's body
## (`player`, the on-foot character; HUD off the player). Answers {pos, side, target, head (a person's head box on
## screen, else null), player (the player's box)}.
static func stand(cam: Camera3D, p: Dictionary, at: Vector2, size: Vector2, k: float, screen: Vector2, margin: Vector2,
		player: Node3D = null) -> Dictionary:
	var person := p.has("feet")
	var side_px := side_px_of(cam, p.get("target", p.anchor), BODY_HALF_M) + SIDE_GAP_PX * k if person else -RING_PX * k * 0.5
	var avoid := body_box(cam, player.global_position, PLAYER_H_M, BODY_HALF_M) if player != null else Rect2()
	var pl := place(at, side_px, size, RING_PX * k, screen, margin, avoid)
	return {"pos": pl.pos, "side": pl.side, "target": at, "head": head_box(cam, p) if person else null, "player": avoid}


## How far a point `m` metres to the camera's right of a world point lands from it on screen (px).
static func side_px_of(cam: Camera3D, at: Vector3, m: float) -> float:
	var right := cam.global_transform.basis.x
	return cam.unproject_position(at).distance_to(cam.unproject_position(at + right * m))


## A person's head box on screen: from HEAD_FROM of the height to HEAD_TOP_M over the head, HEAD_HALF_M each side of
## the centre line.
static func head_box(cam: Camera3D, p: Dictionary) -> Rect2:
	var feet: Vector3 = p.feet
	var hgt := float(p.height)
	return _box(cam, feet + Vector3(0.0, hgt * HEAD_FROM, 0.0), feet + Vector3(0.0, hgt + HEAD_TOP_M, 0.0), HEAD_HALF_M)


## A standing body's box on screen: feet to `height`, `half` metres each side of the centre line.
static func body_box(cam: Camera3D, feet: Vector3, height: float, half: float) -> Rect2:
	return _box(cam, feet, feet + Vector3(0.0, height, 0.0), half)


static func _box(cam: Camera3D, lo: Vector3, hi: Vector3, half: float) -> Rect2:
	var right := cam.global_transform.basis.x * half
	var r := Rect2(cam.unproject_position(lo), Vector2.ZERO)
	for q: Vector3 in [lo - right, lo + right, hi - right, hi + right]:
		r = r.expand(cam.unproject_position(q))
	return r


## A prompt at `pos` of `size` moved the least way off the HUD groups drawn round it (`blocks`, screen rects: the
## minimap, the speed, the corner stacks), P2-1125: the HUD never draws over itself. Each block the prompt covers gives
## four places just past its edges (`gap` px clear); the nearest one inside the safe area that covers no block wins;
## when none is clear, the one that covers the least. Answers pos unchanged when it covers no block. Pure.
static func keep_out(pos: Vector2, size: Vector2, blocks: Array, screen: Vector2, margin: Vector2, gap := 8.0) -> Vector2:
	var hit := _cover(Rect2(pos, size), blocks)
	if hit <= 0.0:
		return pos
	var best := pos
	var best_cost := INF
	for b: Rect2 in blocks:
		if not Rect2(pos, size).intersects(b):
			continue
		for c: Vector2 in [Vector2(pos.x, b.position.y - gap - size.y), Vector2(b.end.x + gap, pos.y),
				Vector2(b.position.x - gap - size.x, pos.y), Vector2(pos.x, b.end.y + gap)]:
			var q := _clamped(c, size, screen, margin)
			var cost := _cover(Rect2(q, size), blocks) * 1e6 + q.distance_to(pos)
			if cost < best_cost:
				best_cost = cost
				best = q
	return best


static func _cover(r: Rect2, blocks: Array) -> float:
	var n := 0.0
	for b: Rect2 in blocks:
		n += overlap_px(r, b)
	return n


## The overlap of two rects in px squared (0 when apart). Pure.
static func overlap_px(a: Rect2, b: Rect2) -> float:
	var i := a.intersection(b)
	return i.get_area() if a.intersects(b) else 0.0


## The distance in px from a point to a rect (0 inside). Pure.
static func gap_px(p: Vector2, r: Rect2) -> float:
	var c := Vector2(clampf(p.x, r.position.x, r.end.x), clampf(p.y, r.position.y, r.end.y))
	return p.distance_to(c)


## The words' LabelSettings at scale k and px (WORDS_*): Oswald at its heaviest weight with letter spacing, a thin white
## outline for weight, the stacked soft dark shadow, no panel.
static func words_settings(k: float, px: float) -> LabelSettings:
	var ls := LabelSettings.new()
	var base := Style.font("prompt", WORDS_WEIGHT)
	if base != null:
		var v := FontVariation.new()
		v.base_font = base
		v.spacing_glyph = int(round(WORDS_SPACING_PX * k))
		ls.font = v
	ls.font_size = int(round(px * k))
	ls.font_color = Color(1, 1, 1, 1)
	ls.outline_size = maxi(1, int(round(WORDS_BOLD_PX * k)))
	ls.outline_color = Color(1, 1, 1, 1)
	for layer: Array in WORDS_SHADOW:
		ls.add_stacked_shadow()
		var i := ls.stacked_shadow_count - 1
		ls.set_stacked_shadow_outline_size(i, maxi(1, int(round(float(layer[0]) * k))))
		ls.set_stacked_shadow_color(i, Color(0, 0, 0, float(layer[1])))
		ls.set_stacked_shadow_offset(i, Vector2(0.0, round(float(layer[2]) * k)))
	return ls


## The prompt item with the demo verb rows in place of its own (hud('demo', {promptVerbs})), else as it is.
static func with_demo(usables: Dictionary) -> Dictionary:
	if demo_verbs.is_empty() or (usables.prompt as Dictionary).is_empty():
		return usables
	var p: Dictionary = (usables.prompt as Dictionary).duplicate()
	p["verbs"] = demo_verbs.slice(0, Model.MAX_VERBS)
	return {"dots": usables.dots, "prompt": p}


## One row per verb (at most Model.MAX_VERBS, the second under the first): the ring glyph (prompt_ring.gd: a key letter
## inside a key ring, or a pad ring), then the words (WORDS_*: white heavy condensed capitals, a strong soft shadow, no
## panel). The glyph is read from the InputMap every call, so a remap shows the next frame.
static func fill_rows(prompt_rows: VBoxContainer, verbs: Array, name: String, k: float, pad := false) -> void:
	var rows := prompt_rows.get_children()
	prompt_rows.add_theme_constant_override("separation", int(round(ROW_GAP_PX * k)))
	while rows.size() < mini(verbs.size(), Model.MAX_VERBS):
		var row := HBoxContainer.new()
		row.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var ring := Ring.new()
		ring.name = "Ring"
		var kl := Label.new()
		kl.name = "Key"
		kl.mouse_filter = Control.MOUSE_FILTER_IGNORE
		kl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		kl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		ring.add_child(kl)
		row.add_child(ring)
		var vl := Label.new()
		vl.name = "Words"
		vl.mouse_filter = Control.MOUSE_FILTER_IGNORE
		vl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		vl.uppercase = true
		row.add_child(vl)
		prompt_rows.add_child(row)
		rows.append(row)
	for i in rows.size():
		var row := rows[i] as HBoxContainer
		row.visible = i < verbs.size() and i < Model.MAX_VERBS
		if not row.visible:
			continue
		row.add_theme_constant_override("separation", int(round(RING_GAP_PX * k)))
		var ring := row.get_child(0) as Control
		var kl := ring.get_child(0) as Label
		var vl := row.get_child(1) as Label
		var r := ring_of(str(verbs[i].get("action", "")), pad)
		ring.set("ring", str(r.ring))
		ring.set_meta("ring", str(r.ring))
		var d: float = round(RING_PX * k)
		ring.custom_minimum_size = Vector2(d, d)
		ring.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		var key := str(r.key)
		# a long key name ("Space") gets a smaller letter so it stays inside the ring
		var kpx := RING_PX * KEY_SHARE if key.length() <= 2 else 15.0
		if kl.get_meta("style", "") != "%s@%s" % [k, kpx]:
			kl.label_settings = words_settings(k, kpx)
			vl.label_settings = words_settings(k, WORDS_PX)
			kl.set_meta("style", "%s@%s" % [k, kpx])
		kl.text = key
		kl.visible = key != ""
		kl.position = Vector2.ZERO
		kl.size = Vector2(d, d)
		vl.text = words(verbs[i], name)
		vl.custom_minimum_size = Vector2(0, d)
		row.modulate.a = 1.0 if i == 0 else 0.85


static func label(parent: Control, colour: Color, align := HORIZONTAL_ALIGNMENT_LEFT) -> Label:
	var l := Label.new()
	l.add_theme_color_override("font_color", colour)
	l.horizontal_alignment = align
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(l)
	return l

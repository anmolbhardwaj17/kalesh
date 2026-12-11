## The debug hook mission (P2-1065; docs/GAME_HOOKS.md "Mission"): acts as a player could, never writes a position or
## a flag. Child of DebugServer (made by its _probe).
##   mission('start', id)   starts game/data/missions/<id>.json (a player taking the mission from its giver)
##   mission('state')       the Missions autoload's info() (the same as state().mission)
##   mission('retry' | 'restart' | 'skip' | 'quit')   the fail card's and the pause panel's choices
##   mission('frame', n)    the framing read (P2-1149, mission_frame.gd): the screen boxes of the player's vehicle, every
##                          actor in the frame, the nearest n (default 2) ribbon chevrons and the marker, which bodies
##                          cover each, and the HUD's world pin; read only
## The HUD's string commands (P2-1067; hud(true|false) stays in debug_server.gd):
##   hud('info')            every element of the grey HUD (game/ui/hud/hud.gd info())
##   hud('demo', opts)      feeds the HUD as mission events and a balance change would, display only
##   hud('minimap', opts)   the minimap element; opts {visibility: dynamic|on|off} sets the setting as the settings
##                          menu will (P2-1068)
##   hud('map')             the map screen (game/ui/map_screen/map_screen.gd info(), P2-1070); with opts it first
##                          sends real mouse events through Input.parse_input_event, as a player's mouse would:
##                          {click: [x, y]} (move there, press, release), {wheel: [x, y, steps]} (+ zooms in),
##                          {drag: [[x0, y0], [x1, y1]]} (press, move in 6 steps, release); the map acts next frame;
##                          P2-1102: {rclick: [x, y]} (a right click: names a marker there), {type: "text"} (real key
##                          presses with their characters, as a keyboard types them: the marker's name field)
##   hud('hints', opts)     the control hint stack (game/ui/hud/hud_hints.gd info(), P2-1100); opts set the prompt
##                          settings as the settings menu will: {bottomRight: off|dynamic|on, vehicle: off|dynamic|on,
##                          inWorld: off|on, visibility: 1..10}; resetPeak true starts the most-lines count again
##   hud('compass', opts)   the compass strip (game/ui/hud/compass.gd info(), P2-1101); opts {visibility: dynamic|on|
##                          off} sets the setting as the settings menu will; the minimise layout is the H key
##                          (hud_minimise, a real key) and reads back in hud('info').layout
##   hud('subs')            the subtitle on screen (game/ui/hud/subtitles.gd info()) plus {lines: Lines.info()} (P2-1071)
##   hud('say', opts)       plays lines as a giver or a passer-by would (display and events only, no flag write):
##                          {set, id | ids, prio: bark | talk (default) | mission}; a missing id shows its key
##   hud('givers')          the mission givers (game/missions/givers.gd info(), P2-1073): lead, offers, markers, the
##                          givers in the scene, the ring the player is in, the talk, the phone queue and its card,
##                          the minimap's giver markers; read only (E and Y are real keys through input/fly('key'))
##   hud('wanted', opts)    the wanted stars and chips (game/ui/hud/hud_wanted.gd info(), P2-1122); opts {reduced: bool}
##                          sets the reduced motion setting as the settings would (fades, the soft pulse)
##   hud('weapon')          the ammo and weapon card (game/ui/hud/hud_weapon.gd info(), P2-1123); read only (the demo's
##                          {weapon} makes the combat system's call)
##   hud('style', opts)     the HUD look kit (game/ui/hud/hud_style.gd info() at the game hour, P2-1116): fonts, icons,
##                          the panel tint; opts {sheet: true | false} shows or removes the kit sheet (every text style
##                          and icon in its HUD place over the street, game/debug/hud_style_sheet.gd), display only
extends Node

const HudStyle := preload("res://ui/hud/hud_style.gd")
const HudStyleSheet := preload("res://debug/hud_style_sheet.gd")
const Info := preload("res://ui/hud/hud_info.gd")
const HudSettings := preload("res://ui/hud/hud_settings.gd")
const MissionFrame := preload("res://debug/mission_frame.gd")


func hook(method: String, a: Array) -> Dictionary:
	if method == "hud":
		return _hud(a)
	var runner := get_node_or_null("/root/Missions")
	if runner == null:
		return {"ok": false, "error": "mission: the Missions autoload is missing"}
	var cmd := str(a[0]) if a.size() > 0 else "state"
	match cmd:
		"state":
			return {"ok": true, "result": runner.info()}
		"start":
			if a.size() < 2 or not (a[1] is String):
				return {"ok": false, "error": "mission('start', id): id must be a mission id such as CRS0"}
			var r: Dictionary = runner.start(a[1])
			if not r.ok:
				return {"ok": false, "error": "%s %s" % [r.error, r.get("errors", "")]}
			return {"ok": true, "result": r.mission}
		"frame":
			return {"ok": true, "result": MissionFrame.report(get_tree(), int(a[1]) if a.size() > 1 and (a[1] is int or a[1] is float) else 2)}
		"retry", "restart", "skip", "quit":
			var done: bool = runner.call(cmd)
			if not done:
				return {"ok": false, "error": "mission('%s'): not possible now (%s)" % [cmd, runner.info()]}
			return {"ok": true, "result": runner.info()}
	return {"ok": false, "error": "mission(cmd): cmd is start, state, frame, retry, restart, skip or quit (got '%s')" % cmd}


func _hud(a: Array) -> Dictionary:
	var hud := get_node_or_null("/root/Hud")
	if hud == null:
		return {"ok": false, "error": "hud: the Hud autoload is missing"}
	var cmd := str(a[0]) if a.size() > 0 else "info"
	match cmd:
		"info":
			return {"ok": true, "result": hud.info()}
		"layout":
			return {"ok": true, "result": Info.layout(hud)}
		"demo":
			var opts: Variant = a[1] if a.size() > 1 else {}
			if not (opts is Dictionary):
				return {"ok": false, "error": "hud('demo', opts): opts must be an object {title, goal, clear, timer, money, health, healthS}"}
			return {"ok": true, "result": hud.demo(opts)}
		"minimap":
			var mo: Variant = a[1] if a.size() > 1 else {}
			if mo is Dictionary and (mo as Dictionary).has("visibility") and not hud.minimap.model.set_visibility(str(mo.visibility)):
				return {"ok": false, "error": "hud('minimap', {visibility}): dynamic, on or off (got %s)" % mo.visibility}
			if mo is Dictionary and (mo as Dictionary).has("probe"):
				_minimap_probe(hud.minimap, bool(mo.probe))
			var mr: Dictionary = hud.info().elements.minimap
			mr["probe"] = _probe_rect()
			return {"ok": true, "result": mr}
		"compass":
			var co: Variant = a[1] if a.size() > 1 else {}
			if co is Dictionary and (co as Dictionary).has("visibility") and not hud.compass.model.set_visibility(str(co.visibility)):
				return {"ok": false, "error": "hud('compass', {visibility}): dynamic, on or off (got %s)" % co.visibility}
			return {"ok": true, "result": hud.compass.info()}
		"map":
			var ms := get_node_or_null("/root/MapScreen")
			if ms == null:
				return {"ok": false, "error": "hud('map'): the MapScreen autoload is missing"}
			var o: Variant = a[1] if a.size() > 1 else {}
			if not (o is Dictionary):
				return {"ok": false, "error": "hud('map', opts): opts must be an object {click, rclick, wheel, drag, type}"}
			var err := _mouse(o)
			if err != "":
				return {"ok": false, "error": err}
			return {"ok": true, "result": ms.info()}
		"hints":
			var ho: Variant = a[1] if a.size() > 1 else {}
			if not (ho is Dictionary):
				return {"ok": false, "error": "hud('hints', opts): opts must be an object {bottomRight, vehicle, inWorld, visibility}"}
			var err := _hint_settings(hud.hints.model, ho)
			if err != "":
				return {"ok": false, "error": err}
			if bool(ho.get("resetPeak", false)):
				hud.hints.peak = 0
			return {"ok": true, "result": hud.hints.info()}
		"subs":
			return _subs()
		"say":
			var so: Variant = a[1] if a.size() > 1 else {}
			var lines := get_node_or_null("/root/Lines")
			if lines == null:
				return {"ok": false, "error": "hud('say'): the Lines autoload is missing"}
			if not (so is Dictionary) or not (so.get("set") is String) or not (so.get("ids") is Array or so.get("id") is String):
				return {"ok": false, "error": "hud('say', opts): opts must be {set, id | ids, prio: bark | talk | mission}"}
			var prio := str(so.get("prio", "talk"))
			if not lines.Model.PRIO_NAMES.has(prio):
				return {"ok": false, "error": "hud('say', {prio}): bark, talk or mission (got %s)" % prio}
			var ids: Array = so.ids if so.get("ids") is Array else [so.id]
			var n: int = lines.say(str(so.set), ids, int(lines.Model.PRIO_NAMES[prio]))
			var r := _subs()
			r.result["played"] = n
			return r
		"givers":
			var gv := get_node_or_null("/root/Givers")
			if gv == null:
				return {"ok": false, "error": "hud('givers'): the Givers autoload is missing"}
			return {"ok": true, "result": gv.info()}
		"style":
			return _style(a[1] if a.size() > 1 else {})
		"wanted":
			var wo: Variant = a[1] if a.size() > 1 else {}
			if wo is Dictionary and (wo as Dictionary).has("reduced"):
				hud.motion.reduced = bool(wo.reduced)
			return {"ok": true, "result": hud.wanted.info()}
		"weapon":
			return {"ok": true, "result": hud.weapon.info(hud.motion.info().get("weapon", {}))}
		"settings":
			# P2-1148, read only: the HUD page's choices, what the HUD runs with, the last write to the profile
			return {"ok": true, "result": {"settings": hud.settings.info(), "applied": HudSettings.applied(hud),
				"loaded": hud.settings_loaded, "write": hud.settings_write, "layout": hud.motion.layout, "motion": hud.motion.info()}}
	return {"ok": false, "error": "hud(cmd): cmd is info, layout, demo, minimap, compass, hints, map, subs, say, givers, style, wanted, weapon or settings, or hud(true|false) (got '%s')" % cmd}


## hud('minimap', {probe}) (P2-1119): a bright white card drawn on a canvas layer under the HUD behind the left half
## of the minimap (display only; nothing in the game reads it), so a check can see the world through the frosted glass.
## Answers the card's screen rect, or null when off.
func _minimap_probe(minimap: Control, on: bool) -> void:
	var layer := get_node_or_null("/root/MinimapProbe") as CanvasLayer
	if not on:
		if layer != null:
			layer.queue_free()
		return
	if layer == null:
		layer = CanvasLayer.new()
		layer.name = "MinimapProbe"
		layer.layer = 79
		var card := ColorRect.new()
		card.name = "Card"
		card.color = Color(1, 1, 1)
		card.mouse_filter = Control.MOUSE_FILTER_IGNORE
		layer.add_child(card)
		get_tree().root.add_child(layer)
	var r: Rect2 = minimap.get_global_rect()
	var c := layer.get_node("Card") as ColorRect
	c.position = r.position + Vector2(r.size.x * 0.06, r.size.y * 0.12)
	c.size = Vector2(r.size.x * 0.38, r.size.y * 0.4)


func _probe_rect() -> Variant:
	var layer := get_node_or_null("/root/MinimapProbe") as CanvasLayer
	if layer == null or layer.is_queued_for_deletion():
		return null
	var c := layer.get_node("Card") as ColorRect
	return [c.position.x, c.position.y, c.size.x, c.size.y]


## hud('style', opts): the look kit at the game hour; {sheet: true | false} adds or removes the kit sheet.
func _style(o: Variant) -> Dictionary:
	if not (o is Dictionary):
		return {"ok": false, "error": "hud('style', opts): opts must be an object {sheet}"}
	var sheet := get_node_or_null("/root/HudStyleSheet")
	if (o as Dictionary).has("sheet"):
		if bool(o.sheet) and sheet == null:
			sheet = HudStyleSheet.new()
			sheet.name = "HudStyleSheet"
			get_tree().root.add_child(sheet)
		elif not bool(o.sheet) and sheet != null:
			sheet.queue_free()
			sheet = null
	var day := get_node_or_null("/root/DayClock")
	var hour: float = float(day.hour) if day != null else 15.0
	var r: Dictionary = HudStyle.info(hour)
	r["sheet"] = sheet.info() if sheet != null and not sheet.is_queued_for_deletion() else {"on": false}
	return {"ok": true, "result": r}


## Sets the prompt settings of hud('hints', opts) on the hint model; answers an error ("" when all were good).
func _hint_settings(m: RefCounted, o: Dictionary) -> String:
	if o.has("bottomRight") and not m.set_bottom_right(str(o.bottomRight)):
		return "hud('hints', {bottomRight}): off, dynamic or on (got %s)" % o.bottomRight
	if o.has("vehicle") and not m.set_vehicle(str(o.vehicle)):
		return "hud('hints', {vehicle}): off, dynamic or on (got %s)" % o.vehicle
	if o.has("inWorld") and not m.set_in_world(str(o.inWorld)):
		return "hud('hints', {inWorld}): off or on (got %s)" % o.inWorld
	if o.has("visibility") and not ((o.visibility is float or o.visibility is int) and m.set_visibility(int(o.visibility))):
		return "hud('hints', {visibility}): a whole number 1 to 10 (got %s)" % o.visibility
	return ""


## The subtitle on screen and the line player (P2-1071): Subtitles.info() plus {lines: Lines.info()}.
func _subs() -> Dictionary:
	var subs := get_node_or_null("/root/Subtitles")
	var lines := get_node_or_null("/root/Lines")
	if subs == null or lines == null:
		return {"ok": false, "error": "hud('subs'): the Subtitles or Lines autoload is missing"}
	var out: Dictionary = subs.info()
	out["lines"] = lines.info()
	return {"ok": true, "result": out}


## Real mouse events (P2-1070): the same path a player's mouse takes (the viewport's GUI input).
func _mouse(o: Dictionary) -> String:
	if o.has("click"):
		var c: Variant = _pt(o.click)
		if c == null:
			return "hud('map', {click: [x, y]}): two numbers"
		_motion(c, c)
		_button(c, MOUSE_BUTTON_LEFT, true)
		_button(c, MOUSE_BUTTON_LEFT, false)
	if o.has("rclick"):
		var r: Variant = _pt(o.rclick)
		if r == null:
			return "hud('map', {rclick: [x, y]}): two numbers"
		_motion(r, r)
		_button(r, MOUSE_BUTTON_RIGHT, true)
		_button(r, MOUSE_BUTTON_RIGHT, false)
	if o.has("type"):
		var text := str(o.type)
		if text.length() > 40:
			return "hud('map', {type}): 40 characters at most"
		for i in text.length():
			var c := text.unicode_at(i)
			for down: bool in [true, false]:
				var e := InputEventKey.new()
				e.unicode = c
				e.keycode = OS.find_keycode_from_string(text[i].to_upper()) if c != 32 else KEY_SPACE
				e.physical_keycode = e.keycode
				e.pressed = down
				Input.parse_input_event(e)
	if o.has("wheel"):
		var w: Variant = o.wheel
		var p: Variant = _pt(w)
		if p == null or (w as Array).size() < 3:
			return "hud('map', {wheel: [x, y, steps]}): three numbers"
		var n := int(w[2])
		_motion(p, p)
		for i in absi(n):
			var b := MOUSE_BUTTON_WHEEL_UP if n > 0 else MOUSE_BUTTON_WHEEL_DOWN
			_button(p, b, true)
			_button(p, b, false)
	if o.has("drag"):
		var d: Variant = o.drag
		var a0: Variant = _pt(d[0]) if d is Array and (d as Array).size() == 2 else null
		var a1: Variant = _pt(d[1]) if a0 != null else null
		if a0 == null or a1 == null:
			return "hud('map', {drag: [[x0, y0], [x1, y1]]}): two points"
		_motion(a0, a0)
		_button(a0, MOUSE_BUTTON_LEFT, true)
		var prev: Vector2 = a0
		for i in range(1, 7):
			var q: Vector2 = (a0 as Vector2).lerp(a1, i / 6.0)
			_motion(q, prev, MOUSE_BUTTON_MASK_LEFT)
			prev = q
		_button(a1, MOUSE_BUTTON_LEFT, false)
	return ""


static func _pt(v: Variant) -> Variant:
	if v is Array and (v as Array).size() >= 2 and (v[0] is float or v[0] is int) and (v[1] is float or v[1] is int):
		return Vector2(float(v[0]), float(v[1]))
	return null


static func _motion(at: Vector2, from: Vector2, mask := 0) -> void:
	var m := InputEventMouseMotion.new()
	m.position = at
	m.global_position = at
	m.relative = at - from
	m.button_mask = mask
	Input.parse_input_event(m)


static func _button(at: Vector2, index: MouseButton, down: bool) -> void:
	var b := InputEventMouseButton.new()
	b.position = at
	b.global_position = at
	b.button_index = index
	b.pressed = down
	b.button_mask = MOUSE_BUTTON_MASK_LEFT if down and index == MOUSE_BUTTON_LEFT else 0
	Input.parse_input_event(b)

## The fly mode hook of the debug server (P2-183, docs/GAME_HOOKS.md "fly"): drives fly mode the way a player does,
## with real key, cursor and click events through Input.parse_input_event (the same path as the keyboard and the
## trackpad), and reads it back. It never moves the camera itself.
##   fly('info')                          state().fly
##   fly('key', {key, down?})             a key: "F8", "T", "M", "Q", "E", "W", "A", "S", "D", "Shift", "Ctrl", "Up",
##                                        "Down", "Left", "Right", "Enter", "Escape", "0" to "9", and the grey test's
##                                        "B" (buildings) and "N" (map key), P2-200, and "L" (next time of day), "P"
##                                        (pause menu) and "F" (get in or out), P2-319, and "C" (the vehicle camera
##                                        cycle) and "V" (look back), P2-543, and the mission cards' "R" (restart),
##                                        "K" (skip checkpoint) and "Backspace" (quit), P2-1069, and "H" (the HUD page in the open
##                                        pause menu, else the HUD minimise key), P2-1148. down true or false
##                                        holds or lets go; no down taps it (pressed for 2 frames, then let go)
##   fly('mouse', {dx, dy})               cursor movement (a trackpad swipe) in pixels
##   fly('click', {row})                  a click on a row of the open place list's current page (0 is the top row)
extends Node

const KEYS := {
	"F8": KEY_F8, "T": KEY_T, "M": KEY_M, "Q": KEY_Q, "E": KEY_E, "W": KEY_W, "A": KEY_A, "S": KEY_S, "D": KEY_D,
	"Shift": KEY_SHIFT, "Ctrl": KEY_CTRL, "Up": KEY_UP, "Down": KEY_DOWN, "Left": KEY_LEFT, "Right": KEY_RIGHT,
	"Enter": KEY_ENTER, "Escape": KEY_ESCAPE, "B": KEY_B, "N": KEY_N, "L": KEY_L, "P": KEY_P, "F": KEY_F, "C": KEY_C, "V": KEY_V,
	"R": KEY_R, "K": KEY_K, "Backspace": KEY_BACKSPACE, "H": KEY_H,
	"0": KEY_0, "1": KEY_1, "2": KEY_2, "3": KEY_3, "4": KEY_4, "5": KEY_5, "6": KEY_6, "7": KEY_7, "8": KEY_8, "9": KEY_9,
}


func hook(a: Array) -> Dictionary:
	var cmd := str(a[0]) if a.size() > 0 else "info"
	var o: Dictionary = a[1] if a.size() > 1 and a[1] is Dictionary else {}
	var fly := get_node_or_null("/root/FlyMode")
	if fly == null:
		return _fail("fly: the FlyMode autoload is missing")
	match cmd:
		"info":
			return _ok(fly.info())
		"key":
			var name := str(o.get("key", ""))
			if not KEYS.has(name):
				return _fail("fly('key', {key}): unknown key '%s' (keys: %s)" % [name, ", ".join(KEYS.keys())])
			if o.has("down"):
				_key(KEYS[name], bool(o.down))
			else:
				_key(KEYS[name], true)
				await get_tree().process_frame
				await get_tree().process_frame
				_key(KEYS[name], false)
				await get_tree().process_frame
			return _ok(fly.info())
		"mouse":
			var ev := InputEventMouseMotion.new()
			ev.relative = Vector2(float(o.get("dx", 0.0)), float(o.get("dy", 0.0)))
			ev.screen_relative = ev.relative
			ev.position = get_viewport().get_visible_rect().size * 0.5
			Input.parse_input_event(ev)
			await get_tree().process_frame
			return _ok(fly.info())
		"click":
			if fly.hud == null or not fly.hud.menu_open:
				return _fail("fly('click'): the place list is not open (press M)")
			var at: Variant = fly.hud.row_centre(int(o.get("row", 0)))
			if at == null:
				return _fail("fly('click', {row}): no row %s on this page" % o.get("row", 0))
			for down: bool in [true, false]:
				var b := InputEventMouseButton.new()
				b.button_index = MOUSE_BUTTON_LEFT
				b.pressed = down
				b.position = at
				b.global_position = at
				Input.parse_input_event(b)
				await get_tree().process_frame
			return _ok(fly.info())
	return _fail("fly(cmd): unknown command '%s' (info, key, mouse, click)" % cmd)


func _key(code: int, down: bool) -> void:
	var ev := InputEventKey.new()
	ev.keycode = code
	ev.physical_keycode = code
	ev.pressed = down
	Input.parse_input_event(ev)


static func _ok(result: Variant = null) -> Dictionary:
	return {"ok": true, "result": result}


static func _fail(error: String) -> Dictionary:
	return {"ok": false, "error": error}

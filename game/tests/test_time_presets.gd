## The time of day picker (P2-319): the presets and their order, matching an hour to a preset, the L key's cycle, the
## labels, the controls help lines and the key actions.
extends RefCounted

const Presets := preload("res://core/time_presets.gd")
const Pause := preload("res://ui/pause_menu.gd")
const DayCycle := preload("res://render/day_cycle.gd")

var t
var tree: SceneTree


func test_presets() -> void:
	t.ok(Presets.count() == 5, "five presets")
	var ids: Array = Presets.PRESETS.map(func(p: Dictionary) -> String: return str(p.id))
	t.ok(ids == ["dawn", "morning", "afternoon", "evening", "night"], "in the order of the day: %s" % [ids])
	var hours: Array = Presets.PRESETS.map(func(p: Dictionary) -> float: return float(p.hour))
	t.ok(hours == [6.0, 9.0, 14.0, 18.5, 22.0], "the owner's hours: %s" % [hours])
	for i in range(1, Presets.count()):
		t.ok(hours[i] > hours[i - 1], "hours rise")
	t.ok(Presets.index_of_id("evening") == 3 and Presets.index_of_id("noon") == -1, "ids look up")
	# each preset hour is a real point on the day curve (the night one is a night key, the afternoon one full day)
	t.ok(DayCycle.at(22.0).night >= 0.99, "22:00 is full night on the day curve")
	t.ok(DayCycle.at(14.0).night < 0.05, "14:00 is day on the day curve (no night lights)")


func test_index_of() -> void:
	t.ok(Presets.index_of(6.0) == 0, "06:00 is dawn")
	t.ok(Presets.index_of(18.5) == 3, "18:30 is evening")
	t.ok(Presets.index_of(18.5 + 0.004) == 3, "within half a game minute is still evening")
	t.ok(Presets.index_of(18.6) == -1, "18:36 is between presets")
	t.ok(Presets.index_of(15.0) == -1, "the clock's 15:00 start is between presets")
	t.ok(Presets.index_of(46.0) == 4, "an hour past 24 wraps (46 is 22:00)")


func test_cycle() -> void:
	t.ok(Presets.cycled(6.0, 1) == 1, "dawn steps to morning")
	t.ok(Presets.cycled(22.0, 1) == 0, "night wraps to dawn")
	t.ok(Presets.cycled(6.0, -1) == 4, "back from dawn wraps to night")
	t.ok(Presets.cycled(14.0, -1) == 1, "back from afternoon is morning")
	t.ok(Presets.cycled(15.0, 1) == 3, "from the running 15:00 the next is evening (never back in the day)")
	t.ok(Presets.cycled(15.0, -1) == 2, "and back is afternoon")
	t.ok(Presets.cycled(23.5, 1) == 0, "late night steps on to dawn")
	t.ok(Presets.cycled(2.0, -1) == 4, "back from 02:00 is night")
	t.ok(Presets.cycled(2.0, 1) == 0, "on from 02:00 is dawn")
	# five steps from any preset come back to it
	for i in Presets.count():
		var h: float = Presets.PRESETS[i].hour
		for _s in Presets.count():
			h = Presets.PRESETS[Presets.cycled(h, 1)].hour
		t.ok(Presets.index_of(h) == i, "five L presses come back to %s" % Presets.PRESETS[i].id)


func test_labels() -> void:
	t.ok(Presets.label(0) == "Dawn 06:00", "dawn label: %s" % Presets.label(0))
	t.ok(Presets.label(3) == "Evening 18:30", "evening label: %s" % Presets.label(3))
	t.ok(Presets.label(5) == "" and Presets.label(-1) == "", "a bad index has no label")
	t.ok(Presets.clock(24.0) == "00:00", "midnight wraps")


func test_help_and_keys() -> void:
	var keys := {"throttle": "W or Up", "time_cycle": "L", "pause_menu": "Escape or P", "fly_toggle": "F8",
		"enter_exit": "F"}
	var lines := Pause.help_lines(keys, false)
	t.ok(lines.size() == 3, "three help groups")
	t.ok(lines[0].begins_with("Drive:") and "W or Up throttle" in lines[0], "drive line: %s" % lines[0])
	t.ok("L next time of day" in lines[2] and "Escape or P this menu" in lines[2], "the hotkey and the menu are listed: %s" % lines[2])
	t.ok(not "F8" in lines[2], "the fly camera is left out when not offered")
	t.ok("F8 fly camera" in Pause.help_lines(keys, true)[2], "and listed when offered")
	t.ok(not "brake" in lines[0], "an action with no key is left out")
	var a := InputEventKey.new()
	a.physical_keycode = KEY_W
	var b := InputEventKey.new()
	b.physical_keycode = KEY_UP
	var j := InputEventJoypadMotion.new()
	t.ok(Pause.key_names([a, b, j, a]) == "W or Up", "key names: %s" % Pause.key_names([a, b, j, a]))
	for pair: Array in [["time_cycle", KEY_L], ["pause_menu", KEY_ESCAPE], ["pause_menu", KEY_P]]:
		var found := false
		if InputMap.has_action(pair[0]):
			for e in InputMap.action_get_events(pair[0]):
				if e is InputEventKey and e.physical_keycode == pair[1]:
					found = true
		t.ok(found, "%s is bound to %s (remappable action)" % [pair[0], OS.get_keycode_string(pair[1])])

# ui-and-input

One line per gotcha. None yet.
- FPS counter (P1-049): autoload game/ui/fps_counter.gd, not in group hud; off under --verify unless --fps=on or F3; new autoloads and input actions need one import (shoot/test) before a windowed run sees them. Test builds show it via export feature test_build in export_presets.cfg (drop it from a release preset).
- Input.action_press (the debug input hook) makes no InputEvent: code that must also see it reads actions by polling (is_action_just_pressed in _process), not in _input. Keys, cursor movement and clicks that must take the real event path (menus, mouse look) go through Input.parse_input_event (fly_probe.gd does this for fly mode, P2-183).
- Never capture the mouse under --verify (the harness window is parked off screen; capture would grab the owner's cursor): fly mode reads cursor motion uncaptured there, captured only in play (P2-183).

# ui-and-input

One line per gotcha. None yet.
- FPS counter (P1-049): autoload game/ui/fps_counter.gd, not in group hud; off under --verify unless --fps=on or F3; new autoloads and input actions need one import (shoot/test) before a windowed run sees them. Test builds show it via export feature test_build in export_presets.cfg (drop it from a release preset).
- Input.action_press (the debug input hook) makes no InputEvent: code that must also see it reads actions by polling (is_action_just_pressed in _process), not in _input. Keys, cursor movement and clicks that must take the real event path (menus, mouse look) go through Input.parse_input_event (fly_probe.gd does this for fly mode, P2-183).
- Never capture the mouse under --verify (the harness window is parked off screen; capture would grab the owner's cursor): fly mode reads cursor motion uncaptured there, captured only in play (P2-183).
- Pause menu (P2-319): fly mode's place list closes on the same Esc press the pause menu listens for, so the menu ignores Esc while the place list is open or was open the frame before (pause_menu.gd _fly_menu_prev); the menu holds the sim, so a script waits in render frames (S.frames) while it is open, never S.waitSim.
- Grey HUD (P2-1067): the autoload Hud polls GameEvents.since(seq) for mission:* events (GameEvents has no signal); its root Control carries the pause and cover hiding, so the CanvasLayer's own visible stays the debug hud(true|false) switch. S.until is sync: a script waiting on hud('info') (a request) needs its own loop of await D.hud('info') and S.frames(1).

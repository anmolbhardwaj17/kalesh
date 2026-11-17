# Example acceptance and checks for a vehicle game

Shapes to copy, not fixed values: adapt the numbers to the signed budgets (`harness/verify/perf_budgets.json`) and GAME.md. The planner writes criteria like these, the builder proves them, the verifier asks for this kind of evidence. Moved from `.claude/agents/builder.md` and `verifier.md` (the same list was in both) by P2-125, 2026-11-18. Hook names are the Godot debug hooks of docs/GAME_HOOKS.md.

- Speed sense: "In scenario drive_straight_top_speed, FOV rises from <base> to <base+N> degrees between 0 and top speed (read from debug.state().camera.fov), roadside objects pass at least <n> per second at top speed, and the engine pitch rises with speed (audio probe)."
- Handling probes: "Scenario handling_probe (real inputs, lockstep): 0 to 100 km/h in <a> to <b> s of sim; at 60 km/h a full-lock turn holds a radius of <r1> to <r2> m without spinning; braking from 100 km/h stops in <d1> to <d2> m; slip angle before a skid <x> to <y> degrees."
- Camera at speed: "Over a 60 s route drive, the camera never enters geometry (debug.shotProblems empty on 1 frame every 0.5 s), keeps the car within the middle third of the frame, and stays within <d> m of its target distance; 5 run flakecheck."
- Frame time while driving: "Perf scenario drive_route_busiest measures a 5 s window while driving at top speed through the densest district: p95 frame time under the signed budget on the medium preset, draw calls and triangles under budget."
- Pop-in at draw distance: "A frame sequence at top speed (screencast, 150 ms) shows no object or LOD appearing inside <d> m of the camera (the game's spawn log or a pixel diff of consecutive frames in the outer region stays under the threshold)."
- Collision fairness: "Scenario collision_fairness drives into each wall and barrier type at 30 and 80 km/h: the car never sticks (moves again within 1 s of reverse input), never passes through, never bounces off an invisible wall (the contact point lies on visible geometry within 0.2 m), and every hit plays an impact sound and shake."


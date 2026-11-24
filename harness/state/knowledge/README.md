# Area knowledge files

One file per docs/READ_MAP.md area, named after the heading in kebab case (for example `player-movement-and-camera.md`). One gotcha per line, merged into an existing line when the topic is already there. Builders add lines at the end of each task; the planner's CONSOLIDATE mode keeps each file at 12 KB or less and moves the lines it takes out, word for word, to `harness/state/knowledge_archive/<area>.md` (grep there for the detail behind a short line).

Areas now: `verify-and-harness-tooling.md`, `rendering-and-look.md`, `ui-and-input.md`, `assets-and-ingest.md`, `driving-and-camera.md`, `world-and-map.md`, `world-runtime.md`, `characters-ai-combat.md`, `story-runtime.md` (the READ_MAP "Map inspector" and "Final map" areas share `world-and-map.md`). The old `verify-tooling.md` was merged into `verify-and-harness-tooling.md` (P2-127).

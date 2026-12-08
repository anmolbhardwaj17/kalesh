# story-runtime

Story runtime (cutscenes, dialogue, subtitles): one line per gotcha, added by builders as they hit them (area in docs/READ_MAP.md "Story runtime (cutscenes, dialogue, subtitles)").
- Save (P2-1064): the SaveGame autoload acts only when `get_tree().current_scene` is set and a node is in group "player", so the headless test runner (-s, no current scene) never reads or writes user://saves/; harness runs save to user://saves_harness/<pid>/. JSON.stringify needs full_precision=true for place metres to round trip, and JSON reads ints back as floats (save.gd _fill casts money, wanted, seq); parse with a JSON object (j.parse) so a damaged file is no engine error.

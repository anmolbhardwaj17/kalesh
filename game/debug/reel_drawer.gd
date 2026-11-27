## Draws the reel frame by hand after every other node's _process (a parked, hidden window draws nothing by itself), so
## Movie Maker records this frame's state, never the last one's (P2-107, a child of reel_rig.gd while `rig.drawing`).
extends Node

var rig: Node = null


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	process_priority = 1000000


func _process(delta: float) -> void:
	if rig != null and rig.drawing and DisplayServer.get_name() != "headless":
		RenderingServer.force_draw(false, delta)

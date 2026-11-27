## The traffic's lit indicator cards (P2-634, game/ai/traffic_indicators.gd fill): one MultiMesh, a child of the traffic
## node, refilled every drawn frame from the agents' signals at the traffic's sim time (so a held sim keeps its blink
## phase and a lit frame shows its cards). No class_name: made by traffic_indicators.gd.
extends MultiMeshInstance3D

const TrafficInd := preload("res://ai/traffic_indicators.gd")


func _process(_delta: float) -> void:
	TrafficInd.fill(get_parent(), self)

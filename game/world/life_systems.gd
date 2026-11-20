## The life of the streamed city that is not traffic (P2-162): the people of the street (game/ai/people.gd, node
## "People") and the ambient sound (game/audio/ambience.gd, node "Ambience"), added as children of the city by
## world_stream.gd setup(). Both wake by zone as the camera comes near; in a tile set with no zone of theirs (the test
## block, the grey world) they stay asleep and cost a distance check a few times a second.
extends RefCounted

const People := preload("res://ai/people.gd")
const Ambience := preload("res://audio/ambience.gd")


static func attach(city: Node3D) -> void:
	var people := People.new()
	people.name = "People"
	people.setup(city)
	city.add_child(people)
	var ambience := Ambience.new()
	ambience.name = "Ambience"
	ambience.setup(city)
	city.add_child(ambience)

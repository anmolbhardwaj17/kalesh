## Pigeons wheeling over the golden street's open places by day (P2-058, FIDELITY_BAR.md row 12: "pigeons over chowks
## as cheap particles"): one GPU particle system a flock (bird_flock.gdshader places every bird from the time and its
## index; bird_card.gdshader draws it as a camera-facing silhouette that beats its wings). No CPU per bird and no
## mesh model: a card a bird. Made by stylised_b.gd beside the street lamps; it places its flocks once a world stream is
## there (the stand-in scenes get none). The birds fold away from dusk (kit_night) like the forecourt's pecking
## pigeons (game/ai/street_animals.gd), which roost by night too.
extends Node3D

const FLOCK_SHADER := preload("res://render/shaders/bird_flock.gdshader")
const CARD_SHADER := preload("res://render/shaders/bird_card.gdshader")

## The flocks: where the middle of each circles (world metres, the ground there), the circle's radii (m, east and
## south), height over the ground (m), birds and turn (radians a second). The Red Fort's forecourt between the Chowk
## and the Lahori Gate (the gate at 1529, -4299; the to_lahori view looks along it), and the Chowk's mouth by the Lal
## Mandir, whose bird hospital and grain sellers keep pigeons over the crossing (PD-01, GOLDEN_STREET.md). The
## forecourt's flock wheels over its Chowk end, 20 to 60 m from the crossing: further off the haze takes a pigeon.
const SITES := [
	{"id": "forecourt", "at": Vector3(1394.0, 214.0, -4304.0), "radius": Vector2(18.0, 12.0), "height": 15.0, "birds": 24, "turn": 0.3},
	{"id": "chowk", "at": Vector3(1305.0, 218.0, -4302.0), "radius": Vector2(10.0, 8.0), "height": 18.0, "birds": 14, "turn": -0.38},
]
## The card: a pigeon's span is about 0.65 m.
const CARD := Vector2(0.7, 0.35)

var flocks: Array[GPUParticles3D] = []
var _wait := 0.0


## Once a second: (re)places the flocks when a world stream is there and they are not (a new city, a scene change).
func _process(delta: float) -> void:
	_wait -= delta
	if _wait > 0.0:
		return
	_wait = 1.0
	if not flocks.is_empty() and is_instance_valid(flocks[0]):
		return
	flocks.clear()
	var city := get_tree().get_first_node_in_group("world_stream") as Node3D
	if city == null:
		return
	_build(city)


## The flocks go under the city (the stream's layer probe can hide them by "Flock_*", the cost A/B of
## city_buildings_busiest.js), each at its site in world metres.
func _build(city: Node3D) -> void:
	var card := QuadMesh.new()
	card.size = CARD
	var mat := ShaderMaterial.new()
	mat.shader = CARD_SHADER
	card.material = mat
	for s: Dictionary in SITES:
		var p := GPUParticles3D.new()
		p.name = "Flock_%s" % s.id
		p.amount = int(s.birds)
		p.lifetime = 600.0
		p.preprocess = 0.0
		p.explosiveness = 1.0
		p.local_coords = true
		p.fixed_fps = 0
		p.interpolate = false
		var pm := ShaderMaterial.new()
		pm.shader = FLOCK_SHADER
		pm.set_shader_parameter("radius_m", s.radius)
		pm.set_shader_parameter("height_m", float(s.height))
		pm.set_shader_parameter("turn", float(s.turn))
		p.process_material = pm
		p.draw_pass_1 = card
		var r: Vector2 = s.radius
		var h := float(s.height)
		p.visibility_aabb = AABB(Vector3(-r.x - 10.0, h - 10.0, -r.y - 10.0), Vector3(2.0 * r.x + 20.0, 20.0, 2.0 * r.y + 20.0))
		p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		# far off a pigeon is under a pixel: the flock stops drawing past 260 m
		p.visibility_range_end = 260.0
		city.add_child(p)
		p.global_position = s.at
		flocks.append(p)


## For the hooks and tests: the flocks placed ({id: birds}).
func info() -> Dictionary:
	var out := {}
	for p in flocks:
		out[str(p.name).trim_prefix("Flock_")] = p.amount
	return out

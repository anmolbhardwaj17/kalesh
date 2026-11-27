## The holdout matte of a reel shot (P2-119, moved out of reel_rig.gd in P2-487): the motion engine's cutouts
## (harness/bin/motion.mjs). A shot with `matte` {keep: [node name prefixes]} renders the same camera path with the kept
## nodes and everything under them white, every other surface black (so what stands in front of a kept node still hides
## it), no sky, fog, glow or grade (depth of field as in the beauty pass); effects (particles, decals, fog volumes, halos,
## heat shimmer) are hidden. Offline production only.
extends RefCounted

## Names of effect nodes the matte hides (street lamp halos, the heat shimmer quad).
const MATTE_HIDE := ["Halos", "HeatShimmer"]

var keep: Array = []
var _white: StandardMaterial3D = null
var _black: StandardMaterial3D = null
var _tree: SceneTree = null


## Starts the matte on the cine camera (a black environment, exposure 1 attributes) and every node, now and added later.
func start(m: Dictionary, cine: Node, tree: SceneTree) -> void:
	keep = m.get("keep", []) if m.get("keep") is Array else [str(m.get("keep", ""))]
	_white = _flat(Color.WHITE)
	_black = _flat(Color.BLACK)
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color.BLACK
	env.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED
	env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	cine.camera.environment = env
	cine.attrs = CameraAttributesPractical.new() # exposure 1; the depth of field writes to this one
	cine.camera.attributes = cine.attrs
	_tree = tree
	_walk(tree.root)
	if not tree.node_added.is_connected(_node):
		tree.node_added.connect(_node)


func stop() -> void:
	if _tree != null and _tree.node_added.is_connected(_node):
		_tree.node_added.disconnect(_node)


static func _flat(c: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = c
	m.disable_fog = true
	return m


func _walk(n: Node) -> void:
	_node(n)
	for c in n.get_children():
		_walk(c)


func _node(n: Node) -> void:
	if n is GPUParticles3D or n is CPUParticles3D or n is Decal or n is FogVolume or str(n.name) in MATTE_HIDE:
		(n as Node3D).visible = false
	elif n is GeometryInstance3D:
		(n as GeometryInstance3D).material_override = _white if _kept(n) else _black


func _kept(n: Node) -> bool:
	var p := n
	while p != null:
		var nm := str(p.name)
		for k: Variant in keep:
			if str(k) != "" and nm.begins_with(str(k)):
				return true
		p = p.get_parent()
	return false

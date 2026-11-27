## The headlamps' pool on the road at night (P2-292, for the night look of P2-164): a moving vehicle's mesh gets one
## more surface, a flat quad from its front bumper out BEAM_M metres on headlight_pool.gdshader (added light, no
## shadow, no depth write; collapsed in the vertex stage by day, so a day frame draws no fragment of it). Parked
## vehicles keep their lamps off and get none. Cached per source mesh. Main thread (it copies a mesh).
extends RefCounted

const SHADER := preload("res://vehicles/shaders/headlight_pool.gdshader")
## How far ahead of the bumper the pool reaches (m), its width at the lamps and at the far end (a two-wheeler's is
## narrower: one lamp), and its height over the body's ground point (m). P2-164: a little longer and wider than the
## P2-292 quad, since the shader's beam is now soft on every side (a gaussian across: the lit core is about 0.6 of the
## quad's width, the rest a skirt fading to nothing).
const BEAM_M := 13.0
const WIDTH := {"wide": [1.6, 4.2], "narrow": [0.8, 2.2]}
const LIFT_M := 0.04

static var _mat: ShaderMaterial = null
static var _cache := {}


## A copy of `mesh` (a vehicle facing -Z, origin on the ground at its middle) with the pool as its last surface:
## `half_len` the body's half length, `narrow` a two-wheeler.
static func with_pool(mesh: ArrayMesh, half_len: float, narrow: bool) -> ArrayMesh:
	var key := "%d|%.2f|%s" % [mesh.get_instance_id(), half_len, narrow]
	if _cache.has(key):
		return _cache[key]
	var out := mesh.duplicate() as ArrayMesh
	_add_quad(out, half_len, narrow)
	_cache[key] = out
	return out


## (P2-540) The pool alone, as its own mesh (a traffic body draws it as a child instance beside the shared model
## mesh): copying a model's mesh to add the surface read its buffers back from the GPU, 4 to 10 ms a new paint as a
## zone filled. Cached per length and width.
static func quad(half_len: float, narrow: bool) -> ArrayMesh:
	var key := "q|%.2f|%s" % [half_len, narrow]
	if _cache.has(key):
		return _cache[key]
	var out := ArrayMesh.new()
	_add_quad(out, half_len, narrow)
	_cache[key] = out
	return out


static func _add_quad(out: ArrayMesh, half_len: float, narrow: bool) -> void:
	var w: Array = WIDTH["narrow" if narrow else "wide"]
	var z0 := -half_len + 0.2
	var z1 := z0 - BEAM_M
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(-float(w[0]) * 0.5, LIFT_M, z0), Vector3(float(w[0]) * 0.5, LIFT_M, z0),
		Vector3(float(w[1]) * 0.5, LIFT_M, z1), Vector3(-float(w[1]) * 0.5, LIFT_M, z1)])
	arrays[Mesh.ARRAY_NORMAL] = PackedVector3Array([Vector3.UP, Vector3.UP, Vector3.UP, Vector3.UP])
	arrays[Mesh.ARRAY_TEX_UV] = PackedVector2Array([Vector2(0, -1), Vector2(0, 1), Vector2(1, 1), Vector2(1, -1)])
	arrays[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 2, 1, 0, 3, 2])
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	out.surface_set_name(out.get_surface_count() - 1, "veh_headlight_pool")
	out.surface_set_material(out.get_surface_count() - 1, material())


static func material() -> ShaderMaterial:
	if _mat == null:
		_mat = ShaderMaterial.new()
		_mat.shader = SHADER
		_mat.resource_name = "veh_headlight_pool"
	return _mat

## (P2-521) The code colour of the material audit (material_probe.gd) for a material whose own shader decides what it
## draws: foliage.gdshader folds the tree levels not of a tree's distance to one point in vertex() (P2-436 round 2)
## and cuts its leaf cards by alpha. The plain code colour drew every level's cards whole where the frame showed the
## sky or a wall behind, and the audit read those blocks as flat foliage (ma_chandni_street_eye, near detail 0.0000).
## The derived shader is the material's own code run unshaded, with the code colour written last in fragment(), so the
## code view draws exactly the pixels the frame drew. Only for the shaders named in SHADERS (each is known to end
## fragment() without an early return and to use no relative #include).
extends RefCounted

const SHADERS := ["foliage.gdshader"]
const HEAD := "
uniform vec2 mp_code;
uniform float mp_range = 220.0;
float mp_lin(float v) { return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4); }
"
const TAIL := "
	ALBEDO = vec3(mp_lin(mp_code.x), mp_lin(mp_code.y), mp_lin(clamp(length(VERTEX) / mp_range, 0.0, 1.0)));
"
## the derived shaders by source shader path
static var _cache := {}


## Whether a material's code colour must come from its own shader.
static func wants(m: Material) -> bool:
	return m is ShaderMaterial and (m as ShaderMaterial).shader != null and (m as ShaderMaterial).shader.resource_path.get_file() in SHADERS


## The code material of `m` (wants() true): its own shader derived, every uniform copied, the code and range set.
static func material(m: ShaderMaterial, code: Vector2, range_m: float) -> ShaderMaterial:
	var s := ShaderMaterial.new()
	s.shader = derived(m.shader)
	for u: Dictionary in m.shader.get_shader_uniform_list():
		s.set_shader_parameter(str(u.name), m.get_shader_parameter(str(u.name)))
	s.set_shader_parameter("mp_code", code)
	s.set_shader_parameter("mp_range", range_m)
	return s


static func derived(src: Shader) -> Shader:
	var key := src.resource_path
	if _cache.has(key):
		return _cache[key]
	var sh := Shader.new()
	sh.code = derive(src.code)
	_cache[key] = sh
	return sh


## The code of a spatial shader made into its code colour twin (pure; test_material_probe.gd): unshaded, no fog and
## no shadows, the code uniforms after the render modes, and the code colour as the last line of fragment().
static func derive(code: String) -> String:
	var re := RegEx.create_from_string("render_mode\\s+([^;]*);")
	var m := re.search(code)
	var modes := PackedStringArray()
	if m != null:
		for k: String in m.get_string(1).split(","):
			var t := k.strip_edges()
			if t != "" and not (t in ["unshaded", "fog_disabled", "shadows_disabled"]) and not t.begins_with("diffuse_") and not t.begins_with("specular_"):
				modes.append(t)
	modes.append_array(["unshaded", "fog_disabled", "shadows_disabled"])
	var line := "render_mode %s;\n" % ", ".join(modes) + HEAD
	var out := code
	if m != null:
		out = code.substr(0, m.get_start()) + line + code.substr(m.get_end())
	else:
		var at := code.find(";", code.find("shader_type")) + 1
		out = code.substr(0, at) + "\n" + line + code.substr(at)
	var f := out.find("void fragment()")
	if f < 0:
		return out + "\nvoid fragment() {" + TAIL + "}\n"
	var depth := 0
	var i := out.find("{", f)
	while i < out.length():
		var ch := out[i]
		if ch == "{":
			depth += 1
		elif ch == "}":
			depth -= 1
			if depth == 0:
				return out.substr(0, i) + TAIL + out.substr(i)
		i += 1
	return out

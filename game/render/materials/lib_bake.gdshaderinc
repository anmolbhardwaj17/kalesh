// The baked detail and the cut stone of the library's street props (P2-264, docs/ARCHITECTURE.md "Library props").
// Only the shader variants of lib_surface.gdshader that material_library.gd `baked` makes define these (the rest of
// the world draws the plain shader, so nothing here costs it a uniform, a sampler or a discard):
//   LIB_BAKE  a kind's high-detail build baked onto its game mesh (tools/assets/prop_bake.mjs): the object space
//             normal and occlusion (bake_n), the curvature and the height over the game face (bake_m), read by UV2
//   LIB_CUT   a pierced stone panel (a jaali) from its cut map (tools/assets/prop_cut.mjs): the signed distance to
//             the holes' edges in metres; the view ray is marched through the slab's thickness, so a hole shows its
//             cut wall at an angle and the street through it straight on (and casts its shadow the same way)
//   LIB_BASIS the model's frame per vertex (a MultiMesh instance's too: the fragment's MODEL_MATRIX has only the
//             node's), set by either
#ifdef LIB_BAKE
uniform sampler2D bake_n : filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D bake_m : filter_linear_mipmap_anisotropic, repeat_disable;
#endif
#ifdef LIB_CUT
uniform sampler2D cut_tex : filter_linear_mipmap, repeat_disable;
// the panel in the model's frame: x, y of its lower left corner, its width and height (metres); its thickness about
// z 0; the distance the map's 0 to 1 spans (metres, either side of the edge); the round over of each arris
uniform vec4 cut_rect = vec4(0.0, 0.0, 1.0, 1.0);
uniform float cut_t = 0.07;
uniform float cut_range = 0.02;
uniform float cut_round = 0.004;
uniform vec2 cut_px = vec2(1024.0, 1024.0);

// The signed distance (metres, positive in the stone) at a point of the panel (0 to 1 over cut_rect) at mip `lod`.
float cut_sd(vec2 c, float lod) {
	if (c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0) {
		return cut_range;
	}
	return (textureLod(cut_tex, vec2(c.x, 1.0 - c.y), lod).r - 0.5) * 2.0 * cut_range;
}

// The view ray through the slab from its face at local point `l` (face normal `nl`), `d` the ray in the model's frame
// (into the slab): xyz the local normal where it meets stone, w the depth of that point in the slab (0 on the face,
// 1 at the far face); w -1: it passes through a hole (the fragment discards).
vec4 cut_march(vec3 l, vec3 nl, vec3 d, float lod) {
	vec2 c0 = (l.xy - cut_rect.xy) / cut_rect.zw;
	float s0 = cut_sd(c0, lod);
	vec2 e = vec2(1.5 / max(cut_px.x, 1.0), 0.0);
	if (s0 > 0.0) {
		// the face: rounded over toward each hole within cut_round of its edge
		vec2 g = vec2(cut_sd(c0 + e.xy, lod) - cut_sd(c0 - e.xy, lod), cut_sd(c0 + e.yx, lod) - cut_sd(c0 - e.yx, lod));
		float tilt = (1.0 - smoothstep(0.0, cut_round, s0)) * 0.85;
		vec3 n = vec3(0.0, 0.0, sign(nl.z));
		if (dot(g, g) > 1e-12) {
			n = normalize(n + vec3(-normalize(g), 0.0) * tilt);
		}
		return vec4(n, 0.0);
	}
	// inside a hole: trace along the panel (the walls are square to it) by the distance field itself, each step as
	// long as the distance to the nearest stone, until it meets stone or the ray leaves the far face
	float dxy = length(d.xy);
	if (dxy < 1e-4) {
		return vec4(0.0, 0.0, 0.0, -1.0);
	}
	vec2 dir = d.xy / dxy;
	// the run along the panel before the ray leaves the slab
	float run = cut_t * dxy / max(abs(d.z), 1e-4);
	float s = 0.0;
	vec2 p0 = l.xy;
	for (int i = 0; i < 28; i++) {
		vec2 c = (p0 + dir * s - cut_rect.xy) / cut_rect.zw;
		float sd = cut_sd(c, lod);
		if (sd > -0.0004) {
			vec2 g = vec2(cut_sd(c + e.xy, lod) - cut_sd(c - e.xy, lod), cut_sd(c + e.yx, lod) - cut_sd(c - e.yx, lod));
			vec3 n = dot(g, g) > 1e-12 ? vec3(-normalize(g), 0.0) : -d;
			return vec4(n, clamp(s / run, 0.0, 1.0));
		}
		s += max(-sd, 0.0007);
		if (s > run) {
			break;
		}
	}
	return vec4(0.0, 0.0, 0.0, -1.0);
}
#endif

// (P2-746, content pilot) LIB_TRIM: a moulding drawn from the old city trim sheet (tools/assets/trim_bake.mjs,
// game/assets/trims/old_city): its albedo (sRGB), its tangent space normal (OpenGL, +Y up the sheet) and its packed
// occlusion, roughness and curvature, all read by UV (the piece maps each face onto its row, rows.json). No tangents
// in the mesh: the frame comes from the screen derivatives of the world position and the UV (a cotangent frame).
#ifdef LIB_TRIM
uniform sampler2D trim_a : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D trim_n : filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D trim_m : filter_linear_mipmap_anisotropic, repeat_enable;
// how far the sheet's colour and roughness replace the library surface's own (its wear passes stay as a shade)
uniform float trim_mix = 0.9;

// The world normal of a tangent space normal `t` (-1..1, OpenGL green) on a face of world normal `n` at `pw`, `uv`.
vec3 trim_frame(vec3 n, vec3 pw, vec2 uv, vec3 t) {
	vec3 dp1 = dFdx(pw);
	vec3 dp2 = dFdy(pw);
	vec2 du1 = dFdx(uv);
	vec2 du2 = dFdy(uv);
	vec3 dp2p = cross(dp2, n);
	vec3 dp1p = cross(n, dp1);
	vec3 tu = dp2p * du1.x + dp1p * du2.x;
	vec3 tv = dp2p * du1.y + dp1p * du2.y;
	float im = inversesqrt(max(max(dot(tu, tu), dot(tv, tv)), 1e-20));
	// v runs down the image, the map's green up it
	return normalize(tu * im * t.x - tv * im * t.y + n * t.z);
}
#endif

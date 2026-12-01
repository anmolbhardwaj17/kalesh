// Skin (P2-704, plan P2-697 step 5): the one skin of the MakeHuman bodies, used by the crowd (crowd_body.gdshader) and
// later the leads. The tone comes from the dial alone: `base` is the person's colour on the ramp of eight measured Delhi
// tones (crowd_looks.gd skin_tone, game/data/people/looks.json skinTones, harness/design/reference/skin/tones.json);
// the detail map adds no colour (tools/characters/skin_build.mjs: desaturated, a ratio around 1).
//   skin_detail  the MakeHuman UV's detail map of the body's sex: R young detail, G old detail (wrinkles, spots), BA
//                the age layer's normal x and y
//   skin_layers  1 the layers on, 0 the plain tone (the cost probe of crowd_lineup)
// Layers, each a value 0 to 1 of the look row (texel 10: tone, age, tan, blush):
//   age    the old map's detail over the young one, a little greying and the wrinkle normal by the age
//   tan    the sunlit skin (face, neck, forearms, hands: `tan_k`, a mask the body shader gives) darker and warmer
//   blush  cheeks, lips and ears warmer and redder (`blush_k`, the body shader's mask)
// The respect rule (decisions.md 2026-11-28): the full real range of tones, never lightened; no layer and no tone is
// keyed to a role or a class.
uniform sampler2D skin_detail : hint_default_white, filter_linear_mipmap, repeat_disable;
uniform float skin_layers = 1.0;
// 1 when the body has the MakeHuman UV the detail map is drawn on (else no detail and no bent normal)
uniform float skin_uv = 0.0;
// how far the detail is seen: past this (m) the map fades to plain (no shimmer on a far face)
uniform float skin_detail_far = 14.0;

// the tan's colour (a share of the skin's own) and the blush's (both multiply: a deep tone darkens and reddens less)
const vec3 SKIN_TAN = vec3(0.74, 0.64, 0.58);
const vec3 SKIN_BLUSH = vec3(1.1, 0.74, 0.72);

// The detail scales of the map at `uv` (young, old) as the shader reads them back (skin_build.mjs decodeRatio).
vec2 skin_detail_at(vec2 uv) {
	vec4 t = texture(skin_detail, uv);
	return vec2(1.0) + (t.rg - vec2(0.5)) * 0.5;
}

// The skin's albedo: the dial's colour with its detail (aged by `age`), tanned where `tan_k` and flushed where
// `blush_k`. `dist` is the camera distance (m); `rough` comes out a little higher for older skin.
vec3 skin_albedo(vec3 base, vec2 uv, float age, float tan_v, float tan_k, float blush, float blush_k, float dist, out float rough) {
	rough = 0.62;
	if (skin_layers < 0.5) {
		return base;
	}
	vec2 d = skin_detail_at(uv);
	float near = (1.0 - smoothstep(skin_detail_far * 0.6, skin_detail_far, dist)) * step(0.5, skin_uv);
	float k = mix(d.x, d.y, age);
	vec3 c = base * mix(1.0, k, near);
	// older skin greys a little toward its own luma and is drier
	float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
	c = mix(c, vec3(l), 0.12 * age);
	rough = 0.62 + 0.1 * age;
	c *= mix(vec3(1.0), SKIN_TAN, clamp(tan_v * tan_k, 0.0, 1.0));
	c *= mix(vec3(1.0), SKIN_BLUSH, clamp(blush * blush_k, 0.0, 1.0));
	return c;
}

// The view space normal `n` bent by the age layer's normal map, with a frame from the screen derivatives (no tangents
// on a skinned crowd body). `v` is VERTEX (view space).
vec3 skin_normal(vec3 n, vec3 v, vec2 uv, float age, float dist) {
	if (skin_layers < 0.5 || age < 0.02 || skin_uv < 0.5) {
		return n;
	}
	float near = 1.0 - smoothstep(skin_detail_far * 0.4, skin_detail_far * 0.8, dist);
	vec2 m = texture(skin_detail, uv).ba * 2.0 - 1.0;
	float s = age * near * 0.9;
	if (s < 0.01) {
		return n;
	}
	vec3 dp1 = dFdx(v);
	vec3 dp2 = dFdy(v);
	vec2 du1 = dFdx(uv);
	vec2 du2 = dFdy(uv);
	vec3 dp2p = cross(dp2, n);
	vec3 dp1p = cross(n, dp1);
	vec3 t = dp2p * du1.x + dp1p * du2.x;
	vec3 b = dp2p * du1.y + dp1p * du2.y;
	float inv = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-12));
	// MakeHuman's maps are OpenGL style (green up) and Godot's UV runs down: the bitangent turns over
	vec3 p = t * inv * m.x * s - b * inv * m.y * s + n * sqrt(max(0.0, 1.0 - dot(m * s, m * s)));
	return normalize(p);
}

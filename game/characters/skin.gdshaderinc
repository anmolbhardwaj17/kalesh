// Skin (P2-704, plan P2-697 step 5): the one skin of the MakeHuman bodies, used by the crowd (crowd_body.gdshader) and
// later the leads. The tone comes from the dial alone: `base` is the person's colour on the ramp of eight measured Delhi
// tones (crowd_looks.gd skin_tone, game/data/people/looks.json skinTones, harness/design/reference/skin/tones.json);
// the detail maps add no colour (tools/characters/skin_build.mjs: desaturated, a ratio around 1).
//   skin_detail  the MakeHuman UV's detail map of the body's sex at the packs' native 2048 px: R young detail, G old
//                detail (wrinkles), BA the pore and wrinkle normal's x and y
//   skin_micro   a tileable 256 px micro map on the UV at two scales (the 1.5 m view): RG pore and furrow normal,
//                B the sheen's variation, A a fine albedo variation
//   skin_layers  1 the layers on, 0 the plain tone (the cost probe of crowd_lineup)
// Layers, each a value 0 to 1 of the look row (texel 10: tone, age, tan, blush):
//   age    the old map's detail over the young one, a little greying, the deeper wrinkle normal, drier skin and age
//          spots (a noise on the rest position, masked to the sunlit skin, more of them with age)
//   tan    the sunlit skin (face, neck, the forearm under the sleeve's hem, hands: `tan_k`, a mask the body shader
//          gives) darker and warmer
//   blush  cheeks, lips and ears warmer and redder (`blush_k`, the body shader's mask)
//   sheen  the face's T zone (`sheen_k`) is a little oilier: lower roughness, broken up by the micro map
// The respect rule (decisions.md 2026-11-28): the full real range of tones, never lightened; no layer and no tone is
// keyed to a role or a class.
uniform sampler2D skin_detail : hint_default_white, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D skin_micro : hint_default_black, filter_linear_mipmap_anisotropic, repeat_enable;
// 1 when skin_micro is set (crowd_skin.gd)
uniform float skin_micro_on = 0.0;
uniform float skin_layers = 1.0;
// 1 when the body has the MakeHuman UV the detail map is drawn on (else no detail and no bent normal)
uniform float skin_uv = 0.0;
// how far the detail is seen: past this (m) the maps fade to plain (no shimmer on a far face)
uniform float skin_detail_far = 14.0;
// the micro map's tiles per UV unit (about 1.5 cm a tile on the MakeHuman head) and the coarser scale's share of it
uniform float skin_micro_tile = 44.0;
uniform float skin_micro_coarse = 0.36;
// P2-738: how far the micro map is read (m): its grain is a 1.5 m view's; past this it fades out and is not read
uniform float skin_micro_far = 5.0;
// P2-738: the body's albedo trim (crowd_skin.gd, looks.json skinSexGain by the body's sex): the male MakeHuman head
// hangs a little forward in the standing clips and his cheek takes less sun than hers, so one tone read 15 to 20
// percent apart on the two faces; each sex's trim puts its own lit cheek on the measured swatch
uniform float skin_gain = 1.0;
// P2-738: the share of the pore and wrinkle normal kept on the limbs (arms, hands): the MakeHuman body map's arm and
// the micro map stretched along the forearm's UV read as fur at 1.5 m (dress_close, the deep tones); the face keeps it all
const float SKIN_LIMB_BEND = 0.3;

// the tan's colour (a share of the skin's own) and the blush's (both multiply: a deep tone darkens and reddens less)
const vec3 SKIN_TAN = vec3(0.72, 0.63, 0.57);
const vec3 SKIN_BLUSH = vec3(1.08, 0.78, 0.76);
// an age spot's colour (a share of the skin's): a little browner and darker
const vec3 SKIN_SPOT = vec3(0.8, 0.72, 0.66);

float skin_hash(vec3 p) {
	p = fract(p * vec3(0.1031, 0.1030, 0.0973));
	p += dot(p, p.yxz + 33.33);
	return fract((p.x + p.y) * p.z);
}

// value noise on the rest position (m) at `f` cells a metre
float skin_noise(vec3 p, float f) {
	vec3 q = p * f;
	vec3 i = floor(q);
	vec3 t = q - i;
	t = t * t * (3.0 - 2.0 * t);
	float a = mix(mix(skin_hash(i), skin_hash(i + vec3(1, 0, 0)), t.x), mix(skin_hash(i + vec3(0, 1, 0)), skin_hash(i + vec3(1, 1, 0)), t.x), t.y);
	float b = mix(mix(skin_hash(i + vec3(0, 0, 1)), skin_hash(i + vec3(1, 0, 1)), t.x), mix(skin_hash(i + vec3(0, 1, 1)), skin_hash(i + vec3(1, 1, 1)), t.x), t.y);
	return mix(a, b, t.z);
}

// The micro map at its two scales: xy the normal (-1..1), z the sheen (0..1), w the albedo scale (around 1).
vec4 skin_micro_at(vec2 uv) {
	// a mip level sharper than the screen asks (bias -1): the grain still reads at 1.5 m, and past skin_detail_far the
	// layer fades out, so nothing far away shimmers
	vec4 a = texture(skin_micro, uv * skin_micro_tile, -1.0);
	vec4 b = texture(skin_micro, uv * skin_micro_tile * skin_micro_coarse + vec2(0.37, 0.61), -1.0);
	vec4 m = mix(vec4(0.5), mix(a, b, 0.45), skin_micro_on);
	return vec4(m.xy * 2.0 - 1.0, m.z, 1.0 + (m.w - 0.5) * 0.35);
}

// How near the detail is drawn: 1 at the face, 0 past skin_detail_far (and on a body with no MakeHuman UV).
float skin_near(float dist) {
	return (1.0 - smoothstep(skin_detail_far * 0.6, skin_detail_far, dist)) * step(0.5, skin_uv);
}

// The skin's albedo: the dial's colour with its detail (aged by `age`), age spots on the sunlit skin, tanned where
// `tan_k` and flushed where `blush_k`. `p` is the rest position (m), `dist` the camera distance (m); `rough` comes
// out by the micro sheen, the T zone (`sheen_k`) and the age.
vec3 skin_albedo(vec3 base, vec2 uv, vec3 p, float age, float tan_v, float tan_k, float blush, float blush_k, float sheen_k, float limb, float dist, out float rough, out vec2 bend) {
	rough = 0.6;
	bend = vec2(0.0);
	base *= skin_gain;
	if (skin_layers < 0.5) {
		return base;
	}
	float near = skin_near(dist);
	vec3 c = base;
	vec4 dt = vec4(0.5);
	vec4 mc = vec4(0.0, 0.0, 0.5, 1.0);
	// past skin_detail_far no map is read (P2-738: the layers' cost on a far face is the tan and blush only)
	if (near > 0.0) {
		dt = texture(skin_detail, uv);
		vec2 d = vec2(1.0) + (dt.rg - vec2(0.5)) * 0.5;
		// the micro map only near (its 1.5 m grain): faded out by skin_micro_far and not read past it
		float mn = 1.0 - smoothstep(skin_micro_far * 0.6, skin_micro_far, dist);
		if (mn > 0.0) {
			mc = mix(mc, skin_micro_at(uv), mn);
		}
		float k = mix(d.x, d.y, age) * mix(1.0, mc.w, near);
		c = base * mix(1.0, k, near);
		// a soft mottle of the skin's own colour (about 3 cm): a little redder and browner patches, never a new tone
		// (the micro map's slow sheen channel at a coarse scale, one texture read)
		float mot = (texture(skin_micro, uv * skin_micro_tile * 0.05 + vec2(0.11, 0.73)).z - 0.5) * skin_micro_on * near;
		c *= vec3(1.0 + mot * 0.07, 1.0 - mot * 0.02, 1.0 - mot * 0.05);
	}
	// older skin greys a little toward its own luma and gets spots where the sun reaches
	float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
	c = mix(c, vec3(l), 0.1 * age);
	// age spots: small (about 5 to 8 mm) and sparse, more of them with age, on the sunlit skin (only on older skin)
	if (age > 0.3 && near > 0.0) {
		float sp = skin_noise(p + vec3(3.1, 0.0, 1.7), 150.0);
		float sparse = skin_noise(p, 22.0);
		float spots = smoothstep(0.7, 0.76, sp) * smoothstep(0.62 - 0.12 * age, 0.72 - 0.12 * age, sparse) * smoothstep(0.3, 0.7, age) * (0.3 + 0.7 * tan_k);
		c *= mix(vec3(1.0), SKIN_SPOT, spots * near);
	}
	c *= mix(vec3(1.0), SKIN_TAN, clamp(tan_v * tan_k, 0.0, 1.0));
	c *= mix(vec3(1.0), SKIN_BLUSH, clamp(blush * blush_k, 0.0, 1.0));
	// young skin's sheen: the T zone oilier, the micro map breaking the highlight into patches; older skin drier
	rough = 0.58 - 0.12 * sheen_k + (mc.z - 0.5) * 0.22 * near + 0.08 * age;
	// the normal's bend for skin_normal: the detail map's pore and wrinkle normal (young skin part of it, old skin all
	// of it) and the micro map's, faded out by distance (no shimmer) and held under 0.85
	vec2 m = ((dt.ba * 2.0 - 1.0) * (0.45 + 0.5 * age) + mc.xy * 0.55) * step(0.5, skin_uv);
	float nb = 1.0 - smoothstep(skin_detail_far * 0.4, skin_detail_far * 0.8, dist);
	// the limbs keep a share of it (SKIN_LIMB_BEND), and a deep tone a little less again: on dark skin the light the
	// bent normal moves is mostly the sheen, which reads as hairs along the arm (P2-738)
	float lb = dot(base, vec3(0.2126, 0.7152, 0.0722));
	float keep = mix(1.0, SKIN_LIMB_BEND, limb) * mix(0.7, 1.0, smoothstep(0.03, 0.12, lb));
	bend = m * nb * keep * min(1.0, 0.85 / max(length(m), 1e-4));
	return c;
}

// The view space normal `n` bent by `bend` (skin_albedo), with a frame from the screen derivatives (no tangents on a
// skinned crowd body). `v` is VERTEX (view space).
vec3 skin_normal(vec3 n, vec3 v, vec2 uv, vec2 bend) {
	if (dot(bend, bend) < 1e-6) {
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
	vec3 p = t * inv * bend.x - b * inv * bend.y + n * sqrt(max(0.0, 1.0 - dot(bend, bend)));
	return normalize(p);
}

// A crowd body (P2-162): every person of one body and one detail level is an instance of a MultiMesh, skinned here
// from a texture of bone matrices (rig/crowd/<id>.res, built by tools/characters/crowd_build.mjs), so a street of
// people costs a few draw calls and no skeleton on the CPU. The pose is the same at every detail level: a person who
// changes level does not pop.
//   mesh      CUSTOM0 rest position (m, +Z front, +X the model's left) and the arm share (0 shoulder, 1 wrist),
//             CUSTOM1 four bind indices / 255, CUSTOM2 three weights and the body region / 8 (0 head, 1 torso,
//             2 hips, 3 arm, 4 hand, 5 leg, 6 foot)
//   instance  INSTANCE_CUSTOM (clip now, its phase offset, its cycles a second, the look row)
//             COLOR           (clip before, its phase offset, its cycles a second, the sim second the change began)
//   pose      phase = fract(offset + people_t * rate); row = clip start + phase * clip frames; the linear filter
//             blends the two keys. For BLEND_S after a change the clip before fades into the clip now.
// Clothes are painted from the rest pose as in rig/lead_look.gdshader, so nothing pokes through the body; each look
// is a row of look_tex (crowd_looks.gd, game/data/people/looks.json). A body with paint_albedo 1 shows its own
// texture instead (an owner model). Clean cloth and skin, no grime on people (STYLE_BIBLE.md "Characters").
shader_type spatial;
render_mode cull_back;

const float BLEND_S = 0.35;
const int MAX_CLIPS = 48;

uniform sampler2D bone_tex : filter_linear, repeat_disable;
uniform sampler2D look_tex : filter_nearest, repeat_disable;
uniform sampler2D albedo_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform vec2 bone_size = vec2(195.0, 1.0);
uniform vec2 clip_rows[48];
uniform float people_t = 0.0;
uniform float paint_albedo = 0.0;
// The tailor (stand-in mannequins only; an owner model keeps 1, 1, 1, 1 and 1, 0, 0): the library's mannequin is an
// athlete with ball joints. In the rest pose, before skinning: the upper arm and forearm are slimmed about the arm's
// axis, the chest is made shallower, the waist filled out so a shirt hangs straight, the legs slimmed, a belly added
// for the heavier builds, and every clothed part is pushed out along its normal by a cloth's thickness, which gives
// the sleeve end, the hem and the trouser bottom a real edge.
//   tailor_a   arm radius share, chest depth share, waist width share, leg radius share
//   tailor_b   cloth push of the top (m), of the bottom (m), -
//   rest_axes  the arm axis' height and depth, the leg axis' distance from the middle, the chest's middle depth
uniform vec4 tailor_a = vec4(1.0, 1.0, 1.0, 1.0);
uniform vec3 tailor_b = vec3(0.0, 0.0, 0.0);
uniform vec4 rest_axes = vec4(1.441, -0.066, 0.089, -0.02);
// Cloth is never paper white in the sun: its colours are taken down by this (skin and hair are not).
uniform float cloth_gain = 0.8;
// Night: a little of the lamp light the street gets is missing on thin bodies; the rim keeps the silhouette readable.
uniform float rim_gain = 0.25;

varying float region;
varying vec4 rest;
varying flat float look_row;

void pose_rows(float clip, float offset, float rate, vec4 bi, out float v) {
	int c = clamp(int(clip + 0.5), 0, MAX_CLIPS - 1);
	vec2 cr = clip_rows[c];
	float ph = fract(offset + people_t * rate);
	v = (cr.x + ph * cr.y + 0.5) / bone_size.y;
}

void sample_pose(float v, vec4 bi, vec4 w, out vec4 r0, out vec4 r1, out vec4 r2) {
	r0 = vec4(0.0);
	r1 = vec4(0.0);
	r2 = vec4(0.0);
	for (int k = 0; k < 4; k++) {
		if (w[k] <= 0.0) {
			continue;
		}
		float u = (bi[k] * 3.0 + 0.5) / bone_size.x;
		float du = 1.0 / bone_size.x;
		r0 += w[k] * textureLod(bone_tex, vec2(u, v), 0.0);
		r1 += w[k] * textureLod(bone_tex, vec2(u + du, v), 0.0);
		r2 += w[k] * textureLod(bone_tex, vec2(u + 2.0 * du, v), 0.0);
	}
}

void vertex() {
	vec4 ic = INSTANCE_CUSTOM;
	vec4 prev = COLOR;
	vec4 bi = floor(CUSTOM1 * 255.0 + 0.5);
	vec4 w = vec4(CUSTOM2.xyz, 0.0);
	w.w = max(0.0, 1.0 - w.x - w.y - w.z);
	region = floor(CUSTOM2.w * 255.0 / 32.0 + 0.5);
	rest = CUSTOM0;
	look_row = ic.w;
	float v;
	vec4 r0;
	vec4 r1;
	vec4 r2;
	pose_rows(ic.x, ic.y, ic.z, bi, v);
	sample_pose(v, bi, w, r0, r1, r2);
	float k = clamp((people_t - prev.w) / BLEND_S, 0.0, 1.0);
	if (k < 0.999) {
		float vb;
		vec4 q0;
		vec4 q1;
		vec4 q2;
		pose_rows(prev.x, prev.y, prev.z, bi, vb);
		sample_pose(vb, bi, w, q0, q1, q2);
		k = k * k * (3.0 - 2.0 * k);
		r0 = mix(q0, r0, k);
		r1 = mix(q1, r1, k);
		r2 = mix(q2, r2, k);
	}
	vec3 v0 = VERTEX;
	if (paint_albedo < 0.5) {
		int row = int(look_row + 0.5);
		float sleeve = texelFetch(look_tex, ivec2(0, row), 0).a;
		float hem = texelFetch(look_tex, ivec2(1, row), 0).a;
		float belly = texelFetch(look_tex, ivec2(9, row), 0).r;
		float y = rest.y;
		bool clothed = false;
		if (abs(region - 3.0) < 0.5) {
			float ka = 1.0 - (1.0 - tailor_a.x) * smoothstep(-0.02, 0.05, rest.w) * (1.0 - smoothstep(0.85, 1.0, rest.w));
			v0.y = rest_axes.x + (v0.y - rest_axes.x) * ka;
			v0.z = rest_axes.y + (v0.z - rest_axes.y) * ka;
			clothed = rest.w < sleeve - 0.004;
		} else if (region < 2.5 && region > 0.5) {
			float chest = smoothstep(1.2, 1.3, y) * (1.0 - smoothstep(1.44, 1.5, y));
			float waist = smoothstep(0.93, 1.0, y) * (1.0 - smoothstep(1.18, 1.3, y));
			v0.x *= mix(1.0, tailor_a.z, waist);
			v0.z = rest_axes.w + (v0.z - rest_axes.w) * mix(1.0, tailor_a.y * (rest.z > 0.04 ? 0.92 : 1.0), chest);
			float bump = smoothstep(0.92, 1.08, y) * (1.0 - smoothstep(1.12, 1.32, y));
			v0.z += belly * 0.07 * bump * smoothstep(-0.03, 0.06, rest.z);
			v0.x *= 1.0 + belly * 0.12 * bump;
			clothed = true;
		} else if (abs(region - 5.0) < 0.5) {
			float kl = 1.0 - (1.0 - tailor_a.w) * (1.0 - smoothstep(0.8, 0.9, y)) * smoothstep(0.1, 0.16, y);
			float lx = sign(rest.x) * rest_axes.z;
			v0.x = lx + (v0.x - lx) * kl;
			v0.z *= kl;
			clothed = y > 0.13;
		}
		if (clothed) {
			// the top over the bottom: its hem stands a little further out than the trousers under it
			float push = (y > hem || abs(region - 3.0) < 0.5) ? tailor_b.x : tailor_b.y;
			v0 += NORMAL * push;
		}
	}
	vec4 p = vec4(v0, 1.0);
	VERTEX = vec3(dot(r0, p), dot(r1, p), dot(r2, p));
	NORMAL = normalize(vec3(dot(r0.xyz, NORMAL), dot(r1.xyz, NORMAL), dot(r2.xyz, NORMAL)));
}

bool is_region(float r) {
	return abs(region - r) < 0.5;
}

vec4 look(int k) {
	return texelFetch(look_tex, ivec2(k, int(look_row + 0.5)), 0);
}

void fragment() {
	vec3 p = rest.xyz;
	float ax = abs(p.x);
	vec3 c;
	float rough = 0.88;
	if (paint_albedo > 0.5) {
		c = texture(albedo_tex, UV).rgb;
	} else {
		// the look row: 0 skin (a sleeve end), 1 hair (a hem height), 2 top (a hair line front), 3 top second colour
		// (a hair line back), 4 bottom (a top pattern), 5 shoes (a footwear), 6 scarf (a scarf kind), 7 accent
		// (a hair length down the back), 8 r face hair, g eye height, b bottom pattern, a collar
		vec4 l_skin = look(0);
		vec4 l_hair = look(1);
		vec4 l_top = look(2);
		vec4 l_top2 = look(3);
		vec4 l_bottom = look(4);
		vec4 l_shoes = look(5);
		vec4 l_scarf = look(6);
		vec4 l_accent = look(7);
		vec4 l_misc = look(8);
		vec3 skin = l_skin.rgb;
		vec3 hair = l_hair.rgb;
		l_top.rgb *= cloth_gain;
		l_top2.rgb *= cloth_gain;
		l_bottom.rgb *= cloth_gain;
		l_scarf.rgb *= cloth_gain;
		l_accent.rgb *= cloth_gain;
		float sleeve = l_skin.a;
		float hem = l_hair.a;
		float eye_y = l_misc.g;
		// the top's cloth: plain, fine vertical stripes, checks or a small print; a shirt has a placket and a collar
		vec3 top = l_top.rgb;
		float pat = l_bottom.a;
		if (pat > 0.5 && pat < 1.5) {
			top = mix(top, l_top2.rgb, step(0.5, fract(p.x * 42.0)) * 0.85);
		} else if (pat > 1.5 && pat < 2.5) {
			float cx = step(0.5, fract(p.x * 16.0));
			float cy = step(0.5, fract(p.y * 16.0));
			top = mix(top, l_top2.rgb, (cx + cy) * 0.42);
		} else if (pat > 2.5 && pat < 3.5) {
			// a small block print: dots on a half drop, quiet against the cloth
			vec2 q = vec2(p.x + p.z * 0.5, p.y) * 44.0;
			q.x += 0.5 * step(0.5, fract(q.y * 0.5));
			vec2 g = fract(q) - 0.5;
			top = mix(top, l_top2.rgb, (1.0 - smoothstep(0.16, 0.24, length(g))) * 0.55);
		}
		vec3 bottom = l_bottom.rgb;
		// a bottom pattern: 1 the paler seams and thighs of worn denim
		if (l_misc.b > 0.5 && p.y < hem) {
			bottom = mix(bottom, bottom * 1.25 + 0.03, smoothstep(0.35, 0.75, p.y) * (1.0 - smoothstep(0.75, 0.95, p.y)) * step(0.0, p.z) * 0.6);
		}
		c = top;
		if (is_region(0.0)) {
			// head and neck: hair above a hairline that drops from the brow to the nape
			float line = mix(l_top2.a, l_top.a, smoothstep(-0.03, 0.07, p.z));
			c = skin;
			rough = 0.62;
			if (p.y > line) {
				c = hair;
				rough = 0.7;
			}
			// long hair: down the neck at the back
			if (l_accent.a > 0.5 && p.z < -0.02 && p.y > l_accent.a) {
				c = hair;
				rough = 0.7;
			}
			if (p.z > 0.075) {
				// a simple face: brows, eyes (dark, no whites), the line of the mouth; nothing cartoon sized
				float ex = ax - 0.033;
				if ((ex * ex) / (0.012 * 0.012) + pow(p.y - eye_y, 2.0) / (0.0055 * 0.0055) < 1.0) { c = vec3(0.13, 0.09, 0.07); rough = 0.3; }
				if (abs(p.y - (eye_y + 0.022 - 0.08 * max(ax - 0.03, 0.0))) < 0.0035 && ax > 0.012 && ax < 0.052) c = hair;
				if (abs(p.y - (eye_y - 0.075)) < 0.0025 && ax < 0.021) c = skin * 0.62;
				if (l_misc.r > 0.5 && p.y > eye_y - 0.068 && p.y < eye_y - 0.055 && ax < 0.03) c = hair;
			}
			// a short beard: the jaw and chin under the mouth line
			if (l_misc.r > 1.5 && p.z > 0.0 && p.y < eye_y - 0.062 && p.y > eye_y - 0.135 && !(ax < 0.022 && p.y > eye_y - 0.085)) {
				c = mix(skin, hair, 0.6);
				rough = 0.75;
			}
		} else if (is_region(3.0) || is_region(4.0)) {
			c = skin;
			rough = 0.62;
			if (is_region(3.0) && rest.w < sleeve) {
				c = top;
				rough = 0.88;
				if (rest.w > sleeve - 0.05 && sleeve < 0.9) c = top * 0.82;
			}
		} else if (is_region(6.0) && p.y > 0.115) {
			// the mannequin's foot part reaches up the shin: above the ankle it is the trouser leg
			c = bottom;
		} else if (is_region(6.0)) {
			c = l_shoes.rgb;
			if (l_shoes.a > 0.5) {
				// sandals or slippers: the foot shows, a sole and one or two straps
				c = skin;
				rough = 0.62;
				bool strap = (p.y < 0.085 && abs(p.z - 0.06) < 0.025) || p.y < 0.035;
				if (strap) { c = l_shoes.rgb; rough = 0.8; }
			}
		} else {
			// torso, hips and legs (the hips' sides follow the thigh bones): the top above its hem, the bottom below
			c = p.y > hem ? top : bottom;
			if (p.y > hem && p.y < hem + 0.012) c = top * 0.8;
			bool trunk = is_region(1.0) || is_region(2.0);
			if (trunk && l_misc.a > 0.5 && p.y > hem) {
				// a shirt: the placket down the front with its buttons, the collar's two points
				if (p.z > 0.0 && ax < 0.012) c = top * 0.86;
				if (p.z > 0.0 && ax < 0.006 && fract(p.y * 11.0) < 0.12) c = top * 0.55;
				if (p.z > 0.02 && p.y > 1.4 && ax < 0.07 && p.y < 1.47 - ax * 0.7) c = top * 0.9 + 0.04;
			}
			if (trunk && l_misc.a > 1.5 && p.y > 1.425 && p.z > 0.03 && ax < 0.06 - (1.49 - p.y) * 0.75) {
				// a round or V neck shows the skin under the throat
				c = skin;
				rough = 0.62;
			}
		}
		// long hair down the upper back
		if (l_accent.a > 0.5 && is_region(1.0) && p.z < -0.03 && p.y > l_accent.a && ax < 0.085 - (1.5 - p.y) * 0.08) {
			c = hair;
			rough = 0.7;
		}
		// a scarf: 1 a checked gamchha over the left shoulder, 2 a dupatta over both shoulders falling down the
		// front, 3 a stole round the neck
		float sk = l_scarf.a;
		bool upper = is_region(1.0) || (is_region(3.0) && rest.w < 0.12);
		if (sk > 0.5 && sk < 1.5 && upper && p.x > 0.07 && p.x < 0.19 && p.y > 1.1) {
			float kk = mod(floor(p.y * 26.0) + floor((p.x + p.z) * 26.0), 2.0);
			c = kk < 1.0 ? l_scarf.rgb : l_accent.rgb;
			rough = 0.9;
		} else if (sk > 1.5 && sk < 2.5 && upper) {
			// a dupatta worn round the neck: across the back of the shoulders, its two ends straight down the front
			bool ends = p.z > 0.0 && ax > 0.045 && ax < 0.105 && p.y > 1.0;
			bool back = p.z <= 0.0 && p.y > 1.38 && ax < 0.17;
			bool top_of = p.y > 1.45 && ax > 0.03 && ax < 0.14;
			if (ends || back || top_of) {
				c = l_scarf.rgb * (0.9 + 0.1 * step(0.5, fract(p.y * 36.0 + ax * 20.0)));
				if (ends && p.y < 1.03) c *= 0.8;
				rough = 0.9;
			}
		} else if (sk > 2.5 && (is_region(0.0) || is_region(1.0)) && p.y > 1.4 && p.y < 1.5) {
			c = l_scarf.rgb;
			rough = 0.9;
		}
	}
	ALBEDO = c;
	ROUGHNESS = rough;
	SPECULAR = 0.35;
	RIM = rim_gain;
	RIM_TINT = 0.5;
}

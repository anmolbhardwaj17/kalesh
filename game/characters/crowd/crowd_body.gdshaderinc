// A crowd body (P2-162): every person of one body and one detail level is an instance of a MultiMesh, skinned here
// from a texture of bone matrices (rig/crowd/<id>.res, built by tools/characters/crowd_build.mjs), so a street of
// people costs a few draw calls and no skeleton on the CPU. The pose is the same at every detail level: a person who
// changes level does not pop.
//   mesh      CUSTOM0 rest position (m, +Z front, +X the model's left) and the arm share (0 shoulder, 1 wrist),
//             CUSTOM1 four bind indices / 255, CUSTOM2 three weights and the body region / 8 (0 head, 1 torso,
//             2 hips, 3 arm, 4 hand, 5 leg, 6 foot, 7 a part of crowd_parts.gd: CUSTOM0.w is its code plus its share
//             along the part times 0.9: 1 skirt, 6 its inside, 2 bun, 3 braid, 4 nose, 5 ears; P2-650)
//   instance  INSTANCE_CUSTOM (clip now, its phase offset, its cycles a second, the look row)
//             COLOR           (clip before plus a quarter of the fade's seconds, its phase offset, its cycles a
//                             second, the sim second the change began)
//   pose      phase = fract(offset + people_t * rate); row = clip start + phase * clip frames; the linear filter
//             blends the two keys. After a change the clip before fades into the clip now over the change's own time
//             (P2-730, game/ai/people_life.gd BLEND; BLEND_S when none) on smoothstep, the player's xfade_ease curve.
//   head      (P2-730) gaze_tex row of the person (yaw before, yaw to, start second, seconds): the head and the neck
//             above head_band turn about the body's up (+ toward the model's left), eased, before the skinning, so
//             the head bone carries the turn; nose, ears, bun and braid turn with it.
// Clothes are painted from the rest pose as in rig/lead_look.gdshader, so nothing pokes through the body; each look
// is a row of look_tex (crowd_looks.gd, game/data/people/looks.json). A body with paint_albedo 1 shows its own
// texture instead (an owner model). Clean cloth and skin, no grime on people (STYLE_BIBLE.md "Characters").

#include "res://characters/skin.gdshaderinc"

const float BLEND_S = 0.35;
const int MAX_CLIPS = 48;

uniform sampler2D bone_tex : filter_linear, repeat_disable;
uniform sampler2D look_tex : filter_nearest, repeat_disable;
uniform sampler2D albedo_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform vec2 bone_size = vec2(195.0, 1.0);
// P2-702: 1 when the bone image holds a quaternion and a translation (w: the uniform scale) a bind, 2 texels, not the
// three rows of a 3 x 4 matrix (the MakeHuman bodies)
uniform float bone_quat = 0.0;
uniform vec2 clip_rows[48];
uniform float people_t = 0.0;
uniform sampler2D gaze_tex : filter_nearest, repeat_disable;
// the rest heights (m) where the head's turn starts (the neck's base) and is whole (the chin), and the turn's axis depth
uniform vec2 head_band = vec2(1.49, 1.57);
uniform float head_z = -0.02;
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
// P2-704: the skin layers' body numbers: the shoulder joint's rest height (m) and the body's rest height (m)
uniform vec2 skin_arm = vec2(1.43, 1.75);
// P2-704: the outfit's sleeve hem (crowd_skin.gd sleeve_hem): xy the arm's axis in (|x|, y) of the rest pose, z how far
// along it the sleeve reaches (all zero: none)
uniform vec3 skin_sleeve = vec3(0.0);
// P2-705: the brows and the lash line painted on a MakeHuman face (tools/characters/mh_face.mjs): face_mask's channels
// r, g, b one brow style each (look texel 11 a picks), a the lash line, over the crop face_crop (u, v, width, height)
// of the skin UV; face_on 1 on a MakeHuman body (crowd_skin.gd)
uniform sampler2D face_mask : hint_default_black, filter_linear_mipmap, repeat_disable;
uniform vec4 face_crop = vec4(0.0, 0.0, 1.0, 1.0);
uniform float face_on = 0.0;
// the iris centres on the MakeHuman eye's UV (the system asset's eye texture, two eyes on one map) and the iris radius
// (a little over the texture's, 0.106: in the dated Delhi portraits the iris fills more of the opening)
const vec2 IRIS_A = vec2(0.706, 0.295);
const vec2 IRIS_B = vec2(0.290, 0.707);
const float IRIS_R = 0.118;
// P2-705 round 2: the rest w of a dressed body's teeth (crowd_bake.gd SLOT_BASE 10 + slot 9; the tongue is 10 + 10)
const float SLOT_TEETH_W = 19.0;
// the catchlight: the sky's reflection on the wet eye, a fixed view space direction (up, a little left and toward the
// camera; low enough that the spot sits in the open eye, not under the lid) whose half vector picks the spot on the
// eyeball's normals; drawn as albedo, so the scene's light sets how bright it is (no glow at night)
const vec3 CATCH_L = vec3(-0.25, 0.22, 0.94);
// P2-706: the hair cards (crowd_hair.gdshader: this file with CROWD_HAIR, the hair surface of the near and mid levels,
// crowd_bake.gd _hair_lods). rest.w of a hair vertex is 10 + slot 11 + its style / 32 (game/data/people/hair.json);
// look texel 12: r the style the person wears, g how much of the card is cut (an elder's thinning hair). hair_tex:
// a layer a style (tools/characters/mh_hair.mjs: rgb the strand luma, 0.5 the mean; a the card's cut).
const float SLOT_HAIR_W = 21.0;
uniform sampler2DArray hair_tex : source_color, filter_linear_mipmap, repeat_enable;
// P2-707 round 2 (owner: the clothes looked like flat plastic): each garment's own pack maps (tools/characters/mh_cloth.mjs,
// a layer a garment in wardrobe.json order): r the painted luma over its median (0.5 the median: weave, seams, folds),
// g b the normal's x y (0.5 flat), a the painted occlusion. A garment vertex carries its layer + 1 in rest.w as
// layer / 32 over its slot (0: none, the code folds stay). The look row's colour tints it.
uniform sampler2DArray cloth_tex : filter_linear_mipmap, repeat_enable;
// P2-707 round 5 (owner: white blob shoes, cloth that lost its print and wash): the pack's own albedo, a layer a garment
// (tools/characters/mh_cloth.mjs cloth_albedo.png); cloth_uv's w is how much of it a garment draws (its cloth.keep),
// the look colour a subtle tint over it (CLOTH_TINT); a negative x (its metres a UV unit) marks a garment whose UV
// takes no pattern (a tee, trousers: plain)
uniform sampler2DArray cloth_albedo : source_color, filter_linear_mipmap, repeat_enable;
// P2-804 round 2: a CC0 dust scan (ambientCG Surface Imperfections 015, its opacity: crowd_skin.gd CLOTH_DUST) laid
// round the body in the rest pose: where the street's dust settles on the hems and shoes (white when unset: even dust)
uniform sampler2D cloth_dust : hint_default_white, filter_linear_mipmap, repeat_enable;
const float CLOTH_TINT = 0.3;
uniform float cloth_on = 0.0;
// how far the pack's relief bends the normal
const float CLOTH_BEND = 0.9;
// P2-707 round 3 (owner on dress_close_mh_male_o6m_front: stripes "pasted flat and perfectly straight down the body"):
// a garment's pattern lies in its own UV, so it bends with the cut and breaks at the seams. A layer each
// (tools/characters/mh_cloth.mjs, cloth_array.json): x the metres one UV unit spans on the cloth, yz the UV direction
// the garment's up runs in (stripes run along it).
uniform vec4 cloth_uv[32];
// P2-712 run 3: the body's cloth layer offset (bodies.json clothBase, tools/characters/mh_dress.mjs clothBase)
uniform float cloth_base = 0.0;
// a white cloth in sun keeps its folds: the tinted cloth's luma is held under this
const float CLOTH_LUMA_MAX = 0.6;

// a filtered square wave of period 1 (1 on half of it), grey where a period is under about two pixels
float cloth_wave(float x) {
	float w = max(fwidth(x), 1e-4);
	float s = clamp((abs(fract(x) - 0.5) - 0.25) / w + 0.5, 0.0, 1.0);
	return mix(s, 0.5, smoothstep(0.35, 0.7, w));
}

// the top's pattern on a garment (pat as the look row's: 1 stripes, 2 checks, 3 a small print), in its UV (cloth_uv)
vec3 cloth_pattern(vec3 a, vec3 b, float pat, vec2 uv, vec4 cu) {
	if (cu.x < 0.0) {
		return a;
	}
	vec2 up = normalize(cu.yz + vec2(0.0, 1e-4));
	vec2 q = uv * cu.x;
	float along = dot(q, up);
	float across = dot(q, vec2(up.y, -up.x));
	if (pat > 0.5 && pat < 1.5) {
		return mix(a, b, cloth_wave(across * 42.0) * 0.7);
	} else if (pat > 1.5 && pat < 2.5) {
		return mix(a, b, (cloth_wave(across * 16.0) + cloth_wave(along * 16.0)) * 0.42);
	} else if (pat > 2.5 && pat < 3.5) {
		vec2 g2 = vec2(across, along) * 44.0;
		g2.x += 0.5 * step(0.5, fract(g2.y * 0.5));
		vec2 g = fract(g2) - 0.5;
		float fw = max(fwidth(g2.x), fwidth(g2.y));
		float dot_k = (1.0 - smoothstep(0.16 - fw, 0.24 + fw, length(g))) * (1.0 - smoothstep(0.3, 0.7, fw));
		return mix(a, b, dot_k * 0.55 + smoothstep(0.3, 0.7, fw) * 0.04);
	}
	return a;
}
// P2-706 round 2: the top of a MakeHuman head in its rest (crowd_bake.gd _head_top; 0 on other bodies): the scalp under
// the hair is painted in the hair colour from it down to a hairline set by the head's size, so a far head (no hair
// cards) is not bald and no scalp shows between near cards. Look texel 12 b, a: the brows' natural colour (a linear
// luma, a 1 when set): dyed hair (henna) never recolours the brows or the lashes.
uniform float head_top = 0.0;
// P2-762: a style's finish (hair.json `fx`, crowd_looks.gd hair_fx), one a style: x how much the card's own fade at its
// tips is cut strand by strand (the strands outlast the gaps, so a hem tapers to fine ends, not hard shards), y how much
// the card fades along its length past z (a card with no fade of its own: a bob's blunt end), z where along the card
// (UV v, root 0, tip 1) the end begins, w how far the end curls in toward the neck (a bob's rounded back).
uniform vec4 hair_fx[16];

varying float region;
varying vec4 rest;
varying flat float look_row;

// P2-650: the parts' rest numbers (crowd_parts.gd SKIRT_TOP, SKIRT_LOW, the braid's lowest rest height)
const float SKIRT_TOP = 0.99;
const float SKIRT_LOW = 0.48;
const float BRAID_LOW = 1.2;

float part_code(float w) {
	return floor(w + 0.001);
}

float part_share(float w) {
	return clamp((w - floor(w + 0.001)) / 0.9, 0.0, 1.0);
}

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
		float du = 1.0 / bone_size.x;
		if (bone_quat > 0.5) {
			float uq = (bi[k] * 2.0 + 0.5) / bone_size.x;
			vec4 q = normalize(textureLod(bone_tex, vec2(uq, v), 0.0));
			vec4 tr = textureLod(bone_tex, vec2(uq + du, v), 0.0);
			float s = tr.w;
			float xx = q.x * q.x;
			float yy = q.y * q.y;
			float zz = q.z * q.z;
			float xy = q.x * q.y;
			float xz = q.x * q.z;
			float yz = q.y * q.z;
			float wx = q.w * q.x;
			float wy = q.w * q.y;
			float wz = q.w * q.z;
			r0 += w[k] * vec4(s * (1.0 - 2.0 * (yy + zz)), s * 2.0 * (xy - wz), s * 2.0 * (xz + wy), tr.x);
			r1 += w[k] * vec4(s * 2.0 * (xy + wz), s * (1.0 - 2.0 * (xx + zz)), s * 2.0 * (yz - wx), tr.y);
			r2 += w[k] * vec4(s * 2.0 * (xz - wy), s * 2.0 * (yz + wx), s * (1.0 - 2.0 * (xx + yy)), tr.z);
			continue;
		}
		float u = (bi[k] * 3.0 + 0.5) / bone_size.x;
		r0 += w[k] * textureLod(bone_tex, vec2(u, v), 0.0);
		r1 += w[k] * textureLod(bone_tex, vec2(u + du, v), 0.0);
		r2 += w[k] * textureLod(bone_tex, vec2(u + 2.0 * du, v), 0.0);
	}
}

// P2-715: the dupatta's sway (m, rest axes: +Z front, +Y up) at rest point `r` of a body `h` m tall walking at `rate`
// cycles a second, at walk phase `ph`. The cloth mask: nothing at the shoulder (0.8 h), the whole swing at the hanging
// ends (0.5 h), squared (a pendulum's ends move most); the front U swings a third as much. At a walk (rate over
// SWAY_RATE) the ends trail out from the body (back behind, front forward: never into it) pulsing twice a stride, and
// swing sideways with the hips once a stride: SWAY_TRAIL m plus SWAY_SIDE m either way at the ends. Standing: none.
const float SWAY_RATE = 0.6;
const float SWAY_TRAIL = 0.035;
const float SWAY_SIDE = 0.018;
vec3 dupatta_sway(vec3 r, float h, float rate, float ph) {
	float m = clamp((0.8 * h - r.y) / (0.3 * h), 0.0, 1.0);
	m *= m * (r.z > 0.0 ? 0.33 : 1.0);
	float walk = smoothstep(SWAY_RATE, SWAY_RATE + 0.25, rate);
	float a = m * walk;
	float out_z = a * SWAY_TRAIL * (0.55 + 0.45 * sin(ph * 12.566371));
	return vec3(a * SWAY_SIDE * sin(ph * 6.283185), 0.0, r.z > 0.0 ? out_z : -out_z);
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
	float prev_clip = floor(prev.x + 0.001);
	float blend_s = (prev.x - prev_clip) * 4.0;
	float k = clamp((people_t - prev.w) / (blend_s > 0.04 ? blend_s : BLEND_S), 0.0, 1.0);
	if (k < 0.999) {
		float vb;
		vec4 q0;
		vec4 q1;
		vec4 q2;
		pose_rows(prev_clip, prev.y, prev.z, bi, vb);
		sample_pose(vb, bi, w, q0, q1, q2);
		k = k * k * (3.0 - 2.0 * k);
		r0 = mix(q0, r0, k);
		r1 = mix(q1, r1, k);
		r2 = mix(q2, r2, k);
	}
	vec3 v0 = VERTEX;
	bool hidden = false;
#ifdef CROWD_HAIR
	// P2-706: a hair style the look does not wear: every vertex on one point (P2-650)
	hidden = abs((rest.w - SLOT_HAIR_W) * 32.0 - texelFetch(look_tex, ivec2(12, int(look_row + 0.5)), 0).r) > 0.5;
	// P2-762: the end of a style curls in toward the neck (fx.w, a bob's back rounded, not a square slab) and up a little
	vec4 hfx = hair_fx[clamp(int(floor((rest.w - SLOT_HAIR_W) * 32.0 + 0.5)), 0, 15)];
	if (hfx.w > 0.0) {
		float ce = smoothstep(hfx.z - 0.3, 1.0, UV.y);
		ce *= ce * hfx.w;
		v0.x *= 1.0 - ce;
		v0.z = head_z + (v0.z - head_z) * (1.0 - ce);
		v0.y += ce * 0.12;
		// P2-793: the back of the style swells out over the back of the skull between the crown and the curl, so a
		// bob reads as a rounded mass from behind, not a flat shell (critic: "back is still a smooth shell")
		float back = smoothstep(0.0, 0.05, head_z - v0.z);
		float mid = sin(3.14159 * clamp(UV.y / max(hfx.z + 0.15, 0.3), 0.0, 1.0));
		v0.z -= back * mid * hfx.w * 0.05;
		// and its lower part comes in toward the neck at the sides, so the outline from behind is a rounded U, not a
		// square box with a blunt flat hem (from the temples, 10 cm under the crown, to the hem, 20 cm under it: at most
		// 0.6 x curl narrower)
		float low = smoothstep(head_top - 0.1, head_top - 0.21, v0.y);
		v0.x *= 1.0 - low * back * hfx.w * 0.6;
	}
#endif
	// P2-705 round 2: the teeth and tongue (dressed slots 9 and 10) sit 5 mm further back and 1.5 mm lower than the
	// fit, deeper in the lips' shade (a crowd mouth never opens; the slit's colour is set in fragment())
	if (rest.w > SLOT_TEETH_W - 0.5 && rest.w < SLOT_TEETH_W + 1.5) {
		v0.z -= 0.005;
		v0.y -= 0.0015;
	}
	// a dressed MakeHuman body (rest.w 10 + its slot, P2-703) wears real garments: no tailor, no painted hem
	if (paint_albedo < 0.5 && rest.w < 9.5) {
		int row = int(look_row + 0.5);
		float sleeve = texelFetch(look_tex, ivec2(0, row), 0).a;
		float hem = texelFetch(look_tex, ivec2(1, row), 0).a;
		vec4 l9 = texelFetch(look_tex, ivec2(9, row), 0);
		float belly = l9.r;
		float y = rest.y;
		bool clothed = false;
		if (region > 6.5) {
			// a part (P2-650): a long top's skirt cut to the look's hem, a bun or a braid when the look wears one
			float code = part_code(rest.w);
			float t = part_share(rest.w);
			if (code == 1.0 || code == 6.0) {
				hidden = hem > 0.83;
				float hm = max(hem, SKIRT_LOW);
				float len = (SKIRT_TOP - hm) / (SKIRT_TOP - SKIRT_LOW);
				v0.y = mix(SKIRT_TOP, hm, t);
				// a short hem flares less: the ring comes in toward the body's axis
				float k = 1.0 - 0.16 * t * (1.0 - len);
				v0.x *= k;
				v0.z = -0.005 + (v0.z + 0.005) * k;
				// a heavier build's belly carries the top of the skirt forward
				v0.z += belly * 0.03 * (1.0 - t) * smoothstep(-0.02, 0.06, v0.z);
				v0.x *= 1.0 + belly * 0.08 * (1.0 - t);
			} else if (code == 2.0) {
				hidden = abs(l9.g - 1.0) > 0.5;
			} else if (code == 3.0) {
				hidden = abs(l9.g - 2.0) > 0.5;
				float eye = texelFetch(look_tex, ivec2(8, row), 0).g;
				float end = clamp(texelFetch(look_tex, ivec2(7, row), 0).a, BRAID_LOW, 1.46);
				v0.y = mix(eye - 0.07, end, t) - (t > 0.999 ? 0.02 : 0.0);
			}
		} else if (region < 0.5) {
			// hair stands off the scalp above the hairline (look texel 9 alpha: its thickness), easing in over 2 cm
			float line = mix(texelFetch(look_tex, ivec2(3, row), 0).a, texelFetch(look_tex, ivec2(2, row), 0).a, smoothstep(-0.03, 0.07, rest.z));
			v0 += NORMAL * l9.a * smoothstep(line, line + 0.02, y);
		} else if (abs(region - 3.0) < 0.5) {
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
			bool top = y > hem || abs(region - 3.0) < 0.5;
			float push = top ? tailor_b.x : tailor_b.y;
			// the legs' cut (look texel 9 blue): 0 fitted, 1 straight trousers, 2 a loose salwar or pyjama gathered
			// at the ankle (P2-650: the mannequin's legs read as tights)
			if (!top && abs(region - 5.0) < 0.5) {
				push += l9.b > 1.5 ? 0.03 * smoothstep(0.14, 0.4, y) : (l9.b > 0.5 ? 0.011 * smoothstep(0.12, 0.2, y) : 0.0);
			}
			v0 += NORMAL * push;
		}
	}
	// the head layer (P2-730): the head, the face's parts and the hair's turn by the share of the neck they sit on
	float hw = 0.0;
	if (region < 0.5) {
		hw = smoothstep(head_band.x, head_band.y, rest.y);
#ifdef CROWD_HAIR
		// a braid or a ponytail below the chin turns with the head it hangs from
		hw = 1.0;
#endif
	} else if (region > 6.5) {
		float code = part_code(rest.w);
		hw = (code == 2.0 || code == 4.0 || code == 5.0) ? 1.0 : (code == 3.0 ? smoothstep(head_band.x - 0.1, head_band.y, v0.y) : 0.0);
	}
	if (hw > 0.0) {
		vec4 gz = texelFetch(gaze_tex, ivec2(int(look_row + 0.5), 0), 0);
		float kg = clamp((people_t - gz.z) / max(gz.w, 0.01), 0.0, 1.0);
		float yaw = mix(gz.x, gz.y, kg * kg * (3.0 - 2.0 * kg)) * hw;
		if (abs(yaw) > 0.001) {
			float cy = cos(yaw);
			float sy = sin(yaw);
			float dz = v0.z - head_z;
			v0 = vec3(v0.x * cy + dz * sy, v0.y, -v0.x * sy + dz * cy + head_z);
			NORMAL = vec3(NORMAL.x * cy + NORMAL.z * sy, NORMAL.y, -NORMAL.x * sy + NORMAL.z * cy);
		}
	}
	// P2-715: a dupatta (a dressed over garment, slot 4) sways as its wearer walks, no cloth simulation (DEFERRED.md
	// 'Cloth simulation'): dupatta_sway, its CPU twin game/characters/crowd/crowd_measure.gd dupatta_sway
	if (rest.w > 13.5 && rest.w < 14.5) {
		v0 += dupatta_sway(rest.xyz, head_band.x / 0.815, ic.z, fract(ic.y + people_t * ic.z));
	}
	vec4 p = vec4(v0, 1.0);
	VERTEX = vec3(dot(r0, p), dot(r1, p), dot(r2, p));
	if (hidden) {
		// a part the look does not wear: every vertex on one point, nothing is drawn
		VERTEX = vec3(0.0, 1.0, 0.0);
	}
	NORMAL = normalize(vec3(dot(r0.xyz, NORMAL), dot(r1.xyz, NORMAL), dot(r2.xyz, NORMAL)));
#ifdef CROWD_HAIR
	// P2-762: the strand direction for the sheen, smooth over the head (a card's own UV turns from card to card and
	// a screen derivative is flat a triangle, both draw the light in facets): from the crown out and down, posed
	vec3 sd = v0 - vec3(0.0, head_top - 0.03, head_z - 0.03);
	sd.y = min(sd.y, 0.0) - 0.06;
	// P2-793: on the crown the radial direction runs out (straight down, across the normal), and the sheen drew one
	// highlight dot there: the crown's strands lie back from the brow
	sd.z -= 0.035;
	sd = normalize(sd);
	BINORMAL = normalize(vec3(dot(r0.xyz, sd), dot(r1.xyz, sd), dot(r2.xyz, sd)));
	TANGENT = normalize(cross(BINORMAL, NORMAL));
#endif
}

bool is_region(float r) {
	return abs(region - r) < 0.5;
}

vec4 look(int k) {
	return texelFetch(look_tex, ivec2(k, int(look_row + 0.5)), 0);
}

// P2-704: the person's skin (skin.gdshaderinc) with this body's masks. Tan: the face and neck, the hands and the arm
// under the sleeve: on a dressed MakeHuman body 2.2 cm down the arm past its outfit's own sleeve hem (skin_sleeve,
// crowd_skin.gd sleeve_hem: across the arm's axis), so an even pale band shows under the hem and the line under it;
// on a mannequin a little above the elbow (the arm share rest.w). A soft 6 mm edge. Blush: the cheeks, the lips and
// the ears; sheen: the forehead and the nose (the T zone), by the head's rest place (eyes about 0.92 of the rest height).
vec3 skin_of(vec3 base, vec4 lay, vec2 uv, float dist, out float rough, out vec2 bend) {
	vec3 p = rest.xyz;
	float h = skin_arm.y;
	float tan_k = 0.0;
	float blush_k = 0.0;
	float sheen_k = 0.0;
	// P2-793: the tan of the face and neck fades down the neck onto the chest by height, the same on both sides of the
	// head and torso regions' border: the border follows triangles (a region is a per vertex value), so the 35 percent
	// tan stopping at it drew angular dark patches on the neck and the chest in a scoop neck (critic: crowd_man_a "dark
	// crease patches on neck and chest that look like stains")
	float neck_tan = smoothstep(h * 0.75, h * 0.845, p.y);
	if (is_region(0.0)) {
		tan_k = neck_tan;
		float eye = h * 0.92;
		float ax = abs(p.x);
		float front = smoothstep(0.02, 0.06, p.z);
		vec2 ck = vec2((ax - 0.04) / 0.02, (p.y - (eye - 0.035)) / 0.024);
		float cheek = exp(-dot(ck, ck)) * front;
		vec2 lp = vec2(ax / 0.024, (p.y - (eye - 0.078)) / 0.01);
		float lips = exp(-dot(lp, lp) * 1.5) * front;
		float ears = smoothstep(0.062, 0.072, ax) * (1.0 - smoothstep(0.03, 0.045, abs(p.y - (eye - 0.02)))) * (1.0 - smoothstep(0.0, 0.03, -p.z - 0.02));
		blush_k = max(max(cheek, lips * 0.8), ears * 0.7);
		float brow = (1.0 - smoothstep(0.03, 0.06, ax)) * smoothstep(eye + 0.005, eye + 0.03, p.y) * (1.0 - smoothstep(eye + 0.06, eye + 0.09, p.y));
		float nose = (1.0 - smoothstep(0.008, 0.02, ax)) * smoothstep(eye - 0.06, eye - 0.03, p.y) * (1.0 - smoothstep(eye - 0.005, eye + 0.01, p.y));
		sheen_k = max(brow, nose) * front;
	} else if (is_region(4.0)) {
		tan_k = 1.0;
	} else if (is_region(1.0) || is_region(2.0)) {
		tan_k = neck_tan;
	} else if (is_region(3.0)) {
		if (rest.w > 9.5 && skin_sleeve.y < -0.1) {
			float along = dot(vec2(abs(p.x), p.y), skin_sleeve.xy);
			tan_k = smoothstep(skin_sleeve.z + 0.022, skin_sleeve.z + 0.028, along);
		} else {
			float share = rest.w < 9.5 ? rest.w : (skin_arm.x - p.y) / (0.24 * h);
			tan_k = smoothstep(0.46, 0.46 + 0.015 / (0.24 * h) * 2.0, share);
		}
	}
	// P2-738: the arms, hands, legs and feet keep only a share of the pore normal (skin.gdshaderinc SKIN_LIMB_BEND)
	float limb = (is_region(3.0) || is_region(4.0) || is_region(5.0) || is_region(6.0)) ? 1.0 : 0.0;
	return skin_albedo(base, uv, p, lay.g, lay.b, tan_k, lay.a, blush_k, sheen_k, limb, dist, rough, bend);
}

void fragment() {
#ifdef CROWD_HAIR
	// P2-706: the strand detail in the look's hair colour (texel 1), cut by the card's alpha (alpha scissor, no blend);
	// a mip's softened cut is sharpened by its screen rate so the far cards keep their coverage and do not shimmer
	float style = floor((rest.w - SLOT_HAIR_W) * 32.0 + 0.5);
	vec4 t = texture(hair_tex, vec3(UV, style));
	float thin = look(12).g;
	float strand = clamp(t.r * 2.0, 0.0, 2.0);
	vec4 fx = hair_fx[clamp(int(style), 0, 15)];
	// P2-762: the tips. Where the card fades (its own alpha under 1, or past fx.z along the card) the bright strands
	// outlast the dark gaps between them, so the end thins to fine strands instead of the hard jagged cut a scissor of
	// the fade draws (round 2 of P2-706: the long open hair's hem lay on the dress as shards)
	// a clump's length along the hem jitters (clumps of strands across the card, UV u), so the end is not one line
	float clump = 0.5 + 0.5 * sin(UV.x * 230.0) * sin(UV.x * 67.0 + 1.3);
	float tip = (1.0 - smoothstep(0.42 + 0.2 * clump, 1.0, t.a)) * fx.x;
	float end = smoothstep(fx.z + 0.1 * clump, 0.97, UV.y) * fx.y;
	float sk = clamp((strand - 0.2) * 0.95, 0.0, 1.35);
	// round 3: the strands over their own blurred mip (the map's broad painted bands taken out): a card's end is cut
	// strand by strand by these, so the bob's hem breaks into fine ends instead of a smooth blunt edge (critic:
	// "smooth blunt edge, no strands") and no band of the map leaves a clump standing
	float band = textureLod(hair_tex, vec3(UV, style), 5.0).r;
	float fine = clamp((t.r - band) * 2.0 + 1.0, 0.0, 2.0);
	float skf = clamp((fine - 0.2) * 0.95, 0.0, 1.35);
	float a = t.a * mix(1.0, sk, tip) - 0.22 * tip * tip - end * (1.15 - 0.8 * skf);
	// P2-793: flyaways. Where the view grazes the outer cards (the outline of the head) the gaps between the strands
	// open, so the outline breaks into loose strands, not a moulded cap's clean edge (critic: "no flyaways")
	float edge = smoothstep(0.82, 0.98, 1.0 - abs(dot(NORMAL, VIEW)));
	a -= edge * (1.25 - skf) * 0.42;
	float fw = max(fwidth(a), 1e-3);
	a = clamp((a - 0.5 - thin) / fw * 0.5 + 0.5, 0.0, 1.0);
	vec3 hc = look(1).rgb;
	float hl = dot(hc, vec3(0.2126, 0.7152, 0.0722));
	// P2-762 round 3: how light the colour is (grey 0.18, white 0.42 linear; black, brown and henna about 0). The pack
	// maps carry broad painted bands of light and dark across the strands; on black hair they read as sheen, on grey
	// and white they read as marble blotches (critic: "marble blotches on the side", "bluish blotches read dirty"), so
	// a light colour takes only the strands (the map over its own blurred mip) and its value comes from the strands
	// themselves: salt and pepper, a share of strands still dark, more of them in grey than in white
	float light_k = smoothstep(0.08, 0.2, hl);
	// the strands themselves (the map over its blurred mip) carry the detail: on dark hair beside the map's bands
	// (they read as sheen there), on a light colour alone, with a darker low end, so its darker strands read as the
	// pepper of salt and pepper hair, strand by strand along the map's own strands (a mip of it is its mean: no
	// shimmer far off) (critic: the bob "smooth blunt edge, no strands")
	float sv = mix(mix(strand, fine, 0.5), fine, light_k);
	float sc = mix(smoothstep(0.2, 1.8, sv), smoothstep(0.55, 1.45, sv), light_k);
	// slight value variation from card to card and along the length (one colour pot reads as a moulded shell); a
	// light colour keeps it smaller (a broad patch on white reads as dirt)
	float vary = 1.0 + (0.07 * sin(UV.x * 41.0 + UV.y * 5.0) + 0.04 * sin(UV.x * 113.0 - UV.y * 17.0)) * (1.0 - 0.6 * light_k);
	// P2-793: white keeps less of the strands' contrast than grey (its map's strands read as a ripple, critic: "white
	// is slightly wavy, a ripple pattern"); grey keeps its salt and pepper
	float white_k = smoothstep(0.26, 0.4, hl);
	sc = mix(sc, 0.5 + (sc - 0.5) * 0.55, white_k);
	float lo = mix(0.5, 0.74, white_k);
	float hi = mix(1.45, mix(1.18, 1.1, white_k), light_k);
	vec3 base = hc;
	// a dyed colour (henna, texel 12 b its wearer's natural luma, set apart from the drawn one) grows out at the
	// root: the first stretch of each card keeps the natural colour (critic: "no root fade", "no roots")
	float nat = look(12).b;
	float dyed = look(12).a > 0.5 ? smoothstep(0.015, 0.035, abs(nat - hl)) : 0.0;
	float root = (1.0 - smoothstep(0.03, 0.09 + 0.03 * clump, UV.y)) * dyed;
	base = mix(base, vec3(nat) * vec3(0.98, 1.0, 1.03), root);
	ALBEDO = base * mix(lo, hi, sc) * vary;
	ALPHA = a;
	ALPHA_SCISSOR_THRESHOLD = 0.5;
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
	// P2-762: the strand sheen: the specular lobe stretched across the strands (Godot's anisotropy stretches along
	// TANGENT; the strand direction is set in vertex(), smooth over the head), so the light lies on the hair as a soft
	// band, the sheen of oiled Delhi hair, not the flat matte of round 2; kept low so the sky does not paint it blue
	vec3 along = normalize(BINORMAL - NORMAL * dot(BINORMAL, NORMAL) + vec3(0.0, 1e-4, 0.0));
	// P2-793: the strands' own normals. Each strand is a round fibre and each clump of them is turned a little from
	// its neighbour, so the sheen breaks into strands and clumps, not one smooth band and a dot on a moulded cap
	// (critic: black hair "a smooth moulded helmet", "one root gloss band"): the normal tilts across the strands by
	// the strand map over its mip (a bright strand one way, a gap the other) and by the map's broad bands (the
	// clumps). Both values are already read above: no texture fetch is added, a few ALU per hair pixel.
	vec3 across = normalize(cross(along, NORMAL));
	float tilt = (fine - 1.0) * 0.55 + (band - 0.5) * 0.6 + 0.12 * sin(UV.x * 57.0 + UV.y * 9.0);
	NORMAL = normalize(NORMAL + across * tilt * (1.0 - 0.5 * light_k));
	BINORMAL = along;
	TANGENT = normalize(cross(along, NORMAL));
	ANISOTROPY = 0.5;
	// round 3: oil at the roots (Delhi hair is oiled: the first stretch of a card is a little glossier than its
	// lengths), a wear the critic missed ("clean, no oil or dust")
	float oil = 1.0 - smoothstep(0.0, 0.35, UV.y);
	ROUGHNESS = mix(0.46, 0.64, smoothstep(0.6, 1.4, strand)) - 0.08 * oil;
	// the thinning tips catch less of it (round 1 lit the long hem in the low sun like bleached ends); a light colour
	// takes a little more (its albedo outweighs the sky's blue in it; critic: grey and white "flat at day")
	SPECULAR = mix(0.22, 0.32, light_k) * (1.0 - 0.7 * max(tip, end));
	// P2-793: the gloss lies on the strands, not between them (the gaps are matte): dark hair's sheen in streaks
	SPECULAR *= mix(mix(0.3, 1.15, smoothstep(0.55, 1.45, fine)), 1.0, light_k);
	// round 3: the strands' edge (critic: "dark mass at day", "hair still dark at day"): where the view grazes the
	// hair, a pixel holds the lit sides of many strands and the light they scatter forward, so the outline reads
	// lighter than the mass (a sheen lobe, as on cloth; it scales with the light that reaches it, none at night)
	float graze = 1.0 - abs(dot(NORMAL, VIEW));
	ALBEDO *= 1.0 + 0.8 * graze * graze * graze * (1.0 - light_k);
	if (!FRONT_FACING) {
		// the inside of the hair (a card's back face, toward the neck) sits in its own shade: no sky sheen on it
		SPECULAR = 0.1;
		AO = 0.45;
		AO_LIGHT_AFFECT = 0.3;
	}
	RIM = rim_gain * 1.1;
	RIM_TINT = 0.45;
#else
	vec3 p = rest.xyz;
	float ax = abs(p.x);
	vec3 c;
	float rough = 0.88;
	bool skin_px = false;
	// P2-705 round 2: the face parts set their own specular and rim (the mouth's inside takes none: its glints read
	// as a speckle in the closed lips' slit)
	float spec = 0.35;
	vec2 cloth_bend = vec2(0.0);
	float rim_k = rim_gain;
	// P2-705: the painted brow and lash line (0..1), laid over the skin after its layers
	float brow_k = 0.0;
	float lash_k = 0.0;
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
		// P2-704: the plain tone here; the skin layers (skin.gdshaderinc) go on below, only on the skin's own pixels
		float skin_rough = 0.6;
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
		// cloth is never flat (P2-650): soft folds that run down from the chest, the waist and the knee
		float fold = 0.5 + 0.5 * sin(atan(p.x, p.z + 0.005) * 9.0 + p.y * 7.0 + sin(p.y * 31.0 + p.x * 40.0) * 0.8);
		float fold_k = 0.09 * fold * fold;
		c = top;
		bool skirt_on = hem < 0.83;
		// P2-703: a dressed MakeHuman body (tools/characters/mh_dress.mjs): rest.w is 10 plus the vertex's wardrobe slot
		// (game/data/people/wardrobe.json slots: 0 skin, 1 top, 2 bottom, 3 feet, 4 over, 5 head, 6 hand); each garment
		// takes its look channel, the skin its tone; the head keeps the painted hair and face below
		float slot = rest.w > 9.5 ? floor(rest.w - 9.5) : -1.0;
		bool dressed = slot > -0.5;
		// P2-709: a v1 Indian wear look (a kurta or a kurti: hem under 0.83, in the mannequin's 1.75 m rest) on a dressed
		// row keeps its length: the top's cloth runs down over the trousers to the hem, scaled to this body's height
		// (head_band is 0.815 of it), with the kurta's shade on the trousers just under it (until P2-714, P2-715)
		float kurta_y = hem * (head_band.x / 0.815) / 1.75;
		bool kurta = dressed && skirt_on && slot > 1.5 && slot < 2.5 && p.y > kurta_y;
		float under = dressed && skirt_on && slot > 1.5 && slot < 2.5 ? 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.05, kurta_y - p.y)) : 1.0;
		if (dressed && !(slot < 0.5 && is_region(0.0))) {
			if (slot < 0.5) {
				c = skin;
				rough = skin_rough; skin_px = true;
			} else if (slot > 3.5 && slot < 4.5) {
				// P2-715: an over garment (the dupatta) in the look's scarf colour
				c = l_scarf.rgb * (1.0 - fold_k);
			} else if (slot < 1.5) {
				c = top * (1.0 - fold_k);
			} else if (slot < 2.5) {
				c = kurta ? top * (1.0 - fold_k) : bottom * (1.0 - fold_k * 0.7) * under;
			} else if (slot < 3.5) {
				c = l_shoes.rgb;
				rough = 0.8; skin_px = false;
			}
			// P2-707 round 2: a garment with its pack maps: the look's colour times the painted detail and occlusion
			// (no code folds), the pack's relief on the normal, matte cloth (no plastic sheen)
			float cl = floor((rest.w - 10.0 - slot) * 32.0 + 0.5);
			// P2-712 run 3: an outfit whose layers run past 15 carries them less its base (bodies.json clothBase)
			cl += cl > 0.5 ? cloth_base : 0.0;
			if (cloth_on > 0.5 && slot > 0.5 && slot < 4.5 && cl > 0.5) {
				vec4 ct = texture(cloth_tex, vec3(UV, cl - 1.0));
				vec3 plain = slot > 3.5 ? l_scarf.rgb : slot < 1.5 || kurta ? cloth_pattern(l_top.rgb, l_top2.rgb, pat, UV, cloth_uv[clamp(int(cl) - 1, 0, 31)]) : (slot < 2.5 ? bottom * under : l_shoes.rgb);
				// round 2b: a second cloth (the office shirt's tie, mh_cloth.mjs SECOND_A in the alpha) in the look's
				// scarf colour, without the shirt's pattern
				float second = 1.0 - smoothstep(0.04, 0.09, ct.a);
				plain = mix(plain, l_scarf.rgb, second);
				// P2-804 (critic on bench p1 at 22:00: the white kurta near its day brightness, the brightest thing in the
				// street): the cap falls with the night's cloth_gain (0.8 day, 0.5 night: 0.6 by day, 0.3 at night), so
				// only a pale cloth is held down; a dark or mid cloth is under it either way
				plain *= min(1.0, CLOTH_LUMA_MAX * pow(cloth_gain / 0.8, 1.5) / max(dot(plain, vec3(0.2126, 0.7152, 0.0722)), 1e-3));
				c = plain * clamp(ct.r * 2.0, 0.5, 1.5) * mix(1.0, mix(ct.a, 1.0, second), 0.8);
				// round 5: the pack's own albedo, the look colour a subtle tint over it (its hue, not its value)
				vec4 cu = cloth_uv[clamp(int(cl) - 1, 0, 31)];
				if (cu.w > 0.001) {
					vec3 pack = texture(cloth_albedo, vec3(UV, cl - 1.0)).rgb;
					vec3 tint = mix(vec3(1.0), plain / max(max(plain.r, max(plain.g, plain.b)), 1e-3), CLOTH_TINT);
					c = mix(c, pack * tint, cu.w);
				}
				cloth_bend = (ct.gb - 0.5) * 2.0 * CLOTH_BEND * (1.0 - smoothstep(4.0, 12.0, length(VERTEX)));
				rough = slot > 2.5 && slot < 3.5 ? 0.75 : 0.95;
				// P2-804 round 2 (critic: 'still a soft satin sheen on the shoulder by day'): cotton's specular lower
				// (0.2 drew a broad grazing lobe on the sun side of the shoulder) and a fainter rim
				spec = slot < 2.5 ? 0.1 : 0.2;
				// P2-804 (critic on bench p1: 'a pale mint satin with a soft sheen'): the body's rim (rim_gain) on a
				// mapped garment drew that sheen round its edges; cotton keeps a faint one (no extra per pixel cost)
				rim_k = slot < 2.5 ? rim_gain * 0.15 : rim_k;
			}
			// P2-804 round 2 (critic: 'spotless: no dust on the pyjama hem, sandals or kurta; the photo is dusty'): the
			// street's dust where the feet kick it up, by height in the rest pose (scaled to this body): a shoe all over
			// (most at the sole), a bottom's lowest 22 cm, a long top's (a kurta's) lowest 14 cm above the knee. The
			// dust's own colour (a dry tan grey, by the cloth gain so it dims at night), laid by the dust scan (cloth_dust,
			// three times round the body, 45 cm a repeat up it) so it settles in real patches and specks. Ordinary shirts
			// end far above it; one fetch per garment pixel
			if (slot > 0.5 && slot < 3.5) {
				float yn = p.y * 1.75 * 0.815 / head_band.x;
				float dk = slot < 1.5 ? 1.0 - smoothstep(0.44, 0.62, yn) : (slot < 2.5 ? 1.0 - smoothstep(0.06, 0.32, yn) : 1.0 - 0.45 * smoothstep(0.0, 0.1, yn));
				float ang = atan(p.x, p.z + 0.005);
				float sp = texture(cloth_dust, vec2(ang / 6.2831853 * 3.0, p.y / 0.45)).r;
				dk = clamp(dk * (0.25 + 1.6 * sp), 0.0, 1.0);
				vec3 dust = vec3(0.41, 0.35, 0.27) * (cloth_gain / 0.8);
				// a thin film: on dark cloth it reads at half the cover (a black trouser's hem greyed, not turned khaki)
				float film = mix(0.5, 1.0, smoothstep(0.08, 0.4, dot(c, vec3(0.2126, 0.7152, 0.0722))));
				c = mix(c, dust * mix(0.8, 1.1, sp), 0.72 * dk * film);
				rough = mix(rough, 1.0, dk);
			}
			// the face parts' chain below (slots 7 on); the body's and the garments' slots are done above
			if (slot < 4.5) {
			} else if (slot > 6.5 && slot < 7.5) {
				// P2-705: an eye. The iris in the look's eye colour with fibres and a darker limbal ring, a lighter
				// collarette round a daylight pupil, the white a warm off white that greys toward the corners; wet
				vec2 ea = UV - IRIS_A;
				vec2 eb = UV - IRIS_B;
				vec2 e = dot(ea, ea) < dot(eb, eb) ? ea : eb;
				float r = length(e) / IRIS_R;
				float ang = atan(e.y, e.x);
				float fib = 0.5 + 0.5 * sin(ang * 41.0 + sin(ang * 13.0) * 2.3) * sin(ang * 17.0 + r * 9.0);
				vec3 iris = look(11).rgb * mix(0.75, 1.25, fib) * mix(1.2, 0.75, smoothstep(0.3, 0.95, r));
				vec3 white = vec3(0.36, 0.32, 0.27) * mix(1.0, 0.6, smoothstep(1.1, 2.2, r));
				c = mix(iris, white, smoothstep(0.93, 1.05, r));
				c *= 1.0 - 0.5 * smoothstep(0.8, 0.97, r) * (1.0 - smoothstep(0.97, 1.08, r));
				c = mix(vec3(0.008), c, smoothstep(0.27, 0.32, r));
				// the wet catchlight (round 2): a soft 1 mm spot where the eyeball faces the sky's half vector
				float hk = dot(normalize(NORMAL), normalize(VIEW + normalize(CATCH_L)));
				c = mix(c, vec3(0.92, 0.93, 0.95), smoothstep(0.9935, 0.998, hk) * 0.85);
				rough = 0.1; skin_px = false;
				spec = 0.5;
			} else if (slot > 7.5 && slot < 8.5) {
				// the lashes' root band, dark as the hair (round 2: the natural colour, never a dye)
				c = (look(12).a > 0.5 ? vec3(look(12).b) * vec3(1.06, 1.0, 0.92) : hair) * 0.22;
				rough = 0.85; skin_px = false;
				spec = 0.2; rim_k = 0.0;
			} else if (slot > 8.5 && slot < 9.5) {
				// in the mouth's shade: a closed mouth shows only a dark line between the lips (no face rig opens a
				// crowd mouth; the lit mouth inside comes with the leads' face rig). Round 2: the lips' slit looks onto
				// the teeth, so they take the lips' own inner shade (the skin's tone, dark and warm): no neutral grey
				// or glint at the slit's antialiased edge
				c = skin * vec3(0.15, 0.1, 0.09);
				rough = 1.0; skin_px = false;
				spec = 0.0; rim_k = 0.0;
			} else if (slot > 9.5 && slot < 10.5) {
				c = skin * vec3(0.17, 0.08, 0.07);
				rough = 1.0; skin_px = false;
				spec = 0.0; rim_k = 0.0;
			} else {
				c = l_accent.rgb;
			}
		} else if (region > 6.5) {
			// the parts of crowd_parts.gd
			float code = part_code(rest.w);
			float t = part_share(rest.w);
			if (code == 1.0 || code == 6.0) {
				c = top * (1.0 - fold_k * (0.6 + 1.2 * t));
				if (t > 0.94) c *= 0.86;
				if (code == 6.0) c = top * 0.5;
				rough = 0.9; skin_px = false;
			} else if (code == 2.0 || code == 3.0) {
				c = hair * (0.85 + 0.3 * step(0.5, fract(p.y * 55.0 + p.x * 30.0)));
				rough = 0.7; skin_px = false;
			} else if (code == 4.0) {
				c = skin * mix(1.0, 0.62, smoothstep(0.85, 1.0, t)) * (1.0 - 0.12 * smoothstep(0.6, 0.0, t));
				rough = 0.6; skin_px = false;
			} else {
				c = skin * mix(0.94, 0.78, t);
				rough = skin_rough; skin_px = true;
			}
		} else if (is_region(0.0)) {
			// head and neck: hair above a hairline that drops from the brow to the nape
			float line = mix(l_top2.a, l_top.a, smoothstep(-0.03, 0.07, p.z));
			if (head_top > 0.0) {
				// round 2: the head's height is about 0.12 of the body's plus 2 cm (a kid's head is a larger share); the
				// line sits a fifth of it under the top at the brow and over half of it at the nape
				float hh = head_top * 0.12 + 0.02;
				line = head_top - hh * mix(0.56, 0.2, smoothstep(-0.03, 0.07, p.z));
			}
			c = skin;
			rough = skin_rough; skin_px = true;
			if (p.y > line) {
				// round 2: an elder's thinned hair (look texel 12 g) leaves some scalp showing through the paint too
				c = head_top > 0.0 ? mix(hair, skin, smoothstep(0.05, 0.3, look(12).g) * 0.45) : hair;
				rough = 0.7; skin_px = false;
			}
			// long hair: down the neck at the back
			if (look(9).g < 0.5 && l_accent.a > 0.5 && p.z < -0.02 && p.y > l_accent.a) {
				c = hair;
				rough = 0.7; skin_px = false;
			}
			// P2-705: a MakeHuman face's brows and lash line from the face mask (its own UV crop)
			if (face_on > 0.5 && skin_px) {
				vec2 fu = (UV - face_crop.xy) / face_crop.zw;
				if (fu.x > 0.0 && fu.y > 0.0 && fu.x < 1.0 && fu.y < 1.0) {
					vec4 fm = texture(face_mask, fu);
					float st = look(11).a;
					// round 2: the hair strands thin out in the mask's mips (the mean of a 0.8 m texel is a third of a
					// strand's), so the density is lifted; the slight style (r, 22,910 texels) a little more
					// round 2 (P2-706): the women's and kids' brows read faint at 1.5 m, so the slight style (worn by
					// women only) and the shared one are lifted further
					float bk = st < 0.5 ? fm.r * 2.0 : (st < 1.5 ? fm.g : fm.b * 1.35);
					brow_k = smoothstep(0.02, 0.5, bk);
					lash_k = smoothstep(0.02, 0.42, fm.a);
				}
			}
			// P2-704: a MakeHuman head (skin_uv) has its own face: no painted eyes, brows or lips over it
			if (p.z > 0.06 && skin_uv < 0.5) {
				// the painted face stands in until the requested tex_crowd_face_atlas arrives (assets.mjs)
				// a face (P2-650): soft sockets, eyes with their whites and a dark iris under the lid line, arched brows,
				// lips a shade deeper than the skin; real sizes (an eye 2.5 cm wide), nothing cartoon sized
				float ex = ax - 0.032;
				float ey = p.y - eye_y;
				float sock = 1.0 - smoothstep(0.35, 1.0, (ex * ex) / (0.021 * 0.021) + (ey - 0.003) * (ey - 0.003) / (0.014 * 0.014));
				c *= 1.0 - 0.16 * sock;
				float lid = 0.0058 * sqrt(max(0.0, 1.0 - (ex * ex) / (0.0125 * 0.0125)));
				if ((ex * ex) / (0.0125 * 0.0125) + (ey * ey) / (0.0058 * 0.0058) < 1.0) {
					c = vec3(0.52, 0.47, 0.42);
					if (length(vec2(ex + 0.0008, ey + 0.0005)) < 0.0052) c = vec3(0.05, 0.03, 0.02);
					if (ey > lid - 0.0016) c = vec3(0.035, 0.025, 0.02);
					rough = 0.25; skin_px = false;
				} else if (abs(ey - lid) < 0.0012 && abs(ex) < 0.0135) {
					c = vec3(0.04, 0.03, 0.025);
				}
				float bx = (ax - 0.034) / 0.022;
				float by = eye_y + 0.018 + 0.005 * (1.0 - bx * bx) - 0.004 * max(ax - 0.05, 0.0) / 0.01;
				if (abs(p.y - by) < 0.0038 * (1.0 - 0.5 * max(bx, 0.0)) && ax > 0.011 && ax < 0.056) c = mix(c, hair * 0.7, 0.9);
				float my = eye_y - 0.077;
				float lip = (p.y - my) / 0.0085;
				if (abs(lip) < 1.0 && ax < 0.023 * (1.0 - 0.45 * lip * lip)) {
					c = skin * vec3(0.74, 0.55, 0.53);
					if (abs(p.y - my) < 0.0011) c = skin * 0.42;
					rough = 0.45; skin_px = false;
				}
				if (l_misc.r > 0.5 && p.y > eye_y - 0.069 && p.y < eye_y - 0.058 && ax < 0.03 - (p.y - eye_y + 0.069) * 0.4) c = hair;
			}
			// a short beard: the jaw and chin under the mouth line
			if (skin_uv < 0.5 && l_misc.r > 1.5 && p.z > 0.0 && p.y < eye_y - 0.062 && p.y > eye_y - 0.135 && !(ax < 0.022 && p.y > eye_y - 0.085)) {
				c = mix(skin, hair, 0.6);
				rough = 0.75; skin_px = false;
			}
		} else if (is_region(3.0) || is_region(4.0)) {
			c = skin;
			rough = skin_rough; skin_px = true;
			if (is_region(3.0) && rest.w < sleeve) {
				c = top;
				rough = 0.88; skin_px = false;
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
				rough = skin_rough; skin_px = true;
				bool strap = (p.y < 0.085 && abs(p.z - 0.06) < 0.025) || p.y < 0.035;
				if (strap) { c = l_shoes.rgb; rough = 0.8; skin_px = false; }
			}
		} else {
			// torso, hips and legs (the hips' sides follow the thigh bones): the top above its hem, the bottom below
			c = p.y > hem ? top : bottom;
			if (p.y > hem && p.y < hem + 0.012) c = top * 0.8;
			// under a long top's skirt the legs wear the bottom (they show at the slits as a person walks)
			if (skirt_on && is_region(5.0) && p.y < SKIRT_TOP - 0.06) c = bottom;
			c *= 1.0 - fold_k * (is_region(5.0) ? 0.7 : 1.0);
			if (is_region(5.0) && abs(p.y - 0.52) < 0.05) c *= 1.0 - 0.07 * step(0.5, fract(p.y * 60.0 + p.x * 20.0));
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
				rough = skin_rough; skin_px = true;
			}
		}
		// long hair down the upper back
		// loose long hair only (a bun or a braid is its own part, P2-650): its end rounded, not a cut block
		float hair_do = look(9).g;
		if (!dressed && hair_do < 0.5 && l_accent.a > 0.5 && is_region(1.0) && p.z < -0.03 && p.y > l_accent.a + ax * ax * 9.0 && ax < 0.085 - (1.5 - p.y) * 0.08) {
			c = hair;
			rough = 0.7; skin_px = false;
		}
		// a scarf: 1 a checked gamchha over the left shoulder, 2 a dupatta over both shoulders falling down the
		// front, 3 a stole round the neck
		float sk = l_scarf.a;
		bool upper = is_region(1.0) || (is_region(3.0) && rest.w < 0.12);
		if (dressed) {
			// P2-703: a scarf is a garment of the wardrobe on a dressed body, never painted
		} else if (sk > 0.5 && sk < 1.5 && upper && p.x > 0.07 && p.x < 0.19 && p.y > 1.1) {
			float kk = mod(floor(p.y * 26.0) + floor((p.x + p.z) * 26.0), 2.0);
			c = kk < 1.0 ? l_scarf.rgb : l_accent.rgb;
			rough = 0.9; skin_px = false;
		} else if (sk > 1.5 && sk < 2.5 && upper) {
			// a dupatta worn round the neck: across the back of the shoulders, its two ends straight down the front
			bool ends = p.z > 0.0 && ax > 0.045 && ax < 0.105 && p.y > 1.0;
			bool back = p.z <= 0.0 && p.y > 1.38 && ax < 0.17;
			bool top_of = p.y > 1.45 && ax > 0.03 && ax < 0.14;
			if (ends || back || top_of) {
				c = l_scarf.rgb * (0.9 + 0.1 * step(0.5, fract(p.y * 36.0 + ax * 20.0)));
				if (ends && p.y < 1.03) c *= 0.8;
				rough = 0.9; skin_px = false;
			}
		} else if (sk > 2.5 && (is_region(0.0) || is_region(1.0)) && p.y > 1.4 && p.y < 1.5) {
			c = l_scarf.rgb;
			rough = 0.9; skin_px = false;
		}
	}
	if (skin_px && paint_albedo < 0.5) {
		// P2-704: the skin layers (texel 10: tone, age, tan, blush) as a scale of the plain tone the branches above used
		vec3 base = look(0).rgb;
		vec2 bend;
		vec3 lay = skin_of(base, look(10), UV, length(VERTEX), rough, bend);
		c *= lay / max(base, vec3(1e-4));
		NORMAL = skin_normal(NORMAL, VERTEX, UV, bend);
		// P2-705: brow hairs in the hair's colour (round 2: the density lifted above carries them, the colour a shade
		// under the scalp's), the lash line darker; both matte
		// round 2 (P2-706): in the brows' own natural colour (look texel 12 b), so a henna rinse leaves them dark or
		// grey, and a shade deeper so they read at 1.5 m
		vec3 hc = look(12).a > 0.5 ? vec3(look(12).b) * vec3(1.06, 1.0, 0.92) : look(1).rgb;
		c = mix(c, hc * 0.8, brow_k * 0.95);
		c = mix(c, hc * 0.35, lash_k * 0.85);
		rough = mix(rough, 0.75, max(brow_k, lash_k));
	}
	if (dot(cloth_bend, cloth_bend) > 1e-6) {
		NORMAL = skin_normal(NORMAL, VERTEX, UV, cloth_bend);
	}
	ALBEDO = c;
	ROUGHNESS = rough;
	// skin's F0 is about 0.028 (0.35): its sheen at 1.5 m comes from the roughness variation (skin.gdshaderinc)
	SPECULAR = spec;
	RIM = rim_k;
	RIM_TINT = 0.5;
#endif
}

// Lawns of the streamed city (P2-037, on the tiles' lawn and moat ground, game/world/systems/vegetation.gd): mown
// grass with soft mowing stripes, clumps and blade grain near the camera, patchy dry and yellowed spots, and worn
// ground where people walk: a bare earth band along the paved edges (the plot pass's cover image, G = distance to the
// road or footway edge) and trodden lines across. Delhi in November: green but dusty, never a flat green sheet.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D noise_tex : filter_linear_mipmap, repeat_enable;
uniform sampler2D cover_field : filter_linear, repeat_disable;
// the plot pass's cover codes (harness/data/plot_edges.json covers): 11 turns the lawn into the dry open ground of a
// fort (P2-275, the Lal Qila ground)
uniform sampler2D cover_code : filter_nearest, repeat_disable;
uniform vec4 cover_rect = vec4(0.0, 0.0, 1.0, 1.0);
uniform bool has_cover = false;
// a hero lawn (world x, z of its middle, radius m, 1 on): the near turf layer below (P2-083, CP Central Park only)
uniform vec4 hero_lawn = vec4(0.0, 0.0, 0.0, 0.0);
// a rough grass bank, not a mown lawn (P2-440 round 2, the Red Fort's dry moat; 1 on; vegetation.gd moat_material; the
// critic: "flat saturated green, no tufts, dry patches or near detail"; dated photos C6, C7 2025-02-15: rough uneven
// grass in clumps, straw and bare patches, a dustier green): no mowing stripes, a duller green, more and bigger dry
// patches, clumps of longer grass a hand to a metre across at every distance the screen draws, and the near turf
// layer of the hero lawn everywhere near the camera
uniform float wild = 0.0;

varying vec3 wpos;

vec3 lin(vec3 c) {
	return pow(c, vec3(2.2));
}

float nz(vec2 p) {
	return texture(noise_tex, p * (1.0 / 64.0)).r;
}

float na(vec2 p) {
	return texture(noise_tex, p * (1.0 / 64.0)).a;
}

// value noise on an integer hash, in metres from the hero lawn's middle (small numbers: no sin hash precision loss)
float hh(vec2 c) {
	uvec2 q = uvec2(ivec2(c) + ivec2(4096)) * uvec2(1597334673u, 3812015801u);
	uint n = (q.x ^ q.y) * 1597334673u;
	return float(n >> 8u) * (1.0 / 16777215.0);
}

float vn(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f);
	return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), u.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), u.x), u.y);
}

// a detail octave of cell size `cell` m, faded out where the pixel's footprint `pix` nears the cell (no shimmer,
// no per-pixel speckle: the layer only shows where the screen can draw it as strokes several pixels wide)
float oct(vec2 p, float cell, float pix) {
	return (vn(p / cell) - 0.5) * (1.0 - smoothstep(0.25 * cell, 0.6 * cell, pix));
}

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 xz = wpos.xz;
	float dist = length(VERTEX);
	float near = 1.0 - smoothstep(25.0, 80.0, dist);
	float road_d = 25.5;
	int code = 0;
	if (has_cover) {
		road_d = texture(cover_field, (xz - cover_rect.xy) / cover_rect.zw).g * 25.5;
		code = int(texture(cover_code, (xz - cover_rect.xy) / cover_rect.zw).r * 255.0 + 0.5);
		// the cover image is 2 m a pixel: a lawn pixel next to the dry ground reads it within 1 m, so no green fringe is
		// left behind a fence that stands on the line
		for (int k = 0; k < 4 && code != 11; k++) {
			vec2 o = vec2(k == 0 ? 1.0 : (k == 1 ? -1.0 : 0.0), k == 2 ? 1.0 : (k == 3 ? -1.0 : 0.0));
			if (int(texture(cover_code, (xz + o - cover_rect.xy) / cover_rect.zw).r * 255.0 + 0.5) == 11) {
				code = 11;
			}
		}
	}
	float big = nz(xz * 0.05);
	float mid = nz(xz * 0.31 + 11.0);
	float fine = na(xz * 3.7);
	float blade = na(vec2(xz.x * 21.0, xz.y * 9.0) + 5.0);
	// base grass: Delhi lawn green (STYLE_BIBLE grass #6d8a3e), darker in clumps
	vec3 green = lin(vec3(0.4, 0.49, 0.25)) * (0.78 + big * 0.3);
	vec3 deep = lin(vec3(0.29, 0.38, 0.18));
	vec3 col = mix(deep, green, smoothstep(0.25, 0.75, mid));
	// (a rough bank: a dustier, duller green, every clump its own)
	col = mix(col, mix(lin(vec3(0.34, 0.38, 0.22)), lin(vec3(0.44, 0.46, 0.29)), smoothstep(0.3, 0.7, nz(xz * 0.7 + 13.0))) * (0.85 + big * 0.3), wild * 0.6);
	// mowing stripes: 4.5 m bands along the long axis, light and dark by the mower's direction, fading with distance
	float stripe = step(0.5, fract(xz.x / 9.0 + big * 0.08));
	col *= mix(1.0, mix(0.86, 1.1, stripe), (1.0 - smoothstep(150.0, 400.0, dist)) * (1.0 - wild));
	// dry and yellowed patches (more and bigger on a rough bank, with smaller ones round their edges)
	float dry = smoothstep(0.62 - wild * 0.12, 0.8 - wild * 0.08, nz(xz * 0.09 + 31.0) + (mid - 0.5) * 0.3 + (nz(xz * 0.6 + 19.0) - 0.5) * 0.35 * wild);
	col = mix(col, lin(vec3(0.6, 0.57, 0.35)) * (0.85 + mid * 0.25), dry * 0.75);
	if (wild > 0.0) {
		// clumps of longer grass, darker in their own shade, and straw between them: a hand to a metre across, the scale
		// that still reads at 5 to 60 m (the lawn's blade grain is mipped away there)
		float cl = smoothstep(0.5, 0.78, nz(xz * 0.9 + 47.0)) * (0.6 + 0.4 * nz(xz * 2.4 + 5.0));
		float sb = smoothstep(0.55, 0.8, nz(xz * 1.7 + 83.0));
		float band = 1.0 - smoothstep(60.0, 140.0, dist);
		col = mix(col, col * vec3(0.72, 0.8, 0.66), cl * 0.6 * band * wild);
		col = mix(col, lin(vec3(0.58, 0.54, 0.36)) * (0.85 + mid * 0.3), sb * (1.0 - cl) * 0.45 * band * wild);
		col *= 1.0 + ((nz(xz * 3.1 + 71.0) - 0.5) * 0.3 + (nz(xz * 6.3 + 37.0) - 0.5) * 0.2) * band * wild;
	}
	// worn band at the paved edge and trodden lines (short-cuts) where the grass thins to dusty earth
	float worn = 1.0 - smoothstep(0.4, 1.8 + mid * 1.2, road_d);
	float path = smoothstep(0.86, 0.95, 1.0 - abs(nz(vec2(xz.x * 0.02 + xz.y * 0.013, xz.y * 0.02 - xz.x * 0.011) + 77.0) - 0.5) * 2.0) * step(0.6, nz(xz * 0.01 + 3.0));
	float bare = clamp(max(worn, path * 0.8) * (0.6 + fine * 0.6), 0.0, 1.0);
	vec3 earth = lin(vec3(0.55, 0.47, 0.36)) * (0.8 + mid * 0.35);
	col = mix(col, earth, smoothstep(0.35, 0.75, bare));
	// the dry open ground of a fort (code 11, P2-275, Street View 06): no mown lawn, trodden earth with straw clumps
	if (code == 11) {
		float tuftd = smoothstep(0.58, 0.76, nz(xz * 0.17 + 23.0)) * (0.4 + 0.6 * mid);
		float trod = 1.0 - smoothstep(0.0, 0.08, abs(nz(vec2(xz.x * 0.03 + xz.y * 0.011, xz.y * 0.025) + 41.0) - 0.5));
		vec3 straw = lin(vec3(0.5, 0.48, 0.31)) * (0.8 + mid * 0.35);
		vec3 dirt = lin(vec3(0.57, 0.5, 0.39)) * (0.8 + big * 0.3 + (mid - 0.5) * 0.25);
		col = mix(dirt, straw, tuftd * 0.75);
		col = mix(col, lin(vec3(0.62, 0.55, 0.44)), trod * 0.55);
		col *= 1.0 + (fine - 0.5) * 0.3 * near;
		// (P2-298, as ground_cover.gdshader: the open ground through the fence at 6 to 40 m read one tone, 0.0094) dust,
		// straw and trodden patches a third of a metre to a metre across, the scale that still reads along the eye there
		float mband = smoothstep(5.0, 12.0, dist) * (1.0 - smoothstep(40.0, 90.0, dist));
		col *= 1.0 + ((nz(xz * 1.1 + 71.0) - 0.5) * 0.34 + (nz(xz * 2.3 + 37.0) - 0.5) * 0.2) * mband;
	}
	// blade grain and small weeds near the camera
	col *= mix(1.0, 0.8 + blade * 0.38, near);
	float weed = step(0.93, na(xz * 1.3 + 41.0)) * near;
	col = mix(col, lin(vec3(0.36, 0.48, 0.2)), weed * 0.5);
	// the hero lawn up close (P2-083, the board's cp_park_d15 read flat at the player's feet: the texture grain above is
	// mip-filtered away at eye height): turf tufts and blade strokes, thin patches where the soil shows through, and a
	// patchy tone (fresher and yellowed clumps), all from the pixel-filtered noise above, fading in within 15 m
	vec2 fw = fwidth(xz);
	float pix = max(fw.x, fw.y);
	vec2 hp = xz - hero_lawn.xy;
	float hero = max(hero_lawn.w * (1.0 - smoothstep(hero_lawn.z - 4.0, hero_lawn.z, length(hp))), wild);
	float turf = hero * (1.0 - smoothstep(8.0 + wild * 6.0, 15.0 + wild * 10.0, dist));
	vec3 turf_n = vec3(0.0);
	if (turf > 0.0) {
		float tone = vn(hp * 0.7 + 3.0) * 0.6 + vn(hp * 2.3 + 9.0) * 0.4;
		float tuft = oct(hp, 0.16, pix) + oct(hp + 17.0, 0.065, pix) * 0.9;
		float stroke = oct(vec2(hp.x, hp.y * 0.5) + 31.0, 0.03, pix);
		float thin = smoothstep(0.62, 0.8, vn(hp * 2.6 + 51.0) * 0.65 + vn(hp * 9.0 + 7.0) * 0.35);
		float grit = oct(hp + 63.0, 0.03, pix);
		vec3 fresh = lin(vec3(0.42, 0.53, 0.24));
		vec3 straw = lin(vec3(0.6, 0.58, 0.36));
		vec3 t = mix(col, mix(fresh, straw, smoothstep(0.35, 0.75, tone)) * (0.85 + big * 0.25), 0.35);
		t *= 1.0 + tuft * 0.9 + stroke * 0.7;
		vec3 soil = lin(vec3(0.5, 0.43, 0.33)) * (0.85 + grit * 0.6);
		t = mix(t, soil, thin * 0.55 * (1.0 - bare));
		col = mix(col, t, turf);
		turf_n = vec3(tuft * 0.5 + stroke * 0.4, 0.0, (tuft - stroke) * 0.4) * turf;
	}
	// the look's exposure: plain light colours read near white unless they sit lower (ground_cover.gdshader 0.55)
	ALBEDO = col * 0.62;
	ROUGHNESS = 0.92;
	SPECULAR = 0.25;
	// grass is not flat: a little light-dependent grain from the blade noise
	NORMAL = normalize(NORMAL + (VIEW_MATRIX * vec4((blade - 0.5) * 0.25 * near + turf_n.x, 0.0, (fine - 0.5) * 0.25 * near + turf_n.z, 0.0)).xyz);
}

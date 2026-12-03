// The body of road_b.gdshader and its surface sets variant (P2-745: the shader files only name the
// variant, so the switch off compiles this text exactly as before). Header notes: road_b.gdshader.

uniform int surface = 0;
// the stand-in's colour after the look's tint (linear): the road's overall tone
uniform vec3 tone = vec3(0.04, 0.038, 0.035);
uniform sampler2D tex_asphalt : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D tex_marks : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D tex_wet : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform float use_asphalt = 0.0;
uniform float use_decals = 0.0;
// the style grid twice (nearest for the kerb kind and flags, linear for wear and paint so areas blend)
uniform sampler2D style_lin : filter_linear, repeat_disable;
uniform sampler2D style_near : filter_nearest, repeat_disable;
// the medians built as a wall (P2-159, road_look.gd from road_style.json `walls`): world boxes [x0, z0, x1, z1]
uniform vec4 wall_boxes[4];
uniform int wall_count = 0;
// world x, z of the grid's north-west corner, the cell size, 1 when a grid is set
uniform vec4 style_rect = vec4(0.0, 0.0, 25.0, 0.0);
uniform vec2 style_cells = vec2(1.0, 1.0);
// the night sheen of P2-075 (stylised_b.gd NIGHT_ROUGHNESS and NIGHT_SPECULAR, set by road_look.gd on relight)
uniform float night = 0.0;
uniform float night_rough = 0.38;
uniform float night_spec = 0.62;
// the library's depth layer (P2-083 step 2): 1 bends the normal by the surface's height (aggregate, patch edges, cracks,
// covers, paint thickness, grit, kerb chips and joints, soil clods); 0 leaves it out (the cost A/B, scenario
// city_ground_depth_cost)
uniform float lib_layers = 1.0;
#include "res://render/materials/material_lib.gdshaderinc"
#ifdef SURF_SETS
// (P2-745) the scanned ground sets (surface_sets.gd: layer ASPHALT) on the asphalt within 45 m
#include "res://render/shaders/surface_sets.gdshaderinc"
#endif

const vec3 ASPHALT_MEAN = vec3(0.1242, 0.1037, 0.0837);
// (P2-796, ground bench g2 and g3 at 15:00: the carriageway read warm olive brown, sRGB 107 94 74, where the Street View
// frames of Netaji Subhash Marg (October 2025) read a cool dusty grey, 113 105 91 to 126 123 117) the asphalt's albedo
// leans cool and paler (the scanned set darkens it near: 97 90 84 at 3 m with 1.08 1.21 1.56): the binder is grey
// with dust, never brown
const vec3 ASPHALT_COOL = vec3(1.32, 1.46, 1.72);
const vec4 MK_RECT[13] = {
	vec4(0.033, 0.016, 0.949, 0.100), vec4(0.033, 0.105, 0.969, 0.211), vec4(0.627, 0.219, 0.826, 0.416),
	vec4(0.016, 0.227, 0.348, 0.400), vec4(0.387, 0.229, 0.600, 0.404), vec4(0.879, 0.260, 0.979, 0.377),
	vec4(0.027, 0.424, 0.221, 0.621), vec4(0.480, 0.424, 0.955, 0.590), vec4(0.268, 0.445, 0.426, 0.604),
	vec4(0.045, 0.643, 0.934, 0.695), vec4(0.033, 0.719, 0.953, 0.775), vec4(0.061, 0.809, 0.402, 0.984),
	vec4(0.506, 0.814, 0.896, 0.977)
};
const vec4 WET_RECT[3] = { vec4(0.031, 0.010, 0.449, 0.307), vec4(0.477, 0.020, 0.982, 0.322), vec4(0.025, 0.322, 0.469, 0.568) };
const vec3 DUST = vec3(0.26, 0.225, 0.17);
const vec3 GRIME = vec3(0.05, 0.045, 0.04);
const vec3 PAINT_WHITE = vec3(0.56, 0.55, 0.51);
const vec3 PAINT_YELLOW = vec3(0.6, 0.38, 0.02);
const vec3 PAINT_BLACK = vec3(0.03, 0.029, 0.028);
const vec3 CONCRETE = vec3(0.3, 0.285, 0.26);
const float BIG = 99.0;

varying vec3 v_w;
// a kerb's direction in plan (tile_mesh.gd kerb_faces), one value a triangle
varying flat vec2 v_al;

void vertex() {
	v_w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_al = COLOR.rg * 2.0 - 1.0;
}

// an integer hash of a point (to a thousandth): the usual fract(sin) and fract(p * k) hashes lose their low bits at
// world coordinates times a cell count (a cell id of 1e5 times 456 is past float precision) and line up in rows
float h2(vec2 p) {
	uvec2 q = uvec2(ivec2(floor(p * 1000.0 + 0.5)));
	uint h = (q.x * 1597334677u) ^ (q.y * 3812015801u);
	h ^= h >> 16u;
	h *= 2246822519u;
	h ^= h >> 13u;
	h *= 3266489917u;
	h ^= h >> 16u;
	return float(h) * (1.0 / 4294967296.0);
}

// value noise from a 256 px random texture (road_look.gd makes it): one filtered sample instead of four hashes, and its
// mipmaps average the noise out where it is finer than a pixel, so detail fades instead of sparkling
uniform sampler2D noise_tex : filter_linear_mipmap, repeat_enable;
float n2(vec2 p) {
	return texture(noise_tex, (p + 0.5) * (1.0 / 256.0)).r;
}

// The same noise for the depth layer only (P2-083 step 2, the board's speckle check on median_shrubs_d2): read two mips
// coarser than the albedo's, so a bump is never narrower than about 4 pixels. A height that changes from pixel to
// pixel bends the normal from pixel to pixel, and the light turns that into speckle; the albedo keeps the fine read.
float n2h(vec2 p) {
	// (the depth layer off, the cost A/B city_ground_depth_cost: no reads)
	if (lib_layers < 0.5) {
		return 0.5;
	}
	vec2 u = (p + 0.5) * (1.0 / 256.0);
	return textureGrad(noise_tex, u, dFdx(u) * 4.0, dFdy(u) * 4.0).r;
}

float fbm(vec2 p) {
	return 0.5 * n2(p) + 0.3 * n2(p * 2.03 + 7.1) + 0.2 * n2(p * 4.11 + 3.7);
}

vec2 rot(vec2 p, float a) {
	float c = cos(a);
	float s = sin(a);
	return vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
}

// soft chips in a cell grid (cell metres), a share `density` of the cells holding one, irregular round shapes 0.2 to
// 0.6 of a cell; anti-aliased by the footprint `fp` (metres a pixel) and faded to their mean cover once a chip is under
// about two pixels, so it mips like a texture and never sparkles
float chips(vec2 p, float cell, float density, float fp) {
	float lod = smoothstep(0.2, 0.5, fp / cell);
	if (lod > 0.999 || density <= 0.0) {
		return density * 0.3;
	}
	vec2 g = p / cell;
	vec2 id = floor(g);
	vec2 f = fract(g);
	float aa = fp / cell + 0.045;
	float cov = 0.0;
	for (int j = -1; j <= 1; j++) {
		for (int i = -1; i <= 1; i++) {
			vec2 o = vec2(float(i), float(j));
			vec2 cid = id + o;
			if (h2(cid + 0.37) < density) {
				vec2 ctr = o + 0.25 + 0.5 * vec2(h2(cid + 1.1), h2(cid + 2.3));
				float r = 0.2 + 0.25 * h2(cid + 3.7);
				vec2 d = (f - ctr) * vec2(1.0, 0.6 + 0.8 * h2(cid + 5.1));
				// (P2-083 fix round: the noise texel is a unit of `g * 3.1`, a third of a cell, so its bilinear steps drew
				// square chips at 2 m; a smoother, larger wobble keeps them round and irregular)
				float dd = length(d) - r + 0.18 * (n2(g * 1.3 + cid * 0.37) - 0.5) + 0.07 * (n2(g * 2.9 + 4.0) - 0.5);
				cov = max(cov, smoothstep(aa, -aa, dd));
			}
		}
	}
	return mix(cov, density * 0.3, lod);
}

// an image tile without a visible repeat (after Inigo Quilez's texture variation, as tunnel_lit.gdshader)
// `gk` scales the read's footprint: 1 for the albedo, 4 for the depth layer (two mips coarser, see n2h)
vec3 notile(vec2 x, float gk) {
	float k = n2(x * 0.9 + 5.0) * 8.0;
	vec2 dx = dFdx(x) * gk;
	vec2 dy = dFdy(x) * gk;
	float ia = floor(k);
	vec3 a = textureGrad(tex_asphalt, x + sin(vec2(3.0, 7.0) * ia), dx, dy).rgb;
	vec3 b = textureGrad(tex_asphalt, x + sin(vec2(3.0, 7.0) * (ia + 1.0)), dx, dy).rgb;
	vec3 d = a - b;
	return mix(a, b, smoothstep(0.2, 0.8, fract(k) - 0.1 * (d.x + d.y + d.z)));
}

// one item of a decal sheet (rect r, the sheet 4 m across) at p metres from its middle in its own frame, sz metres
vec4 decal(sampler2D t, vec4 r, vec2 p, vec2 sz, vec2 dpx, vec2 dpy) {
	vec2 q = p / sz + 0.5;
	float inside = step(0.0, q.x) * step(0.0, q.y) * step(q.x, 1.0) * step(q.y, 1.0);
	vec2 span = r.zw - r.xy;
	return textureGrad(t, r.xy + clamp(q, 0.0, 1.0) * span, dpx / sz * span, dpy / sz * span) * inside;
}

// the area style at a world point: x wear, y paint (blended), z kerb byte, w flags byte (nearest)
vec4 style_at(vec2 w) {
	if (style_rect.w < 0.5) {
		return vec4(0.5, 0.6, 0.0, 0.0);
	}
	vec2 g = (w - style_rect.xy) / style_rect.z;
	vec2 lin = texture(style_lin, g / style_cells).rg;
	ivec2 c = clamp(ivec2(floor(g)), ivec2(0), ivec2(style_cells) - 1);
	vec2 cat = texelFetch(style_near, c, 0).ba * 255.0;
	return vec4(lin, cat);
}

// the asphalt's own colour at w (shared by the road and the paint on it, so worn paint shows the same road)
// `grain`: the aggregate's height signal about 0 (-0.5 to 0.5), for the depth layer
// `keep`: the share of the drawn aggregate (1; P2-745: under 1 where the scanned set draws it, 0 reads no image)
vec3 asphalt(vec2 w, float near, float wear, float keep, out float grain) {
	vec3 c = tone * (0.82 + 0.3 * fbm(w * 0.07)) * (0.95 + 0.1 * n2(w * 1.3));
	// older, greyer, more open asphalt where the area is worn; fresher, blacker strips here and there
	float fresh = smoothstep(0.62, 0.7, fbm(w * 0.021 + 3.0)) * (1.0 - wear);
	c = mix(c, c * vec3(1.15, 1.16, 1.18), wear * 0.5 * smoothstep(0.3, 0.7, fbm(w * 0.045 + 11.0)));
	c *= 1.0 - 0.25 * fresh;
	if (use_asphalt > 0.5 && keep > 0.0) {
		vec3 det = notile(w / 4.0, 1.0) / ASPHALT_MEAN;
		det = mix(vec3(dot(det, vec3(0.3, 0.6, 0.1))), det, 0.45);
		c *= mix(vec3(1.0), det, 0.55 * (0.35 + 0.65 * near) * keep);
		grain = 0.0;
		if (lib_layers > 0.5) {
			vec3 deth = notile(w / 4.0, 4.0) / ASPHALT_MEAN;
			grain = (clamp(dot(deth, vec3(0.3333)) - 1.0, -0.5, 0.5) + 0.35 * (n2h(w * 55.0) - 0.5)) * keep;
		}
	} else if (keep > 0.0) {
		float g = n2(w * 55.0) - 0.5;
		c *= 1.0 + g * 0.22 * near * keep + (n2(w * 13.0) - 0.5) * 0.1 * near * keep;
		grain = ((n2h(w * 55.0) - 0.5) + 0.4 * (n2h(w * 13.0) - 0.5)) * keep;
	} else {
		grain = 0.0;
	}
	return c * ASPHALT_COOL;
}

// worn paint over road colour `under`: the paint's tone fades, chips through, carries grit and tyre dirt
vec3 worn_paint(vec3 paint, vec3 under, vec2 w, float wear, float fresh, out float gone) {
	float n = n2(w * vec2(3.1, 2.9)) * 0.45 + n2(w * 11.0) * 0.35 + n2(w * 29.0) * 0.2;
	float t = 0.86 - 0.2 * wear * (1.0 - fresh);
	// (P2-796, g2: the edge line broke into hard-edged white splash blobs) worn through over a few centimetres, not cut
	gone = smoothstep(t - 0.04, t + 0.07, n + 0.12 * fbm(w * 0.15));
	float fade = clamp(0.12 + 0.45 * wear * (1.0 - 0.6 * fresh) + 0.3 * (fbm(w * 0.37 + 2.0) - 0.5), 0.0, 0.85);
	vec3 c = mix(paint, mix(under * 1.4, DUST, 0.45), fade);
	float dirt = smoothstep(0.45, 0.85, n2(w * vec2(4.0, 3.7) + 9.0));
	c = mix(c, GRIME * 1.4, dirt * 0.4 * (0.4 + wear));
	c *= 0.9 + 0.16 * n2(w * 70.0);
	return c;
}

void fragment() {
	vec2 w = v_w.xz;
	float dist = length(VERTEX);
	float near = clamp(1.0 - dist / 45.0, 0.0, 1.0);
	vec4 st = style_at(w);
	float wear = st.x;
	float paint_lvl = st.y;
	float kerb_kind = floor(st.z / 64.0);
	float kerb_share = mod(st.z, 64.0) / 63.0;
	// inside the box of a median built as a wall (P2-159): the street of Street View 01 to 06 (October 2025), black and
	// white paint on nearly every kerb and a dusty, worn street, whatever the area grid says (the golden corridor lies
	// in no drawn area)
	bool in_wall = false;
	for (int i = 0; i < wall_count; i++) {
		vec4 b = wall_boxes[i];
		in_wall = in_wall || (w.x >= b.x && w.x <= b.z && w.y >= b.y && w.y <= b.w);
	}
	if (in_wall) {
		wear = max(wear, 0.8);
		kerb_kind = 2.0;
		kerb_share = 0.95;
		// (P2-308, judge review 2 v20: no lane or edge line in the corridor, while v49 and v52 on the same road have
		// them) Netaji Subhash Marg is a painted main road: its dashes and edge lines, worn (the paint wear below)
		paint_lvl = max(paint_lvl, 0.62);
	}
	bool yellow = st.w >= 127.5;
	// kerb kind 3, ceremonial (P2-021, Kartavya Path since 2022): white dashed centre, yellow edge lines, a red granite kerb
	bool ceremonial = kerb_kind > 2.5;
	float drains = mod(st.w, 128.0) / 127.0;
	vec3 wn = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz);

	// the lane frame from the screen derivatives: metres across the lane (u is 0..1) and the along direction
	vec2 dwx = dFdx(w);
	vec2 dwy = dFdy(w);
	mat2 jt = mat2(vec2(dwx.x, dwy.x), vec2(dwx.y, dwy.y));
	float det = determinant(jt);
	vec2 gu = vec2(0.0);
	vec2 gv = vec2(0.0);
	vec2 du = vec2(dFdx(UV.x), dFdy(UV.x));
	vec2 dv = vec2(dFdx(UV.y), dFdy(UV.y));
	if (abs(det) > 1e-12) {
		mat2 ij = inverse(jt);
		gu = ij * du;
		gv = ij * dv;
	}
	float lgv = length(gv);
	float lane_w = 1.0 / max(length(gu), 1e-4);
	bool lane = lgv > 0.3 && lgv < 3.0 && lane_w > 0.8 && lane_w < 12.0;
	vec2 along = lane ? gv / lgv : vec2(0.0, 1.0);
	float s = UV.y;

	vec3 c;
	// how much lane or gore paint covers this pixel (paint keeps its own sheen at night)
	float paint_a = 0.0;
	float rough = 0.9;
	float spec = 0.35;
	float ao = 1.0;
	// the surface's height in metres (the depth layer)
	float hgt = 0.0;
	// a kerb's shading normal (world): rounded over its arris
	vec3 kerb_n = wn;
#ifdef SURF_SETS
	// (P2-745) the scanned asphalt's share (whole within 30 m, none from 45 m: no read past it), its tangent normal,
	// packed map and the slope's strength where dust, paint and covers lie over it
	float ss_f = 0.0;
	vec3 ss_nts = vec3(0.0, 0.0, 1.0);
	vec3 ss_orm = vec3(1.0);
	float ss_k = 1.0;
#endif

	if (surface == 0 || surface == 1 || surface == 2) {
		float grain;
#ifdef SURF_SETS
		vec3 ss_r = vec3(1.0);
		if (sets_on > 0.5 && dist < 45.0) {
			ss_f = 1.0 - smoothstep(30.0, 45.0, dist);
			vec3 alb;
			// two draws of the 2 m scan blended by a slow noise (no repeat lines up), one read of the draw that holds the pixel
			ss_read(6, w, dwx, dwy, smoothstep(0.35, 0.65, n2(w * 0.21 + 5.0)), 0.0, true, alb, ss_nts, ss_orm);
			// the scan's light and a little of its colour as a ratio to its mean: the road keeps its signed tone
			// (its stones' light lifted 1.8 times: the scan's aggregate is finer and flatter than the city's worn roads)
			ss_r = max(1.0 + (ss_coat(vec3(1.0), alb, 6, 0.4) - 1.0) * 1.8, vec3(0.3));
		}
		c = asphalt(w, near, wear, 1.0 - ss_f, grain) * mix(vec3(1.0), ss_r, ss_f);
#else
		c = asphalt(w, near, wear, 1.0, grain);
#endif
		float cl = lane ? floor(UV2.x + 0.5) : -1.0;
		float cr = lane ? floor(UV2.y + 0.5) : -1.0;
		float dl = lane ? UV.x * lane_w : BIG;
		float dr = lane ? (1.0 - UV.x) * lane_w : BIG;
		float aa = lane ? max(fwidth(UV.x) * lane_w, 0.004) : 0.01;
		// tyre lanes: two darker, polished bands a lane, their edges wandering
		float track = 0.0;
		if (lane && surface == 0) {
			float x = UV.x * lane_w - lane_w * 0.5 + 0.12 * (n2(vec2(s * 0.06, 3.0)) - 0.5);
			track = smoothstep(0.42, 0.12, abs(abs(x) - 0.82)) * (0.55 + 0.45 * n2(vec2(s * 0.25, 1.0 + step(0.0, x))));
			c *= 1.0 - 0.2 * track * (0.6 + 0.4 * wear);
		}
		// (P2-797, ground bench g3, punch rows 72 and 102: no wheel paths, cracks or seams read on the corridor's
		// carriageway and its patches were flat blots) Netaji Subhash Marg after years of buses: the wheel paths darker
		// and smoother, hairline cracks wandering along them, some sealed in a band of black bitumen a few centimetres
		// wide, and trench repairs in newer, darker asphalt with a sealed seam round a ragged edge
		if (lane && surface == 0 && in_wall && dist < 60.0) {
			vec2 cfw = fwidth(w);
			float cq = max(cfw.x, cfw.y);
			c *= 1.0 - 0.12 * track;
			float cn = abs(n2(w * 1.1 + 23.0) - 0.5);
			float reach = smoothstep(0.4, 0.56, n2(w * 0.07 + 41.0)) * (0.45 + 0.55 * track);
			float crack = (1.0 - smoothstep(0.0, 0.013 + cq * 0.6, cn)) * reach * (1.0 - smoothstep(0.04, 0.1, cq));
			float sealed = (1.0 - smoothstep(0.018, 0.03 + cq * 0.6, cn)) * reach * step(0.55, n2(w * 0.031 + 7.0));
			c = mix(c, GRIME * 1.3, sealed * 0.55);
			c = mix(c, c * 0.4, crack * 0.75);
			float x0 = UV.x * lane_w;
			float pid = floor(s / 9.0);
			float ph = h2(vec2(pid, 5.0 + cl * 3.0 + cr * 7.0));
			if (ph > 0.55) {
				vec2 pc = vec2(pid * 9.0 + 2.0 + 5.0 * h2(vec2(pid, 6.0)), 0.6 + (lane_w - 1.2) * h2(vec2(pid, 8.0)));
				vec2 ph2 = vec2(0.5 + 0.9 * h2(vec2(pid, 9.0)), 0.35 + 0.5 * h2(vec2(pid, 10.0)));
				vec2 q = abs(vec2(s, x0) - pc) - ph2;
				float psd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.06 + 0.04 * (n2(w * 6.0 + 2.0) - 0.5) + 0.02 * (n2(w * 23.0) - 0.5);
				float inside = 1.0 - smoothstep(-cq, cq, psd);
				float seam = (1.0 - smoothstep(0.015, 0.035 + cq, abs(psd))) * (1.0 - smoothstep(0.03, 0.08, cq));
				c = mix(c, c * vec3(0.8, 0.81, 0.84), inside * (0.7 + 0.25 * n2(w * 2.3 + 6.0)));
				c = mix(c, GRIME * 1.2, seam * 0.6);
			}
		}
		// the aggregate stands 1 to 2 mm proud of the binder, less where tyres have polished it
		hgt = grain * 0.0034 * (1.0 - 0.5 * track);
		// edges: the kerb side of an edge lane (code 3) or of a gali (code 0)
		float e = BIG;
		if (lane) {
			if (cl > 2.5 || cl < 0.5) e = min(e, dl);
			if (cr > 2.5 || cr < 0.5) e = min(e, dr);
		}
		float oil = 0.0;
		float damp = 0.0;
		float cover = 0.0;
		float patchy = 0.0;
		if (dist < 110.0) {
			if (use_decals > 0.5) {
				vec2 dpx = dwx;
				vec2 dpy = dwy;
				// the marks sheet: one item at most per 10 m world cell, more where the area is worn; long items lie along
				// the lane, round ones any way
				vec2 cid = floor(w / 10.0);
				float h = h2(cid + 17.0);
				float more = 0.35 + 0.65 * wear;
				int k = -1;
				float turn = 0.0;
				float sc = 1.0;
				float la = atan(along.x, along.y);
				if (h < 0.12 * more) { k = 3; }
				else if (h < 0.2 * more) { k = 4; }
				else if (h < 0.2 * more + 0.12) { k = 2; turn = h2(cid + 31.0) * 6.283; sc = 0.75; }
				else if (h < 0.2 * more + 0.2) { k = 5; turn = h2(cid + 31.0) * 6.283; }
				else if (h < 0.3 * more + 0.2) { k = h2(cid + 4.0) < 0.5 ? 0 : 1; sc = 0.55 + 0.4 * h2(cid + 37.0); turn = (h2(cid + 23.0) - 0.5) * 1.2; }
				else if (h < 0.3 * more + 0.25) { k = 7; sc = 0.9; turn = (h2(cid + 23.0) - 0.5) * 0.3; }
				else if (h < 0.3 * more + 0.28) { k = 11; sc = 0.6; turn = h2(cid + 31.0) * 6.283; }
				else if (h < 0.3 * more + 0.3 + 0.06 * wear) { k = 12; sc = 0.6; turn = h2(cid + 31.0) * 6.283; }
				if (k >= 0) {
					if (k == 0 || k == 1 || k == 7 || k == 3 || k == 4) {
						turn += lane ? -la + 1.5708 : h2(cid + 29.0) * 6.283;
					}
					vec4 r = MK_RECT[k];
					vec2 sz = (r.zw - r.xy) * 4.0 * sc;
					float rad = length(sz) * 0.5 + 0.1;
					vec2 room = vec2(max(10.0 - 2.0 * rad, 0.0));
					vec2 ctr = (cid + 0.5) * 10.0 + (vec2(h2(cid + 41.0), h2(cid + 43.0)) - 0.5) * room;
					vec4 d = decal(tex_marks, r, rot(w - ctr, turn), sz, rot(dpx, turn), rot(dpy, turn));
					float a = smoothstep(0.1, 0.55, d.a);
					// (P2-308 batch 2, judge review 2 v11: a patch repair read as a dark rounded card, the oil as pasted
					// black blotches) a repair and a stain soak into the asphalt: a wide soft edge broken by the grain, the
					// repair a shade off the road, the oil a darkening of it, not a paint of the sheet's own black
					bool soak = k == 2 || k == 3 || k == 4 || k == 5;
					if (soak) {
						a = smoothstep(0.04, 0.9, d.a) * (0.65 + 0.35 * n2(w * 2.3 + float(k) * 7.0));
					}
					vec3 dc = (k == 2 || k == 5) ? c * mix(vec3(1.0), min(d.rgb / ASPHALT_MEAN, vec3(1.0)), 0.55) : min(d.rgb / ASPHALT_MEAN, vec3(1.35)) * tone * 0.92 * ASPHALT_COOL;
					c = mix(c, dc, a * (k == 11 ? 0.5 : (soak ? 0.75 : 0.9)));
					oil = (k == 2 || k == 5) ? a : 0.0;
					patchy = (k == 3 || k == 4) ? a : 0.0;
					// a patch repair sits a few millimetres proud, a crack is a groove, gravel lies on top
					hgt += patchy * 0.005 - ((k == 0 || k == 1) ? a * 0.004 : 0.0) + (k == 12 ? a * 0.004 * dot(d.rgb, vec3(1.5)) : 0.0);
				}
				// the wet sheet: a damp patch or a puddle in a 24 m cell now and then (wetter in the old city)
				vec2 wid = floor(w / 24.0);
				if (h2(wid + 53.0) < 0.06 + 0.1 * wear + 0.1 * drains) {
					int wk = int(h2(wid + 59.0) * 2.99);
					vec4 r = WET_RECT[wk];
					vec2 sz = (r.zw - r.xy) * 4.0 * 0.9;
					float ang = h2(wid + 61.0) * 6.283;
					vec2 ctr = (wid + 0.5) * 24.0 + (vec2(h2(wid + 67.0), h2(wid + 71.0)) - 0.5) * 18.0;
					vec4 d = decal(tex_wet, r, rot(w - ctr, ang), sz, rot(dpx, ang), rot(dpy, ang));
					damp = smoothstep(0.1, 0.55, d.a);
					c *= 1.0 - 0.35 * damp;
				}
				// a manhole cover in about half the 30 m cells, in the lanes
				if (lane && surface == 0) {
					vec2 mid = floor(w / 30.0);
					if (h2(mid + 7.0) < 0.5) {
						vec2 mc = (mid + 0.5) * 30.0 + (vec2(h2(mid + 8.0), h2(mid + 9.0)) - 0.5) * 26.0;
						float ma = h2(mid + 3.0) * 6.283;
						vec4 r6 = MK_RECT[6];
						vec4 dm = decal(tex_marks, r6, rot(w - mc, ma), (r6.zw - r6.xy) * 4.0 * 0.8, rot(dpx, ma), rot(dpy, ma));
						cover = smoothstep(0.1, 0.55, dm.a);
						// (P2-308, judge review 2 v11: a flat black card) cast iron a shade under the asphalt, its pattern kept
						c = mix(c, min(dm.rgb, vec3(0.36)) * 0.8, cover);
						// the cover sits a little proud or sunk: a dark ring of tar round it
						float ring = smoothstep(0.05, 0.0, abs(length(w - mc) - 0.33));
						c *= 1.0 - 0.45 * ring;
						// sunk a centimetre in its frame, the cast pattern standing out of it
						hgt += cover * (dot(dm.rgb, vec3(0.012)) - 0.01) - ring * 0.004;
					}
				}
				// a drain grating at the kerb every 20 to 35 m of an edge lane (not on a gali: it drains to its channel)
				if (lane && e < 1.0 && surface == 0 && drains < 0.5) {
					float side = dl < dr ? 0.0 : 1.0;
					float gk = floor(s / 27.0);
					if (h2(vec2(gk, side + 11.0)) < 0.7) {
						float gs = (gk + 0.25 + 0.5 * h2(vec2(gk, side + 13.0))) * 27.0;
						vec2 gp = vec2(e - 0.32, s - gs);
						vec4 r8 = MK_RECT[8];
						float sg = side < 0.5 ? lane_w : -lane_w;
						vec4 dg = decal(tex_marks, r8, gp, (r8.zw - r8.xy) * 4.0 * 0.78, vec2(du.x * sg, dv.x), vec2(du.y * sg, dv.y));
						float ga = smoothstep(0.1, 0.55, dg.a);
						// (P2-308, judge review 2 v16: the grating read as a missing gutter slab) its iron bars over the dark sump
						c = mix(c, min(dg.rgb, vec3(0.4)) * 0.78, ga);
						cover = max(cover, ga);
						hgt += ga * (dot(dg.rgb, vec3(0.02)) - 0.012);
					}
				}
			} else {
				// procedural stand-ins for the sheets: oil stains, patch repairs, cracks, a manhole cover
				vec2 oid = floor(w / 7.0);
				vec2 of = w - (oid + 0.5) * 7.0 - (vec2(h2(oid + 2.0), h2(oid + 5.0)) - 0.5) * 3.0;
				oil = step(0.8, h2(oid)) * smoothstep(0.9, 0.3, length(of * vec2(1.0, 0.6)) + 0.5 * n2(w * 2.3));
				c *= 1.0 - 0.35 * oil;
				vec2 pid = floor(w / 11.0);
				vec2 pf = w - (pid + 0.5) * 11.0;
				vec2 hs = vec2(1.0 + 1.6 * h2(pid), 0.7 + 0.6 * h2(pid + 9.0));
				float pd = max(abs(pf.x) - hs.x, abs(pf.y) - hs.y);
				float has = step(1.0 - 0.18 * (0.3 + wear), h2(pid + 3.0));
				patchy = has * smoothstep(0.02, -0.02, pd);
				c *= 1.0 - has * (0.15 * patchy + 0.3 * smoothstep(0.03, 0.0, abs(pd)));
				float crack = (1.0 - smoothstep(0.0, 0.012, abs(n2(w * 0.45 + 3.0) - 0.5))) * smoothstep(0.55, 0.7, n2(w * 0.06 + 9.0)) * wear;
				c *= 1.0 - 0.45 * crack * near;
				hgt += has * smoothstep(0.03, -0.03, pd) * 0.005 - crack * 0.004;
				damp = smoothstep(0.7, 0.76, fbm(w * 0.05 + 9.0)) * (0.4 + wear);
				c *= 1.0 - 0.3 * damp;
				if (lane && surface == 0) {
					vec2 mid = floor(w / 30.0);
					vec2 md = w - (mid + 0.5) * 30.0 - (vec2(h2(mid + 8.0), h2(mid + 9.0)) - 0.5) * 26.0;
					float mr = length(md);
					cover = step(h2(mid + 7.0), 0.5) * smoothstep(0.32, 0.30, mr);
					float ribs = step(0.5, fract(md.x * 9.0)) * step(0.5, fract(md.y * 9.0));
					c = mix(c, vec3(0.04) * (1.0 + 0.7 * ribs * near), cover);
					hgt += cover * (0.004 * ribs - 0.01);
				}
			}
		}
		// open drains in the old city: a channel along the kerb edge under concrete slabs, some missing or broken
		float drain = 0.0;
		float ch_w = 0.0;
		if (lane && e < 0.6 && drains > 0.02) {
			float side = dl < dr ? 0.0 : 1.0;
			float run = floor(s / 30.0);
			if (h2(vec2(run, side + 41.0)) < drains) {
				float dw = 0.32 + 0.06 * h2(vec2(run, side + 43.0));
				float in_ch = smoothstep(dw + aa, dw - aa, e);
				ch_w = dw;
				float slab = floor(s / 0.62);
				// (P2-308, judge review 2 v16: two dark missing slabs in a row read as an unfinished gutter) a slab off
				// now and then, not one in four
				float open = step(0.93, h2(vec2(slab, side + run * 7.0)));
				float joint = smoothstep(0.03, 0.0, abs(fract(s / 0.62) - 0.5) - 0.47);
				vec3 sc = CONCRETE * (0.75 + 0.3 * h2(vec2(slab, 5.0))) * (0.8 + 0.25 * n2(w * 9.0));
				sc = mix(sc, DUST, 0.35 * n2(w * 3.0 + slab));
				sc *= 1.0 - 0.5 * joint;
				// the channel: black water and sludge between two lips
				vec3 ch = mix(vec3(0.012, 0.012, 0.01), vec3(0.04, 0.035, 0.02), n2(w * 6.0));
				float lip = smoothstep(0.05, 0.0, abs(e - dw));
				vec3 dcol = mix(sc, ch, open);
				dcol = mix(dcol, CONCRETE * 0.6, lip * 0.7);
				c = mix(c, dcol, in_ch);
				drain = in_ch * open;
				// the slabs lie a little proud of the road, their joints open, a missing one is a hole
				hgt = mix(hgt, 0.012 - 0.01 * joint + 0.002 * (n2h(w * 40.0) - 0.5), in_ch) - drain * 0.08;
				e = max(e - dw, 0.0);
			}
		}
		// lane paint: dashed lines between lanes of one way, a centre line between the two ways, an edge line inside
		// the kerb on painted main roads; each line half drawn by the lane on its side, its edges ragged
		if (lane && surface == 0 && paint_lvl > 0.12 && dist < 160.0 && (lane_w > 2.9 || paint_lvl > 0.7)) {
			float fresh = smoothstep(0.75, 1.0, paint_lvl) * step(0.55, h2(vec2(floor(s / 60.0), 3.0)));
			// (P2-754, punch row 66: crisp fresh dashes on the golden street) inside the corridor no line is fresh
			if (in_wall) fresh = 0.0;
			float cov = 0.0;
			vec3 pcol = PAINT_WHITE;
			for (int side = 0; side < 2; side++) {
				float code = side == 0 ? cl : cr;
				float d = side == 0 ? dl : dr;
				float sd = float(side) * 17.0;
				float rag = 0.012 * (n2(vec2(s * 2.7, 3.0 + sd)) - 0.5) + 0.008 * (n2(vec2(s * 23.0, 5.0 + sd)) - 0.5) + 0.02 * (h2(vec2(floor(s / 9.0), 7.0)) - 0.5);
				// (P2-797, punch row 66: the dashes of g3 cleanly cut where the dated photo's are worn through at their
				// edges) inside the corridor a line's edge is broken: bitten in by a few centimetres in places
				if (in_wall) rag += 0.026 * (n2(w * 7.0 + 3.0 + sd) - 0.5) - 0.02 * smoothstep(0.55, 0.75, n2(w * 3.1 + 9.0 + sd));
				if (code > 0.5 && code < 1.5) {
					float hw = (in_wall ? 0.075 : 0.06) + rag;
					float on = step(fract((s + 0.05 * (n2(vec2(d * 30.0, s)) - 0.5)) / 7.5), 0.4);
					cov = max(cov, on * smoothstep(hw + aa, hw - aa, d));
				} else if (code > 1.5 && code < 2.5) {
					if (ceremonial) {
						float hw = 0.07 + rag;
						float on = step(fract((s + 0.05 * (n2(vec2(d * 30.0, s)) - 0.5)) / 9.0), 0.45);
						cov = max(cov, on * smoothstep(hw + aa, hw - aa, d));
					} else if (yellow) {
						float hw = 0.05 + rag;
						cov = max(cov, smoothstep(hw + aa, hw - aa, abs(d - 0.1)));
						pcol = PAINT_YELLOW;
					} else {
						float hw = 0.075 + rag;
						cov = max(cov, smoothstep(hw + aa, hw - aa, d));
					}
				} else if (code > 2.5) {
					bool main_road = paint_lvl > 0.55 && ((cl < 2.5 || cr < 2.5) || paint_lvl > 0.85);
					if (main_road || ceremonial) {
						float hw = 0.07 + rag;
						// (P2-308) inside a kerb drain's slabs, never painted on them
						float ce = smoothstep(hw + aa, hw - aa, abs(d - 0.28 - ch_w));
						cov = max(cov, ce);
						if (ceremonial && ce > 0.0) pcol = PAINT_YELLOW;
					}
				}
			}
			// an old line left beside a repaint now and then (the repaint a hand off)
			if (cov > 0.0) {
				float paint_wear = clamp(wear * 0.75 + (1.0 - paint_lvl) * 0.6, 0.0, 1.0);
				// (P2-308, judge review 2 v20: the corridor's carriageway read with no lane or edge line at all at 15 m,
				// where the same road outside it has its dashes) worn and dusty, still a line
				paint_wear = in_wall ? 0.7 : paint_wear;
				float gone;
				vec3 col = worn_paint(pcol * (1.0 + 0.08 * (h2(vec2(floor(s / 23.0), 9.0)) - 0.5)), c, w, paint_wear, fresh, gone);
				// off-colour repaint stretches: creamier, or a whiter fresh coat
				float rep = h2(vec2(floor(s / 31.0), 21.0));
				col = mix(col, col * vec3(1.06, 1.0, 0.82), step(0.82, rep) * (pcol.b > 0.3 ? 1.0 : 0.0));
				// tyre scuffs: dark rubber streaks along the lane over the paint
				float scuff = smoothstep(0.62, 0.85, n2(vec2(s * 0.8, (UV.x * lane_w) * 14.0))) * (0.3 + 0.7 * wear);
				col = mix(col, GRIME, scuff * 0.55);
				// where the area's paint is faded, whole stretches of line are gone (a stretch in two or three left)
				float keep = paint_lvl > 0.6 ? 1.0 : step(h2(vec2(floor(s / 14.0), 31.0)), (paint_lvl - 0.1) * 1.4) * (0.45 + paint_lvl);
				if (in_wall) {
					// worn by years of wheels: each dash faded to a dusty grey-white, worn through to the asphalt in
					// islands (chips a few centimetres across inside bigger bare patches), a stretch here and there almost gone
					float bare = smoothstep(0.5, 0.62, n2(vec2(s * 1.3, (UV.x * lane_w) * 3.0) + 5.0) * 0.65 + n2(w * 9.0 + 3.0) * 0.35);
					float chips = step(0.62, n2(w * 23.0 + 11.0)) * (1.0 - smoothstep(8.0, 25.0, dist));
					keep *= (1.0 - bare) * (1.0 - chips * 0.8) * mix(1.0, 0.35, step(0.7, h2(vec2(floor(s / 22.0), 41.0))));
					col = mix(col, mix(c * 1.4, DUST * 1.8, 0.5), 0.3 + 0.18 * n2(w * 0.8 + 4.0));
				}
				float a = cov * (1.0 - gone) * keep * mix(1.0, 0.55, smoothstep(60.0, 150.0, dist));
				c = mix(c, col, a);
				rough = mix(rough, 0.62, a);
				paint_a = a;
			}
		}
		// the gore: worn white chevrons on the asphalt between the edge lines
		if (surface == 2 && lane) {
			float x = UV.x * lane_w;
			float band = fract((s + x * 1.0) / 3.0);
			float hw = 0.3 / 3.0;
			float cov = smoothstep(hw + 0.01, hw - 0.01, abs(band - 0.5)) + smoothstep(0.08 + aa, 0.08 - aa, abs(min(x, lane_w - x) - 0.15));
			float gone;
			vec3 col = worn_paint(PAINT_WHITE, c, w, clamp(wear + 0.2, 0.0, 1.0), 0.0, gone);
			paint_a = clamp(cov, 0.0, 1.0) * (1.0 - gone);
			c = mix(c, col, paint_a);
		}
		// road paint is a film 2 mm thick that fills the aggregate under it
		hgt = mix(hgt, hgt * 0.35 + 0.002, paint_a);
		// dust, grit and a little litter swept to the kerbs: an uneven band, a few centimetres to most of a metre
		// wide, thicker where the area is dirty; junctions take a thin film of dust all over
		float reach = 0.06 + (0.25 + 0.5 * wear) * fbm(vec2(s * 0.09, 1.0)) * fbm(vec2(s * 0.31, 4.0) + 2.0) * 2.2;
		float drift = lane ? smoothstep(reach + 0.15, max(reach - 0.3, 0.0), e + 0.12 * (n2(w * 2.7) - 0.5)) : 0.0;
		if (surface == 1) {
			drift = max(drift, 0.35 + 0.3 * n2(w * 0.6));
		}
		float film = lane ? 0.0 : 0.12 + 0.18 * wear * fbm(w * 0.11);
		c = mix(c, DUST, clamp(drift * (0.3 + 0.35 * n2(w * 3.3)) + film * n2(w * 0.8 + 5.0), 0.0, 0.85) * (1.0 - drain));
		// grit: small light and dark stones, thicker in the band
		vec2 fw = fwidth(w);
		float fpw = max(fw.x, fw.y);
		float gd = 0.02 + 0.3 * max(drift, film);
		float grit = chips(w + 11.3, 0.022, gd, fpw);
		c = mix(c, mix(vec3(0.03, 0.027, 0.024), DUST * 1.4, n2(w * 4.0 + 3.0)), grit * 0.45);
		// the dust band lies over the aggregate, the stones on it
		hgt = mix(hgt, hgt * 0.4, clamp(drift, 0.0, 1.0)) + grit * 0.004;
		// litter in the band: a scrap of paper, plastic or a dry leaf now and then
		vec2 lc = floor(w * 3.0);
		vec2 lf = fract(w * 3.0) - 0.5;
		float lh = h2(lc + 77.0);
		float lit = step(0.9 - 0.06 * wear, lh) * step(0.35, drift) * smoothstep(0.12, 0.07, max(abs(lf.x + lf.y * 0.4), abs(lf.y) * 1.6));
		vec3 lcol = lh > 0.985 ? vec3(0.55, 0.53, 0.48) : (lh > 0.96 ? vec3(0.08, 0.14, 0.35) : vec3(0.22, 0.13, 0.05));
		c = mix(c, lcol, lit * near * (1.0 - clamp(max(fw.x, fw.y) * 6.0, 0.0, 1.0)));
		hgt += lit * 0.003;
#ifdef SURF_SETS
		// the dust band, the paint film, the covers and the drains lie over the scanned aggregate
		ss_k = (1.0 - 0.7 * clamp(drift, 0.0, 1.0)) * (1.0 - 0.7 * paint_a) * (1.0 - cover) * (1.0 - drain);
#endif
		// rough asphalt, a little smoother where tyres polish it, wet only on oil and damp patches
		rough = min(rough, 0.92 - 0.12 * track - 0.55 * oil - 0.7 * damp * (0.5 + 0.5 * n2(w * 4.0)) - 0.25 * cover) + 0.05 * drift;
		rough = mix(rough, 0.12, drain * 0.8);
		spec = 0.35 + 0.15 * damp;
		ao = 1.0 - 0.25 * smoothstep(0.5, 0.0, e);
	} else if (surface == 3) {
		// a steel expansion joint: ribs across, rust and grit in the gaps
		c = mix(vec3(0.05, 0.048, 0.045), vec3(0.11, 0.06, 0.03), n2(w * 3.0));
		float rx = fract(dot(w, vec2(0.7, 0.7)) * 8.0);
		float rib = step(0.5, rx);
		c *= 0.7 + 0.5 * rib;
		c = mix(c, DUST, 0.3 * n2(w * 7.0));
		// the ribs stand 4 mm over the gaps, grit lying in them
		c *= 1.0 + (n2(w * 90.0) - 0.5) * 0.25 * near;
		hgt = 0.004 * smoothstep(0.4, 0.5, rx) * smoothstep(1.0, 0.9, rx) + 0.0015 * (n2h(w * 90.0) - 0.5);
		rough = 0.55;
		spec = 0.5;
	} else if (surface == 4) {
		// a stop line or a zebra bar: worn paint, ragged and uneven edges, chipped, dirty, scuffed by tyres
		vec2 p = UV;
		vec2 dim = max(UV2, vec2(0.01));
		float dx = min(p.x, dim.x - p.x);
		float dy = min(p.y, dim.y - p.y);
		float inner = min(dx, dy);
		float mark_id = h2(floor(w * 0.5) + 1.0);
		float rag = 0.022 * (n2(w * 6.5) - 0.5) + 0.012 * (n2(w * 27.0) - 0.5) + 0.018 * mark_id;
		float aa = max(fwidth(inner), 0.003);
		float cov = smoothstep(rag - aa, rag + aa, inner);
		float grain;
		vec3 under = asphalt(w, near, wear, 1.0, grain);
		float fresh = step(0.86, mark_id) * smoothstep(0.7, 1.0, paint_lvl);
		float gone;
		vec3 col = worn_paint(PAINT_WHITE * (0.93 + 0.12 * mark_id), under, w, clamp(wear * 0.9 + (1.0 - paint_lvl) * 0.5, 0.0, 1.0), fresh, gone);
		col = mix(col, col * vec3(1.05, 1.0, 0.84), step(0.75, h2(floor(w * 0.2) + 5.0)));
		// tyre scuffs: dark streaks, heaviest in the wheel paths
		float scuff = smoothstep(0.6, 0.85, n2(w * vec2(1.3, 1.3) + 3.0)) * smoothstep(0.4, 0.7, n2(w * 0.4 + 8.0));
		col = mix(col, GRIME, scuff * (0.35 + 0.4 * wear));
		if (in_wall) {
			// (P2-754, punch row 66: crisp fresh dashes on the golden street) years of wheels: the paint faded to a dusty
			// grey-white, worn through in the wheel paths and broken into islands at the ends, now and then a mark nearly gone
			float bite = smoothstep(0.4, 0.52, n2(w * vec2(1.6, 0.8) + 7.0) * 0.65 + n2(w * 9.0 + 2.0) * 0.35);
			gone = max(gone, max(bite, step(0.62, n2(w * 23.0 + 11.0)) * 0.8 * (1.0 - smoothstep(8.0, 25.0, dist))));
			gone = max(gone, step(0.78, mark_id) * smoothstep(0.35, 0.55, n2(w * 2.2 + 13.0)));
			col = mix(col, mix(under * 1.5, DUST * 1.6, 0.5), 0.35 + 0.25 * n2(w * 0.7 + 4.0));
		}
		float a = cov * (1.0 - gone);
		if (a < 0.5 && dist < 80.0) {
			discard;
		}
		c = mix(under * 0.9, col, smoothstep(0.5, 1.0, a));
		rough = mix(0.88, 0.6, a);
		hgt = grain * 0.0034 * (1.0 - 0.65 * a) + 0.002 * a;
	} else if (surface == 6) {
		// a median's top (P2-104, until P2-079 builds Delhi medians): packed dusty soil with patches of dry grass and a few
		// low dark clumps, more and greener grass where the area is kept (low wear); never the flat pale green slab
		float big = fbm(w * 0.09 + 5.0);
		float mid = fbm(w * 0.6 + 17.0);
		vec3 soil = vec3(0.115, 0.097, 0.072) * (0.8 + 0.4 * big) * (1.0 + (n2(w * 9.0) - 0.5) * 0.25 * near);
		float cover = mix(0.25, -0.1, wear);
		float grass = smoothstep(0.42, 0.62, mid + cover + (big - 0.5) * 0.3);
		vec3 gc = mix(vec3(0.115, 0.105, 0.055), vec3(0.06, 0.075, 0.03), smoothstep(0.35, 0.7, n2(w * 0.35 + 2.0)) * (1.0 - 0.5 * wear));
		gc *= 0.8 + 0.4 * n2(w * 23.0) * (0.4 + 0.6 * near);
		c = mix(soil, gc, grass * 0.9);
		float clump = smoothstep(0.7, 0.8, n2(w * 1.6 + 3.0)) * grass;
		c = mix(c, vec3(0.03, 0.042, 0.018), clump * 0.75);
		c = mix(c, DUST, 0.25 * smoothstep(0.55, 0.85, fbm(w * 0.3 + 9.0)) * (0.4 + 0.6 * wear));
		// (P2-298: the median's top along the eye at 6 to 40 m read one tone, 0.0094 against 0.011) clods, hollows and
		// dust in patches a third of a metre to a metre across, the scale that still reads there
		float mband = smoothstep(5.0, 12.0, dist) * (1.0 - smoothstep(40.0, 90.0, dist));
		c *= 1.0 + ((fbm(w * 1.1 + 71.0) - 0.5) * 0.3 + (n2(w * 2.3 + 37.0) - 0.5) * 0.18) * mband;
		// up close (P2-083 step 2: the audit read the top as one flat tone): crumbs of soil, small stones and dry
		// leaves on the bare ground, blades in the grass; each fades to its mean with distance
		vec2 fwm = fwidth(w);
		float fpm = max(fwm.x, fwm.y);
		float crumb = n2(w * 37.0) - 0.5;
		float fine = n2(w * 113.0) - 0.5;
		// (P2-275: a planter top of the Chowk read 0.0102 near detail against 0.011: the crumbs a fifth stronger)
		c *= 1.0 + (crumb * 0.41 + fine * 0.26) * near * mix(1.0, 0.75, grass);
		float stone = chips(w + 5.7, 0.045, 0.16 * (1.0 - grass), fpm);
		c = mix(c, mix(vec3(0.2, 0.185, 0.16), vec3(0.055, 0.05, 0.045), step(0.5, h2(floor((w + 5.7) / 0.045) + 9.0))), stone * 0.7);
		float leaf = chips(w + 21.3, 0.09, 0.07, fpm);
		c = mix(c, vec3(0.16, 0.1, 0.035) * (0.7 + 0.6 * n2(w * 9.0)), leaf * 0.75 * near);
		// (P2-310 round 2, owner photo 02 of Netaji Subhash Marg: a little litter in the wall median's soil) now and then
		// a scrap of paper, a torn plastic bag or a wrapper, 8 to 25 cm, each its own turn; gone to its mean once small
		float lit = 0.0;
		vec3 lcol = vec3(0.0);
		if (in_wall) {
			vec2 lq = floor(w * 2.2);
			float lh = h2(lq + 131.0);
			float la = h2(lq + 7.0) * 6.2832;
			vec2 lf = fract(w * 2.2) - 0.5 - (vec2(h2(lq + 3.0), h2(lq + 5.0)) - 0.5) * 0.3;
			vec2 rl = vec2(cos(la) * lf.x + sin(la) * lf.y, -sin(la) * lf.x + cos(la) * lf.y);
			vec2 hs = vec2(0.09 + 0.18 * h2(lq + 11.0), 0.06 + 0.1 * h2(lq + 13.0));
			// a ragged edge, crumpled
			float rag = (n2(w * 41.0) - 0.5) * 0.05;
			float sd = max(abs(rl.x) - hs.x, abs(rl.y) - hs.y) + rag;
			float aa = max(fpm * 2.2, 0.004);
			lit = step(0.95, lh) * (1.0 - smoothstep(-aa, aa, sd)) * near * (1.0 - clamp(fpm * 5.0, 0.0, 1.0));
			float pick = h2(lq + 17.0);
			lcol = pick < 0.4 ? vec3(0.5, 0.49, 0.45) : (pick < 0.6 ? vec3(0.07, 0.12, 0.3) : (pick < 0.8 ? vec3(0.36, 0.08, 0.1) : vec3(0.025, 0.025, 0.028)));
			lcol *= 0.75 + 0.5 * n2(w * 23.0);
			c = mix(c, lcol, lit * 0.9);
		}
		// clods and stones stand out of the soil, tufts out of the grass
		hgt = 0.014 * (n2h(w * 9.0) - 0.5) + 0.006 * (n2h(w * 37.0) - 0.5) + 0.002 * (n2h(w * 113.0) - 0.5) + 0.006 * stone + 0.002 * leaf + grass * (0.012 * (n2h(w * 23.0) - 0.5) + 0.03 * clump);
		hgt = mix(hgt, 0.01 + 0.004 * n2h(w * 41.0), lit);
		rough = mix(0.95, 0.6, lit);
		spec = 0.25;
	} else {
		// a kerb: concrete kerb stones, painted in alternate colours in runs where the area paints them. One wear for
		// the top and the upright face: soft chips 1 to 10 cm (filtered, they fade to their mean when under two
		// pixels), most on the arris and low on the face where tyres and feet hit, tyre scuffs and splash dirt low on
		// the face, dust on the top; every term is anti-aliased so nothing sparkles in motion.
		bool face = UV.y < -0.5;
		float hk = face ? -UV.y - 1.0 : 0.0;
		float hh = face ? max(UV2.x, 0.04) : 0.0;
		// along the kerb: one direction a triangle from the mesh (tile_mesh.gd kerb_faces), so a stripe's place does
		// not hang on screen derivatives
		bool frame = length(gu) > 0.5;
		vec2 al = normalize(v_al + vec2(1e-6, 0.0));
		float ks = dot(w, al);
		// metres from the arris: on the face up to its top, on the top in from the road side (the border coded 3)
		float kw = 1.0 / max(length(gu), 1e-3);
		float arris = face ? hh - hk : (frame ? (UV2.x > 2.5 ? UV.x * kw : (UV2.y > 2.5 ? (1.0 - UV.x) * kw : 0.3)) : 0.3);
		vec2 sp = face ? vec2(ks, v_w.y) : vec2(ks, dot(w, vec2(-al.y, al.x)));
		vec2 fs = fwidth(sp);
		float fp = max(max(fs.x, fs.y), 1e-4);
		float stone = floor(ks / 0.9);
		vec3 base = CONCRETE * (0.85 + 0.22 * h2(vec2(stone, 4.0))) * (0.88 + 0.24 * fbm(w * 1.3));
		float runs = h2(floor(ks / 40.0) + vec2(kerb_kind, 9.0));
		bool painted = kerb_kind > 0.5 && kerb_kind < 2.5 && runs < kerb_share;
		// the ceremonial kerb is the red granite of the flush verge (sheet india_gate_kartavya_path C7, C8)
		if (ceremonial) base = vec3(0.30, 0.13, 0.095) * (0.85 + 0.22 * h2(vec2(stone, 4.0))) * (0.9 + 0.2 * fbm(w * 1.3));
		// the joint between stones: a soft dark line, its place a little uneven
		float jt = abs(fract(ks / 0.9 + 0.02 * (h2(vec2(stone, 2.0)) - 0.5)) - 0.5) * 0.9;
		float joint = smoothstep(0.006 + fp, 0.0, 0.45 - jt);
		float zone = face ? 0.06 + 0.95 * smoothstep(0.035, 0.0, arris) + 0.6 * smoothstep(0.05, 0.0, hk) : 0.06 + 0.95 * smoothstep(0.05, 0.0, arris);
		float dens = clamp(zone * (0.3 + 0.6 * wear), 0.0, 0.8);
		// (P2-083 fix round: chips of a 4.5 cm cell were 2 to 5 pixels at 2 m and read as pixel squares along the arris;
		// fewer, larger flakes with a soft rim read as broken concrete)
		float chip = max(chips(sp, 0.07, dens * 0.8, fp), chips(sp + 3.7, 0.16, dens * 0.3, fp));
		// the cast concrete's own surface (P2-083 step 2: the audit read the kerb as one flat tone between the chips):
		// sand grains and pores, a few blowholes from the mould, a broad stain; in the kerb's own frame, mipped
		float pore = n2(sp * 61.0) - 0.5;
		float sand = n2(sp * 173.0) - 0.5;
		float hole = chips(sp + 9.1, 0.014, 0.07, fp);
		base *= 1.0 + (pore * 0.32 + sand * 0.2) * near;
		base *= 1.0 - 0.45 * hole;
		if (painted) {
			// (P2-083 fix round, the ITO median and the tunnel: a stone either black or light with a step at the joint read
			// as crisp, stair-stepped bands.) The paint's edge is a brushed line: it wanders a centimetre or two along the
			// stone and up the face, and blends over its own feather or the pixel, whichever is wider. The dark share is
			// the filtered square wave of the stones (lib_lines over two stones), each stripe's tone from its own centre
			float pw = 0.022 * (n2(vec2(ks * 1.7, sp.y * 11.0)) - 0.5) + 0.008 * (n2(vec2(ks * 9.0, sp.y * 47.0)) - 0.5);
			float py = (ks + pw) / 1.8;
			float wd = lib_lines(py - 0.25, 0.5, fwidth(ks) / 1.8, 0.012 / 1.8);
			float kjd = 2.0 * floor(py - 0.25 + 0.5);
			float kjl = 2.0 * floor(py - 0.75 + 0.5) + 1.0;
			vec3 lightc = kerb_kind > 1.5 ? PAINT_WHITE * 1.05 : vec3(0.6, 0.41, 0.035);
			// each stone its own coat: a repainted one a shade off, the rest faded unevenly (low frequency only)
			float freshd = step(0.85, h2(vec2(kjd, 4.0)));
			float freshl = step(0.85, h2(vec2(kjl, 4.0)));
			vec3 pcd = PAINT_BLACK * (0.86 + 0.2 * h2(vec2(kjd, 6.0)) + 0.08 * freshd);
			vec3 pcl = lightc * (0.86 + 0.2 * h2(vec2(kjl, 6.0)) + 0.08 * freshl);
			float freshk = mix(freshl, freshd, wd);
			vec3 pc = mix(pcl, pcd, wd);
			float lum = dot(pc, vec3(0.3, 0.6, 0.1));
			float fade = (0.12 + 0.3 * fbm(vec2(ks * 0.8, v_w.y * 2.0 + 5.0)) + 0.25 * wear) * (1.0 - 0.7 * freshk);
			pc = mix(pc, mix(DUST * 1.3, base, 0.5), fade * mix(0.55, 0.4, wd));
			// enamel over rough concrete: the pores show through the coat, brush drag along the stone, flecks of
			// dust and grit caught in it (they carry the detail on the black stones, where tone alone cannot)
			pc *= 1.0 + (pore * 0.2 + sand * 0.1 + (n2(vec2(ks * 9.0, sp.y * 140.0)) - 0.5) * 0.14) * near;
			pc *= 1.0 - 0.3 * hole;
			float fleck = chips(sp + 31.7, 0.012, 0.1 + 0.12 * wear, fp);
			pc = mix(pc, DUST * 0.9, fleck * 0.55);
			c = mix(pc, base * 0.9, chip);
		} else {
			c = mix(base, base * 0.7, chip * 0.6);
		}
		c *= 1.0 - 0.5 * joint;
		// (P2-797, ground bench g2, punch row 101: clean kerb blocks with bright white tops where Street View 05's kerb is
		// grimy, its white gone grey) inside the corridor a grey film of street dust over the paint, road splash dark low
		// on the face, dust lying on the top
		if (in_wall) {
			float kfilm = 0.25 + 0.25 * fbm(vec2(ks * 0.5, v_w.y * 3.0 + 1.0));
			c = mix(c, mix(DUST * 1.1, c, 0.4), kfilm * 0.6);
			float splk = face ? 1.0 - smoothstep(0.0, 0.1 + 0.08 * fbm(vec2(ks * 0.7, 3.0)), hk) : 0.0;
			c = mix(c, DUST * 0.55, splk * 0.55);
			float topd = face ? 0.0 : (0.3 + 0.4 * fbm(w * 1.7 + 5.0));
			c = mix(c, DUST * 1.2, topd * 0.45);
		}
		// a median wall (P2-159, harness/data/median_walls.json: the bake raises the median of a named street to a wall,
		// and only a tall kerb face inside a wall box is painted as one): over a kerb course at its foot (the area's kerb paint, as above) a rendered
		// wall painted red, the Netaji Subhash Marg divider of Street View 06 (October 2025). The paint fades pink and
		// dusty in the sun, peels to grey plaster in soft patches, carries road splash up to a third of a metre and
		// rain runs from the top; a vertical joint every 3 m or so, never a stone course
		bool wall = in_wall && face && hh > 0.3;
		if (wall) {
			float foot = 0.16 + 0.012 * (n2(vec2(ks * 3.0, 7.0)) - 0.5);
			float up = smoothstep(foot - 0.004 - fp, foot + 0.004 + fp, hk);
			float bay = floor(ks / 3.1);
			vec3 red = vec3(0.34, 0.07, 0.045) * (0.9 + 0.18 * h2(vec2(bay, 11.0)));
			// sun fade and a repaint now and then, bay by bay, low frequency
			float sun = 0.25 + 0.35 * fbm(vec2(ks * 0.25, hk * 1.5 + 3.0)) + 0.2 * wear;
			red = mix(red, vec3(0.36, 0.17, 0.13), sun * (1.0 - 0.6 * step(0.8, h2(vec2(bay, 5.0)))));
			// the plaster under the paint: grey, where the paint has peeled in soft islands
			float peel = smoothstep(0.62, 0.7, fbm(vec2(ks * 1.1, hk * 3.0) + 17.0)) * (0.4 + 0.6 * wear);
			vec3 plaster = CONCRETE * 0.9 * (0.9 + 0.2 * fbm(w * 2.3));
			vec3 wc = mix(red, plaster, peel);
			// the render's own grain up close
			wc *= 1.0 + (pore * 0.22 + sand * 0.12) * near;
			// rain runs from the top and splash from the road, a dusty band up to about 0.3 m
			wc = mix(wc, wc * 0.72, 0.45 * smoothstep(0.6, 0.85, n2(vec2(ks * 5.0, 2.0))) * smoothstep(foot, hh, hk));
			float splash = smoothstep(0.32 + 0.08 * fbm(vec2(ks * 0.5, 1.0)), foot, hk);
			wc = mix(wc, DUST * 0.85, splash * (0.35 + 0.35 * wear));
			// the vertical joint of the wall's bays
			float vj = abs(fract(ks / 3.1) - 0.5) * 3.1;
			wc *= 1.0 - 0.35 * smoothstep(0.012 + fp, 0.0, 1.55 - vj);
			c = mix(c, wc, up);
		}
		// the arris is never a razor (P2-083 step 2, owner: "too clean and sharp"): a cast kerb has a 2 cm round, so
		// the normal turns from the top to the face across it and the edge catches a line of light; feet and tyres
		// rub the round pale. The geometry stays square (the bake's mesh): the round is in the shading.
		// (filtered: the round and its pale rub are a couple of centimetres; past a pixel or so they spread over the
		// footprint at the same mean, so the arris does not stair-step at 15 m)
		float ar_w = 0.022 + 1.5 * fp;
		float ar_k = 0.022 / ar_w;
		float round_k = smoothstep(ar_w, 0.0, arris) * 0.5 * ar_k * (1.0 - 0.6 * chip);
		if (face) {
			kerb_n = normalize(mix(wn, vec3(0.0, 1.0, 0.0), round_k));
		} else if (frame && (UV2.x > 2.5 || UV2.y > 2.5)) {
			vec2 to_road = normalize(UV2.x > 2.5 ? -gu : gu);
			kerb_n = normalize(mix(vec3(0.0, 1.0, 0.0), vec3(to_road.x, 0.0, to_road.y), round_k));
		}
		float rub_w = 0.016 + 1.5 * fp;
		c = mix(c, c * 1.22 + 0.008, smoothstep(rub_w, 0.0, arris) * (0.016 / rub_w) * (0.25 + 0.35 * wear) * (1.0 - chip));
		// chips break 3 mm into the stone, joints are open, the surface is sand rough
		hgt = -0.004 * chip - 0.006 * joint - 0.002 * hole + 0.0014 * (n2h(sp * 61.0) - 0.5) + 0.0006 * (n2h(sp * 173.0) - 0.5);
		if (face) {
			// splash dirt from the road in an uneven band low down, and black tyre scuffs along the foot
			float band = 0.03 + 0.07 * fbm(vec2(ks * 0.35, 3.0)) + 0.03 * n2(vec2(ks * 2.0, 9.0));
			float dirt = smoothstep(band + 0.03, band - 0.03, hk) * (0.6 + 0.4 * fbm(vec2(ks * 3.0, hk * 8.0)));
			c = mix(c, mix(DUST * 0.7, GRIME * 1.6, 0.6), dirt * (0.55 + 0.4 * wear));
			// grime run down from the top in a few streaks
			c = mix(c, c * 0.75, 0.5 * smoothstep(0.55, 0.8, n2(vec2(ks * 6.0, 1.0))) * smoothstep(0.0, hh, hk));
			float scuff = smoothstep(0.55, 0.8, n2(vec2(ks * 0.7, 2.0))) * smoothstep(0.09, 0.02, hk) * smoothstep(0.3, 0.6, n2(vec2(ks * 0.13, 5.0)));
			c = mix(c, vec3(0.02), scuff * 0.65);
			ao = mix(0.7, 1.0, smoothstep(0.0, 0.1, hk));
		} else {
			// dust on the top, more on the side away from the road
			float dust = (0.2 + 0.3 * fbm(w * 1.5)) * (0.5 + 0.5 * smoothstep(0.03, 0.2, arris));
			c = mix(c, DUST, dust * (0.35 + 0.5 * wear));
			ao = 1.0;
		}
		rough = 0.88;
		spec = 0.3;
	}
	if (surface <= 3) {
		// the asphalt at night: smoother, a stronger F0, so the lamps leave a soft streak (paint keeps its own sheen)
		rough = mix(rough, min(rough, night_rough), night * (1.0 - paint_a));
		spec = mix(spec, night_spec, night * (1.0 - paint_a));
	} else if (surface >= 5) {
		spec = mix(spec, 0.0, night);
	}
	if (lib_layers > 0.5) {
		if (surface == 5) {
			NORMAL = normalize((VIEW_MATRIX * vec4(kerb_n, 0.0)).xyz);
		}
		NORMAL = lib_bump(NORMAL, VERTEX, hgt * (1.0 - smoothstep(18.0, 45.0, dist)));
	}
#ifdef SURF_SETS
	if (ss_f > 0.0) {
		// the scan's relief in the ground's own frame (x east, the image's up north), fading out by 45 m
		vec3 nw = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz);
		NORMAL = normalize((VIEW_MATRIX * vec4(ss_perturb_ground(nw, ss_nts, ss_f * ss_k), 0.0)).xyz);
		ao *= mix(1.0, ss_orm.r, ss_f * ss_k);
	}
#endif
	ALBEDO = c;
	ROUGHNESS = clamp(rough, 0.05, 1.0);
	SPECULAR = spec;
	AO = ao;
	AO_LIGHT_AFFECT = 0.3;
}

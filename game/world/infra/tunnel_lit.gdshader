// The inside of a roofed tunnel (P2-032): vertex colour, shaded per pixel by the two continuous LED strip lines of its
// soffit and seen through the tunnel's own haze (tunnel_light.gdshaderinc: no sun, no sky, the same at any hour).
//   surface 0  fittings, kerbs, lane lines, garlands: the colour with a fine grain (COLOR.a: the share of bounce)
//   surface 1  the road (UV: metres along the run, metres across from the kerb line; COLOR.a * 4: metres to the
//              nearest kerb line): dark grey asphalt, its aggregate barely seen, darker tyre lanes, and what a decal
//              would add: a few oil stains and damp patches (the only wet sheen), sealed cracks, patch repairs,
//              manhole covers, skid marks; along the kerbs an uneven band of dust, grit and a little litter, wider
//              in places (P2-074, owner); a rough, low sheen under the strips
//   surface 4  the same road under the marigold garlands (TUN-T1): a thin scatter of petals along the kerb
//   surface 2  a painted concrete wall or dado (UV: metres along, metres over its foot; COLOR.a * 8: metres left to
//              its top): panel seams, roller marks, streaks running down from the top and from the seams, a dirty
//              splashed band at the foot, a few small chips at the seams. A kerb barrier band or a raised kerb
//              (UV.y under -0.5: -1 - metres over the foot; COLOR.a the neighbouring stripes' paint: 0 black, 0.5
//              white, 0.75 yellow) is worn paint (P2-074, owner): stripe edges uneven and each stripe its own width
//              and tone (some repainted, slightly off), faded, chipped to the concrete, dirt and tyre scuffs over
//              it, an uneven dirt band at its foot
//   surface 5  a lane line under a roof (UV: metres along, or from a dash's start when COLOR.a is 0.5; metres
//              across, the line 0.06 either side): worn paint with ragged edges and dash ends, faded and chipped
//              through to the road, grit and tyre dirt over it (P2-074)
//   surface 3  the soffit and its curve to the wall (UV: metres along, metres across; COLOR.a * 4: metres to the
//              nearest wall): board marks, water stains, soot beside the walls, darker into the corners
shader_type spatial;
render_mode unshaded, cull_back;

uniform int surface = 0;
#include "res://world/infra/tunnel_light.gdshaderinc"

void vertex() {
	TUNNEL_VERTEX
}

vec3 lin(vec3 c) {
	return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}

// The owner's images (P2-074, public/assets by id through game/core/asset_images.gd; game/world/systems/infra.gd sets
// them and the use_* switches once loaded, 0 keeps the procedural surface: the A/B and the placeholder):
//   tex_asphalt   tex_road_asphalt_delhi, 4 m x 4 m: the road's aggregate near, sampled with a noise picked offset per
//                 region (no tile repeats at 60 m), as detail over the road's own tone and macro variation
//   tex_concrete  tex_tunnel_concrete_panel, 2 m x 2 m board marked concrete with tie holes: under the paint of the walls,
//                 dados and soffit, each 3 m wall panel its own offset into it
//   tex_marks     decal_road_marks_sheet (4 m x 4 m sheet): cracks, patch repairs, oil, a manhole cover, skid marks,
//                 a stain ring, placed by rules per lane cell (MK_RECT)
//   tex_wet       decal_road_wet_sheet: a damp patch now and then (WET_RECT 0 to 2), the only wet look inside
uniform sampler2D tex_asphalt : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D tex_concrete : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D tex_marks : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D tex_wet : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform float use_asphalt = 0.0;
uniform float use_concrete = 0.0;
uniform float use_decals = 0.0;
// the images' mean linear colours (their detail is taken relative to them, so the surface keeps its own tone)
const vec3 ASPHALT_MEAN = vec3(0.1242, 0.1037, 0.0837);
const vec3 CONCRETE_MEAN = vec3(0.4395, 0.4042, 0.3548);
// the items of the marks sheet (u0, v0, u1, v1; the sheet is 4 m across): 0 1 cracks, 2 oil, 3 4 patch repairs, 5 a
// small oil spot, 6 the manhole cover, 7 a skid mark, 8 a drain grating, 9 10 tyre tracks, 11 a stain ring, 12 gravel
const vec4 MK_RECT[13] = {
	vec4(0.033, 0.016, 0.949, 0.100), vec4(0.033, 0.105, 0.969, 0.211), vec4(0.627, 0.219, 0.826, 0.416),
	vec4(0.016, 0.227, 0.348, 0.400), vec4(0.387, 0.229, 0.600, 0.404), vec4(0.879, 0.260, 0.979, 0.377),
	vec4(0.027, 0.424, 0.221, 0.621), vec4(0.480, 0.424, 0.955, 0.590), vec4(0.268, 0.445, 0.426, 0.604),
	vec4(0.045, 0.643, 0.934, 0.695), vec4(0.033, 0.719, 0.953, 0.775), vec4(0.061, 0.809, 0.402, 0.984),
	vec4(0.506, 0.814, 0.896, 0.977)
};
const vec4 WET_RECT[3] = { vec4(0.031, 0.010, 0.449, 0.307), vec4(0.477, 0.020, 0.982, 0.322), vec4(0.025, 0.322, 0.469, 0.568) };

const vec3 CONCRETE = vec3(0.36, 0.35, 0.32);
const vec3 DUST = vec3(0.3, 0.27, 0.21);
const vec3 GRIME = vec3(0.36, 0.33, 0.29);
const vec3 PETAL = vec3(0.8, 0.34, 0.03);
const vec3 PETAL_2 = vec3(0.75, 0.5, 0.05);

// an image tile without a visible repeat (after Inigo Quilez's texture variation): a slow noise picks one of eight
// offsets per region and the two nearest are blended by their content; x in tiles
vec3 notile(sampler2D t, vec2 x) {
	float k = t_n2(x * 0.9 + 5.0) * 8.0;
	vec2 dx = dFdx(x);
	vec2 dy = dFdy(x);
	float ia = floor(k);
	vec2 oa = sin(vec2(3.0, 7.0) * ia);
	vec2 ob = sin(vec2(3.0, 7.0) * (ia + 1.0));
	vec3 a = textureGrad(t, x + oa, dx, dy).rgb;
	vec3 b = textureGrad(t, x + ob, dx, dy).rgb;
	vec3 d = a - b;
	return mix(a, b, smoothstep(0.2, 0.8, fract(k) - 0.1 * (d.x + d.y + d.z)));
}

// one item of a decal sheet (rect r in the sheet, 4 m across) at p (metres from its middle, turned into the item's
// frame), its size `sz` metres; dp the screen derivatives of p (continuous across cells, so no mip seams)
vec4 decal(sampler2D t, vec4 r, vec2 p, vec2 sz, vec2 dpx, vec2 dpy) {
	vec2 q = p / sz + 0.5;
	float inside = step(0.0, q.x) * step(0.0, q.y) * step(q.x, 1.0) * step(q.y, 1.0);
	vec2 span = r.zw - r.xy;
	vec4 c = textureGrad(t, r.xy + clamp(q, 0.0, 1.0) * span, dpx / sz * span, dpy / sz * span);
	return c * inside;
}

vec2 t_rot(vec2 p, float a) {
	float c = cos(a);
	float s = sin(a);
	return vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
}

// The lean and wander of a painted kerb stripe's edge at joint `b` and height `h` (metres): shared by the two stripes
// that meet there (P2-083 fix round).
float t_jag(float b, float h) {
	return (t_h2(vec2(b, 1.0)) - 0.5) * 0.05 + (t_n2(vec2(h * 14.0, b * 3.1)) - 0.5) * 0.03 + h * (t_h2(vec2(b, 2.0)) - 0.5) * 0.1;
}

// Round, irregular chips in a cell grid (`cell` metres, a share `density` of the cells holding one), anti-aliased by the
// footprint `fp` (metres a pixel) and faded to their mean cover once a chip is under about two pixels (as road_b chips)
float t_chips(vec2 p, float cell, float density, float fp) {
	float lod = smoothstep(0.2, 0.5, fp / cell);
	if (lod > 0.999) {
		return density * 0.3;
	}
	vec2 g = p / cell;
	vec2 id = floor(g);
	vec2 f = fract(g);
	float aa = fp / cell + 0.03;
	float cov = 0.0;
	for (int j = -1; j <= 1; j++) {
		for (int i = -1; i <= 1; i++) {
			vec2 o = vec2(float(i), float(j));
			vec2 cid = id + o;
			if (t_h2(cid + 0.37) < density) {
				vec2 ctr = o + 0.25 + 0.5 * vec2(t_h2(cid + 1.1), t_h2(cid + 2.3));
				float r = 0.18 + 0.22 * t_h2(cid + 3.7);
				vec2 d = (f - ctr) * vec2(1.0, 0.6 + 0.8 * t_h2(cid + 5.1));
				float dd = length(d) - r + 0.14 * (t_n2(g * 1.7 + cid * 0.37) - 0.5) + 0.05 * (t_n2(g * 3.3 + 4.0) - 0.5);
				cov = max(cov, smoothstep(aa, -aa, dd));
			}
		}
	}
	return mix(cov, density * 0.3, lod);
}

void fragment() {
	TUNNEL_DIRS
	vec3 base = lin(COLOR.rgb);
	vec3 n = v_wnrm;
	vec2 w = v_wpos.xz;
	float near = clamp(1.0 - t_dist / 45.0, 0.0, 1.0);
	vec3 c;
	vec3 nb = n;
	float gloss = 40.0;
	float ks = 0.08;
	float ao = COLOR.a;
	if (surface == 1 || surface == 4) {
		vec2 uv = UV;
		float edge = COLOR.a * 4.0;
		vec3 grain = t_n2d(w * 60.0);
		// the aggregate's height signal about 0 (the depth layer)
		float agg = grain.x - 0.5;
		// the road's own tone with a slow macro variation (patches of wear and binder over tens of metres)
		c = base * (0.88 + 0.24 * t_fbm(w * 0.17)) * (0.96 + 0.08 * t_n2(w * 1.7));
		if (use_asphalt > 0.5) {
			// the owner's asphalt as the near detail, relative to its mean: the aggregate at life size (4 m a tile),
			// its colour shifts kept but softened, fading to the plain tone far off (where its mips average out)
			vec3 det = notile(tex_asphalt, w / 4.0) / ASPHALT_MEAN;
			det = mix(vec3(dot(det, vec3(0.3, 0.6, 0.1))), det, 0.5);
			c *= mix(vec3(1.0), det, 0.85 * (0.45 + 0.55 * near));
			agg = clamp(dot(det, vec3(0.3333)) - 1.0, -0.5, 0.5) + 0.35 * agg;
		} else {
			c *= 1.0 + (grain.x - 0.5) * 0.16 * near;
		}
		// tyre lanes: two darker, smoother bands a lane (3.5 m lanes from the kerb line), their edges wandering
		float lane = uv.y - 0.3 + 0.18 * (t_n2(vec2(uv.x * 0.07, 3.0)) - 0.5);
		float track = smoothstep(0.55, 0.15, abs(abs(fract(lane / 3.5) - 0.5) * 3.5 - 0.88)) * (0.6 + 0.4 * t_n2(vec2(uv.x * 0.3, floor(lane / 1.75))));
		track *= smoothstep(0.0, 0.4, edge);
		c *= 1.0 - 0.26 * track;
		// the aggregate stands a millimetre or two proud, less in the polished tyre lanes
		float hgt = agg * 0.0034 * (1.0 - 0.5 * track);
		float oil = 0.0;
		float damp = 0.0;
		float cover = 0.0;
		float mr = 1.0;
		if (use_decals > 0.5) {
			vec2 dpx = dFdx(uv);
			vec2 dpy = dFdy(uv);
			// the marks sheet, one item at most per lane cell 9 m long: patch repairs, oil (in the lane's middle,
			// between the tyre tracks, where engines drip), cracks and skid marks along the lane, a stain ring
			vec2 cid = vec2(floor(uv.x / 9.0), floor(uv.y / 3.5));
			float h = t_h2(cid + 17.0);
			int k = -1;
			float turn = (t_h2(cid + 23.0) - 0.5) * 0.25 + (t_h2(cid + 29.0) < 0.5 ? 0.0 : 3.14159);
			float sc = 1.0;
			if (h < 0.1) { k = 3; }
			else if (h < 0.17) { k = 4; }
			else if (h < 0.3) { k = 2; turn = t_h2(cid + 31.0) * 6.283; sc = 0.8; }
			else if (h < 0.38) { k = 5; turn = t_h2(cid + 31.0) * 6.283; }
			else if (h < 0.48) { k = t_h2(cid + 4.0) < 0.5 ? 0 : 1; sc = 0.6 + 0.4 * t_h2(cid + 37.0); }
			else if (h < 0.53) { k = 7; }
			else if (h < 0.56) { k = 11; sc = 0.7; }
			if (k >= 0) {
				vec4 r = MK_RECT[k];
				vec2 sz = (r.zw - r.xy) * 4.0 * sc;
				vec2 foot = (k == 2 || k == 5) ? vec2(max(sz.x, sz.y)) : sz;
				vec2 room = max(vec2(9.0, 3.5) - foot - 0.4, vec2(0.0));
				vec2 ctr = (cid + 0.5) * vec2(9.0, 3.5) + (vec2(t_h2(cid + 41.0), t_h2(cid + 43.0)) - 0.5) * room;
				if (k == 2 || k == 5) {
					ctr.y = cid.y * 3.5 + 0.3 + 1.75 + (t_h2(cid + 47.0) - 0.5) * 0.5;
				}
				vec2 pp = t_rot(uv - ctr, turn);
				vec4 d = decal(tex_marks, r, pp, sz, t_rot(dpx, turn), t_rot(dpy, turn));
				// (the sheet's clear background keeps a trace of alpha over a light colour: only real paint counts)
				float a = smoothstep(0.1, 0.55, d.a) * smoothstep(0.0, 0.5, edge);
				// patches and stains keep the road's tint (the sheet is drawn on its own asphalt), a little darker
				// (oil keeps its own dark colour: normalised, its rainbow sheen turned pink)
				vec3 dc = (k == 2 || k == 5) ? d.rgb * 0.8 : min(d.rgb / ASPHALT_MEAN, vec3(1.3)) * base * (k == 3 || k == 4 ? 0.82 : 0.9);
				c = mix(c, dc, a * (k == 11 ? 0.5 : 0.9));
				oil = (k == 2 || k == 5) ? a : 0.0;
				// a patch repair sits proud, a crack is a groove
				hgt += ((k == 3 || k == 4) ? a * 0.005 : 0.0) - ((k == 0 || k == 1) ? a * 0.004 : 0.0);
			}
			// the wet sheet: a damp patch in one 24 m stretch of road in six
			vec2 wid = vec2(floor(uv.x / 24.0), 0.0);
			if (t_h2(wid + 53.0) < 0.17) {
				int wk = int(t_h2(wid + 59.0) * 2.99);
				vec4 r = WET_RECT[wk];
				vec2 sz = (r.zw - r.xy) * 4.0;
				float ang = t_h2(wid + 61.0) * 6.283;
				vec2 ctr = vec2((wid.x + 0.5) * 24.0 + (t_h2(wid + 67.0) - 0.5) * 16.0, 1.0 + t_h2(wid + 71.0) * 4.0);
				vec4 d = decal(tex_wet, r, t_rot(uv - ctr, ang), sz, t_rot(dpx, ang), t_rot(dpy, ang));
				damp = smoothstep(0.1, 0.55, d.a) * 0.85;
				c *= 1.0 - 0.32 * damp;
			}
			// a manhole cover about every 45 m in the first lane, from the sheet at 0.6 m across
			float mk = floor(uv.x / 45.0);
			vec2 md = vec2(uv.x - (mk + 0.3 + 0.4 * t_h2(vec2(mk, 1.0))) * 45.0, uv.y - (1.2 + 3.5 * floor(t_h2(vec2(mk, 2.0)) * 2.0)));
			mr = length(md);
			float ma = t_h2(vec2(mk, 3.0)) * 6.283;
			vec4 r6 = MK_RECT[6];
			vec4 dm = decal(tex_marks, r6, t_rot(md, ma), (r6.zw - r6.xy) * 4.0 * 0.77, t_rot(dpx, ma), t_rot(dpy, ma));
			cover = smoothstep(0.1, 0.55, dm.a);
			c = mix(c, min(dm.rgb, vec3(0.3)) * 0.6, cover);
			// the cover lies a centimetre low in its frame, its cast pattern standing out
			hgt += cover * (dot(dm.rgb, vec3(0.012)) - 0.01);
		} else {
			// oil: a stain in about one lane cell in four (7 m cells down the lane middles), long along the lane
			vec2 oc = vec2(uv.x / 7.0, lane / 3.5);
			vec2 oid = floor(oc);
			vec2 of = (fract(oc) - 0.5) * vec2(7.0, 3.5) - (vec2(t_h2(oid + 2.0), t_h2(oid + 5.0)) - 0.5) * vec2(3.5, 0.5);
			oil = step(0.74, t_h2(oid)) * smoothstep(1.0, 0.3, length(of * vec2(0.45, 1.5)) + 0.5 * t_n2(uv * 2.3));
			// damp: a rare broad patch, the only wet look
			damp = smoothstep(0.67, 0.74, t_fbm(vec2(uv.x * 0.06, uv.y * 0.2) + 9.0));
			c *= 1.0 - 0.36 * oil - 0.3 * damp;
			// patch repairs: a darker square now and then with a sealed edge
			vec2 pc = vec2(uv.x / 11.0, uv.y / 3.5);
			vec2 pid = floor(pc);
			vec2 pf = (fract(pc) - 0.5) * vec2(11.0, 3.5);
			float has = step(0.88, t_h2(pid + 3.0));
			vec2 half_sz = vec2(1.0 + 1.8 * t_h2(pid), 0.7 + 0.6 * t_h2(pid + 9.0));
			float pd = max(abs(pf.x) - half_sz.x, abs(pf.y) - half_sz.y);
			c *= 1.0 - has * (0.14 * smoothstep(0.02, -0.02, pd) + 0.3 * smoothstep(0.03, 0.0, abs(pd)));
			hgt += has * smoothstep(0.03, -0.03, pd) * 0.005;
			// sealed cracks: thin dark wandering lines in a few stretches
			float crack = (1.0 - smoothstep(0.0, 0.01, abs(t_n2(uv * 0.45 + 3.0) - 0.5))) * smoothstep(0.6, 0.7, t_n2(uv * 0.06 + 9.0));
			c *= 1.0 - 0.45 * crack * (0.3 + 0.7 * near);
			hgt -= crack * 0.004;
			// a manhole cover about every 45 m in the first lane: a cast iron disc in a dark frame
			float mk = floor(uv.x / 45.0);
			vec2 md = vec2(uv.x - (mk + 0.3 + 0.4 * t_h2(vec2(mk, 1.0))) * 45.0, uv.y - (1.2 + 3.5 * floor(t_h2(vec2(mk, 2.0)) * 2.0)));
			mr = length(md);
			cover = smoothstep(0.34, 0.325, mr);
			float ribs = step(0.5, fract(md.x * 9.0)) * step(0.5, fract(md.y * 9.0));
			c = mix(c, vec3(0.05, 0.05, 0.05) * (1.0 + 0.7 * ribs * near), cover);
			c *= 1.0 - 0.5 * smoothstep(0.03, 0.0, abs(mr - 0.36));
			hgt += cover * (0.004 * ribs - 0.01);
			// skid marks: a pair of thin rubber streaks in one 30 m stretch in three
			float sk = floor(uv.x / 30.0);
			float sx = uv.x - sk * 30.0;
			float sy = uv.y - (0.9 + 5.0 * t_h2(vec2(sk, 4.0)) + 0.012 * sx);
			float skid = step(0.66, t_h2(vec2(sk, 6.0))) * smoothstep(0.0, 3.0, sx) * smoothstep(16.0, 9.0, sx) * (smoothstep(0.11, 0.05, abs(sy)) + smoothstep(0.11, 0.05, abs(sy - 1.45)));
			c *= 1.0 - 0.3 * skid * (0.6 + 0.4 * t_n2(uv * vec2(1.5, 30.0)));
		}
		// dust, grit and a little litter swept to the kerbs (P2-074, owner): an uneven band, from a few centimetres
		// to most of a metre wide, thick in places, never a clean line
		float reach = 0.08 + 0.55 * t_fbm(vec2(uv.x * 0.11, 1.0)) * t_fbm(vec2(uv.x * 0.37, 4.0) + 2.0) * 1.8;
		float drift = smoothstep(reach + 0.12, max(reach - 0.25, 0.0), edge + 0.1 * (t_n2(w * 2.7) - 0.5));
		c = mix(c, DUST, drift * (0.25 + 0.35 * t_n2(w * 3.3)));
		// grit: small light and dark stones, thicker in the band
		vec2 gc = floor(w * 34.0);
		vec2 gf = fract(w * 34.0) - 0.5;
		float gh = t_h2(gc + 13.0);
		float gfw = clamp(fwidth(w.x) * 34.0, 0.0, 1.0);
		float grit = step(1.0 - (0.04 + 0.4 * drift), gh) * smoothstep(0.32, 0.18, length(gf));
		c = mix(c, mix(vec3(0.05, 0.045, 0.04), DUST * 1.7, t_h2(gc + 3.0)), mix(grit, 0.0, gfw) * 0.8);
		// the dust band lies over the aggregate, the stones on it
		hgt = mix(hgt, hgt * 0.4, drift) + mix(grit, 0.0, gfw) * 0.004;
		// litter in the band: a scrap of paper, plastic or a dry leaf now and then
		vec2 lc = floor(uv * vec2(3.0, 6.0));
		vec2 lf = (fract(uv * vec2(3.0, 6.0)) - 0.5) / vec2(3.0, 6.0);
		float lh = t_h2(lc + 77.0);
		float lit = step(0.93, lh) * step(0.3, drift) * smoothstep(0.035, 0.02, max(abs(lf.x + lf.y * 0.4), abs(lf.y) * 1.6));
		vec3 lcol = lh > 0.98 ? vec3(0.62, 0.6, 0.55) : (lh > 0.955 ? vec3(0.12, 0.2, 0.42) : vec3(0.3, 0.18, 0.07));
		c = mix(c, lcol, lit * near);
		if (surface == 4) {
			// marigold petals shed from the garlands and swept to the kerb: a thin scatter
			float strew = smoothstep(0.75, 0.05, edge) * smoothstep(0.4, 0.75, t_n2(vec2(uv.x * 0.21, 7.0)));
			vec2 cell = floor(uv * 24.0);
			vec2 cf = fract(uv * 24.0) - 0.5 - (vec2(t_h2(cell + 1.3), t_h2(cell + 7.9)) - 0.5) * 0.5;
			float petal = step(1.0 - 0.2 * strew, t_h2(cell)) * smoothstep(0.3, 0.18, length(cf * vec2(1.0, 1.0 + t_h2(cell + 2.0))));
			float fw = clamp(fwidth(uv.x) * 24.0, 0.0, 1.0);
			c = mix(c, mix(PETAL, PETAL_2, t_h2(cell + 4.0)), mix(petal, 0.05 * strew, fw));
		}
		nb = lib_bump(t_bend(n, grain.yz * 0.012 * near), v_wpos, hgt * t_depth_fade(t_dist));
		// a rough, low sheen; smoother where tyres polish it, wet only on oil and damp
		gloss = 46.0 + 30.0 * track + 220.0 * oil + 60.0 * damp;
		ks = 0.06 + 0.04 * track + 0.2 * oil + 0.09 * damp + 0.2 * cover;
		ks *= 1.0 - 0.7 * drift;
		ao = mix(0.5, 1.0, smoothstep(0.0, 0.7, edge));
	} else if (surface == 2 && UV.y < -0.5) {
		// a kerb barrier band or a raised kerb: worn paint (P2-074)
		float s = UV.x;
		float h = -UV.y - 1.0;
		float k = floor(s / 0.5);
		// (P2-083 fix round: the stripe was one colour or the other with a hard step, and its fine wobble came from a
		// value noise a centimetre a cell: crisp black and white bands with stair steps at 2 m.) Each painted edge belongs
		// to its joint (`b`, shared by the stripes either side, so the two meet), wanders and leans a little, and blends
		// over a 6 mm feather or the pixel, whichever is wider
		float sl = k * 0.5 - t_jag(k, h);
		float sr = (k + 1.0) * 0.5 - t_jag(k + 1.0, h);
		float dl = s - sl;
		float dr = sr - s;
		float aa = max(fwidth(s) * 0.7, 0.006);
		float own = smoothstep(-aa, aa, min(dl, dr));
		float kn = dl < dr ? k - 1.0 : k + 1.0;
		vec3 other = COLOR.a < 0.25 ? vec3(0.03, 0.03, 0.032) : (COLOR.a < 0.62 ? vec3(0.8, 0.79, 0.75) : vec3(0.85, 0.52, 0.03));
		vec3 bc = dot(base, vec3(0.3, 0.6, 0.1)) < 0.05 ? max(base, vec3(0.03, 0.03, 0.032)) : base;
		vec3 paint = mix(other, bc, own);
		// a repainted stripe now and then, a little fresher and off in tone; the rest faded unevenly
		float fresh = mix(step(0.86, t_h2(vec2(kn, 4.0))), step(0.86, t_h2(vec2(k, 4.0))), own);
		float lum = dot(paint, vec3(0.3, 0.6, 0.1));
		float fade = (0.12 + 0.3 * t_n2(vec2(s * 0.7, h * 2.0 + 5.0))) * (1.0 - 0.7 * fresh);
		c = mix(paint, mix(DUST * 1.6, vec3(lum), 0.4), fade * (lum > 0.3 ? 0.55 : 0.35));
		c *= 0.94 + 0.12 * mix(t_h2(vec2(kn, 6.0)), t_h2(vec2(k, 6.0)), own) + 0.06 * fresh;
		// chips through to the concrete, most at the top edge and low down where tyres and shoes hit: round, irregular
		// flakes a centimetre to a few across, soft over the pixel and their mean once under two pixels (t_chips)
		float chip_zone = 0.15 + 0.6 * smoothstep(0.1, 0.0, h) + 0.5 * smoothstep(0.8, 0.95, fract(h / 0.3 + 0.5) * step(0.0, h)) ;
		float cfp = max(max(fwidth(s), fwidth(h)), 1e-4);
		float chip = max(t_chips(vec2(s, h), 0.05, 0.04 + 0.2 * chip_zone, cfp), t_chips(vec2(s, h) + 3.7, 0.12, 0.02 + 0.08 * chip_zone, cfp)) * (0.4 + 0.6 * near);
		// the concrete under the paint: mid grey, a touch dirtier on a dark stripe
		c = mix(c, CONCRETE * (lum > 0.3 ? 1.1 : 0.85), chip * 0.8);
		// grime run down from the top, dirt thrown up from the road in an uneven band, tyre scuffs low down
		float band = 0.04 + 0.12 * t_fbm(vec2(s * 0.35, 3.0)) + 0.06 * t_n2(vec2(s * 4.0, 9.0));
		float dirt = smoothstep(band + 0.03, band - 0.03, h) * (0.55 + 0.45 * t_n2(vec2(s * 6.0, h * 20.0)));
		c = mix(c, GRIME * 0.75, dirt * 0.7);
		c = mix(c, c * GRIME * 1.6, 0.25 * smoothstep(0.55, 0.85, t_n2(vec2(s * 3.0, h * 1.5 + 2.0))));
		float scuff = smoothstep(0.55, 0.8, t_n2(vec2(s * 1.1, h * 22.0))) * smoothstep(0.26, 0.04, h) * smoothstep(0.35, 0.6, t_n2(vec2(s * 0.13, 5.0)));
		c = mix(c, vec3(0.03, 0.03, 0.03), scuff * 0.7);
		// enamel on cast concrete: the chips break through the coat into the stone, the pores show under it
		vec3 kg = t_n2d(vec2(s, h) * 70.0);
		c *= 1.0 + 0.16 * (kg.x - 0.5) * near;
		nb = lib_bump(t_bend(n, kg.yz * 0.02 * near), v_wpos, (-0.003 * chip + 0.0012 * (kg.x - 0.5)) * t_depth_fade(t_dist));
		gloss = 30.0;
		ks = 0.07 * (1.0 - 0.6 * dirt);
		ao = mix(0.6, 1.0, smoothstep(0.0, 0.3, h));
	} else if (surface == 2) {
		float s = UV.x;
		float h = UV.y;
		float left = COLOR.a * 8.0;
		// the paint, a step greyer, each 3 m panel its own tone, broad uneven fading, roller marks up and down
		float panel = floor(s / 3.0);
		float hgt = 0.0;
		c = mix(base, vec3(dot(base, vec3(0.3, 0.6, 0.1))), 0.18) * (0.93 + 0.1 * t_h2(vec2(panel, 3.0)));
		c *= 0.9 + 0.2 * t_fbm(vec2(s * 0.11, h * 0.3)) + 0.05 * (t_n2(vec2(s * 9.0, h * 0.6)) - 0.5);
		if (use_concrete > 0.5) {
			// the board marked concrete under the paint (2 m a tile, each 3 m panel its own place in it)
			vec2 cu = vec2(s, -h) / 2.0;
			vec2 off = vec2(t_h2(vec2(panel, 11.0)), t_h2(vec2(panel, 13.0)));
			vec3 cd = textureGrad(tex_concrete, cu + off, dFdx(cu), dFdy(cu)).rgb / CONCRETE_MEAN;
			float bl = dot(cd, vec3(0.3, 0.6, 0.1));
			c *= mix(1.0, bl, 0.6 * (0.5 + 0.5 * near));
			// the board marks and tie holes of the formwork, a few millimetres deep under the paint
			hgt += clamp(bl - 1.0, -0.5, 0.3) * 0.006;
		}
		// panel seams: an upright joint every 3 m and a lift joint at 2.4 m
		float js = abs(mod(s + 1.5, 3.0) - 1.5);
		float jh = abs(h - 2.4);
		float jw = max(fwidth(s), 0.004);
		float seam = max(1.0 - smoothstep(0.007, 0.007 + jw, js), (1.0 - smoothstep(0.005, 0.005 + jw, jh)) * 0.7);
		c *= 1.0 - 0.5 * seam;
		// streaks running down: from the top (the trays and strips over it), each its own length, and a longer one
		// under some seams; they wander a little and thin out as they fall
		float col_id = s * 5.5 + 0.35 * t_n2(vec2(s * 0.9, h * 0.35));
		float lane_n = t_n2(vec2(col_id, 0.5));
		float reach = 0.8 + 4.2 * t_n2(vec2(s * 0.37, 8.0)) * t_n2(vec2(col_id * 0.31, 2.5));
		float run = smoothstep(0.5, 0.85, lane_n) * smoothstep(reach, reach * 0.25, left);
		float seam_run = smoothstep(0.07, 0.0, js + 0.03 * (t_n2(vec2(h * 1.3, panel)) - 0.5)) * step(0.45, t_h2(vec2(panel, 7.0))) * smoothstep(1.0 + 3.5 * t_h2(vec2(panel, 9.0)), 0.2, left);
		c = mix(c, c * GRIME, clamp(0.8 * run + 0.7 * seam_run, 0.0, 0.85));
		c *= 1.0 - 0.3 * smoothstep(1.0, 0.0, left + 0.5 * (t_n2(vec2(s * 0.8, 6.0)) - 0.5));
		// the dirty band at the foot: road spray, thrown highest where it is thrown most, streaked along the wall
		float lift = 0.35 + 0.9 * t_fbm(vec2(s * 0.19, 4.0));
		float foot = smoothstep(lift + 0.45, lift - 0.2, h) * (0.6 + 0.4 * t_n2(vec2(s * 1.3, h * 9.0)));
		c = mix(c, c * GRIME * 1.1, foot * 0.85);
		c = mix(c, DUST, smoothstep(0.22, 0.0, h) * 0.3);
		// a few small chips to the concrete, at the seams low down
		float chip = smoothstep(0.86, 0.9, t_n2(vec2(s, h) * 26.0)) * smoothstep(0.16, 0.02, js) * smoothstep(1.6, 0.2, h) * near;
		c = mix(c, CONCRETE, chip * 0.8);
		vec3 g = t_n2d(vec2(s, h) * 17.0);
		// the seams are grooves a centimetre wide, the chips shallow breaks, the paint a rolled coat
		hgt += -0.006 * seam - 0.002 * chip + 0.0012 * (g.x - 0.5);
		nb = lib_bump(t_bend(n, g.yz * 0.03 * near), v_wpos, hgt * t_depth_fade(t_dist));
		gloss = 26.0;
		ks = 0.07;
		ao = mix(0.55, 1.0, smoothstep(0.0, 0.9, h)) * mix(0.72, 1.0, smoothstep(0.0, 0.7, left));
	} else if (surface == 5) {
		// a lane line under a roof: worn paint (P2-074)
		float s = UV.x;
		float y = UV.y;
		bool dash = COLOR.a < 0.75;
		float half_w = 0.06 + (t_n2(vec2(s * 3.0, y > 0.0 ? 1.0 : 2.0)) - 0.5) * 0.02 + (t_n2(vec2(s * 19.0, y > 0.0 ? 5.0 : 7.0)) - 0.5) * 0.01;
		float in_line = step(abs(y), half_w);
		if (dash) {
			float e0 = 0.04 * (t_n2(vec2(y * 40.0, floor(v_wpos.x) + 3.0)) - 0.5);
			in_line *= step(e0, s) * step(s, 3.0 + e0);
		}
		// worn through to the road where tyres cross it and in chips
		vec2 lw = vec2(v_wpos.x + v_wpos.z, y);
		float wear = t_n2(vec2(lw.x * 2.2, y * 30.0)) * 0.6 + t_n2(vec2(lw.x * 9.0, y * 60.0)) * 0.4;
		float gone = smoothstep(0.7, 0.74, wear + 0.25 * t_fbm(vec2(lw.x * 0.15, 3.0)) - 0.15);
		if (in_line < 0.5 || gone > 0.5) {
			discard;
		}
		float fade = 0.15 + 0.35 * t_fbm(vec2(lw.x * 0.4, 7.0));
		c = mix(base, mix(base * 0.62, DUST * 1.8, 0.5), fade);
		// grit and tyre dirt over it
		float dirt = smoothstep(0.45, 0.8, t_n2(vec2(lw.x * 5.0, y * 45.0)));
		c = mix(c, GRIME * 0.8, dirt * 0.35);
		vec3 g = t_n2d(lw * 80.0);
		c *= 0.92 + 0.12 * g.x;
		// thermoplastic paint, its surface pitted by tyres and grit
		nb = lib_bump(t_bend(n, g.yz * 0.03 * near), v_wpos, 0.0015 * (wear - 0.5) * t_depth_fade(t_dist));
		gloss = 34.0;
		ks = 0.07;
		ao = 0.9;
	} else if (surface == 3) {
		float s = UV.x;
		float wall = COLOR.a * 4.0;
		// paint over board-marked concrete: a board line every 1.2 m along, pours of slightly different tone
		float sh = 0.0;
		c = mix(base, vec3(dot(base, vec3(0.3, 0.6, 0.1))), 0.25) * (0.92 + 0.08 * t_h2(vec2(floor(s / 7.2), 5.0)));
		c *= 0.92 + 0.16 * t_fbm(w * 0.21);
		// the tooth of rolled paint on concrete (P2-083: the audit measured the soffit as one flat tone)
		// (in the soffit's own metres: a hash of world cells this fine lines up in rows)
		c *= 1.0 + 0.14 * (t_n2(UV * 37.0) - 0.5) * (0.4 + 0.6 * near);
		if (use_concrete > 0.5) {
			// the board marks under the soffit's paint, faint (each 7.2 m pour its own place in the image)
			vec2 cu = UV / 2.0;
			float pour = floor((s + 3.6) / 7.2);
			vec3 cd = textureGrad(tex_concrete, cu + vec2(t_h2(vec2(pour, 17.0)), t_h2(vec2(pour, 19.0))), dFdx(cu), dFdy(cu)).rgb / CONCRETE_MEAN;
			float bl = dot(cd, vec3(0.3, 0.6, 0.1));
			c *= mix(1.0, bl, 0.35 * (0.5 + 0.5 * near));
			sh += clamp(bl - 1.0, -0.5, 0.3) * 0.005;
		}
		float jb = abs(mod(s + 0.6, 1.2) - 0.6);
		float jp = abs(mod(s + 3.6, 7.2) - 3.6);
		float jw = max(fwidth(s), 0.004);
		float board = 1.0 - smoothstep(0.006, 0.006 + jw, jb);
		float pourj = 1.0 - smoothstep(0.012, 0.012 + jw, jp);
		c *= 1.0 - 0.1 * board - 0.35 * pourj;
		// board lines are fins of grout a few millimetres proud, pour joints a step
		sh += 0.003 * board - 0.006 * pourj;
		// water stains: a few ringed blotches, seepage along some pour joints, soot along the walls
		float stain = t_fbm(w * 0.2 + 31.0);
		float ring = smoothstep(0.02, 0.0, abs(stain - 0.7)) * 0.5;
		float seep = smoothstep(0.5, 0.0, jp + 0.3 * t_n2(w * 0.8)) * smoothstep(0.5, 0.75, t_n2(vec2(floor((s + 3.6) / 7.2), 3.0) + w * 0.12));
		c *= 1.0 - 0.13 * smoothstep(0.62, 0.8, stain) - 0.1 * ring - 0.3 * seep;
		c = mix(c, c * GRIME * 1.2, smoothstep(1.6, 0.0, wall + 0.8 * (t_n2(vec2(s * 0.4, 9.0)) - 0.5)) * 0.75);
		vec3 g = t_n2d(w * 15.0);
		nb = lib_bump(t_bend(n, g.yz * 0.03 * near), v_wpos, sh * t_depth_fade(t_dist));
		gloss = 18.0;
		ks = 0.04;
		ao = mix(0.6, 1.0, smoothstep(0.0, 1.3, wall));
	} else {
		float g = t_n2(v_wpos.xz * 9.0 + v_wpos.y * 7.0) - 0.5;
		c = base * (1.0 + 0.1 * g * near) * (0.84 + 0.2 * t_fbm(v_wpos.xz * 1.3 + v_wpos.y * 0.9));
		// dust settled on what faces up, a little grime on everything, streaks down what stands upright
		c = mix(c, DUST, 0.2 * max(n.y, 0.0) + 0.05);
		float run = smoothstep(0.5, 0.85, t_n2(vec2((v_wpos.x * n.z - v_wpos.z * n.x) * 7.0, v_wpos.y * 0.5)));
		c = mix(c, c * GRIME, 0.45 * run * (1.0 - abs(n.y)));
		gloss = 30.0;
		ks = 0.1;
	}
	ALBEDO = tunnel_out(tunnel_shade(c, nb, t_v, v_s0, v_s1, t_d0, t_d1, gloss, ks, ao), t_dist);
	FOG = vec4(0.0);
}

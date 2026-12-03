// The body of ground_cover.gdshader and its surface sets variant (P2-745: the shader files only name the
// variant, so the switch off compiles this text exactly as before). Header notes: ground_cover.gdshader.

uniform sampler2D cover_code : filter_nearest, repeat_disable;
uniform sampler2D cover_field : filter_linear, repeat_disable;
// x0, z0 of the image's corner, its width and height in metres
uniform vec4 cover_rect = vec4(0.0, 0.0, 1.0, 1.0);
uniform sampler2DArray tiles : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D noise_tex : filter_linear_mipmap, repeat_enable;
uniform float wear_by_code[16];
// 0 open ground, 1 a landmark forecourt or pad (paved, never lawn), 2 a footway (pavers), 3 a street paved from wall
// to wall (P2-159, the Chandni Chowk sandstone; the bake's tile material `chowk`)
uniform int surface = 0;
uniform bool has_cover = true;
uniform float lib_layers = 1.0;
// the footway's plain paver outside the cover image (P2-469; road_look.gd footway_grid from game/data/road_style.bin): one
// byte a 25 m cell, 0 grey interlocking, 1 red-brown interlocking, 2 grey cement tiles, 3 worn concrete and broken
// pavers; pave_rect: x0, z0 of the grid's corner, its width and height in metres. Outside the cover image nothing reads
// the cover (its edge pixels clamped across the whole frame drew stripes there)
uniform sampler2D pave_tex : filter_nearest, repeat_disable;
uniform vec4 pave_rect = vec4(0.0, 0.0, 1.0, 1.0);
uniform bool has_pave = false;

const int L_CONCRETE = 2;
const int L_ASPHALT = 3;
const int L_PAVER = 4;

#include "res://render/materials/material_lib.gdshaderinc"
// (P2-471) the ground class of the whole map outside the cover image (ground_class.gd): gc_tex, gc_rect, gc_on
#include "res://world/plots/ground_class.gdshaderinc"
#ifdef SURF_SETS
// (P2-745) the scanned ground sets (surface_sets.gd: layers FOOTWAY and PAVE_RED) on the footway pavers and the Chowk
#include "res://render/shaders/surface_sets.gdshaderinc"
#endif

varying vec3 wpos;
// the vertex colour: the Chowk's raised shop-front walk marks its top with alpha 0.5 and r the metres in from its
// step / 4 (game/world/plots/plot_walk_kit.gd, P2-310); every other mesh here is opaque white or its flat tint
varying vec4 v_c;

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_c = COLOR;
}

float vn(vec2 p) {
	return texture(noise_tex, p * (1.0 / 64.0)).a;
}

float fb(vec2 p) {
	return texture(noise_tex, p * (1.0 / 64.0)).r;
}

float h12(vec2 p) {
	vec3 p3 = fract(vec3(p.xyx) * 0.1031);
	p3 += dot(p3, p3.yzx + 33.33);
	return fract((p3.x + p3.y) * p3.z);
}

vec3 lin(vec3 c) {
	return pow(c, vec3(2.2));
}

float luma(vec3 c) {
	return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

#ifdef SURF_SETS
// a paving set over its even tone `base`: the scan carries the lay (stones, joints, grain), the colour stays the
// shader's (the scan's light and `own` of its colour as a ratio to its mean); its tangent normal and packed map out.
// Two draws of the 2 m scan blended by a slow noise over a narrow band, so no repeat lines up and few joints ghost.
vec3 gc_set(int l, vec2 xz, vec2 dx, vec2 dy, vec3 base, float own, out vec3 nts, out vec3 orm) {
	vec3 alb = vec3(0.0);
	nts = vec3(0.0, 0.0, 1.0);
	orm = vec3(1.0);
	ss_read(l, xz, dx, dy, smoothstep(0.45, 0.55, vn(xz * 0.21 + 5.0)), 0.0, true, alb, nts, orm);
	return ss_coat(base, alb, l, own);
}
#endif

vec4 layer(vec2 uv, float tile, int l) {
	return texture(tiles, vec3(uv / tile, float(l)));
}

// a grid of flags w x h metres in running bond: x the joint cover (1 on a joint), y a draw per flag. The joints are
// filtered by the pixel's footprint `fw` (metres; P2-083 fix round: a 1 cm joint drawn as a step aliased into dotted
// lines on the Kartavya Path walks at 5 to 20 m, speckle 0.12 to 0.14): soft up close, their mean cover far off
vec2 flags(vec2 p, vec2 size, float joint, vec2 fw) {
	vec4 pc = lib_pieces_f(p, size, joint, 0.5, fw);
	return vec2(pc.x, h12(pc.zw + 17.0));
}

// stone or concrete flags: base colour, per-flag tone (its mean once a flag is a few pixels), joints, the texture grain
vec3 flagged(vec2 p, vec2 size, vec3 a, vec3 b, vec3 jcol, float grain_tile, vec2 fw, out float jm) {
	vec2 fl = flags(p, size, 0.012, fw);
	jm = fl.x;
	float pf = lib_piece_fade(size, fw);
	vec3 c = mix(a, b, mix(0.5 + (fb(p * 0.9 / size.x + 3.0) - 0.5) * 0.8, fl.y, pf));
	// (P2-796, ground bench g5: the concrete layer at a 2.4 to 3 m tile read as soft camouflage blotches across the flags)
	// the stone's grain at a third of the tile and a light hand; the flags' own tones carry the variation
	vec4 t = layer(p, grain_tile * 0.33, L_CONCRETE);
	c *= 0.91 + t.r * 0.18;
	return mix(c, jcol, fl.x * 0.8);
}

// small interlocking pavers in running bond (0.22 x 0.11 m): x the joint cover, y a draw per stone (filtered as flags)
vec2 pavers(vec2 p, vec2 fw) {
	vec4 pc = lib_pieces_f(p, vec2(0.22, 0.11), 0.009, 0.5, fw);
	return vec2(pc.x, h12(pc.zw + 3.0));
}

// grey concrete pavers, or red and pink ones (`red` 0..1), each stone a little different, dark joints, fading to one
// even tone where a stone is a few pixels (the per-stone draw dithers otherwise)
vec3 paver_col(vec2 p, float red, float near, vec2 fw, out float jm) {
	vec2 pv = pavers(p, fw);
	jm = pv.x;
	float pf = lib_piece_fade(vec2(0.22, 0.11), fw);
	vec3 grey = mix(lin(vec3(0.6, 0.59, 0.56)), lin(vec3(0.5, 0.49, 0.47)), pv.y);
	// (P2-796, ground bench g1: one saturated brick red where Street View 03 of the market walk reads a dusty grey-red) the
	// red pavers faded and dusted toward the grey ones
	vec3 rd = mix(lin(vec3(0.6, 0.5, 0.46)), lin(vec3(0.53, 0.43, 0.4)), pv.y);
	vec3 c = mix(grey, rd, red);
	vec3 even = mix(lin(vec3(0.55, 0.54, 0.51)), lin(vec3(0.565, 0.465, 0.43)), red);
	c = mix(even, c, near * pf);
	// where the stones blur together the eye still reads an uneven lay: a soft mottle a few stones across (mipped noise)
	c *= 1.0 + ((fb(p * 2.3 + 5.0) - 0.5) * 0.1 + (fb(p * 0.6 + 9.0) - 0.5) * 0.12) * (1.0 - pf);
	return mix(c, c * 0.55, jm * 0.8);
}

// (P2-471) the open ground of one ground class outside the cover image, round the class's main colour (gc_base, which
// the far rings draw flat): `grass` the share that is grass (blades, no spots), `jm` the joint cover of paving
vec3 gc_cover(int k, vec2 xz, float big, float mid, float near, vec3 earth, vec3 dry_grass, vec3 ctiles, float tiles_jm, vec2 gfw, out float grass, out float jm) {
	vec3 base = gc_base(k);
	float fine = 1.0 - smoothstep(0.04, 0.16, max(gfw.x, gfw.y));
	jm = 0.0;
	if (k == GC_LAWN) {
		// a park lawn: green, drier in big patches, worn to earth where the paths of feet cross it
		vec3 g = base * (0.8 + mid * 0.4);
		g = mix(g, dry_grass, 0.35 * smoothstep(0.4, 0.75, big));
		float bare = smoothstep(0.68, 0.8, fb(xz * 0.045 + 51.0) + (vn(xz * 0.7) - 0.5) * 0.1) * 0.8;
		grass = 1.0 - bare;
		return mix(g, earth, bare);
	}
	if (k == GC_RIDGE) {
		// the Ridge floor: dry leaf litter of keekar and babul over red earth, worn bare in patches, quartzite breaking
		// through in grey-pink outcrops a metre or two across with a dark rim, thin straw grass in clumps
		vec3 litter = base * (0.82 + mid * 0.36) * (0.9 + big * 0.2);
		litter *= 1.0 + (vn(xz * 7.0) - 0.5) * 0.45 * fine + (vn(xz * 1.7 + 3.0) - 0.5) * 0.2;
		float bare = smoothstep(0.62, 0.76, fb(xz * 0.11 + 61.0));
		vec3 c = mix(litter, pow(vec3(0.53, 0.42, 0.33), vec3(2.2)) * (0.85 + big * 0.3), bare * 0.6);
		// the scrub's own shade and fallen thorn: dark olive patches a few metres across under the keekar
		float scrub = smoothstep(0.6, 0.74, fb(xz * 0.4 + 91.0) + (vn(xz * 1.3 + 9.0) - 0.5) * 0.15);
		c = mix(c, pow(vec3(0.33, 0.33, 0.24), vec3(2.2)) * (0.85 + mid * 0.3), scrub * 0.55);
		float tuft = smoothstep(0.6, 0.72, fb(xz * 0.25 + 5.0)) * (1.0 - bare) * (1.0 - scrub);
		c = mix(c, dry_grass * 0.95, tuft * 0.6);
		float rock = fb(xz * 0.5 + 17.0) + (vn(xz * 2.6) - 0.5) * 0.16;
		float rk = smoothstep(0.73, 0.76, rock);
		float rim = smoothstep(0.69, 0.73, rock) * (1.0 - rk);
		vec3 stone = pow(vec3(0.5, 0.47, 0.45), vec3(2.2)) * (0.75 + vn(xz * 4.7) * 0.4);
		c = mix(c, c * 0.65, rim * 0.6);
		c = mix(c, stone, rk);
		grass = tuft * 0.6 * (1.0 - rk);
		return c;
	}
	if (k == GC_SAND) {
		// the Yamuna's khadar: pale sand rippled by the wind, grey-brown silt in long streaks where the floods ran (north
		// south, along the river), darker and damp in the hollows, clumps of kans grass
		vec3 sand = base * (0.9 + big * 0.2);
		float rip = sin(dot(xz, vec2(0.89, 0.45)) * 8.5 + vn(xz * 0.5) * 6.0);
		sand *= 1.0 + rip * 0.05 * fine;
		float silt = smoothstep(0.45, 0.66, fb(vec2(xz.x * 0.02, xz.y * 0.006) + 71.0) + (mid - 0.5) * 0.2);
		vec3 c = mix(sand, pow(vec3(0.5, 0.47, 0.41), vec3(2.2)) * (0.9 + mid * 0.2), silt * 0.7);
		c *= 1.0 - smoothstep(0.66, 0.8, fb(xz * 0.05 + 33.0)) * 0.18;
		float tuft = smoothstep(0.66, 0.76, fb(xz * 0.3 + 5.0)) * (0.5 + 0.5 * vn(xz * 1.9));
		c = mix(c, dry_grass * 1.05, tuft * 0.75);
		grass = tuft * 0.75;
		return c;
	}
	if (k == GC_DRY || k == GC_AIRSIDE) {
		// open ground (the cloverleafs, the airfield's verges): straw-dry grass with bare earth in patches; airside the
		// grass is mown short and even, in faint bands where the mower ran
		vec3 straw = base * (0.8 + mid * 0.4);
		float bare = smoothstep(0.62, 0.76, fb(xz * 0.09 + 29.0)) * (k == GC_DRY ? 0.75 : 0.3);
		if (k == GC_AIRSIDE) {
			straw = base * (0.93 + big * 0.14) * (1.0 + sin(xz.x * 0.349) * 0.03);
		}
		grass = 1.0 - bare;
		return mix(straw, earth, bare);
	}
	if (k == GC_APRON) {
		// the apron: big concrete slabs with dark joints, tyre streaks along the taxi lines, oil drips
		float ja = 0.0;
		vec3 c = flagged(xz, vec2(5.0, 5.0), base * 1.03, base * 0.95, base * 0.62, 3.0, gfw, ja);
		c *= 1.0 - smoothstep(0.66, 0.8, fb(vec2(xz.x * 0.6, xz.y * 0.02) + 13.0)) * 0.16;
		jm = ja;
		grass = 0.0;
		return c;
	}
	// built ground: dusty earth with dry grass in patches, and the broken paving of old footpaths and yards, a tile
	// missing here and there where the earth shows through
	float g0 = smoothstep(0.5, 0.68, fb(xz * 0.2 + 23.0)) * (0.5 + 0.5 * vn(xz * 1.3));
	vec3 c = mix(earth, dry_grass, g0 * 0.7);
	float pave = smoothstep(0.62, 0.66, fb(xz * 0.16 + 3.0) + (vn(xz * 1.4) - 0.5) * 0.12);
	float gone = step(0.74, h12(floor(xz / 0.6) + 11.0)) * fine;
	pave *= 1.0 - gone * 0.85;
	c = mix(c, mix(ctiles * 0.9, earth, 0.25), pave);
	grass = g0 * 0.7 * (1.0 - pave);
	jm = tiles_jm * pave;
	return c;
}

void fragment() {
	vec2 xz = wpos.xz;
	float dist = length(VERTEX);
	// the pixel's footprint on the ground (metres), outside any branch: the joints and per-piece draws are filtered by it
	vec2 gfw = fwidth(xz);
#ifdef SURF_SETS
	// (P2-745) the scanned set's share (whole within 30 m, none from 45 m: no read past it), its normal and packed map;
	// the ground's own gradients, outside any branch (the reads' mip)
	float ss_f = 0.0;
	vec3 ss_nts = vec3(0.0, 0.0, 1.0);
	vec3 ss_orm = vec3(1.0);
	vec2 ss_dx = dFdx(xz);
	vec2 ss_dy = dFdy(xz);
	float ss_near = sets_on > 0.5 ? 1.0 - smoothstep(30.0, 45.0, dist) : 0.0;
	// (P2-797) the scan's joints and pits: where its light falls well under the even tone it was laid on
	float ss_j = 0.0;
#endif
	float near = 1.0 - smoothstep(60.0, 160.0, dist);
	int code = 0;
	float road_d = 25.5;
	float build_d = 25.5;
	float lot_sd = 12.7;
	vec2 uvc = (xz - cover_rect.xy) / cover_rect.zw;
	bool in_cover = has_cover && uvc.x >= 0.0 && uvc.y >= 0.0 && uvc.x <= 1.0 && uvc.y <= 1.0;
	// outside the cover image: the zone's plain footway paver (P2-469), -1 where no grid is
	int pave = -1;
	if (!in_cover && has_pave) {
		vec2 uvp = (xz - pave_rect.xy) / pave_rect.zw;
		pave = int(texture(pave_tex, clamp(uvp, vec2(0.0), vec2(1.0))).r * 255.0 + 0.5);
	}
	if (in_cover) {
		vec2 uvm = uvc;
		// the area's cover read a metre or two off, so the borders between covers are ragged, never pixel stairs
		vec2 jit = vec2(vn(xz * 0.37), vn(xz * 0.37 + 19.0)) - 0.5;
		code = int(texture(cover_code, uvm + jit * 3.0 / cover_rect.zw).r * 255.0 + 0.5);
		vec4 f = texture(cover_field, uvm);
		road_d = f.g * 25.5;
		build_d = f.b * 25.5;
		lot_sd = (f.a * 255.0 - 128.0) * 0.1;
	}
	float wear = in_cover ? wear_by_code[clamp(code, 0, 15)] : (pave < 0 ? 0.5 : (pave == 3 ? 0.8 : 0.45));
	float big = fb(xz * 0.06);
	float mid = fb(xz * 0.45 + 7.0);
	float n1 = vn(xz * 2.1);
	float jm = 0.0;
	float rough = 0.9;
	vec3 col;
	// the cover drawn here (a forecourt or a footway is paved whatever the area's cover)
	int kind = code;
	// (code 12, P2-298: a temple's parking court, the Lal Mandir's: interlocking pavers with the wear of parked cars)
	bool court = code == 12;
	if (court) {
		kind = 2;
	}
	if (surface == 3 || code == 9) {
		// the Chowk: its own faces, and every walk and patch of ground the plots step gave its cover (wall to wall)
		kind = 9;
	} else if (surface == 2) {
		kind = 2;
		// outside the cover image: tiles draw as the heritage walks' cement tiles (code 6), worn as the old city's ground
		if (pave == 2) {
			code = 6;
		} else if (pave == 3) {
			kind = 3;
		}
	} else if (surface == 1 && (kind == 4 || kind == 0)) {
		kind = 2;
	}
	// (code 11, P2-275: the Lal Qila ground by Netaji Subhash Marg: dry trodden earth, even where a landmark's grounds lie)
	vec3 earth = lin(vec3(0.56, 0.49, 0.39)) * (0.8 + big * 0.35 + (mid - 0.5) * 0.25);
	vec3 dry_grass = lin(vec3(0.47, 0.47, 0.3)) * (0.75 + mid * 0.45);
	vec3 concrete_tiles = flagged(xz, vec2(0.6, 0.6), lin(vec3(0.62, 0.61, 0.58)), lin(vec3(0.55, 0.54, 0.52)), lin(vec3(0.42, 0.41, 0.39)), 2.4, gfw, jm);
	float grass_mask = 0.0;
	if (kind == 1) {
		// Connaught Place: the parking band is asphalt at road level, old and dusty, patched with concrete here and there
		// (cp_inner_circle_layout.md section 3); the stone and the pavers are on the colonnade walk and the raised strip
		float pick1 = smoothstep(0.4, 0.6, vn(xz * 0.045 + 7.0));
		vec4 ta = mix(layer(xz, 7.0, L_ASPHALT), layer(xz.yx + vec2(3.7, 1.3), 11.3, L_ASPHALT), pick1);
		// one even tone at a distance: big soft light and dark clouds read as stains or shadows with no caster
		// (verifier 2026-11-15), so the large scale variation stays within a few percent
		col = lin(vec3(0.36, 0.36, 0.35)) * (0.8 + ta.r * 0.4) * (0.96 + big * 0.08);
		col = mix(col, lin(vec3(0.42, 0.41, 0.38)), smoothstep(0.5, 0.8, mid) * 0.15);
		// worn patches where the top coat has gone and the concrete base shows: small, soft edged, never on a grid
		float pour = smoothstep(0.7, 0.74, fb(xz * 0.3 + 11.0)) * smoothstep(0.3, 0.5, vn(xz * 0.9));
		col = mix(col, lin(vec3(0.46, 0.45, 0.42)) * (0.9 + ta.r * 0.2), pour * 0.3);
		rough = 0.88;
	} else if (kind == 2) {
		// interlocking pavers: a red and pink band at the kerb, grey further in; under and by the colonnades of the CP
		// outer ring, the grey stone flags of the inner circle
		float band = 1.0 - step(1.4 + (n1 - 0.5) * 0.15, road_d);
		// (P2-469) outside the cover image the red-brown zones are red pavers all across, the grey ones grey
		if (pave == 1) {
			band = 1.0;
		}
		col = paver_col(xz, band, near, gfw, jm);
		col *= 0.88 + mid * 0.24;
#ifdef SURF_SETS
		// the footway's interlocking pavers from the scan (not a court's or the cement tiles' lay), on the even tone
		if (ss_near > 0.0 && surface == 2 && code != 6) {
			ss_f = ss_near;
			vec3 even = mix(lin(vec3(0.55, 0.54, 0.51)), lin(vec3(0.565, 0.465, 0.43)), band) * (0.88 + mid * 0.24);
			vec3 sc7 = gc_set(7, xz, ss_dx, ss_dy, even, 0.5, ss_nts, ss_orm);
			ss_j = smoothstep(0.8, 0.5, luma(sc7) / max(luma(even), 1e-4));
			col = mix(col, sc7, ss_f);
			jm *= 1.0 - ss_f;
		}
#endif
		if (court) {
			// the cars park nose in day after day (Street View 02): oil and coolant drips in blots a hand to an arm across
			// where the engines stand, darker tyre tracks along the ways in, sunken and relaid patches of a different
			// batch of stone, dust blown into the low spots. Shapes a third of a metre and more, so they read at 10 to
			// 25 m along the ground, where the pavers have long blurred into their mean (golden_pd01_audit 0.007)
			float drip = smoothstep(0.58, 0.7, fb(xz * 1.4 + 41.0)) * (0.6 + 0.4 * vn(xz * 4.0 + 3.0));
			float track = smoothstep(0.55, 0.72, fb(vec2(xz.x * 0.25, xz.y * 1.6) + 17.0));
			float relaid = smoothstep(0.62, 0.66, fb(xz * 0.7 + 63.0));
			float low = smoothstep(0.5, 0.7, fb(xz * 0.9 + 5.0));
			col = mix(col, col * lin(vec3(0.92, 0.94, 1.0)) * 1.12, relaid * 0.6);
			col = mix(col, col * 0.86 + lin(vec3(0.5, 0.45, 0.38)) * 0.12, low * 0.5);
			col *= 1.0 - track * 0.16;
			col = mix(col, col * 0.45 + lin(vec3(0.05, 0.045, 0.04)), drip * 0.55);
			rough = mix(rough, 0.55, drip * 0.6);
		}
		if (code == 6) {
			// the walks of the Red Fort surroundings (cover heritage; blueprint golden F1, Street View 01 and 06, October
			// 2025): grey cement tiles 0.6 m square, cracked, a few lost and patched with plain grey cement, not red pavers
			float jt = 0.0;
			vec3 gt = flagged(xz, vec2(0.6, 0.6), lin(vec3(0.6, 0.59, 0.56)), lin(vec3(0.54, 0.53, 0.5)), lin(vec3(0.38, 0.37, 0.35)), 3.0, gfw, jt);
			float patched = smoothstep(0.66, 0.7, fb(xz * 0.35 + 21.0));
			gt = mix(gt, lin(vec3(0.5, 0.49, 0.46)) * (0.9 + mid * 0.2), patched);
			col = gt * (0.92 + mid * 0.16);
			jm = jt * (1.0 - patched);
		}
		if (surface != 2) {
			float jf = 0.0;
			vec3 fl = flagged(xz, vec2(1.2, 0.6), lin(vec3(0.66, 0.65, 0.62)), lin(vec3(0.58, 0.57, 0.55)), lin(vec3(0.74, 0.72, 0.68)), 3.0, gfw, jf);
			float by = 1.0 - smoothstep(5.0, 6.0, build_d + (n1 - 0.5) * 0.4);
			col = mix(col, fl, by);
			jm = mix(jm, jf, by);
		}
	} else if (kind == 3) {
		// the old city: worn concrete, broken old pavers in patches, earth where it has worn through
		vec4 t = layer(xz, 2.4, L_CONCRETE);
		col = lin(vec3(0.58, 0.56, 0.52)) * (0.7 + t.r * 0.6);
		float broken = smoothstep(0.55, 0.62, fb(xz * 0.21 + 3.0));
		float jp = 0.0;
		vec3 pv = paver_col(xz, 0.25, near, gfw, jp) * lin(vec3(1.0, 0.97, 0.92));
		// stones missing here and there
		pv = mix(pv, earth * 0.85, step(0.8, h12(floor(xz / vec2(0.22, 0.11)) + 7.0)) * near * lib_piece_fade(vec2(0.22, 0.11), gfw));
		col = mix(col, pv, broken);
		jm = jp * broken;
		float worn = smoothstep(0.58, 0.7, fb(xz * 0.13 + 11.0));
		col = mix(col, earth * 0.9, worn);
		// patches of newer concrete poured over the old
		// (P2-083 fix round: a square cell with a step edge read as a pasted rectangle with a pixel-stepped border; now a
		// pour of its own ragged shape, its edge as soft as a few pixels or a couple of centimetres, whichever is more)
		float pour = fb(xz * 0.31 + 17.0) + (vn(xz * 3.7) - 0.5) * 0.06;
		float paa = max(fwidth(pour), 0.012);
		float patch = smoothstep(0.69 - paa, 0.69 + paa, pour) * (1.0 - worn);
		col = mix(col, lin(vec3(0.66, 0.65, 0.62)), patch * 0.6);
	} else if (kind == 4) {
		// offices: a tiled strip along the road, then the compound yard: concrete paving with patches of dusty lawn,
		// concrete round the buildings
		float strip = 1.0 - smoothstep(1.9, 2.1, road_d + (n1 - 0.5) * 0.2);
		float yard = smoothstep(0.42, 0.5, fb(xz * 0.05 + 2.0) + (n1 - 0.5) * 0.05);
		float apron = max(1.0 - smoothstep(2.2, 2.6, build_d + (n1 - 0.5) * 0.3), yard);
		float bare = smoothstep(0.52, 0.66, fb(xz * 0.18 + 5.0));
		vec3 lawn = mix(lin(vec3(0.36, 0.41, 0.24)) * (0.72 + mid * 0.45), dry_grass, 0.5 + big * 0.3);
		lawn = mix(lawn, earth, bare * 0.85);
		grass_mask = (1.0 - max(strip, apron)) * (1.0 - bare * 0.85);
		col = mix(lawn, concrete_tiles, max(strip, apron));
		jm *= max(strip, apron);
	} else if (kind == 5) {
		// India Gate: red-pink sandstone walks with cream bands every 6 m
		col = flagged(xz, vec2(0.9, 0.6), lin(vec3(0.66, 0.47, 0.42)), lin(vec3(0.6, 0.42, 0.38)), lin(vec3(0.5, 0.36, 0.32)), 3.0, gfw, jm);
		vec2 bq = abs(fract(xz / 6.0) - 0.5) * 6.0;
		float band = 1.0 - smoothstep(0.24, 0.27, min(bq.x, bq.y));
		col = mix(col, lin(vec3(0.82, 0.77, 0.66)) * (0.85 + mid * 0.25), band);
	} else if (kind == 6) {
		// the Red Fort: sandstone flags near the walls, a grey stone strip at the road, worn grass and earth between
		float stone = 1.0 - smoothstep(5.0, 6.0, build_d + (n1 - 0.5));
		float strip = 1.0 - smoothstep(2.6, 3.0, road_d + (n1 - 0.5) * 0.3);
		vec3 red = flagged(xz, vec2(0.9, 0.6), lin(vec3(0.62, 0.36, 0.28)), lin(vec3(0.55, 0.32, 0.25)), lin(vec3(0.45, 0.27, 0.22)), 3.0, gfw, jm);
		float bare = smoothstep(0.45, 0.62, fb(xz * 0.15 + 9.0));
		vec3 ground = mix(mix(lin(vec3(0.36, 0.42, 0.22)) * (0.7 + mid * 0.5), dry_grass, 0.5), earth, bare);
		grass_mask = (1.0 - max(stone, strip)) * (1.0 - bare);
		col = mix(mix(ground, concrete_tiles, strip), red, stone);
		// (P2-308, judge review 2 b04: a square grid of seam lines across the fort's lawn and sand) the flags' and the
		// strip's joints only where the flags and the strip are, as the offices' lawns keep them (kind 5)
		jm *= max(stone, strip);
	} else if (kind == 7) {
		// a construction site: dug earth, tyre ruts, rubble
		float rut = smoothstep(0.42, 0.5, abs(fract(dot(xz, vec2(0.7, 0.71)) * 0.33 + mid * 0.6) - 0.5));
		col = earth * (0.78 + rut * 0.18) * lin(vec3(0.98, 0.92, 0.85));
		// a few stones and broken bricks, small and dull
		vec2 rc = floor(xz / 0.35);
		vec2 rf = fract(xz / 0.35) - 0.5;
		float rubble = step(0.95, h12(rc)) * near * (1.0 - smoothstep(0.08, 0.2, length(rf)));
		vec3 rcol = h12(rc + 2.0) < 0.5 ? lin(vec3(0.5, 0.48, 0.45)) : lin(vec3(0.5, 0.33, 0.25));
		col = mix(col, rcol, rubble * 0.7);
	} else if (kind == 9) {
		// Chandni Chowk since the 2021 redevelopment (owner photos 06 to 09, 2026-11-18): pink and red sandstone from wall
		// to wall at one level, muted by dust. Along the fronts square slabs in a stretcher bond, redder and spotted with paan
		// and spills; further out (past about 4 to 6 m from the fronts, where the bollard lines stand) long slabs across the
		// street, paler, a grey-pink polish worn by rickshaw wheels and feet, dust in the joints. The two lays blend over a
		// couple of metres (the fronts' distance, B of the cover image, wanders with the plot line, so a hard course there
		// meandered). `road_d` reads 0 on the street's own faces, so no kerb band is drawn here.
		float off = build_d + (n1 - 0.5) * 0.4;
		float walk = 1.0 - smoothstep(3.8, 6.0, off);
		vec4 pw = lib_pieces_f(xz, vec2(0.6, 0.6), 0.008, 0.5, gfw);
		vec4 pc = lib_pieces_f(xz.yx, vec2(0.6, 1.2), 0.008, 0.5, gfw.yx);
		float pfw = lib_piece_fade(vec2(0.6, 0.6), gfw);
		float pfc = lib_piece_fade(vec2(0.6, 1.2), gfw);
		// each slab its own stone within one quarry's range, a pale one now and then (their mean once a slab is small)
		// (P2-796, ground bench g4: one pink tan, sRGB 203 152 115 at 1.5 m, where owner photo 157 reads grey pink under a
		// dust film) the quarry's range greyer and a little darker
		vec3 red_a = lin(vec3(0.63, 0.53, 0.5));
		vec3 red_b = lin(vec3(0.58, 0.49, 0.46));
		vec3 pale = lin(vec3(0.68, 0.62, 0.59));
		vec3 cw = mix(mix(red_a, red_b, h12(pw.zw + 3.0)), pale, step(0.86, h12(pw.zw + 9.0)) * 0.35);
		cw = mix(mix(red_a, red_b, 0.5), cw, pfw);
		vec3 cc = mix(mix(lin(vec3(0.64, 0.57, 0.54)), lin(vec3(0.6, 0.53, 0.5)), h12(pc.zw + 5.0)), pale, step(0.84, h12(pc.zw + 11.0)) * 0.3);
		cc = mix(lin(vec3(0.62, 0.55, 0.52)), cc, pfc);
		// wheel and foot wear: a grey-pink polish in soft lanes along the street, never a straight stripe
		float polish = smoothstep(0.35, 0.75, fb(xz * vec2(0.05, 0.35) + 13.0)) * (1.0 - walk);
		cc = mix(cc, lin(vec3(0.6, 0.56, 0.54)) * (0.94 + mid * 0.1), polish * 0.4);
		col = mix(cc, cw, walk);
		jm = mix(pc.x, pw.x, walk);
#ifdef SURF_SETS
		// the red sandstone paving from the scan on the two lays' even tones (the slabs and joints are the scan's)
		if (ss_near > 0.0) {
			ss_f = ss_near;
			vec3 cc_even = mix(lin(vec3(0.62, 0.55, 0.52)), lin(vec3(0.6, 0.56, 0.54)) * (0.94 + mid * 0.1), polish * 0.4);
			vec3 even = mix(cc_even, mix(red_a, red_b, 0.5), walk);
			vec3 sc8 = gc_set(8, xz, ss_dx, ss_dy, even, 0.5, ss_nts, ss_orm);
			// (the Chowk scan's joints are a pale cream mortar, its pits dark: dust greys both)
			float r8 = luma(sc8) / max(luma(even), 1e-4);
			ss_j = max(smoothstep(0.8, 0.5, r8), smoothstep(1.1, 1.3, r8));
			col = mix(col, sc8, ss_f);
			jm *= 1.0 - ss_f;
		}
#endif
		// the stone's own grain: small pale and dark flecks, a soft mottle a slab or two across
		// (P2-796, g4: the concrete layer at a 3 m tile read as camouflage or granite blotches) a finer, lighter grain
		vec4 t = layer(xz, 1.0, L_CONCRETE);
		col *= 0.93 + t.r * 0.14;
		col *= 1.0 + (fb(xz * 0.8 + 3.0) - 0.5) * 0.1;
		// (round 2, the close audit read the Chowk cover on open ground at 1.5 to 3 m as one tone: near detail 0.007 to
		// 0.009 against 0.011) the sandstone's own grain within a few metres: fine pale and dark grains a few mm across,
		// faded out before they could sparkle
		float grain_near = 1.0 - smoothstep(4.0, 14.0, dist);
#ifdef SURF_SETS
		grain_near *= 1.0 - 0.8 * ss_f;
#endif
		col *= 1.0 + ((vn(xz * 31.0) - 0.5) * 0.16 + (vn(xz * 87.0 + 5.0) - 0.5) * 0.1) * grain_near;
		// dust settles in the joints and along the fronts
		col = mix(col, col * 0.7 + lin(vec3(0.5, 0.44, 0.38)) * 0.12, jm * 0.85);
		// (P2-754, punch row 29: spotless one-tone sandstone with no joint stains) the joints stain the slab edges round
		// them: grime and spilt water wick a few centimetres into the stone, darker and browner, unevenly along the joint;
		// some slabs carry a whole grimy film (a tea or oil soak, the shade under a stall), the rest only their edges
		vec4 jbw = lib_pieces_f(xz, vec2(0.6, 0.6), 0.07, 0.5, gfw);
		vec4 jbc = lib_pieces_f(xz.yx, vec2(0.6, 1.2), 0.07, 0.5, gfw.yx);
		float jb = mix(jbc.x, jbw.x, walk) * (0.45 + 0.55 * smoothstep(0.3, 0.7, vn(xz * 3.1 + 71.0)));
		float soak = step(0.8, h12(mix(pc.zw, pw.zw, step(0.5, walk)) + 41.0)) * smoothstep(0.35, 0.7, fb(xz * 1.3 + 43.0));
		col = mix(col, col * lin(vec3(0.74, 0.7, 0.66)), clamp(jb * 0.6 + soak * 0.45, 0.0, 1.0));
		rough = 0.86 - polish * 0.08;
		// the raised shop-front walk (P2-310 round 2, owner photo 10; the critic read it clean: no grime, gum, spill or
		// chipped edges): dust and grit driven against the lip of its step, the shops' spill along the fronts (washing
		// water dried in tide marks, oil and ghee, goods dragged out), black gum trodden flat where people wait, slab
		// corners chipped with dust in the breaks, a broken slab patched in grey cement now and then
		if (abs(v_c.a - 0.5) < 0.1) {
			float ds = v_c.r * 4.0;
			vec3 grime = lin(vec3(0.36, 0.31, 0.27));
			float lip = 1.0 - smoothstep(0.04, 0.12 + 0.3 * fb(xz * 0.7 + 3.0), ds - 0.25 + (n1 - 0.5) * 0.08);
			col = mix(col, col * 0.5 + grime * 0.16, lip * 0.85);
			float spill = smoothstep(0.42, 0.62, fb(xz * 0.45 + 61.0) + (n1 - 0.5) * 0.15) * (1.0 - smoothstep(0.6, 2.0, build_d + (n1 - 0.5) * 0.5));
			float tide = (1.0 - smoothstep(0.0, 0.035, abs(fb(xz * 0.45 + 61.0) - 0.52))) * spill;
			col = mix(col, col * lin(vec3(0.72, 0.68, 0.62)), spill * 0.65);
			col = mix(col, col * 0.72, tide * 0.5 * near);
			rough = mix(rough, 0.62, spill * 0.5);
			vec2 gc = floor(xz / 0.11);
			vec2 gf = fract(xz / 0.11) - 0.5 - (vec2(h12(gc + 21.0), h12(gc + 22.0)) - 0.5) * 0.4;
			float gfp = max(gfw.x, gfw.y) / 0.11;
			float gum = step(0.955, h12(gc + 23.0)) * (1.0 - smoothstep(0.12 + 0.12 * h12(gc + 24.0) - gfp, 0.2 + 0.12 * h12(gc + 24.0) + gfp, length(gf) + (vn(xz * 53.0) - 0.5) * 0.1));
			gum *= near * (1.0 - smoothstep(0.3, 0.6, gfp));
			col = mix(col, lin(vec3(0.19, 0.17, 0.16)) * (0.8 + 0.4 * h12(gc + 25.0)), gum * 0.85);
			vec4 pwb = lib_pieces_f(xz, vec2(0.6, 0.6), 0.05, 0.5, gfw);
			float chip = pwb.x * (1.0 - pw.x) * smoothstep(0.58, 0.72, vn(xz * 7.0 + 13.0)) * pfw;
			col = mix(col, col * 0.66 + grime * 0.12, chip * 0.8);
			float patched = step(0.975, h12(pw.zw + 41.0)) * pfw;
			vec3 cement = lin(vec3(0.47, 0.455, 0.43)) * (0.8 + 0.35 * fb(xz * 3.0 + 5.0)) * (1.0 - 0.25 * smoothstep(0.55, 0.75, vn(xz * 4.0 + 9.0)));
			col = mix(col, cement, patched * 0.85);
			jm = max(jm, chip * 0.6);
		}
	} else if (kind == 10) {
		// the Lahori Gate approach (blueprint golden F4, target day_p2, where the grey stone reads most): grey stone flags
		// in bays framed by red-pink sandstone courses every 6 m, worn and patched
		vec4 pf = lib_pieces_f(xz, vec2(0.9, 0.6), 0.01, 0.5, gfw);
		float fade = lib_piece_fade(vec2(0.9, 0.6), gfw);
		vec3 grey = mix(lin(vec3(0.6, 0.58, 0.55)), lin(vec3(0.55, 0.53, 0.5)), h12(pf.zw + 2.0));
		// (round 2: the courses are one slab wide, 0.6 m, and the pink is the dusty sandstone of the photo, not a salmon
		// band 1.2 m wide that read as a painted grid from the forecourt)
		vec3 pink = mix(lin(vec3(0.6, 0.5, 0.47)), lin(vec3(0.57, 0.475, 0.445)), h12(pf.zw + 6.0));
		vec2 bq = abs(fract(xz / 6.0) - 0.5) * 6.0;
		float frame = 1.0 - smoothstep(0.27, 0.33, min(bq.x, bq.y));
		vec3 c = mix(grey, pink, frame);
		col = mix(mix(lin(vec3(0.575, 0.555, 0.525)), lin(vec3(0.585, 0.49, 0.46)), frame), c, fade);
		vec4 t = layer(xz, 3.0, L_CONCRETE);
		col *= 0.86 + t.r * 0.28;
		jm = pf.x;
		// (P2-797: the photo's joints are barely seen, packed with dust; the dust pass below greys them)
		col = mix(col, col * 0.62, jm * 0.55);
		// worn soft patches
		float worn = smoothstep(0.6, 0.75, fb(xz * 0.11 + 4.0));
		col = mix(col, col * lin(vec3(0.95, 0.93, 0.9)) + lin(vec3(0.5, 0.45, 0.4)) * 0.06, worn * 0.5);
		// (P2-797, ground bench g5, punch row 45: spotless flags where the photo's court is worn, patched and chipped) a
		// flag relaid now and then in a newer, greyer stone; corners chipped with dust in the breaks; the red courses
		// scuffed paler where feet and wheels cross them
		float relaid = step(0.95, h12(pf.zw + 71.0)) * fade;
		col = mix(col, lin(vec3(0.56, 0.54, 0.505)) * (0.9 + 0.2 * fb(xz * 2.0 + 9.0)), relaid * 0.6);
		vec4 pfb = lib_pieces_f(xz, vec2(0.9, 0.6), 0.05, 0.5, gfw);
		float chip = pfb.x * (1.0 - pf.x) * smoothstep(0.6, 0.74, vn(xz * 6.0 + 29.0)) * fade;
		col = mix(col, col * 0.7 + lin(vec3(0.52, 0.5, 0.47)) * 0.14, chip * 0.75);
		jm = max(jm, chip * 0.5);
		float scuff = frame * smoothstep(0.45, 0.7, fb(xz * 0.4 + 83.0));
		col = mix(col, lin(vec3(0.6, 0.57, 0.54)), scuff * 0.35);
	} else if (kind == 8) {
		// a pump forecourt: cast concrete slabs with dark oil stains
		col = flagged(xz, vec2(4.0, 4.0), lin(vec3(0.6, 0.59, 0.56)), lin(vec3(0.55, 0.54, 0.52)), lin(vec3(0.3, 0.3, 0.29)), 2.4, gfw, jm);
		float oil = smoothstep(0.62, 0.7, fb(xz * 0.5 + 21.0));
		col *= 1.0 - oil * 0.55;
	} else if (kind == 11) {
		// the open ground of a fort (P2-275, blueprint golden F3, Street View 06): trodden dry earth with thin straw grass in
		// clumps, wheel and foot paths worn bare and paler, the dust darker in hollows; litter here and there
		float grass = smoothstep(0.58, 0.74, fb(xz * 0.17 + 23.0)) * (0.4 + 0.6 * vn(xz * 1.1));
		float path = 1.0 - smoothstep(0.0, 0.08, abs(fb(vec2(xz.x * 0.03 + xz.y * 0.011, xz.y * 0.025) + 41.0) - 0.5));
		vec3 dust = lin(vec3(0.6, 0.53, 0.42)) * (0.85 + big * 0.25);
		vec3 g = mix(earth, dry_grass * 0.92, grass * 0.8);
		g = mix(g, dust, path * 0.6);
		g *= 1.0 - smoothstep(0.62, 0.8, fb(xz * 0.12 + 5.0)) * 0.12;
		grass_mask = grass * 0.8 * (1.0 - path);
		col = g;
		rough = 0.95;
	} else if (!in_cover && surface == 0 && gc_on) {
		// (P2-471) the open ground outside the cover image by its ground class (the district zone map), the lookup
		// jittered a few metres so a class line is ragged and soft; a pixel blends the classes of its four cells
		vec2 jp = xz + (vec2(fb(xz * 0.05 + 3.0), fb(xz * 0.05 + 9.0)) - 0.5) * 14.0 + (vec2(vn(xz * 0.4), vn(xz * 0.4 + 5.0)) - 0.5) * 4.0;
		vec4 wa;
		vec4 wb;
		gc_weights(jp, wa, wb);
		col = vec3(0.0);
		float gs = 0.0;
		float js = 0.0;
		float tj = jm;
		for (int k = 0; k < 7; k++) {
			float w = k < 4 ? wa[k] : wb[k - 4];
			if (w > 0.004) {
				float g;
				float j;
				col += w * gc_cover(k, xz, big, mid, near, earth, dry_grass, concrete_tiles, tj, gfw, g, j);
				gs += w * g;
				js += w * j;
			}
		}
		grass_mask = gs;
		jm = js;
	} else {
		// the default verge: a tiled footpath strip, dusty earth with dry grass beyond, concrete at the buildings
		float strip = 1.0 - smoothstep(1.8, 2.05, road_d + (n1 - 0.5) * 0.25);
		float apron = 1.0 - smoothstep(1.3, 1.6, build_d + (n1 - 0.5) * 0.3);
		float grass = smoothstep(0.48, 0.64, fb(xz * 0.2 + 23.0)) * (0.5 + 0.5 * vn(xz * 1.3));
		vec3 g = mix(earth, dry_grass, grass);
		grass_mask = grass * (1.0 - max(strip, apron));
		col = mix(g, concrete_tiles, max(strip, apron));
		jm *= max(strip, apron);
	}
	// grass is never flat: blades of light and dark
	if (grass_mask > 0.0) {
		float blade = vn(xz * 23.0);
		col *= 1.0 + (blade - 0.5) * 0.35 * grass_mask * near;
		rough = mix(rough, 0.97, grass_mask);
	}
	// car parks: faded asphalt, fraying into the paving at the edge, oil under the cars
	// the asphalt covers every stall and aisle whole and frays a little outward only, so no bay line ends on paving
	// a crisp edge that wobbles a little (a wide soft fringe on the paving read as a shadow, verifier 2026-11-15);
	// on the CP band, already asphalt, a car park is the same surface and only its paint shows
	float fray = abs(fb(xz * 0.9 + 31.0) - 0.5) * 0.25 + abs(n1 - 0.5) * 0.08;
	float lot = 1.0 - smoothstep(-0.03, 0.04, lot_sd - fray);
	// a street paved from wall to wall (kind 9) is never a car park: a lot ring that reaches over it stops at its paving
	if (kind == 9) {
		lot = 0.0;
	}
	if (lot > 0.0 && kind != 7 && kind != 1) {
		float pick = smoothstep(0.4, 0.6, vn(xz * 0.045 + 7.0));
		vec4 t = mix(layer(xz, 7.0, L_ASPHALT), layer(xz.yx + vec2(3.7, 1.3), 11.3, L_ASPHALT), pick);
		vec3 asphalt = lin(vec3(0.36, 0.36, 0.35)) * (0.8 + t.r * 0.4) * (0.96 + big * 0.08);
		// dust settles grey on old asphalt
		asphalt = mix(asphalt, lin(vec3(0.42, 0.41, 0.38)), smoothstep(0.55, 0.8, mid) * 0.15);
		// small drips of oil, never big dark clouds
		float oil = smoothstep(0.7, 0.78, fb(xz * 1.3 + 41.0)) * smoothstep(0.3, 1.2, -lot_sd);
		asphalt *= 1.0 - oil * 0.22;
		col = mix(col, asphalt, lot);
		jm *= 1.0 - lot;
		rough = mix(rough, 0.86 - oil * 0.25, lot);
	}
	// (P2-797, ground bench g1, g4, g5; owner 2026-12-03 "proper duat stains": clean joints and faces where the dated
	// photos show grey dust packed in every joint and a pale film over the walk) the road's grey dust in the joints (the
	// scan's occlusion finds them within 45 m, the drawn joints past it) and a soft film in patches a metre or two across,
	// heavier in the old city; grey, never brown, so the red pavers and the sandstone read dusted, not repainted
	if (kind == 2 || kind == 9 || kind == 10) {
		float crev = jm;
#ifdef SURF_SETS
		crev = max(crev, max(ss_j, smoothstep(0.92, 0.62, ss_orm.r)) * ss_f);
#endif
		vec3 dgrey = lin(vec3(0.56, 0.545, 0.515)) * (0.92 + 0.16 * fb(xz * 3.0 + 17.0));
		float dz = 0.5 + 0.5 * wear;
		col = mix(col, dgrey * 0.8, clamp(crev, 0.0, 1.0) * 0.65 * dz);
		float patchy = smoothstep(0.3, 0.75, fb(xz * 0.17 + 51.0) + (vn(xz * 1.7 + 5.0) - 0.5) * 0.2);
		col = mix(col, dgrey * (0.92 + 0.12 * mid), (0.18 + 0.32 * patchy) * dz * (1.0 - lot));
	}
	// dirt in bands: at the kerb (a dusty grey-brown line, thicker in places), at the foot of the walls
	float kerb_band = 1.0 - smoothstep(0.25, 0.9 + mid * 0.8, road_d + (n1 - 0.5) * 0.35);
	// a street paved from wall to wall has no kerb: its own faces read 0 to the road edge
	if (kind == 9) {
		kerb_band = 0.0;
	}
	float wall_band = 1.0 - smoothstep(0.1, 0.55 + mid * 0.5, build_d);
	vec3 dust = lin(vec3(0.5, 0.45, 0.38));
	col = mix(col, col * 0.62 + dust * 0.2, kerb_band * (0.55 + wear * 0.45));
	// (the Chowk is swept along its fronts every morning: a lighter band there, kind 9)
	col = mix(col, col * 0.7, wall_band * (kind == 9 ? 0.3 : 0.6));
	// weeds and moss (P2-037; P2-104 toned down: the boosted lime clumps up to half a metre read as paint blobs in every
	// street shot): small ragged tufts of dull olive and dry khaki in the joints of old paving, along the kerb line and at
	// the foot of the walls, more where the ground is worn, never lighter than the ground they grow from; a few low clumps
	// a hand or two across where the zone is strongest; a faint grey-green damp in the wall band; near only
	float weed_zone = max(kerb_band * 0.8, wall_band) * (0.4 + wear) + jm * 0.6 * wear;
	// (P2-083 fix round, the gali wall base: one tuft per 15 cm cell, nudged a little, read as evenly spaced polka dots.)
	// Tufts now grow in colonies: a patch mask a metre or two across (where water stands and nobody sweeps) decides where
	// any grow; inside it the tufts sit on a jittered grid turned off the street axes (blue-noise like: no two touch, no
	// rows), each its own size and a ragged, feathered edge; outside the colonies the ground is bare
	float colony = smoothstep(0.52, 0.7, fb(xz * 0.55 + 41.0) + (vn(xz * 2.3 + 7.0) - 0.5) * 0.25);
	vec2 rq = mat2(vec2(0.8, 0.6), vec2(-0.6, 0.8)) * xz;
	vec2 wc = floor(rq / 0.13);
	vec2 wf = fract(rq / 0.13) - 0.5 - (vec2(h12(wc + 1.0), h12(wc + 3.0)) - 0.5) * 0.36;
	float wsz = 0.1 + 0.12 * h12(wc + 4.0);
	float wfp = max(fwidth(rq.x), fwidth(rq.y)) / 0.13;
	float weed = step(1.0 - clamp(weed_zone * colony * 0.7, 0.0, 0.55), h12(wc + 31.0)) * near * (1.0 - lot);
	weed *= 1.0 - smoothstep(wsz * 0.35 - wfp, wsz + wfp, length(wf * vec2(1.0, 0.7 + 0.6 * h12(wc + 5.0))) + (vn(xz * 31.0) - 0.5) * 0.18);
	// (a tuft under about two pixels is gone: its mean is a faint tint of the colony, below)
	weed *= 1.0 - smoothstep(0.25, 0.5, wfp);
	vec2 wc2 = floor(rq / 0.5 + 0.37);
	vec2 wf2 = fract(rq / 0.5 + 0.37) - 0.5 - (vec2(h12(wc2 + 5.0), h12(wc2 + 6.0)) - 0.5) * 0.3;
	float clump = step(1.0 - clamp((weed_zone * colony - 0.3) * 0.25, 0.0, 0.14), h12(wc2 + 61.0)) * (1.0 - lot);
	clump *= 1.0 - smoothstep(0.07 + 0.06 * h12(wc2 + 9.0), 0.25, length(wf2) + (vn(xz * 9.0) - 0.5) * 0.2);
	weed = max(weed, clump * (1.0 - smoothstep(50.0, 110.0, dist)));
	vec3 weed_col = mix(lin(vec3(0.33, 0.35, 0.22)), lin(vec3(0.42, 0.4, 0.27)), h12(wc + 8.0)) * (0.75 + 0.3 * vn(xz * 19.0));
	// the colony's ground: damp, a little darker and greener, so the tufts grow out of something
	col = mix(col, col * lin(vec3(0.86, 0.9, 0.82)), colony * weed_zone * 0.35 * (1.0 - lot));
	weed_col *= min(1.0, luma(col) / max(luma(weed_col), 1e-3));
	// blades: lit tips and dark gaps a few centimetres across, so a tuft reads as a plant and not a stain (close only)
	weed_col *= 1.0 + (vn(xz * 55.0) - 0.5) * 0.9 * (1.0 - smoothstep(4.0, 14.0, dist));
	col = mix(col, weed_col, weed * 0.7);
	col = mix(col, col * lin(vec3(0.84, 0.88, 0.78)), wall_band * (0.3 + wear) * 0.45 * smoothstep(0.35, 0.65, vn(xz * 0.8 + 5.0)));
	// wear: big dusty and dark stains, chewing gum and paan spots, scraps of litter; heavier in the old city
	float stain = smoothstep(0.6, 0.75, fb(xz * 0.33 + 13.0));
	// on asphalt (the CP band, car parks) the big dark stains read as shadows: kept faint there
	float paved_dark = (kind == 1 ? 1.0 : 0.0) + (kind == 7 ? 0.0 : lot);
	col *= 1.0 - stain * (0.18 + wear * 0.22) * (1.0 - 0.75 * clamp(paved_dark, 0.0, 1.0));
	col = mix(col, col * lin(vec3(1.05, 1.0, 0.9)) + dust * 0.08, smoothstep(0.35, 0.75, big) * wear * 0.6);
	// gum and paan (P2-083 fix round: a round disc of pure red read as paint): a stain a few centimetres across with a
	// ragged, splashed edge, soaked into the ground, the paan a dull brick brown-red, never brighter than the ground
	vec2 sc = floor(xz / 0.23);
	vec2 sf = fract(xz / 0.23) - 0.5 - (vec2(h12(sc + 1.0), h12(sc + 2.0)) - 0.5) * 0.4;
	float sfp = max(fwidth(xz.x), fwidth(xz.y)) / 0.23;
	float spot = step(1.0 - 0.012 * (0.5 + wear), h12(sc + 9.0)) * near * (1.0 - grass_mask);
	float sr = length(sf) + (vn(xz * 41.0) - 0.5) * 0.16 + (vn(xz * 97.0) - 0.5) * 0.06;
	spot *= 1.0 - smoothstep(0.1 - sfp, 0.24 + sfp, sr);
	spot *= 1.0 - smoothstep(0.25, 0.5, sfp);
	// (P2-754, punch row 70: red specks on the open paving read as blood) paan is a dull rust-brown dried into the stone,
	// spat at the walls, the kerb and stair feet, not in the open: away from them a spot is gum or oil
	// (P2-797: the market footway too, at the kerb and the shop steps)
	bool paan = h12(sc + 4.0) >= 0.5 && (kind == 3 || kind == 0 || kind == 9 || kind == 2) && h12(sc + 6.0) < max(kerb_band, wall_band);
	vec3 spot_col = paan ? mix(col * 0.55, lin(vec3(0.4, 0.25, 0.18)), 0.55) : col * 0.62;
	col = mix(col, spot_col, spot * (paan ? 0.7 : 0.7));
	// litter collects at the kerb and the walls: small bright scraps of plastic and paper
	float edge = max(kerb_band, wall_band * 0.8);
	// (P2-797, g5: the photo's forecourt and the Chowk carry white paper scraps out in the open, not only at the edges)
	if (kind == 9 || kind == 10) {
		edge = max(edge, 0.22);
	}
	// (P2-083 fix round: axis-aligned rectangles of pure red read as debug squares) a scrap is turned its own way,
	// crumpled at the edge and soft over a pixel or two, dusty, its colour faded in the sun
	vec2 lc = floor(xz / 0.31);
	float lit = step(1.0 - (0.015 + 0.05 * wear) * edge, h12(lc + 77.0)) * near;
	float la = h12(lc + 13.0) * 3.1416;
	vec2 lf = mat2(vec2(cos(la), sin(la)), vec2(-sin(la), cos(la))) * ((fract(xz / 0.31) - 0.5) * 0.31);
	vec2 lext = vec2(0.045, 0.025 + h12(lc) * 0.025) + (vn(xz * 61.0) - 0.5) * 0.012;
	float lfp = max(fwidth(xz.x), fwidth(xz.y));
	vec2 lq = abs(lf) - lext;
	float lsd = length(max(lq, 0.0)) + min(max(lq.x, lq.y), 0.0) - 0.006;
	lit *= 1.0 - smoothstep(-lfp - 0.003, lfp + 0.003, lsd);
	lit *= 1.0 - smoothstep(0.03, 0.08, lfp);
	float lh = h12(lc + 5.0);
	vec3 lcol = lh < 0.35 ? lin(vec3(0.7, 0.68, 0.63)) : (lh < 0.5 ? lin(vec3(0.5, 0.3, 0.27)) : (lh < 0.7 ? lin(vec3(0.32, 0.4, 0.5)) : lin(vec3(0.5, 0.44, 0.31))));
	lcol = mix(lcol, col * 1.4, 0.3);
	col = mix(col, lcol, lit * 0.85);
	// the ground seen along the eye from 6 to 40 m (P2-298: there the grain, joints and spots have blurred into their
	// mean along the grazing view, and the audit read the Chowk by the Lal Mandir, its court and the Lal Qila ground as
	// one tone, 0.007 to 0.0098 against 0.011): dust, damp and wear in soft patches a third of a metre to a metre across,
	// the scale that still reads there; gone up close (where the grain carries it) and far off
	float mband = smoothstep(5.0, 12.0, dist) * (1.0 - smoothstep(40.0, 90.0, dist));
	col *= 1.0 + ((fb(xz * 1.1 + 71.0) - 0.5) * 0.4 + (fb(xz * 2.3 + 37.0) - 0.5) * 0.24) * mband;
	// tooth (P2-083: the audit measured slabs and worn concrete as one flat tone up close): every ground surface has
	// grit a centimetre and a few centimetres across; the noise is mip mapped, so it fades to its mean with distance
	// (`lib_layers` 0 leaves the grit and the depth out: the cost A/B, scenario city_ground_depth_cost)
	float tooth = 0.5;
	float grit = 0.5;
	if (lib_layers > 0.5) {
		tooth = vn(xz * 19.0);
		grit = fb(xz * 37.0 + 11.0);
		col *= 1.0 + (tooth - 0.5) * 0.18 + (grit - 0.5) * 0.5;
		// worn concrete and broken paving of the old city (and the default verge) up close: exposed aggregate and pits a
		// few millimetres to a centimetre across, the detail the polka-dot tufts used to carry (P2-083 fix round; the
		// noise is mipped, so it fades to its mean by 20 m)
		if (kind == 3 || kind == 0) {
			float agg = vn(xz * 53.0 + 7.0) - 0.5;
			float pit = fb(xz * 29.0 + 3.0) - 0.5;
			// (P2-275: the open apron by the Lal Mandir read 0.0094 against 0.011: a fifth stronger)
			col *= 1.0 + (agg * 0.36 + pit * 0.26) * (1.0 - smoothstep(4.0, 20.0, dist)) * (1.0 - grass_mask);
		} else if (kind == 9 || kind == 10) {
			// sandstone up close (P2-159: the audit read the slabs as one tone at 2 m): the stone's sand grain, darker iron
			// specks and shallow weathering pits a few millimetres across, and the slab's own bedding streaks along its length
			float sand = vn(xz * 61.0 + 5.0) - 0.5;
			float speck = smoothstep(0.62, 0.72, fb(xz * 47.0 + 13.0));
			float bed = fb(vec2(xz.x * 0.9, xz.y * 7.0) + 21.0) - 0.5;
			float k = 1.0 - smoothstep(4.0, 22.0, dist);
#ifdef SURF_SETS
			k *= 1.0 - 0.8 * ss_f;
#endif
			// (P2-275: two open spots of the Chowk still read 0.008 to 0.009 near detail against 0.011: the grain and the
			// bedding about 1.6 times as strong)
			col *= 1.0 + (sand * 0.46 + bed * 0.25) * k;
			col *= 1.0 - speck * 0.22 * k;
		}
	}
	// the look's exposure: plain light colours read near white unless they sit at about half (stylised.gd FLAT_GAIN)
	ALBEDO = col * 0.55;
	ROUGHNESS = clamp(rough + jm * 0.05, 0.0, 1.0);
	SPECULAR = 0.3;
	// depth (P2-083, the material library's depth layer): joints sit a few millimetres down and the surface has grit,
	// as a bumped normal within 45 m
	float relief = -jm * 0.005 + ((tooth - 0.5) * 0.003 + (grit - 0.5) * 0.0012) * near;
	NORMAL = lib_bump(NORMAL, VERTEX, relief * (1.0 - smoothstep(18.0, 45.0, dist)));
#ifdef SURF_SETS
	if (ss_f > 0.0) {
		// the scan's relief in the ground's own frame (x east, the image's up north), fading out by 45 m; less under
		// grass, spots and litter
		float sk = ss_f * (1.0 - grass_mask) * (1.0 - lit);
		vec3 nw = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz);
		NORMAL = normalize((VIEW_MATRIX * vec4(ss_perturb_ground(nw, ss_nts, sk), 0.0)).xyz);
		AO = mix(1.0, ss_orm.r, sk);
	}
#endif
}

// The ground between the kerb and the buildings (P2-038): what it is really made of in each pilot area, instead of
// one flat sand colour. Drawn on the tiles' open ground (materials ground, forecourt, pad, walkway; ground_roads.gd).
// One RGBA image over the whole tile set (plots_cover.bin of the tile folder, tools/plots/build.mjs) says per 2 m pixel:
// R the cover of the area (codes in harness/data/plot_edges.json "covers"), G the distance to the road edge, B the
// distance to the buildings, A the signed distance to a car park. From those the shader paints stone flags (Connaught
// Place), grey and red pavers (Janpath, the CP outer ring), worn concrete and broken pavers with paan stains and
// litter (the old city), a paved strip and dusty compound lawns (offices), pink stone walks with cream bands (India
// Gate), worn grass and sandstone (the Red Fort), dug earth (sites), slab concrete (pumps), and the default: a tiled
// footpath strip, then dusty earth with dry grass. Car parks are faded asphalt with oil stains that fray into the
// paving. Everything gathers dirt in bands at the kerb and at the walls (OWNER_EYE.md: nothing crisp or clean).
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D cover_code : filter_nearest, repeat_disable;
uniform sampler2D cover_field : filter_linear, repeat_disable;
// x0, z0 of the image's corner, its width and height in metres
uniform vec4 cover_rect = vec4(0.0, 0.0, 1.0, 1.0);
uniform sampler2DArray tiles : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D noise_tex : filter_linear_mipmap, repeat_enable;
uniform float wear_by_code[16];
// 0 open ground, 1 a landmark forecourt or pad (paved, never lawn), 2 a footway (pavers)
uniform int surface = 0;
uniform bool has_cover = true;
uniform float lib_layers = 1.0;

const int L_CONCRETE = 2;
const int L_ASPHALT = 3;
const int L_PAVER = 4;

#include "res://render/materials/material_lib.gdshaderinc"

varying vec3 wpos;

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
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

vec4 layer(vec2 uv, float tile, int l) {
	return texture(tiles, vec3(uv / tile, float(l)));
}

// a grid of flags w x h metres in running bond: x the joint mask (1 on a joint), y a draw per flag
vec2 flags(vec2 p, vec2 size, float joint) {
	vec2 q = p / size;
	q.x += step(1.0, mod(floor(q.y), 2.0)) * 0.5;
	vec2 f = fract(q);
	vec2 cell = floor(q);
	vec2 d = min(f, 1.0 - f) * size;
	float j = 1.0 - smoothstep(joint * 0.5, joint, min(d.x, d.y));
	return vec2(j, h12(cell + 17.0));
}

// stone or concrete flags: base colour, per-flag tone, joints, the texture grain
vec3 flagged(vec2 p, vec2 size, vec3 a, vec3 b, vec3 jcol, float grain_tile, out float jm) {
	vec2 fl = flags(p, size, 0.012);
	jm = fl.x;
	vec3 c = mix(a, b, fl.y);
	vec4 t = layer(p, grain_tile, L_CONCRETE);
	c *= 0.82 + t.r * 0.36;
	return mix(c, jcol, fl.x * 0.8);
}

// small interlocking pavers in running bond (0.22 x 0.11 m): x the joint mask, y a draw per stone
vec2 pavers(vec2 p) {
	vec2 size = vec2(0.22, 0.11);
	vec2 q = p / size;
	q.x += step(1.0, mod(floor(q.y), 2.0)) * 0.5;
	vec2 f = fract(q);
	vec2 d = min(f, 1.0 - f) * size;
	float j = 1.0 - smoothstep(0.004, 0.009, min(d.x, d.y));
	return vec2(j, h12(floor(q) + 3.0));
}

// grey concrete pavers, or red and pink ones (`red` 0..1), each stone a little different, dark joints, fading to one
// even tone far away (the joints alias into noise otherwise)
vec3 paver_col(vec2 p, float red, float near, out float jm) {
	vec2 pv = pavers(p);
	jm = pv.x * near;
	vec3 grey = mix(lin(vec3(0.6, 0.59, 0.56)), lin(vec3(0.5, 0.49, 0.47)), pv.y);
	vec3 rd = mix(lin(vec3(0.6, 0.45, 0.4)), lin(vec3(0.52, 0.37, 0.33)), pv.y);
	vec3 c = mix(grey, rd, red);
	vec3 even = mix(lin(vec3(0.55, 0.54, 0.51)), lin(vec3(0.56, 0.41, 0.36)), red);
	c = mix(even, c, near);
	return mix(c, c * 0.55, jm * 0.8);
}

void fragment() {
	vec2 xz = wpos.xz;
	float dist = length(VERTEX);
	float near = 1.0 - smoothstep(60.0, 160.0, dist);
	int code = 0;
	float road_d = 25.5;
	float build_d = 25.5;
	float lot_sd = 12.7;
	if (has_cover) {
		vec2 uvm = (xz - cover_rect.xy) / cover_rect.zw;
		// the area's cover read a metre or two off, so the borders between covers are ragged, never pixel stairs
		vec2 jit = vec2(vn(xz * 0.37), vn(xz * 0.37 + 19.0)) - 0.5;
		code = int(texture(cover_code, uvm + jit * 3.0 / cover_rect.zw).r * 255.0 + 0.5);
		vec4 f = texture(cover_field, uvm);
		road_d = f.g * 25.5;
		build_d = f.b * 25.5;
		lot_sd = (f.a * 255.0 - 128.0) * 0.1;
	}
	float wear = has_cover ? wear_by_code[clamp(code, 0, 15)] : 0.5;
	float big = fb(xz * 0.06);
	float mid = fb(xz * 0.45 + 7.0);
	float n1 = vn(xz * 2.1);
	float jm = 0.0;
	float rough = 0.9;
	vec3 col;
	// the cover drawn here (a forecourt or a footway is paved whatever the area's cover)
	int kind = code;
	if (surface == 2) {
		kind = 2;
	} else if (surface == 1 && (kind == 4 || kind == 0)) {
		kind = 2;
	}
	vec3 earth = lin(vec3(0.56, 0.49, 0.39)) * (0.8 + big * 0.35 + (mid - 0.5) * 0.25);
	vec3 dry_grass = lin(vec3(0.47, 0.47, 0.3)) * (0.75 + mid * 0.45);
	vec3 concrete_tiles = flagged(xz, vec2(0.6, 0.6), lin(vec3(0.62, 0.61, 0.58)), lin(vec3(0.55, 0.54, 0.52)), lin(vec3(0.42, 0.41, 0.39)), 2.4, jm);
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
		col = paver_col(xz, band, near, jm);
		col *= 0.88 + mid * 0.24;
		if (surface != 2) {
			float jf = 0.0;
			vec3 fl = flagged(xz, vec2(1.2, 0.6), lin(vec3(0.66, 0.65, 0.62)), lin(vec3(0.58, 0.57, 0.55)), lin(vec3(0.74, 0.72, 0.68)), 3.0, jf);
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
		vec3 pv = paver_col(xz, 0.25, near, jp) * lin(vec3(1.0, 0.97, 0.92));
		// stones missing here and there
		pv = mix(pv, earth * 0.85, step(0.8, h12(floor(xz / vec2(0.22, 0.11)) + 7.0)) * near);
		col = mix(col, pv, broken);
		jm = jp * broken;
		float worn = smoothstep(0.58, 0.7, fb(xz * 0.13 + 11.0));
		col = mix(col, earth * 0.9, worn);
		// patches of newer concrete poured over the old
		float patch = step(0.88, h12(floor(xz / 2.7) + 3.0)) * (1.0 - worn);
		col = mix(col, lin(vec3(0.66, 0.65, 0.62)), patch * 0.7);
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
		col = flagged(xz, vec2(0.9, 0.6), lin(vec3(0.66, 0.47, 0.42)), lin(vec3(0.6, 0.42, 0.38)), lin(vec3(0.5, 0.36, 0.32)), 3.0, jm);
		vec2 bq = abs(fract(xz / 6.0) - 0.5) * 6.0;
		float band = 1.0 - smoothstep(0.24, 0.27, min(bq.x, bq.y));
		col = mix(col, lin(vec3(0.82, 0.77, 0.66)) * (0.85 + mid * 0.25), band);
	} else if (kind == 6) {
		// the Red Fort: sandstone flags near the walls, a grey stone strip at the road, worn grass and earth between
		float stone = 1.0 - smoothstep(5.0, 6.0, build_d + (n1 - 0.5));
		float strip = 1.0 - smoothstep(2.6, 3.0, road_d + (n1 - 0.5) * 0.3);
		vec3 red = flagged(xz, vec2(0.9, 0.6), lin(vec3(0.62, 0.36, 0.28)), lin(vec3(0.55, 0.32, 0.25)), lin(vec3(0.45, 0.27, 0.22)), 3.0, jm);
		float bare = smoothstep(0.45, 0.62, fb(xz * 0.15 + 9.0));
		vec3 ground = mix(mix(lin(vec3(0.36, 0.42, 0.22)) * (0.7 + mid * 0.5), dry_grass, 0.5), earth, bare);
		grass_mask = (1.0 - max(stone, strip)) * (1.0 - bare);
		col = mix(mix(ground, concrete_tiles, strip), red, stone);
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
	} else if (kind == 8) {
		// a pump forecourt: cast concrete slabs with dark oil stains
		col = flagged(xz, vec2(4.0, 4.0), lin(vec3(0.6, 0.59, 0.56)), lin(vec3(0.55, 0.54, 0.52)), lin(vec3(0.3, 0.3, 0.29)), 2.4, jm);
		float oil = smoothstep(0.62, 0.7, fb(xz * 0.5 + 21.0));
		col *= 1.0 - oil * 0.55;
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
	// dirt in bands: at the kerb (a dusty grey-brown line, thicker in places), at the foot of the walls
	float kerb_band = 1.0 - smoothstep(0.25, 0.9 + mid * 0.8, road_d + (n1 - 0.5) * 0.35);
	float wall_band = 1.0 - smoothstep(0.1, 0.55 + mid * 0.5, build_d);
	vec3 dust = lin(vec3(0.5, 0.45, 0.38));
	col = mix(col, col * 0.62 + dust * 0.2, kerb_band * (0.55 + wear * 0.45));
	col = mix(col, col * 0.7, wall_band * 0.6);
	// weeds and moss (P2-037; P2-104 toned down: the boosted lime clumps up to half a metre read as paint blobs in every
	// street shot): small ragged tufts of dull olive and dry khaki in the joints of old paving, along the kerb line and at
	// the foot of the walls, more where the ground is worn, never lighter than the ground they grow from; a few low clumps
	// a hand or two across where the zone is strongest; a faint grey-green damp in the wall band; near only
	float weed_zone = max(kerb_band * 0.8, wall_band) * (0.4 + wear) + jm * 0.6 * wear;
	vec2 wc = floor(xz / 0.15);
	vec2 wf = fract(xz / 0.15) - 0.5 + (vec2(h12(wc + 1.0), h12(wc + 3.0)) - 0.5) * 0.3;
	float weed = step(1.0 - clamp(weed_zone * 0.22, 0.0, 0.3), h12(wc + 31.0)) * near * (1.0 - lot);
	weed *= 1.0 - smoothstep(0.1, 0.34, length(wf) + (vn(xz * 31.0) - 0.5) * 0.22);
	vec2 wc2 = floor(xz / 0.5);
	vec2 wf2 = fract(xz / 0.5) - 0.5 + (vec2(h12(wc2 + 5.0), h12(wc2 + 6.0)) - 0.5) * 0.35;
	float clump = step(1.0 - clamp((weed_zone - 0.3) * 0.2, 0.0, 0.16), h12(wc2 + 61.0)) * (1.0 - lot);
	clump *= 1.0 - smoothstep(0.07 + 0.06 * h12(wc2 + 9.0), 0.23, length(wf2) + (vn(xz * 9.0) - 0.5) * 0.16);
	weed = max(weed, clump * (1.0 - smoothstep(50.0, 110.0, dist)));
	vec3 weed_col = mix(lin(vec3(0.3, 0.36, 0.17)), lin(vec3(0.42, 0.4, 0.22)), h12(wc + 8.0)) * (0.75 + 0.3 * vn(xz * 19.0));
	weed_col *= min(1.0, luma(col) / max(luma(weed_col), 1e-3));
	// blades: lit tips and dark gaps a few centimetres across, so a tuft reads as a plant and not a stain (close only)
	weed_col *= 1.0 + (vn(xz * 55.0) - 0.5) * 0.9 * (1.0 - smoothstep(4.0, 14.0, dist));
	col = mix(col, weed_col, weed * 0.8);
	col = mix(col, col * lin(vec3(0.84, 0.88, 0.78)), wall_band * (0.3 + wear) * 0.45 * smoothstep(0.35, 0.65, vn(xz * 0.8 + 5.0)));
	// wear: big dusty and dark stains, chewing gum and paan spots, scraps of litter; heavier in the old city
	float stain = smoothstep(0.6, 0.75, fb(xz * 0.33 + 13.0));
	// on asphalt (the CP band, car parks) the big dark stains read as shadows: kept faint there
	float paved_dark = (kind == 1 ? 1.0 : 0.0) + (kind == 7 ? 0.0 : lot);
	col *= 1.0 - stain * (0.18 + wear * 0.22) * (1.0 - 0.75 * clamp(paved_dark, 0.0, 1.0));
	col = mix(col, col * lin(vec3(1.05, 1.0, 0.9)) + dust * 0.08, smoothstep(0.35, 0.75, big) * wear * 0.6);
	vec2 sc = floor(xz / 0.23);
	float spot = step(1.0 - 0.012 * (0.5 + wear), h12(sc + 9.0)) * near * (1.0 - grass_mask);
	vec2 sf = fract(xz / 0.23) - 0.5;
	spot *= 1.0 - smoothstep(0.12, 0.3, length(sf));
	vec3 spot_col = h12(sc + 4.0) < 0.5 ? lin(vec3(0.2, 0.19, 0.18)) : lin(vec3(0.42, 0.12, 0.08));
	if (kind != 3 && kind != 0) {
		spot_col = lin(vec3(0.24, 0.23, 0.22));
	}
	col = mix(col, spot_col, spot * 0.75);
	// litter collects at the kerb and the walls: small bright scraps of plastic and paper
	float edge = max(kerb_band, wall_band * 0.8);
	vec2 lc = floor(xz / 0.31);
	float lit = step(1.0 - (0.015 + 0.05 * wear) * edge, h12(lc + 77.0)) * near;
	vec2 lf = fract(xz / 0.31) - 0.5;
	lit *= step(abs(lf.x), 0.18) * step(abs(lf.y), 0.11 + h12(lc) * 0.1);
	float lh = h12(lc + 5.0);
	vec3 lcol = lh < 0.3 ? lin(vec3(0.85, 0.84, 0.8)) : (lh < 0.5 ? lin(vec3(0.72, 0.2, 0.15)) : (lh < 0.7 ? lin(vec3(0.2, 0.38, 0.6)) : lin(vec3(0.55, 0.48, 0.3))));
	col = mix(col, lcol, lit);
	// tooth (P2-083: the audit measured slabs and worn concrete as one flat tone up close): every ground surface has
	// grit a centimetre and a few centimetres across; the noise is mip mapped, so it fades to its mean with distance
	// (`lib_layers` 0 leaves the grit and the depth out: the cost A/B, scenario city_ground_depth_cost)
	float tooth = 0.5;
	float grit = 0.5;
	if (lib_layers > 0.5) {
		tooth = vn(xz * 19.0);
		grit = fb(xz * 37.0 + 11.0);
		col *= 1.0 + (tooth - 0.5) * 0.18 + (grit - 0.5) * 0.5;
	}
	// the look's exposure: plain light colours read near white unless they sit at about half (stylised.gd FLAT_GAIN)
	ALBEDO = col * 0.55;
	ROUGHNESS = clamp(rough + jm * 0.05, 0.0, 1.0);
	SPECULAR = 0.3;
	// depth (P2-083, the material library's depth layer): joints sit a few millimetres down and the surface has grit,
	// as a bumped normal within 45 m
	float relief = -jm * 0.005 + ((tooth - 0.5) * 0.003 + (grit - 0.5) * 0.0012) * near;
	NORMAL = lib_bump(NORMAL, VERTEX, relief * (1.0 - smoothstep(18.0, 45.0, dist)));
}

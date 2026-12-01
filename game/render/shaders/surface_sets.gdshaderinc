// The scanned surface sets on walls (P2-744, content pilot behind --surfaces=sets; game/render/materials/surface_sets.gd
// loads them). Three arrays, one layer per wall set (surface_sets.gd WALL_IDS): albedo (sRGB), normal (OpenGL, +Y up the
// image, two channels: z is rebuilt) and the packed occlusion, roughness and metal map (linear), each a 2 m tile. Read by
// the area kit's sets variants (kit_sets_b, kit_shell_sets_b: SURF_SETS) and the library surface (lib_surface). Until the
// arrays are bound sets_on is 0 and nothing here is read.
uniform sampler2DArray set_albedo : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2DArray set_normal : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2DArray set_orm : hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;
uniform float sets_on = 0.0;
// (P2-760) per set: its mean albedo (linear, the 1 px mip: surface_sets.gd reads it at load, so no pixel fetches it), its
// normal map's mean slope (the scan's tilt over the tile) and its tone gain (1, or the gain to its palette tone)
// (P2-745) layers 6 to 8 are the ground sets (surface_sets.gd GROUND_IDS: worn asphalt, the footway's interlocking
// pavers, red sandstone paving), read by the road and ground shaders' sets variants
uniform vec3 set_mean[9];
uniform vec2 set_tilt[9];
uniform vec3 set_gain[9];
// metres a tile of the first draw and of the second (mirrored along the wall, so rain runs stay vertical): two draws
// blended by a slow noise, each set off per building, so no 2 m repeat lines up at 15 or 60 m
const float SS_TILE_A = 2.0;
const float SS_TILE_B = 2.74;
// the slope gain of each set's normal map (layers of surface_sets.gd WALL_IDS: painted plaster, peeling plaster, lime wash,
// old brick, cement render, sandstone ashlar; then the ground sets): the plaster scans are near flat (a slope spread of 0.03 to 0.05 against
// 0.26 for the brick), so their trowel marks, pits and chips are lifted to read under a low sun
// (P2-745) the asphalt scan's aggregate is shallow (it read flat beside the old bump at 1 m): lifted 2.4 times
const float SS_GAIN[9] = float[](3.0, 1.3, 2.6, 1.3, 1.5, 1.2, 2.4, 1.3, 1.2);

// a set's albedo, tangent normal and packed map at the planar metres `q` (v down the wall) with its screen gradients;
// `pick` 0..1 blends the second draw in, `seed` sets the draws off; the normal and packed map only with `full`
// (P2-760) the mip a read takes from its tile gradients with at most a 2:1 footprint (no anisotropic taps): every set
// read is a textureLod at this mip, a full rate fetch (anisotropic textureGrad reads were the dearest part of the sets at
// street eye, where the walls run away at a grazing angle)
float ss_lod(vec2 dx, vec2 dy) {
	float a = dot(dx, dx);
	float b = dot(dy, dy);
	float mj = max(a, b);
	float mn = min(a, b);
	return 0.5 * log2(max(max(mj * 0.25, mn) * 1048576.0, 1e-8));
}

void ss_read(int l, vec2 q, vec2 qdx, vec2 qdy, float pick, float seed, bool full, inout vec3 alb, inout vec3 nts, inout vec3 orm) {
	float L = float(l);
	// (P2-761, lean: the variant's own cost was its register load, not its reads) the draw that holds the pixel is read
	// once for its albedo, normal and packed map; the other draw's albedo only where the two blend
	bool hb = pick >= 0.5;
	vec2 a = q / SS_TILE_A + vec2(seed * 5.0, seed * 2.3);
	vec2 b = vec2(-q.x, q.y) / SS_TILE_B + vec2(0.31 + seed * 3.0, 0.57 + seed * 1.7);
	// (the two tiles' gradients differ only by their scale, the mirror does not change a footprint)
	float l0 = ss_lod(qdx, qdy);
	vec3 h = vec3(hb ? b : a, L);
	float lh = l0 - log2(hb ? SS_TILE_B : SS_TILE_A);
	alb = textureLod(set_albedo, h, lh).rgb;
	float po = hb ? 1.0 - pick : pick;
	if (po > 0.001) {
		alb = mix(alb, textureLod(set_albedo, vec3(hb ? a : b, L), l0 - log2(hb ? SS_TILE_A : SS_TILE_B)).rgb, po);
	}
	if (full) {
		vec2 nh = textureLod(set_normal, h, lh).rg * 2.0 - 1.0;
		// (the mirrored draw's x slope turns; less the map's mean slope, a scan's tilt over its whole tile, then the
		// set's gain; capped short of grazing)
		vec2 nm = set_tilt[clamp(l, 0, 8)];
		vec2 n2 = (hb ? vec2(-nh.x, nh.y) - vec2(-nm.x, nm.y) : nh - nm) * SS_GAIN[clamp(l, 0, 8)];
		float nl = length(n2);
		n2 *= nl > 0.85 ? 0.85 / nl : 1.0;
		nts = vec3(n2, sqrt(max(1.0 - dot(n2, n2), 0.0)));
		orm = textureLod(set_orm, h, lh).rgb;
	}
}

// the mean albedo of a set (its last mip, surface_sets.gd set_mean)
vec3 ss_mean(int l) {
	return max(set_mean[clamp(l, 0, 8)], vec3(0.02));
}

// the world normal `n` tilted by a tangent normal `nts` read at planar metres whose screen gradients are qdx, qdy, with
// the position's gradients pdx, pdy (a cotangent frame, Schueler 2013: works on any planar frame, mirrored or not);
// `k` scales the slopes (0: none). The image's up (+Y) is toward smaller v.
vec3 ss_perturb(vec3 n, vec3 pdx, vec3 pdy, vec2 qdx, vec2 qdy, vec3 nts, float k) {
	vec3 dp2perp = cross(pdy, n);
	vec3 dp1perp = cross(n, pdx);
	vec3 t = dp2perp * qdx.x + dp1perp * qdy.x;
	vec3 b = dp2perp * qdx.y + dp1perp * qdy.y;
	float im = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-24));
	vec3 p = normalize(t * im * nts.x * k - b * im * nts.y * k + n * nts.z);
	return dot(p, p) > 0.5 ? p : n;
}

// (P2-761) the same tilt on a kit wall, whose planar frame is known: `t` the world direction of the planar u (along
// the wall), the image's up is world up (v runs down the wall); no screen derivatives
vec3 ss_perturb_wall(vec3 n, vec3 t, vec3 nts, float k) {
	vec3 up = normalize(vec3(0.0, 1.0, 0.0) - n * n.y + vec3(1e-5));
	return normalize(t * (nts.x * k) + up * (nts.y * k) + n * nts.z);
}

// (P2-745) the same tilt on the ground, whose planar frame is the world's (q = x, z: u east, the image's up north, -Z);
// no screen derivatives
vec3 ss_perturb_ground(vec3 n, vec3 nts, float k) {
	return normalize(vec3(nts.x * k, 0.0, -nts.y * k) + n * nts.z);
}

// a plastered wall's coat from a set over the wall colour `base`: the set's light and a share of its colour (old paint,
// patches) as a ratio to its mean, so the bay keeps the signed palette colour and the scan gives the detail
vec3 ss_coat(vec3 base, vec3 alb, int l, float own) {
	vec3 r = alb / ss_mean(l);
	float lr = dot(r, vec3(0.2126, 0.7152, 0.0722));
	return base * clamp(mix(vec3(lr), r, own), vec3(0.3), vec3(1.8));
}

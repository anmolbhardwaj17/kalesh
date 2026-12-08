// The far rings of the city (P2-012, game/world/systems/far_ring.gd): block shells per tile out to `edge_m` and the
// skyline per 1 km cell past it, both baked height fields (tools/bake/lod/farlod.ts) with the colour of each block or
// ground kind in CUSTOM0 (RGBA8, sRGB). Lit by the sun and drawn through the engine's own fog like the near city, so
// the far city takes the same warm haze (FIDELITY_BAR row 10).
// The hand-over at `edge_m` (metres from the camera over the ground) is a screen door cross-fade over `band_m`: the
// shells keep a fragment where the noise is under the weight, the skyline where it is over, with the same noise, so
// the two never draw the same pixel and never leave one empty. `vis` (per shell tile) fades a shell out under a full
// tile that has come live, by the same door.
shader_type spatial;
render_mode cull_back, diffuse_burley, specular_disabled;

// the walls carry windows as the near shells' facade UV does (bays of 3 m, floors of 3.2 m): a little darker by day,
// a share of them lit at night (kit_night, the share rising with the night as lit_window in surface_b.gdshaderinc);
// where a window is under about a pixel the pattern turns into its mean, so the far city never shimmers
global uniform float kit_night;
uniform bool sky = false;
// (P2-1020) the backdrop band's impostor cards (tools/bake/lod/bandblocks.ts cardMesh): every corner of a card stands on
// its upright line and carries its signed half width (the bake's NORMAL.x, moved to UV.x by far_ring.gd read_kfl1: the
// engine stores normals as unit vectors, which made every card 2 m wide, P2-1021 round 2); the card turns to the
// camera about that line
uniform bool card = false;
uniform float edge_m = 850.0;
uniform float band_m = 80.0;
// the far city's colours at about the share the near city's textured surfaces read at (the landmark skyline's gain)
uniform float gain = 0.78;
instance uniform float vis = 1.0;
uniform float bay_m = 3.0;
uniform float floor_m = 3.2;
uniform float window_dark = 0.3;
uniform float window_glow = 0.55;
uniform vec3 window_light : source_color = vec3(1.0, 0.74, 0.46);

// (P2-471) the bare ground (the bake's KIND_BARE colour, tools/bake/lod/farlod.ts KIND_RGB) takes the mean colour of
// its ground class, as the near ground shader builds it (ground_class.gdshaderinc), outside the pilot's cover image
#include "res://world/plots/ground_class.gdshaderinc"
// (P2-688) the far haze distance past the near city (shared with the landmark skyline)
#include "res://world/lod/far_haze.gdshaderinc"
// the near ground's albedo is its colour times the look's 0.55 (ground_cover.gdshader); its wear, stains and shade
// darken it a little more on average: this is that mean share (measured, P2-471)
uniform float gc_gain = 0.55;

varying vec3 tint;
varying vec3 wpos;
varying vec3 wnrm;
varying float bare;
// (P2-1021) CUSTOM0's alpha (tools/bake/lod/rim.ts): 1 a wall with windows (every mesh before the rim), 0 a plain face
// (a chimney, the ridge, the river), a half a floodlit mark (a warm wash at night, no windows)
varying float glaze;
// (P2-1037) a skyline mark (glaze a half) hazes as if it stood nearer: past mark_haze_m only mark_haze_k of its
// distance counts for the engine's fog, so a 34 m temple at 3.7 km fades into the haze without vanishing in it (the
// look's fog is whole by about 3.5 km). The mark is drawn where it stands (POSITION); only the fog's VERTEX moves.
uniform float mark_haze_m = 800.0;
uniform float mark_haze_k = 0.12;
// (P2-1037) a mark's night flood: near white metal halide (the Lotus Temple's white marble lit white, not amber)
uniform vec3 flood_light : source_color = vec3(1.0, 0.94, 0.85);
// (P2-1033) the backdrop band's ground (the skirt material only, far_ring.gd): CUSTOM0's alpha is the feather from the
// map's edge (tools/bake/lod/band.ts FEATHER_M: 0 at the edge, 1 past it), over which the ground goes from the map's
// own ground tone (edge_albedo) to the band's class; the class colours (ring.ts CLASS_RGB) get their parcels: fields in strips of the 150 m
// murabba grid with bunds (green), a roof mosaic of plots and lanes (built). The parcels fade to their class's mean
// where a pixel spans several metres, as the windows do, so the far ground never shimmers. Tree rows, village houses
// and road ribbons carry alpha 1 and other colours: no feather, no parcels, no windows.
uniform bool ground_band = false;
// the map's ground tone at its edge as the eye reads it (linear albedo; measured against the frame ground at 15:00 on
// the six edge views: the ground class grid past the map holds no edge class, so a fixed tone, P2-1033)
uniform vec3 edge_albedo = vec3(0.215, 0.196, 0.162);
varying float feather;
varying float bcls;

void vertex() {
	if (card) {
		vec3 up_line = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
		vec2 to = CAMERA_POSITION_WORLD.xz - up_line.xz;
		to /= max(length(to), 0.001);
		VERTEX += vec3(to.y, 0.0, -to.x) * UV.x;
		NORMAL = vec3(to.x, 0.0, to.y);
	}
	vec3 c = CUSTOM0.rgb;
	tint = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)) * gain;
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wnrm = (MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz;
	vec3 d = abs(c * 255.0 - vec3(152.0, 140.0, 112.0));
	bare = (gc_on && max(d.x, max(d.y, d.z)) < 0.5) ? 1.0 : 0.0;
	glaze = CUSTOM0.a;
	feather = 1.0;
	bcls = 0.0;
	if (ground_band) {
		feather = CUSTOM0.a;
		glaze = 0.0;
		vec3 k = c * 255.0;
		bcls = max(abs(k - vec3(120.0, 107.0, 86.0)).x, max(abs(k - vec3(120.0, 107.0, 86.0)).y, abs(k - vec3(120.0, 107.0, 86.0)).z)) < 0.5 ? 1.0 : bcls;
		bcls = max(abs(k - vec3(109.0, 107.0, 70.0)).x, max(abs(k - vec3(109.0, 107.0, 70.0)).y, abs(k - vec3(109.0, 107.0, 70.0)).z)) < 0.5 ? 2.0 : bcls;
	}
	// every vertex writes POSITION (a shader that writes it anywhere must write it always)
	POSITION = PROJECTION_MATRIX * (MODELVIEW_MATRIX * vec4(VERTEX, 1.0));
	// (P2-688) every far shape hazes by the far haze distance (far_haze.gdshaderinc), a mark by the nearer of that and
	// its own; past the knee the point is beyond the sun's shadow range (80 m), so only the fog reads the moved VERTEX
	vec3 to = wpos - CAMERA_POSITION_WORLD;
	float dd = max(length(to), 1.0);
	float df = far_haze_d(dd);
	if (glaze > 0.25 && glaze < 0.75) {
		df = min(df, dd < mark_haze_m ? dd : mark_haze_m + (dd - mark_haze_m) * mark_haze_k);
	}
	if (df < dd - 0.01) {
		VERTEX += inverse(mat3(MODEL_MATRIX)) * (to * (df / dd - 1.0));
	}
}

float hash12(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}

// interleaved gradient noise: an even screen door that the anti-aliasing resolves to a smooth blend
float ign(vec2 p) {
	return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

// (P2-1033) the band's fields: strips across each 150 m murabba square of the world grid (one way or the other by
// square), each strip its crop (young wheat, mustard, fallow, ploughed, berseem, stubble) round the class's mean, the
// bunds a little darker; `k` the parcels' share (0 far off: the mean)
vec3 band_fields(vec2 p, vec3 mean, float k) {
	vec2 m = floor(p / 150.0);
	vec2 l = p - m * 150.0;
	float across = step(0.5, hash12(m + 7.7));
	float s = mix(l.x, l.y, across);
	float sw = 18.0 + 24.0 * hash12(m + 1.3);
	float si = floor(s / sw);
	float h = hash12(m * 1.7 + vec2(si * 0.37, si * 1.13) + 11.0);
	vec3 crop = h < 0.3 ? vec3(0.8, 1.05, 0.85) : (h < 0.42 ? vec3(1.25, 1.2, 0.55) : (h < 0.62 ? vec3(1.15, 1.05, 1.1) : (h < 0.77 ? vec3(0.85, 0.72, 0.75) : (h < 0.87 ? vec3(0.62, 0.85, 0.6) : vec3(1.25, 1.12, 1.05)))));
	crop /= vec3(0.97, 1.0, 0.85);
	// winter haze: the crops a little greyer than their own colours (the band reads at 0.5 to 3 km)
	crop = mix(vec3(dot(crop, vec3(0.3, 0.55, 0.15))), crop, 0.6);
	float fs = fract(s / sw);
	float e = min(fs, 1.0 - fs) * sw;
	vec2 le = min(l, 150.0 - l);
	float bund = 1.0 - smoothstep(0.8, 2.2, min(e, min(le.x, le.y)));
	return mean * mix(vec3(1.0), crop * (1.0 - 0.25 * bund), k);
}

// (P2-1033) a built cell's roof mosaic: 60 m blocks with darker lanes, the plots in them 9 to 15 m, each roof its own
// cement, lime wash, brick, dark terrace or pale tank tone round the class's mean
vec3 band_roofs(vec2 p, vec3 mean, float k) {
	vec2 b = floor(p / 60.0);
	vec2 l = p - b * 60.0;
	vec2 le = min(l, 60.0 - l);
	float lane = 1.0 - smoothstep(1.5, 3.0, min(le.x, le.y));
	float pw = 9.0 + 6.0 * hash12(b + 3.3);
	vec2 pc = floor(l / pw);
	float h = hash12(b * 3.1 + pc * 0.71 + 5.0);
	vec3 roof = h < 0.3 ? vec3(1.0, 1.02, 1.08) : (h < 0.55 ? vec3(1.2, 1.12, 1.0) : (h < 0.72 ? vec3(1.08, 0.82, 0.72) : (h < 0.88 ? vec3(0.6, 0.6, 0.64) : vec3(1.35, 1.32, 1.3))));
	roof /= vec3(1.04, 0.98, 0.95);
	return mean * mix(vec3(1.0), roof * (1.0 - 0.4 * lane), k);
}

void fragment() {
	float d = length(wpos.xz - CAMERA_POSITION_WORLD.xz);
	float w = 1.0 - smoothstep(edge_m - band_m, edge_m, d);
	float n = ign(FRAGCOORD.xy);
	if (sky) {
		if (n < w) discard;
	} else if (n >= w * vis) {
		discard;
	}
	vec3 alb = tint;
	// (P2-1033) metres a pixel spans on the ground (outside any branch)
	// (the geometric mean of the two: a grazing view spans many metres along the eye and few across it)
	float pxm = sqrt(length(dFdx(wpos.xz)) * length(dFdy(wpos.xz)));
	if (ground_band) {
		float fe = smoothstep(0.0, 1.0, feather);
		vec3 base = alb;
		base = mix(edge_albedo, alb, fe);
		// the parcels grow in with the feather, on the blended tone
		float k = (1.0 - smoothstep(4.0, 14.0, pxm)) * fe;
		if (bcls > 1.5) {
			alb = band_fields(wpos.xz, base, k);
		} else if (bcls > 0.5) {
			alb = band_roofs(wpos.xz, base, k);
		} else {
			alb = base;
		}
	}
	if (bare > 0.5 && !gc_kept(wpos.xz)) {
		vec4 wa;
		vec4 wb;
		gc_weights(wpos.xz, wa, wb);
		alb = gc_mean(wa, wb) * gc_gain;
	}
	// derivatives outside any branch (the wall mask multiplies instead)
	float wall = (1.0 - step(0.5, abs(wnrm.y))) * step(0.75, glaze);
	vec2 along = normalize(vec2(-wnrm.z, wnrm.x) + vec2(1e-5));
	vec2 c = vec2(dot(wpos.xz, along) / bay_m, wpos.y / floor_m);
	vec2 f = fract(c);
	float px = max(fwidth(c.x), fwidth(c.y));
	float far = smoothstep(0.2, 0.5, px);
	float win = step(0.22, f.x) * step(f.x, 0.78) * step(0.3, f.y) * step(f.y, 0.82);
	// the window share of a wall (0.56 by 0.52 of a bay)
	float share = 0.29;
	alb *= 1.0 - window_dark * wall * mix(win, share, far);
	if (kit_night > 0.001) {
		// (P2-664, owner 2026-11-28 "every window the same yellow square, like wallpaper") as window_share and
		// night_source in surface_b.gdshaderinc: a share by the night, the block (30 m cells) and the floor (whole floors
		// dark or most lit), each lit window its own source (cool white LED and tube, neutral, warm bulb) and level
		float bl = hash12(floor(wpos.xz / 30.0) + 0.5);
		float fl = hash12(vec2(floor(c.y) * 1.73, bl * 31.0) + 2.9);
		float lit_share = (0.14 + 0.4 * kit_night) * mix(0.45, 1.45, bl) * mix(0.35, 1.55, fl);
		float wh = hash12(floor(c) * vec2(1.0, 7.31) + along * 17.0);
		float lit = step(wh, lit_share);
		float k = fract(wh * 7.31 + 0.37);
		vec3 src = k < 0.3 ? vec3(0.66, 0.78, 0.9) : (k < 0.55 ? vec3(1.0, 0.86, 0.66) : window_light);
		src *= 0.45 + 0.55 * fract(wh * 13.7);
		// (the mean of the mix, where a window is under a pixel)
		vec3 mean_src = vec3(0.82, 0.74, 0.62) * 0.72;
		EMISSION = window_glow * kit_night * wall * mix(src * win * lit, mean_src * share * lit_share, far);
		// (P2-1021) a floodlit mark: a warm wash at night
		EMISSION += alb * flood_light * 1.4 * kit_night * (step(0.25, glaze) - step(0.75, glaze));
	}
	// (P2-664) a far roof greys and dims at night like the near shells' tops: it sees only the dark sky
	float up = step(0.7, normalize(wnrm).y);
	alb = mix(alb, mix(alb, vec3(dot(alb, vec3(0.2126, 0.7152, 0.0722))), 0.45 * kit_night) * (1.0 - 0.5 * kit_night), up);
	ALBEDO = alb;
	ROUGHNESS = 0.95;
	SPECULAR = 0.2;
}

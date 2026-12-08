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
	// every vertex writes POSITION (a shader that writes it anywhere must write it always)
	POSITION = PROJECTION_MATRIX * (MODELVIEW_MATRIX * vec4(VERTEX, 1.0));
	if (glaze > 0.25 && glaze < 0.75) {
		vec3 to = wpos - CAMERA_POSITION_WORLD;
		float d = max(length(to), 1.0);
		float df = d < mark_haze_m ? d : mark_haze_m + (d - mark_haze_m) * mark_haze_k;
		VERTEX += inverse(mat3(MODEL_MATRIX)) * (to * (df / d - 1.0));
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

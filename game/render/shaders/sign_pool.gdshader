// The light a lit sign board throws around it at night (P2-048, WORLD_LOGIC.md "a shop sign glows on the pavement
// under it"): flat quads drawn additive, nothing by day (kit_night is the project global the look sets). Two kinds, told
// apart by the quad's normal: a pool on the ground in front of the shop (strongest at the wall, fading out and to the
// sides) and a soft round spill on the wall round the board (lighting the wall, the awning and the unlit boards near it).
// Light lands only on what lies at the quad's plane or a little in front of it: the depth buffer gives the surface
// behind each pixel, and a surface below the ground quad (the road past the kerb) or far in front of either (a person,
// a car) gets none, so the pool never spills onto the road. A vertical sign lights its spill only when its cell is one
// of the lit (even) cells, the same hash the kit shader uses (surface_b.gdshaderinc). UV: 0..1 across both quads.
shader_type spatial;
render_mode blend_add, depth_draw_never, depth_test_disabled, cull_disabled, unshaded, shadows_disabled, fog_disabled;

global uniform float kit_night;
global uniform float kit_shut;
uniform vec3 tint = vec3(1.0, 0.78, 0.5);
uniform float gain = 0.7;
uniform float wall_gain = 0.45;
/// (P2-435) how far below the ground quad a surface still takes the pool (m): a sign's pool stops at the kerb (the road
/// below gets none); an open shop's mouth pool reaches down off its plinth onto the walk or the earth in front
uniform float drop = 0.11;
/// (P2-435) 1 for an open shop's mouth pool (kit_pieces.gd mouth_pool): the light is placed by the surface behind each
/// pixel in the module's frame, lit inside pool_box [half width, z0, z1, ground y] (the quad lies low and wide under it,
/// so a walk well under the shop's plinth, seen from above, still lies behind the quad), not by the quad's own UV
uniform int project = 0;
uniform vec4 pool_box = vec4(1.35, 0.45, 2.4, 0.03);
/// 0 drops the mouth pool (its quad collapses in vertex(): no cost), the tube halos stay (module_library.gd shop_pool)
uniform int pool_on = 1;
/// 1 for a vertical sign's spill: lit only when the bay's vertical cell is a glow box
uniform int vertical_cells = 0;
uniform sampler2D depth_tex : hint_depth_texture, filter_nearest, repeat_disable;

varying float lit;
varying vec3 wn;
// a halo quad (P2-095, a door's bulkhead lamp: kit_pieces.gd door_light), painted black; pools and spills are white
varying float halo;
// (P2-103) a tube light's glow (kit_pieces.gd tube_glow): a halo quad painted green, a strip along its v
varying float tubeh;
// (P2-435) the module's frame for a projected pool: its origin and the inverse of its basis
varying vec3 m_o;
varying mat3 m_inv;

float hash12(vec2 p) {
	vec3 p3 = fract(vec3(p.xyx) * 0.1031);
	p3 += dot(p3, p3.yzx + 33.33);
	return fract((p3.x + p3.y) * p3.z);
}

#include "res://render/shaders/shop_hours.gdshaderinc"

void vertex() {
	lit = 1.0;
	if (vertical_cells == 1) {
		vec3 o = MODEL_MATRIX[3].xyz;
		float v2 = hash12(floor(o.xz * 4.0) * 0.23 + vec2(floor(o.y * 2.0) * 1.7, 3.1));
		int cell = int(v2 * 8.0 * 0.9999) % 8;
		lit = cell % 2 == 0 ? 1.0 : 0.0;
	} else if (kit_night > 0.001 && board_dark(MODEL_MATRIX[3].xyz, INSTANCE_CUSTOM.a)) {
		// (P2-313 round 2) a shut shop's front board is dark, and so is its light on the pavement and the wall, and its
		// tube lights: no pool under a shut shutter with no lamp lit over it
		lit = 0.0;
	}
	wn = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	halo = COLOR.r < 0.5 ? 1.0 : 0.0;
	tubeh = COLOR.g > 0.5 ? 1.0 : 0.0;
	m_o = MODEL_MATRIX[3].xyz;
	m_inv = project == 1 ? inverse(mat3(MODEL_MATRIX)) : mat3(1.0);
	if (project == 1 && pool_on == 0 && halo < 0.5) {
		lit = 0.0;
	}
	if (kit_night <= 0.001 || lit < 0.5) {
		// by day (or for an unlit vertical sign) the quad collapses to a point: no pixel is drawn at all
		VERTEX = vec3(0.0);
	}
}

void fragment() {
	if (kit_night <= 0.001 || lit < 0.5) {
		discard;
	}
	float depth = texture(depth_tex, SCREEN_UV).r;
	vec4 vp = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, depth, 1.0);
	vec3 surf = (INV_VIEW_MATRIX * vec4(vp.xyz / vp.w, 1.0)).xyz;
	vec3 here = (INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz;
	vec3 n = normalize(wn);
	float d = dot(surf - here, n);
	float side = length((surf - here) - n * d);
	// (P2-313 round 2) the way the surface behind faces, from the depth buffer: the ground pool lights only what lies
	// flat (a walk, a step's tread), never the riser of a shop step or a wall foot at its height (the hard white line
	// along the step foot of the Chowk's open shops at night)
	vec3 sn = cross(dFdx(surf), dFdy(surf));
	float flat_k = smoothstep(0.55, 0.8, abs(sn.y) / max(length(sn), 1e-6));
	float a;
	if (halo > 0.5) {
		// the halo round a lamp's globe: a soft core and a faint skirt, hidden by anything nearer the camera (a person, a
		// car, a wall) and faded close to the camera, where a real eye sees the globe, not a haze
		vec2 c = UV * 2.0 - 1.0;
		float r2 = dot(c, c);
		if (tubeh > 0.5) {
			// (a tube: the distance from its line, round at its two ends; the quad is 0.34 m wide)
			float e = max(abs(c.y) - 0.84, 0.0) / 0.16;
			r2 = c.x * c.x + e * e;
		}
		float core = exp(-r2 * 9.0);
		float skirt = pow(clamp(1.0 - sqrt(r2), 0.0, 1.0), 2.0);
		// (a real depth test: the quad stands free of any surface, and a halo must never show through a wall)
		float clear = smoothstep(-0.02, 0.08, -vp.z / vp.w + VERTEX.z);
		// (P2-104: a tube's halo a third softer than a globe's; at the globe's level the shop edges bloomed hot at night)
		a = (core * 0.42 + skirt * 0.1) * (tubeh > 0.5 ? 0.62 : 1.0) * clear * smoothstep(1.2, 3.5, length(VERTEX));
	} else if (abs(n.y) > 0.5 && project == 1) {
		// (P2-435) an open shop's light on the walk: the surface behind the pixel in the module's frame, lit within the
		// box in front of the opening, strongest at the threshold; from a little over the bay's ground down `drop` under it
		vec3 l = m_inv * (surf - m_o);
		float u = l.x / pool_box.x;
		float v = (l.z - pool_box.y) / (pool_box.z - pool_box.y);
		float hy = l.y - pool_box.w;
		// (soft all round: the light spreads from the opening and dies out on the walk, no edge where the box ends)
		float across = 1.0 - smoothstep(0.25, 1.0, abs(u));
		float vc = clamp(v, 0.0, 1.0);
		float out_ = smoothstep(-0.2, 0.15, v) * (1.0 - vc) * (1.0 - vc) * exp(-1.2 * vc);
		float on = smoothstep(-drop, -drop + 0.2, hy) * (1.0 - smoothstep(0.16, 0.26, hy));
		a = across * out_ * gain * on * flat_k;
	} else if (abs(n.y) > 0.5) {
		// the pool on the ground: the surface must be at the quad's height (not the road below the kerb, not a body)
		float across = 1.0 - pow(abs(UV.x * 2.0 - 1.0), 2.0);
		float out_ = smoothstep(0.0, 0.12, UV.y) * pow(1.0 - clamp(UV.y, 0.0, 1.0), 1.6);
		float on = smoothstep(-drop, -drop + 0.05, d * sign(n.y)) * (1.0 - smoothstep(0.16, 0.26, d * sign(n.y))) * (1.0 - smoothstep(0.35, 0.6, side));
		a = across * out_ * gain * on * flat_k;
	} else {
		// the spill on the wall: round, soft, reaching what stands up to a metre out (boards, awning, shutter drum)
		vec2 c = UV * 2.0 - 1.0;
		float r = length(c);
		float fall = pow(clamp(1.0 - r, 0.0, 1.0), 1.7);
		float on = smoothstep(-0.12, -0.05, d) * (1.0 - smoothstep(0.7, 1.3, d)) * (1.0 - smoothstep(0.5, 0.9, side));
		// the wall takes it all; what stands off the wall (the boards, the awning) less, and the lit board itself almost none
		a = fall * wall_gain * on / (1.0 + max(d, 0.0) * 4.0);
	}
	ALBEDO = tint * a * kit_night;
}

// Road studs (P2-640, game/render/road_stud_draw.gd): a cast aluminium body with prismatic reflectors on its two
// end faces (UV2.x 1, UV across the face; the flags are in UV2, since a MultiMesh's COLOR is not the mesh's), one MultiMesh of every stud near the eye.
// INSTANCE_CUSTOM: r colour (0 white, 1 yellow, 2 red), g state (0 whole, 1 cracked, 2 sunk, 3 dead LED), b the solar
// kind (1), a its blink phase (studs of one run of road share it).
// The passive reflector has no light of its own: it returns a headlamp's beam toward the lamp. It lights only when a
// lamp of lamp_pos (the player's vehicle and the traffic near the eye) has it in its beam (a soft cone ahead, falling
// off over distance) on the face toward the lamp, strongest when the eye is near the lamp's line (the retro lobe; the
// chase camera sits a few degrees off it), with a weak share seen from anywhere (the beam's spill on the prisms).
// The solar kind glows itself, faint by day and full by night, blinking slowly (about 1 s a cycle) in step along its
// run. By day (kit_night 0) both are plain parts lit by the sun.
// The night glint is not here: road_stud_glint.gd draws it (round 3), a point of light per lit stud.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_disabled, diffuse_burley, specular_schlick_ggx, shadows_disabled;

global uniform float kit_night;
uniform vec4 lamp_pos[16];
uniform vec4 lamp_dir[16];
uniform int lamp_count = 0;
uniform float blink_t = 0.0;
// the blink override: -1 the clock, 0 off, 1 on
uniform int blink_force = -1;
// the retro return's strength (emission, linear) and its lobe exponent on the cosine of the eye-lamp angle
uniform float retro_gain = 5.0;
uniform float retro_lobe = 120.0;
// the share of the return seen far off the lamp's line
uniform float spill = 0.15;
// the beam: cosines of the cone's full edge and its soft edge, and the distance of half strength (m)
uniform float beam_in = 0.975;
uniform float beam_out = 0.88;
uniform float beam_half_m = 45.0;
uniform float led_gain = 3.2;

varying vec3 v_world;
varying vec3 v_face;
varying vec4 v_custom;
varying float v_refl;

vec3 refl_colour(float k) {
	// prism plastic over a mirror backing: white, amber yellow, red (IRC:35 5.4)
	if (k < 0.5) return vec3(0.86, 0.87, 0.84);
	if (k < 1.5) return vec3(1.0, 0.27, 0.0);
	return vec3(0.95, 0.03, 0.02);
}

vec3 led_colour(float k) {
	if (k < 0.5) return vec3(0.9, 0.95, 1.0);
	if (k < 1.5) return vec3(1.0, 0.27, 0.0);
	return vec3(1.0, 0.03, 0.02);
}

// the brightest channel of the face's light held under the glow threshold (P2-652): a lens driven past 1 clips and
// its weak channels catch up, so amber and red would wash toward white
uniform float emit_cap = 0.92;
vec3 cap_hue(vec3 e) {
	float m = max(e.r, max(e.g, e.b));
	return m > emit_cap ? e * (emit_cap / m) : e;
}

// the retro return at a point `p` with reflector faces along `ax` (both ways), seen from `eye`
float retro(vec3 p, vec3 ax, vec3 eye) {
	vec3 to_eye = normalize(eye - p);
	float ret = 0.0;
	for (int i = 0; i < 16; i++) {
		if (i >= lamp_count) break;
		vec3 to_l = lamp_pos[i].xyz - p;
		float d = length(to_l);
		vec3 ld = to_l / max(d, 1e-3);
		float cone = smoothstep(beam_out, beam_in, dot(lamp_dir[i].xyz, -ld));
		float fall = 1.0 / (1.0 + (d / beam_half_m) * (d / beam_half_m));
		float faces = abs(dot(ax, ld));
		float lobe = pow(max(dot(ld, to_eye), 0.0), retro_lobe);
		ret += cone * fall * faces * (lobe + spill) * smoothstep(1.0, 4.0, d);
	}
	return ret;
}

float blink_on(float phase) {
	if (blink_force >= 0) return float(blink_force);
	return step(fract(blink_t * 0.95 + phase), 0.55);
}

void vertex() {
	v_custom = INSTANCE_CUSTOM;
	v_refl = UV2.x;
	v_world = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_face = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}

float h21(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void fragment() {
	{
		float state = floor(v_custom.g + 0.5);
		bool active = v_custom.b > 0.5;
		bool refl = v_refl > 0.5;
		vec3 eye = (INV_VIEW_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
		float seed = h21(floor(v_world.xz * 7.0));
		// the body: grey cast aluminium, dull and dusty (darker and grimier when sunk); a solar one is black plastic
		vec3 body = active ? vec3(0.06, 0.06, 0.065) : vec3(0.24, 0.245, 0.25);
		body *= 0.85 + 0.25 * seed;
		float grime = state > 1.5 && state < 2.5 ? 0.55 : 0.25;
		body = mix(body, vec3(0.16, 0.145, 0.12), grime);
		vec3 col = body;
		float rough = active ? 0.5 : 0.62;
		float metal = active ? 0.0 : 0.35;
		vec3 emit = vec3(0.0);
		if (refl) {
			// the prism face: a lattice of small diamonds, dark backing between them
			vec2 f = UV * vec2(9.0, 5.0);
			vec2 g = abs(fract(f + vec2(0.5 * floor(f.y), 0.0)) - 0.5);
			float facet = smoothstep(0.42, 0.3, g.x + g.y);
			// a margin of body round the reflector window
			float win = step(abs(UV.x), 0.8) * step(0.12, UV.y) * step(UV.y, 0.9);
			vec3 rc = active ? led_colour(v_custom.r) * 0.35 : refl_colour(v_custom.r);
			// cracked: a broken prism, dull, a share of the window gone grey
			float broken = state > 0.5 && state < 1.5 ? 1.0 : 0.0;
			float crack = broken * step(0.45, h21(floor(UV * vec2(3.0, 2.0)) + seed * 13.0));
			float dust = state > 1.5 && state < 2.5 ? 0.6 : 0.12;
			vec3 face = rc * (0.6 + 0.4 * facet) * (1.0 - dust);
			face = mix(face, body * 0.7, crack);
			col = mix(body, face, win);
			rough = mix(rough, 0.15, win * (1.0 - crack));
			metal = mix(metal, 0.0, win);
			float keep = win * (1.0 - crack) * (1.0 - 0.75 * dust) * (1.0 - broken * 0.6);
			float ret = retro(v_world, v_face, eye);
			emit += refl_colour(v_custom.r) * ret * retro_gain * kit_night * keep * (0.75 + 0.25 * facet);
			if (active && state < 2.5) {
				// the solar LED: a slow blink, on 55 percent of about a second, faint by day
				float lit = blink_on(v_custom.a) * mix(0.12, 1.0, kit_night) * win * (0.6 + 0.4 * facet);
				emit += led_colour(v_custom.r) * lit * led_gain;
			}
		}
		ALBEDO = col;
		ROUGHNESS = rough;
		METALLIC = metal;
		SPECULAR = 0.5;
		EMISSION = cap_hue(emit);
	}
}

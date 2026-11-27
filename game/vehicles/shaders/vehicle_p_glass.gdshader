// Platform car glass (P2-329): a copy of vehicle_glass.gdshader at 8c0cc623 plus the part mask of vehicle_p.gdshader
// (CUSTOM0 part id; `part_hide` collapses a part drawn as its own node), and the lamp lenses of the part builders
// (P2-333, parts/lamp.gd): a vertex of class 5, 6 or 7 in UV2.x is a clear, red or amber lens: thin, clear and glossy
// (the bowl and bulb behind it show), the red and amber tinted, lit by the lamp states of vehicle_p (the same
// uniforms, CUSTOM0.a the lamp role) so a lit tail lamp's lens glows. A lens is never factory clean (P2-333 round 2,
// the dated photos veh_lamp_head and veh_lamp_tail): a soft milky haze, a little yellowing on a clear lens, fine dust
// specks in patches, all from object space noise (no textures); the specks fade out past 12 m.
// An imported file's lens (`lamp_mask`, P2-341) takes its lamp's role from the intake (the lamp under it): a clear
// head lens glows only faintly (its projectors and strip behind carry the light), a red lens a little with the tail lamp
// and fully with the brake; role 7 (a high stop lamp's lens) only with the brake.
// Night (P2-455): the glass reflects a warm city glow low over the horizon (`night_glow`), so it never reads pure black.
// Breaking glass (P2-337, damage/breaking_parts.gd): a cracked pane or lens draws crack lines from each crack's point
// (`crack_at`: the point in the body mesh's frame, the part id plus the reach in w; a part apart adds its pivot,
// `dent_shift`): radial lines that wander and fork, broken rings between them, a crushed star at the point; the
// lines catch the light and stop the view through. A dead lamp's lens (`part_dead`, the bit of its id) glows no more.
// The vehicle_glass notes follow.
// Vehicle glass (P2-054): dark tinted, see-through to the interior, a reflective rim at grazing angles. A coloured
// lens (a red tail lamp cover modelled as glass) keeps its colour. Never takes grime (STYLE_BIBLE.md "Vehicles").
shader_type spatial;
render_mode blend_mix, cull_disabled, depth_draw_opaque;

uniform vec4 tint : source_color = vec4(0.05, 0.065, 0.08, 0.6);
global uniform float kit_night;
uniform ivec4 part_hide = ivec4(0);
uniform bool lamps_live = false;
uniform float lamp_low = -1.0;
uniform float lamp_high = 0.0;
uniform float lamp_brake = 0.0;
uniform float lamp_reverse = 0.0;
uniform float lamp_hazard = 0.0;
uniform float lamp_fog = 0.0;
// the indicators (P2-634): as vehicle_p, left and right by the lens's side of the body
uniform float lamp_ind_l = 0.0;
uniform float lamp_ind_r = 0.0;
uniform bool lamp_mask = false;
// the city's night glow the glass reflects at the horizon (P2-455), linear
uniform vec4 night_glow : source_color = vec4(0.22, 0.17, 0.13, 1.0);
uniform ivec4 part_dead = ivec4(0);
uniform int crack_n = 0;
uniform vec4 crack_at[12];
instance uniform vec3 dent_shift = vec3(0.0);

varying float v_cls;
varying float v_role;
varying vec3 v_pos;
varying float v_pid;
varying float v_dead;
varying vec3 v_n;

float hash3(vec3 p) {
	p = fract(p * 0.3183099 + 0.1);
	p *= 17.0;
	return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float vnoise(vec3 x) {
	vec3 i = floor(x);
	vec3 f = fract(x);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
		mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}

void vertex() {
	v_cls = mod(UV2.x, 16.0);
	v_role = round(CUSTOM0.a * 255.0);
	v_pos = VERTEX;
	v_n = NORMAL;
	int pid = int(round(CUSTOM0.r * 255.0));
	v_pid = float(pid);
	v_dead = 0.0;
	if (pid > 0) {
		int dw = pid / 30;
		int dm = dw == 0 ? part_dead.x : (dw == 1 ? part_dead.y : (dw == 2 ? part_dead.z : part_dead.w));
		v_dead = float((dm >> (pid - dw * 30)) & 1);
	}
	if (pid > 0) {
		int w = pid / 30;
		int m = w == 0 ? part_hide.x : (w == 1 ? part_hide.y : (w == 2 ? part_hide.z : part_hide.w));
		if (((m >> (pid - w * 30)) & 1) == 1) {
			VERTEX = vec3(0.0);
		}
	}
}

// A lens's own glow by its lamp role (a share of vehicle_p's lamp_light: the bowl behind carries the rest).
float lens_on(float role, float side_x) {
	float low = lamp_low < 0.0 ? smoothstep(0.4, 0.6, kit_night) : lamp_low;
	if (role < 0.5) {
		return 0.0;
	}
	if (!lamps_live) {
		return role > 2.5 && role < 3.5 ? kit_night * (lamp_mask ? 0.35 : 1.0) : 0.0;
	}
	if (role < 1.5) return low;
	if (role < 2.5) return lamp_high;
	if (role < 3.5) return max(low * (lamp_mask ? 0.25 : 0.6), lamp_brake);
	if (role < 4.5) return lamp_reverse;
	if (role < 5.5) return side_x < 0.0 ? lamp_ind_l : lamp_ind_r;
	if (role < 6.5) return lamp_fog;
	return lamp_brake;
}

float chash(float n) {
	return fract(sin(n * 127.1 + 311.7) * 43758.5453);
}

// How much of a pixel is crack line (0..1), for a crack at c with reach R on a pane of normal n: SPOKES radial lines
// at uneven angles, kinked like a broken line (straight runs between kinks), ending at uneven lengths; short branch
// lines that start part way out; rings of straight chords between neighbouring spokes (a web), each chord by chance,
// nearer the point more often; a crushed star at c.
float crack(vec3 p, vec3 c, float R, vec3 n) {
	vec3 d = p - c;
	d -= n * dot(d, n);
	float r = length(d);
	if (r > R * 1.05) {
		return 0.0;
	}
	vec3 t = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
	vec3 b = cross(n, t);
	float a = atan(dot(d, b), dot(d, t));
	float seed = dot(floor(c * 100.0), vec3(1.0, 7.0, 13.0));
	const float SPOKES = 15.0;
	float s = (a / 6.2831853 + 0.5) * SPOKES;
	float pw = max(fwidth(r), 1e-5);
	float line = 0.0;
	float kink = r * 16.0 / R;
	for (int k = -1; k <= 1; k++) {
		float i = mod(floor(s) + float(k), SPOKES);
		float h = chash(i + seed);
		float ai = ((i + 0.15 + 0.7 * h) / SPOKES - 0.5) * 6.2831853;
		// kinks: the angle offset runs straight between points 1/16 of the reach apart
		float k0 = chash(floor(kink) + i * 7.3 + seed);
		float k1 = chash(floor(kink) + 1.0 + i * 7.3 + seed);
		ai += (mix(k0, k1, fract(kink)) - 0.5) * 0.16 * (0.25 + r / R);
		float da = abs(mod(a - ai + 3.14159265, 6.2831853) - 3.14159265);
		float dist = r * sin(min(da, 1.5));
		float len = R * (0.4 + 0.6 * chash(i + seed + 3.7));
		float w = 0.0006 + 0.0008 * (1.0 - r / R);
		line = max(line, (1.0 - smoothstep(w, w + pw * 1.5, dist)) * (1.0 - smoothstep(len * 0.85, len, r)));
		// a branch from part way out, a little off the spoke
		float b0 = R * (0.25 + 0.35 * chash(i + seed + 5.1));
		float ab = ai + (chash(i + seed + 8.3) - 0.5) * 0.5 * (r - b0) / R * 6.0 / SPOKES;
		float db = abs(mod(a - ab + 3.14159265, 6.2831853) - 3.14159265);
		float on = step(b0, r) * (1.0 - smoothstep(b0 + R * 0.2, b0 + R * 0.3, r)) * step(0.45, chash(i + seed + 2.2));
		line = max(line, on * (1.0 - smoothstep(w * 0.8, w * 0.8 + pw * 1.5, r * sin(min(db, 1.5)))));
	}
	// rings: straight chords between spoke i and i + 1 at uneven radii
	float i0 = floor(s);
	float fa = fract(s);
	for (int j = 0; j < 4; j++) {
		float rj = R * (0.07 + 0.15 * float(j) + 0.05 * float(j * j));
		float ra = rj * (0.8 + 0.4 * chash(i0 * 3.7 + float(j) * 11.0 + seed));
		float rb = rj * (0.8 + 0.4 * chash(mod(i0 + 1.0, SPOKES) * 3.7 + float(j) * 11.0 + seed));
		float on = step(0.3 + 0.13 * float(j), chash(i0 * 3.1 + float(j) * 17.0 + seed));
		float dr = abs(r - mix(ra, rb, fa));
		line = max(line, on * (1.0 - smoothstep(0.0006, 0.0006 + pw * 1.5, dr)) * step(rj, R));
	}
	// the crushed star at the point
	float star = 1.0 - smoothstep(0.004, 0.016 + 0.008 * sin(a * 7.0 + seed), r);
	return clamp(max(line, star * 0.85), 0.0, 1.0);
}

void fragment() {
	int lc = int(round(v_cls));
	if (lc >= 5 && lc <= 7) {
		vec3 lcol = pow(COLOR.rgb, vec3(2.2));
		float f = pow(1.0 - clamp(abs(dot(NORMAL, VIEW)), 0.0, 1.0), 4.0);
		float on = lens_on(v_role, v_pos.x + dent_shift.x);
		// haze: a soft milky film, blotchy; a clear lens yellows a little with it
		float haze = 0.035 + 0.045 * vnoise(v_pos * 30.0);
		// dust specks (about 2 mm), sparse and only in patches, fading out with distance
		float near = 1.0 - smoothstep(4.0, 9.0, length(VERTEX));
		float patch = smoothstep(0.5, 0.8, vnoise(v_pos * 7.0 + 3.1));
		float speck = smoothstep(0.86, 0.97, vnoise(v_pos * 480.0)) * patch * near;
		vec3 film = lc == 5 ? vec3(0.62, 0.58, 0.48) : vec3(0.42, 0.36, 0.33);
		ALBEDO = mix(lcol * (lc == 5 ? 0.25 : 0.55), film, clamp(haze + speck * 0.4, 0.0, 1.0));
		ALPHA = clamp((lc == 5 ? 0.1 : 0.5) + f * 0.6 + haze * 0.5 + speck * 0.25, 0.0, 1.0);
		ROUGHNESS = 0.03 + haze * 1.2 + speck * 0.4;
		METALLIC = 0.0;
		SPECULAR = 0.95;
		// a file's tail lens (lamp_mask) may be a clear outer cover over the red lamp: it glows the lamp's red, never its
		// own grey (a clear cover lit by its own colour read as a white patch on braking)
		vec3 tail_glow = lamp_mask && lc == 6 ? vec3(1.0, 0.03, 0.015) * 0.6 : lcol * 0.9;
		// an indicator's lens (a role 5 piece of any lens colour: a file's clear outer cover over the amber bulb too) glows
		// a saturated amber when lit, strongly by day (P2-634)
		if (v_role > 4.5 && v_role < 5.5) {
			tail_glow = vec3(1.0, 0.36, 0.02) * mix(3.0, 1.4, kit_night);
		}
		EMISSION = (lc == 5 && abs(v_role - 5.0) > 0.5 ? vec3(1.0, 0.95, 0.85) * (lamp_mask ? 0.06 : 0.25) * on : tail_glow * on) * (1.0 - v_dead);
	} else {
		vec3 c = pow(COLOR.rgb, vec3(2.2));
		float mx = max(c.r, max(c.g, c.b));
		float sat = mx > 0.001 ? (mx - min(c.r, min(c.g, c.b))) / mx : 0.0;
		float f = pow(1.0 - clamp(abs(dot(NORMAL, VIEW)), 0.0, 1.0), 3.0);
		ALBEDO = mix(tint.rgb, c * 0.75, sat);
		ALPHA = clamp(mix(tint.a, 0.95, f) + sat * 0.2, 0.0, 1.0);
		ROUGHNESS = 0.04;
		METALLIC = 0.15;
		// P2-460: by night the sky high above holds nothing but the moon, and glass this smooth mirrors the sky's moon
		// disc as a sharp white dot with a halo (the P2-341 verifier: "light in the cabin with no source": the
		// windscreen's top and the rear screen reflect the same direction, up and behind the car, out of the shot).
		// Glass facing up into a night sky reflects 3 percent as much (the moon in the sky radiance is that bright: at a fifth
		// the dot stayed; a real screen's film and dust dim it too); the
		// horizon, where the city's glow is, keeps it (and the night glow below)
		vec3 rv_sky = (INV_VIEW_MATRIX * vec4(reflect(-VIEW, NORMAL), 0.0)).xyz;
		SPECULAR = 0.9 * (1.0 - 0.97 * smoothstep(0.3, 0.8, kit_night) * smoothstep(0.2, 0.5, rv_sky.y));
		EMISSION = sat > 0.5 && c.r > c.g * 2.0 ? c * 0.8 * kit_night : vec3(0.0);
		// the night city in the glass (P2-455): a night sky gives the glass nothing to reflect and it reads pure black;
		// a street at night has a warm haze low over the roofs and lamps along it, so the glass takes a sheen of that
		// glow by its reflected direction (strongest towards the horizon) and more at a grazing angle
		if (kit_night > 0.01) {
			vec3 rv = (INV_VIEW_MATRIX * vec4(reflect(-VIEW, NORMAL), 0.0)).xyz;
			float horizon = 1.0 - smoothstep(0.0, 0.55, abs(rv.y));
			vec3 glow = mix(vec3(0.010, 0.012, 0.018), night_glow.rgb, horizon);
			EMISSION += glow * (0.45 + 0.55 * f) * smoothstep(0.3, 0.8, kit_night);
		}
	}
	// cracks (P2-337): the lines scatter the light (pale, rough, nearly opaque); the view through them is lost
	if (crack_n > 0) {
		float cr = 0.0;
		vec3 p = v_pos + dent_shift;
		vec3 n = normalize(v_n);
		for (int k = 0; k < 12; k++) {
			if (k >= crack_n) {
				break;
			}
			vec4 ca = crack_at[k];
			if (abs(floor(ca.w) - v_pid) < 0.5) {
				cr = max(cr, crack(p, ca.xyz, fract(ca.w), n));
			}
		}
		if (cr > 0.0) {
			// a crack is a fine bright line where the light catches its broken faces, not paint: three quarters cover
			float cv = cr * 0.75;
			ALBEDO = mix(ALBEDO, vec3(0.66, 0.69, 0.7), cv);
			ALPHA = mix(ALPHA, 0.85, cv);
			ROUGHNESS = mix(ROUGHNESS, 0.45, cv);
			SPECULAR = mix(SPECULAR, 0.7, cv);
			EMISSION *= 1.0 - cv;
		}
	}
}


// The direct lights (P2-460): Godot's own model (Lambert, GGX with Schlick and a Smith term), except that by night the
// directional light (the moon) gives the glass only a soft, dim highlight: at the glass's 0.04 roughness the moon's
// highlight is a blown white dot with a halo whatever the specular share (the sky radiance above is handled by SPECULAR
// in fragment). Street lamps and head lamps (omni and spot lights) keep their sharp highlights: those sources are seen.
void light() {
	float ndl = clamp(dot(NORMAL, LIGHT), 0.0, 1.0);
	DIFFUSE_LIGHT += ndl * ATTENUATION * LIGHT_COLOR / PI;
	float moon = LIGHT_IS_DIRECTIONAL ? smoothstep(0.3, 0.8, kit_night) : 0.0;
	float r = mix(ROUGHNESS, 0.3, moon);
	float a = max(r * r, 0.0015);
	float a2 = a * a;
	vec3 h = normalize(VIEW + LIGHT);
	float ndh = clamp(dot(NORMAL, h), 0.0, 1.0);
	float ndv = clamp(dot(NORMAL, VIEW), 0.0001, 1.0);
	float dd = ndh * ndh * (a2 - 1.0) + 1.0;
	float d = a2 / (PI * dd * dd);
	float k = a * 0.5;
	float vis = 0.25 / max((ndl * (1.0 - k) + k) * (ndv * (1.0 - k) + k), 0.0001);
	float f0 = mix(0.072, 0.5, METALLIC);
	float f = f0 + (1.0 - f0) * pow(1.0 - clamp(dot(VIEW, h), 0.0, 1.0), 5.0);
	SPECULAR_LIGHT += d * vis * f * ndl * ATTENUATION * LIGHT_COLOR * mix(1.0, 0.1, moon);
}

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
uniform bool lamp_mask = false;
// the city's night glow the glass reflects at the horizon (P2-455), linear
uniform vec4 night_glow : source_color = vec4(0.22, 0.17, 0.13, 1.0);

varying float v_cls;
varying float v_role;
varying vec3 v_pos;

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
	int pid = int(round(CUSTOM0.r * 255.0));
	if (pid > 0) {
		int w = pid / 30;
		int m = w == 0 ? part_hide.x : (w == 1 ? part_hide.y : (w == 2 ? part_hide.z : part_hide.w));
		if (((m >> (pid - w * 30)) & 1) == 1) {
			VERTEX = vec3(0.0);
		}
	}
}

// A lens's own glow by its lamp role (a share of vehicle_p's lamp_light: the bowl behind carries the rest).
float lens_on(float role) {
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
	if (role < 5.5) return lamp_hazard * step(0.5, fract(TIME * 1.4));
	if (role < 6.5) return lamp_fog;
	return lamp_brake;
}

void fragment() {
	int lc = int(round(v_cls));
	if (lc >= 5 && lc <= 7) {
		vec3 lcol = pow(COLOR.rgb, vec3(2.2));
		float f = pow(1.0 - clamp(abs(dot(NORMAL, VIEW)), 0.0, 1.0), 4.0);
		float on = lens_on(v_role);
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
		EMISSION = lc == 5 ? vec3(1.0, 0.95, 0.85) * (lamp_mask ? 0.06 : 0.25) * on : tail_glow * on;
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

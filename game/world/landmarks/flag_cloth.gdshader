// The national flag's cloth on a landmark's mast (P2-058, punch row 46 "Flag on the gate is a stiff card"): the
// recipe draws the cloth flat with its sag (red_fort_gate.gd _flag) and this shader flies it in the city's one wind
// (render/shaders/wind.gdshaderinc): a fold that runs from the hoist to the fly, growing toward the fly, with a quicker
// ripple over it; the hoist never moves. No CPU: everything is the vertex's place on the cloth.
// UV.x is the place along the fly (0 the hoist, 1 the fly), UV.y up the cloth (0 to 1) on the front face and 2 more on
// the back face, so both faces move as one sheet (the back face's normal points the other way).
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

#include "res://render/shaders/wind.gdshaderinc"

// the flag's length along the fly (m): the folds' slope for the normals
uniform float fly_m = 4.5;
// the fold's swing at the fly at the plain breeze (m), and the folds over the length (radians)
uniform float swing_m = 0.34;
uniform float folds = 8.5;

varying float v_u;

vec3 lin(vec3 c) {
	return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}

void vertex() {
	float back = step(1.5, UV.y);
	float v = UV.y - back * 2.0;
	float u = clamp(UV.x, 0.0, 1.0);
	v_u = u;
	// the front face's normal on both faces (the cloth's own side), and the fly along it, level
	vec3 n = NORMAL * (1.0 - 2.0 * back);
	vec3 fly = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(1e-5, 0.0, 0.0));
	vec3 wpos = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	float w = wind_now() * (0.6 + 0.4 * wind_gust(wpos, TIME));
	// the folds run out to the fly faster in a stronger wind
	float t = TIME * (2.2 + 2.0 * w);
	float ph = u * folds - t + v * 0.9;
	float a = swing_m * w * pow(u, 1.15);
	float ph2 = u * folds * 2.3 - t * 1.9 + v * 2.1;
	float a2 = 0.035 * w * u;
	VERTEX += n * (a * sin(ph) + a2 * sin(ph2));
	// a fold pulls the fly in a little toward the hoist
	VERTEX -= fly * a * 0.12 * (1.0 - cos(ph));
	// the folds tilt the normal: the slope of the swing along the fly
	float slope = (a * folds * cos(ph) + a2 * folds * 2.3 * cos(ph2)) / max(fly_m, 0.5);
	vec3 nn = normalize(n - fly * slope);
	NORMAL = nn * (1.0 - 2.0 * back);
}

void fragment() {
	// the dyed cotton: the vertex colour (sRGB), a little faded by the sun, more toward the fly
	vec3 c = lin(COLOR.rgb);
	c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))), 0.06 + 0.06 * v_u);
	ALBEDO = c;
	ROUGHNESS = 0.86;
	SPECULAR = 0.25;
	// thin cloth: the sun through it from behind
	BACKLIGHT = c * 0.45;
}

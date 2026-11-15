// Lawns of the streamed city (P2-037, on the tiles' lawn and moat ground, game/world/systems/vegetation.gd): mown
// grass with soft mowing stripes, clumps and blade grain near the camera, patchy dry and yellowed spots, and worn
// ground where people walk: a bare earth band along the paved edges (the plot pass's cover image, G = distance to the
// road or footway edge) and trodden lines across. Delhi in November: green but dusty, never a flat green sheet.
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D noise_tex : filter_linear_mipmap, repeat_enable;
uniform sampler2D cover_field : filter_linear, repeat_disable;
uniform vec4 cover_rect = vec4(0.0, 0.0, 1.0, 1.0);
uniform bool has_cover = false;

varying vec3 wpos;

vec3 lin(vec3 c) {
	return pow(c, vec3(2.2));
}

float nz(vec2 p) {
	return texture(noise_tex, p * (1.0 / 64.0)).r;
}

float na(vec2 p) {
	return texture(noise_tex, p * (1.0 / 64.0)).a;
}

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 xz = wpos.xz;
	float dist = length(VERTEX);
	float near = 1.0 - smoothstep(25.0, 80.0, dist);
	float road_d = 25.5;
	if (has_cover) {
		road_d = texture(cover_field, (xz - cover_rect.xy) / cover_rect.zw).g * 25.5;
	}
	float big = nz(xz * 0.05);
	float mid = nz(xz * 0.31 + 11.0);
	float fine = na(xz * 3.7);
	float blade = na(vec2(xz.x * 21.0, xz.y * 9.0) + 5.0);
	// base grass: Delhi lawn green (STYLE_BIBLE grass #6d8a3e), darker in clumps
	vec3 green = lin(vec3(0.4, 0.49, 0.25)) * (0.78 + big * 0.3);
	vec3 deep = lin(vec3(0.29, 0.38, 0.18));
	vec3 col = mix(deep, green, smoothstep(0.25, 0.75, mid));
	// mowing stripes: 4.5 m bands along the long axis, light and dark by the mower's direction, fading with distance
	float stripe = step(0.5, fract(xz.x / 9.0 + big * 0.08));
	col *= mix(1.0, mix(0.86, 1.1, stripe), 1.0 - smoothstep(150.0, 400.0, dist));
	// dry and yellowed patches
	float dry = smoothstep(0.62, 0.8, nz(xz * 0.09 + 31.0) + (mid - 0.5) * 0.3);
	col = mix(col, lin(vec3(0.6, 0.57, 0.35)) * (0.85 + mid * 0.25), dry * 0.75);
	// worn band at the paved edge and trodden lines (short-cuts) where the grass thins to dusty earth
	float worn = 1.0 - smoothstep(0.4, 1.8 + mid * 1.2, road_d);
	float path = smoothstep(0.86, 0.95, 1.0 - abs(nz(vec2(xz.x * 0.02 + xz.y * 0.013, xz.y * 0.02 - xz.x * 0.011) + 77.0) - 0.5) * 2.0) * step(0.6, nz(xz * 0.01 + 3.0));
	float bare = clamp(max(worn, path * 0.8) * (0.6 + fine * 0.6), 0.0, 1.0);
	vec3 earth = lin(vec3(0.55, 0.47, 0.36)) * (0.8 + mid * 0.35);
	col = mix(col, earth, smoothstep(0.35, 0.75, bare));
	// blade grain and small weeds near the camera
	col *= mix(1.0, 0.8 + blade * 0.38, near);
	float weed = step(0.93, na(xz * 1.3 + 41.0)) * near;
	col = mix(col, lin(vec3(0.36, 0.48, 0.2)), weed * 0.5);
	// the look's exposure: plain light colours read near white unless they sit lower (ground_cover.gdshader 0.55)
	ALBEDO = col * 0.62;
	ROUGHNESS = 0.92;
	SPECULAR = 0.25;
	// grass is not flat: a little light-dependent grain from the blade noise
	NORMAL = normalize(NORMAL + (VIEW_MATRIX * vec4((blade - 0.5) * 0.25 * near, 0.0, (fine - 0.5) * 0.25 * near, 0.0)).xyz);
}

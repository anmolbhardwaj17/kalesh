// The backdrop band's night lights (P2-1023, tools/bake/lod/lights.ts, game/world/systems/far_ring.gd): one MultiMesh
// of camera-facing heads, one draw call. Per instance: the transform's scale is the head's size in metres, COLOR its
// colour and energy (alpha), INSTANCE_CUSTOM.xyz a moving light's chunk in metres (zero for a still lamp) and .w its
// speed in whole metres a second plus its phase. A moving light runs its chunk in a loop (`lt`, the far ring's clock)
// and fades in and out at the chunk's ends; it is a head lamp (warm white) when it comes toward the camera, a tail
// lamp (red) when it goes away. A head never shrinks under `min_px` pixels (a far lamp stays a point, not a speck that
// flickers) and dims by the share it was grown; the haze takes it with distance (`haze_m`) as the engine fog takes the
// band (fog itself is off here: it would add the fog colour to an added light). Lit by the night share (kit_night):
// nothing by day. A soft core with a little halo (OWNER_EYE.md: "heads glow with a little haze"), never a bar.
// A lamp head (no pole is drawn) fades out under lamp_near_m, so it never hangs in the dark near the camera.
shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, fog_disabled, shadows_disabled;

global uniform float kit_night;
uniform float lt = 0.0;
uniform float min_px = 2.2;
uniform float energy = 1.1;
uniform float haze_m = 7000.0;
uniform float lamp_near_m = 350.0;
uniform float lamp_full_m = 800.0;
uniform vec3 head_rgb : source_color = vec3(1.0, 0.95, 0.86);
uniform vec3 tail_rgb : source_color = vec3(0.95, 0.12, 0.06);

varying vec3 col;
varying float gain;

void vertex() {
	vec3 move = INSTANCE_CUSTOM.xyz;
	float len = length(move);
	vec3 centre = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	float size = length(MODEL_MATRIX[0].xyz);
	col = COLOR.rgb;
	gain = COLOR.a;
	if (len > 0.01) {
		float v = floor(INSTANCE_CUSTOM.w);
		float f = fract(lt * v / len + fract(INSTANCE_CUSTOM.w));
		centre += move * f;
		gain *= smoothstep(0.0, 0.06, f) * (1.0 - smoothstep(0.94, 1.0, f));
		vec3 to_cam = CAMERA_POSITION_WORLD - centre;
		float toward = dot(normalize(move.xz), normalize(to_cam.xz));
		col = toward > 0.0 ? head_rgb : tail_rgb;
		// a tail lamp is dimmer than a head lamp seen from in front
		gain *= toward > 0.0 ? 1.0 : 0.6;
	}
	vec4 vc = VIEW_MATRIX * vec4(centre, 1.0);
	float dist = max(-vc.z, 0.1);
	float px_m = 2.0 * dist / (PROJECTION_MATRIX[1][1] * VIEWPORT_SIZE.y);
	float d = max(size, min_px * px_m);
	gain *= mix(1.0, size / d, 0.55);
	gain *= exp(-dist / haze_m) * clamp(kit_night * 1.4 - 0.1, 0.0, 1.0);
	// a lamp head (a still light of LAMP_SIZE_M, 9 to 12 m up) has no pole here: near the camera it would hang in the
	// dark (OWNER_EYE.md: never a floating light), so it comes in only from lamp_near_m to lamp_full_m, where its
	// height is a degree or less over the ground it stands on
	if (len <= 0.01 && size > 2.0) {
		gain *= smoothstep(lamp_near_m, lamp_full_m, dist);
	}
	vc.xy += VERTEX.xy * d;
	POSITION = PROJECTION_MATRIX * vc;
}

void fragment() {
	float r = length(UV - vec2(0.5)) * 2.0;
	float core = 1.0 - smoothstep(0.0, 0.42, r);
	float halo = exp(-r * r * 5.0) * 0.32 * (1.0 - smoothstep(0.8, 1.0, r));
	ALBEDO = col * (core + halo) * gain * energy;
}

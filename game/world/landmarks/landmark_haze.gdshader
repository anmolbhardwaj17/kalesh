// The skyline material of the landmarks (P2-007): levels 1 to 3 of every kit landmark and the far landmarks of the
// backdrop. Lit like the stand-ins (vertex colour albedo, matte), but the depth haze is the scene's own fog with a
// ceiling: the look's fog (STYLE_BIBLE.md "Lighting presets", 0.0026 to 0.0042 per metre) hides everything past about
// 1 km, and DELHI_WORLD.md asks for heroes "visible over the city" from afar. Up to the distance where the scene fog
// reaches `cap` the two are the same, so a level change at 350 m shows no jump; past it a landmark stays a pale
// silhouette in the haze. fog_color, fog_density and cap are set by game/world/systems/landmarks.gd from the
// WorldEnvironment of the current light.
shader_type spatial;
render_mode fog_disabled, cull_back, diffuse_burley, specular_disabled;

uniform vec3 fog_color : source_color = vec3(0.86, 0.77, 0.62);
uniform float fog_density = 0.0026;
uniform float cap = 0.75;
// the look's textured stone reads at about this share of its vertex colour (stylised.gd FLAT_GAIN) with a little
// more saturation (stylised_b albedo saturation): level 1 matches level 0 across the switch
uniform float gain = 0.6;
uniform float saturation = 1.0;
// aerial perspective (P2-106, owner 2026-11-15: far landmarks read as dark spots instead of blending into the haze):
// the air between the eye and the stone adds sky light to every face, the shaded ones most, so distant stone turns
// lighter and flatter toward the sky, never darker than its near self. `lift` is that sky light at full distance,
// growing from `lift_from` to `lift_to` metres (no change at the 180 to 250 m switch from level 0), and the colour
// loses saturation the same way.
uniform float lift = 1.1;
uniform float lift_from = 260.0;
uniform float lift_to = 1400.0;
// a floodlit landmark (India Gate, the canopy, Jama Masjid, Rashtrapati Bhavan) stays lit at night on its far levels
// as on level 0 (instance parameter, set per part by game/world/systems/landmarks.gd)
instance uniform float floodlit = 0.0;

// the far levels sit this far behind level 0 along each view ray (P2-076, game/world/kits/layers.gd STEP): nothing
// moves on screen, but where a level fades in or out over another of the same shape the nearer level always wins
// the depth test, so the cross-fade never flickers (the shimmer check reads the same value off the material's meta
// "depth_push_m", game/debug/shimmer_probe.gd)
uniform float depth_push_m = 0.004;

varying float dist;

void vertex() {
	vec4 v = MODELVIEW_MATRIX * vec4(VERTEX, 1.0);
	dist = length(v.xyz);
	v.xyz *= 1.0 + depth_push_m / max(dist, 1e-4);
	POSITION = PROJECTION_MATRIX * v;
}

void fragment() {
	// the stand-in kit's vertex colours are sRGB
	vec3 base = pow(COLOR.rgb, vec3(2.2));
	float lum = dot(base, vec3(0.2126, 0.7152, 0.0722));
	float a = smoothstep(lift_from, lift_to, dist);
	vec3 alb = max(mix(vec3(lum), base, saturation * (1.0 - 0.45 * a)), vec3(0.0)) * gain;
	ALBEDO = alb;
	ROUGHNESS = 0.92;
	// night: the fog colour is dark; a floodlit landmark keeps a warm wash of its lights
	float sky = dot(fog_color, vec3(0.2126, 0.7152, 0.0722));
	float night = 1.0 - smoothstep(0.05, 0.25, sky);
	EMISSION = alb * fog_color * lift * a + alb * vec3(1.0, 0.8, 0.58) * 0.3 * night * floodlit;
	float f = 1.0 - exp(-dist * fog_density);
	FOG = vec4(fog_color, min(f, cap));
}

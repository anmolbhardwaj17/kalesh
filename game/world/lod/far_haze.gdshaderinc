// (P2-688) The far haze: the haze distance of everything past the near city. The look's engine fog (exponential,
// fog_density about 0.0026) is whole by about 1.5 km, so the far city, the backdrop band and a far landmark all went to
// one flat fog colour, and a landmark under its own street ceiling (landmark_haze.gdshaderinc) stood crisp over a
// white city (P2-677: the Red Fort at 2.5 km floating over the blocks round it). Past `haze_knee_m` the haze grows
// `haze_slope` as fast, so the far city keeps a faint read of its shapes as the far landmarks do, and from
// `haze_back_from` to `haze_back_to` it goes back to the true distance, so the ring's end (the camera's far plane,
// 6 km) is whole fog and meets the horizon of the sky (sky_b.gdshader `horizon_fog`) without a line.
// Nearer than the knee nothing changes (the golden street and the near city keep the look's fog exactly).
// Used by the far rings (far_lod.gdshader) and the landmark skyline (landmark_haze.gdshaderinc), so a landmark and the
// city round it take the same haze; game/world/landmarks/landmark_haze.gd far_dist mirrors it for the tests.
uniform float haze_knee_m = 1000.0;
uniform float haze_slope = 0.1;
uniform float haze_back_from = 4000.0;
uniform float haze_back_to = 5800.0;

// the distance the fog reads for a point `d` metres from the camera (never more than d)
float far_haze_d(float d) {
	if (d <= haze_knee_m) {
		return d;
	}
	float c = haze_knee_m + (d - haze_knee_m) * haze_slope;
	return mix(c, d, smoothstep(haze_back_from, haze_back_to, d));
}

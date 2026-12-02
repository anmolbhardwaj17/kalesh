// The city's one wind (P2-058, FIDELITY_BAR.md row 12): every swaying thing (trees and hedges, flags, cloth) reads it
// here, so a tree and the flag over it move in the same breeze. Strength is the project global kit_wind, set on the
// day curve by the look (game/render/wind.gd strength(), stylised_b.gd light_environment): calm in the small hours,
// the afternoon breeze strongest. No CPU per instance: the phase comes from where a thing stands.
global uniform float kit_wind;
// where the wind blows to (world xz; east-north-east, the default of the plant shaders)
const vec2 WIND_DIR = vec2(0.82, 0.57);

// The slow gust over the city at a world point (0.1 to 1): neighbours share a gust, far apart they differ.
float wind_gust(vec3 wpos, float t) {
	return 0.55 + 0.45 * sin(t * 0.37 + wpos.x * 0.011 + wpos.z * 0.007);
}

// The wind strength now (the global, never negative).
float wind_now() {
	return max(kit_wind, 0.0);
}

// The horizon floor of the far rings (P2-554, game/world/systems/far_ring.gd): a flat disc of land under the camera
// out to a thousand kilometres, drawn at the far end of the depth range, so it is behind everything the city draws and
// shows only where nothing else stands below the horizon (past the skyline's 4 km, past the ground skirt, the band the
// camera's far plane cuts). Its colour is the far ground's, and the engine's own fog (the same haze as the city) turns
// it into the haze there, so the land reads as going on into the haze instead of the sky showing under the horizon.
// A stand-in for the region beyond the map (P2-039). It never stands over the camera: its height is the map's lowest
// ground or `under_m` under the camera, whichever is lower (a camera in a cut or a tunnel mouth sees no floor overhead).
shader_type spatial;
render_mode skip_vertex_transform, cull_disabled, diffuse_burley, specular_disabled, shadows_disabled;

uniform vec3 tint : source_color = vec3(0.62, 0.57, 0.47);
uniform float floor_y = 190.0;
uniform float under_m = 30.0;
// the depth it is drawn at (reversed z: 0 is the far plane); a surface farther than about 0.99 of the far plane may
// sort behind it, where the haze is whole
uniform float depth = 1e-7;

void vertex() {
	vec3 w = vec3(CAMERA_POSITION_WORLD.x + VERTEX.x, min(floor_y, CAMERA_POSITION_WORLD.y - under_m), CAMERA_POSITION_WORLD.z + VERTEX.z);
	vec4 v = VIEW_MATRIX * vec4(w, 1.0);
	VERTEX = v.xyz;
	NORMAL = normalize((VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
	POSITION = PROJECTION_MATRIX * v;
	POSITION.z = depth * POSITION.w;
}

void fragment() {
	ALBEDO = tint;
	ROUGHNESS = 1.0;
	SPECULAR = 0.0;
}

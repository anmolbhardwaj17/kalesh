// (P2-350) The folded shop rooms of the Chandni Chowk (game/world/kits/folded_rooms.gd): five panels behind a cut
// opening, each from its own cell of the trade's unfolded box net (game/world/kits/room_nets.gd: back; left | right;
// ceiling over floor), lit for real: the sun through the opening with the shell's shadow round it, the lamps of the
// street, the sky's fill only as far as it reaches in from the front (AO), and the shop's own tube light as emission
// (the street's fill by day, the night net at night). The props of a stand-in room (interior_rooms.gd PROPS) sample
// the old room photo through its pinhole, and so does every panel until the nets load after the city is ready (P2-355). Vertex data: CUSTOM0 = the point over the room box (x 0 left to 1 right,
// y 0 ceiling to 1 floor, z 0 front to 1 back) and the panel + 8 * room; UV the room's width and height, UV2.x its depth
// (metres).
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

global uniform float kit_night;
global uniform vec3 kit_room_day;
uniform sampler2DArray room_nets : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform float room_nets_on = 0.0;
// the old room photos (interior_images.gd: day 0..13, night 14..27) and their back wall rects, for the stand-in props
uniform sampler2DArray kit_rooms : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform float kit_rooms_on = 0.0;
uniform vec4 room_back[16];
// each room's first net layer (-1: none) and stand-in flags (1 the day net, 2 the night net)
uniform int net_base[16];
uniform int net_flags[16];
// (P2-466, look checks) --room-force=<room> draws that room's net in every folded shop (module_library.gd)
uniform int room_force = -1;
uniform sampler2D kit_noise : filter_linear_mipmap, repeat_enable;
// (P2-562) interior_rooms.gd ROOMS.size(): the night image of room r is layer r + ROOM_N (P2-466 added shoes as the
// fifteenth room and left 14 here, so every night room showed the previous room's night image; test_shop_hours.gd checks)
const int ROOM_N = 15;
const int PROP = 5;

varying vec3 r_h;
varying vec3 r_m;
varying flat int r_face;
varying flat int r_room;

void vertex() {
	r_h = CUSTOM0.xyz;
	int code = int(CUSTOM0.w + 0.5);
	r_face = code % 8;
	r_room = room_force >= 0 ? room_force : clamp(code / 8, 0, 15);
	// metres in the room: across from the left wall, up from the floor, in from the front
	r_m = vec3(r_h.x * UV.x, (1.0 - r_h.y) * UV.y, r_h.z * UV2.x);
	// a stand-in room's props only: the owner's net draws its room whole (until the nets load, P2-355, every room is
	// drawn from its old photo, the stand-in's own source: its props stand)
	if (r_face == PROP && room_nets_on > 0.5 && (net_flags[r_room] & 1) == 0) {
		VERTEX = vec3(0.0);
	}
}

float luma(vec3 c) {
	return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

// the place of a panel point in its layer of the net (room_nets.gd packing), clamped a texel inside its half
vec2 net_uv(int face, vec3 h) {
	float e = 1.0 / 1024.0;
	if (face == 0) {
		return clamp(h.xy, vec2(e), vec2(1.0 - e));
	}
	if (face == 1) {
		return vec2(clamp(h.z * 0.5, e, 0.5 - e), clamp(h.y, e, 1.0 - e));
	}
	if (face == 2) {
		return vec2(clamp(0.5 + (1.0 - h.z) * 0.5, 0.5 + e, 1.0 - e), clamp(h.y, e, 1.0 - e));
	}
	if (face == 3) {
		return vec2(clamp(h.x, e, 1.0 - e), clamp(h.z * 0.5, e, 0.5 - e));
	}
	return vec2(clamp(h.x, e, 1.0 - e), clamp(0.5 + (1.0 - h.z) * 0.5, 0.5 + e, 1.0 - e));
}

// the old photo's pinhole (surface_b.gdshaderinc room_uv, interior_rooms.gd photo_uv)
vec2 room_uv(vec3 h, vec4 B) {
	vec2 bs = max(B.zw - B.xy, vec2(0.05));
	vec2 c = B.xy / max(B.xy + vec2(1.0) - B.zw, vec2(1e-3));
	float r = max(bs.x, bs.y);
	vec2 b = B.xy + h.xy * bs;
	return c + (b - c) / (r + (1.0 - r) * h.z);
}

// the panel's own plane in metres (for the near detail)
vec2 plane_m(int face, vec3 m) {
	return face == 0 ? m.xy : (face <= 2 ? m.zy : m.xz);
}

void fragment() {
	float nt = smoothstep(0.25, 0.65, kit_night);
	int part = r_face == 0 ? 0 : (r_face <= 2 ? 1 : 2);
	int base = net_base[r_room];
	vec3 day = vec3(0.2, 0.18, 0.16);
	vec3 ngt = vec3(0.05, 0.045, 0.04);
	if (r_face == PROP || room_nets_on < 0.5) {
		// (the props of a stand-in room; and, P2-355, every panel while the nets still load after the city is ready: the
		// old photo through its pinhole, which the stand-in net is unfolded from, so the room never shows blank)
		if (kit_rooms_on > 0.5) {
			vec2 iu = clamp(room_uv(r_h, room_back[r_room]), vec2(0.002), vec2(0.998));
			day = texture(kit_rooms, vec3(iu, float(r_room))).rgb;
			ngt = nt > 0.001 ? texture(kit_rooms, vec3(iu, float(r_room + ROOM_N))).rgb : vec3(0.0);
		}
	} else if (base >= 0) {
		vec2 u = net_uv(r_face, r_h);
		day = texture(room_nets, vec3(u, float(base + part))).rgb;
		ngt = nt > 0.001 ? texture(room_nets, vec3(u, float(base + 3 + part))).rgb : vec3(0.0);
	}
	// toned into the street (a photo-real room in a flat street looks pasted): a little less saturation
	day = mix(vec3(luma(day)), day, 0.85);
	// (the night images share one orange grade; Delhi shops burn white tubes: pulled part way to neutral)
	ngt = mix(ngt, vec3(luma(ngt)), 0.3) * vec3(0.93, 1.0, 1.12);
	// the near detail: a fine grain over every panel, faded below about two pixels so it never sparkles
	vec2 pm = plane_m(r_face, r_m);
	float fw = max(fwidth(pm.x), fwidth(pm.y));
	float g1 = texture(kit_noise, pm * 0.37).r - 0.5;
	float g2 = texture(kit_noise, pm * 1.9 + vec2(0.31, 0.67)).r - 0.5;
	float grain = g1 * 0.09 + g2 * 0.07 * (1.0 - smoothstep(0.08, 0.3, fw));
	// wear with its cause: feet scuff the floor at the door line and dust gathers along the foot of every wall
	float scuff = 0.0;
	float foot = 0.0;
	if (r_face == 4) {
		scuff = (1.0 - smoothstep(0.1, 0.9, r_m.z)) * (0.5 + g1);
		float wall = min(min(r_m.x, UV.x - r_m.x), UV2.x - r_m.z);
		foot = 1.0 - smoothstep(0.0, 0.12, wall);
	} else if (r_face <= 2) {
		foot = 1.0 - smoothstep(0.0, 0.1, r_m.y);
	}
	vec3 alb = day * (1.0 + grain) * (1.0 - 0.14 * scuff) * (1.0 - 0.18 * foot);
	// the lowest shelves and the floor along the walls take the street's dust, a pale grey film in patches
	float low = r_face <= 2 ? 1.0 - smoothstep(0.25, 0.75, r_m.y) : (r_face == 4 ? foot : 0.0);
	float film = low * smoothstep(0.35, 0.65, texture(kit_noise, pm * 0.9 + vec2(0.13, 0.41)).r) * 0.16;
	alb = mix(alb, vec3(luma(alb)) * 0.9 + vec3(0.05, 0.045, 0.04), film);
	// the sky's fill reaches in from the open front: less of it deep in the room and in its corners (no sky inside)
	vec3 e = min(r_h, vec3(1.0) - r_h);
	float corner = r_face == PROP ? 1.0 : smoothstep(0.0, 0.08, min(min(e.x, e.y), r_face == 0 ? 1.0 : e.x + e.y));
	AO = mix(1.0, 0.38, r_h.z) * mix(0.72, 1.0, corner);
	AO_LIGHT_AFFECT = 0.0;
	ALBEDO = alb * 0.82 * (1.0 - 0.85 * nt);
	ROUGHNESS = r_face == 4 ? 0.55 + 0.25 * scuff : (r_face == PROP ? 0.6 : 0.85);
	SPECULAR = r_face == 4 ? 0.45 : 0.3;
	// the shop's own tube light: by day about the street's fill (a room is never brighter than the shaded wall round its
	// opening), darker toward the back and low down; at night the lit room by its night image
	float lamp = mix(1.0, 0.7, r_h.z) * mix(1.0, 0.8, r_h.y);
	vec3 own = alb * (kit_room_day * 0.55 + vec3(0.006, 0.0065, 0.007)) * lamp * (1.0 - nt);
	// (P2-435) at night the room is lit by its tubes on the jambs at the front: it falls off toward the back (to about a third
	// at the back wall) and a little toward the ceiling's far corners, so a lit shop reads deep, not as an evenly lit box
	// showing its whole inside (look-judge PD-01 b01_out_night); its front as bright as before (0.5)
	float reach = 1.0 - 0.65 * smoothstep(0.0, 1.0, r_h.z);
	vec3 night = ngt * (1.0 + grain) * (1.0 - 0.18 * foot) * 0.5 * reach;
	EMISSION = own + night * nt;
}

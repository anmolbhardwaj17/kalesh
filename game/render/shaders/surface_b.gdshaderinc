// The body of the stylised B surface shader (surface_b.gdshader), shared with the area kit shader (kit_b.gdshader,
// P2-010), which defines KIT: wear and wall colour from the MultiMesh custom data or the shell UV2, the kit's own
// layers and atlas picked by a part code. Without KIT the output is the signed look, unchanged.

// 0 masonry and plaster ("matte"), 1 asphalt and paving ("road"), 2 leaves and grass ("leaf"), 3 rolling shutter
uniform int surface_kind = 0;
uniform float roughness_base = 0.92;
uniform float detail = 1.0;
uniform float albedo_saturation = 1.0;
uniform float wear_scale = 0.0;
uniform vec3 backlight_tint = vec3(0.0);
uniform float tex_mix = 1.0;
// realistic layer (0 = off, the stylised_b look)
uniform float pbr = 0.0;
uniform float bump = 1.0;
uniform float mottle = 1.0;
uniform float wetness = 0.0;
uniform float dustiness = 0.0;
// calmer stylised B surfaces (P0-037; 0 keeps the P0-034 output, the realistic look leaves it at 0): softer plaster
// swirl and crack veins on dark walls and at eye height, faint tar lines on the asphalt, earth and dry grass on the
// bare ground between blocks (the realistic look has its own earth through pbr)
uniform float calm = 0.0;
uniform sampler2DArray tiles : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
#ifndef KIT
instance uniform float wear = 0.0;
#else
// area kits (P2-010, kit_b.gdshader): the kit's tiling layers and its trim and decal atlas; the wall colour and the
// wear of a module come from the MultiMesh custom data (0xRRGGBB, wear), of a shell from its UV2 (TECH.md "Rendering
// of the city": a per-instance uniform has room for about 4,096 instances only)
uniform sampler2DArray kit_tiles : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D kit_atlas : source_color, filter_linear_mipmap_anisotropic;
uniform vec3 kit_accents[8];
uniform int kit_accent_count = 1;
// (P2-103) the kit shader is three variants: the shells (kit_shell_b.gdshader, KIT_SHELL), the modules' close range
// surfaces (kit_surf_b.gdshader, KIT_SURF: the part code 13 quads, a surface of their own, module_mesh.gd mesh_split) and
// the rest of the modules (kit_b.gdshader). kit_shell is a constant, not a uniform, so each variant compiles only its
// own branches. Only the surfaces variant writes NORMAL: with SSAO on, Godot's depth prepass runs a shader that writes
// NORMAL for its normal buffer, and the one uber shader made every kit pixel pay most of its work twice (0.45 ms).
#ifdef KIT_SHELL
const bool kit_shell = true;
#else
const bool kit_shell = false;
#endif
uniform vec3 kit_shell_colour = vec3(0.78, 0.7, 0.58);
// sign boards (P2-048, tools/kits/make_signs.mjs): the kit's 2048 px sign atlas, its groups of cells (x, y, cell w, h in
// atlas fractions; columns and count), and the night (project global, set by the look: glow boxes and lamps emit)
uniform sampler2D kit_signs : source_color, filter_linear_mipmap_anisotropic;
// (P2-756) a kit's second sign atlas for one place (game/world/kits/sign_places.json, module_library.gd): boards whose
// world point lies in sign_place_box (x0, z0, x1, z1 world metres; an empty box: none) draw kit_signs_place, the same
// cells and trades as kit_signs with the place's names (the golden market fronts: Chandni Chowk, not Janpath)
uniform sampler2D kit_signs_place : source_color, filter_linear_mipmap_anisotropic;
uniform vec4 sign_place_box = vec4(0.0);
bool in_sign_place(vec3 p) {
	return p.x >= sign_place_box.x && p.x <= sign_place_box.z && p.z >= sign_place_box.y && p.z <= sign_place_box.w && sign_place_box.z > sign_place_box.x;
}
global uniform float kit_night;
// (P2-313) the shop hours (project global, stylised_b.gd light_environment): 0 while shops are open, rising through the
// evening to 1 at night, and 1 at dawn before they open
global uniform float kit_shut;
// signs on shell walls (P2-048 fix round 3): how thickly the kit's streets carry boards on walls with no modules (the
// side lanes and back walls of the galis, Paharganj and GB Road are wall to wall boards, Connaught Place has few), and
// the share of those boards that are lit boxes
uniform float shell_signs = 0.0;
uniform float shell_glow = 0.2;
// shop and window interiors (P2-056, game/world/kits/interior_rooms.gd): the owner's one-point perspective room images as
// one array (day layers 0..13, night 14..27), each room's back wall in its image, flags (1 lettered: never mirrored), and
// a switch (0 until the images are loaded, or for the cost A/B: the dark stand-in interior)
uniform sampler2DArray kit_rooms : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform vec4 room_back[16];
uniform int room_flags[16];
// (P2-320) the solid things on each shop room's floor (interior_rooms.gd PROPS): three boxes a room, x0 x1 z0 z1 in the
// room's frame, their top y in room_prop_top; and a debug pick of one room for every shop (--room-force, look checks)
uniform vec4 room_prop[48];
uniform vec4 room_prop_top[16];
uniform int room_force = -1;
uniform float kit_rooms_on = 0.0;
// (P2-562) interior_rooms.gd ROOMS.size(): the night image of room r is layer r + ROOM_N (P2-466 added shoes as the
// fifteenth room and left 14 here, so every night room showed the previous room's night image; test_shop_hours.gd checks)
const int ROOM_N = 15;
// the street's light for the rooms and the glass (P2-056 attempt 2, stylised_b.gd light_environment, linear): the fill
// light of the street (ambient and sky, its colour and level follow the time of day) and the sky low and high
global uniform vec3 kit_room_day;
global uniform vec3 kit_sky_low;
global uniform vec3 kit_sky_high;
// the owner's close range surfaces (P2-082, game/world/kits/kit_surfaces.gd): doors, shutters, gates, steps and wall
// faces as one array (layer per quad, part code 13), a switch (0 until loaded, or the A/B: the procedural stand-ins), and
// the kit's wall image for the close range detail on its plain walls (-1 none)
uniform sampler2DArray kit_surf : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform float kit_surf_on = 0.0;
// metres a tile of the kit's procedural brick layer spans: real 8.5 cm courses (P2-100, module_library.gd brick_tile)
uniform float kit_brick_tile = 0.96;
uniform int kit_wall_close = -1;
#ifdef SURF_SETS
// (P2-744) the scanned surface sets on the kit's walls (--surfaces=sets: the sets variants kit_sets_b and
// kit_shell_sets_b): x the set of the kit's plastered walls, y its second coat in patches (surface_sets.gd KIT_WALLS)
#include "res://render/shaders/surface_sets.gdshaderinc"
uniform ivec2 set_wall = ivec2(0, 4);
#endif
const vec4 SIGN_RECT[8] = vec4[](vec4(0.0, 0.0, 0.25, 0.0625), vec4(0.0, 0.3125, 0.25, 0.09375), vec4(0.0, 0.5, 0.25, 0.0625),
	vec4(0.0, 0.625, 0.25, 0.0625), vec4(0.0, 0.6875, 0.0625, 0.25), vec4(0.5, 0.6875, 0.125, 0.125), vec4(0.5, 0.8125, 0.125, 0.0625),
	vec4(0.0, 0.9375, 0.125, 0.0625));
const ivec2 SIGN_GRID[8] = ivec2[](ivec2(4, 20), ivec2(4, 8), ivec2(4, 8), ivec2(4, 4), ivec2(8, 8), ivec2(4, 4), ivec2(4, 8), ivec2(8, 8));
// (P2-362) a shop's signs name its room's trade (game/world/kits/board_trades.gd table): per room (16) and group (the
// fascia, flex and glow front boards; the blade's small boards) four ints, the count of the kit's cells such a sign may
// draw (0: none) and their cell numbers, six of 5 bits an int, lowest first (no loop: the kit shader is slow enough to
// compile already)
uniform int sign_trade[256];
// one of an entry's cells, the k-th with k = h times their count (h a bay hash in 0..1)
int sign_pick(int e, float h) {
	int k = int(h * float(sign_trade[e * 4]) * 0.9999);
	return (sign_trade[e * 4 + 1 + k / 6] >> (5 * (k % 6))) & 31;
}
// (P2-756) a front board's cell by its bay's place along the wall (k_ord, board_trades.gd bay_ordinal): the next bay
// takes the next cell of the trade's list, so two neighbouring shops of one trade never hang the same board
int sign_pick_ord(int e, float ord) {
	int n = sign_trade[e * 4];
	int k = int(mod(ord, float(n)));
	return (sign_trade[e * 4 + 1 + k / 6] >> (5 * (k % 6))) & 31;
}
// few and flat varyings (P2-010 perf: the module vertex stream is the main cost of the city): the wall colour and
// wear in one, the part code, colour mode and the two bay hashes in another; the world position and normal are
// rebuilt in fragment() from VERTEX and NORMAL
varying flat vec4 k_a;
varying flat vec4 k_b;
varying vec2 k_uv;
varying flat float k_rough;
// (P2-756) the bay's place along its wall plus a hash of the wall (board_trades.gd bay_ordinal): sign_pick_ord
varying flat float k_ord;
#endif

const int L_PLASTER = 0;
const int L_BRICK = 1;
const int L_CONCRETE = 2;
const int L_ASPHALT = 3;
const int L_PAVER = 4;
const int L_SHUTTER = 5;
// stand-in kit colours (sRGB) that pick a texture layer (game/scenes/standin/kit.gd)
const vec3 KIT_BRICK = vec3(0.561, 0.369, 0.271);
const vec3 KIT_PAVER = vec3(0.604, 0.553, 0.502);
// the bare ground boxes between blocks (builder.gd _ground)
const vec3 KIT_GROUND_A = vec3(0.612, 0.561, 0.471);
const vec3 KIT_GROUND_B = vec3(0.604, 0.541, 0.439);

#ifndef KIT
varying vec3 wpos;
varying vec3 wnrm;
#endif

vec3 to_linear(vec3 c) {
	return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}

float hash12(vec2 p) {
	vec3 p3 = fract(vec3(p.xyx) * 0.1031);
	p3 += dot(p3, p3.yzx + 33.33);
	return fract((p3.x + p3.y) * p3.z);
}

#ifdef KIT
// the kit shader reads its noise from a baked tiling square (tools/kits/make_noise.mjs: 64 noise cells; grey a 4 octave
// fbm with the same amplitudes, alpha one octave of value noise): one fetch instead of 16 or 4 hashes; the grime layer
// calls fbm five times and value noise four times a wall pixel (P2-010 perf)
uniform sampler2D kit_noise : filter_linear_mipmap, repeat_enable;

float vnoise(vec2 p) {
	return texture(kit_noise, p * (1.0 / 64.0)).a;
}

float fbm(vec2 p) {
	return texture(kit_noise, p * (1.0 / 64.0)).r;
}

// the light a lit room shows through its pane at night (P2-100, OWNER_EYE "night is not one colour"): per window a
// source (warm bulb, warm CFL or LED, a cool tube light, now and then a television's blue) and a level, as a colour
vec3 night_source(float h) {
	float k = fract(h * 7.31 + 0.37);
	// (P2-103: the cool tube a shade warmer and dimmer, so a tube lit room reads as a room in the night, not a pale blue
	// white pane: a 6500 K tube seen through glass and curtains from the street is a soft cool white)
	// (P2-664, owner 2026-11-28 "every window the same yellow": Delhi homes burn LED battens and tubes as much as warm
	// bulbs; a third cool white, a quarter neutral white, a quarter warm bulb, the rest warm CFL, a television's blue
	// and the odd dim night lamp; levels from 0.3 to 1, so no two neighbours glow alike)
	vec3 c = k < 0.3 ? vec3(0.78, 0.88, 0.95) : (k < 0.55 ? vec3(1.0, 0.9, 0.76) : (k < 0.8 ? vec3(1.0, 0.62, 0.32)
		: (k < 0.92 ? vec3(1.0, 0.78, 0.52) : (k < 0.97 ? vec3(0.42, 0.55, 0.9) : vec3(1.0, 0.55, 0.3)))));
	float lv = 0.45 + 0.55 * fract(h * 13.7);
	return c * (k < 0.97 ? lv : 0.25) * (k < 0.3 ? 0.85 : 1.0);
}

// (P2-664) the share of a building's windows lit at night (owner 2026-11-28: "almost every window is lit, the same on
// every floor"): by the night (0.12 at dusk's start, 0.45 at full night), by the building (`b`: some mostly dark, some
// mostly lit), by the floor (`f`: lit floors come in clusters, a whole floor dark or most of it lit) and by the use
// (`sm`: 1 a home, about 0.45 an office, dark late). Mean about 0.49 for homes at 22:00, a floor from 0.09 to 1.
float window_share(float b, float f, float sm) {
	return (0.14 + 0.4 * kit_night) * mix(0.45, 1.45, b) * mix(0.35, 1.55, f) * sm;
}

// the light across a lit pane (`q` 0..1 over the pane, v down): brightest high up round the room's lamp (a lit ceiling
// and back wall), falling off to the sides and the sill, with a darker band of furniture low down in some rooms
float pane_glow(vec2 q, float h) {
	float lx = 0.2 + 0.6 * fract(h * 23.1);
	float g = 0.3 + 0.7 * exp(-(pow(q.x - lx, 2.0) * 5.0 + pow(q.y - 0.12, 2.0) * 3.5));
	return g * (1.0 - 0.5 * smoothstep(0.6, 0.85, q.y) * step(0.45, fract(h * 5.3)));
}

// (P2-664) what hangs inside a pane (`q` 0..1 over it, v down; `h` the window's draw): answers the light's filter
// through it (rgb, linear factor) and how much of the pane it covers (a). An office (`office`): a roller blind let down
// to some height, vertical blinds part drawn, or tinted glass, all grey, white or beige. A home: a pair of cloth curtains
// in a muted colour, gathered unevenly to the sides with uneven folds and a gap, a single curtain pulled to one side,
// a thin net, or nothing. Cloth passes a soft dim share of the room's light; fine detail averages out under a pixel.
vec4 window_dress(float h, vec2 q, float fw, float detail_on, bool office) {
	float cs = fract(h * 41.7);
	float e = max(fw, 0.004);
	if (office) {
		int bc = int(fract(h * 11.9) * 2.999);
		vec3 bcol = bc == 0 ? vec3(0.62, 0.62, 0.6) : (bc == 1 ? vec3(0.66, 0.62, 0.55) : vec3(0.5, 0.52, 0.53));
		if (cs < 0.4) {
			// a roller blind let down to `lev` of the pane: an even translucent sheet, its bottom bar a dark line
			float lev = 0.25 + 0.7 * fract(h * 3.7);
			float cov = 1.0 - smoothstep(lev - e, lev + e, q.y);
			float bar = (1.0 - smoothstep(0.012 - e, 0.012 + e, abs(q.y - lev))) * detail_on;
			return vec4(bcol * (1.0 - 0.7 * bar), cov);
		} else if (cs < 0.75) {
			// vertical blinds, the slats turned part open (the light between them), drawn back from one side
			float drawn = fract(h * 5.3) * 0.6;
			bool left = fract(h * 9.1) > 0.5;
			float u = left ? q.x : 1.0 - q.x;
			float cov = smoothstep(drawn - e, drawn + e, u);
			float slat = mix(0.8, 0.55 + 0.45 * smoothstep(0.1, 0.35, abs(fract(q.x * 11.0) - 0.5)), detail_on);
			return vec4(bcol * slat, cov);
		}
		// tinted glass, no blind: the room behind a grey or bronze film (a negative cover: a film, not a cloth)
		return vec4(fract(h * 2.9) < 0.5 ? vec3(0.55, 0.6, 0.62) : vec3(0.62, 0.56, 0.48), -1.0);
	}
	int cp = int(fract(h * 11.9) * 5.999);
	// muted cloth of Delhi homes, washed and sun faded: dusty maroon, ochre, sage, faded blue, cream, old rose
	vec3 cc = cp == 0 ? vec3(0.5, 0.3, 0.27) : (cp == 1 ? vec3(0.66, 0.56, 0.38) : (cp == 2 ? vec3(0.48, 0.53, 0.43)
		: (cp == 3 ? vec3(0.44, 0.48, 0.56) : (cp == 4 ? vec3(0.8, 0.75, 0.64) : vec3(0.64, 0.5, 0.47)))));
	// cloth passes under half the light, the folds' backs a little more, their crowns less: uneven folds, closer where
	// the cloth is gathered
	float fq = 26.0 + 22.0 * fract(h * 2.3);
	float fold = 0.72 + 0.28 * sin(q.x * fq + 2.6 * sin(q.x * 6.3 + h * 9.0) + h * 20.0);
	fold = mix(1.0, fold, detail_on);
	vec3 cloth = cc * 0.48 * fold;
	if (cs < 0.45) {
		// a pair drawn to the sides, each gathered to its own width, a gap of room light between them; the top of the
		// gap a little narrower where the cloth hangs from the rod
		float cl = 0.1 + 0.35 * fract(h * 3.7);
		float cr = 0.1 + 0.35 * fract(h * 5.3);
		float sag = 0.05 * (1.0 - q.y);
		float cov = max(1.0 - smoothstep(cl + sag - e, cl + sag + e, q.x), smoothstep(1.0 - cr - sag - e, 1.0 - cr - sag + e, q.x));
		return vec4(cloth, cov);
	} else if (cs < 0.62) {
		// one curtain pulled most of the way to one side, its edge leaning where it was tucked
		float w = 0.3 + 0.45 * fract(h * 6.1);
		bool left = fract(h * 9.1) > 0.5;
		float u = left ? q.x : 1.0 - q.x;
		float edge = w + 0.08 * (q.y - 0.5);
		return vec4(cloth, 1.0 - smoothstep(edge - e, edge + e, u));
	} else if (cs < 0.76) {
		// a thin net across: the light comes through it whitened and softened
		return vec4(vec3(0.82, 0.8, 0.74) * mix(1.0, 0.88 + 0.12 * sin(q.x * 70.0 + h * 11.0), detail_on), 0.7);
	}
	return vec4(vec3(1.0), 0.0);
}

// a lit window at night (P2-052, WORLD_LOGIC.md 1: lit windows vary, not all at once; P2-100: a frame, a mullion and a
// transom, the light falling off across the pane, curtains, a blind or a sheer, and the source's colour, so a far
// window is not a flat cream slab): `h` the window's own draw, `b` a draw per building, `q` 0..1 over the pane (v
// down), `fw` how much of the pane a pixel spans (fine detail averages out once it is under a pixel). The share of lit
// windows is window_share (P2-664): by the night, the building `b`, the floor `f` and the use `sm` (under 0.9 an
// office: blinds and tinted glass, window_dress).
vec3 lit_window(float h, float b, float f, float sm, vec2 q, float fw) {
	if (kit_night <= 0.001) {
		return vec3(0.0);
	}
	float share = window_share(b, f, sm);
	if (h >= share) {
		return vec3(0.0);
	}
	vec3 light = night_source(h) * pane_glow(q, h);
	float detail_on = 1.0 - smoothstep(0.04, 0.12, fw);
	// (P2-664, owner 2026-11-28 "flat panels with even stripes, candy colours, lit like a sign") the window's
	// treatment by the building's use: an office keeps blinds and tinted glass, a home cloth curtains in muted colours,
	// gathered unevenly and partly open, the light through the cloth softer and dimmer than through the open glass
	vec4 tr = window_dress(h, q, fw, detail_on, sm < 0.9);
	light = mix(light, light * tr.rgb, abs(tr.a));
	// the frame round the pane, its mullion and transom (thin dark bars, averaged once under a pixel)
	float ed = min(min(q.x, 1.0 - q.x), min(q.y, 1.0 - q.y));
	float fr = max(1.0 - smoothstep(0.045 - fw, 0.045 + fw, ed), 1.0 - smoothstep(0.022 - fw, 0.022 + fw, abs(q.x - 0.5)));
	fr = max(fr, 1.0 - smoothstep(0.018 - fw, 0.018 + fw, abs(q.y - 0.3)));
	// capped gain (P2-052 round 2): the brightest pane peaks near 0.45 (night's exposure is 1.45 under the filmic curve)
	return light * (1.0 - 0.85 * fr) * 0.45 * kit_night;
}

// interior mapping (P2-056): `f` the point on the room's open front in metres (x right, y down), `r` the view ray in the
// same frame (z into the room), `size` the room in metres. Answers the ray's exit point from the room box over its size
// (0..1 each, z the depth).
vec3 room_hit(vec2 f, vec3 r, vec3 size) {
	vec3 p = vec3(f, 0.0);
	vec3 rr = vec3(abs(r.x) < 1e-4 ? 1e-4 : r.x, abs(r.y) < 1e-4 ? 1e-4 : r.y, max(r.z, 1e-4));
	vec3 tq = (step(vec3(0.0), rr) * size - p) / rr;
	float t = min(tq.x, min(tq.y, tq.z));
	return clamp((p + rr * t) / size, vec3(0.0), vec3(1.0));
}

// the face of the room box a hit lies on (P2-320): 0 a side wall, 1 the ceiling or the floor, 2 the back wall
// (P2-320) the view ray (origin `o` on the open front, direction `d`, both over the room's size) against room `room`'s
// prop boxes, each standing on the floor (y down to 1): answers the nearest hit before `tmax` as (t, the face's axis),
// or t = -1
vec2 room_props_hit(vec3 o, vec3 d, int room, float tmax) {
	vec2 best = vec2(-1.0, 0.0);
	vec3 inv = 1.0 / vec3(abs(d.x) < 1e-6 ? 1e-6 : d.x, abs(d.y) < 1e-6 ? 1e-6 : d.y, max(d.z, 1e-6));
	float tb = tmax;
	for (int j = 0; j < 3; j++) {
		vec4 b = room_prop[room * 3 + j];
		if (b.y - b.x < 0.01) {
			continue;
		}
		float top = room_prop_top[room][j];
		vec3 lo = vec3(b.x, top, b.z);
		vec3 hi = vec3(b.y, 1.0, b.w);
		vec3 t0 = (lo - o) * inv;
		vec3 t1 = (hi - o) * inv;
		vec3 tn = min(t0, t1);
		vec3 tf = max(t0, t1);
		float te = max(max(tn.x, tn.y), tn.z);
		float tx = min(min(tf.x, tf.y), tf.z);
		if (te <= tx && te >= -1e-4 && te < tb) {
			tb = te;
			best = vec2(max(te, 0.0), te == tn.x ? 0.0 : (te == tn.y ? 1.0 : 2.0));
		}
	}
	return best;
}

int room_face(vec3 h) {
	vec3 e = min(h, vec3(1.0) - h);
	return e.z <= min(e.x, e.y) ? 2 : (e.x <= e.y ? 0 : 1);
}

// (P2-320) a neighbouring pixel's ray (`f`, `r` in the frame of room_hit) on the plane of face `ax` of the hit `h`, over
// the room's size and not clamped: the texture gradient is taken on one face, so it never jumps where the box turns a
// corner (the old level from the front's texel rate smeared the side walls into streaks at a slant)
vec3 room_plane(vec2 f, vec3 r, vec3 size, int ax, vec3 h) {
	vec3 p = vec3(f, 0.0);
	vec3 m = ax == 0 ? vec3(1.0, 0.0, 0.0) : (ax == 1 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0));
	float rc = dot(r, m);
	rc = abs(rc) < 1e-5 ? (rc < 0.0 ? -1e-5 : 1e-5) : rc;
	float t = (dot(h * size, m) - dot(p, m)) / rc;
	return (p + r * t) / size;
}

// a hit in the room box to the room image, which is a one-point perspective view of the room through its open front.
// (P2-320) One pinhole camera for both axes: the vanishing point `c` where the margins round the back wall rect B
// put it, and one depth scale r (the back wall's share of the front, the larger of its two sides), so the floor, the
// ceiling and the side walls agree on depth. The old map scaled x and y by different depths (B is wider than tall in
// every image) and the floor slid against the walls as the eye moved: the owner's "the inside is going down". The
// front then fills the image across and crops the image's nearest floor and ceiling a little.
vec2 room_uv(vec3 h, vec4 B) {
	vec2 bs = max(B.zw - B.xy, vec2(0.05));
	vec2 c = B.xy / max(B.xy + vec2(1.0) - B.zw, vec2(1e-3));
	float r = max(bs.x, bs.y);
	vec2 b = B.xy + h.xy * bs;
	return c + (b - c) / (r + (1.0 - r) * h.z);
}
#else
float vnoise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
		mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
	float a = 0.5;
	float s = 0.0;
	for (int i = 0; i < 4; i++) {
		s += a * vnoise(p);
		p = p * 2.03 + vec2(17.1, 9.2);
		a *= 0.5;
	}
	return s;
}
#endif

float luma(vec3 c) {
	return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec4 layer(vec2 uv, float tile, int l) {
	return texture(tiles, vec3(uv / tile, float(l)));
}

// height of a texture layer sample for the bump (joints and cracks sit lower)
float theight(vec4 t) {
	return luma(t.rgb) * 0.7 - t.a * 0.5;
}

// a finer second sample of the same layer, so close surfaces hold detail (texel density about 3x)
vec4 fine(vec4 t, vec2 tuv, float tile, int l) {
	if (pbr <= 0.0) {
		return t;
	}
	vec4 f = layer(tuv + vec2(0.37, 0.61), tile * 0.31, l);
	return vec4(t.rgb * mix(1.0, clamp(luma(f.rgb) / max(luma(t.rgb), 0.02), 0.6, 1.5), 0.35), max(t.a, f.a * 0.6));
}

#ifdef KIT
// a room image at `iu` with an explicit level (P2-056 attempt 2): the level comes from the texel rate on the room's
// front, so the corners of the room box (where the hit jumps from wall to floor) never pick a garbage small mip (the
// thin dark seams), and a bias softens the image to about the street's detail, more toward the back
vec3 room_tex(int layer, vec2 iu, float lod) {
	return textureLod(kit_rooms, vec3(clamp(iu, vec2(0.002), vec2(0.998)), float(layer)), clamp(lod, 0.0, 7.0)).rgb;
}

// (P2-320) a room image at `iu` with explicit gradients (taken on the hit's own face, room_plane), filtered
// anisotropically: sharp along a side wall seen at a slant, no smear and no stepped seam where the faces meet
vec3 room_tex_grad(int layer, vec2 iu, vec2 gx, vec2 gy) {
	return textureGrad(kit_rooms, vec3(clamp(iu, vec2(0.002), vec2(0.998)), float(layer)), gx, gy).rgb;
}

// the room toned into the street (owner 2026-11-15: a photo-real room in a flat shell looks pasted): less saturation and
// contrast and darker toward the back (`z` the depth 0..1)
vec3 room_tone(vec3 c, float z) {
	float l = luma(c);
	c = mix(vec3(l), c, 0.8 - 0.2 * z);
	c = mix(c, vec3(0.55 * l + 0.03), 0.14 + 0.24 * z);
	return c * (1.0 - 0.42 * z);
}

// the street mirrored in shop and window glass (`rv` the reflected view ray, world): the sky above a skyline of the
// buildings across, their facades with rows of panes (a few lit at night), the street below; all in the street's own
// light, so the glass sits in the scene
vec3 street_mirror(vec3 rv, float nt) {
	float az = atan(rv.x, rv.z) * 9.0;
	float cell = floor(az);
	float line = 0.06 + 0.4 * hash12(vec2(cell, 3.7));
	// (P2-103: at night the mirrored sky is dimmed to the dark sky over a lit street; the night preset's horizon colour
	// made panes seen at a grazing angle pale blue white)
	vec3 sky = mix(kit_sky_low, kit_sky_high, clamp(rv.y * 1.6, 0.0, 1.0)) * (1.0 - 0.7 * nt);
	vec3 fac = kit_room_day * mix(0.35, 0.8, hash12(vec2(cell, 9.1)));
	float gy = rv.y * 16.0;
	float pane = step(0.25, fract(az * 4.0)) * step(fract(az * 4.0), 0.75) * step(0.35, fract(gy)) * step(fract(gy), 0.85);
	float lw = step(0.88, hash12(vec2(floor(az * 4.0), floor(gy)) + 5.3)) * nt;
	fac = mix(fac, fac * 0.5 + vec3(0.45, 0.3, 0.15) * lw * 0.18, pane);
	// (P2-103) at night the street the glass mirrors is lit by its lamps and shop fronts (warm white), so an unlit window
	// keeps a faint reflection instead of a black square
	vec3 street = kit_room_day * 0.3 + vec3(0.05, 0.042, 0.032) * nt;
	return rv.y > line ? sky : (rv.y > -0.03 ? fac : street);
}

// a painted leaf or shutter takes its bay's paint (P2-082): the image's coloured paint swung toward the bay accent or one of
// the paints Delhi doors and shutters wear (green, blue, maroon, brown, grey, cream), its bare wood, rust and steel
// kept; one leaf in four keeps the photo's own paint. `t` the image texel, `bh` the bay's draw.
vec3 surf_paint(vec3 col, vec3 t, int lay, float bh, vec3 acc) {
	if (lay == 4 || lay == 5) {
		// (P2-100) a shutter is repainted per bay as the far shells' shutters are: bare galvanised grey or one of the dull
		// paints Delhi shutters carry, over the image's light, ribs, dents and rust, with a quarter of the photo's own
		// colour (its cream paint on every close shutter made a street of identical shutters beside the shells' paints)
		float hs = fract(bh * 17.3);
		int sp = int(fract(bh * 37.1) * 3.999);
		vec3 sc = hs < 0.45 ? vec3(0.5, 0.51, 0.5) : (sp == 0 ? vec3(0.34, 0.43, 0.52) : (sp == 1 ? vec3(0.37, 0.45, 0.37)
			: (sp == 2 ? vec3(0.46, 0.37, 0.3) : vec3(0.58, 0.55, 0.45))));
		float sm = luma(textureLod(kit_surf, vec3(0.5, 0.5, float(lay)), 10.0).rgb);
		return mix(to_linear(sc) * clamp(luma(col) / max(sm, 0.02), 0.2, 1.8), col, 0.25 + 0.2 * step(0.85, hs));
	}
	float mx = max(t.r, max(t.g, t.b));
	float sat2 = (mx - min(t.r, min(t.g, t.b))) / max(mx, 0.02);
	int pk = int(fract(bh * 11.7) * 6.999);
	vec3 pc = pk == 0 ? acc : (pk == 1 ? vec3(0.16, 0.32, 0.22) : (pk == 2 ? vec3(0.2, 0.3, 0.48) : (pk == 3 ? vec3(0.42, 0.12, 0.1)
		: (pk == 4 ? vec3(0.34, 0.22, 0.13) : (pk == 5 ? vec3(0.45, 0.45, 0.43) : vec3(0.75, 0.7, 0.58))))));
	pc = to_linear(pc);
	float swing = (lay == 0 ? 0.3 : (lay >= 4 ? 0.45 : 0.92)) * smoothstep(0.08, 0.3, sat2) * step(0.25, fract(bh * 3.7));
	return mix(col, luma(t) * pc / max(luma(pc), 0.05), swing);
}

// the procedural stand-in of a surface layer (P2-082: no image yet, or the A/B): its main colour
vec3 surf_standin(int l) {
	return l <= 1 ? vec3(0.32, 0.2, 0.13) : (l == 2 ? vec3(0.22, 0.3, 0.24) : (l == 3 ? vec3(0.42, 0.45, 0.45)
		: (l <= 5 ? vec3(0.45, 0.42, 0.33) : (l == 6 ? vec3(0.12, 0.11, 0.1) : (l <= 8 ? vec3(0.5, 0.47, 0.42) : vec3(0.08))))));
}

// a bump from a height (metres) by screen derivatives (Mikkelsen 2010) on the world normal `n`, faded with distance
vec3 surf_bump(vec3 n, vec3 wp, float h, float k) {
	vec3 dpx = dFdx(wp);
	vec3 dpy = dFdy(wp);
	vec3 r1 = cross(dpy, n);
	vec3 r2 = cross(n, dpx);
	float det = dot(dpx, r1);
	vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
	return abs(det) > 1e-12 ? normalize(abs(det) * n - grad * k) : n;
}
#endif

#ifdef KIT
// the roughness of a module's part (P2-103, k_rough): from its part code, flags, glass share and layer (the vertex data),
// raised by its wear as the fragment's wear raises it; `vert` a wall (not a top). P2-104: only the close range surfaces
// (KIT_SURF, a layer per bay) work it out here; every other module part reads it from UV2 (module_mesh.gd part_rough,
// the same table: change both)
float part_rough(vec4 a, vec4 b, vec4 c, bool vert) {
	float kr = 0.92;
	float kk = 1.0;
	int kc = int(b.x + 0.5);
	float w = a.a;
	if (w >= 2.0) {
		w -= 2.0 * floor(w * 0.5);
	}
	if (kc == 13) {
		int l1 = int(c.r * 255.0 + 0.5);
		int l2 = int(c.g * 255.0 + 0.5);
		float b2 = hash12(vec2(b.z + dot(a.rgb, vec3(3.1, 5.7, 7.3)), b.w + w * 13.0) * 57.3 + 1.7);
		int ly = (l2 != 255 && b2 < c.b) ? l2 : l1;
		kr = ly == 3 ? 0.3 : ((ly == 2 || ly == 4 || ly == 5 || ly == 6 || ly == 13) ? 0.55 : 0.82);
		kk = 0.35;
	} else if (kc <= 7) {
		kr = kc == 6 ? 0.1 : (kc == 4 ? 0.55 : (kc == 5 ? 0.75 : (kc == 2 ? 0.82 : 0.92)));
		kk = kc == 6 ? 0.25 : 1.0;
	} else if (kc == 8) {
		kr = 0.5;
		kk = 0.5;
	} else if (kc == 9) {
		kr = 0.8;
		kk = 0.5;
	} else if (kc == 10) {
		int f = int(c.b * 255.0 + 0.5);
		kr = (f & 64) != 0 ? 0.25 : ((f & 8) != 0 ? 0.4 : ((f & 32) != 0 ? 0.3 : ((f & 2) != 0 ? 0.25 : ((f & 17) == 1 ? 0.92 : ((f & 16) != 0 ? 0.55 : 0.65)))));
		kk = ((f & 16) != 0 || (f & 17) == 1) ? 1.0 : 0.2;
	} else if (kc == 12) {
		kr = mix(0.85, 0.08, c.b);
		kk = 0.0;
	} else {
		kr = 1.0;
		kk = 0.3;
	}
	return mix(kr, 1.0, clamp(w * wear_scale, 0.0, 1.0) * kk * 0.3 * (vert ? 1.0 : 0.5));
}

// (P2-313) A shop's hours: shop_hours.gdshaderinc (shared with the sign pools, sign_pool.gdshader)
const float SHUT_TOP = 2.33;
const float SHUT_FOOT = 0.18;
#include "res://render/shaders/shop_hours.gdshaderinc"

// (P2-562) the far shells' ground floor bays (no module stands there: the backs and sides of the blocks, the walls past
// the modules' reach) keep the shop hours too: a bay of `bay_u` (the facade UV across, one per bay) on the wall of tint
// `tint` is open by day but for one in five (a godown, a shop shut that day), closes through the evening at its own point
// as the shops do (shop_shut), a few stay open at night (the share of a shop with no trade, by the kit's shop_late) and
// open again through the morning. The drum the shutter rolls into fills the band above SHELL_DRUM.
const float SHELL_DRUM = 0.69;
bool shell_bay_open(float bay_u, vec3 tint) {
	vec2 c = vec2(floor(bay_u) * 1.37 + 0.5, dot(tint, vec3(29.0, 47.0, 13.0)));
	float h1 = hash12(c * 0.71 + vec2(11.3, 4.7));
	float h2 = hash12(c * 0.43 + vec2(2.9, 17.1));
	float h3 = hash12(c * 0.29 + vec2(23.5, 8.3));
	if (h1 < 0.2) {
		return false;
	}
	float t0 = 0.05 + 0.85 * h2;
	if (kit_shut > 1.0) {
		return smoothstep(t0, t0 + 0.05, kit_shut - 1.0) < 0.5;
	}
	return step(0.2 * shop_late, h3) * smoothstep(t0, t0 + 0.05, kit_shut) < 0.5;
}
#include "res://render/shaders/goods_b.gdshaderinc"
#endif

void vertex() {
#ifndef KIT
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wnrm = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
#else
	k_uv = UV;
	if (kit_shell) {
		float t = UV2.x;
		vec3 tint = t > 0.5 ? vec3(floor(t / 65536.0), mod(floor(t / 256.0), 256.0), mod(t, 256.0)) / 255.0 : kit_shell_colour;
		k_a = vec4(tint, UV2.y);
		k_b = vec4(0.0, 1.0, 0.0, 0.0);
		k_ord = 0.0;
	} else {
		// one draw per bay (the instance's origin): accent colour and sign board cell
		vec3 o = MODEL_MATRIX[3].xyz;
		float v1 = hash12(floor(o.xz * 4.0) * 0.37 + vec2(0.5));
		float v2 = hash12(floor(o.xz * 4.0) * 0.23 + vec2(floor(o.y * 2.0) * 1.7, 3.1));
		k_a = INSTANCE_CUSTOM;
		k_b = vec4(UV2.x, UV2.y, v1, v2);
		// (P2-756) the bay's place along its wall: its origin over the bay width (a module is a 3 m bay in its frame) on
		// the wall's direction, plus 0 to 59 by the wall line (board_trades.gd bay_ordinal mirrors it)
		vec2 ax = MODEL_MATRIX[0].xz;
		float aw = max(length(ax), 1e-4);
		vec2 al = ax / aw;
		float wall = floor(dot(o.xz, vec2(-al.y, al.x)) * 0.5);
		k_ord = floor(dot(o.xz, al) / (3.0 * aw) + 0.5) + floor(hash12(vec2(wall, floor(atan(al.y, al.x) * 8.0))) * 60.0);
#ifndef KIT_SURF
		// (P2-350) a shop drawn as a real folded room (its room code carries ROOM_FOLD, game/world/kits/folded_rooms.gd):
		// the module's interior mapped room quad goes, the recess and its box room stand behind the opening instead
		if (UV2.x > 11.9 && UV2.x < 12.1 && INSTANCE_CUSTOM.a >= 2.0 * float(ROOM_FOLD + 1)) {
			VERTEX = vec3(0.0);
		}
#endif
#ifdef KIT_SURF
		// (P2-313) the part of a shop's rolling shutter let down under its drum (kit_surfaces.gd paint flag 4): its foot
		// drops to the step and its top takes the image's upper ribs as the shop shuts (the foot's v is the image's 0.97)
		if ((int(COLOR.a * 255.0 + 0.5) & 4) != 0) {
			float sh = shop_shut(o, INSTANCE_CUSTOM.a);
			if (UV.y > 0.965) {
				VERTEX.y = mix(VERTEX.y, SHUT_FOOT, sh);
			} else {
				k_uv.y = mix(UV.y, 0.97 - min((SHUT_TOP - SHUT_FOOT) / 1.75, 0.94), sh);
			}
		}
#else
		// (P2-313) goods out front (module_mesh.gd SPILL_FLAG on the colour mode) go in when the shop is shut
		if (UV2.y >= 7.5) {
			k_b.y -= 8.0;
			if (shop_shut(o, INSTANCE_CUSTOM.a) > 0.5) {
				VERTEX = vec3(0.0);
			}
		}
		// (P2-313 round 2) a shop's front board (a board part, not a vertical one) goes dark at night while its shop is
		// shut (shop_hours.gdshaderinc board_dark): +16 on the colour mode tells the fragment
		if (kit_night > 0.001 && UV2.x > 9.9 && UV2.x < 10.5 && int(COLOR.r * 255.0 + 0.5) != 4 && board_dark(o, INSTANCE_CUSTOM.a)) {
			// (P2-781) a board lit by its own lamps (flags 4 lit, 8 lamp head) may keep them on after the shutter
			bool lamp = (int(COLOR.b * 255.0 + 0.5) & 12) != 0;
			if (!(lamp && lamp_kept(o))) {
				k_b.y += 16.0;
			}
		}
#endif
	}
#ifdef KIT_SURF
	k_rough = part_rough(k_a, k_b, COLOR, abs(NORMAL.y) < 0.7);
#else
	// (P2-104) the part's roughness and wear share, baked into the fraction of UV2 (module_mesh.gd part_rough)
	if (kit_shell) {
		k_rough = 0.92;
	} else {
		float w = k_a.a;
		w -= 2.0 * floor(w * 0.5);
		k_rough = mix(fract(UV2.y) * (1.0 / 0.45), 1.0, clamp(w * wear_scale, 0.0, 1.0) * fract(UV2.x) * (0.3 / 0.45) * (abs(NORMAL.y) < 0.7 ? 1.0 : 0.5));
	}
#endif
#endif
}

// (P2-781) A shop's board lamps burn warm or cool white by its trade (interior_rooms.gd ROOMS): chemists, hardware,
// offices, phone shops and utensil shops fit cool white LED or CFL heads, the rest warm halogen or filament bulbs; a bay
// with no room by its draw. 1 cool, 0 warm.
float lamp_cool(int room, float hv) {
	if (room < 0 || room >= 15) {
		return step(0.62, hv);
	}
	return (room == 1 || room == 4 || room == 8 || room == 9 || room == 13) ? 1.0 : 0.0;
}

void fragment() {
#ifdef KIT
	vec3 wpos = (INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz;
	vec3 wnrm = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz);
	vec3 k_tint = k_a.rgb;
	float wear = k_a.a;
	// a module's custom data carries its room with the wear (interior_rooms.gd encode: wear + 2 (room + 1))
	int k_room = -1;
	if (!kit_shell && wear >= 2.0) {
		float rr = floor(wear * 0.5);
		wear -= 2.0 * rr;
		k_room = int(rr) - 1;
		k_room = k_room >= ROOM_FOLD ? k_room - ROOM_FOLD : k_room;
	}
	float k_code = k_b.x;
	float k_mode = k_b.y;
	// (P2-313 round 2) a shop's front board over a shut shop (vertex(): +16 on the mode): its light is off
	bool k_dark = k_mode > 15.5;
	if (k_dark) {
		k_mode -= 16.0;
	}
	float k_var = k_b.z;
	float k_var2 = k_b.w;
#endif
	vec3 srgb = COLOR.rgb;
	int sk = surface_kind;
	float metal = 0.0;
#ifdef KIT
	int code = int(k_code + 0.5);
#ifdef KIT_SURF
	// (every quad of this variant is a close range surface: the constant prunes the other branches)
	code = 13;
#endif
	int mode = int(k_mode + 0.5);
	vec3 emit = vec3(0.0);
	float kg = 1.0;
	// the specular level (P2-103: module glass draws its own mirrored street; the engine's sky reflection on top made panes
	// seen at a grazing angle pale blue white at night)
	float kspec = 0.4;
	vec3 tint = dot(k_tint, vec3(1.0)) > 0.001 ? k_tint : kit_shell_colour;
	int na = max(kit_accent_count, 1);
	vec3 acc = kit_accents[int(k_var * 7.999) % na];
	vec3 acc2 = kit_accents[int(k_var2 * 7.999) % na];
	// a sign drawn on a shell wall (fix round 3): its group (-1 none), its place in the cell (v down), the cell hash, the
	// size of the board against the bay (for the texture gradient), how strongly it shows, and the shade under a board
	int s_grp = -1;
	vec2 s_q = vec2(0.0);
	float s_hash = 0.0;
	vec2 s_scale = vec2(1.0);
	float s_fade = 0.0;
	float s_under = 0.0;
	bool s_shut = false;
	int s_cell = -1;
	vec2 s_dkx = dFdx(k_uv);
	vec2 s_dky = dFdy(k_uv);
	// a closed shutter on a far shell (P2-095): its place on the owner's ribbed shutter image (x < 0: none), the image
	// UV's screen gradients, its bay draw and paint
	vec2 sh_uv = vec2(-1.0);
	vec2 sh_dx = vec2(0.0);
	vec2 sh_dy = vec2(0.0);
	float sh_h = 0.0;
	vec3 sh_acc = vec3(0.5);
	if (kit_shell) {
		// far shells: windows and shop openings drawn from the facade UV where no module stands (bays across, floors up)
		bool up = abs(wnrm.y) > 0.7;
		// the bay's width and the floor's height in metres, from how fast the facade UV runs along the wall
		vec3 tng = normalize(cross(vec3(0.0, 1.0, 0.0), wnrm) + vec3(1e-5, 0.0, 0.0));
		float alongw = dot(wpos, tng);
		float bay_m = clamp(length(vec2(dFdx(alongw), dFdy(alongw))) / max(length(vec2(s_dkx.x, s_dky.x)), 1e-6), 1.6, 14.0);
		float flr_m = clamp(length(vec2(dFdx(wpos.y), dFdy(wpos.y))) / max(length(vec2(s_dkx.y, s_dky.y)), 1e-6), 2.4, 6.0);
		// (the facade UV may run against the wall's tangent: then a picture on it runs the other way)
		bool u_back = dFdx(alongw) * s_dkx.x + dFdy(alongw) * s_dky.x < 0.0;
		if (up) {
			code = 3;
			srgb = mix(tint, vec3(0.6, 0.58, 0.55), 0.6);
		} else if (k_uv.x > 0.0 || k_uv.y > 0.0) {
			float fu = fract(k_uv.x);
			float fv = fract(k_uv.y);
			if (k_uv.y >= 1.0 && fu > 0.32 && fu < 0.68 && fv > 0.26 && fv < 0.74) {
				code = 11;
				srgb = vec3(0.24, 0.23, 0.22);
				mode = 0;
				// far windows light up at night: a draw per window (bay and floor) and per building (its wall colour)
				float wh = hash12(floor(k_uv) + vec2(3.1, 7.7));
				// (P2-100) the pane's own frame, v down, and how much of it one pixel spans
				vec2 wq = vec2((fu - 0.32) / 0.36, 1.0 - (fv - 0.26) / 0.48);
				float wfw = max(length(vec2(s_dkx.x, s_dky.x)) / 0.36, length(vec2(s_dkx.y, s_dky.y)) / 0.48);
				float wb = hash12(tint.rg * 97.0 + tint.b * 13.0);
				emit = lit_window(wh, wb, hash12(vec2(floor(k_uv.y) * 1.73, wb * 31.0) + 2.9), 1.0, wq, wfw);
				if (kit_night > 0.001 && emit.r + emit.g + emit.b <= 0.0) {
					// (P2-669, from P2-664: unlit far windows read as flat black squares) an unlit pane keeps a little of
					// the night sky dome and the city's glow in its glass, more at a glancing look and on its upper part,
					// a draw per window for the curtain or the dust behind it
					vec3 gvd = normalize(wpos - CAMERA_POSITION_WORLD);
					vec3 grv = reflect(gvd, wnrm);
					float gfr = 0.25 + 0.6 * pow(1.0 - clamp(dot(-gvd, wnrm), 0.0, 1.0), 3.0);
					vec3 gsky = mix(kit_sky_low, kit_sky_high, clamp(grv.y * 1.6, 0.0, 1.0));
					// (kept under a faint cap: brighter, a dark pane read as a lit cool window)
					emit = min(gsky * gfr * (1.0 - 0.45 * clamp(wq.y, 0.0, 1.0)) * (0.55 + 0.9 * fract(wh * 53.1)) * 3.5, vec3(0.022, 0.024, 0.03)) * kit_night;
				}
				if (kit_rooms_on > 0.5 && kit_night < 0.65 && length(VERTEX) < 140.0) {
					// (P2-056 attempt 2) by day a lived-in room behind the far pane, a home or an office, about one in
					// eight dark, in the street's light with the street mirrored in the glass, as the modules' windows
					float wsz = 0.36 * bay_m;
					float hsz = 0.48 * flr_m;
					vec3 rsz = vec3(bay_m, flr_m, 3.5);
					vec2 fq = vec2(0.32 * bay_m + (fu - 0.32) / 0.36 * wsz, (1.0 - fv) * flr_m);
					// (the facade UV may run against the wall's tangent: then the room's x runs the other way)
					if (u_back) {
						fq.x = bay_m - fq.x;
					}
					vec3 vd = normalize(wpos - CAMERA_POSITION_WORLD);
					vec3 rd = vec3(dot(vd, tng), -vd.y, -dot(vd, wnrm));
					vec3 hh = room_hit(fq, rd, rsz);
					if (wh > 0.5) {
						hh.x = 1.0 - hh.x;
					}
					int wroom = fract(wh * 17.3) < 0.62 ? 5 : 8;
					float lod = 0.5 * log2(max(abs(s_dkx.x * s_dky.y - s_dkx.y * s_dky.x) * 1048576.0, 1e-6)) + 0.2 + 0.6 * hh.z;
					vec3 rc = room_tone(room_tex(wroom, room_uv(hh, room_back[wroom]), lod), hh.z);
					float dk = step(0.875, fract(wh * 29.1));
					vec3 rin = rc * (kit_room_day * 1.0 + vec3(0.012)) * (1.0 - dk);
					// a curtain drawn to one side or both in half the homes (the module windows' colours, kept dim)
					float cs = fract(wh * 41.7);
					float cu = (fu - 0.32) / 0.36;
					float cov = cs < 0.5 ? max(step(cu, 0.18 + 0.2 * cs), step(1.0 - 0.3 * cs, cu)) : 0.0;
					rin = mix(rin, to_linear(cs < 0.25 ? vec3(0.55, 0.2, 0.15) : vec3(0.62, 0.55, 0.42)) * kit_room_day * 0.9, cov);
					float cv = clamp(dot(-vd, wnrm), 0.0, 1.0);
					float fg = clamp(0.05 + 0.95 * pow(1.0 - cv, 4.0), 0.0, 0.92);
					vec3 wday = rin * (1.0 - fg) + street_mirror(reflect(vd, wnrm), 0.0) * fg;
					float dayw = 1.0 - smoothstep(0.25, 0.65, kit_night);
					emit = mix(emit, wday, dayw);
					srgb = mix(srgb, vec3(0.1), dayw);
				}
			} else if (k_uv.y < 1.0 && fu > 0.12 && fu < 0.88 && fv > 0.04 && fv < 0.78 && shell_bay_open(k_uv.x, k_tint) && fv < SHELL_DRUM
				&& kit_rooms_on > 0.5 && length(VERTEX) < 140.0) {
				// (P2-562) a shell's ground floor bay open by the shop hours (shell_bay_open): the shutter rolled up into its
				// drum (the band above) and the shop room behind the opening, by day in the street's light, at night lit by
				// its own tubes (look-judge PD-01 b02_in_day: every shutter of a shell wall was down at midday)
				code = 11;
				mode = 0;
				// (a nominal bay and floor for the room box: the sizes from the screen derivatives step in 2 x 2 pixel blocks at a
				// slant and the room broke into jagged streaks along the wall)
				float ow = 0.76 * 3.0;
				float oh = (SHELL_DRUM - 0.04) * 3.3;
				vec3 rsz = vec3(ow, oh, min(4.2, 1.6 * ow));
				vec2 fq = vec2((fu - 0.12) / 0.76 * ow, (SHELL_DRUM - fv) * 3.3);
				if (u_back) {
					fq.x = ow - fq.x;
				}
				vec3 vd = normalize(wpos - CAMERA_POSITION_WORLD);
				vec3 hh = room_hit(fq, vec3(dot(vd, tng), -vd.y, -dot(vd, wnrm)), rsz);
				float sh = hash12(vec2(floor(k_uv.x) * 2.3 + 1.1, dot(k_tint, vec3(41.0, 23.0, 7.0))));
				if (sh > 0.5) {
					hh.x = 1.0 - hh.x;
				}
				// a shop trade by the bay's draw (interior_rooms.gd ROOMS without home 5, hotel desk 6 and office 8)
				int pick = int(fract(sh * 13.7) * 11.999);
				int sroom = pick < 5 ? pick : (pick == 5 ? 7 : pick + 3);
				// (the image's texel rate on the opening, the opening 0.76 of the bay's UV across and its share of the floor up,
				// by the faster axis: at a slant along the wall the slower one left the side walls in streaks)
				float lod = log2(max(max(length(vec2(s_dkx.x, s_dky.x)) / 0.76, length(vec2(s_dkx.y, s_dky.y)) / (SHELL_DRUM - 0.04)) * 1024.0, 1e-6)) + 0.5 * hh.z
					+ 3.0 * (1.0 - smoothstep(0.12, 0.45, dot(-vd, wnrm)));
				// (seen along the wall the room's side wall runs out to streaks: a glancing look takes a soft room instead)
				vec2 riu = room_uv(hh, room_back[sroom]);
				float snt = smoothstep(0.25, 0.65, kit_night);
				vec3 sday = snt < 0.999 ? room_tone(room_tex(sroom, riu, lod), hh.z) : vec3(0.0);
				vec3 sngt = snt > 0.001 ? room_tone(room_tex(sroom + ROOM_N, riu, lod), 0.0) : vec3(0.0);
				sngt = mix(sngt, vec3(luma(sngt)), 0.3) * vec3(0.93, 1.0, 1.12);
				// (at night the tubes at the front: it falls off toward the back as the folded rooms do, room_b.gdshader reach)
				emit = mix(sday * (kit_room_day * 1.3 + vec3(0.012, 0.013, 0.014)), sngt * 0.5 * (1.0 - 0.65 * smoothstep(0.0, 1.0, hh.z)), snt);
				srgb = vec3(0.04);
			} else if (k_uv.y < 1.0 && fu > 0.12 && fu < 0.88 && fv > 0.04 && fv < 0.78) {
				// a closed rolling shutter: bare galvanised grey, or painted in one of the kit's accents (by bay); (P2-562) an
				// open bay keeps only its drum, the image's housing band
				bool drum = shell_bay_open(k_uv.x, k_tint) && kit_rooms_on > 0.5 && length(VERTEX) < 140.0;
				code = 4;
				float hs0 = hash12(vec2(floor(k_uv.x) * 1.7 + 3.0, dot(k_tint, vec3(37.0, 59.0, 11.0))));
				// (the paints Delhi shutters carry: grey blue, dull green, brown, cream; never a bright accent)
				int sp = int(hs0 * 37.0) % 4;
				vec3 sacc = sp == 0 ? vec3(0.34, 0.43, 0.52) : (sp == 1 ? vec3(0.37, 0.45, 0.37) : (sp == 2 ? vec3(0.46, 0.37, 0.3) : vec3(0.58, 0.55, 0.45)));
				srgb = hs0 < 0.45 ? vec3(0.5, 0.51, 0.5) : sacc;
				mode = 0;
				// (P2-095) the owner's ribbed shutter image over the whole shutter (its housing band at the top, the
				// bottom rail and lock at the foot), in the bay's paint, so a far street matches the close shutters
				float su0 = (fu - 0.12) / 0.76;
				sh_uv = vec2(u_back ? 1.0 - su0 : su0, drum ? 0.015 + 0.08 * (0.78 - fv) / (0.78 - SHELL_DRUM) : 0.97 * (1.0 - (fv - 0.04) / 0.74) + 0.015);
				sh_dx = vec2(s_dkx.x / 0.76, s_dkx.y * (drum ? 0.08 / (0.78 - SHELL_DRUM) : 1.31));
				sh_dy = vec2(s_dky.x / 0.76, s_dky.y * (drum ? 0.08 / (0.78 - SHELL_DRUM) : 1.31));
				sh_h = hs0;
				sh_acc = hs0 < 0.45 ? vec3(0.5, 0.51, 0.5) : sacc;
			} else {
				srgb = tint;
				if (k_uv.y >= 1.0 && kit_night > 0.001) {
					// (P2-664, owner 2026-11-28 "the lit windows light nothing around them") a lit window's light on its own
					// wall: a soft spill on the sill and the wall under it, a little round the frame, in its source's colour
					float sw = hash12(floor(k_uv) + vec2(3.1, 7.7));
					float sb = hash12(tint.rg * 97.0 + tint.b * 13.0);
					if (sw < window_share(sb, hash12(vec2(floor(k_uv.y) * 1.73, sb * 31.0) + 2.9), 1.0)) {
						float dx = max(abs(fu - 0.5) - 0.18, 0.0);
						float d = length(vec2(dx, max(0.26 - fv, 0.0) * 1.3 + max(fv - 0.74, 0.0) * 3.0));
						emit = night_source(sw) * to_linear(tint) * exp(-d * 10.0) * 0.14 * kit_night;
					}
				}
			}
			float sdist = length(VERTEX);
			if (shell_signs > 0.001 && sdist < 120.0 && k_uv.y >= 0.0) {
				// boards, lettering and notices where a street has them: one hash set per bay and floor of this wall
				float sseed = dot(k_tint, vec3(91.0, 53.0, 17.0)) + floor(wnrm.x * 3.0 + 0.5) * 7.0 + floor(wnrm.z * 3.0 + 0.5) * 13.0;
				vec2 hk = vec2(floor(k_uv.x) + sseed, floor(k_uv.y) * 3.7 + sseed * 0.37);
				float h1 = hash12(hk);
				float h2 = hash12(hk + 17.3);
				float h3 = hash12(hk + 41.9);
				float xm = (fu - 0.5) * bay_m;
				float ym = fv * flr_m;
				s_fade = 1.0 - smoothstep(85.0, 120.0, sdist);
				if (k_uv.y < 1.0) {
					// over the shutter: a painted board or a lit box, as wide as the space under the floor band allows
					float bh = min(min(bay_m * 0.86, 2.7) * 0.25, flr_m * 0.22 - 0.1);
					float bw = bh * 4.0;
					float by0 = 0.78 * flr_m + 0.06;
					vec2 q = vec2(xm / bw + 0.5, 1.0 - (ym - by0) / bh);
					// lettering painted on the shutter, and a poster or two pasted low on it
					float lw = min(bay_m * 0.66, 2.3);
					vec2 ql = vec2(xm / lw + 0.5, 1.0 - (ym - (0.4 * flr_m - lw * 0.125)) / (lw * 0.25));
					vec2 qp = vec2((xm - (h3 - 0.5) * bay_m * 0.3) / 0.7 + 0.5, 1.0 - (ym - 0.55) / 0.35);
					// paper on the pier between two bays (a bay boundary inside the wall)
					float bnd = floor(k_uv.x + 0.5);
					float hp = hash12(vec2(bnd + sseed, 5.1));
					float pwid = min(bay_m * 0.22, 0.64);
					vec2 qn = vec2((fract(k_uv.x + 0.5) - 0.5) * bay_m / pwid + 0.5, 1.0 - (ym - (1.25 + hp * 0.5)) / (pwid * 0.5));
					if (h1 < shell_signs * 0.92 && bh > 0.3 && q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) {
						s_grp = h2 < shell_glow ? 2 : 0;
						s_q = q;
						s_hash = h3;
						s_scale = vec2(bay_m / bw, flr_m / bh);
					} else if (h1 < shell_signs * 0.92 && bh > 0.3 && q.x > -0.01 && q.x < 1.01 && q.y > 1.0 && q.y < 1.22) {
						// the board stands off the wall: its shadow on the wall and the shutter drum under it
						s_under = 1.0 - (q.y - 1.0) / 0.22;
					} else if (bnd >= 1.0 && hp < shell_signs * 0.7 && pwid > 0.4 && qn.x > 0.0 && qn.x < 1.0 && qn.y > 0.0 && qn.y < 1.0) {
						s_grp = 7;
						s_q = qn;
						s_hash = hash12(vec2(bnd + sseed, 9.3));
						s_scale = vec2(bay_m / pwid, flr_m / (pwid * 0.5));
					} else if (code == 4 && h2 > 1.0 - shell_signs * 0.6 && ql.x > 0.0 && ql.x < 1.0 && ql.y > 0.0 && ql.y < 1.0) {
						s_grp = 3;
						s_shut = true;
						s_q = ql;
						s_hash = h1;
						s_scale = vec2(bay_m / lw, flr_m / (lw * 0.25));
					} else if (code == 4 && h3 < shell_signs * 0.45 && qp.x > 0.0 && qp.x < 1.0 && qp.y > 0.0 && qp.y < 1.0) {
						s_grp = 7;
						s_q = qp;
						s_hash = h2;
						s_scale = vec2(bay_m / 0.7, flr_m / 0.35);
					}
				} else if (code != 11) {
					// upper floors: a board in the band under the window, two small boards on the pier left of it, and
					// lettering painted on the plaster over it (the stacked fronts of the photos)
					float bh = min(flr_m * 0.19, 0.6);
					float bw = min(bh * 4.0, bay_m * 0.84);
					bh = bw * 0.25;
					vec2 q = vec2(xm / bw + 0.5, 1.0 - (ym - 0.05 * flr_m) / bh);
					float sw = min(bay_m * 0.25, 0.74);
					vec2 qa = vec2((xm + 0.335 * bay_m) / sw + 0.5, 1.0 - (ym - 0.36 * flr_m) / (sw * 0.5));
					vec2 qb = vec2((xm + 0.335 * bay_m) / sw + 0.5, 1.0 - (ym - 0.56 * flr_m) / (sw * 0.5));
					float lw = min(bay_m * 0.8, 2.2);
					lw = min(lw, flr_m * 0.2 * 4.0);
					vec2 qw = vec2(xm / lw + 0.5, 1.0 - (ym - 0.77 * flr_m) / (lw * 0.25));
					if (h1 < shell_signs * 0.42 && q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) {
						s_grp = 0;
						s_q = q;
						s_hash = h2;
						s_scale = vec2(bay_m / bw, flr_m / bh);
					} else if (h2 < shell_signs * 0.5 && sw > 0.45 && qa.x > 0.0 && qa.x < 1.0 && qa.y > 0.0 && qa.y < 1.0) {
						s_grp = 6;
						s_q = qa;
						s_hash = h3;
						s_scale = vec2(bay_m / sw, flr_m / (sw * 0.5));
					} else if (h3 < shell_signs * 0.42 && sw > 0.45 && qb.x > 0.0 && qb.x < 1.0 && qb.y > 0.0 && qb.y < 1.0) {
						s_grp = 6;
						s_q = qb;
						s_hash = h1;
						s_scale = vec2(bay_m / sw, flr_m / (sw * 0.5));
					} else if (h3 > 1.0 - shell_signs * 0.3 && qw.x > 0.0 && qw.x < 1.0 && qw.y > 0.0 && qw.y < 1.0) {
						s_grp = 3;
						s_q = qw;
						s_hash = h2;
						s_scale = vec2(bay_m / lw, flr_m / (lw * 0.25));
					}
				}
			}
		} else {
			srgb = tint;
		}
	} else if (mode == 1) {
		srgb = tint * COLOR.rgb;
	}
	if (mode == 1) {
		// old paint bleaches in the sun: a worn wall loses a third of its colour
		srgb = mix(srgb, vec3(dot(srgb, vec3(0.2126, 0.7152, 0.0722))), 0.35 * clamp(wear, 0.0, 1.0));
	}
	if (mode == 2 && !kit_shell) {
		srgb = acc * COLOR.rgb;
	} else if (mode == 3 && !kit_shell) {
		srgb = acc2 * COLOR.rgb;
	}
	if (!kit_shell && code == 10 && (int(COLOR.b * 255.0 + 0.5) & 17) == 1) {
		// a piece painted or pasted on the wall (wall lettering, paper notices, the round enamel board: flag 1, white is
		// the key): the wall itself is drawn here, with its own layer, colour and grime, and the sign goes over it like
		// a sign on a shell wall (fix round 3: the keyed part was a flat patch of wall colour)
		s_grp = clamp(int(COLOR.r * 255.0 + 0.5), 0, 7);
		int slot0 = int(COLOR.g * 255.0 + 0.5);
		ivec2 G0 = SIGN_GRID[s_grp];
		s_cell = (int(k_var2 * float(G0.y) * 0.9999) + int(k_var * 7.0) * slot0 + slot0 * 3) % G0.y;
		s_q = k_uv;
		s_fade = 1.0;
		code = 0;
		mode = 1;
		srgb = tint;
		srgb = mix(srgb, vec3(dot(srgb, vec3(0.2126, 0.7152, 0.0722))), 0.35 * clamp(wear, 0.0, 1.0));
	}
#endif
	vec3 base = to_linear(srgb);
	float lum = luma(base);
	base = max(mix(vec3(lum), base, albedo_saturation), vec3(0.0));
	vec3 an = abs(wnrm);
	bool vertical = an.y < 0.7;
	// planar coordinates in metres: walls use (along the wall, height), floors and roofs use (x, z); v runs down
#ifdef KIT
	// (P2-100) a kit wall runs its planar coordinates along its own direction: projected on a world axis, a wall at an
	// angle drew its bricks up to 1.4 times too long, and a chamfer at 45 degrees flipped between the two projections
	// from pixel to pixel. The direction's sign follows its larger world axis, so walls along an axis keep the old UV.
	vec2 wt = normalize(vec2(wnrm.z, -wnrm.x) + vec2(1e-6, 0.0));
	if (abs(wt.x) >= abs(wt.y) ? wt.x < 0.0 : wt.y < 0.0) {
		wt = -wt;
	}
	vec2 uv = vertical ? vec2(dot(wpos.xz, wt), wpos.y) : wpos.xz;
#else
	vec2 uv = vertical ? (an.x > an.z ? wpos.zy : wpos.xy) : wpos.xz;
#endif
	vec2 tuv = vertical ? vec2(uv.x, -uv.y) : uv;
#ifdef KIT
	// (its screen gradients, taken outside any branch, for images sampled with jumps in their UV)
	vec2 tuv_dx = dFdx(tuv);
	vec2 tuv_dy = dFdy(tuv);
#ifdef SURF_SETS
	bool ss_done = false;
#endif
#endif
	float rough = roughness_base;
	vec3 col = base;
	float mask = 0.0;
	float smax = max(srgb.r, max(srgb.g, srgb.b));
	float sat = smax > 0.0 ? (smax - min(srgb.r, min(srgb.g, srgb.b))) / smax : 0.0;
	bool brick = false;
	// bump height in metres (realistic layer), and whether this is the bare ground between blocks
	float hgt = 0.0;
	bool earth = false;
#ifdef KIT
	if (true) {
		// the kit's own layers, picked by the part code (UV2.x); a wall painted in a brick tint shows brick, a grey one concrete
		int L = code;
		if (code == 0 && mode == 1 && sat > 0.28 && smax < 0.62 && srgb.r > srgb.b * 1.35) {
			L = 1;
		} else if (code == 0 && mode == 1 && sat < 0.09) {
			L = 3;
		}
		float m = fbm(uv * 0.55) - 0.5;
		if (L <= 7) {
			float sc = L == 0 ? 2.0 : (L == 1 ? kit_brick_tile : (L == 2 ? 2.4 : (L == 3 ? 2.4 : (L == 4 ? 1.0 : (L == 5 ? 1.2 : (L == 6 ? 3.0 : 1.0))))));
			vec4 t = texture(kit_tiles, vec3(tuv / sc, float(L)));
			if (L == 1 || L == 2 || L == 5) {
				col = t.rgb * (mode == 0 ? base / max(vec3(0.6), base) : vec3(1.0));
				col *= 1.0 + detail * m * 0.08;
			} else {
				col = base * t.rgb * 2.0 * (1.0 + detail * m * 0.1 * mottle);
			}
			mask = t.a;
			brick = L == 1;
			if (L == 7 && !kit_shell && (k_uv.x != 0.0 || k_uv.y != 0.0) && k_uv.x < 100.0) {
				// an awning's cloth (P2-082, kit_pieces.gd cloth_awning: UV in metres, u along the front, v down from the
				// wall over the valance): stitched panels 0.9 m wide, stripes on some bays, tea and soot stains, the top
				// bleached by the sun, dirt gathering toward the front edge (the valance is painted a shade darker)
				float pf = fract(k_uv.x / 0.9);
				float seam = 1.0 - smoothstep(0.006, 0.016, min(pf, 1.0 - pf) * 0.9);
				if (k_var > 0.45) {
					float st = step(0.5, fract(k_uv.x / (0.22 + 0.12 * k_var2)));
					col = mix(col, vec3(luma(col)) * vec3(1.9, 1.85, 1.7) + vec3(0.03), st * 0.85);
				}
				col *= 1.0 - 0.35 * seam;
				float stn = fbm(k_uv * 1.4 + vec2(k_var * 17.0, k_var2 * 9.0));
				col = mix(col, col * vec3(0.72, 0.62, 0.48), smoothstep(0.6, 0.68, stn) * 0.7);
				if (wnrm.y > 0.3) {
					col = mix(col, vec3(luma(col)) * 1.12 + vec3(0.02), 0.28);
				}
				float frontd = smoothstep(0.6, 1.4, k_uv.y);
				col *= 1.0 - 0.18 * frontd * (0.6 + 0.4 * vnoise(k_uv * 6.0));
			}
			if (kit_surf_on > 0.5 && L == 4 && sh_uv.x >= 0.0) {
				// a far shell's closed shutter (P2-095): the owner's ribbed shutter image in the bay's paint, its ribs as relief
				// (repainted: the bay's shutter colour, bare galvanised grey or one of the dull paints, over the image's light,
				// ribs, dents and rust, with a quarter of the photo's own colour: the photo's cream paint on every shutter made
				// a street of identical shutters)
				vec3 st = textureGrad(kit_surf, vec3(sh_uv, 4.0), sh_dx, sh_dy).rgb;
				float sm = luma(textureLod(kit_surf, vec3(0.5, 0.5, 4.0), 10.0).rgb);
				col = mix(to_linear(sh_acc) * clamp(luma(st) / max(sm, 0.02), 0.2, 1.8), st, 0.25 + 0.2 * step(0.85, sh_h));
				mask = 0.0;
				hgt = luma(st) * 0.02;
			}
#ifdef SURF_SETS
#ifndef KIT_SHELL
			// (P2-761) modules only: the shells draw the owner's wall image below as the switch off does, their brick in the
			// sets' palette tone (one multiply): the variant's cost was its register load on every pixel it draws, not
			// its reads, and the shells are most of a street's wall pixels (the scan on a shell was a fade past 35 m)
			if (sets_on > 0.5 && vertical && (L == 0 || L == 1 || L == 3) && mode == 1 && length(VERTEX) < 120.0) {
				// (P2-744) the scanned sets: brick on brick walls, cement render on grey ones, the kit's coat on the rest with
				// its second coat in patches; two draws of each against repeats and the owner's wall image as the building
				// scale variation over them; relief from the set's normal, faded out by 35 m; the wear and grime below
				// stay on top
				float wd = length(VERTEX);
				float bo = hash12(tint.rg * 71.0 + tint.b * 19.0 + 0.7);
				int s1 = L == 1 ? 3 : (L == 3 ? 4 : set_wall.x);
				int s2 = set_wall.y;
				float nf = 1.0 - smoothstep(20.0, 35.0, wd);
				bool full = nf > 0.0;
				// (P2-760) the scan is read to 50 m (faded from 35 m to its mean: past that a 2 m tile is a few pixels of
				// mip and most of a street view's wall pixels are there); the second draw blends only inside the relief
				// range (past it a narrow seam, so a pixel reads one draw) and the second coat's patches go by 50 m
				float sf = 1.0 - smoothstep(35.0, 50.0, wd);
				float pv = sf > 0.0 ? vnoise(tuv * 0.21 + 5.0 + bo * 11.0) : 0.0;
				float pick = full ? smoothstep(0.35, 0.65, pv) : smoothstep(0.47, 0.53, pv);
				// the second coat in patches a few metres across (a ragged edge from a finer noise)
				float pz = (L == 0 && sf > 0.0) ? smoothstep(0.6, 0.66, vnoise(tuv * 0.16 + vec2(bo * 13.0, 7.0)) + 0.05 * (vnoise(tuv * 1.3 + 3.0) - 0.5)) * sf : 0.0;
				// (P2-761, lean: one set read a pixel) the coat that holds the pixel is read; across the patch edge it
				// fades to the other coat's mean (the bay's colour), so the edge stays soft with no second read
				bool p2 = pz >= 0.5;
				int sl = p2 ? s2 : s1;
				vec3 alb = ss_mean(sl);
				vec3 nts = vec3(0.0, 0.0, 1.0);
				vec3 orm = vec3(1.0);
				if (sf > 0.0) {
					vec3 ra = vec3(0.0);
					ss_read(sl, tuv, tuv_dx, tuv_dy, pick, p2 ? fract(bo * 7.7) : bo, full, ra, nts, orm);
					alb = mix(alb, ra, sf);
				}
				vec3 sc;
				if (sl == 3) {
					// old brick in the palette's tone (set_gain), a little per building (fired darker or paler), and
					// (P2-760) its wear: kiln tone in patches a metre or two across (some bricks browner, some paler)
					// and soot in soft drifts running down the wall (the grime at the foot is the wear below)
					float bv = fbm(tuv * 0.37 + vec2(bo * 9.0, 3.1));
					vec3 bt = alb * set_gain[3] * mix(0.86, 1.08, bo) * mix(vec3(1.0), vec3(1.05, 0.98, 0.9), step(0.6, fract(bo * 7.3)));
					bt *= mix(vec3(0.86, 0.9, 0.97), vec3(1.1, 1.06, 0.95), smoothstep(0.3, 0.7, bv));
					float soot = smoothstep(0.5, 0.7, fbm(tuv * vec2(0.3, 0.14) + vec2(bo * 5.0, 1.7)));
					sc = mix(bt, vec3(luma(bt)) * vec3(0.6, 0.56, 0.53), soot * 0.6);
				} else {
					// (the peeling set keeps more of its own colour: the brick under the coat is brick)
					sc = ss_coat(base, alb, sl, p2 && s2 == 1 ? 0.85 : 0.45);
					float po = p2 ? 1.0 - pz : pz;
					sc = mix(sc, base, po);
					nts = normalize(mix(nts, vec3(0.0, 0.0, 1.0), po));
				}
				float kf = 1.0 - smoothstep(80.0, 120.0, wd);
				col = mix(col, sc, kf);
				if (s1 != 3 && kit_surf_on > 0.5 && kit_wall_close >= 0) {
					// the building scale variation of the owner's wall image (6.6 m a tile: paint layers, stains, patches)
					vec3 mean = textureLod(kit_surf, vec3(0.5, 0.5, float(kit_wall_close)), 10.0).rgb;
					vec3 tm = texture(kit_surf, vec3(tuv / 6.6 + vec2(bo * 3.7, bo * 1.3), float(kit_wall_close))).rgb;
					vec3 rm = clamp(mix(vec3(luma(tm / max(mean, vec3(0.02)))), tm / max(mean, vec3(0.02)), 0.5), vec3(0.45), vec3(1.6));
					col *= mix(vec3(1.0), rm, 0.4);
				}
				if (full) {
					// the scan's occlusion in its pits and joints, and its relief under the sun
					col *= mix(1.0, orm.r, 0.8 * nf);
					vec3 sn = ss_perturb_wall(wnrm, vec3(wt.x, 0.0, wt.y), nts, nf);
					NORMAL = normalize((VIEW_MATRIX * vec4(sn, 0.0)).xyz);
				}
				mask *= s1 == 3 ? 0.4 : 0.5;
				brick = s1 == 3;
				ss_done = true;
			}
#endif
			if (!ss_done && kit_surf_on > 0.5 && vertical && (L == 0 || L == 1 || L == 3) && mode == 1) {
#else
			if (kit_surf_on > 0.5 && vertical && (L == 0 || L == 1 || L == 3) && mode == 1) {
#endif
				// the owner's wall image of the kit (brick on brick walls) on every plain wall, modules and far shells alike
				// (P2-095: the shells were flat colour squares beside the new doors; one fidelity level per street):
				// - plaster and render: close detail over the wall colour at 2 m a tile, its light and a little of its colour
				//   (old paint layers, patches) as a ratio to its mean, two scales against tiling (the second mirrored, so the
				//   rain runs stay vertical), faded out by 32 m; and at every distance the same image at 6.6 m a tile as
				//   building scale paint layers, stains and patches (the wall colour of the bay stays)
				// - brick: the image itself at its real scale (20 courses of 8.5 cm a tile, 1.66 m), every tile row shifted
				//   along by its own draw and some mirrored: rows meet at a bed joint, so the shift reads as the bond's stagger,
				//   never a seam or a grid (a rotated copy drew a stack bond grid, P2-082 check)
				float wd = length(VERTEX);
				int wl = L == 1 ? 12 : kit_wall_close;
				if (wl >= 0 && wd < 180.0) {
					// a draw per building (its wall colour), so neighbours do not share one pattern
					float bo = hash12(tint.rg * 71.0 + tint.b * 19.0 + 0.7);
					vec3 mean = textureLod(kit_surf, vec3(0.5, 0.5, float(wl)), 10.0).rgb;
					if (L == 1) {
						vec2 bq = tuv / 1.66;
						float rh = hash12(vec2(floor(bq.y), bo * 31.0) + 0.5);
						vec2 ba = vec2((rh > 0.6 ? -bq.x : bq.x) + rh * 7.0 + bo * 3.0, bq.y);
						vec3 tw = textureGrad(kit_surf, vec3(ba, 12.0), tuv_dx / 1.66, tuv_dy / 1.66).rgb;
						// a little per building in tone (fired darker or paler), never the paint colour
						tw *= mix(0.86, 1.1, bo) * mix(vec3(1.0), vec3(1.04, 0.97, 0.92), step(0.6, fract(bo * 7.3)));
#ifdef SURF_SETS
						// (P2-761, a shell with the sets on) the owner's brick in the sets' palette tone, as on the modules
						tw *= sets_on > 0.5 ? set_mean[3] * set_gain[3] / max(mean, vec3(0.02)) : vec3(1.0);
#endif
						col = mix(col, tw, 0.92);
						mask *= 0.4;
					} else {
						vec3 rn = vec3(1.0);
						float kn = (1.0 - smoothstep(18.0, 32.0, wd)) * 0.75;
						if (wd < 32.0) {
							vec2 wa = tuv / 2.0 + vec2(bo * 5.0, 0.0);
							vec2 wb = vec2(-tuv.x, tuv.y) / 2.74 + vec2(0.31 + bo * 3.0, 0.57);
							float pick = smoothstep(0.35, 0.65, vnoise(tuv * 0.21 + 5.0 + bo * 11.0));
							vec3 tw = mix(texture(kit_surf, vec3(wa, float(wl))).rgb, texture(kit_surf, vec3(wb, float(wl))).rgb, pick);
							rn = clamp(mix(vec3(luma(tw / max(mean, vec3(0.02)))), tw / max(mean, vec3(0.02)), 0.4), vec3(0.35), vec3(1.7));
						}
						vec3 tm = texture(kit_surf, vec3(tuv / 6.6 + vec2(bo * 3.7, bo * 1.3), float(wl))).rgb;
						vec3 rm = tm / max(mean, vec3(0.02));
						rm = clamp(mix(vec3(luma(rm)), rm, 0.5), vec3(0.45), vec3(1.6));
						col = mix(col, base * rn, kn);
						col *= mix(vec3(1.0), rm, 0.62 - 0.22 * kn);
						mask *= 1.0 - kn * 0.6;
					}
				}
			}
			rough = L == 6 ? 0.1 : (L == 4 ? 0.55 : (L == 5 ? 0.75 : (L == 2 ? 0.82 : 0.92)));
			if (L == 4) {
				sk = 3;
				metal = 0.35;
			} else if (L == 6) {
				sk = 3;
				kg = 0.25;
				// glass: lit from inside at night, per window (the bay's draw) and per building (its wall colour)
				// (P2-100: panes of glazing about 1.4 by 1.6 m, each with its own draw)
				vec2 gq = tuv / vec2(1.4, 1.6);
				// (P2-664) a glazed wall is an office's: lit by floors, dark late, its panes behind blinds or tinted
				float gb = hash12(tint.rg * 97.0 + tint.b * 13.0);
				emit = lit_window(fract(k_var2 + hash12(floor(gq) + 0.5) * 0.37), gb, hash12(vec2(floor(gq.y * 0.5) * 1.73, gb * 31.0) + 2.9), 0.45, fract(gq), max((abs(tuv_dx.x) + abs(tuv_dy.x)) / 1.4, (abs(tuv_dx.y) + abs(tuv_dy.y)) / 1.6));
			}
			if (L == 7 && !kit_shell && k_uv.x >= 100.0) {
				// (P2-313 round 2) a garment on a cloth shop's rail or rod (goods_b.gdshaderinc goods_cloth)
				vec2 grm;
				col = goods_cloth(base, k_uv, max(length(vec2(s_dkx.x, s_dky.x)), length(vec2(s_dkx.y, s_dky.y))), k_var, k_var2, grm);
				rough = grm.x;
				metal = grm.y;
				mask *= 0.5;
			}
#ifndef KIT_SHELL
		// (the module parts: iron, atlas, sign boards, rooms, close range surfaces; never on a shell)
		} else if (code == 8) {
			// painted iron: grilles, railings, gates
			col = base * (0.9 + vnoise(uv * 9.0) * 0.2);
			rough = 0.5;
			metal = 0.3;
			sk = 3;
			kg = 0.5;
		} else if (code == 9) {
			vec2 auv = k_uv;
			bool goods = auv.y > 0.75 && auv.x > 0.25 && auv.x < 0.75;
			if (goods) {
				// shop goods (P2-048): one of the kit's three goods cells per bay (make_goods.mjs), so neighbours differ
				float lu = clamp(auv.x - (auv.x >= 0.5 ? 0.5 : 0.25), 0.002, 0.248);
				auv.x = 0.25 + floor(k_var2 * 2.999) * 0.25 + lu;
			}
			col = texture(kit_atlas, auv).rgb * (mode == 0 ? base / max(vec3(0.6), base) : base);
			if (goods) {
				// real goods colours, a little duller than print, darker deep in the shop and low down
				col = mix(vec3(luma(col)), col, 0.82) * (0.78 + 0.22 * (1.0 - clamp(fract(auv.y * 4.0) * 1.2, 0.0, 1.0)));
				// at night the shop's tube lights (upright on the two jambs, kit_pieces.gd tube) light them: brightest by
				// the jambs at tube height, falling off to the middle and the floor (the light the goods reflect, not a
				// glow of their own)
				float gy = fract(auv.y * 4.0);
				float gx = abs(fract((auv.x - 0.25) * 4.0) * 2.0 - 1.0);
				float tube = (0.45 + 0.55 * gx * gx) * (1.0 - 0.55 * smoothstep(0.35, 1.0, gy));
				emit = col * vec3(0.92, 0.95, 1.0) * kit_night * (0.14 + 0.5 * tube) * (0.75 + 0.3 * k_var);
			} else if (mode != 0 && auv.y > 0.5 && auv.y < 0.75 && auv.x > 0.25 && auv.x < 0.5) {
				// a door leaf (fix round 3: doors were black voids): old paint is not that dark, and at night the bulkhead
				// lamp under the lintel lights it, brightest at the top
				// (the door cell is a mid grey relief with its panels and studs: times the accent it was near black; the
				// leaf takes the accent as its paint colour)
				col = min(col * 3.6, vec3(0.8));
				float dy = (auv.y - 0.5) * 4.0;
				emit = col * vec3(1.0, 0.74, 0.46) * kit_night * (0.04 + 0.34 * pow(1.0 - dy, 2.0));
			}
			rough = 0.8;
			sk = 3;
			kg = 0.5;
		} else if (code == 10) {
			// a sign board (P2-048): the vertex colour carries its sign group (r), its slot on the piece (g) and flags (b:
			// 1 white is the wall, 2 glow box, 4 lit by a bracket lamp, 8 the lamp head); the cell is picked by bay, so
			// neighbours differ. Wear is painted into each cell (respect rule: no grime over the lettering).
			int grp = int(COLOR.r * 255.0 + 0.5);
			int slot = int(COLOR.g * 255.0 + 0.5);
			int flags = int(COLOR.b * 255.0 + 0.5);
			if ((flags & 64) != 0) {
				// a bulkhead lamp's frosted glass (P2-095, kit_pieces.gd bulkhead; UV 0..1 over each face): milky white by
				// day, at night a warm glow brightest round the bulb in the middle and dimmer to the glass's edges, so it
				// reads as a lit globe in its housing, not a flat white cube (OWNER_EYE: flat white fittings fail)
				vec2 gq = k_uv * 2.0 - 1.0;
				float core = exp(-dot(gq, gq) * 1.6);
				col = to_linear(vec3(0.74, 0.72, 0.66)) * (0.85 + 0.15 * core);
				emit = vec3(1.0, 0.78, 0.52) * (0.8 + 4.2 * core) * kit_night;
				rough = 0.25;
			} else if ((flags & 8) != 0) {
				// the lamp head: a bulb under a dark shade, on at night only (P2-781: warm or cool by the shop's trade)
				col = vec3(0.05, 0.045, 0.04);
				emit = mix(vec3(1.0, 0.72, 0.42), vec3(0.82, 0.9, 1.0), lamp_cool(k_room, k_var2)) * 7.0 * kit_night * (k_dark ? 0.0 : 1.0);
				rough = 0.4;
			} else if ((flags & 32) != 0) {
				// a shop's tube light: milky white by day, a cool white light at night (P2-103: brightest down the middle
				// of the tube, softer to its sides and toward its ends, so it reads as a lit tube, not a flat white bar; UV
				// u round the diffuser, v along it, kit_pieces.gd tube; P2-104 a third dimmer, the core bloomed hot)
				float tu = abs(k_uv.x - 0.5) * 2.0;
				float tv = min(k_uv.y, 1.0 - k_uv.y);
				float core = exp(-tu * tu * 7.0) * (0.55 + 0.45 * smoothstep(0.0, 0.08, tv));
				col = vec3(0.72, 0.73, 0.7) * (0.85 + 0.15 * core);
				emit = mix(vec3(0.62, 0.74, 0.86), vec3(0.88, 0.95, 1.0), core) * (0.4 + 2.2 * core) * kit_night;
				rough = 0.3;
			} else {
				int g8 = clamp(grp, 0, 7);
				vec2 fq = clamp(k_uv, vec2(0.006), vec2(0.994));
				int cell = -1;
				if (slot == 0 && g8 <= 2 && k_room >= 0 && k_room < 16) {
					// (P2-362) a shop's front board names its room's trade: one of the kit's cells of that trade in its own
					// group, else one of the trade's painted board cells (same 4:1 cell as a glow box; on a flex sheet a
					// band across its middle, the cell's edge colour above and below)
					int te = k_room * 4 + g8;
					// (P2-756) a flex or glow group with one cell of the trade (the owner's glow box): only one bay in n + 1 along
					// the wall keeps it (n the trade's painted board cells), the others take the painted cells, so two shops of
					// the trade within n bays never hang the one board
					bool single = g8 > 0 && sign_trade[te * 4] == 1 && sign_trade[k_room * 16] > 1 && mod(k_ord, float(sign_trade[k_room * 16] + 1)) > 0.5;
					if ((sign_trade[te * 4] == 0 || single) && sign_trade[k_room * 16] != 0) {
						te = k_room * 4;
						if (g8 == 1) {
							fq.y = clamp((k_uv.y - 0.165) * 1.49, 0.006, 0.994);
						}
						g8 = 0;
					}
					if (sign_trade[te * 4] != 0) {
						cell = sign_pick_ord(te, k_ord);
					}
				} else if (slot == 3 && g8 == 6 && k_room >= 0 && k_room < 16 && sign_trade[(k_room * 4 + 3) * 4] != 0) {
					// (P2-362) the blade over a shop names its trade or a business that is no shop (a clinic upstairs)
					cell = sign_pick_ord(k_room * 4 + 3, k_ord);
				}
				vec4 R = SIGN_RECT[g8];
				ivec2 G = SIGN_GRID[g8];
				if (cell < 0) {
					cell = (int(k_var2 * float(G.y) * 0.9999) + int(k_var * 7.0) * slot + slot * 3) % G.y;
				}
				vec2 cuv = R.xy + vec2(float(cell % G.x), float(cell / G.x)) * R.zw + fq * R.zw;
				// (a sharper mip than the default, so a far board still shows dark letters on its ground and reads as a sign)
				col = in_sign_place(wpos) ? texture(kit_signs_place, cuv, -0.7).rgb : texture(kit_signs, cuv, -0.7).rgb;
				if ((flags & 16) != 0) {
					// lettering painted on a rolled-down shutter (P2-048 galis): the key is the shutter itself (the same
					// ribbed layer and bay accent the shutter under it draws), the letters a bright paint picked per bay;
					// about half the shutters carry none
					float key = smoothstep(0.86, 0.97, min(col.r, min(col.g, col.b)));
					if (k_var > 0.55) {
						key = 1.0;
					}
					vec3 sb = to_linear(acc);
					sb = max(mix(vec3(luma(sb)), sb, albedo_saturation), vec3(0.0));
					vec3 shut = sb * texture(kit_tiles, vec3(tuv, 4.0)).rgb * 2.0;
					if (kit_surf_on > 0.5 && COLOR.a < 0.999) {
						// (P2-082) the shutter under the letters is the owner's ribbed shutter image, continuing the part
						// left down under it: COLOR.a is the image's v at the shutter's top edge, the board's height in
						// metres comes from screen derivatives (1.75 m of shutter an image height, kit_modules.gd _shop)
						float bhm = length(vec2(dFdx(wpos.y), dFdy(wpos.y))) / max(length(vec2(s_dkx.y, s_dky.y)), 1e-6);
						vec2 iu = vec2(0.03 + 0.94 * clamp(k_uv.x, 0.0, 1.0), COLOR.a + clamp(k_uv.y, 0.0, 1.0) * bhm / 1.75);
						vec3 st = texture(kit_surf, vec3(iu, 4.0)).rgb;
						float bh3 = hash12(vec2(k_var + dot(k_tint, vec3(3.1, 5.7, 7.3)), k_var2 + wear * 13.0) * 57.3 + 1.7);
						shut = surf_paint(st, st, 4, bh3, acc);
					}
					int pc = int(k_var2 * 3.999);
					vec3 ink = pc == 0 ? vec3(0.85, 0.62, 0.08) : (pc == 1 ? vec3(0.86, 0.85, 0.8) : (pc == 2 ? vec3(0.62, 0.06, 0.04) : vec3(0.05, 0.05, 0.06)));
					col = mix(ink * (0.85 + 0.3 * vnoise(uv * 23.0)), shut, key);
					metal = 0.35 * key;
				} else if ((flags & 1) != 0) {
					// painted on the wall, a round enamel board or paper: white is the key and shows the wall
					float key = smoothstep(0.86, 0.97, min(col.r, min(col.g, col.b)));
					vec3 wallc = to_linear(tint) * (0.9 + 0.2 * fbm(uv * 0.55));
					col = mix(col, wallc, key);
				}
				if ((flags & 2) != 0 && (g8 != 4 || cell % 2 == 0)) {
					// a backlit acrylic face: glows through at night, brighter than anything it lights (WORLD_LOGIC 1)
					// exposure safe (P2-048 night round): the face keeps its colours and letters, brightest in the middle with
					// a soft falloff to the frame, never a white slab
					vec2 cq = abs(k_uv * 2.0 - 1.0);
					float mid = 1.0 - 0.35 * smoothstep(0.2, 1.0, max(cq.x, cq.y * 0.8));
					// far boxes dim (fix round 3): a small lit face a street away must not read as a lit window
					float far_k = 1.0 - 0.78 * smoothstep(28.0, 80.0, length(VERTEX));
					emit = min(col * 1.25 * mid, vec3(0.95)) * kit_night * far_k;
					// a loose tube: on a few boxes a part of the face flickers, each on its own seed and beat
					float beat = step(0.22, fract(sin(floor(TIME * 8.0 + k_var * 5.0) * 12.9898 + k_var2 * 78.233) * 43758.55));
					if (g8 == 4) {
						// far off, a lit vertical board shows as its bright column of letters only: a thin upright strip of
						// light reads as a sign blade, a lit box the size of a window reads as a window
						emit *= mix(1.0, 1.0 - smoothstep(0.16, 0.3, abs(k_uv.x - 0.5)), smoothstep(30.0, 70.0, length(VERTEX)));
						// the running border of a lit vertical board (make_signs.mjs: a dark channel with a bulb every 15 px in
						// the outer 0.115 of the width): on about seven in ten the light runs round the board at night in
						// lit and dark stretches, the others burn steady; each board on its own phase (k_var)
						vec2 eb = min(k_uv, vec2(1.0) - k_uv);
						if (eb.x < 0.115 || eb.y < 0.029) {
							float per = eb.x < 0.115 ? (k_uv.x < 0.5 ? -k_uv.y * 4.0 : k_uv.y * 4.0) : (k_uv.y < 0.5 ? k_uv.x : -k_uv.x);
							// (stretches about 0.7 m lit and 0.5 m dark, moving about 1.4 m a second: wide enough to read from
							// across the street, where one bulb is a pixel or two)
							float run = k_var > 0.15 ? step(0.42, fract(per * 0.5 - TIME * 1.2 + k_var * 7.0)) : 1.0;
							emit = (col * 2.6 + vec3(0.05, 0.035, 0.012)) * (0.03 + 0.97 * run) * kit_night * far_k * (1.0 - 0.85 * smoothstep(30.0, 70.0, length(VERTEX)));
							// (a bulb that is off is dark glass, not a pale dot in the street's light)
							col *= mix(1.0, 0.2 + 0.8 * run, kit_night);
						} else if (k_var2 > 0.8 && abs(k_uv.y - (0.3 + 0.35 * k_var)) < 0.07) {
							// one letter of a few boards flickers
							emit *= 0.15 + 0.85 * beat;
						}
					} else if (k_var2 > 0.88 && abs(k_uv.x - (0.2 + 0.6 * k_var)) < 0.16) {
						emit *= 0.25 + 0.75 * beat;
					}
				}
				if ((flags & 4) != 0) {
					// lit from above by its bracket lamp or tube light at night: bright under the lamps, falling off down
					// (exposure safe: a white flex sheet under its tubes stays a lit sheet with its print, never a white slab)
					emit = min(col * 0.72 * (1.0 - 0.62 * clamp(k_uv.y, 0.0, 1.0)), vec3(0.5)) * kit_night * (1.0 - 0.45 * smoothstep(30.0, 85.0, length(VERTEX)));
					if (grp == 0) {
						// (P2-781) a painted board under its two lamps (kit_pieces.gd board lamps and goosenecks, a fifth of the
						// width in from each end): a pool of light under each, softer between and at the ends, in the lamps'
						// colour (warm or cool by the trade)
						float lu = clamp(k_uv.x, 0.0, 1.0);
						float lobes = exp(-pow((lu - 0.205) / 0.24, 2.0)) + exp(-pow((lu - 0.795) / 0.24, 2.0));
						vec3 lt = mix(vec3(1.0, 0.9, 0.76), vec3(0.88, 0.95, 1.06), lamp_cool(k_room, k_var2));
						emit = min(emit * (0.42 + 0.95 * min(lobes, 1.15)) * lt, vec3(0.62));
					}
				}
				if (k_dark) {
					emit = vec3(0.0);
				}
				bool lit_face = (((flags & 2) != 0 && (g8 != 4 || cell % 2 == 0)) || (flags & 4) != 0) && !k_dark;
				if (!lit_face && (flags & 17) == 0) {
					// an unlit board: its frame shades the edge (it stands off the wall), and at night it takes only the light
					// of lamps and lit boards near it (sign_pool.gdshader spill), not a flat sky fill
					vec2 eq = min(k_uv, vec2(1.0) - k_uv);
					col *= 0.72 + 0.28 * smoothstep(0.0, 0.06, min(eq.x, eq.y * 0.5));
					col *= 1.0 - 0.45 * kit_night;
				}
				rough = (flags & 2) != 0 ? 0.25 : ((flags & 16) != 0 ? 0.55 : 0.65);
			}
			sk = 3;
			kg = (flags & 16) != 0 ? 1.0 : 0.2;
		} else if (code == 12) {
			// a room behind a shop opening or a window (P2-056): interior mapping of the owner's room image for the
			// bay's room (k_room); the opening's place on the room front in k_uv, the room's metres from how fast the
			// world runs against k_uv (exact on a flat quad), the depth from the vertex colour. Attempt 2: toned to the
			// street's light, softened, behind glass with a Fresnel reflection of the street and a dust film.
			bool win = COLOR.g > 0.25;
			// (a window across the whole bay: an office strip or a glass wall, tinted)
			bool wide = COLOR.g > 0.75;
			float glass = COLOR.b;
			vec3 tng = normalize(cross(vec3(0.0, 1.0, 0.0), wnrm) + vec3(1e-5, 0.0, 0.0));
			// (P2-320) the room's metres and the view ray from the point's offset from the camera (the view space
			// VERTEX turned to world axes), not from its world position: 4 km from the origin a float steps by half a
			// millimetre, about a third of what one pixel spans at 1.5 m, so the room's size wobbled from one 2x2 pixel
			// block to the next and the floor, the walls and their corners stepped and smeared in a saw-tooth
			vec3 wrel = mat3(INV_VIEW_MATRIX) * VERTEX;
			float al = dot(wrel, tng);
			float rw = length(vec2(dFdx(al), dFdy(al))) / max(length(vec2(s_dkx.x, s_dky.x)), 1e-6);
			float rh = length(vec2(dFdx(wrel.y), dFdy(wrel.y))) / max(length(vec2(s_dkx.y, s_dky.y)), 1e-6);
			vec3 rsz = vec3(rw, rh, rw * COLOR.r * 4.0);
			vec3 vd = normalize(wrel);
			vec3 rd = vec3(dot(vd, tng), -vd.y, -dot(vd, wnrm));
			int room = k_room;
			if (room < 0) {
				// (no room in the data: a shop by its bay draw, a window a home)
				room = win ? 5 : int(k_var2 * 13.999) % ROOM_N;
			}
			if (room_force >= 0 && !win) {
				room = room_force;
			}
			float hb = hash12(vec2(k_var, k_var2) * 91.7 + 3.3);
			bool dark = room >= ROOM_N || kit_rooms_on < 0.5;
			// a building's windows light as a group, a shop's tube lights are on most nights
			float bld = hash12(tint.rg * 97.0 + tint.b * 13.0);
			// (P2-664) a window's share by the night, the building, its floor (the module's height: whole floors dark or
			// most lit) and its use (an office, its room or a glass strip, dark late)
			bool office = room == 8 || wide;
			float flr = hash12(vec2(floor(MODEL_MATRIX[3].y / 2.9 + 0.5) * 1.73, bld * 31.0) + 2.9);
			// (P2-562) an open shop at night is always lit from inside (its shutter is down when it is closed): 0.88 left one
			// open shop in eight dark behind an open front
			float lit_share = win ? window_share(bld, flr, office ? 0.45 : 1.0) : 1.01;
			bool lit = k_var2 < lit_share;
			float nt = smoothstep(0.25, 0.65, kit_night);
			sk = 3;
			kg = 0.0;
			rough = mix(0.85, 0.08, glass);
			vec3 inside = vec3(0.0);
			if (dark) {
				// no room (a dark window, or the images not loaded yet): dark glass or a dim empty inside
				col = mix(vec3(0.05, 0.045, 0.04), to_linear(vec3(0.16, 0.19, 0.21)), glass) * (0.85 + vnoise(uv * 3.0) * 0.3);
			} else {
				vec2 rf = k_uv * rsz.xy;
				vec3 h = room_hit(rf, rd, rsz);
				// (P2-320) the gradients on the hit's own face: the neighbouring pixels' rays met with that face's plane
				int fax = room_face(h);
				if (!win) {
					// a shop's gaddi, counters and tables stand up off the floor (interior_rooms.gd PROPS)
					vec3 o = vec3(rf / rsz.xy, 0.0);
					vec3 dn = rd / rsz;
					float te = dot(h - o, dn) / max(dot(dn, dn), 1e-9);
					vec2 ph = room_props_hit(o, dn, room, te);
					if (ph.x >= 0.0) {
						h = clamp(o + dn * ph.x, vec3(0.0), vec3(1.0));
						fax = int(ph.y);
					}
				}
				vec3 hx = room_plane(rf + s_dkx * rsz.xy, rd + vec3(dot(dFdx(vd), tng), -dFdx(vd).y, -dot(dFdx(vd), wnrm)), rsz, fax, h);
				vec3 hy = room_plane(rf + s_dky * rsz.xy, rd + vec3(dot(dFdy(vd), tng), -dFdy(vd).y, -dot(dFdy(vd), wnrm)), rsz, fax, h);
				if (win && (room_flags[room] & 1) == 0 && hb > 0.5) {
					// mirrored rooms, so a row of windows is not one picture repeated
					h.x = 1.0 - h.x;
					hx.x = 1.0 - hx.x;
					hy.x = 1.0 - hy.x;
				}
				vec4 rb = room_back[room];
				vec2 iu = room_uv(h, rb);
				// the softening on top: none at the front within a few metres, more toward the back and farther off
				// (P2-095: within a few metres the softening is mostly dropped: the doors, shutters and walls round a shop are
				// sharp photographs there now, and a soft room beside them read as a blurry card, Janpath stall)
				float soft = smoothstep(3.0, 12.0, length(VERTEX));
				float blur = exp2(mix(0.0, 0.6, soft) + mix(0.3, 0.9, soft) * h.z);
				vec2 gx = (room_uv(hx, rb) - iu) * blur;
				vec2 gy = (room_uv(hy, rb) - iu) * blur;
				vec3 day = nt < 0.999 ? room_tone(room_tex_grad(room, iu, gx, gy), h.z) : vec3(0.0);
				// (P2-435) a lit shop room falls off toward its back from the tubes at its front (back to front 0.62, was 0.75),
				// and an open shop at night is the brightest thing on its front (0.65, was 0.55: the market read dark at night)
				vec3 ngt = nt > 0.001 ? room_tone(room_tex_grad(room + ROOM_N, iu, gx, gy), h.z * (win ? 0.6 : 0.9)) : vec3(0.0);
				// (the night images share one orange grade; Delhi shops burn white tubes: pulled part way to neutral)
				ngt = mix(ngt, vec3(luma(ngt)), 0.3) * vec3(0.93, 1.0, 1.12);
				// by day the room is lit by the street's daylight through its front and its own tubes: the street's fill
				// (its colour and level follow the time of day), so a room is never brighter than the shaded wall round
				// its opening; at night the lit rooms glow by their own light (an unlit one keeps a faint trace)
				vec3 day_in = day * (kit_room_day * (win ? 0.8 : 1.3) + vec3(0.012, 0.013, 0.014));
				// (P2-103: an unlit room keeps what the street's lamps and the neighbours' windows put into it, so a dark
				// window reads as a room with its light off, not a black square)
				vec3 night_in = ngt * (lit ? (win ? 0.4 : 0.65) : 0.075);
				if (win && lit) {
					// (P2-100) a home's own light: its source's colour and level (bulb, CFL, tube, a television) and the
					// light falling off across the pane from the lamp high in the room; the one graded night image alone
					// made every lit window one flat cream at 60 m
					float wsh = hash12(vec2(k_var2, hb) * 53.1 + 0.9);
					vec2 pq = clamp(vec2(wide ? fract(k_uv.x * 2.0) : (k_uv.x - 0.3) / 0.4, (k_uv.y - 0.22) / 0.58), vec2(0.0), vec2(1.0));
					night_in *= night_source(wsh) * pane_glow(pq, wsh) * 1.7;
				}
				inside = mix(day_in, night_in, nt) * (wide ? vec3(0.78, 0.86, 0.9) : vec3(1.0));
				col = mix(day, ngt, nt) * 0.05;
				if (win) {
					// curtains and blinds on the inside of the pane (P2-664, window_dress): an office's blinds or tinted
					// glass, a home's muted cloth gathered unevenly; at night the room's own light comes through the cloth
					// softened and dimmed, falling off across the pane as the room's light does (not an even sheet)
					float wu = wide ? fract(k_uv.x * 2.0) : (k_uv.x - 0.3) / 0.4;
					vec2 cq = vec2(wu, clamp((k_uv.y - 0.22) / 0.58, 0.0, 1.0));
					float cfw = length(vec2(s_dkx.x, s_dky.x)) / (wide ? 0.5 : 0.4);
					vec4 tr = window_dress(hb, cq, cfw, 1.0 - smoothstep(0.04, 0.12, cfw), office);
					if (tr.a < 0.0) {
						inside *= tr.rgb;
					} else if (tr.a > 0.0) {
						vec3 cloth = to_linear(tr.rgb);
						col = mix(col, cloth * 0.5, tr.a);
						vec3 thru = mix(vec3(luma(inside)), inside, 0.35) * tr.rgb * 1.15 * (lit ? 1.0 : 0.0);
						inside = mix(inside, thru * nt + cloth * (1.0 - nt) * (kit_room_day * 0.6), tr.a);
						rough = mix(rough, 0.9, tr.a * (1.0 - glass * 0.5));
					}
				}
			}
			kspec = mix(0.4, 0.1, glass);
			if (glass > 0.0) {
				// the glass: the street and sky mirrored by Fresnel (faint head on, dominant at grazing angles) and a thin
				// dust film, thicker toward the sill, lit by the scene like the wall round it
				float cv = clamp(dot(-vd, wnrm), 0.0, 1.0);
				float fg = glass * clamp(0.05 + 0.95 * pow(1.0 - cv, 4.0), 0.0, 0.92);
				float dust = glass * clamp(vnoise(k_uv * rsz.xy * 1.3 + hb * 37.0) * 0.8 + k_uv.y * 0.3 - 0.25, 0.0, 1.0);
				vec3 refl = street_mirror(reflect(vd, wnrm), nt);
				inside = inside * (1.0 - fg) * (1.0 - 0.25 * dust) + refl * fg * (1.0 - 0.5 * dust);
				col = mix(col, vec3(0.3, 0.28, 0.25), dust * 0.35);
				rough = mix(rough, 0.75, dust * 0.6);
			}
			emit = inside;
		} else if (code == 11 && k_uv.x >= 400.0) {
			// (P2-313 round 2) a carton's board at a shop's step (goods_b.gdshaderinc goods_carton)
			col = goods_carton(base, k_uv, max(length(vec2(s_dkx.x, s_dky.x)), length(vec2(s_dkx.y, s_dky.y))), k_var, k_var2);
			rough = 0.94;
			sk = 3;
			kg = 0.0;
#ifdef KIT_SURF
		} else if (code == 13) {
			// a close range surface (P2-082): one of the owner's door, shutter, gate, step or wall images on a quad whose UV
			// runs over the image (v down); vertex colour r the layer, g a second layer for some bays (255 none), b its
			// share, alpha flags (1 the image tiles at a fixed texel density, 2 lit by the bulkhead lamp over a door)
			int l1 = int(COLOR.r * 255.0 + 0.5);
			int l2 = int(COLOR.g * 255.0 + 0.5);
			int fl = int(COLOR.a * 255.0 + 0.5);
			bool tiling = (fl & 1) != 0;
			// (a draw per bay from its wear and wall colour as well as its place: the place hashes alone repeat on doors)
			float bh2 = hash12(vec2(k_var + dot(k_tint, vec3(3.1, 5.7, 7.3)), k_var2 + wear * 13.0) * 57.3 + 1.7);
			int lay = (l2 != 255 && bh2 < COLOR.b) ? l2 : l1;
			vec2 su = k_uv;
			// leaves hinge on either side (no lettering on any of them)
			if (!tiling && lay <= 2 && fract(bh2 * 7.31) > 0.5) {
				su.x = 1.0 - su.x;
			}
			float fade = 1.0 - smoothstep(10.0, 40.0, length(VERTEX));
			// (P2-104) the image's cavities against its blur, kept for the lamp light at night
			float cav = 1.0;
			if (kit_surf_on > 0.5) {
				vec3 uvw = vec3(tiling ? su : clamp(su, vec2(0.002), vec2(0.998)), float(lay));
				vec3 t = texture(kit_surf, uvw).rgb;
				// cavities from the image against its blur (carving, panel grooves, ribs, rust pits) shade a little deeper
				// than the photo's own soft light, so the relief holds under the game's sun
				float tl = luma(t);
				float bl = luma(textureLod(kit_surf, uvw, 4.5).rgb);
				col = t * (1.0 + clamp((tl - bl) / max(bl, 0.02), -0.6, 0.6) * 0.35 * fade);
				cav = clamp(tl / max(bl, 0.02), 0.45, 1.35);
				// a painted leaf takes the bay's paint: the image's coloured paint swung toward the bay accent (doors and
				// shutters of one street differ), its bare wood, rust and steel kept
				if (lay <= 2 || lay == 4 || lay == 5) {
					col = surf_paint(col, t, lay, bh2, acc);
				}
				hgt = tl;
				// relief: the image's light as height, a few millimetres (carving and panels), faded with distance
				float rel = tiling ? 0.01 : (lay == 0 ? 0.015 : (lay <= 2 ? 0.008 : (lay == 3 ? 0.003 : (lay <= 5 ? 0.02 : 0.006))));
				wnrm = surf_bump(wnrm, wpos, tl * rel * fade, 1.0);
				NORMAL = normalize((VIEW_MATRIX * vec4(wnrm, 0.0)).xyz);
			} else {
				col = to_linear(surf_standin(lay)) * (0.85 + vnoise(uv * 3.0) * 0.3);
			}
			bool steel = lay == 2 || lay == 4 || lay == 5 || lay == 6 || lay == 13;
			rough = lay == 3 ? 0.3 : (steel ? 0.55 : 0.82);
			metal = steel ? 0.3 : (lay == 3 ? 0.2 : 0.0);
			if ((fl & 2) != 0) {
				// the bulkhead lamp under the lintel lights the leaf at night, brightest at the top (P2-104: a pale limewashed
				// leaf went near white and flat: at night its albedo is held under a mid tone and the lamp's light keeps the
				// image's cavities, since an emission is not shaded by the relief)
				col *= mix(1.0, min(1.0, 0.27 / max(luma(col), 0.01)), kit_night);
				emit = col * vec3(1.0, 0.74, 0.46) * kit_night * (0.03 + 0.26 * pow(clamp(1.0 - su.y, 0.0, 1.0), 2.0)) * cav * cav;
			}
			sk = 3;
			kg = 0.35;
#endif
#endif
		} else {
			// a dark interior behind an opening
			col = base * (0.85 + vnoise(uv * 3.0) * 0.3);
			rough = 1.0;
			sk = 3;
			kg = 0.3;
		}
	} else
#endif
	if (sk == 0) {
		float m = fbm(uv * 0.55) - 0.5;
		float g = vnoise(uv * 11.0) - 0.5;
		col *= 1.0 + detail * (m * 0.12 * mottle + g * 0.04);
		rough = clamp(rough + detail * g * 0.1, 0.0, 1.0);
		if (tex_mix > 0.0) {
			if (!vertical && distance(srgb, KIT_PAVER) < 0.05) {
				vec4 t = fine(layer(tuv, 1.2, L_PAVER), tuv, 1.2, L_PAVER);
				hgt = theight(t) * 0.012;
				// the checker is kept soft (a third of the stand-in colour stays) so it does not glare under lamps
				col = mix(col, mix(t.rgb * (lum / 0.27), col * (0.75 + t.a * -0.3 + luma(t.rgb) * 1.0), 0.35), tex_mix);
				mask = t.a;
				rough = mix(rough, 0.8, t.a);
			} else if (distance(srgb, KIT_BRICK) < 0.06) {
				vec4 t = fine(layer(tuv, 0.96, L_BRICK), tuv, 0.96, L_BRICK);
				hgt = theight(t) * 0.014;
				col = mix(col, t.rgb * (lum / 0.17), tex_mix);
				mask = t.a;
				brick = true;
			} else if (sat < 0.09 && smax < 0.78) {
				vec4 t = fine(layer(tuv, 2.4, L_CONCRETE), tuv, 2.4, L_CONCRETE);
				hgt = theight(t) * 0.006;
				col *= mix(1.0, t.r * 2.0, tex_mix);
				mask = t.a;
			} else {
				vec4 t = fine(layer(tuv, 2.0, L_PLASTER), tuv, 2.0, L_PLASTER);
				hgt = theight(t) * 0.006;
				// calm: the cracks and swirl read as marble veins on dark walls and at eye height, so keep them faint there
				float dark = 1.0 - smoothstep(0.03, 0.16, lum);
				float eye = 1.0 - smoothstep(2.6, 4.2, wpos.y);
				float k = 1.0 - calm * clamp(0.35 + dark * 0.4 + eye * 0.2, 0.0, 0.75);
				col *= mix(1.0, t.r * 2.0, tex_mix * 0.85 * k);
				mask = t.a * k;
			}
		}
	} else if (sk == 1) {
		float g = hash12(floor(uv * 36.0)) - 0.5;
		float m = fbm(uv * 0.22) - 0.5;
		col *= 1.0 + detail * (g * 0.08 + m * 0.14);
		rough = clamp(rough - detail * (0.12 + m * 0.2), 0.45, 1.0);
		earth = (pbr > 0.0 || calm > 0.0) && wpos.y < 0.05 && min(distance(srgb, KIT_GROUND_A), distance(srgb, KIT_GROUND_B)) < 0.025;
		if (earth) {
			// bare ground between blocks: dusty earth, darker damp patches, dry grass and pebbles
			col = base;
			float big = fbm(uv * 0.08 + 4.0);
			float mid = fbm(uv * 0.6 + 8.0);
			float n = vnoise(uv * 7.0);
			col *= 0.66 + big * 0.3 + (mid - 0.5) * 0.26 + (n - 0.5) * 0.1;
			col = mix(col, col * vec3(1.06, 0.95, 0.84), smoothstep(0.45, 0.7, big));
			float grass = smoothstep(0.58, 0.72, fbm(uv * 0.25 + 17.0)) * smoothstep(0.35, 0.65, vnoise(uv * 3.0));
			col = mix(col, vec3(0.16, 0.15, 0.07) + vec3(0.06, 0.05, 0.0) * n, grass * 0.85);
			if (calm > 0.0 && pbr <= 0.0) {
				// stylised B ground cover: wide patches of dry grass, a few darker scrub clumps, readable from 30 m up
				float gc = smoothstep(0.46, 0.6, fbm(uv * 0.18 + 23.0)) * (0.55 + 0.45 * smoothstep(0.3, 0.6, vnoise(uv * 2.2)));
				col = mix(col, vec3(0.2, 0.21, 0.07) + vec3(0.05, 0.04, 0.0) * n, gc * 0.8 * calm);
				float scrub = smoothstep(0.66, 0.7, fbm(uv * 0.7 + 5.0)) * step(0.4, gc);
				col = mix(col, vec3(0.05, 0.08, 0.025), scrub * 0.8 * calm);
			}
			vec2 pc = floor(uv * 9.0);
			vec2 pf = fract(uv * 9.0) - 0.5;
			float peb = step(0.86, hash12(pc + 2.0)) * (1.0 - smoothstep(0.12, 0.3, length(pf + (vec2(hash12(pc), hash12(pc + 5.0)) - 0.5) * 0.3)));
			col = mix(col, base * (0.7 + hash12(pc + 7.0) * 0.6), peb * 0.8);
			mask = (1.0 - n) * 0.4;
			hgt = (mid * 0.02 + n * 0.006 + peb * 0.012 + grass * 0.01);
			rough = 0.96;
		} else if (tex_mix > 0.0) {
			if (smax > 0.36) {
				vec4 t = fine(layer(tuv, 2.4, L_CONCRETE), tuv, 2.4, L_CONCRETE);
				hgt = theight(t) * 0.006;
				col *= mix(1.0, t.r * 2.0, tex_mix);
				mask = t.a;
			} else {
				// two scales blended by a slow noise, so the patches and tar lines do not repeat on a grid
				float pick = smoothstep(0.4, 0.6, vnoise(uv * 0.045 + 7.0));
				vec4 t = mix(layer(tuv, 7.0, L_ASPHALT), layer(tuv.yx + vec2(3.7, 1.3), 11.3, L_ASPHALT), pick);
				if (pbr > 0.0) {
					// aggregate: a fine grain on top of the patches, so the road holds detail up close
					vec4 f = layer(tuv * 1.0 + vec2(0.31, 0.17), 1.3, L_ASPHALT);
					t.rgb *= mix(1.0, clamp(luma(f.rgb) / max(luma(t.rgb), 0.02), 0.7, 1.35), 0.4);
					hgt = (luma(f.rgb) * 0.004 + theight(t) * 0.004);
				}
				// tar lines show faintly in most places, darker in a few stretches
				float tarv = smoothstep(0.5, 0.75, vnoise(uv * 0.05 + 3.0));
				float mult = mix(t.r * 2.0, max(t.r * 2.0, 0.82), t.a * (1.0 - tarv * 0.7));
				// calm: the long tar lines read as swirl cracks (dark rimmed outlines, glossy under the lamps): one faint
				// even tone over the whole line and none of its gloss
				if (calm > 0.0) {
					// undo the line in the texture value (make_textures.gd darkens v towards 0.14 sRGB by the line mask),
					// so the asphalt under it shows; a fifth of the line stays
					float a = clamp(t.a, 0.0, 1.0);
					float sr = pow(max(t.r, 0.0), 1.0 / 2.2);
					float v0 = (sr - 0.14 * a) / max(1.0 - a, 0.15);
					v0 = mix(clamp(v0, 0.0, 1.0), 0.5, smoothstep(0.5, 0.85, a));
					float under = pow(v0, 2.2) * 2.0;
					mult = mix(mult, mix(under, t.r * 2.0, 0.2), calm);
				}
				col *= mix(1.0, mult, tex_mix);
				mask = t.a * (0.3 + tarv * 0.7) * (1.0 - calm * 0.85);
				// tar lines and patch edges are a little glossier
				rough = mix(rough, 0.55, mask * tex_mix);
			}
		}
	} else if (sk == 3) {
		vec4 t = layer(tuv, 1.0, L_SHUTTER);
		hgt = theight(t) * 0.01;
		col *= mix(1.0, t.r * 2.0, tex_mix);
		col = mix(col, t.rgb * lum * 2.0, tex_mix * 0.4);
		rough = mix(0.55, 0.85, t.a);
	} else {
		float m = vnoise(wpos.xz * 1.6 + vec2(wpos.y * 1.9, wpos.y * -1.3));
		float m2 = vnoise(wpos.xz * 0.15);
		col *= 1.0 + detail * ((m - 0.5) * 0.4 + (m2 - 0.5) * 0.3);
		col.r *= 1.0 + detail * (m2 - 0.5) * 0.35;
	}
#ifdef KIT
	if (s_under > 0.0) {
		col *= 1.0 - 0.42 * s_under * s_fade;
	}
	if (s_grp >= 0) {
		// a sign on a shell wall (fix round 3): the same cells the kit pieces hang, drawn flat on the wall or the shutter
		vec4 R = SIGN_RECT[s_grp];
		ivec2 G = SIGN_GRID[s_grp];
		int cell = s_cell >= 0 ? s_cell : int(s_hash * float(G.y) * 0.9999);
		vec2 cuv = R.xy + vec2(float(cell % G.x), float(cell / G.x)) * R.zw + clamp(s_q, vec2(0.006), vec2(0.994)) * R.zw;
		vec3 sc = in_sign_place(wpos) ? textureGrad(kit_signs_place, cuv, s_dkx * s_scale * R.zw, s_dky * s_scale * R.zw).rgb
			: textureGrad(kit_signs, cuv, s_dkx * s_scale * R.zw, s_dky * s_scale * R.zw).rgb;
		if (s_grp == 3 || s_grp == 7 || s_grp == 5) {
			// painted on the wall or the shutter, or paper pasted on it: white is the key
			float mn = min(sc.r, min(sc.g, sc.b));
			// (the atlas is a dithered palette image under block compression: its white is not always quite white)
			float key = smoothstep(0.78, 0.92, mn);
			if (s_grp == 3 || (s_grp == 7 && cell >= 6)) {
				// brushed lettering: a texel is part ink, part white; the ink's share comes from its darkest channel
				// and the ink colour is taken back out of the mix, so a far letter keeps its colour (no pale fringe)
				float a = clamp((1.0 - mn) / 0.97, 0.0, 1.0);
				sc = clamp((sc - vec3(1.0 - a)) / max(a, 0.08), vec3(0.0), vec3(1.0));
				key = 1.0 - smoothstep(0.1, 0.6, a);
			}
			// (P2-103) the cell's own edge is wall: the atlas cell's border texels came through the key as a dashed light
			// outline round pasted notices at night
			vec2 se = min(s_q, vec2(1.0) - s_q);
			key = max(key, 1.0 - smoothstep(0.004, 0.03, min(se.x, se.y)));
			if (s_shut) {
				int pc = int(s_hash * 3.999);
				vec3 ink = pc == 0 ? vec3(0.85, 0.62, 0.08) : (pc == 1 ? vec3(0.86, 0.85, 0.8) : (pc == 2 ? vec3(0.62, 0.06, 0.04) : vec3(0.05, 0.05, 0.06)));
				sc = ink * (0.8 + 0.4 * vnoise(uv * 23.0));
				// old shutter paint is thin: the ribs show through it
				key = max(key, 0.25);
			}
			col = mix(col, sc * (1.0 - 0.4 * kit_night), (1.0 - key) * s_fade);
		} else {
			// a board: its frame shades the rim, a lit box glows at night, a painted one takes only the street's light
			vec2 eq = min(s_q, vec2(1.0) - s_q) * vec2(s_grp == 6 ? 2.0 : 4.0, 1.0);
			sc *= 0.5 + 0.5 * smoothstep(0.0, 0.07, min(eq.x, eq.y));
			if (s_grp == 2) {
				vec2 cq = abs(s_q * 2.0 - 1.0);
				emit = min(sc * 1.1 * (1.0 - 0.35 * smoothstep(0.2, 1.0, max(cq.x, cq.y * 0.8))), vec3(0.9)) * kit_night * s_fade * (1.0 - 0.5 * smoothstep(35.0, 90.0, length(VERTEX)));
			} else {
				sc *= 1.0 - 0.45 * kit_night;
			}
			col = mix(col, sc, s_fade);
			rough = mix(rough, s_grp == 2 ? 0.25 : 0.65, s_fade);
			metal *= 1.0 - s_fade;
			mask *= 1.0 - s_fade;
			kg = mix(kg, 0.2, s_fade);
		}
	}
#endif
	float w = clamp(wear * wear_scale, 0.0, 1.0);
#ifdef KIT
	// a soffit (a colonnade's or a balcony's ceiling, the underside of a chhajja; P2-083 fix round: the CP colonnade's
	// ceiling read as one flat colour at 1 to 3 m): no dust settles on it. Whitewash laid with a broad brush in strokes
	// one way, its grain, soot drawn up from the shop lamps and the street in soft clouds, and a few damp rings where
	// water came through; every term is the noise texture's own mip, so it fades to its mean far away
	if (code < 8 && wnrm.y < -0.7) {
		float stroke = vnoise(vec2(uv.x * 1.6 + uv.y * 0.35, uv.y * 11.0));
		float pit = vnoise(uv * 27.0 + 3.0);
		col *= 1.0 + (stroke - 0.5) * 0.16 + (pit - 0.5) * 0.1;
		float soot = smoothstep(0.42, 0.78, fbm(uv * 0.32 + 7.0));
		col = mix(col, col * vec3(0.62, 0.6, 0.57), soot * 0.45);
		float df = fbm(uv * 0.7 + 23.0);
		float ring = smoothstep(0.6, 0.64, df) * (1.0 - smoothstep(0.66, 0.7, df));
		col = mix(col, col * vec3(0.84, 0.76, 0.62), smoothstep(0.62, 0.7, df) * 0.35);
		col = mix(col, col * 0.7, ring * 0.4);
	}
	// (P2-104) the wall grime is for walls: iron, the atlas parts, boards (their wear is painted into each cell), rooms
	// and dark interiors skip it; its whole chain left out where it is not needed is most of what it costs
	if (code >= 8) {
		w = 0.0;
	}
#endif
#ifdef KIT
	w *= kg;
#endif
	if (w > 0.001 && sk != 2) {
		float h = wpos.y;
		if (vertical) {
			// rising damp at the base: a ragged line between 0.5 and 1.9 m, a dark tide line and salt above it
			// (P2-104: h is the world height, so in the streamed city, 200 m up, this never shows and is skipped there; the
			// kit's wall foot takes its grime from the vertex alpha, module_mesh.gd ground)
			if (h < 2.3) {
				float line = 0.55 + fbm(vec2(uv.x * 0.9, 3.1)) * 1.4;
				float damp = 1.0 - smoothstep(line - 0.3, line + 0.05, h);
				float tide = smoothstep(line - 0.12, line, h) * (1.0 - smoothstep(line, line + 0.06, h));
				float salt = smoothstep(line, line + 0.05, h) * (1.0 - smoothstep(line + 0.05, line + 0.35, h));
				col = mix(col, col * vec3(0.42, 0.39, 0.33), damp * 0.9 * w);
				col = mix(col, vec3(0.06, 0.05, 0.04), tide * 0.6 * w);
				col = mix(col, col * 1.15 + vec3(0.04), salt * 0.5 * w * step(0.5, vnoise(vec2(uv.x * 3.0, 1.7))));
			}
#ifdef KIT
			// area kits (P2-010 fix round): soft, natural grime that holds up at player height (the noise is a baked 8 bit
			// texture, so every edge is a smoothstep over a few hundredths, never a hard threshold that shows its texels)
			// rain and soot streaks under every floor band (sills, chhajjas, the parapet): the start of each streak wanders
			// and fades in, the streak darkens the paint rather than painting black
			float band = 0.4 + 3.2 * ceil((h - 0.4) / 3.2) + (vnoise(vec2(uv.x * 1.3, 7.0)) - 0.5) * 0.5;
			float below = band - h;
			float len = 0.6 + vnoise(vec2(uv.x * 2.2, 0.5)) * 2.4;
			float run = smoothstep(0.42, 0.78, vnoise(vec2(uv.x * 4.5, 2.0))) * smoothstep(0.0, 0.35, below) * (1.0 - smoothstep(0.2, len, below));
			// (P2-104) the grime's small scale terms (the fine streak grain, peeling flakes and the brick under them) fade out
			// from 40 to 65 m and are skipped past it, where a flake is a few pixels: the far walls of a 40 m street view are
			// most of the buildings' shading cost
			float gfar = smoothstep(40.0, 65.0, length(VERTEX));
			run *= step(1.2, band) * (gfar < 0.999 ? 0.55 + 0.45 * mix(vnoise(vec2(uv.x * 30.0, h * 1.2)), 0.5, gfar) : 0.775);
			col = mix(col, col * vec3(0.5, 0.47, 0.42), run * 0.75 * w);
			// tea-coloured water stains, soft edged with a faint darker rim
			float sf = fbm(uv * 0.5 + 13.0);
			float stain = smoothstep(0.56, 0.66, sf);
			float rim = smoothstep(0.6, 0.64, sf) * (1.0 - smoothstep(0.66, 0.71, sf));
			col = mix(col, col * vec3(0.8, 0.72, 0.58), stain * 0.5 * w);
			col = mix(col, col * 0.72, rim * 0.35 * w);
			// peeling paint: small flakes along the wall base and under the bands, an older, darker coat or brick under them
			// (only where paint really fails: the splash zone at the base and the drip line under each band)
			float near = max(1.0 - smoothstep(0.7, 1.5, h), 1.0 - smoothstep(0.1, 0.55, below));
			float paint = step(0.12, lum) * (sk == 0 ? 1.0 : 0.0) * near * (1.0 - gfar);
			// (inside a branch: the noise and brick reads take the planar UV's gradients from outside it)
			vec2 g_dx = vec2(tuv_dx.x, -tuv_dx.y);
			vec2 g_dy = vec2(tuv_dy.x, -tuv_dy.y);
			if (paint > 0.0) {
				float pf = textureGrad(kit_noise, (uv * 2.2 + 31.0) * (1.0 / 64.0), g_dx * (2.2 / 64.0), g_dy * (2.2 / 64.0)).r;
				float peel = smoothstep(0.63, 0.66, pf) * step(0.3, h) * paint;
				float edge = smoothstep(0.6, 0.63, pf) * (1.0 - peel) * paint;
				// (from the lit wall, not the paint colour: a flake must never read paler than the wall round it)
				vec3 under = mix(vec3(luma(col)), col, 0.45) * 0.72;
				// (P2-103) bare brick only under a plastered wall (its colour mode), from the kit's own brick layer: the
				// stand-in look's `tiles` array is not set on kit materials, so it drew a white flake (soft white blobs)
				if (peel > 0.0 && tex_mix > 0.0 && !brick && mode == 1 && hash12(floor(uv * 0.35)) > 0.5) {
					under = textureGrad(kit_tiles, vec3(tuv / kit_brick_tile, 1.0), tuv_dx / kit_brick_tile, tuv_dy / kit_brick_tile).rgb * 0.75;
				}
				col = mix(col, under, peel * w);
				// a thin dirty lip round each flake
				col = mix(col, col * 0.82, edge * 0.5 * w);
			}
			// patched plaster: soft clouds of fresher, paler lime
			float patched = smoothstep(0.6, 0.72, fbm(uv * 0.42 + 51.0)) * smoothstep(1.0, 1.6, h);
			col = mix(col, mix(vec3(luma(col)), col, 0.6) * 1.12, patched * 0.35 * w);
#else
			// soot and rain streaks that run down from the floor band above (stand-in storeys: 3.2 m from 0.4 m)
			float band = 0.4 + 3.2 * ceil((h - 0.4) / 3.2);
			float below = band - h;
			float col_n = vnoise(vec2(uv.x * 2.2, 0.5));
			float len = 0.5 + col_n * 2.2;
			float run = smoothstep(0.45, 0.75, vnoise(vec2(uv.x * 5.5, 2.0))) * (1.0 - smoothstep(0.0, len, below));
			run *= step(1.2, band) * (0.6 + 0.4 * vnoise(vec2(uv.x * 40.0, h * 1.5)));
			col = mix(col, vec3(0.04, 0.035, 0.03), run * 0.8 * w);
			// tea-coloured water stains with a dark rim
			float sf = fbm(uv * 0.5 + 13.0);
			float stain = smoothstep(0.6, 0.63, sf);
			float rim = stain * (1.0 - smoothstep(0.63, 0.67, sf));
			col = mix(col, col * vec3(0.78, 0.68, 0.5), stain * 0.6 * w);
			col = mix(col, col * 0.55, rim * 0.6 * w);
			// peeling paint: sharp-edged patches that show old paint or bare brick, a light lifted edge round them
			float pf = fbm(uv * 1.5 + 31.0) + (h < 3.0 ? 0.03 : 0.0);
			// (not on shutters or the dark shop interiors)
			float paint = step(0.12, lum) * (sk == 0 ? 1.0 : 0.0);
			float peel = smoothstep(0.66, 0.665, pf) * step(0.3, h) * paint;
			float edge = smoothstep(0.645, 0.66, pf) * (1.0 - peel) * paint;
			// older paint under the top coat: a paler, greyer lime wash of the same hue, or bare brick
			vec3 under = mix(vec3(luma(base)), base, 0.45) * 1.35 + vec3(0.05, 0.045, 0.035);
			if (tex_mix > 0.0 && !brick && hash12(floor(uv * 0.35)) > 0.45) {
				under = layer(tuv, 0.96, L_BRICK).rgb * 0.85;
			}
			col = mix(col, under, peel * w);
			col = mix(col, col * 1.25 + vec3(0.05), edge * 0.7 * w);
			// patched plaster: blocky cells of fresher lime
			vec2 cell = floor(uv * vec2(0.8, 1.25));
			float patched = step(0.9, hash12(cell + 11.0)) * step(1.2, h);
			col = mix(col, vec3(0.45, 0.42, 0.36), patched * 0.55 * w);
#endif
			// cracks and joints hold dirt
			col = mix(col, col * 0.45, mask * 0.6 * w);
		} else {
			// dust on roofs, ledges and the street (no streaks on flat tops)
			// (on tops only: no dust settles on a soffit)
			float dust = smoothstep(0.35, 0.8, fbm(uv * 0.4 + 2.0)) * step(0.0, wnrm.y);
			col = mix(col, vec3(0.2, 0.165, 0.12), dust * 0.45 * w);
#ifndef KIT
			if (sk == 1) {
				float oil = smoothstep(0.64, 0.7, fbm(uv * 0.7 + 9.0));
				col = mix(col, col * 0.4, oil * 0.85 * w);
				rough = mix(rough, 0.55, oil * w);
				// sharp-edged puddles in the low spots, a damp darker ring round each
				float pf = fbm(uv * 0.3 + 21.0);
				float puddle = smoothstep(0.705, 0.712, pf);
				float dampr = smoothstep(0.66, 0.705, pf) * (1.0 - puddle);
				col = mix(col, col * 0.62, dampr * 0.8 * w);
				rough = mix(rough, 0.45, dampr * w);
				col = mix(col, col * 0.28, puddle * w);
				rough = mix(rough, 0.03, puddle * w);
				// grit and litter specks (paper, plastic wrappers, leaves)
				vec2 lc = floor(uv * 12.0);
				float lit = step(0.995, hash12(lc + 3.0)) * step(0.5, vnoise(uv * 0.5));
				vec3 litc = mix(vec3(0.75, 0.72, 0.62), vec3(0.6, 0.12, 0.1), step(0.5, hash12(lc + 9.0)));
				litc = mix(litc, vec3(0.12, 0.32, 0.6), step(0.8, hash12(lc + 17.0)));
				col = mix(col, litc * 0.35, lit * 0.8 * (1.0 - puddle) * w);
				float grit = hash12(floor(uv * 45.0) + 5.0) * vnoise(uv * 3.0);
				col = mix(col, vec3(0.16, 0.13, 0.095), step(0.72, grit) * 0.4 * w);
			}
#endif
			col = mix(col, col * 0.6, mask * 0.5 * w);
		}
		// faded, sun-bleached paint in big soft blotches (walls only, kept light)
		if (vertical) {
			float blotch = smoothstep(0.5, 0.78, fbm(uv * 0.3 + 3.7));
			float fl = luma(col);
			col = mix(col, mix(vec3(fl), col, 0.5) * 1.08 + vec3(0.01, 0.006, 0.0), blotch * 0.45 * w * (1.0 - calm * 0.4));
		}
		rough = mix(rough, 1.0, w * 0.3 * (vertical ? 1.0 : 0.5));
	}
#ifndef KIT
	// (the realistic layer: no kit material sets pbr, so the kit variants leave it out)
	float ao = 1.0;
	if (pbr > 0.0 && sk != 2) {
		// dust: settles on flat tops and the street, and splashes up the wall base
		if (dustiness > 0.0) {
			float dn = fbm(uv * 0.35 + 41.0);
			vec3 dc = vec3(0.47, 0.41, 0.32);
			// a thin film on the asphalt (more at the edges of the patches), thicker on roofs, ledges and footpaths
			float dm = vertical ? (1.0 - smoothstep(0.1, 0.9, wpos.y)) * 0.35
				: (sk == 1 ? smoothstep(0.45, 0.85, dn) * 0.16 : smoothstep(0.3, 0.75, dn) * 0.35);
			if (earth) {
				dm *= 0.5;
			}
			col = mix(col, dc * (0.85 + dn * 0.3), clamp(dm * dustiness, 0.0, 0.6));
			rough = mix(rough, 1.0, dm * dustiness);
		}
		// wet: a damp sheen on the street and footpaths, standing water in the joints and low patches
		if (wetness > 0.0 && !vertical && wpos.y < 0.4) {
			float wn = fbm(uv * 0.12 + 61.0);
			float wm = wetness * (0.45 + 0.55 * smoothstep(0.4, 0.62, wn)) + mask * wetness * 0.4;
			float pool = smoothstep(0.62, 0.66, wn) * wetness;
			if (earth) {
				wm *= 0.6;
				pool *= 0.4;
			}
			wm = clamp(wm, 0.0, 1.0);
			col *= mix(1.0, 0.55, wm);
			rough = mix(rough, 0.18, wm);
			rough = mix(rough, 0.03, pool);
			hgt *= 1.0 - max(wm * 0.6, pool);
		}
		ao = 1.0 - mask * 0.55;
		// height to normal by screen-space derivatives (Mikkelsen 2010), faded with distance against shimmer
		vec3 dpx = dFdx(wpos);
		vec3 dpy = dFdy(wpos);
		vec3 n = normalize(wnrm);
		vec3 r1 = cross(dpy, n);
		vec3 r2 = cross(n, dpx);
		float det = dot(dpx, r1);
		float hx = dFdx(hgt);
		float hy = dFdy(hgt);
		float fade = 1.0 - smoothstep(18.0, 60.0, length(wpos - CAMERA_POSITION_WORLD));
		vec3 grad = sign(det) * (hx * r1 + hy * r2);
		vec3 nb = normalize(abs(det) * n - grad * bump * fade);
		if (abs(det) > 1e-9) {
			NORMAL = normalize((VIEW_MATRIX * vec4(nb, 0.0)).xyz);
		}
		AO = ao;
		AO_LIGHT_AFFECT = 0.25;
	}
#endif
#ifdef KIT
	// roofs differ per building (P2-052 round 2): a little lighter or darker, warmer or greyer by the building's draw, and
	// at night a few carry the faint warm spill of a rooftop bulb or a stair light, so the roofscape is not one flat tone
	if (!vertical && wnrm.y > 0.9) {
		float rb = hash12(tint.rg * 53.0 + tint.b * 7.0 + 0.37);
		col *= mix(0.86, 1.12, rb) * mix(vec3(1.0), vec3(1.05, 1.0, 0.9), step(0.6, fract(rb * 7.3)));
		// (P2-664, owner 2026-11-28 "roofs read as flat pale beige slabs, brighter than the walls at night") a terrace sees
		// only the dark sky at night: its pale concrete greys and dims with the night, so the roofscape sits under the
		// walls with their lit windows, not over them (the sky fill lands full on a flat top and half on a wall)
		// (the shells' tops only: a shop's step or a plinth in front of a module keeps its tone under the street lamps)
		if (kit_shell) {
			col = mix(col, vec3(luma(col)) * vec3(0.97, 0.98, 1.0), 0.45 * kit_night) * (1.0 - 0.5 * kit_night);
		}
		// a terrace bulb or a stair head's light, not a glowing slab: a few small warm pools on the roofs, each round a
		// point (cells of 9 m, about one in ten lit), bright at its bulb and gone 1.5 m out
		if (kit_shell && kit_night > 0.001) {
			vec2 rc = floor(wpos.xz / 9.0);
			float rh = hash12(rc * 1.37 + 5.3);
			if (rh < 0.1) {
				vec2 bp = (rc + 0.15 + 0.7 * vec2(fract(rh * 17.3), fract(rh * 31.7))) * 9.0;
				float bd = length(wpos.xz - bp);
				vec3 bc = fract(rh * 53.1) < 0.85 ? vec3(1.0, 0.66, 0.38) : vec3(0.85, 0.88, 0.9);
				// (from 40 to 70 m out only: there the bulb itself is under a pixel; nearer, a pool with no fitting on the
				// terrace would break "light has a source", WORLD_LOGIC.md 1)
				emit += bc * col * exp(-bd * bd * 1.6) * 1.2 * kit_night * smoothstep(40.0, 70.0, length(VERTEX));
			}
		}
	}
#endif
#ifdef KIT
	// contact grime (P2-082): baked into the vertex alpha where surfaces meet (the wall foot, the inner corner of a
	// reveal against its door or shutter, under a counter or a step); module_mesh.gd `contact`
	if (!kit_shell && code <= 9 && COLOR.a < 0.999) {
		// (P2-083 step 2, owner: "too clean and sharp") not an even shade: the dirt's edge is ragged (splash, damp and
		// swept dust never stop at a level line), darkest in the corner itself, with dust settled in it; the noise is
		// read with the planar gradients from outside the branch
		// (the band is thinner where the area is kept: a colonnade's feet against the old city's)
		float g = clamp((1.0 - COLOR.a) * (1.0 / 0.42), 0.0, 1.0) * (0.78 + 0.22 * clamp(wear * wear_scale * 2.0, 0.0, 1.0));
		vec4 gn = textureGrad(kit_noise, uv * vec2(1.3, 0.7) * (1.0 / 64.0), tuv_dx * (1.3 / 64.0), tuv_dy * (1.3 / 64.0));
		// the noise moves the band's edge by about half its reach; the corner itself is always in it
		float gm = smoothstep(0.25, 0.75, g + (gn.r - 0.47) * 1.0) * (0.8 + 0.2 * gn.a);
		// (seen through the display curve a surface must lose most of its light to read as dirty, and a floor in the
		// sun sits at the top of the exposure: the dirt is mostly its own dark colour)
		vec3 dirt = vertical ? col * 0.16 + vec3(0.012, 0.01, 0.008) : col * 0.08 + vec3(0.028, 0.024, 0.018);
		col = mix(col, dirt, gm * 0.9);
		col = mix(col, vec3(0.16, 0.13, 0.095), smoothstep(0.75, 1.0, g) * 0.25 * gn.a);
	}
#endif
	ALBEDO = col;
#ifdef KIT
	// (P2-103) the roughness of the part, worked out per vertex (k_rough, vertex()), not from `rough` above: with SSAO on,
	// Godot's depth prepass runs every shader again for its normal and roughness buffer, and a roughness from the whole
	// part chain (or from the many varyings it reads) made the prepass cost about as much as the colour pass's light.
	// Left out: curtains and dust on module glass, boards painted on far shells, grime noise; far shells are one
	// roughness (their walls; shutters and dark panes far off differ little).
	ROUGHNESS = k_rough;
#else
	ROUGHNESS = rough;
#endif
#ifdef KIT
	METALLIC = metal;
	EMISSION = emit;
#else
	METALLIC = sk == 3 ? 0.35 : 0.0;
#endif
#ifdef KIT
	SPECULAR = kspec;
#else
	SPECULAR = pbr > 0.0 ? 0.5 : 0.4;
#endif
#ifndef KIT
	// (no kit sets a backlight: leaving it out keeps the backlight term out of the kit's light loop)
	BACKLIGHT = backlight_tint * col;
#endif
}

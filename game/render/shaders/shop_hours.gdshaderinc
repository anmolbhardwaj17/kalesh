// A shop's hours (P2-313; kit_modules.gd _shop, kit_goods.gd): how far down its rolling shutter is, 0 as the module was
// built (rolled up by day) to 1 down to the step, from its bay's place, its trade (the room code in the custom data:
// interior_rooms.gd encode, ROOMS order) and kit_shut (0 by day to 1 at night; over 1 in the morning, 2 at first light).
// Each shop closes at its own point of the evening; SHOP_LATE is the
// share of a trade still open at night (the bazaars stay lit into the night, owner photo 02 and the layout study; about
// about half in the Chowk, fewer on the market fronts: shop_late, P2-435); a few shops stay shut on any day.
// The goods out front go in with the shutter, and (round 2) the shop's own front boards and their light on the
// pavement go dark with it (surface_b.gdshaderinc board_dark, sign_pool.gdshader). One copy for the kit shaders and the
// sign pools: the includer declares `global uniform float kit_shut` and `hash12` first.
const float SHOP_LATE[15] = { 0.3, 0.8, 0.5, 0.45, 0.3, 0.0, 1.0, 0.45, 0.2, 0.65, 0.9, 0.4, 0.95, 0.4, 0.35 };
// (P2-435) the kit's share of SHOP_LATE (shop_hours.gd KIT_LATE, set per kit material): the Chowk's bazaar keeps about
// half its shops lit at night (owner photo 02), the market fronts of Netaji Subhash Marg few (GOLDEN_STREET.md: "a few
// shop interiors glow", the Radio Market's shutters down with 1 to 3 left open)
uniform float shop_late = 1.0;
// (round 2) the share of each trade already open at dawn (kit_shut over 1, stylised_b.gd light_environment): the tea
// stalls and the halwais' morning fry, a chemist now and then, the hotel desks; the bazaar itself opens through the
// morning (owner's time picker P2-319: at dawn round 1 showed the phone and cloth shops open as at night)
const float SHOP_EARLY[15] = { 0.0, 0.35, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.6, 0.0, 0.95, 0.0, 0.0 };

// (P2-350) a shop drawn as a real folded room carries its room code plus ROOM_FOLD (interior_rooms.gd FOLD)
const int ROOM_FOLD = 32;

// the shop room of a bay's custom data (its fourth float), or -1 (no room); a folded shop's ROOM_FOLD taken off
int shop_room(float custom_a) {
	int r = custom_a >= 2.0 ? int(floor(custom_a * 0.5)) - 1 : -1;
	return r >= ROOM_FOLD ? r - ROOM_FOLD : r;
}

float shop_shut(vec3 o, float custom_a) {
	vec2 c = floor(o.xz * 4.0);
	float h1 = hash12(c * 0.71 + vec2(11.3, 4.7));
	float h2 = hash12(c * 0.43 + vec2(2.9, 17.1));
	float h3 = hash12(c * 0.29 + vec2(23.5, 8.3));
	int room = shop_room(custom_a);
	bool known = room >= 0 && room < 15;
	float day = step(h1, 0.04);
	float t0 = 0.05 + 0.85 * h2;
	if (kit_shut > 1.0) {
		// the morning: kit_shut 1 + how much of the dawn is left; each shop rolls its shutter up at its own point of it
		float early = known ? SHOP_EARLY[room] : 0.2;
		return max(day, step(early, h3) * smoothstep(t0, t0 + 0.05, kit_shut - 1.0));
	}
	float late = (known ? SHOP_LATE[room] : 0.2) * shop_late;
	float night = step(late, h3) * smoothstep(t0, t0 + 0.05, kit_shut);
	return max(day, night);
}

// (round 2) a shop's front board (kit_modules.gd PIECES board_lamp, board_goose, flex, glow: slot front, ground floor bays only) is
// dark at night while its shop is shut: a lit board and its pool over a shut shutter had no shop behind them (verifier
// P2-313 round 1, shop_gali_night_d2). Homes (5) and bays with no room keep their light.
bool board_dark(vec3 o, float custom_a) {
	int room = shop_room(custom_a);
	return room >= 0 && room < 15 && room != 5 && shop_shut(o, custom_a) > 0.5;
}

// (P2-781, owner call 2026-12-02 "P2-781 board lamps after closing") a shut shop's board lamps (a board lit by its own
// lamps or tubes: board_lamp, board_goose, flex) stay on for a share of the shops until 23:30, picked by the shop's
// place alone (never its trade): `board_late` per kit material (shop_hours.gd KIT_BOARD_LATE, the market fronts 0.4),
// the project global kit_signs_late 1 from noon to 23:30 (shop_hours.gd signs_late). Glow boxes and the shop's own
// lights still go dark with the shutter.
global uniform float kit_signs_late;
uniform float board_late = 0.0;
const vec2 LAMP_SALT = vec2(5.3, 29.1);
bool lamp_kept(vec3 o) {
	return kit_signs_late > 0.5 && hash12(floor(o.xz * 4.0) * 0.37 + LAMP_SALT) < board_late;
}

// Limits of the elevation solver (P1-013, MAP_REPAIR.md "Elevation solver"): what a height profile may never do,
// per road class. Grades come from the lane model's class table (model.ts maxGrade). The rest is here, in one
// place, so the solver, the checks and the tests read the same numbers. Pure.
import { DECK_DEPTH, HEADROOM, maxGrade } from '../roads/model.ts';

export { DECK_DEPTH, HEADROOM, maxGrade };

/**
 * Smallest radius of a vertical curve (crest or sag) in metres, by class: the profile's second derivative never
 * exceeds 1 / radius. City design speeds: 500 m is K = 5 m per percent of grade change (about 50 km/h), 150 m is a
 * hump a car takes at 25 km/h. The Phase 0 flyover at ITO came out at 650 m at its tightest.
 */
const CURVE_RADIUS_M: Readonly<Record<string, number>> = {
  motorway: 500, trunk: 500, primary: 500, secondary: 400, tertiary: 300,
  unclassified: 150, residential: 150, living_street: 150, service: 150, road: 150,
  // a foot way keeps no sight distance: its crests and sags are a walking ramp's landings (P1-035)
  pedestrian: 30,
};
/** Ramps and slip roads turn tighter than the main line. */
export const LINK_CURVE_RADIUS_M = 250;

export const minCurveRadius = (cls: string, link: boolean): number => {
  const r = CURVE_RADIUS_M[cls] ?? 150;
  return link ? Math.min(r, LINK_CURVE_RADIUS_M) : r;
};

/** A road over a road, between the two carriageways: the headroom under the deck (IRC: 5.5 m) plus the deck itself. */
export const ROAD_OVER_ROAD_M = HEADROOM + DECK_DEPTH;
/** The same where the two centre lines cross and over a junction's centre, with the prototype's 0.3 m to spare (the Phase 0 decks keep their height). */
export const ROAD_OVER_ROAD_CENTRE_M = ROAD_OVER_ROAD_M + 0.3;
/** A road over a railway line: the wires need 6.5 m above the rail, plus the deck. */
export const RAIL_HEADROOM_M = 6.5;
export const ROAD_OVER_RAIL_M = RAIL_HEADROOM_M + DECK_DEPTH;
/** A railway bridge over a road: the road's headroom plus the girders and the ballast. */
export const RAIL_DECK_DEPTH_M = 1.5;
export const RAIL_OVER_ROAD_M = HEADROOM + RAIL_DECK_DEPTH_M;
/**
 * A railway bridge over a road stands on an embankment, a structure on the one ground (P2-190, map design rule 7
 * "structures are not ground"; the one ground has no embankments in it): the rail top is this far over the highest
 * ground along the bridge (railbridge.ts railBridgeLevel), the road's headroom, the rail deck and 0.3 m to spare, so
 * a road at grade under it keeps its clearance and never dips. Before P2-190 it was 4.5 m over the higher bank and
 * the road dipped 2.3 to 2.6 m in a cut (Minto Road, Kashmere Gate).
 */
export const RAIL_EMBANKMENT_M = RAIL_OVER_ROAD_M + 0.3;
/** Deck over water: the underside of a bridge stays this far above the water (flood level and a margin). */
export const WATER_CLEARANCE_M = 2.5;
export const DECK_OVER_WATER_M = WATER_CLEARANCE_M + DECK_DEPTH;
/** A tunnel's carriageway lies this far under the ground model: the headroom and the roof. */
export const TUNNEL_ROOF_M = 1.2;
export const TUNNEL_COVER_M = HEADROOM + TUNNEL_ROOF_M;
/**
 * The steepest a public road climbs in or out of a tunnel (P2-032; IRC SP 90 underpass approaches, Anmol: "proper
 * grade, about 6 percent or less"). Service ways keep their class limit: the Pragati Maidan basement ramps are 1:10
 * (tunnels.md TUN-T3).
 */
export const TUNNEL_MAX_GRADE = 0.06;
const NO_TUNNEL_CAP = new Set(['service', 'pedestrian', 'footway', 'steps', 'path', 'cycleway']);

/**
 * Per strip the grade cap a tunnel puts on it (Infinity: none): a strip with a tunnel station (kind 1, not a building
 * passage), and the strips joined end to end to one, since OSM often starts the tunnel tag at the foot of its ramp.
 */
export function tunnelGradeCaps(strips: readonly { cls: string }[], joints: readonly { a: { strip: number }; b: { strip: number } }[], tunnels: readonly (ArrayLike<number> | undefined)[]): Float64Array {
  const caps = new Float64Array(strips.length).fill(Infinity);
  const isTunnel = strips.map((_, si) => {
    const t = tunnels[si];
    if (!t) return false;
    for (let i = 0; i < t.length; i++) if (t[i] === 1) return true;
    return false;
  });
  const capped = (si: number): boolean => !NO_TUNNEL_CAP.has((strips[si] as { cls: string }).cls);
  strips.forEach((_, si) => {
    if (isTunnel[si] && capped(si)) caps[si] = TUNNEL_MAX_GRADE;
  });
  for (const j of joints) {
    const a = j.a.strip;
    const b = j.b.strip;
    if (isTunnel[a] && capped(b)) caps[b] = TUNNEL_MAX_GRADE;
    if (isTunnel[b] && capped(a)) caps[a] = TUNNEL_MAX_GRADE;
  }
  return caps;
}
/**
 * Crossfall: the two carriageways of one street, both at grade, never differ by more than this share of the
 * distance between their centre lines (IRC 86: 4 percent superelevation in a city).
 */
export const CROSSFALL_MAX = 0.04;
/** A junction surface never slopes more than this from an arm's cut to its centre. */
export const JUNCTION_SLOPE_MAX = 0.05;

/** Where a structure begins and ends: a road within this of the ground model is at grade. */
export const AT_GRADE_M = 0.6;
/** A road this far off the ground model is on (or in) a structure for certain. */
export const STRUCTURE_M = 2;
/** Above this a raised road stands on piers (a deck); under it, on fill between walls. */
export const DECK_MIN_M = 3;

/** A metro viaduct (P1-035): rail top to the underside of its girder, a 2 m box girder and the track plinth. */
export const METRO_DECK_DEPTH_M = 2.5;
/** Rail level of a viaduct over nothing in particular: a road at grade fits under it anywhere (it runs over streets). */
export const METRO_VIADUCT_M = HEADROOM + METRO_DECK_DEPTH_M;
/** The steepest a metro ramp climbs (Delhi Metro: 4 percent on its elevated ramps). */
export const METRO_MAX_GRADE = 0.04;
/** A foot over bridge: walking surface to the underside of its truss. */
export const FOOT_BRIDGE_DEPTH_M = 1;
/** Half the width of a foot bridge's deck. */
export const FOOT_BRIDGE_HALF_WIDTH_M = 1.5;

// The lane sense rule (ROAD_RULES.md rule 21.5, P2-218): one function, called by the stitch of the road design
// (harness/design/map/tools/roads_stitch.mjs) and by the lane model of an OSM stage (tools/bake/main.ts), so the
// pilot bakes the direction the design gives its lanes. Before P2-218 the stitch alone applied it, the pilot lanes
// stayed one-way from their OSM tags, and a vehicle could leave such a lane and never enter it (100 strips, 9.3 km).
// Pure: no file is read here. The pilot never reads final_network.json (the stitch reads the pilot bake).

/** Road classes that keep their one-way sense: main roads, streets, and their ramps (links). */
export const KEEPS_SENSE = ['trunk', 'primary', 'secondary', 'tertiary', 'motorway'];

/**
 * Rule 21.5: a lane is two-way at walking pace, whatever its tag says. The one-way sense is kept on streets, main
 * roads, ramps and decks. p: { oneway, kind ('lane' and others), pattern, cls, link }.
 */
export function laneTwoWay(p) {
  return !!p.oneway && p.kind === 'lane' && p.pattern !== 'u-turn gap' && p.cls !== 'link' && !p.link && !KEEPS_SENSE.includes(p.cls);
}

/** Rule 21.5, second half: a street no car may use is two-way for the vehicles that may. p: { oneway, car, others }. */
export function noCarTwoWay(p) {
  return !!p.oneway && !p.car && !!p.others;
}

/**
 * The speed kind a baked road has by its class alone, before the design names it: every class below tertiary is a
 * lane (the stitch's kindOf gives the same answer for the pattern such a class gets when no table names the road).
 */
export function classKind(cls, link) {
  return link || KEEPS_SENSE.includes(cls) ? 'road' : 'lane';
}

/** The rule on a baked graph edge of an OSM stage: true when its lanes are built two-way. e: { oneway, cls, link }. */
export function bakedTwoWay(e) {
  return laneTwoWay({ oneway: e.oneway, kind: classKind(e.cls, e.link), cls: e.cls, link: e.link });
}

/** The edges of a lane model input with the rule applied: the same edges, `oneway` false where the rule says so. */
export function walkingPaceSense(edges) {
  return edges.map((e) => (bakedTwoWay({ oneway: e.oneway, cls: e.road.cls, link: e.road.link }) ? { ...e, oneway: false } : e));
}

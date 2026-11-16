// P2-215: THE GROUND TABLE of the Kalesh map. The one place where the ground between the roads is written down.
// Owner, 2026-11-16: everything inside the playable edge is reachable, on foot, by bike and by car off-road. No invisible walls. Empty ground is open nature
// with some things here and there. Only walls, buildings, fences and water stop a player, and each must be visible. No road ends without a visible reason.
// Nothing inside the edge is skyline only. Rules: roads/ROAD_RULES.md section 22.
//   AREAS      every named piece of ground that is not a plain city street: open ground, ground behind a wall, backdrop city between the districts
//   ZONE_RULES what each ground zone of a district file is, by the words of its type; ZONES overrides one zone
//   TRACKS     dirt and forest tracks, foot paths and the few lanes that make the open ground reachable. The stitch adds them to final_network.json
//   PLACES     the few things here and there: a rock, a ruin, a pond, a gate
//   END_REASONS what stands at a road end where no closure, gate or door of the district files says it
//   EDGE_WALKER what a walker meets at each stretch of the map edge
// Positions are game km from India Gate, x east, y north.
// Run: node harness/design/map/tools/roads_ground.mjs   (writes roads/ground.json; tools/roads_reach.mjs checks it; tools/roads_stitch.mjs reads TRACKS)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLOODPLAIN } from './design_geo.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)); const mapDir = path.resolve(here, '..');

// ---------------------------------------------------------------- what stops whom
const ALL = { foot: true, bike: true, car: true };
const FOOT = { foot: true, bike: false, car: false };
const RAIL = 'a park railing with turnstile gates: a walker goes in, a two-wheeler and a car do not';
const TICKET = 'a ticket gate in the monument wall, and steps: on foot inside';
const GATED = 'buildings and compound walls; every lane mouth is shut by a gate (final_network.json closures)';

/** What a ground zone of a district file is, by the words of its type. The first match wins. kind: open (walk, ride and drive over it), walled, city. */
export const ZONE_RULES = [
  { re: 'airfield|airside', kind: 'walled', barrier: 'the airport wall: 3 m, a light every 50 m, a watch tower every 500 m, a double fence inside' },
  { re: 'army land', kind: 'walled', barrier: 'a white army wall with sentry posts: "Army area, no entry"' },
  { re: 'rail_land', kind: 'walled', barrier: 'the railway wall: the yard and its tracks lie behind it' },
  { re: 'golf course', kind: 'walled', barrier: 'the golf course wall, with one guarded gate' },
  { re: 'fort_precinct', kind: 'walled', barrier: 'the fort wall and its dry moat: the gates are sets or ticket gates' },
  { re: 'the Estate behind its wall', kind: 'walled', barrier: 'the Estate wall and its guarded gates' },
  { re: 'ridge forest|ridge scrub|riverside farms|river land|floodplain', kind: 'open', cover: 'forest, scrub or river land', modes: ALL },
  { re: '^riverside|riverfront', kind: 'open', cover: 'river land: the bund, the ghats, the fields', modes: ALL },
  { re: 'behind (its|a|the) (white |high )?walls?|behind high walls|behind a colony gate|between walls', kind: 'walled', barrier: 'a boundary wall with shut gates' },
  { re: 'open_land', kind: 'walled', barrier: 'one continuous wall along Kemal Ataturk Marg, Safdarjung Road and Aurobindo Marg' },
  { re: '\\bpark\\b|garden|memorial lawns|ruins park|ruins over water', kind: 'open', cover: 'a park or a garden', modes: FOOT, modeBarrier: { bike: RAIL, car: RAIL } },
  { re: '.', kind: 'city', barrier: GATED },
];
/** One zone that the words of its type do not describe well. Key: district:zone id. */
export const ZONES = {
  'AR:Z-RANG': { kind: 'walled', barrier: 'the steel mesh fence of the airport approach land, 2.4 m, on the airport side, and the noise wall of the expressway on the other: the approach lights stand inside' },
  'AR:Z-EAST': { kind: 'walled', barrier: 'the white wall of the army quarters east of NH-48 (Shankar Vihar, Subroto Park)' },
  'JP:Z-TEMPLE': { kind: 'walled', barrier: 'the temple wall: red sandstone, 3 m, one gate at the end of its access road, with security sheds and a car park' },
  'RL:Z-BUNG': { kind: 'city', barrier: 'bungalow walls and hedges; a security post with a shut gate stands in every lane mouth' },
  'HM:Z-DEER': { kind: 'open', cover: 'a park', modes: FOOT, modeBarrier: { bike: RAIL, car: RAIL } },
  'SS:Z-TOMB': { kind: 'open', cover: 'a tomb garden', modes: FOOT, modeBarrier: { bike: TICKET, car: TICKET } },
};

// ---------------------------------------------------------------- the areas
// under: true is laid under the district zones (a coarse piece of ground between the districts; a zone drawn over it wins). The others lie on top.
// from: take the outline from roads/frame_layers.json (the map data through the warp): by name, or the polygon whose middle lies near a point.
// was: what the design said of this ground before P2-215 (the gap number of STAGE1_OVERVIEW.md section 11).
const ORR = [[-3.75, -3.77], [-3.56, -3.95], [-3.4, -4.17], [-3.25, -4.45], [-3.1, -4.69], [-2.85, -4.8], [-2.55, -4.93], [-2.3, -5.03], [-2.1, -5.06], [-1.9, -5.11], [-1.751, -5.145]];
const NMM = [[-3.75, -3.77], [-3.86, -3.98], [-4.05, -4.18], [-4.25, -4.33], [-4.43, -4.47], [-4.58, -4.6], [-4.75, -4.62]];
export const AREAS = [
  // ---- under the zones: the ground between the districts
  { id: 'G1-RKP', under: true, name: 'RK Puram and Munirka', real: 'RK Puram, Munirka, Ber Sarai', kind: 'city', was: 'G1: backdrop city behind colony gates with guards', barrier: 'sector walls with shut gates along Rao Tula Ram Marg, the Outer Ring Road and the Ring Road: government flats behind them', now: 'Drive-past city on three sides: the Ring Road, Rao Tula Ram Marg and the Outer Ring Road. Flats behind sector walls', labelAt: [-3.2, -3.85],
    poly: [[-3.64, -2.69], [-3.3, -3.25], [-2.9, -3.6], [-2.4, -3.7], [-1.9, -3.72], [-1.72, -4.0], [-1.7, -4.6], ...ORR.slice().reverse().slice(0, 10), [-3.77, -3.62], [-3.78, -3.4], [-3.76, -3.1], [-3.7, -2.85]] },
  { id: 'G1-VV', under: true, name: 'Vasant Vihar', real: 'Vasant Vihar', kind: 'city', was: 'G1: backdrop city behind colony gates with guards', barrier: 'colony gates with guard huts, shut; plotted houses behind their own walls', now: 'Drive-past city along Rao Tula Ram Marg and the Ring Road', labelAt: [-4.12, -2.95],
    poly: [[-3.64, -2.69], [-3.7, -2.85], [-3.76, -3.1], [-3.78, -3.4], [-3.77, -3.62], [-3.75, -3.77], [-3.9, -3.75], [-4.05, -3.5], [-4.3, -3.3], [-4.55, -3.4], [-4.6, -2.75], [-4.25, -2.35], [-3.95, -2.3]] },
  { id: 'G11', under: true, name: 'The diplomatic enclave', real: 'Chanakyapuri', kind: 'walled', was: 'G11: compounds behind walls, no road; Shanti Path shut by a barrier', barrier: 'embassy compound walls, 3 m, with a police post at every gate', now: 'Shanti Path runs through it from the Ring Road to Kemal Ataturk Marg. The compounds stand behind their walls on both sides', labelAt: [-3.62, -1.75],
    poly: [[-4.2, -1.3], [-3.25, -1.2], [-2.95, -1.55], [-2.9, -1.9], [-3.0, -2.55], [-3.4, -2.5], [-3.75, -2.2], [-4.0, -1.7]] },
  { id: 'G12', under: true, name: 'Delhi Cantonment', real: 'Delhi Cantonment, Naraina', kind: 'walled', was: 'G12: army land behind white walls', barrier: 'white-painted army walls with sentry posts: "Army area, no entry"', now: 'As before: the most believable wall in Delhi', labelAt: [-5.45, -1.9],
    poly: [[-5.4, -1.35], [-6.0, -2.45], [-5.95, -3.4], [-5.55, -3.45], [-5.3, -2.3], [-4.9, -2.35], [-4.45, -2.2], [-4.3, -1.35], [-4.75, -1.0]] },
  { id: 'G5', under: true, name: 'Chhatarpur farm belt', real: 'Ghitorni, Sultanpur, the farms north of MG Road', kind: 'walled', was: 'G5: farm belt behind high walls', barrier: 'farmhouse walls, 3 m, with locked gates and name boards', now: 'As before. The pylon track runs down its west side through the forest', labelAt: [-4.75, -5.6],
    poly: [[-5.3, -5.0], [-5.02, -4.7], [-4.62, -4.78], [-4.3, -5.08], [-4.5, -6.0], [-4.5, -6.35], [-5.3, -6.5], [-5.6, -6.55], [-5.5, -6.1], [-5.6, -5.2]] },
  { id: 'G6', under: true, name: 'Aravalli scrub', real: 'Chhatarpur, Asola, the ridge south of MG Road', kind: 'open', cover: 'thorn scrub and old quarry pits', modes: ALL, was: 'G6: forest and broken ground, no way in', now: 'Open scrub from MG Road to the edge. The edge is the sanctuary wall', labelAt: [-4.6, -6.95],
    poly: [[-7.5, -7.6], [-5.9, -7.3], [-5.6, -6.9], [-4.7, -6.62], [-3.5, -7.2], [-2.1, -6.8], [-1.9, -6.62], [-2.5, -7.3], [-3.4, -7.7], [-4.6, -7.3], [-5.6, -7.45]] },
  { id: 'G16', under: true, name: 'Karol Bagh behind the statue', kind: 'city', was: 'G16: backdrop city', barrier: 'market fronts; the side lanes are gated; Pusa Road is dug up at the statue (a closed arm)', poly: [[-2.95, 3.65], [-2.4, 4.3], [-2.07, 3.67], [-2.2, 3.6], [-2.75, 3.6]] },
  { id: 'G17', under: true, name: 'Sadar Bazar and Idgah hill', kind: 'city', was: 'G17: backdrop city', barrier: 'the rail yard wall and the bazaar fronts; lanes gated', poly: [[-2.4, 4.3], [-1.9, 5.87], [-1.3, 5.9], [-1.41, 4.9], [-1.43, 3.98], [-2.07, 3.67]] },
  { id: 'G19', under: true, name: 'East Delhi roofs', kind: 'city', was: 'G19: backdrop city below the bund', barrier: 'the bund: the colonies stand 4 m below the road behind a retaining wall; every lane down is gated', poly: [[2.6, 6.05], [3.55, 5.7], [4.1, 3.2], [4.25, 2.5], [3.75, 3.0], [3.55, 4.6], [3.3, 5.3]] },
  { id: 'G20', under: true, name: 'Shakarpur and Preet Vihar', kind: 'city', was: 'G20: backdrop city', barrier: 'colony walls behind Mother Dairy Road; lanes gated', poly: [[3.75, 3.0], [4.25, 2.5], [4.45, 2.0], [5.28, 0.45], [4.98, 0.66], [4.66, 0.98], [4.45, 1.3], [4.0, 1.3], [3.8, 2.2]] },
  { id: 'G7', under: true, name: 'South Delhi colonies', kind: 'city', was: 'G7 and G8: backdrop city', barrier: 'the railway embankment, the nallah wall and colony gates', poly: [[-1.1, -3.2], [0.5, -3.45], [2.9, -3.0], [3.05, -3.22], [0.45, -3.49], [-1.02, -4.3], [-1.1, -4.4]] },
  { id: 'KHADAR', under: true, name: 'Yamuna khadar', real: 'the floodplain of the Yamuna, both banks, from the ISBT bridge to the Nizamuddin bridge', kind: 'open', cover: 'floodplain: fields, reeds, sand bars, the bund and the ghats', modes: ALL, was: 'G19, G21 and river land: seen from the bund and the Ring Road, never entered', now: 'Open river land on both banks. The ghat lanes, the bund road, the Khadar tracks and the old bund track lead into it. The memorial lawns keep their railings', labelAt: [2.45, 4.1], poly: FLOODPLAIN },
  // ---- over the zones: what P2-215 made, and the few places a zone does not describe
  { id: 'SRIDGE', name: 'The Southern Ridge', real: 'the university ridge and the South-Central Ridge up to Sanjay Van', kind: 'open', cover: 'ridge forest: red rock, keekar and thorn scrub', modes: ALL, was: 'G2: ridge forest behind the university wall and a forest fence. No road in', now: 'Open forest between the Outer Ring Road, Nelson Mandela Marg and Sanjay Van. Walk, ride and drive it off-road. The ridge track crosses it, the rocks track runs down to the Sanjay Van tracks', labelAt: [-3.75, -4.4],
    poly: [...ORR.slice(0, 5), [-2.95, -4.78], [-2.95, -5.0], [-4.1, -5.1], [-4.3, -5.08], [-4.62, -4.78], ...NMM.slice().reverse().slice(1)] },
  { id: 'ABP', name: 'Aravalli Biodiversity Park', real: 'the Aravalli Biodiversity Park at Vasant Vihar: old mining pits gone back to scrub', kind: 'open', cover: 'scrub, grass and quarry pits', modes: ALL, was: 'G2 and G3: forest with no way in; the malls a skyline', now: 'Open scrub west of Nelson Mandela Marg, with the quarry track round the old pit', labelAt: [-4.3, -3.82],
    poly: [[-3.9, -3.75], ...NMM.slice(1), [-4.9, -4.5], [-4.75, -4.2], [-4.62, -3.9], [-4.55, -3.4], [-4.3, -3.3], [-4.05, -3.5]] },
  { id: 'SHANKAR', name: 'Shankar Vihar', real: 'Shankar Vihar, army quarters', kind: 'walled', from: [{ layer: 'closedLand', name: 'Shankar Vihar' }], was: 'G1: backdrop', barrier: 'the white wall of the army quarters, with a sentry gate on NH-48', now: 'As before: behind its wall. Nelson Mandela Marg passes its south corner', labelAt: [-5.02, -3.4] },
  { id: 'RANGPURI', name: 'Rangpuri hill', real: 'Rangpuri pahari, east of NH-48', kind: 'open', cover: 'ridge scrub and rock', modes: ALL, was: 'G4: ridge scrub and farmhouse walls behind the highway barrier', now: 'Open scrub on both sides of Nelson Mandela Marg. Planes on final approach pass low over it. The pylon track starts here', labelAt: [-5.2, -4.62],
    poly: [[-5.27, -3.78], [-5.19, -4.1], [-5.1, -4.32], [-4.95, -4.47], [-4.75, -4.62], [-5.02, -4.7], [-5.3, -5.0], [-5.48, -4.95], [-5.45, -4.5], [-5.4, -4.05]] },
  { id: 'RFOREST', name: 'Rangpuri forest', real: 'the protected forest strip between Rangpuri and Ghitorni', kind: 'open', cover: 'forest under a pylon line', modes: ALL, from: [{ layer: 'green', near: [-5.23, -6.48] }], was: 'G4 and G5: forest and farm walls, no way in', now: 'Open forest, 2 km long. The pylon track runs through it from Nelson Mandela Marg to MG Road', labelAt: [-5.2, -5.75] },
  { id: 'VKMALLS', name: 'Vasant Kunj malls', real: 'the three malls at the south end of Nelson Mandela Marg', kind: 'city', was: 'G3: skyline only, mall lights above the trees, no road', barrier: 'the mall buildings. Their forecourt lane, drop-off bays and plaza are open', now: 'A real place on Nelson Mandela Marg: three lit boxes with a forecourt lane. Drive-past, with a plaza to stand in',
    poly: [[-4.32, -4.45], [-4.3, -4.6], [-4.45, -4.7], [-4.58, -4.62], [-4.43, -4.48]] },
  { id: 'DEER', name: 'Deer Park and the Rose Garden', real: 'Deer Park, the District Park and the Rose Garden at Hauz Khas', kind: 'open', cover: 'a wooded park', modes: FOOT, modeBarrier: { bike: RAIL, car: RAIL }, from: [{ layer: 'green', near: [-2.54, -4.64] }, { layer: 'green', name: 'Deer Park' }, { layer: 'green', name: 'Rose Garden' }], was: 'behind its wall', now: 'A park a walker enters by its gates: from the village road, the tank walk and the Outer Ring Road', labelAt: [-2.2, -4.92] },
  { id: 'NEHRU', name: 'Nehru Park', real: 'Nehru Park, Chanakyapuri', kind: 'open', cover: 'a park', modes: FOOT, modeBarrier: { bike: RAIL, car: RAIL }, poly: [[-3.27, -1.9], [-2.98, -1.88], [-2.95, -2.3], [-3.27, -2.27]], was: 'G11: behind the embassy walls', now: 'A park with its gate on Shanti Path, open on foot', labelAt: [-3.1, -2.12] },
  { id: 'RAJGHAT', name: 'The memorial lawns', real: 'Raj Ghat, Shanti Van, Vijay Ghat', kind: 'open', cover: 'memorial lawns', modes: FOOT, modeBarrier: { bike: RAIL, car: RAIL }, from: [{ layer: 'green', name: 'Raj Ghat' }], was: 'seen from the Ring Road', now: 'On foot, by the memorial gates' },
  { id: 'LANDFILL', name: 'Ghazipur landfill', real: 'the Ghazipur landfill: a garbage hill of 65 m by NH-9', kind: 'open', cover: 'a garbage hill: grey slopes, smoke, kites, haul roads', modes: ALL, was: 'G19: skyline only ("the landfill hill")', now: 'A real place. A haul road climbs it from the weighbridge gate on Mother Dairy Road to the top. Walk it, ride it, drive it. A dark place with its own look', labelAt: [4.55, 0.47],
    poly: [[4.25, 0.42], [4.2, 0.75], [4.45, 0.97], [4.66, 0.975], [4.8, 0.855], [4.97, 0.67], [4.92, 0.46], [4.75, 0.32], [4.5, 0.27]] },
  { id: 'CHHAT', name: 'Chhatarpur farms, the south tip', real: 'the farms round the Chhatarpur temples', kind: 'walled', was: 'G6: scrub and farm lanes that end at locked gates', barrier: 'farm walls with locked gates; the temple spires stand beyond the edge', poly: [[-3.75, -7.0], [-3.3, -7.05], [-3.25, -7.32], [-3.62, -7.38]] },
  { id: 'LKM7', name: 'The house on Lok Kalyan Marg', real: 'the Prime Minister\'s residence, 7 Lok Kalyan Marg', kind: 'walled', was: 'G22: bungalows behind hedges. Lok Kalyan Marg stopped 280 m in with nothing at its end', barrier: 'a 4 m wall with wire and watch towers; steel crash gates of the guard force across Lok Kalyan Marg', now: 'Lok Kalyan Marg ends at the crash gates, as the real road does. Kemal Ataturk Marg passes behind the compound', labelAt: [-2.72, -1.6],
    poly: [[-2.95, -1.47], [-2.6, -1.45], [-2.5, -1.52], [-2.5, -1.75], [-2.8, -1.62], [-2.98, -1.5]] },
  { id: 'SAFD', name: 'Safdarjung airfield', real: 'Safdarjung Airport', kind: 'walled', from: [{ layer: 'closedLand', name: 'Safdarjung Airport' }], was: 'G10: open land behind a long wall', barrier: 'the airfield wall along Aurobindo Marg, with a guarded gate' },
];

// ---------------------------------------------------------------- the tracks (the stitch adds them: tools/roads_stitch.mjs, in the form of its repair table)
// a, b: how an end lands. Default: on a junction within 15 m, else a new T junction on the nearest usable line within 30 m. line: that reach in km. onto: only pieces whose id matches. free: where it is drawn.
const H = (re) => ({ line: 0.09, onto: re });
const TR = (id, name, pattern, w, pts, why, o = {}) => ({ add: { id, name: name || '', nameKind: o.nameKind || (name ? 'invented' : ''), cls: 'residential', w, lvl: 0, oneway: false, status: 'open', pattern, source: o.source || 'invented', kind: 'ground track', track: true, pts, why, ...(o.a ? { a: o.a } : {}), ...(o.b ? { b: o.b } : {}), ...(o.ends ? { ends: o.ends } : {}), ...(o.d ? { d: o.d } : {}) } });
export const GROUND_FIXES = [
  { id: 'G01', ground: true, what: 'The Southern Ridge: the ridge track and the rocks track', where: [-3.7, -4.6], why: 'Owner, 2026-11-16: the Southern Ridge is open forest with dirt tracks, walkable and drivable. Two tracks make every part of it less than 400 m from a way in, and join the tracks of Sanjay Van',
    ops: [TR('GT01', 'Ridge track', 'forest track', 3.5, [[-3.26, -4.44], [-3.4, -4.56], [-3.6, -4.62], [-3.8, -4.56], [-4.0, -4.45], [-4.24, -4.33]], 'From the university gate on the Outer Ring Road over the crest of the ridge to Nelson Mandela Marg, 1.1 km: one lane of broken tar and red dirt, a forest gate with a boom left open at each end. No lights', { a: H(/^H011$/), b: H(/^H012$/), d: 'HM' }),
      TR('GT02', 'Rocks track', 'forest track', 3, [[-3.6, -4.62], [-3.66, -4.8], [-3.8, -4.97], [-3.88, -5.2], [-3.9, -5.405]], 'From the ridge track south past the Parthasarathy Rocks, down through the forest to the pond where the Sanjay Van track ends (HM-T1). The two forests are one: a walker, a scooter or a jeep goes from the ring road to Amrai Lane without touching tar', { a: { line: 0.05, onto: /^GT01$/ }, b: { node: 0.03, any: true }, d: 'HM' })] },
  { id: 'G02', ground: true, what: 'Aravalli Biodiversity Park: the quarry track', where: [-4.3, -3.8], why: 'Open scrub with a way round it: the track leaves Nelson Mandela Marg, circles the old quarry pit and comes back to the road 400 m on',
    ops: [TR('GT03', 'Quarry track', 'dirt track', 4, [[-4.05, -4.18], [-4.2, -4.07], [-4.38, -3.98], [-4.48, -3.8], [-4.38, -3.62], [-4.18, -3.58], [-4.02, -3.72], [-3.87, -3.99]], 'A loop of 1.3 km through the scrub of the old mining pits: red walls, green water in the deepest pit, nilgai at dusk', { a: H(/^H012$/), b: H(/^H012$/), d: 'HM' })] },
  { id: 'G03', ground: true, what: 'Rangpuri: the pylon track to MG Road', where: [-5.2, -5.5], why: 'The forest strip between Rangpuri and the farm belt was shut in on every side. One track under the pylon line joins Nelson Mandela Marg to MG Road through it: the off-road way between the two far roads',
    ops: [TR('GT04', 'Pylon track', 'dirt track', 4, [[-4.95, -4.47], [-5.06, -4.7], [-5.16, -5.0], [-5.2, -5.5], [-5.21, -6.0], [-5.21, -6.4], [-5.2, -6.49]], 'The service track of the power line: 2.1 km of dirt between the forest and the farm walls, from Rangpuri hill to MG Road. Tankers and tractors use it. Dust by day, no light by night', { a: H(/^H012$/), b: { line: 0.09, onto: /^H003$/ }, d: 'GG' })] },
  { id: 'G04', ground: true, what: 'Vasant Kunj malls: the forecourt lane', where: [-4.45, -4.58], why: 'Owner, 2026-11-16: nothing inside the edge is skyline only. The mall lights were a skyline item with no road. They are a place now: three malls on Nelson Mandela Marg with one forecourt lane',
    ops: [TR('GT05', 'Mall row', 'mall lane', 7, [[-4.4, -4.45], [-4.37, -4.54], [-4.45, -4.63], [-4.56, -4.6]], 'The forecourt lane of the three malls: drop-off bays, a taxi rank, the ramp mouths of the car parks (barred), a plaza with steps. It leaves Nelson Mandela Marg and comes back to it', { a: H(/^H012$/), b: H(/^H012$/), d: 'HM' })] },
  { id: 'G05', ground: true, what: 'Ghazipur landfill: the gate on Mother Dairy Road and the haul road to the top', where: [4.55, 0.6], why: 'Owner, 2026-11-16: the landfill is a real, reachable place, walkable and drivable by tracks, with its own look. The gate stands on the ground stretch of Mother Dairy Road, 330 m before the Ghazipur junction. A gap in the median lets a truck turn in from either side',
    ops: [{ add: { id: 'GT06', name: '', cls: 'secondary', pattern: 'u-turn gap', w: 14, lvl: 0, oneway: false, status: 'drive', source: 'invented', kind: 'median crossing at a junction', track: true, pts: [[4.82, 0.885], [4.814, 0.879]], a: { node: 0.004, line: 0.006 }, b: { node: 0.004, line: 0.006 }, d: 'JP', why: 'The landfill gate junction: a signalled gap in the median of Mother Dairy Road, for the garbage trucks' } },
      TR('GT07', 'Landfill haul road', 'dirt track', 6, [[4.814, 0.879], [4.74, 0.82], [4.6, 0.84], [4.45, 0.82], [4.33, 0.68], [4.33, 0.5], [4.48, 0.38], [4.68, 0.4], [4.8, 0.52], [4.76, 0.66], [4.62, 0.7], [4.52, 0.6]], 'From the weighbridge gate round the hill and up to the top, 1.9 km: packed garbage and rubble, truck ruts, gas vents burning. A spiral, 65 m of climb at 4 to 7%. Garbage trucks crawl up it all day', { a: { node: 0.004, line: 0.006 }, b: { free: true }, d: 'JP', ends: 'the top of the landfill: a flat of rubble where the trucks tip and turn. Kites, smoke, the whole city below' })] },
  { id: 'G06', ground: true, what: 'The east bank south of Laxmi Nagar: the old bund track', where: [3.4, 0.4], why: 'The river land between Laxmi Nagar and NH-9 had no way in: the south half of Pushta Road was cut for the east loop. It comes back as a dirt track on the old bund, so the fields, the wood and the west wall of the temple grounds are reached',
    ops: [TR('GT08', 'Old bund track', 'farm track', 4, [[3.375, 1.337], [3.36, 1.1], [3.31, 0.8], [3.22, 0.5], [3.17, 0.2], [3.25, -0.1], [3.45, -0.3], [3.7, -0.36], [3.9, -0.24]], 'The old bund road, left to the farmers: 1.9 km of dirt from the last lane of Laxmi Nagar south under the railway and round to the temple wall. Fields on the river side, a wood on the other', { a: { node: 0.02 }, b: { free: true }, d: 'JP', ends: 'the west wall of the temple grounds: a locked service gate, a guard hut, a tea stall under a neem tree' })] },
];
export const TRACKS = GROUND_FIXES.flatMap((F) => F.ops.filter((o) => o.add).map((o) => ({ id: o.add.id, name: o.add.name, pattern: o.add.pattern, widthM: o.add.w, pts: o.add.pts, why: o.add.why, fix: F.id })));

// ---------------------------------------------------------------- the few things here and there
// was: the skyline landmark this place replaces (tools/design_geo.mjs LANDMARKS).
export const PLACES = [
  { id: 'munirka', name: 'Munirka crossing', at: [-3.75, -3.77], kind: 'junction', what: 'where the Outer Ring Road, Rao Tula Ram Marg and Nelson Mandela Marg meet: a signal, a bus stand, the market wall of the village' },
  { id: 'jnu_gate', name: 'The university gate', at: [-3.26, -4.44], kind: 'gate', what: 'the north gate of the university on the Outer Ring Road: tea stalls open all night, posters on every wall. The ridge track starts beside it' },
  { id: 'psr', name: 'Parthasarathy Rocks', at: [-3.68, -4.84], kind: 'lookout', what: 'a bare rock outcrop above the trees, the highest point of the ridge: the city lights all round, planes on approach to the west' },
  { id: 'shikargah', name: 'The roofless lodge', at: [-3.84, -4.52], kind: 'ruin', what: 'a small hunting lodge of rubble stone beside the ridge track, its dome fallen in: three arches, bats, a fire ring of bricks' },
  { id: 'neela', name: 'The blue pond', at: [-4.22, -4.14], kind: 'water', what: 'a rain pond in a hollow of the ridge by Nelson Mandela Marg: reeds, egrets, a broken pump house' },
  { id: 'quarry', name: 'The old quarry pit', at: [-4.42, -3.82], kind: 'pit', what: 'a mining pit 30 m deep in the Biodiversity Park: red rock walls, green water, a goat path down' },
  { id: 'vkmalls', name: 'Vasant Kunj malls', at: [-4.42, -4.56], kind: 'place', was: 'Vasant Kunj mall lights (skyline)', what: 'three malls in a row on Nelson Mandela Marg: lit glass boxes, a forecourt lane, a plaza. A night landmark you can now drive up to' },
  { id: 'pylon', name: 'The pylon line', at: [-5.2, -5.5], kind: 'track', what: 'the middle of the pylon track: steel towers marching south through the forest, farm walls on the east' },
  { id: 'landfill_top', name: 'Ghazipur landfill, the top', at: [4.52, 0.6], kind: 'dark place', was: 'Ghazipur landfill (skyline)', what: 'the flat top of the garbage hill, 65 m up: kites and smoke, rag pickers, trucks tipping. The east of the city lies below' },
  { id: 'landfill_gate', name: 'The weighbridge gate', at: [4.8, 0.87], kind: 'gate', what: 'the landfill gate on Mother Dairy Road: a weighbridge, a queue of garbage trucks, the fish and poultry market across the road' },
  { id: 'akshardham_gate', name: 'Akshardham gate', at: [4.312, -0.105], kind: 'gate', what: 'the end of the temple road: security sheds, a car park, the gate in the sandstone wall. The temple stands behind its wall' },
  { id: 'bund_gate', name: 'The temple back gate', at: [3.9, -0.24], kind: 'gate', what: 'where the old bund track ends at the west wall of the temple grounds: a locked service gate and a tea stall' },
  { id: 'lkm_gate', name: 'The gate on Lok Kalyan Marg', at: [-2.567, -1.566], kind: 'gate', what: 'steel crash gates of the guard force across the road, a watch tower, sandbag posts, a turning loop in front. The road beyond is shut for good' },
  { id: 'samrat', name: 'The Panchsheel corner', at: [-3.0, -1.53], kind: 'bend', what: 'where Shanti Path, bending east, becomes Kemal Ataturk Marg: a hotel tower, a flower stall, the first wall of the Race Course' },
  { id: 'moti_bagh', name: 'Moti Bagh crossing', at: [-3.626, -2.686], kind: 'junction', what: 'under the Ring Road flyover: Shanti Path arrives from the embassies, Rao Tula Ram Marg leaves for Munirka' },
  { id: 'nehru_park', name: 'Nehru Park', at: [-3.1, -2.02], kind: 'park', what: 'lawns and old trees on Shanti Path: morning walkers, a concert stage' },
  { id: 'race_gate', name: 'The Race Course gate', at: [-2.62, -1.79], kind: 'gate', what: 'the members\' gate of the Race Course on Kemal Ataturk Marg: white posts, a guard, the stands beyond the wall' },
  { id: 'iit_x', name: 'The IIT crossing', at: [-1.744, -5.145], kind: 'junction', what: 'where the Outer Ring Road leaves Aurobindo Marg west and the station road leaves east to the Hauz Khas Metro gate' },
];

// ---------------------------------------------------------------- road ends that need their reason said here
export const END_REASONS = [
  { at: [-2.567, -1.566], kind: 'security gate', what: 'the crash gates of the guard force on Lok Kalyan Marg: steel gates, a watch tower, a 4 m wall with wire on both sides. Real. The two carriageways meet in a turning loop before them' },
  { at: [-5.782, -3.147], kind: 'forecourt', what: 'the end of the hotel avenue of Udaan City: the porch of the last hotel and a turning loop round a fountain. The airport wall stands behind the hotel' },
  { at: [-1.25, -5.262], kind: 'forecourt and works wall', what: 'the Hauz Khas Metro gate: an auto rank and a bus bay. The ring road beyond is shut by the hoarding of the Metro works, wall to wall' },
];

// ---------------------------------------------------------------- the edge: what a walker meets
/** One line per edge stretch (roads/edge.json): what stands on the line and stops a walker. Open ground runs up to it, so it must be seen. */
export const EDGE_WALKER = {
  'The Yamuna, north': 'water: the river. The far bank is backdrop',
  'ISBT stack and the GT Road naka': 'the booths and barriers of the naka, and the works hoarding of the stack',
  'Civil Lines walls and the Subzi Mandi rail cutting': 'compound walls, then the wall of the rail cutting',
  'Rani Jhansi Road and Idgah hill': 'shop fronts and the retaining wall of the hill',
  'The Central Ridge forest': 'the boundary wall of the reserved forest: rubble stone, 2 m, with a wire top, as the real Ridge has. Thorn hedge on the inside',
  'Delhi Cantonment walls': 'white army walls',
  'The airport wall': 'the airport wall, 3 m',
  'Rangpuri hill and the expressway wall': 'the noise wall of the expressway and the farm walls behind it',
  'The Gurugram toll plaza': 'the toll booths and the crash barriers beside them',
  'Aravalli scrub and farm walls': 'the wall of the wildlife sanctuary (rubble stone, 2 m) and, between its runs, farm walls and the lip of a quarry',
  'Golf course, Siri forest and colony gates': 'the golf course wall and colony walls',
  'South Extension walls': 'colony and market walls',
  'The ring railway embankment and the Barapullah nallah': 'the railway embankment with its wall, and the concrete channel of the nallah',
  'The Yamuna, south': 'water: the river',
  'The NH-9 embankment and the temple grounds': 'the embankment of the highway, 6 m, with a crash wall on top; the temple wall',
  'Colony walls behind Mother Dairy Road': 'colony walls',
  'The east bund: roofs below the road': 'the parapet of the bund road and the 4 m drop behind it',
  'The Yamuna, north-east': 'water: the river',
};

// ---------------------------------------------------------------- closures: what spans the mouth (rule 22.5)
/** A side closure stops a walker too. From the kind a district table gives it, what physically spans the mouth, wall to wall. */
export function closureBarrier(kind = '') {
  const k = kind.toLowerCase();
  if (/handcart|narrows/.test(k)) return 'an iron grille gate across the gali mouth (a kucha gate), shut and chained; the handcart and the water drum stand in front of it';
  if (/bollard/.test(k)) return 'chained bollards and, behind them, a locked grille from wall to wall';
  if (/barricade|works/.test(k)) return 'a barricade of sheets and boards from wall to wall, with its reason on a board';
  if (/door/.test(k)) return 'a steel door, shut';
  if (/wall/.test(k) && !/gate/.test(k)) return 'the wall itself; its gate opens only in the mission';
  if (/boom|security post|guard hut/.test(k) && !/gate/.test(k)) return 'a boom for vehicles and, beside it, a wicket gate in a railing that runs to both walls, shut; the guard hut stands behind';
  if (/gate/.test(k)) return 'a shut gate from wall to wall' + (/chain/.test(k) ? ', chained' : '') + (/guard/.test(k) ? ', with its guard hut' : '');
  return 'a shut gate from wall to wall';
}

// ---------------------------------------------------------------- write roads/ground.json
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const layers = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/frame_layers.json'), 'utf8'));
  const cen = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
  const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const missing = [];
  const areas = AREAS.map(({ poly, from, ...a }) => { const rings = poly ? [poly] : []; for (const f of from || []) { const hit = (layers[f.layer] || []).filter((g) => (f.name ? g.n === f.name : true) && (f.near ? Math.hypot(cen(g.p)[0] - f.near[0], cen(g.p)[1] - f.near[1]) < 0.15 : true)); if (!hit.length) missing.push(a.id + ': ' + JSON.stringify(f)); for (const g of hit) rings.push(g.p); }
    return { ...a, km2: r3(rings.reduce((s, r) => s + area(r), 0)), rings: rings.map((r) => r.map((q) => [r3(q[0]), r3(q[1])])) }; });
  const out = { _doc: 'THE GROUND of the Kalesh map (P2-215; rules: roads/ROAD_RULES.md section 22). What the ground between the roads is, for the reach check (tools/roads_reach.mjs) and the grey world. areas: named pieces of ground. kind open: a player walks, rides and drives over it (modes says who; modeBarrier what stops the others). kind walled: behind a visible wall or fence (barrier). kind city: buildings (barrier). under: laid under the ground zones of the district files; the others lie on top. zoneRules and zones: what each ground zone of a district file is. Ground no area or zone names: water is water, closed land of the map data is walled, wild green of the map data is open, park green is open on foot, the rest is city. tracks: the dirt and forest tracks (they are pieces of final_network.json, src "ground track"). places: the few things here and there. endReasons: what stands at a road end that no closure says. edgeWalker: what a walker meets at each edge stretch. Game km, x east, y north. Made by tools/roads_ground.mjs.',
    made: new Date().toISOString().slice(0, 10), zoneRules: ZONE_RULES, zones: ZONES, areas, tracks: TRACKS, places: PLACES, endReasons: END_REASONS, edgeWalker: EDGE_WALKER,
    sheets: [['south', [-5.75, -6.75, -1.45, -2.2], 330, 'the south, with the Southern Ridge'], ['southwest_lutyens', [-4.5, -3.0, -1.9, -0.9], 520, 'south-west of Lutyens'], ['east', [2.7, -1.75, 5.35, 2.55], 500, 'the landfill and Akshardham']] };
  fs.writeFileSync(path.join(mapDir, 'roads/ground.json'), JSON.stringify(out, null, 1));
  console.log('ground.json: areas', areas.length, '| open', areas.filter((a) => a.kind === 'open').length, r3(areas.filter((a) => a.kind === 'open').reduce((s, a) => s + a.km2, 0)), 'km2 | walled', areas.filter((a) => a.kind === 'walled').length, '| city', areas.filter((a) => a.kind === 'city').length, '| tracks', TRACKS.length, '| places', PLACES.length);
  for (const m of missing) console.log('  NOT FOUND in the frame layers:', m);
}

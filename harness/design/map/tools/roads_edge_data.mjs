// P2-186: THE MAP EDGE as approved by the owner on 2026-11-16 (EDGE_PLAN.md), as data. Game km, x east, y north.
// It has no imports, so tools/design_geo.mjs can take MAP_EDGE from here.
// Natural stretches (river, forest, scrub) are eased. Man-made stretches keep their corners (ROAD_RULES.md section 17).
// The lines are the approved sketch. Each man-made stretch is fitted to its real line by the district run that owns it.

export const NATURAL = new Set(['river', 'forest', 'scrub']);
export const WHAT = { river: ['#3f86c6', 'River and floodplain'], forest: ['#3c8a3c', 'Forest'], scrub: ['#a08a4a', 'Scrub, rock and farm walls'], wall: ['#7a6a58', 'Walls and gates (army, colonies, compounds)'], fence: ['#8e8e8e', 'Airport wall'], rail: ['#333333', 'Rail yard or rail embankment'], drain: ['#4aa3a0', 'Drain (nallah)'], bund: ['#b7791f', 'Road embankment or bund'], works: ['#c0392b', 'Works at an interchange'], toll: ['#c0392b', 'State border toll or naka'] };

/** The designed airport ("Dilli International"): the real one is the reference, not the plan. A plain four-sided field,
 * runways on the real headings, Terminal 3 and its approach at their real places. All inside one 3 m wall. */
export const AIRPORT = {
  fence: [[-5.95, -2.44], [-9.3, -1.54], [-9.3, -4.45], [-6.45, -4.45], [-5.95, -3.7]], // north-east, north-west, south-west, south-east, and the bend on the city side (that side runs 300 m west of NH-48 and is inside the map)
  gate: { at: [-5.95, -3.6], name: 'Airport road gate' }, // 200 m south of the first place (2026-11-16): the airport road now comes from the moved Mehmaanpur flyover on its real bearing
  runways: [ // each points west, out of the city: take-off is always westward
    { ref: '09/27', a: [-6.3, -2.55], b: [-8.9, -1.85] }, { ref: '10/28', a: [-6.3, -2.9], b: [-8.9, -2.2] },
    { ref: '11L/29R', a: [-6.3, -3.95], b: [-9.0, -3.85] }, { ref: '11R/29L', a: [-6.5, -4.2], b: [-9.1, -4.15] }],
  landside: [[-5.95, -3.46], [-6.9, -3.2], [-7.55, -3.2], [-7.55, -3.6], [-6.9, -3.62], [-5.95, -3.7]], // the airport road and the forecourt: open ground inside the wall line, walled off from the airside
  apron: [-8.0, -3.25, 0.75, 0.5], // set AR-S1
  wallM: 3, lightEveryM: 50, towerEveryM: 500,
};
export const airportPerimeterRoad = () => { const f = AIRPORT.fence, c = f.reduce((a, p) => [a[0] + p[0] / f.length, a[1] + p[1] / f.length], [0, 0]); const g = f.map((p) => { const d = Math.hypot(p[0] - c[0], p[1] - c[1]); return [p[0] + ((c[0] - p[0]) / d) * 0.09, p[1] + ((c[1] - p[1]) / d) * 0.09]; }); return g.concat([g[0]]); };
export const airportTowers = () => { const f = AIRPORT.fence, out = []; for (let i = 0; i < f.length; i++) { const a = f[i], b = f[(i + 1) % f.length]; const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (AIRPORT.towerEveryM / 1000))); for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); } return out; };

/** The edge, clockwise from the river in the north. what: the feature that forms that stretch. */
export const EDGE = [
  { what: 'river', name: 'The Yamuna, north', p: [[1.55, 6.72], [1.0, 6.78], [0.5, 6.72]] },
  { what: 'works', name: 'ISBT stack and the GT Road naka', p: [[0.5, 6.72], [0.1, 6.7], [-0.35, 6.62]] },
  // step 3 (the stitch, 2026-11-16), parked default of batch 2b: the two north-west stretches are fitted to real lines. Civil Lines keeps its wall line as far as drive-through streets
  // run north of the yard (Nityanand Marg, Boulevard Road: rule 17.5), then drops to the cutting of the railway toward Subzi Mandi and follows its north side to the Rani Jhansi Road bridge.
  // Was: [[-0.35, 6.62], [-0.95, 6.45], [-1.45, 6.05], [-1.85, 5.55]] ('Civil Lines walls and the rail cutting').
  { what: 'wall', name: 'Civil Lines walls and the Subzi Mandi rail cutting', p: [[-0.35, 6.62], [-0.95, 6.45], [-1.45, 6.05], [-1.62, 5.775], [-1.78, 5.83], [-1.905, 5.87]] },
  // The west stretch follows the west side of Rani Jhansi Road down to the Idgah Road junction, then Faiz Road below the Idgah hill, then stays 350 m beyond the statue junction (rule 17.5).
  // Was: [[-1.85, 5.55], [-2.2, 5.05], [-2.4, 4.45], [-2.6, 3.95], [-2.95, 3.65]] ('The rail yards and Idgah hill', what: rail).
  { what: 'wall', name: 'Rani Jhansi Road and Idgah hill', p: [[-1.905, 5.87], [-1.93, 5.8], [-1.985, 5.56], [-2.14, 5.46], [-2.245, 5.28], [-2.284, 5.13], [-2.22, 4.82], [-2.19, 4.62], [-2.28, 4.41], [-2.39, 4.12], [-2.6, 3.95], [-2.95, 3.65]] },
  { what: 'forest', name: 'The Central Ridge forest', p: [[-2.95, 3.65], [-3.2, 3.25], [-3.5, 2.5], [-3.98, 1.5], [-4.28, 0.6], [-4.75, -0.4], [-5.05, -0.95], [-5.35, -1.4]] },
  { what: 'wall', name: 'Delhi Cantonment walls', p: [[-5.35, -1.4], [-5.5, -2.0], [-5.95, -2.44]] },
  { what: 'fence', name: 'The airport wall', p: AIRPORT.fence.slice(0, 4) },
  { what: 'scrub', name: 'Rangpuri hill and the expressway wall', p: [[-6.45, -4.45], [-6.65, -4.8], [-6.68, -5.2], [-7.1, -5.55], [-7.45, -6.05], [-7.78, -6.6], [-8.0, -6.95], [-8.12, -7.42]] },
  { what: 'toll', name: 'The Gurugram toll plaza', p: [[-8.12, -7.42], [-7.85, -7.62], [-7.5, -7.6]] },
  { what: 'scrub', name: 'Aravalli scrub and farm walls', p: [[-7.5, -7.6], [-6.5, -7.36], [-5.6, -7.12], [-4.8, -6.92], [-4.0, -6.85], [-3.45, -7.25], [-2.7, -7.25], [-2.25, -7.0], [-1.9, -6.62]] }, // step 3, parked default of batch 2d: was ..., [-2.7, -7.25], [-1.9, -7.1], [-1.2, -6.95], [-0.95, -6.4]
  // step 3, parked default of batch 2d (question 2): the south half is pulled in to 350 m from Aurobindo Marg (the green line of the Hauz Khas sheet). Was: [[-0.95, -6.4], [-0.9, -5.7], [-0.95, -5.0], [-1.0, -4.5], [-1.02, -4.3]]
  { what: 'wall', name: 'Golf course, Siri forest and colony gates', p: [[-1.9, -6.62], [-1.75, -6.3], [-1.35, -5.9], [-1.0, -5.45], [-0.95, -5.0], [-1.0, -4.5], [-1.02, -4.3]] }, // moved out by up to 350 m on 2026-11-16 so the Yellow Line tunnel stays inside the map (owner choice 10)
  { what: 'wall', name: 'South Extension walls', p: [[-1.02, -4.3], [-0.5, -4.34], [0.05, -4.48], [0.38, -4.3], [0.45, -3.9], [0.45, -3.487]] }, // step 3: one more run north to the rail embankment (was to [0.45, -3.9])
  // step 3, parked default of batch 2c (question 2): west of Mathura Road the stretch lies 15 m beyond the south side of the ring railway embankment; east of it the line is kept (beyond exit X2 and the Bhogal road).
  // Was: [[0.45, -3.9], [1.2, -3.62], [2.0, -3.58], [2.62, -3.5], [3.05, -3.22]] ('The Barapullah nallah and the ring railway', what: drain).
  { what: 'rail', name: 'The ring railway embankment and the Barapullah nallah', p: [[0.45, -3.487], [0.74, -3.557], [1.64, -3.659], [1.9, -3.7], [2.213, -3.553], [2.62, -3.5], [3.05, -3.22]] },
  { what: 'river', name: 'The Yamuna, south', p: [[3.05, -3.22], [3.3, -2.4], [3.55, -1.62]] },
  { what: 'bund', name: 'The NH-9 embankment and the temple grounds', p: [[3.55, -1.62], [4.0, -1.18], [4.55, -0.78], [5.0, -0.22], [5.28, 0.45]] },
  // step 3, parked default of batch 2c (question 3): the line is kept and takes its true name. Was 'The rail embankment behind Laxmi Nagar', what: rail
  { what: 'wall', name: 'Colony walls behind Mother Dairy Road', p: [[5.28, 0.45], [5.15, 0.85], [4.85, 1.2], [4.55, 1.55], [4.42, 2.05], [4.25, 2.5]] },
  { what: 'bund', name: 'The east bund: roofs below the road', p: [[4.25, 2.5], [3.9, 2.85], [3.92, 3.6], [3.85, 4.3], [3.42, 5.05], [2.78, 5.72], [2.55, 6.05]] }, // step 3, parked default of batch 2c (question 4): the north corner pulled in to 350 m from Pushta Road (the green line of the Jamna paar sheet). Was ..., [3.82, 4.3], [3.5, 5.2], [3.0, 5.78], [2.55, 6.05]
  { what: 'river', name: 'The Yamuna, north-east', p: [[2.55, 6.05], [2.05, 6.42], [1.55, 6.72]] },
];
export const smooth = (pts, closed) => { let g = pts.slice(); for (let it = 0; it < 3; it++) { const o = []; const n = g.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = g[i], b = g[(i + 1) % n]; o.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]); } g = closed ? o : [pts[0], ...o, pts[pts.length - 1]]; } return g; };
/** A natural stretch is rounded, a man-made one keeps its corners. */
export const shape = (st) => (NATURAL.has(st.what) ? smooth(st.p, false) : st.p);
export const edgePolygon = () => EDGE.flatMap((st, i) => (i ? shape(st).slice(1) : shape(st))).slice(0, -1).map((p) => [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000]);

/** The exits: a manned state border. Traffic flows through. The player is turned back. */
export const EXITS = [
  { id: 'X1', name: 'Gurugram toll plaza', road: 'NH-48 toward Jaipur', at: [-7.82, -7.32], lab: [-9.45, -7.05] },
  { id: 'X2', name: 'Badarpur border post', road: 'Mathura Road toward Faridabad and Agra', at: [2.42, -3.42], lab: [0.9, -5.0] },
  { id: 'X3', name: 'Ghazipur border naka', road: 'NH-9 toward Ghaziabad and Meerut', at: [5.12, 0.42], lab: [3.2, -0.35] },
  { id: 'X4', name: 'GT Road naka', road: 'Ring Road north toward Karnal', at: [0.12, 6.68], lab: [-3.6, 6.95] },
];
/** Main roads that turn back before the edge. new: road that step 1 did not have. */
export const LOOPS = [
  { name: 'L1 East loop: Vikas Marg, Mother Dairy Road, NH-9, the Nizamuddin bridge', new: true, p: [[3.92, 1.55], [4.28, 1.25], [4.63, 0.94], [4.94, 0.6], [4.82, 0.24], [4.6, -0.28], [4.2, -0.66], [3.67, -0.94], [3.26, -1.22]] },
  { name: 'L2 IFFCO Chowk: NH-48 turns onto MG Road', new: true, p: [[-7.31, -6.69], [-7.52, -6.98], [-7.3, -7.22], [-6.9, -7.05], [-6.6, -6.8]] },
  { name: 'L3 Sarai Kale Khan: the Bhogal road under the tracks joins the Ring Road to Mathura Road', new: true, p: [[2.85, -2.65], [2.82, -3.0], [2.6, -3.3], [2.2, -3.35], [1.95, -3.15], [1.83, -2.93]] },
  { name: 'L4 ISBT: Ring Road turns back under the flyover', new: false, p: [[0.25, 6.2], [0.18, 6.5], [0.0, 6.52], [-0.05, 6.2]] },
  { name: 'L5 The statue: Panchkuian Road runs on into the Upper Ridge Road', new: false, p: [[-2.1, 2.95], [-2.4, 3.35], [-2.62, 3.33], [-2.9, 2.9]] },
  { name: 'L6 Mehrauli: Aurobindo Marg runs on into MG Road', new: false, p: [[-2.3, -5.6], [-2.45, -5.75], [-2.75, -5.95], [-3.2, -6.15]] },
  { name: 'L7 South Extension: the Ring Road east of AIIMS turns north up Bhishma Pitamah Marg to Lodhi Road', new: true, p: [[-1.3, -3.75], [-0.99, -3.93], [-0.35, -4.0], [-0.05, -4.11], [0.02, -3.7], [0.14, -3.25]] },
];
export const CUT = [{ name: 'Pushta Road, south half (cut: the east loop replaces it)', p: [[3.15, 1.72], [3.3, 0.6], [3.3, -0.6], [3.2, -1.45]] }];
/** Side arms closed at a junction: [name, x, y, what closes it]. Never a main line that runs into a barricade. */
export const ARMS = [
  ['Pusa Road at the statue', -2.72, 3.5, 'market road dug up for Metro pillars'], ['Rani Jhansi flyover ramp', -1.8, 5.45, 'yard wall, ramp closed'],
  ['ISBT bridge to Shastri Park', 0.42, 6.4, /* batch 2b: at the mouth of the bridge on the ISBT flyover, now that the deck is drawn (was 0.75, 6.45, a point on the deck) */ 'bridge closed for repair'], ['Geeta Colony bridge', 2.2, 4.25, 'closed by works (decision 7)'], ['Vikas Marg at the east end of Laxmi Nagar', 4.37, 2.31, 'the underpass below the railway is flooded and shut'],
  ['Ring Road south of the bus terminal', 2.95, -3.1, 'Ashram flyover works'], ['Ring Road east of the South Extension junction', 0.2, -4.2, 'market barricades and a police post'], ['August Kranti Marg', -0.05, -4.32, 'colony gate'],
  ['Mehrauli Badarpur Road at Lado Sarai', -1.95, -5.75, 'colony gate and golf course wall'], ['Chhatarpur road south of Mehrauli', -2.3, -6.4, 'farm gate'], ['Gurugram sector road', -6.6, -6.95, 'Metro works'],
];
/** Removed from the map (rule I6: an interchange arm continues to a junction or is removed). */
export const REMOVED = [
  ['Ring Road north-west of Dhaula Kuan, and the ramps that serve only it', 'The cantonment is a wall. Dhaula Kuan is built with four arms'],
  ['The Outer Ring Road deck over Aurobindo Marg (the IIT flyover)', 'Both its ends stopped in open ground. The IIT crossing is a plain junction with the Hauz Khas road'],
  ['The river arm of the Barapullah', 'The viaduct ends at its last ramp at Sarai Kale Khan'],
];

/** The backdrop ring: ground beyond the edge that is seen and never reached (ROAD_RULES.md section 19). */
export const RING = {
  widthKm: 3, // everywhere
  wideKm: 5, wide: ['river', 'bund', 'toll'], // where the view is open: the river, the east bank, the highway beyond the toll
  airBoundaryInsideKm: 1, // an aircraft is turned back 1 km before the outer rim of the ring, so it never sees the rim from close
  climbOut: { halfAngleDeg: 12, lengthKm: 10, airBoundaryKm: 9, headingsDeg: [285, 285, 272, 271] }, // from the west end of each runway, in the order of AIRPORT.runways
};
export const climbOutCorridors = () => AIRPORT.runways.map((r, i) => { const h = (RING.climbOut.headingsDeg[i] * Math.PI) / 180, ha = (RING.climbOut.halfAngleDeg * Math.PI) / 180, L = RING.climbOut.lengthKm; const dir = (a) => [Math.sin(a), Math.cos(a)]; const l = dir(h - ha), rr = dir(h + ha); return { ref: r.ref, p: [r.b, [r.b[0] + l[0] * L, r.b[1] + l[1] * L], [r.b[0] + rr[0] * L, r.b[1] + rr[1] * L]] }; });

// Kalesh map design: the world model (P2-185).
// Coordinates: km from India Gate, x east, y north. Design data, not baked data.
// Two layouts are computed from the same anchors:
//   'old' = as signed 2026-11-15: real position within 8 km of India Gate, 8 + 0.35 x (d - 8) beyond.
//   'new' = recommended here: real position inside the core (the baked pilot, the Kashmere Gate strip,
//           and everything within 3 km of India Gate), 3 + 0.5 x (d - 3) from 3 to 8 km, 5.5 + 0.35 x (d - 8) beyond.
// A block is true scale inside. Its origin is placed by the rule, on its true bearing from India Gate.

export const IG = [28.612894, 77.229446];
export const ll = (lat, lon) => [(lon - IG[1]) * 97.74, (lat - IG[0]) * 110.86];

export function rule(d, layout) {
  if (layout === 'old') return d <= 8 ? d : 8 + 0.35 * (d - 8);
  if (d <= 3) return d;
  if (d <= 8) return 3 + 0.5 * (d - 3);
  return 5.5 + 0.35 * (d - 8);
}
export function placeByRule(real, layout) {
  const d = Math.hypot(real[0], real[1]);
  const dd = rule(d, layout);
  return [(real[0] * dd) / d, (real[1] * dd) / d];
}

// Blocks: origin in real km. `hand` overrides the rule in the new layout (reason given).
export const BLOCKS = {
  core: { name: 'True-scale core', origin: [0, 0] },
  aiims: { name: 'AIIMS and INA', origin: [-1.9, -5.07] },
  sarojini: { name: 'Sarojini block', origin: [-3.22, -3.92] },
  hauzkhas: { name: 'Hauz Khas', origin: [-3.46, -6.59] },
  mehrauli: { name: 'Mehrauli, Qutub, Sanjay Van', origin: [-4.3, -9.81] },
  dk: { name: 'Dhaula Kuan', origin: [-6.62, -2.34] },
  airport: { name: 'Airport T3', origin: [-14.2, -6.43] },
  cyber: { name: 'Gurugram Cyber City', origin: [-13.76, -13.08] },
  ridge: { name: 'The Ridge', origin: [-4.19, -0.37] },
  statue: { name: 'Hanuman statue edge block', origin: [-2.93, 3.52], hand: [-2.4, 3.35], why: 'sits at the end of Panchkuian Road, just past the pilot edge' },
  laxmi: { name: 'Laxmi Nagar', origin: [4.7, 1.96], hand: [3.75, 1.88], why: 'kept on the straight line of Vikas Marg, at the bridgehead' },
};
export function blockShift(id, layout) {
  const b = BLOCKS[id];
  if (id === 'core') return [0, 0];
  const p = layout === 'new' && b.hand ? b.hand : placeByRule(b.origin, layout);
  return [p[0] - b.origin[0], p[1] - b.origin[1]];
}

// Anchors: [real x, real y, block, optional hand position in the new layout].
// Real positions are from the pilot bake where inside it, else from public maps to about 200 m (estimates).
export const A = {
  // core, north
  isbt: [0.0, 6.1, 'core'], kgate: [-0.05, 5.93, 'core'], kashti: [1.0, 5.65, 'core'], yard: [1.0, 5.36, 'core'],
  ods_x: [-0.6, 5.25, 'core'], loha_w: [1.45, 5.5, 'core'], loha_e: [2.4, 5.6, 'core'],
  redfort: [0.76, 4.8, 'core'], cc_stand: [0.68, 4.58, 'core'], rf_parking: [0.93, 4.45, 'core'], jm_turn: [0.72, 4.22, 'core'],
  jama: [0.39, 4.19, 'core'], fatehpuri: [-0.62, 4.86, 'core'], meethi: [-0.82, 4.9, 'core'], gulab: [-0.3, 4.62, 'core'],
  kagazi: [0.0, 4.1, 'core'], daryaganj: [0.9, 3.12, 'core'], delhi_gate: [1.08, 3.0, 'core'],
  ajmeri: [-0.33, 3.55, 'core'], ndls: [-0.58, 3.3, 'core'], gb: [-0.72, 4.0, 'core'], pahar: [-1.07, 3.2, 'core'],
  musafir: [-1.5, 3.12, 'core'], sarai: [-1.3, 3.65, 'core'], patri: [-1.38, 4.12, 'core'],
  cp: [-0.95, 2.21, 'core'], cp_e: [-0.62, 2.15, 'core'], cp_s: [-0.98, 1.86, 'core'], cp_stand: [-0.98, 1.77, 'core'],
  patal: [-1.02, 2.0, 'core'], jantar: [-1.32, 1.5, 'core'], police_hq: [-1.47, 1.56, 'core'], agrasen: [-0.43, 1.46, 'core'],
  mandi: [0.25, 1.42, 'core'], ito: [1.14, 1.7, 'core'], thana: [1.3, 1.78, 'core'], press: [1.1, 2.3, 'core'],
  khooni: [1.15, 2.55, 'core'], kotla: [1.5, 2.45, 'core'], babu: [0.45, 2.15, 'core'], rajghat: [1.9, 3.1, 'core'],
  shelter: [1.85, 2.7, 'core'], ip: [1.72, 1.7, 'core'], bridge_w: [2.2, 1.69, 'core'], bridge_e: [2.99, 1.7, 'core'],
  minto: [-0.69, 2.62, 'core'],
  // core, Raisina and Lutyens
  ig: [0, 0, 'core'], vijay: [-1.9, 0.12, 'core'], rb: [-2.92, 0.16, 'core'], janpath_kp: [-1.0, 0.03, 'core'],
  highcourt: [0.7, -0.3, 'core'], pqila: [1.15, -0.42, 'core'], tunnel_w: [0.85, 0.3, 'core'], ring_pm: [1.9, 0.15, 'core'],
  khan: [-0.28, -1.41, 'core'], lodhi: [-0.97, -2.15, 'core'], golf: [0.74, -1.87, 'core'], gymkhana: [-2.45, -1.61, 'core'],
  bungalow: [-1.15, -0.9, 'core'], tughlaq_x: [-1.6, -0.95, 'core'], akbar_end: [-2.3, -1.35, 'core'], teen: [-3.0, -1.1, 'core'],
  tomb: [-1.84, -2.62, 'core'], talkatora: [-3.0, 1.55, 'core'], rml: [-2.3, 1.75, 'core'],
  // core, Nizamuddin
  niz_x: [1.5, -2.3, 'core'], dargah: [1.22, -2.38, 'core'], humayun: [2.07, -2.17, 'core'], niz_stn: [2.35, -2.69, 'core'],
  skk: [2.69, -2.65, 'core'], nizbr_w: [2.35, -1.5, 'core'], golf_x: [0.95, -1.5, 'core'], rangrez: [-0.43, -3.09, 'core', [-0.4, -3.0]],
  jln: [0.45, -3.31, 'free'],
  // south spine blocks
  aiims: [-1.9, -5.07, 'aiims'], ina: [-2.0, -4.39, 'aiims'], seva: [-2.15, -5.0, 'aiims'], sarojini: [-3.22, -3.92, 'sarojini'],
  // Hauz Khas and Mehrauli
  hkv: [-3.46, -6.59, 'hauzkhas'], hk_lake: [-3.7, -6.5, 'hauzkhas'], hk_x: [-2.4, -6.72, 'hauzkhas', [-1.55, -4.75]],
  qutub: [-4.3, -9.81, 'mehrauli'], phool: [-4.65, -9.96, 'mehrauli'], archpark: [-4.13, -10.36, 'mehrauli'],
  sanjay: [-5.61, -9.3, 'mehrauli'], farmhouse: [-5.15, -9.46, 'mehrauli'], shamsi: [-4.93, -10.87, 'mehrauli'],
  // airport road and Gurugram
  dk: [-6.62, -2.34, 'dk'], t3: [-14.2, -6.43, 'airport'], apron: [-14.7, -5.95, 'airport'],
  hub: [-13.76, -13.08, 'cyber'], tower9: [-13.71, -12.78, 'cyber'], sector99: [-14.3, -13.3, 'cyber'],
  mallmile: [-13.16, -13.33, 'cyber'], border: [-13.01, -12.13, 'cyber'],
  // the Ridge
  malcha: [-4.19, -0.37, 'ridge'], malcha_x: [-4.35, -0.72, 'ridge'], gyarah: [-3.51, -0.25, 'core', [-3.3, -0.45]],
  statue: [-2.93, 3.52, 'statue'],
  // Upper Ridge Road (kept, owner 2026-11-15): real line through the Central Ridge, hand placed in the new layout
  ridge_s: [-5.6, -1.6, 'core', [-4.25, -1.1]], ridge_crest: [-5.1, -0.3, 'core', [-3.85, 0.6]], ridge_mid: [-4.6, 1.0, 'core', [-3.6, 1.4]], ridge_n: [-3.4, 3.1, 'core', [-2.7, 3.05]],
  // Jamna paar
  laxmi: [4.7, 1.96, 'laxmi'], home: [4.4, 1.66, 'laxmi'], den: [4.85, 2.26, 'laxmi'], market_w: [4.3, 1.9, 'laxmi'], topper: [4.55, 1.7, 'laxmi'],
  pushta_x: [3.77, 1.75, 'core', [3.15, 1.72]], bela: [3.3, 2.5, 'core', [3.2, 2.5]], bela_gate: [3.75, 2.5, 'core', [3.5, 2.45]],
  geeta: [3.7, 4.2, 'core', [3.45, 4.2]], nizbr_e: [3.4, -1.45, 'core', [3.2, -1.45]],
};

export function pos(id, layout = 'new') {
  const a = A[id];
  if (!a) throw new Error('no anchor ' + id);
  if (layout === 'new' && a[3]) return a[3];
  if (a[2] === 'free') return placeByRule([a[0], a[1]], layout);
  const s = blockShift(a[2], layout);
  return [a[0] + s[0], a[1] + s[1]];
}
// A point at fraction t along the straight line between two anchors (corridor beats).
export function along(a, b, t, layout = 'new') {
  const p = pos(a, layout), q = pos(b, layout);
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
}

// Road kinds and average speeds in km/h (normal driving in traffic, not top speed).
// Top speeds in GAME.md: auto 65, scooter 90, car 140.
export const SPEED = {
  lane: { auto: 18, scooter: 25, car: 20 },
  street: { auto: 28, scooter: 40, car: 50 },
  city: { auto: 35, scooter: 50, car: 70 },
  avenue: { auto: 45, scooter: 60, car: 80 },
  fast: { auto: 55, scooter: 70, car: 85 },
  express: { auto: 60, scooter: 85, car: 100 },
};

// Design edges outside the baked pilot: [from, to, kind, wiggle, name]. Length = straight line x wiggle, per layout.
// `P:x,y` is a point on the baked pilot graph (snapped to the nearest drivable node).
export const EDGES = [
  ['isbt', 'P:0.63,5.6', 'fast', 1.08, 'Ring Road'], ['isbt', 'kgate', 'city', 1.2, 'Lothian Road'], ['kgate', 'P:0.3,5.57', 'city', 1.1, 'Lothian Road'],
  ['loha_w', 'P:1.26,5.34', 'city', 1.2, 'Loha Pul approach'], ['loha_w', 'loha_e', 'city', 1.02, 'Loha Pul (light vehicles)'],
  ['P:1.9,0.2', 'nizbr_w', 'fast', 1.06, 'Ring Road'], ['nizbr_w', 'skk', 'fast', 1.06, 'Ring Road'],
  ['P:1.05,-0.45', 'niz_x', 'city', 1.08, 'Mathura Road'], ['niz_x', 'skk', 'city', 1.15, 'Mathura Road'], ['niz_x', 'dargah', 'lane', 1.2, ''],
  ['niz_x', 'humayun', 'city', 1.15, ''], ['skk', 'niz_stn', 'city', 1.3, ''],
  ['niz_x', 'lodhi', 'avenue', 1.05, 'Lodhi Road'], ['lodhi', 'tomb', 'avenue', 1.05, 'Lodhi Road'],
  ['P:0.44,-0.5', 'golf_x', 'avenue', 1.08, 'Zakir Hussain Marg'], ['golf_x', 'niz_x', 'avenue', 1.08, 'Zakir Hussain Marg'], ['golf_x', 'golf', 'city', 1.2, ''],
  ['P:-0.15,-0.5', 'khan', 'avenue', 1.08, 'Shahjahan Road'], ['khan', 'lodhi', 'avenue', 1.15, 'Max Mueller Marg'], ['khan', 'golf_x', 'avenue', 1.1, 'Subramania Bharti Marg'],
  ['P:-0.57,-0.38', 'tughlaq_x', 'avenue', 1.05, 'Akbar Road'], ['tughlaq_x', 'akbar_end', 'avenue', 1.05, 'Akbar Road'], ['khan', 'tughlaq_x', 'avenue', 1.1, 'Prithviraj Road'],
  ['tughlaq_x', 'bungalow', 'city', 1.3, ''], ['akbar_end', 'gymkhana', 'city', 1.2, ''], ['akbar_end', 'tomb', 'avenue', 1.08, 'Safdarjung Road'],
  ['akbar_end', 'teen', 'avenue', 1.08, 'Teen Murti Marg'], ['teen', 'gyarah', 'avenue', 1.1, 'Sardar Patel Marg'], ['teen', 'vijay', 'avenue', 1.12, 'South Avenue'],
  ['vijay', 'janpath_kp', 'avenue', 1.03, 'Kartavya Path side road'], ['janpath_kp', 'P:-0.57,0.02', 'avenue', 1.03, 'Kartavya Path side road'], ['janpath_kp', 'P:-0.98,0.87', 'avenue', 1.03, 'Janpath'],
  ['janpath_kp', 'tughlaq_x', 'avenue', 1.1, 'Janpath'],
  ['gyarah', 'talkatora', 'avenue', 1.25, 'Mother Teresa Crescent'], ['talkatora', 'rml', 'city', 1.08, 'Talkatora Road'], ['rml', 'P:-1.64,1.9', 'city', 1.08, 'Baba Kharak Singh Marg'],
  ['gyarah', 'malcha_x', 'fast', 1.06, 'Sardar Patel Marg'], ['malcha_x', 'ridge_s', 'fast', 1.06, 'Sardar Patel Marg'], ['ridge_s', 'dk', 'fast', 1.06, 'Sardar Patel Marg'],
  ['ridge_s', 'ridge_crest', 'avenue', 1.12, 'Upper Ridge Road'], ['ridge_crest', 'ridge_mid', 'avenue', 1.08, 'Upper Ridge Road'], ['ridge_mid', 'ridge_n', 'avenue', 1.08, 'Upper Ridge Road'], ['ridge_n', 'statue', 'avenue', 1.1, 'Upper Ridge Road'],
  ['ridge_mid', 'talkatora', 'city', 1.15, 'Mandir Marg link'], ['malcha_x', 'malcha', 'lane', 1.15, 'Bistdari Road'],
  ['P:-2.1,2.95', 'statue', 'city', 1.1, 'Panchkuian Road'],
  ['tomb', 'ina', 'city', 1.05, 'Aurobindo Marg'], ['ina', 'aiims', 'city', 1.05, 'Aurobindo Marg'], ['aiims', 'seva', 'city', 1.2, 'Ring Road'],
  ['aiims', 'hk_x', 'city', 1.08, 'Aurobindo Marg'], ['hk_x', 'hkv', 'city', 1.15, 'Hauz Khas road'], ['hk_x', 'qutub', 'city', 1.1, 'Aurobindo Marg'],
  ['skk', 'jln', 'express', 1.05, 'Barapullah'], ['jln', 'ina', 'express', 1.05, 'Barapullah'], ['jln', 'rangrez', 'city', 1.2, 'Lodhi Colony ramp'], ['rangrez', 'lodhi', 'city', 1.2, ''],
  ['aiims', 'sarojini', 'fast', 1.12, 'Ring Road south arc'], ['sarojini', 'dk', 'fast', 1.1, 'Ring Road south arc'],
  ['dk', 'MAH', 'express', 1.05, 'NH-48'], ['MAH', 'border', 'express', 1.05, 'NH-48'], ['MAH', 't3', 'express', 1.08, 'Airport road'], ['t3', 'apron', 'city', 1.3, ''],
  ['border', 'hub', 'city', 1.2, ''], ['border', 'tower9', 'city', 1.15, ''], ['hub', 'tower9', 'city', 1.3, ''], ['hub', 'sector99', 'city', 1.3, ''], ['hub', 'mallmile', 'city', 1.2, ''],
  ['qutub', 'phool', 'lane', 1.2, ''], ['qutub', 'archpark', 'lane', 1.3, ''], ['qutub', 'WED', 'city', 1.06, 'MG Road'], ['WED', 'mallmile', 'city', 1.06, 'MG Road'],
  ['farmhouse', 'WED', 'city', 1.4, 'farmhouse lane'], ['farmhouse', 'sanjay', 'lane', 1.2, ''],
  ['P:2.56,1.68', 'bridge_e', 'fast', 1.02, 'Vikas Marg bridge'], ['bridge_e', 'pushta_x', 'fast', 1.02, 'Vikas Marg'], ['pushta_x', 'market_w', 'fast', 1.02, 'Vikas Marg'],
  ['market_w', 'laxmi', 'city', 1.02, 'Vikas Marg'], ['market_w', 'home', 'lane', 1.2, ''], ['laxmi', 'den', 'lane', 1.3, ''], ['laxmi', 'topper', 'lane', 1.3, ''],
  ['pushta_x', 'bela_gate', 'city', 1.08, 'Pushta Road'], ['bela_gate', 'bela', 'lane', 1.2, ''], ['bela_gate', 'geeta', 'city', 1.05, 'Pushta Road'], ['geeta', 'loha_e', 'city', 1.1, 'Pushta Road'],
  ['pushta_x', 'nizbr_e', 'city', 1.05, 'Pushta Road'], ['nizbr_e', 'nizbr_w', 'fast', 1.03, 'Nizamuddin bridge'],
  ['vijay', 'rb', 'city', 1.05, 'Raisina Hill'], ['kashti', 'P:0.9,5.45', 'city', 1.3, ''], ['hkv', 'hk_lake', 'lane', 1.2, ''], ['phool', 'shamsi', 'lane', 1.3, ''],
];
// Virtual corridor nodes: MAH = Mahipalpur junction on NH-48, WED = the wedding venue on MG Road.
// 2026-11-16 (owner): MAH moved from 0.45 to 0.55 of the way (about 400 m further out along the expressway), so NH-48 is squeezed evenly either side of it and bends gently.
export const VIRTUAL = { MAH: ['dk', 'border', 0.55], WED: ['qutub', 'mallmile', 0.42] };
// step 3 (the stitch, 2026-11-16): PLAY ANCHORS. Where a place of a mission leg or a timed trip stands on the final road map (game km), for the places the district
// batches seated somewhere else than the signed sketch: the six Gurugram blocks beside NH-48, Terminal 3 and the apron of the designed airport, the dhaba, Shehnai Farms,
// the Seva hospital, Bittu's home in Kiran Mohalla, the Bela basti. The anchors of A above are NOT changed: they also place the layout warp, and moving them would move
// every road of the south-west again. Routes and drive times on the final map use playPos(). To reverse: empty PLAY.
export const PLAY = {
  border: [-6.168, -5.14], tower9: [-6.578, -6.19], hub: [-6.716, -6.312], sector99: [-7.19, -6.99], mallmile: [-6.24, -6.672],
  t3: [-7.262, -3.3], apron: [-7.5, -3.2], MAH: [-5.3, -3.765], WED: [-4.22, -6.268], farmhouse: [-3.4, -5.6], seva: [-1.3, -3.78], hkv: [-2.3, -4.49], hk_gate: [-1.837, -4.7] /* P2-215: where a car stops on the Hauz Khas road, at the village gate. The far loop is measured to it: with the Outer Ring Road in the map, the village chowk is as near to that road as to its own, across the park */,
  home: [3.43, 1.47], market_w: [3.627, 1.709], bela: [3.44, 2.56], gymkhana: [-2.3, -1.52], bungalow: [-1.118, -0.846], malcha: [-3.59, -0.32], ridge_mid: [-3.62, 1.38],
  // stitch pass 2 (2026-11-16): three anchors of leg ends, moved onto the road each leg ends at. No place moves.
  jln: [0.055, -3.262], // the north foot of the Bhishma Pitamah Marg flyover, where the slip from the elevated road lands (it was the south foot, which the slip cannot reach)
  ina: [-1.52, -3.28], // the west end of the elevated road, between its two carriageways (the sketch anchor lay 60 m beyond, on the eastbound start only)
  malcha_x: [-4.084, -0.329], // the mouth of the forest track on the Upper Ridge Road: leg 1 of M44 ends there, the track is leg 2
};
export function playPos(id) { return PLAY[id] || vpos(id, 'new'); }
export function vpos(id, layout = 'new') {
  if (VIRTUAL[id]) { const [a, b, t] = VIRTUAL[id]; return along(a, b, t, layout); }
  return pos(id, layout);
}

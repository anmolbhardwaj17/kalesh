import { edgePolygon } from './roads_edge_data.mjs';
// Kalesh map design: geography layers in the recommended layout (km from India Gate, x east, y north).
// Inside the baked pilot the drawings use real geometry from base/pilot_base.json. Everything here is
// outside the pilot or is a design overlay. Outside the pilot every line is a sketch from public maps.

export const TIER = {
  A: { name: 'Dense walkable', fill: '#e4572e', text: 'Every street open, on foot and by vehicle. Props, people, shops, interiors.' },
  S: { name: 'Mission set', fill: '#8e44ad', text: 'Closed in free roam (walls, gates, guards). Opens inside its mission.' },
  H: { name: 'Drive-through hero strip', fill: '#f2a541', text: 'Finished frontage for driving speed, with one named beat.' },
  B: { name: 'Drive-through', fill: '#f2d9a0', text: 'Main and named roads only. Side lanes closed the Delhi way.' },
  C: { name: 'Backdrop', fill: '#d9d4c7', text: 'Not reachable. Shells, trees, lights at night.' },
};

// The 12 districts. poly in the new layout. act = when its dense blocks open.
export const DISTRICTS = [
  { id: 'PD', name: 'Purani Dilli', color: '#b5651d', act: 1, label: [0.2, 3.45],
    poly: [[-1.08, 5.22], [1.0, 5.28], [1.62, 5.18], [1.72, 4.2], [1.2, 3.0], [0.3, 3.05], [-0.48, 3.56], [-0.62, 4.85], [-1.08, 4.9]],
    purpose: 'The fixer\'s home ground. On foot, roofs, crowds. The story starts and ends here.',
    day: 'Jammed bazaars, porters, handcarts, the Chowk as a walking street.', night: 'Shutters down by ten. Food lanes at Jama Masjid peak after midnight. Trucks unload at the spice market.' },
  { id: 'ST', name: 'Station', color: '#7d6b91', act: 1, label: [-1.55, 2.78],
    poly: [[-2.1, 2.95], [-2.07, 3.67], [-1.43, 3.98], [-1.41, 4.9], [-1.08, 4.9], [-0.62, 4.85], [-0.48, 3.56], [-0.25, 3.3], [-0.3, 2.72], [-1.1, 2.6], [-1.6, 2.62]],
    purpose: 'Arrivals. Fares. Backpacker hotels. GB Road. The first meeting of the three.',
    day: 'Porters, taxis, touts, hardware trade.', night: 'Neon hotel signs, night trains, people asleep on the forecourt.' },
  { id: 'CP', name: 'Connaught Place', color: '#c9a227', act: 1, label: [-0.75, 1.08],
    poly: [[-1.66, 1.9], [-1.51, 1.34], [-1.0, 0.92], [-0.2, 1.0], [0.3, 1.35], [0.3, 1.9], [-0.3, 2.6], [-0.3, 2.72], [-1.1, 2.6], [-1.6, 2.62]],
    purpose: 'The driver\'s main stand. The chase track. Protests at Jantar Mantar. Police HQ.',
    day: 'Office crowds, shoppers, autos queuing at the Metro exits.', night: 'Lit colonnades until eleven, then guards, dogs and empty circles to race.' },
  { id: 'IT', name: 'ITO and the riverfront', color: '#4f7cac', act: 1, label: [1.35, 0.72],
    poly: [[0.3, 1.35], [0.3, 1.9], [-0.3, 2.6], [-0.3, 2.72], [-0.25, 3.3], [0.3, 3.05], [1.2, 3.0], [1.62, 3.5], [2.15, 3.5], [2.3, 2.5], [2.35, 1.07], [2.09, 0.23], [1.9, -0.95], [0.95, -0.95], [0.5, -0.45], [0.5, 0.9]],
    purpose: 'The cop\'s home. Flyover pursuits, the tunnel, press row, the courts.',
    day: 'Full offices, lawyers, hawkers, jammed crossing.', night: 'Empty offices, newspaper vans at dawn, fast empty flyovers.' },
  { id: 'RL', name: 'Raisina and Lutyens', color: '#5a8f5a', act: 1, label: [-1.75, -1.9],
    poly: [[-3.4, 0.75], [-2.0, 1.1], [-1.0, 0.92], [-0.2, 1.0], [0.3, 1.35], [0.5, 0.9], [0.5, -0.45], [0.95, -0.95], [1.1, -2.25], [-0.3, -2.5], [-1.9, -2.5], [-2.9, -1.9], [-3.25, -1.2], [-3.3, -0.45]],
    purpose: 'Power. India Gate, Kartavya Path, the avenues. Fast clean roads and the Act 5 chase.',
    day: 'Convoys, tourists on the lawns, ice cream carts.', night: 'Lit monuments, family crowds till late, then police posts and fog in winter.' },
  { id: 'KG', name: 'Kashmere Gate', color: '#8c5e58', act: 2, label: [-0.75, 6.4],
    poly: [[-1.3, 5.22], [1.0, 5.28], [1.62, 5.18], [1.6, 5.6], [1.25, 6.5], [-0.6, 6.6], [-1.3, 5.9]],
    purpose: 'Buses in, trains out, the river. The rail yard and the ghat.',
    day: 'Bus arrivals, parts market, students.', night: 'Night buses, touts, boats tied up, the yard dark.' },
  { id: 'JP', name: 'Jamna paar', color: '#2a9d8f', act: 2, label: [3.75, 3.35],
    poly: [[1.75, 6.6], [2.9, 6.3], [3.55, 5.7], [3.75, 3.0], [4.45, 2.75], [4.45, 1.1], [3.6, 0.9], [3.45, -1.6], [2.6, -1.75], [2.35, 1.07], [2.3, 2.5], [2.15, 3.5], [1.72, 4.2], [1.62, 5.18], [1.6, 5.6]],
    purpose: 'Bittu\'s home. The river as the class line. The basti and exile in Act 4.',
    day: 'Coaching crowds, market carts, farmers on the floodplain.', night: 'Colony gates shut, the viaduct lit, the riverside dark: the fixer\'s hour.' },
  { id: 'SS', name: 'South spine', color: '#bc4749', act: 2, label: [0.9, -3.3],
    poly: [[1.1, -2.25], [2.9, -2.2], [2.9, -3.0], [0.5, -3.45], [-1.1, -3.2], [-1.1, -4.4], [-1.9, -4.4], [-2.9, -3.6], [-3.9, -2.9], [-4.2, -2.3], [-3.6, -2.0], [-2.9, -2.7], [-2.2, -2.75], [-1.9, -2.5], [-0.3, -2.5]],
    purpose: 'Hospitals and waiting. Nizamuddin. The fast road south and west.',
    day: 'OPD queues, market crowds, ambulances.', night: 'Families asleep outside AIIMS, qawwali at the dargah, the Barapullah empty and fast.' },
  { id: 'HM', name: 'Hauz Khas and Mehrauli', color: '#6a4c93', act: 3, label: [-3.55, -4.75],
    poly: [[-1.1, -4.4], [-1.9, -4.4], [-2.9, -4.2], [-3.0, -4.9], [-4.3, -5.0], [-4.5, -6.6], [-3.5, -7.2], [-2.1, -6.8], [-2.0, -5.3], [-1.2, -5.0]],
    purpose: 'Ruins, water, forest and nightlife. The rich at play.',
    day: 'Tourists at Qutub, cafes, village lanes.', night: 'Bars full, the lake dark, the forest and the old walls empty.' },
  { id: 'AR', name: 'Airport road', color: '#577590', act: 2, label: [-7.1, -2.2],
    poly: [[-5.2, -1.2], [-4.25, -1.3], [-4.4, -2.2], [-4.9, -3.0], [-5.52, -4.95], [-6.34, -4.95], [-6.1, -3.9], /* step 3 (the stitch): the line to Gurugram is 250 m further north, so the Border Naka tile lies in Gurugram. Was [-5.6, -5.2], [-6.4, -5.2] */ [-8.9, -4.0], [-8.9, -2.3], [-7.0, -2.5], [-5.7, -2.9], [-5.3, -2.1]],
    purpose: 'The way out of the city. Dhaula Kuan, NH-48, hotels, smuggling, the runway.',
    day: 'Trucks, cabs, flight crews.', night: 'Neon hotel strip, red-eye fares, the empty expressway.' },
  { id: 'GG', name: 'Gurugram', color: '#3d5a80', act: 2, label: [-6.6, -7.15],
    poly: [[-6.34, -4.95], [-5.52, -4.95], [-5.6, -5.2], [-5.5, -6.1], [-4.7, -6.15], [-4.7, -6.65], [-5.6, -6.9], [-5.9, -7.3], [-7.7, -7.3], [-7.8, -6.0], [-6.4, -5.2]], // step 3: the north line moved 250 m north (was y -5.2), to take the Naka tile
    purpose: 'New money. Glass. The heist.',
    day: 'Office shuttles, delivery riders, lunch crowds.', night: 'Bars peak, towers lit, 2 am biryani runs, tankers.' },
  { id: 'RG', name: 'The Ridge', color: '#386641', act: 3, label: [-3.0, 2.25],
    poly: [[-4.25, -1.3], [-3.25, -1.2], [-3.3, -0.45], [-3.4, 0.75], [-2.0, 1.1], [-1.51, 1.34], [-1.66, 1.9], [-2.12, 2.93], [-2.1, 3.0], [-2.2, 3.6], [-2.75, 3.6], [-3.6, 2.6], [-4.15, 1.2], [-4.45, 0.0], [-4.7, -1.0]],
    purpose: 'The dark edge of the city. A 5 km forest road over the crest, Malcha Mahal, two ruins, the giant statue.',
    day: 'Monkeys, joggers, embassy cars.', night: 'No street lights on the forest road. Fog. The ghost fares.' },
];

// Roads outside the baked pilot. k: express, fast, avenue, city, lane, promenade, closed. e: elevated. u: underground.
export const ROADS = [
  { n: 'Ring Road', k: 'fast', p: [[0.63, 5.6], [0.3, 5.95], [0.05, 6.25], [-0.15, 6.6]] },
  { n: 'Lothian Road', k: 'city', p: [[0.3, 5.57], [-0.05, 5.93], [0.0, 6.12]] },
  { n: 'Ring Road', k: 'fast', p: [[1.9, 0.2], [2.05, -0.6], [2.35, -1.5], [2.6, -2.3], [2.69, -2.65], [2.85, -3.05]] },
  { n: 'Mathura Road', k: 'city', p: [[1.05, -0.45], [1.15, -1.0], [1.3, -1.7], [1.5, -2.3], [1.75, -2.75], [2.2, -3.1]] },
  { n: 'Lodhi Road', k: 'avenue', p: [[1.5, -2.3], [0.4, -2.33], [-0.97, -2.42], [-1.84, -2.62]] },
  { n: 'Zakir Hussain Marg', k: 'avenue', p: [[0.44, -0.5], [0.95, -1.5], [1.5, -2.3]] },
  { n: 'Shahjahan Road', k: 'avenue', p: [[-0.15, -0.5], [-0.28, -1.41]] },
  { n: 'Max Mueller Marg', k: 'avenue', p: [[-0.28, -1.41], [-0.6, -2.0], [-0.97, -2.42]] },
  { n: 'Subramania Bharti Marg', k: 'avenue', p: [[-0.28, -1.41], [0.95, -1.5]] },
  { n: 'Prithviraj Road', k: 'avenue', p: [[-0.28, -1.41], [-1.6, -0.95]] },
  { n: 'Akbar Road', k: 'avenue', p: [[-0.57, -0.38], [-1.05, -0.65], [-1.6, -0.95], [-2.3, -1.35]] },
  { n: 'Safdarjung Road', k: 'avenue', p: [[-2.3, -1.35], [-2.1, -2.0], [-1.84, -2.62]] },
  { n: 'Teen Murti Marg', k: 'avenue', p: [[-2.3, -1.35], [-3.0, -1.1], [-3.3, -0.45]] },
  { n: 'South Avenue', k: 'avenue', p: [[-3.0, -1.1], [-1.9, 0.12]] },
  { n: 'Janpath', k: 'avenue', p: [[-0.98, 0.87], [-1.0, 0.03], [-1.05, -0.65]] },
  { n: 'Kartavya Path', k: 'promenade', p: [[-1.9, 0.12], [-0.45, 0.02]] },
  { n: 'Raisina Hill', k: 'city', p: [[-1.9, 0.12], [-2.75, 0.16]] },
  { n: 'Mother Teresa Crescent', k: 'avenue', p: [[-3.3, -0.45], [-3.45, 0.3], [-3.3, 1.1], [-3.0, 1.55]] },
  { n: 'Talkatora Road', k: 'city', p: [[-3.0, 1.55], [-2.3, 1.75], [-1.64, 1.9]] },
  { n: 'Sardar Patel Marg', k: 'fast', p: [[-3.3, -0.45], [-3.75, -0.67], [-4.25, -1.1], [-4.72, -1.67]] },
  { n: 'Bistdari Road', k: 'lane', p: [[-3.75, -0.67], [-3.59, -0.32]] },
  { n: 'Upper Ridge Road', k: 'avenue', p: [[-4.25, -1.1], [-4.1, -0.75], [-4.2, -0.35], [-3.95, 0.05], [-3.85, 0.6], [-3.7, 1.0], [-3.6, 1.4], [-3.3, 1.95], [-3.05, 2.45], [-2.7, 3.05], [-2.4, 3.35]] },
  { n: 'Mandir Marg link', k: 'city', p: [[-3.6, 1.4], [-3.3, 1.5], [-3.0, 1.55]] },
  { n: 'Panchkuian Road', k: 'city', p: [[-2.1, 2.95], [-2.4, 3.35]] },
  { n: 'Aurobindo Marg', k: 'city', p: [[-1.84, -2.62], [-1.7, -3.0], [-1.58, -3.3], [-1.48, -3.94], [-1.5, -4.4], [-1.55, -4.75], [-2.0, -5.3], [-2.5, -5.8]] },
  { n: 'Hauz Khas road', k: 'city', p: [[-1.55, -4.75], [-2.0, -4.7], [-2.43, -4.62]] },
  { n: 'Barapullah elevated road', k: 'express', e: 1, p: [[2.69, -2.65], [1.9, -2.9], [1.2, -2.95], [0.43, -3.14], [-0.5, -3.3], [-1.2, -3.32], [-1.58, -3.3]] },
  { n: 'Ring Road south arc', k: 'fast', p: [[-1.48, -3.94], [-2.0, -3.75], [-2.5, -3.3], [-3.1, -2.8], [-3.8, -2.3], [-4.72, -1.67]] },
  { n: 'NH-48', k: 'express', p: [[-4.72, -1.67], [-4.95, -2.4], [-5.31, -3.39], [-5.57, -4.15], [-5.85, -5.0], [-6.02, -5.49], [-6.25, -6.2], [-6.4, -7.0], [-6.5, -7.3]] },
  { n: 'Airport road', k: 'express', p: [[-5.461, -3.629], [-5.6, -3.622], [-5.95, -3.6], [-6.3, -3.535], [-6.55, -3.518], [-6.705, -3.527]] }, // batch 2d (2026-11-16): it ends at the fork of the real forecourt, where the departures ramp and the arrivals road part. It used to run on 600 m through the car park to a point under the departures deck // 2026-11-16: starts at the moved Mehmaanpur flyover and enters the airport by the gate, on the real bearing of the approach road. Batch 2b: it starts at the west arm of the junction under the flyover (the piece was turned 25 degrees), not on the deck
  { n: 'Perimeter road', k: 'closed', p: [[-7.43, -3.36], [-7.6, -2.9], [-8.2, -2.6], [-8.7, -2.9], [-8.6, -3.6], [-7.9, -3.8], [-7.43, -3.36]] },
  { n: 'MG Road', k: 'city', p: [[-2.59, -5.91], [-3.2, -6.15], [-4.09, -6.24], [-5.0, -6.4], [-5.6, -6.62], [-6.17, -6.69], [-6.6, -6.75]] },
  { n: '', k: 'city', p: [[-6.02, -5.49], [-6.5, -5.9], [-6.72, -6.14], [-6.77, -6.44], [-6.17, -6.69]] },
  { n: '', k: 'city', p: [[-6.77, -6.44], [-7.31, -6.66]] },
  { n: '', k: 'lane', p: [[-2.59, -5.91], [-2.94, -6.06], [-3.22, -6.97]] },
  { n: '', k: 'lane', p: [[-4.09, -6.24], [-3.7, -5.8], [-3.44, -5.56], [-3.9, -5.4]] },
  { n: 'Vikas Marg', k: 'fast', p: [[2.56, 1.68], [2.99, 1.7], [3.15, 1.72], [3.35, 1.82], [3.75, 1.88], [4.45, 1.95]] },
  { n: 'Pushta Road', k: 'city', p: [[3.15, 1.72], [3.21, 1.85], [3.25, 1.95], [3.335, 2.03], [3.44, 2.11], [3.49, 2.27], [3.5, 2.45], /* step 3 (the stitch): the line sits on the bund, west of every Laxmi Nagar lane, up to 90 m west of the first line [3.15, 1.72], [3.45, 2.1], [3.5, 2.45] */ [3.55, 3.2], [3.45, 4.2], [3.1, 5.2], [2.4, 5.6]] },
  { n: 'Pushta Road', k: 'city', p: [[3.15, 1.72], [3.3, 0.6], [3.3, -0.6], [3.2, -1.45]] },
  { n: 'Nizamuddin bridge', k: 'fast', e: 1, p: [[3.2, -1.45], [2.35, -1.5]] },
  { n: 'Loha Pul', k: 'city', e: 1, p: [[1.26, 5.34], [1.45, 5.5], [2.4, 5.6]] },
  { n: 'Geeta Colony bridge (closed by works)', k: 'closed', p: [[1.96, 4.25], [3.45, 4.2]] },
];

export const RIVER = { line: [[1.55, 7.0], [1.7, 6.2], [1.95, 5.5], [2.3, 4.5], [2.55, 3.4], [2.68, 2.3], [2.7, 1.5], [2.7, 0.5], [2.78, -0.6], [2.9, -1.6], [3.05, -2.6], [3.1, -3.3]], widthKm: 0.3 };
export const FLOODPLAIN = [[0.9, 6.9], [1.05, 5.7], [1.5, 5.3], [1.95, 4.3], [2.0, 3.1], [1.78, 1.7], [1.95, 0.2], [2.1, -0.6], [2.4, -1.5], [2.75, -2.6], [2.9, -3.3],
  [3.45, -3.3], [3.35, -2.6], [3.2, -1.45], [3.3, -0.6], [3.3, 0.6], [3.2, 1.75], [3.5, 2.45], [3.55, 3.2], [3.45, 4.2], [3.1, 5.2], [2.6, 5.75], [2.4, 6.9]];
export const RAIL_OUT = [
  { n: 'Main line south', p: [[1.9, -0.3], [2.1, -1.3], [2.35, -2.65], [2.5, -3.3], [2.6, -3.75]] },
  { n: 'Loha Pul line east', p: [[1.3, 5.4], [1.45, 5.52], [2.4, 5.62], [3.3, 5.8], [4.05, 5.95]] },
  { n: 'Ring railway', p: [[2.35, -2.69], [1.9, -3.0], [1.2, -3.08], [0.43, -3.25], [-0.45, -3.4], [-1.2, -3.2], [-1.7, -3.0], [-2.3, -2.85], [-2.75, -3.0], [-3.2, -2.6], [-3.7, -1.95], [-4.1, -1.25], [-4.6, -0.95], [-5.3, -0.75]] },
  { n: 'East bank line (to be checked)', p: [[1.85, 0.3], [2.2, 0.62], [2.9, 0.75], [3.6, 0.75], [3.95, 0.68]] },
];
// Rail stations outside the pilot data: [name, x, y, enterable?]. Pilot stations come from the bake.
export const RAIL_STATIONS = [['Old Delhi station', -0.18, 5.32, 1], ['New Delhi station', -0.75, 3.22, 1], ['Nizamuddin station', 2.35, -2.69, 1], ['Tilak Bridge halt', 0.78, 1.69, 0], ['Shivaji Bridge halt', -0.27, 2.28, 0],
  ['Pragati Maidan halt', 1.74, 0.35, 0], ['Sadar Bazar halt', -1.22, 5.01, 0], ['Lodhi Colony halt', -0.45, -3.4, 0], ['Safdarjung halt', -2.3, -2.85, 0], ['Nalini Nagar halt', -2.75, -3.0, 0]];
// Level crossings: [name, x, y, note].
export const PHATAKS = [['Chhota Phatak', -0.3, -3.37, 'ring railway at the Lodhi Colony flats, inspired by the Sewa Nagar crossing'], ['Yard Phatak', 1.12, 5.33, 'a goods siding across the yard lane below the bridge approach (plausible, not real)']];
// Where each line leaves the frame: [name, x, y, how it is hidden].
export const RAIL_EXITS = [
  ['North, to Subzi Mandi', -1.68, 5.62, 'Under two road bridges into a walled cutting. Yard lights and haze'],
  ['West, to Sarai Rohilla', -2.28, 5.05, 'Round the back of Idgah hill in a cutting'],
  ['East, over the Loha Pul', 4.05, 5.95, 'On an embankment across the east bank roofs. A curve and haze hide the end'],
  ['East, the second river bridge', 3.95, 0.68, 'On its own bridge beside the Metro bridge, then behind the Laxmi Nagar roofs'],
  ['South, from Nizamuddin', 2.6, -3.75, 'Between walls under the Sarai Kale Khan flyovers. Signal lights fade into haze'],
  ['West, the ring railway', -5.3, -0.75, 'Into a cutting behind the cantonment wall'],
];

export const GREEN = [
  { n: 'Central Ridge forest', poly: [[-4.6, -1.0], [-3.4, -0.5], [-3.5, 0.9], [-3.25, 1.75], [-2.55, 2.0], [-2.2, 2.9], [-2.75, 3.6], [-3.65, 2.6], [-4.2, 1.2], [-4.5, 0.0], [-4.75, -1.05]] },
  { n: 'Lodhi Garden', poly: [[-1.3, -2.0], [-0.7, -1.95], [-0.65, -2.35], [-1.3, -2.4]] },
  { n: 'Golf Club', poly: [[0.35, -1.6], [1.05, -1.55], [1.15, -2.2], [0.4, -2.25]] },
  { n: 'Sundar Nursery and Humayun\'s Tomb gardens', poly: [[1.6, -1.75], [2.3, -1.85], [2.35, -2.4], [1.75, -2.45]] },
  { n: 'President\'s Estate', poly: [[-3.25, -0.25], [-2.75, -0.15], [-2.75, 0.5], [-3.3, 0.6]] },
  { n: 'Deer Park', poly: [[-2.85, -4.2], [-2.3, -4.25], [-2.3, -4.5], [-2.85, -4.45]] },
  { n: 'Sanjay Van', poly: [[-4.3, -5.05], [-3.55, -5.05], [-3.5, -5.5], [-4.3, -5.6]] },
  { n: 'Mehrauli Archaeological Park', poly: [[-2.75, -6.3], [-2.15, -6.3], [-2.15, -6.75], [-2.75, -6.75]] },
  { n: 'Cantonment green', poly: [[-5.2, -1.3], [-4.4, -1.35], [-4.6, -2.3], [-5.3, -2.2]] },
];

// Metro. seg style: e elevated, u underground. Stations: node true = fast travel node at release.
// rn = real name where the game name differs (see MAP_DESIGN.md naming).
export const METRO = [
  { id: 'Y', name: 'Yellow Line', color: '#f5c518', segs: [
    { s: 'u', p: [[-0.12, 6.05], [0.087, 5.046], [-0.287, 4.031], [-0.655, 3.39], [-0.99, 2.2], [-1.3, 1.2], [-1.35, 0.25], [-1.6, -0.4], [-1.9, -1.3], [-1.8, -2.55], [-1.6, -3.3], [-1.5, -3.95], [-1.55, -4.75], [-2.0, -5.3]] },
    { s: 'e', p: [[-2.0, -5.3], [-2.35, -5.75], [-3.2, -6.05], [-4.09, -6.14], [-5.0, -6.3], [-5.6, -6.52], [-6.17, -6.6], [-6.6, -6.85]] }],
    st: [['Kashmere Gate', -0.12, 6.05, 1], ['Chandni Chowk', 0.087, 5.046, 1], ['Kagazi Bazaar', -0.287, 4.031, 1, 'Chawri Bazar'], ['New Delhi', -0.655, 3.39, 1], ['Connaught Place', -0.99, 2.2, 1, 'Rajiv Chowk'],
      ['Central Secretariat', -1.35, 0.25, 1], ['Fauji Market', -1.6, -3.3, 1, 'INA'], ['AIIMS', -1.5, -3.95, 1], ['Hauz Khas', -1.55, -4.75, 1], ['Qutub Minar', -2.35, -5.75, 1], ['Mall Mile', -6.17, -6.6, 1, 'MG Road']] },
  { id: 'B', name: 'Blue Line', color: '#1e73be', segs: [
    { s: 'e', p: [[-3.4, 3.5], [-2.4, 3.42], [-2.04, 2.92], [-1.56, 2.61]] }, { s: 'u', p: [[-1.56, 2.61], [-0.97, 2.2], [-0.43, 1.87], [0.465, 1.41], [0.66, 1.4]] },
    { s: 'e', p: [[0.66, 1.4], [1.28, 1.17], [1.97, 0.85], [2.43, 0.82], [3.0, 1.25], [3.35, 1.8], [3.75, 1.92], [4.45, 1.99]] }],
    st: [['Hanuman Murti', -2.4, 3.42, 1, 'Jhandewalan'], ['RK Ashram Marg', -2.04, 2.92, 1], ['Barakhamba Road', -0.43, 1.87, 0], ['Mandi House', 0.465, 1.41, 1], ['Supreme Court', 1.28, 1.17, 0], ['Indraprastha', 1.97, 0.85, 1], ['Laxmi Nagar', 3.75, 1.92, 1]] },
  { id: 'A', name: 'Airport Express', color: '#f08a24', segs: [
    { s: 'u', p: [[-0.62, 3.28], [-1.45, 2.0], [-2.6, 0.9], [-3.6, -0.6], [-4.4, -1.4]] }, { s: 'e', p: [[-4.4, -1.4], [-4.72, -1.75], [-5.0, -2.5], [-5.31, -3.3]] },
    { s: 'u', p: [[-5.31, -3.3], [-6.3, -3.4], [-7.43, -3.4]] }],
    st: [['Shivaji Stadium', -1.45, 2.0, 0], ['Dhaula Kuan', -4.72, -1.75, 1], ['Udaan City', -5.77, -3.42, 1, 'Aerocity'], ['Terminal 3', -7.43, -3.4, 1]] },
  { id: 'V', name: 'Violet Line', color: '#7b3fa0', segs: [
    { s: 'u', p: [[-0.12, 6.05], [0.705, 4.94], [0.79, 4.13], [1.108, 2.917], [1.134, 1.695], [0.465, 1.41], [-0.996, 1.236], [-1.35, 0.25], [-0.3, -1.35], [0.43, -3.05], [0.9, -3.5]] }],
    st: [['Lal Qila', 0.705, 4.94, 1], ['Jama Masjid', 0.79, 4.13, 1], ['Delhi Gate', 1.108, 2.917, 1], ['ITO', 1.134, 1.695, 1], ['Janpath', -0.996, 1.236, 0], ['Nawab Market', -0.3, -1.35, 1, 'Khan Market']] },
  { id: 'P', name: 'Pink Line (short underground stretch)', color: '#e75480', segs: [
    { s: 'u', p: [[-2.56, -3.25], [-1.6, -3.3], [0.43, -3.3], [2.45, -2.75]] }],
    st: [['Nalini Nagar', -2.56, -3.25, 1, 'Sarojini Nagar'], ['Nizamuddin', 2.45, -2.75, 1, 'Sarai Kale Khan Nizamuddin']] },
  { id: 'R', name: 'Rapid Metro', color: '#2bb3a3', segs: [
    { s: 'e', p: [[-6.17, -6.6], [-6.55, -6.6], [-6.9, -6.35], [-6.75, -6.05], [-6.4, -6.0], [-6.3, -6.3], [-6.17, -6.6]] }],
    st: [['Cyber City', -6.75, -6.05, 1]] },
];

// Landmarks. t: hero, sig (signature), sky (skyline only), dark (dark place with a story). compass = kept visible for wayfinding.
// All names here are real (kind 1 in the naming rule).
export const LANDMARKS = [
  ['India Gate', 0, 0, 'hero', 1], ['Rashtrapati Bhavan', -2.92, 0.16, 'hero', 1], ['Red Fort', 1.05, 4.8, 'hero', 1], ['Jama Masjid', 0.39, 4.19, 'hero', 1],
  ['CP Central Park flag', -0.95, 2.21, 'hero', 1], ['Jantar Mantar', -1.32, 1.5, 'sig', 0], ['Agrasen ki Baoli', -0.43, 1.46, 'dark', 0],
  ['Vikas Minar', 1.47, 1.97, 'sig', 1], ['Khooni Darwaza', 1.15, 2.55, 'dark', 0], ['Feroz Shah Kotla ruins', 1.52, 2.48, 'dark', 0], ['Raj Ghat', 1.9, 3.1, 'sig', 0],
  ['Purana Qila', 1.39, -0.37, 'sig', 0], ['Fatehpuri Masjid', -0.62, 4.86, 'sig', 0], ['Kashmere Gate', -0.05, 5.93, 'sig', 0], ['Old Delhi station', -0.18, 5.32, 'sig', 0],
  ['New Delhi station', -0.75, 3.22, 'sig', 0], ['Civic Centre tower', -0.28, 3.02, 'sig', 1], ['Barakhamba towers', -0.3, 1.78, 'sig', 1],
  ['Safdarjung\'s Tomb', -1.84, -2.62, 'sig', 0], ['Lodhi tombs', -0.97, -2.15, 'sig', 0], ['Humayun\'s Tomb', 2.07, -2.17, 'hero', 1], ['Nizamuddin Dargah', 1.22, -2.38, 'sig', 0],
  ['AIIMS', -1.48, -3.94, 'sig', 0], ['Hauz Khas madrasa and lake', -2.67, -4.53, 'sig', 0], ['Qutub Minar', -2.59, -5.91, 'hero', 1],
  ['Lal Kot walls', -3.75, -5.3, 'dark', 0], ['Malcha Mahal', -3.59, -0.32, 'dark', 0], ['Hanuman statue', -2.4, 3.35, 'sig', 1],
  ['Dhaula Kuan', -4.72, -1.67, 'sig', 0], ['Shiv Murti', -5.62, -4.29, 'sig', 0], ['Terminal 3 and the control tower', -7.43, -3.36, 'sig', 1],
  ['Cyber City towers', -6.72, -6.14, 'hero', 1], ['Loha Pul', 1.9, 5.56, 'sig', 0],
  ['Akshardham', 4.17, -0.09, 'sig', 0], ['Lotus Temple (skyline)', 2.2, -3.95, 'sky', 0], ['Chhatarpur temple spires (skyline)', -3.9, -7.25, 'sky', 0], ['Vasant Kunj malls', -4.35, -4.55, 'sig', 0] /* P2-215: was a skyline item. Nothing inside the edge is skyline only: the malls stand on Nelson Mandela Marg */,
  ['Purani Rangshala', -3.62, 1.38, 'dark', 0], ['Bhuli Bhatiyari ka Mahal', -2.68, 3.08, 'dark', 0], ['Signature Bridge (skyline)', 1.75, 7.0, 'sky', 0], ['Ghazipur landfill', 4.6, 0.6, 'dark', 0] /* P2-215: was a skyline item. A real place now: a garbage hill with a haul road to its top */,
];

// Designed sightlines: [from, to, name].
export const SIGHTLINES = [
  [[-0.6, 4.84], [0.85, 4.8], 'Chandni Chowk ends on the Red Fort'],
  [[-2.75, 0.16], [-0.1, 0.0], 'Kartavya Path: Rashtrapati Bhavan to India Gate'],
  [[-1.03, 0.9], [-0.96, 2.05], 'Janpath points at the CP flag'],
  [[0.5, 4.3], [0.95, 4.7], 'Jama Masjid steps to the Red Fort'],
  [[1.4, -2.31], [-1.7, -2.6], 'Lodhi Road ends on Safdarjung\'s Tomb'],
  [[-2.0, -5.3], [-2.55, -5.85], 'Aurobindo Marg ends on Qutub Minar'],
  [[-4.8, -2.0], [-6.5, -5.9], 'NH-48 runs at the Cyber City towers'],
  [[-2.1, 2.95], [-2.4, 3.3], 'Panchkuian Road ends on the Hanuman statue'],
  [[3.1, 1.72], [1.55, 1.95], 'The Vikas Marg bridge faces Vikas Minar'],
  [[1.9, -2.9], [2.05, -2.25], 'Barapullah looks at Humayun\'s dome'],
];

// Spot heights in metres above the geoid. src: dem = measured in the pilot ground model, est = estimate.
export const HEIGHTS = [
  ['Yamuna water', 2.62, 1.3, 201, 'est'], ['Floodplain', 2.3, 3.5, 0, 'gnd'], ['Ring Road bund', 1.95, 3.1, 0, 'gnd'], ['ITO', 1.14, 1.7, 0, 'gnd'],
  ['India Gate', 0.0, -0.12, 0, 'gnd'], ['CP', -0.95, 2.05, 0, 'gnd'], ['Vijay Chowk', -1.9, 0.0, 0, 'gnd'], ['Raisina Hill', -2.75, 0.3, 0, 'gnd'],
  ['Red Fort', 1.2, 4.6, 0, 'gnd'], ['Jama Masjid hill', 0.3, 4.32, 0, 'gnd'], ['Chandni Chowk', -0.1, 4.92, 0, 'gnd'], ['Paharganj', -1.6, 3.3, 0, 'gnd'],
  ['Idgah hill', -2.05, 4.9, 0, 'gnd'], ['Old Delhi yard', 1.0, 5.25, 0, 'gnd'], ['Kashmere Gate', 0.2, 6.3, 0, 'gnd'],
  ['Laxmi Nagar', 3.9, 1.5, 0, 'gnd'], ['Bela floodplain', 3.2, 2.9, 0, 'gnd'], ['East bank bund', 3.55, 3.6, 0, 'gnd'], ['Khan Market', -0.5, -1.25, 0, 'gnd'], ['Nizamuddin', 1.5, -2.6, 0, 'gnd'],
  ['Ridge crest', -3.85, 0.6, 0, 'gnd'], ['Ridge, north end', -2.9, 2.75, 0, 'gnd'], ['Malcha Mahal', -3.8, -0.2, 0, 'gnd'], ['Ridge, south end', -4.3, -1.2, 0, 'gnd'], ['Dhaula Kuan', -4.95, -1.5, 0, 'gnd'],
  ['Sarojini block', -2.6, -3.0, 0, 'gnd'], ['AIIMS', -1.25, -4.05, 0, 'gnd'], ['Hauz Khas', -2.2, -4.45, 0, 'gnd'], ['Qutub', -2.35, -6.05, 0, 'gnd'], ['Lal Kot ridge', -4.0, -5.2, 0, 'gnd'],
  ['Aravalli rise, MG Road', -4.3, -6.45, 0, 'gnd'], ['Mehmaanpur', -5.23, -3.88, 0, 'gnd'], ['Airport plain', -7.9, -3.6, 0, 'gnd'], ['Border Naka', -5.85, -5.35, 0, 'gnd'], ['Cyber City', -7.1, -6.3, 0, 'gnd'],
];

// Structures outside the pilot (the pilot's 35 structures come from the bake). kind: fly, tun, cut, bridge.
export const STRUCTS_OUT = [
  ['AIIMS flyover and loops', -1.48, -3.94, 'fly', '+7 m, Ring Road over Aurobindo Marg'],
  ['Barapullah elevated road', 0.43, -3.14, 'fly', '+8 to 12 m for 4 km, two ramps only'],
  ['Moti Bagh flyover', -3.5, -2.52, 'fly', '+7 m'],
  ['Dhaula Kuan interchange', -4.72, -1.67, 'fly', '3 levels: road, loops +8 m, Metro +16 m'],
  ['Mehmaanpur flyover', -5.44, -3.77, 'fly', '+8 m, NH-48 over the airport road'],
  ['T3 departures ramp', -7.3, -3.3, 'fly', '+9 m'],
  ['Cyber City underpasses', -6.25, -6.0, 'tun', '-6 m, three in a row'],
  ['IIT flyover', -1.55, -4.75, 'fly', '+7 m'],
  ['Sarai Kale Khan flyovers', 2.69, -2.65, 'fly', '+7 and +14 m'],
  ['Nizamuddin bridge', 2.8, -1.48, 'bridge', 'deck +9 m over the river'],
  ['Loha Pul', 1.9, 5.56, 'bridge', 'two decks: road below, rail above'],
  ['AIIMS subway', -1.6, -3.85, 'tun', 'foot subway under both roads'],
  ['Airport Express tunnel', -6.3, -3.4, 'tun', 'underground from the hotels to T3'],
  ['MG Road Metro viaduct', -4.5, -6.2, 'fly', '+10 m beside the road'],
];

// Hydrology. kind: ghat, drain, pond, baoli, canal, flood (monsoon waterlogging point), danger.
export const HYDRO = [
  ['Kashti Ghat', 1.0, 5.65, 'ghat', 'boats, gulls in winter, the cremation ghat beside it is quiet ground'],
  ['Raj Ghat bank', 2.05, 3.1, 'ghat', 'M52 landing'],
  ['ITO nallah', 1.6, 1.15, 'drain', 'real drain from Tilak Bridge to the river, in the pilot bake'],
  ['Barapullah nallah', 0.9, -3.05, 'drain', 'runs under the elevated road to the river'],
  ['Kushak nallah', -0.9, -2.9, 'drain', 'feeds the Barapullah, behind Lodhi Colony'],
  ['Kartavya Path canals', -1.2, 0.07, 'canal', 'two long basins either side of the lawns'],
  ['Agrasen ki Baoli', -0.43, 1.46, 'baoli', '108 steps down, 15 m deep'],
  ['Purana Qila lake', 1.12, -0.22, 'pond', 'in the pilot bake'],
  ['Hauz Khas tank', -2.67, -4.53, 'pond', 'the hauz itself'],
  ['Hauz-i-Shamsi', -3.22, -6.97, 'pond', 'Mehrauli tank with the Jahaz Mahal'],
  ['Rajon ki Baoli', -2.5, -6.55, 'baoli', 'stepwell in the Archaeological Park'],
  ['Nizamuddin baoli', 1.2, -2.42, 'baoli', 'at the dargah, quiet ground'],
  ['Red Fort moat', 0.95, 4.95, 'canal', 'dry moat, a ditch to cross'],
  ['Minto Bridge underpass', -0.69, 2.62, 'flood', 'the famous one: floods to bus-roof height'],
  ['Tilak Bridge underpass', 1.1, 1.46, 'flood', 'rail underpass on BSZ Marg'],
  ['ITO crossing', 1.4, 1.72, 'flood', 'the low point of the centre, knee deep'],
  ['Pragati Maidan tunnel mouths', 1.05, -0.02, 'flood', 'pumps fail: tunnel closed'],
  ['Laxmi Nagar lanes', 3.5, 1.45, 'flood', 'below the river bund'],
  ['Bela basti', 3.2, 2.5, 'flood', 'the river itself: boats between huts'],
  ['AIIMS subway', -1.62, -4.02, 'flood', 'foot subway fills'],
  ['Dhaula Kuan underpass', -4.6, -1.8, 'flood', 'loops close one by one'],
  ['Cyber City underpasses', -6.3, -5.85, 'flood', 'the Gurugram jam'],
  ['Loha Pul danger mark', 1.75, 5.47, 'danger', 'trains stop when the river crosses 205.3 m'],
];

// Corridor beats (class B roads outside the dense blocks): [road, x, y, what].
export const BEATS = [
  ['Ring Road south arc', -2.0, -3.75, 'AIIMS flyover and loops'], ['Ring Road south arc', -2.5, -3.3, 'Nalini Nagar Market turn and foot bridge'],
  ['Ring Road south arc', -3.1, -2.8, 'Office towers with hanging banners'], ['Ring Road south arc', -3.5, -2.52, 'Moti Bagh flyover, gurudwara on the skyline'],
  ['Ring Road south arc', -4.2, -2.0, 'Cantonment wall and the Metro viaduct joining'],
  ['NH-48', -4.95, -2.4, 'Dhaula Kuan loops and the Airport Express overhead'], ['NH-48', -5.44, -3.77, 'Mehmaanpur hotel strip and flyover'],
  ['NH-48', -5.62, -4.29, 'The giant Shiv Murti beside the road'], ['NH-48', -5.85, -5.0, 'First sight of the towers, hoardings both sides'],
  ['NH-48', -6.02, -5.49, 'Border Naka: police post, toll gantry, liquor shops'],
  ['Airport road', -6.2, -3.53, 'Udaan City hotels'], ['Airport road', -7.0, -3.4, 'Departures ramp and the control tower'],
  ['MG Road', -3.2, -6.15, 'Andheria crossing, the Metro viaduct joins the road'], ['MG Road', -4.09, -6.24, 'Shehnai Farms wedding venue'],
  ['MG Road', -4.6, -6.33, 'Farmhouse gates, the dark stretch (M32)'], ['MG Road', -5.2, -6.47, 'State border: liquor shops and a police post'],
  ['MG Road', -5.75, -6.65, 'Mall Mile begins'],
  ['Aurobindo Marg', -1.7, -3.0, 'Safdarjung flyover and the airfield wall'], ['Aurobindo Marg', -1.5, -4.4, 'Green Park shops'], ['Aurobindo Marg', -2.0, -5.3, 'IIT wall, Qutub Minar ahead'],
  ['Barapullah', 1.9, -2.9, 'Humayun\'s dome on the left'], ['Barapullah', 0.43, -3.14, 'The stadium and the only mid ramp'], ['Barapullah', -0.9, -3.31, 'Over the nallah and the rail line'],
  ['Sardar Patel Marg', -3.75, -0.67, 'Bistdari turn into the forest (Malcha Mahal)'], ['Sardar Patel Marg', -4.25, -1.1, 'Ridge forest both sides, monkeys, fog at night'],
  ['Upper Ridge Road', -4.1, -0.75, 'Buddha Jayanti Park gate (quiet ground)'], ['Upper Ridge Road', -4.2, -0.35, 'Two bends between rock outcrops'],
  ['Upper Ridge Road', -3.85, 0.6, 'Crest lookout: the dome and the towers through the trees'], ['Upper Ridge Road', -3.7, 1.0, 'Polo ground fence, nilgai on the road'],
  ['Upper Ridge Road', -3.6, 1.4, 'Purani Rangshala and the Mandir Marg turn'], ['Upper Ridge Road', -3.3, 1.95, 'Forest gate and a watchman\'s hut'], ['Upper Ridge Road', -3.05, 2.45, 'Old water reservoir on the hill'],
  ['Upper Ridge Road', -2.7, 3.05, 'Bhuli Bhatiyari ka Mahal, then the statue above the trees'],
  ['Mother Teresa Crescent', -3.45, 0.3, 'The estate wall on one side, forest on the other'], ['Talkatora Road', -3.0, 1.55, 'Talkatora garden and stadium dome'],
  ['Pushta Road', 3.55, 3.2, 'Bund road above the floodplain farms'], ['Pushta Road', 3.3, -0.3, 'Akshardham on the skyline'],
  ['Vikas Marg', 2.99, 1.7, 'Bridge crest: the whole river both ways'],
  ['Ring Road', 2.35, -1.5, 'Nizamuddin bridge loops'], ['Ring Road', 0.3, 5.95, 'ISBT flyover and the old city wall'],
  ['Mathura Road', 1.2, -1.2, 'The zoo wall and Sundar Nagar gates'], ['Lodhi Road', 0.2, -2.33, 'Institutional row, the tomb dome ahead'],
  ['Akbar Road', -1.05, -0.65, 'Roundabouts and tree tunnels'], ['Safdarjung Road', -2.1, -2.0, 'The racecourse wall'],
];

// ---- Round 1 (owner review): the map edge and what fills every gap ----
// MAP_EDGE: everything inside is in the game (playable, drive-through or backdrop). Outside is never drawn.
// 2026-11-16 (P2-186, owner approved): MAP_EDGE is the edge of roads/EDGE_PLAN.md, kept as data in roads_edge_data.mjs. MAP_EDGE_V1 is the first edge (32 straight sides), kept for the record.
export const MAP_EDGE = edgePolygon();
export const MAP_EDGE_V1 = [[-1.7, 6.85], [2.9, 6.85], [3.9, 5.9], [4.1, 3.2], [4.75, 3.0], [4.75, 0.8], [3.95, 0.6], [3.8, -1.9], [3.45, -3.65], [2.0, -4.05], [0.2, -4.3], [-0.9, -5.2], [-1.6, -7.0], [-3.4, -7.65], [-4.6, -7.15], [-5.6, -7.35], [-6.0, -7.7], [-7.9, -7.7],
  [-8.2, -5.9], [-7.0, -5.05], [-6.6, -4.3], [-9.2, -4.3], [-9.3, -2.1], [-6.9, -2.0], [-5.6, -0.9], [-5.0, 0.3], [-4.5, 1.6], [-3.9, 2.9], [-3.4, 4.0], [-2.4, 4.3], [-2.3, 5.3], [-1.7, 6.0]];
// Gap zones that are not backdrop city (backdrop city is the base fill inside the edge). t: forest, defence, compound, airfield, farm.
export const GAPZONES = [
  { t: 'forest', poly: [[-4.7, -3.2], [-3.8, -3.3], [-3.2, -4.25], [-3.3, -4.95], [-4.3, -5.05], [-5.0, -4.5]] },
  { t: 'forest', poly: [[-5.15, -3.95], [-4.75, -4.2], [-4.7, -5.0], [-5.5, -5.15], [-5.55, -4.3]] },
  { t: 'forest', poly: [[-5.9, -7.3], [-5.6, -6.9], [-4.7, -6.65], [-3.5, -7.2], [-2.1, -6.8], [-1.6, -7.0], [-3.4, -7.65], [-4.6, -7.15], [-5.6, -7.35], [-6.0, -7.7]] },
  { t: 'defence', poly: [[-5.6, -0.9], [-4.6, -0.9], [-4.25, -1.3], [-5.2, -1.2], [-5.3, -2.1], [-5.7, -2.9], [-6.9, -2.0]] },
  { t: 'compound', poly: [[-4.25, -1.3], [-3.25, -1.2], [-2.9, -1.9], [-3.6, -2.0], [-4.2, -2.3], [-4.4, -2.2]] },
  { t: 'airfield', poly: [[-2.9, -1.9], [-1.9, -2.5], [-2.2, -2.75], [-2.9, -2.7], [-3.6, -2.0]] },
  { t: 'airfield', poly: [[-9.3, -2.1], [-6.9, -2.0], [-5.7, -2.9], [-7.0, -2.5], [-8.9, -2.3]] },
  { t: 'farm', poly: [[-4.7, -6.15], [-4.5, -5.6], [-5.5, -5.2], [-5.5, -6.1]] },
  { t: 'farm', poly: [[-4.7, -6.65], [-5.6, -6.9], [-4.6, -7.15], [-3.5, -7.2]] },
];
export const GAPCOLOR = { city: '#e7e1d3', forest: '#c4d8ae', defence: '#d5d9bd', compound: '#dfe6cf', airfield: '#dcdcd2', farm: '#dde6b8' };
// Every gap: [id, label on the map, x, y, real places, what it is in the game, how it is closed, missed chance?]
export const GAPS = [
  ['G1', 'RK Puram, Vasant Vihar, Munirka', -4.05, -3.0, 'RK Puram, Vasant Vihar, Munirka, Ber Sarai', 'Drive-past city. Rao Tula Ram Marg runs through it from Moti Bagh to Munirka, the Outer Ring Road along its south side: government flats and plotted houses behind sector walls', 'Sector walls and shut colony gates, each with its guard hut', 'Taken (P2-215): two real roads across it'],
  ['G2', 'The Southern Ridge', -4.1, -4.2, 'The JNU campus and the South-Central Ridge up to Sanjay Van', 'Open ridge forest: rock and thorn scrub. Walk, ride and drive it off-road. The ridge track and the rocks track cross it; it joins Sanjay Van. A lookout rock, a roofless lodge, a pond', 'Nothing closes it. The Outer Ring Road and Nelson Mandela Marg bound it; the institute stands behind its own wall', 'Taken (P2-215): the owner asked for open nature with tracks and a road through. The verdict of round 1 (no link road) is reversed'],
  ['G3', 'Vasant Kunj malls', -4.4, -4.75, 'Vasant Kunj and its malls', 'A real place on Nelson Mandela Marg: three lit malls with a forecourt lane and a plaza. Drive-past, the buildings are shut boxes', 'The mall buildings', 'Taken (P2-215): it was a skyline item. Nothing inside the edge is skyline only'],
  ['G4', 'Rangpuri hill and farmhouses', -5.15, -4.6, 'Rangpuri, the hill east of NH-48, Rajokri', 'Open ridge scrub east of NH-48, on both sides of Nelson Mandela Marg. Planes on final approach pass low over it. The pylon track runs south from it through the forest to MG Road. West of NH-48: the airport approach land behind its fence', 'East of the road nothing. West of it the fence of the approach land and the noise wall of the expressway', 'Taken: the landing planes, and now the pylon track'],
  ['G5', 'Chhatarpur farm belt', -4.9, -5.7, 'Ghitorni, Sultanpur, the farms north of MG Road', 'Farm belt: high walls, gates, wedding lawns glimpsed. Shehnai Farms (HM-07) is the one you can enter', 'Farm walls and locked gates', 'No'],
  ['G6', 'Aravalli scrub', -4.2, -7.1, 'Chhatarpur, Asola, the Aravalli ridge south of MG Road', 'The south edge of the map: open thorn scrub and old quarry pits from MG Road to the sanctuary wall. The temple spires stand beyond the edge', 'The sanctuary wall at the edge. Farm walls where there are farms', 'No'],
  ['G7', 'South Delhi colonies', 0.9, -3.85, 'Jangpura, Defence Colony, Lajpat Nagar, with GK, Kalkaji and Okhla beyond', 'Backdrop city seen from the Barapullah: two and three storey houses, market lights, the Lotus Temple and the Nehru Place towers on the skyline', 'The rail line and the nallah wall the south side. The Barapullah has noise walls and its down ramps here are barricaded', 'Small one, taken: the Lotus Temple as a skyline shape from the Barapullah. It is the only famous silhouette the south-east lacked'],
  ['G8', 'South Extension and Siri Fort', -0.6, -4.75, 'South Extension, Gulmohar Park, Siri Fort, Shahpur Jat, Panchsheel', 'Backdrop city with the Siri Fort wall and woods as a dark band', 'Colony gates. East of Hauz Khas station the Outer Ring Road is shut by the hoarding of the Metro works, wall to wall', 'No. Hauz Khas already gives ruins, boutiques and bars'],
  ['G9', 'Malviya Nagar and Saket', -1.5, -6.2, 'Malviya Nagar, Saket, Lado Sarai', 'Backdrop city behind Aurobindo Marg, mall lights far off', 'Colony gates and the Qutub golf course wall', 'No (dropped on 15 Nov)'],
  ['G10', 'Safdarjung airfield and the racecourse', -2.75, -2.3, 'Safdarjung Airport, the Race Course, the Polo ground', 'Open land behind a long wall: an old airstrip where VIP helicopters land, and a racecourse. Kemal Ataturk Marg runs along its north wall to Shanti Path', 'One continuous wall along Kemal Ataturk Marg, Safdarjung Road and Aurobindo Marg, with the members\' gate of the Race Course', 'Taken (P2-215): the road along it runs on to a junction'],
  ['G11', 'Chanakyapuri embassies', -3.75, -1.7, 'The diplomatic enclave and Shanti Path', 'Compounds behind walls and flags on both sides of Shanti Path, which runs through from the Ring Road at Moti Bagh. Nehru Park is open on foot', 'Embassy walls with a police post at every gate', 'Taken (P2-215): Shanti Path is a road now, not a barrier'],
  ['G12', 'Delhi Cantonment', -5.45, -1.75, 'Delhi Cantonment and Naraina', 'Army land: white-painted walls, sentry posts, parade ground lights', '"Army area, no entry" gates with sentries. The most believable wall in Delhi', 'No'],
  ['G13', 'The airfield', -8.1, -2.2, 'The runways and cargo side of the airport', 'Flat fenced land with runway lights and taxiing aircraft. Entered only in M38', 'The airport wall and double fence', 'No'],
  ['G14', 'Kapashera farms and Udyog Vihar', -6.7, -4.7, 'Kapashera, Samalka, Udyog Vihar sheds', 'Farmhouses, then factory sheds toward Gurugram, seen over the expressway wall', 'The expressway wall and service road barricades', 'No'],
  ['G15', 'More towers and the golf greens', -7.2, -7.45, 'Gurugram beyond Cyber City: Golf Course Road, the sectors', 'Skyline: lit towers and cranes. Ground level is backdrop', 'NH-48 ends at the toll plaza: closed lanes and a truck queue. The ring road has a Metro works barricade', 'No'],
  ['G16', 'Karol Bagh behind the statue', -3.1, 3.75, 'Karol Bagh, Rajinder Nagar, Pusa', 'Backdrop city: dense market roofs and the Metro viaduct going on west', 'The road is dug up for Metro pillars past the statue. Side lanes are gated', 'No (cut on the audit\'s advice)'],
  ['G17', 'Sadar Bazar and Idgah hill', -1.95, 4.75, 'Sadar Bazar, Idgah, Kishanganj', 'Backdrop city on the highest hill of the centre, seen across the rail yard', 'The rail yard and its wall. One flyover ramp is closed', 'No (merged into the old city)'],
  ['G18', 'Civil Lines', -0.4, 6.72, 'Civil Lines, Tis Hazari, Majnu ka Tilla', 'Backdrop: colonial bungalows and court buildings in trees', 'Ring Road works and a diversion back to ISBT. Gated lanes', 'No'],
  ['G19', 'East Delhi roofs', 4.3, 4.3, 'Geeta Colony, Gandhi Nagar, Shastri Park, Seelampur', 'Backdrop city to the horizon: water tanks, kites, mosque and temple tops. The landfill hill is a real place now (district 7)', 'The bund road has lanes down into the colonies, all gated. The Loha Pul road is closed by railway works past its east landing', 'No'],
  ['G20', 'Shakarpur and Preet Vihar', 4.45, 1.35, 'Shakarpur, Preet Vihar, Nirman Vihar', 'Backdrop city behind Laxmi Nagar. The Blue Line runs on east', 'Vikas Marg narrows to one lane at a Metro works site with a police barricade', 'No'],
  ['G21', 'Games Village and the floodplain south', 3.35, -2.6, 'Akshardham, the Games Village, Mayur Vihar, the floodplain to Okhla', 'Open river land on the east bank, reached by the old bund track from Laxmi Nagar. Akshardham stands behind its own wall with its access road and gate', 'The river, the temple wall and the embankment of NH-9', 'No. Noida is out'],
  ['G22', 'Lutyens bungalows, behind the hedges', -1.7, -1.55, 'The bungalow zone between the avenues', 'Backdrop: hedges, gates, guard huts, tree tops. Three sets open in missions', 'Bungalow gates and security posts, as in real life', 'No'],
  ['G23', 'Ridge forest', -3.55, 2.3, 'The Central Ridge reserved forest', 'Real forest both sides of the Upper Ridge Road, open on foot, by two-wheeler and off-road up to the boundary wall at the edge. Three places to stop: the crest lookout, Purani Rangshala, Bhuli Bhatiyari ka Mahal', 'The boundary wall of the reserved forest at the edge', 'Taken: see the Upper Ridge Road'],
];
// How each road ends at the map edge: [name, x, y, how].
export const CLOSURES = [
  ['Ring Road north', -0.15, 6.62, 'Road works and a diversion back to ISBT'], ['Blue Line and Pusa Road', -3.35, 3.52, 'Dug up for Metro pillars'], ['Loha Pul east landing', 3.3, 5.8, 'Closed by railway works'],
  ['Vikas Marg east', 4.45, 1.95, 'Metro works site, police barricade'], ['Expressway east of the Nizamuddin bridge', 3.55, -1.45, 'Closed by works'], ['Ring Road south', 2.85, -3.1, 'Flyover under repair'],
  ['Mathura Road south', 2.15, -3.15, 'Flyover works and a queue of trucks'], ['Outer Ring Road east of Hauz Khas station', -1.2, -5.27, 'Metro works hoarding, wall to wall, past the station forecourt (P2-215: the road runs west from the IIT crossing)'], ['NH-48 south', -6.45, -7.3, 'Toll plaza: closed lanes'],
  ['Airport perimeter', -9.05, -3.2, 'Airport wall and double fence'], ['Cantonment gates', -5.75, -1.35, 'Army area, no entry'], ['Geeta Colony bridge', 2.6, 4.23, 'Closed by bridge works'],
  ['Farm lanes south of MG Road', -3.25, -7.05, 'Locked farm gates'], ['Rail yard edge', -1.75, 5.55, 'Yard wall, ramp closed'],
];

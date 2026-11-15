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
    poly: [[-5.2, -1.2], [-4.25, -1.3], [-4.4, -2.2], [-4.9, -3.0], [-5.6, -5.2], [-6.4, -5.2], [-6.1, -3.9], [-8.9, -4.0], [-8.9, -2.3], [-7.0, -2.5], [-5.7, -2.9], [-5.3, -2.1]],
    purpose: 'The way out of the city. Dhaula Kuan, NH-48, hotels, smuggling, the runway.',
    day: 'Trucks, cabs, flight crews.', night: 'Neon hotel strip, red-eye fares, the empty expressway.' },
  { id: 'GG', name: 'Gurugram', color: '#3d5a80', act: 2, label: [-6.6, -7.15],
    poly: [[-6.4, -5.2], [-5.6, -5.2], [-5.5, -6.1], [-4.7, -6.15], [-4.7, -6.65], [-5.6, -6.9], [-5.9, -7.3], [-7.7, -7.3], [-7.8, -6.0]],
    purpose: 'New money. Glass. The heist.',
    day: 'Office shuttles, delivery riders, lunch crowds.', night: 'Bars peak, towers lit, 2 am biryani runs, tankers.' },
  { id: 'RG', name: 'The Ridge', color: '#386641', act: 3, label: [-3.0, 2.25],
    poly: [[-4.25, -1.3], [-3.25, -1.2], [-3.3, -0.45], [-3.4, 0.75], [-2.0, 1.1], [-1.51, 1.34], [-1.66, 1.9], [-2.12, 2.93], [-2.1, 3.0], [-2.2, 3.6], [-2.75, 3.6], [-3.3, 2.6], [-3.9, 1.2], [-4.1, 0.0], [-4.6, -0.9]],
    purpose: 'The dark edge of the city. Forest road, Malcha Mahal, the giant statue.',
    day: 'Monkeys, joggers, embassy cars.', night: 'No lights between lamps. Fog. The ghost fares.' },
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
  { n: 'Panchkuian Road', k: 'city', p: [[-2.1, 2.95], [-2.4, 3.35]] },
  { n: 'Aurobindo Marg', k: 'city', p: [[-1.84, -2.62], [-1.7, -3.0], [-1.58, -3.3], [-1.48, -3.94], [-1.5, -4.4], [-1.55, -4.75], [-2.0, -5.3], [-2.5, -5.8]] },
  { n: 'Hauz Khas road', k: 'city', p: [[-1.55, -4.75], [-2.0, -4.7], [-2.43, -4.62]] },
  { n: 'Barapullah elevated road', k: 'express', e: 1, p: [[2.69, -2.65], [1.9, -2.9], [1.2, -2.95], [0.43, -3.14], [-0.5, -3.3], [-1.2, -3.32], [-1.58, -3.3]] },
  { n: 'Ring Road south arc', k: 'fast', p: [[-1.48, -3.94], [-2.0, -3.75], [-2.5, -3.3], [-3.1, -2.8], [-3.8, -2.3], [-4.72, -1.67]] },
  { n: 'NH-48', k: 'express', p: [[-4.72, -1.67], [-4.95, -2.4], [-5.31, -3.39], [-5.57, -4.15], [-5.85, -5.0], [-6.02, -5.49], [-6.25, -6.2], [-6.4, -7.0], [-6.5, -7.3]] },
  { n: 'Airport road', k: 'express', p: [[-5.31, -3.39], [-6.3, -3.45], [-7.0, -3.4], [-7.43, -3.36]] },
  { n: 'Perimeter road', k: 'closed', p: [[-7.43, -3.36], [-7.6, -2.9], [-8.2, -2.6], [-8.7, -2.9], [-8.6, -3.6], [-7.9, -3.8], [-7.43, -3.36]] },
  { n: 'MG Road', k: 'city', p: [[-2.59, -5.91], [-3.2, -6.15], [-4.09, -6.24], [-5.0, -6.4], [-5.6, -6.62], [-6.17, -6.69], [-6.6, -6.75]] },
  { n: '', k: 'city', p: [[-6.02, -5.49], [-6.5, -5.9], [-6.72, -6.14], [-6.77, -6.44], [-6.17, -6.69]] },
  { n: '', k: 'city', p: [[-6.77, -6.44], [-7.31, -6.66]] },
  { n: '', k: 'lane', p: [[-2.59, -5.91], [-2.94, -6.06], [-3.22, -6.97]] },
  { n: '', k: 'lane', p: [[-4.09, -6.24], [-3.7, -5.8], [-3.44, -5.56], [-3.9, -5.4]] },
  { n: 'Vikas Marg', k: 'fast', p: [[2.56, 1.68], [2.99, 1.7], [3.15, 1.72], [3.35, 1.82], [3.75, 1.88], [4.45, 1.95]] },
  { n: 'Pushta Road', k: 'city', p: [[3.15, 1.72], [3.45, 2.1], [3.5, 2.45], [3.55, 3.2], [3.45, 4.2], [3.1, 5.2], [2.4, 5.6]] },
  { n: 'Pushta Road', k: 'city', p: [[3.15, 1.72], [3.3, 0.6], [3.3, -0.6], [3.2, -1.45]] },
  { n: 'Nizamuddin bridge', k: 'fast', e: 1, p: [[3.2, -1.45], [2.35, -1.5]] },
  { n: 'Loha Pul', k: 'city', e: 1, p: [[1.26, 5.34], [1.45, 5.5], [2.4, 5.6]] },
  { n: 'Geeta Colony bridge (closed by works)', k: 'closed', p: [[1.96, 4.25], [3.45, 4.2]] },
];

export const RIVER = { line: [[1.55, 7.0], [1.7, 6.2], [1.95, 5.5], [2.3, 4.5], [2.55, 3.4], [2.68, 2.3], [2.7, 1.5], [2.7, 0.5], [2.78, -0.6], [2.9, -1.6], [3.05, -2.6], [3.1, -3.3]], widthKm: 0.3 };
export const FLOODPLAIN = [[0.9, 6.9], [1.05, 5.7], [1.5, 5.3], [1.95, 4.3], [2.0, 3.1], [1.78, 1.7], [1.95, 0.2], [2.1, -0.6], [2.4, -1.5], [2.75, -2.6], [2.9, -3.3],
  [3.45, -3.3], [3.35, -2.6], [3.2, -1.45], [3.3, -0.6], [3.3, 0.6], [3.2, 1.75], [3.5, 2.45], [3.55, 3.2], [3.45, 4.2], [3.1, 5.2], [2.6, 5.75], [2.4, 6.9]];
export const RAIL_OUT = [
  { p: [[1.9, -0.3], [2.1, -1.3], [2.35, -2.65], [2.5, -3.3]] },
  { p: [[1.3, 5.4], [1.45, 5.52], [2.4, 5.62], [3.3, 5.8], [4.2, 5.95]] },
];
export const GREEN = [
  { n: 'Central Ridge forest', poly: [[-4.6, -1.0], [-3.4, -0.5], [-3.5, 0.9], [-3.25, 1.75], [-2.55, 2.0], [-2.2, 2.9], [-2.75, 3.6], [-3.35, 2.6], [-3.95, 1.2], [-4.15, 0.0]] },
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
    st: [['Shivaji Stadium', -1.45, 2.0, 0], ['Dhaula Kuan', -4.72, -1.75, 1], ['Udaan City', -6.3, -3.4, 1, 'Aerocity'], ['Terminal 3', -7.43, -3.4, 1]] },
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
  ['Dhaula Kuan', -4.72, -1.67, 'sig', 0], ['Shiv Murti', -5.57, -4.15, 'sig', 0], ['Terminal 3 and the control tower', -7.43, -3.36, 'sig', 1],
  ['Cyber City towers', -6.72, -6.14, 'hero', 1], ['Loha Pul', 1.9, 5.56, 'sig', 0],
  ['Akshardham (skyline)', 3.85, -0.15, 'sky', 0], ['Signature Bridge (skyline)', 1.75, 7.0, 'sky', 0], ['Ghazipur landfill (skyline)', 4.6, 0.6, 'sky', 0],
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
  ['Yamuna water', 2.62, 1.3, 201, 'est'], ['Floodplain', 2.3, 3.5, 205, 'dem'], ['Ring Road bund', 1.95, 3.1, 208, 'dem'], ['ITO', 1.14, 1.7, 206, 'dem'],
  ['India Gate', 0.0, -0.12, 210, 'dem'], ['CP', -0.95, 2.05, 212, 'dem'], ['Vijay Chowk', -1.9, 0.0, 212, 'dem'], ['Raisina Hill', -2.6, 0.3, 226, 'dem'],
  ['Red Fort', 1.2, 4.6, 219, 'dem'], ['Jama Masjid hill', 0.3, 4.32, 227, 'dem'], ['Chandni Chowk', -0.1, 4.92, 225, 'dem'], ['Paharganj', -1.6, 3.3, 228, 'dem'],
  ['Idgah hill', -2.05, 4.9, 248, 'dem'], ['Old Delhi yard', 1.0, 5.25, 211, 'dem'], ['Kashmere Gate', 0.2, 6.3, 217, 'dem'],
  ['Laxmi Nagar', 3.9, 1.5, 205, 'est'], ['Khan Market', -0.5, -1.25, 212, 'est'], ['Nizamuddin', 1.5, -2.6, 207, 'est'], ['Ridge crest', -3.9, 0.9, 250, 'est'],
  ['Malcha Mahal', -3.8, -0.2, 245, 'est'], ['Dhaula Kuan', -4.95, -1.5, 232, 'est'], ['AIIMS', -1.25, -4.05, 220, 'est'], ['Hauz Khas', -2.2, -4.45, 228, 'est'],
  ['Qutub', -2.35, -6.05, 250, 'est'], ['Lal Kot ridge', -4.0, -5.2, 258, 'est'], ['Airport', -7.9, -3.6, 228, 'est'], ['Cyber City', -7.1, -6.3, 240, 'est'],
];

// Structures outside the pilot (the pilot's 35 structures come from the bake). kind: fly, tun, cut, bridge.
export const STRUCTS_OUT = [
  ['AIIMS flyover and loops', -1.48, -3.94, 'fly', '+7 m, Ring Road over Aurobindo Marg'],
  ['Barapullah elevated road', 0.43, -3.14, 'fly', '+8 to 12 m for 4 km, two ramps only'],
  ['Moti Bagh flyover', -3.5, -2.52, 'fly', '+7 m'],
  ['Dhaula Kuan interchange', -4.72, -1.67, 'fly', '3 levels: road, loops +8 m, Metro +16 m'],
  ['Mehmaanpur flyover', -5.31, -3.39, 'fly', '+8 m, NH-48 over the airport road'],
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
  ['ITO crossing', 1.4, 1.72, 'flood', 'low ground at 206 m, knee deep'],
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
  ['NH-48', -4.95, -2.4, 'Dhaula Kuan loops and the Airport Express overhead'], ['NH-48', -5.31, -3.39, 'Mehmaanpur hotel strip and flyover'],
  ['NH-48', -5.57, -4.15, 'The giant Shiv Murti beside the road'], ['NH-48', -5.85, -5.0, 'First sight of the towers, hoardings both sides'],
  ['NH-48', -6.02, -5.49, 'Border Naka: police post, toll gantry, liquor shops'],
  ['Airport road', -6.3, -3.45, 'Udaan City hotels'], ['Airport road', -7.0, -3.4, 'Departures ramp and the control tower'],
  ['MG Road', -3.2, -6.15, 'Andheria crossing, the Metro viaduct joins the road'], ['MG Road', -4.09, -6.24, 'Shehnai Farms wedding venue'],
  ['MG Road', -4.6, -6.33, 'Farmhouse gates, the dark stretch (M32)'], ['MG Road', -5.2, -6.47, 'State border: liquor shops and a police post'],
  ['MG Road', -5.75, -6.65, 'Mall Mile begins'],
  ['Aurobindo Marg', -1.7, -3.0, 'Safdarjung flyover and the airfield wall'], ['Aurobindo Marg', -1.5, -4.4, 'Green Park shops'], ['Aurobindo Marg', -2.0, -5.3, 'IIT wall, Qutub Minar ahead'],
  ['Barapullah', 1.9, -2.9, 'Humayun\'s dome on the left'], ['Barapullah', 0.43, -3.14, 'The stadium and the only mid ramp'], ['Barapullah', -0.9, -3.31, 'Over the nallah and the rail line'],
  ['Sardar Patel Marg', -3.75, -0.67, 'Bistdari turn into the forest (Malcha Mahal)'], ['Sardar Patel Marg', -4.25, -1.1, 'Ridge forest both sides, monkeys, fog at night'],
  ['Mother Teresa Crescent', -3.45, 0.3, 'The estate wall on one side, forest on the other'], ['Talkatora Road', -3.0, 1.55, 'Talkatora garden and stadium dome'],
  ['Pushta Road', 3.55, 3.2, 'Bund road above the floodplain farms'], ['Pushta Road', 3.3, -0.3, 'Akshardham on the skyline'],
  ['Vikas Marg', 2.99, 1.7, 'Bridge crest: the whole river both ways'],
  ['Ring Road', 2.35, -1.5, 'Nizamuddin bridge loops'], ['Ring Road', 0.3, 5.95, 'ISBT flyover and the old city wall'],
  ['Mathura Road', 1.2, -1.2, 'The zoo wall and Sundar Nagar gates'], ['Lodhi Road', 0.2, -2.33, 'Institutional row, the tomb dome ahead'],
  ['Akbar Road', -1.05, -0.65, 'Roundabouts and tree tunnels'], ['Safdarjung Road', -2.1, -2.0, 'The racecourse wall'],
];

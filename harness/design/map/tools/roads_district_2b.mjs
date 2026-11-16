// P2-186 step 2, batch 2b: the district tables of the Station (ST), Connaught Place (CP), ITO and the riverfront (IT) and Kashmere Gate (KG).
// Read by tools/roads_district.mjs. Game km from India Gate, x east, y north. Every name here is either a real main road or landmark, or a name of the signed list
// (MAP_DESIGN.md "Names"). A table says only what the design makes of the baked streets and the little it adds. Rules: roads/ROAD_RULES.md section 20.
const CPC = [-0.955, 2.205]; // the centre of the Connaught Place circles
const subway = (deg, name) => { const a = (deg * Math.PI) / 180; return { id: 'CP-SUB' + Math.round((deg + 360) % 360), name, kind: 'subway', level: -1, heightM: -4, label: false, pts: [[CPC[0] + 0.285 * Math.cos(a), CPC[1] + 0.285 * Math.sin(a)], [CPC[0] + 0.352 * Math.cos(a), CPC[1] + 0.352 * Math.sin(a)]], why: 'One of the eight foot subways under the Outer Circle (STAGE2 section 3): stairs on both kerbs, a tiled passage 4 m down' }; };

export const TABLES_2B = {
  // ------------------------------------------------------------------------------------------------ 2. Station
  ST: {
    no: 2, name: 'Station', view: [-2.16, 2.55, -0.2, 4.95], px: 1250, font: 21, title: 'Streets, forecourts, the flyover and the concourse foot bridge',
    names: [
      [/^Main Bazar Road$/, 'Musafir Bazaar', 'invented', 'bazaar street', 'ST-03'], [/^Arakashan Road$/, 'Sarai Road', 'invented', 'street', 'ST-04'], [/^Shraddhanand Road$/, 'GB Road', 'real', null, null],
      [/^New Delhi Railway Station Flyover$/, 'Station flyover', 'real'], [/^Deshbandhu Gupta Road$|^Desh Bandhu Gupta Road$/, 'DBG Road', 'real'], [/^Chitragupta Road$/, 'Chitragupta Road', 'real'], [/^Panchkuian Road$/, 'Panchkuian Road', 'real'],
      [/^Chelmsford Road$|^Babu Ram Solanki Marg$/, 'Chelmsford Road', 'real'], [/^Qutab Road$/, 'Qutab Road', 'real'], [/^Jawaharlal Nehru Marg$/, 'JLN Marg', 'real'], [/^Bhavbhuti Marg$/, 'Bhavbhuti Marg', 'real'], [/^Asaf Ali Road$/, 'Asaf Ali Road', 'real'],
      [/^Vivekanand Marg$/, 'Minto Road', 'real'], [/^Deen Dayal Upadhyay Road$/, 'DDU Marg', 'real'], [/^State Entry Road$/, 'State Entry Road', 'real', 'forecourt road', null, 'open'], [/^Lal Kuan Bazar$/, 'Kagazi Bazaar', 'invented', 'bazaar street', 'PD-07'],
      [/^Naya Bans Road$|^Khari Baoli Road$/, 'Meethi Baoli', 'invented', 'bazaar street', 'PD-04'], [/^Ramdwara Road$/, 'Ramdwara Road', 'real'], [/^Jahangir Road$/, 'Jahangir Road', 'real'], [/^Sadar Thana Marg$/, 'Sadar Thana Marg', 'real'],
      [/^Nabi Karim Road$|^sneha$/, '', 'unnamed in the game', 'lane', null, 'open'], // the two lanes that give Patri Wali Basti its second way in for a vehicle
    ],
    edge: [
      { name: 'The rail yards and Idgah hill', what: 'rail yard wall', present: [[-1.85, 5.55], [-2.2, 5.05], [-2.4, 4.45], [-2.6, 3.95], [-2.95, 3.65]], realLine: 'NOT FOUND in the map data. The stretch lies 250 m to 1.7 km from the nearest track, in squeezed ground west of the district, along the line of Rani Jhansi Road and the Idgah', farthestTodayM: 1700, fitted: false, note: 'This stretch is not beside the New Delhi yards: those are inside the district (the Sadar Bazar yard, x -1.29 to -0.67). It runs 0.5 to 0.9 km west of the district outline, through backdrop. It can be fitted to Rani Jhansi Road (0 to 28 m today on three of its four runs) and named a road and hill edge, or pulled in to the real yard wall. Owner decision 2 of 2B_NOTES.md', backdrop: 'Roofs, water tanks and masts over the wall; the Idgah on its hill; the ridge trees behind' },
    ],
    boxPatterns: [[[-0.75, 3.25, -0.52, 3.53], /^service$/, 'forecourt road', 'open'], [[-1.07, 3.0, -0.93, 3.25], /^service$/, 'forecourt road', 'open']], // the two station forecourts: ranks, drop lanes, the porters' road
    paths: [{ name: 'Gali Imli Wali', kind: 'invented', pattern: 'lane', block: 'ST-05', via: [[-1.402, 3.152], [-1.387, 3.242], [-1.262, 3.223], [-1.243, 3.319], [-1.189, 3.357], [-1.147, 3.457]], why: 'The back lane of the design: from the bazaar north by a dog-leg past the tamarind tree to its mouth on the station road at the foot of the flyover. From there the lane the map data calls Gali Number 5 runs on to the hotels (shortcut 5). It joins the bazaar, the station road and the hotels, as the block sheet asks. No lane of the bake crosses DBG Road further west' }],
    added: [
      { id: 'ST-A1', name: 'Patri Wali Basti', pattern: 'kucha', widthM: 2.5, block: 'ST-06', pts: [[-1.34, 4.1], [-1.32, 4.105], [-1.305, 4.11]], court: [-1.306, 4.1, 0.016, 0.016], why: 'The basti of the design stands against the yard wall. The map data has roofs there and no lane. One 2.5 m lane into a court 16 m across with the hand pump: the court is the dead end, and the wall behind it is the one the children painted' },
      { id: 'ST-A2', name: 'The fight yard', pattern: 'kucha', widthM: 3, block: 'ST-04', pts: [[-1.3, 3.668], [-1.3, 3.69], [-1.296, 3.702]], court: [-1.31, 3.702, 0.022, 0.018], why: 'The yard behind the hotels of Sarai Road where the street fight rounds are held. A 3 m lane between two hotels into a yard 22 by 18 m: the yard is the dead end' },
    ],
    layers: [
      { id: 'ST-L1', name: 'Concourse foot bridge', kind: 'bridge', level: 1, heightM: 11.2, fromBake: 'way/34404746', design: '1.8 km over the platforms, 11 m up, measured in the bake', accessEnds: ['stairs at one end', 'stairs at the other end'], labelAt: [-0.83, 3.06], why: 'The way on foot from one forecourt to the other, over every platform, with stairs down to platforms 1 and 16 where trains stop' },
      { id: 'ST-L2', name: 'North foot bridge', kind: 'bridge', level: 1, heightM: 8.4, fromBake: 'way/80414535', accessEnds: ['stairs', 'stairs'], labelAt: [-0.98, 3.43], why: 'The second foot bridge over the platforms, north of the concourse' },
      { id: 'ST-L3', name: 'Metro and Airport Express hall', kind: 'under', level: -1, heightM: -8, fromUnderground: 'way/1165151902', labelAt: [-0.8, 3.2], access: [[-0.655, 3.39, 'New Delhi Metro gate, Ajmeri Gate side'], [-0.619, 3.279, 'Airport Express hall']], why: 'The hall under the Ajmeri Gate forecourt: a Metro gate for fast travel' },
    ],
    routes: [
      { id: 'foot-bazaar', name: 'On foot: Musafir Bazaar, Gali Imli Wali, Sarai Road', mode: 'foot', via: [[-1.402, 3.152], [-1.243, 3.319], [-1.147, 3.457], [-1.349, 3.654]], design: 'no length given (STAGE3 section 6)' },
      { id: 'm07-flyover', name: 'M07: slip away over the station flyover, the forecourt to DBG Road', mode: 'auto', via: [[-0.6, 3.42], [-0.62, 3.57], [-1.37, 3.5], [-1.5, 3.53]], design: '1.6 km by scooter' },
      { id: 'm51-out', name: 'M51: out by the station, Sarai Road down the station road to the Paharganj forecourt', mode: 'auto', via: [[-1.2, 3.67], [-1.12, 3.5], [-1.08, 3.21], [-1.0, 3.19]], design: '1.4 km by auto' },
      { id: 'm01-end', name: 'M01: the last stretch, Ajmeri Gate to the forecourt', mode: 'auto', via: [[-0.42, 3.57], [-0.6, 3.4]], design: 'the station is 250 m past the district line' },
      { id: 'bazaar', name: 'Musafir Bazaar end to end', mode: 'auto', via: [[-2.05, 3.07], [-1.09, 3.2]], design: 'no length given' },
    ],
    drawRoutes: ['m07-flyover'],
    zones: [
      { id: 'Z-YARD', type: 'rail_land', name: 'New Delhi station and the yards', poly: [[-1.1, 2.6], [-0.6, 2.6], [-0.57, 3.25], [-0.75, 3.25], [-0.75, 3.75], [-0.7, 4.0], [-0.67, 4.9], [-1.29, 4.9], [-1.25, 4.0], [-1.0, 3.75], [-1.0, 3.0], [-1.1, 3.0]] },
      { id: 'Z-PAH', type: 'old_city_lanes (backdrop)', name: 'Paharganj lanes', poly: [[-2.1, 2.95], [-1.75, 3.0], [-1.75, 3.25], [-1.5, 3.25], [-1.5, 3.75], [-1.43, 3.98], [-2.07, 3.67]] },
      { id: 'Z-NABI', type: 'old_city_lanes (backdrop)', name: 'Nabi Karim', poly: [[-1.5, 3.75], [-1.0, 3.75], [-1.25, 4.0], [-1.5, 4.0]] },
      { id: 'Z-NABI2', type: 'old_city_lanes (backdrop)', name: '', poly: [[-1.42, 4.25], [-1.27, 4.25], [-1.29, 4.9], [-1.41, 4.9]] },
      { id: 'Z-RLY', type: 'government quarters (railway colonies)', name: 'Railway colonies', poly: [[-1.75, 3.0], [-1.6, 2.62], [-1.1, 2.6], [-1.1, 3.0]] },
      { id: 'Z-MINTO', type: 'government quarters and presses', name: 'Minto Road quarters', poly: [[-0.6, 2.6], [-0.3, 2.72], [-0.25, 3.25], [-0.57, 3.25]] },
      { id: 'Z-WALL', type: 'old_city_bazaar, wholesale (backdrop)', name: 'The wall line behind GB Road', poly: [[-0.7, 4.0], [-0.5, 4.0], [-0.6, 4.85], [-0.67, 4.9]] },
    ],
    seams: [['Z-YARD', '*', 'the yard wall']],
    districtBelts: [
      { to: 'PD', at: [-0.42, 3.57], widthM: 150, what: 'Ajmeri Gate and GB Road: the old wall line. Wide road to bazaar street in one block' },
      { to: 'CP', at: [-1.07, 2.62], widthM: 150, what: 'Chelmsford Road: white colonnades give way to railway quarters and walls, then hotel signs. A climb of 11 m to Paharganj' },
      { to: 'CP', at: [-0.6, 2.68], widthM: 150, what: 'Minto Road at the rail underpass: quarters and presses, then the Outer Circle' },
      { to: 'RG', at: [-2.08, 2.98], widthM: 150, what: 'Panchkuian Road: furniture shops thin out toward the Ridge' },
    ],
    gates: [['Ajmeri Gate', -0.33, 3.55, 'city gate standing in the road'], ['Station entrance, Ajmeri Gate side', -0.63, 3.35, 'station gate'], ['Station entrance, Paharganj side', -1.0, 3.19, 'station gate'], ['Bazaar gate arch', -1.09, 3.2, 'the arch at the mouth of Musafir Bazaar'], ['Yard wall, Patri Wali Basti', -1.292, 4.108, 'the painted wall along the tracks']],
    places: [['The station clock', -0.64, 3.33, 'real'], ['Vimla Market', -0.4, 3.47, 'invented'], ['Chai stall with seats (hub)', -0.6, 3.43, 'invented'], ["Danny's room (hub)", -1.255, 3.275, 'invented'], ['The tamarind tree at the lane bend', -1.245, 3.32, 'invented'], ["Jaggi's room", -1.2, 3.675, 'invented'], ['Rooftop cafe (roof access)', -1.5, 3.14, 'invented'], ['Hotel lobby', -1.28, 3.18, 'invented'], ['The house on GB Road (M15)', -0.83, 4.12, 'invented'], ["The money men's office (M16)", -0.8, 4.22, 'invented'], ['The hand pump', -1.3, 4.108, 'invented']],
    closureKinds: { wide: 'a lane gate with a chain, a tout on a stool and a parked e-rickshaw', narrow: 'the lane narrows past a handcart and a water drum', leads: 'Paharganj, Nabi Karim and railway colony backdrop' },
    conflicts: [
      { what: 'M01: the last stretch to the forecourt', bake: 'from Ajmeri Gate the forecourt is reached only by a one-way loop: 1.08 km by Asaf Ali Road, JLN Marg and Bhavbhuti Marg', design: 'the station is 250 m past the district line', needs: 'a right turn into the forecourt at the Ajmeri Gate junction (a turn patch), or accept the loop. Step 3 measures the drive time' },
      { what: 'Chelmsford Road beside the tracks', bake: 'the stretch beside the station is named after a modern politician in the map data', design: 'the naming rule gives such a place a plain name: the game calls the whole road Chelmsford Road, as the district sheet does', needs: 'a name patch. No geometry' },
      { what: 'Gali Imli Wali', bake: 'no lane crosses DBG Road between the bazaar and the hotel street west of the station road', design: 'a back lane from the bazaar to the hotels (shortcut 5)', needs: 'nothing if the route is accepted as drawn: the lane ends on the station road at the foot of the flyover, and the lane the map data calls Gali Number 5 runs on to Sarai Road. Else an add patch for a foot passage under the flyover ramp' },
      { what: 'Concourse foot bridge', bake: '44 spans, 1,833 m in all: a net of foot bridges over the platforms, not one bridge', design: 'one foot bridge 1.8 km long over every platform', needs: 'nothing: the length agrees. The mission text should say "the foot bridges"' },
    ],
    interchanges: [{ name: 'Station flyover (baked, true scale)', at: [-1.0, 3.52], r: 0.45, what: '873 m, 9.5 m over the tracks. Both ends join at junctions' }],
    insets: [['Ajmeri Gate forecourt: clock, ranks, Metro gate', -0.55, 3.42, 0.21], ['Paharganj forecourt and the bazaar gate arch', -1.04, 3.16, 0.17], ['Station flyover, east end at Ajmeri Gate', -0.6, 3.57, 0.17], ['Station flyover, west end at DBG Road', -1.38, 3.52, 0.17],
      ['Musafir Bazaar and Gali Imli Wali', -1.29, 3.3, 0.2], ['Sarai Road and the fight yard', -1.3, 3.67, 0.17], ['GB Road', -0.8, 4.1, 0.22], ['Patri Wali Basti against the yard wall', -1.33, 4.12, 0.15]],
  },
  // ------------------------------------------------------------------------------------------------ 3. Connaught Place
  CP: {
    no: 3, name: 'Connaught Place', view: [-1.72, 0.86, 0.36, 2.8], px: 1250, font: 21, title: 'The circles, the radials, colonnades, subways and what is under the park',
    noSnap: ['CP-07'], // batch 2c: the stepwell block keeps its tile rectangle. Snapped to the lanes round it, its zone took an odd L shape (2B_NOTES.md section 7)
    names: [
      [/^Inner Circle$/, 'Inner Circle', 'real'], [/^Middle Circle$/, 'Middle Circle', 'real', 'service lane', null, 'open'], [/^Outer Circle$/, 'Outer Circle', 'real'], [/^Radial Road (\d)$/, 'Radial Road', 'real'],
      [/^Janpath$/, 'Janpath', 'real'], [/^Sansad Marg$/, 'Sansad Marg', 'real'], [/^Baba Kharak Singh Marg$/, 'Baba Kharak Singh Marg', 'real'], [/^Panchkuian Road$/, 'Panchkuian Road', 'real'], [/^Chelmsford Road$/, 'Chelmsford Road', 'real'], [/^State Entry Road$/, 'State Entry Road', 'real'],
      [/^Vivekanand Marg$/, 'Minto Road', 'real'], [/^Barakhamba Road$/, 'Barakhamba Road', 'real'], [/^Kasturba Gandhi Marg$/, 'KG Marg', 'real'], [/^Tolstoy Marg$/, 'Tolstoy Marg', 'real'], [/^Firoz Shah Road$/, 'Firoz Shah Road', 'real'],
      [/^Jai Singh Road$/, 'Jai Singh Road', 'real'], [/^Jantar Mantar Road$/, 'Jantar Mantar Road', 'real', 'colony road', 'CP-06', 'open'], [/^Hailey Road$/, 'Hailey Road', 'real', 'colony road', null, 'open'], [/^Hailey Lane$/, 'Hailey Lane', 'real', 'lane', null, 'open'],
      [/^Deen Dayal Upadhyay Road$/, 'DDU Marg', 'real'], [/^Shaheed Bhagat Singh Marg$/, 'Bhagat Singh Marg', 'real'], [/^Tansen Marg$/, 'Tansen Marg', 'real'], [/^Babar Road$/, 'Babar Road', 'real', 'colony road', null, 'open'], [/^Mandi House Chowk$/, 'Mandi House', 'real'],
      [/^Maharaja Ranjeet Singh Marg$/, 'Ranjit Singh flyover', 'real'], [/^Connaught Lane$/, 'Shanti Market', 'invented', 'bazaar lane', 'CP-03', 'open', [-0.66, 2.03, -0.37, 2.32]], [/^Bazar Lane$/, 'Mishti Market', 'invented', 'bazaar street', null, 'open'],
      [/^Copernicus Marg$/, 'Copernicus Marg', 'real'], [/^Bhagwan Das Road$/, 'Bhagwan Das Road', 'real'],
    ],
    layers: [
      { id: 'CP-L1', name: 'Inner Circle colonnade', kind: 'colonnade', level: 0, heightM: 0, ring: { c: CPC, r: 0.143 }, block: 'CP-01', design: '800 m under cover (STAGE3 section 6)', labelAt: [-0.955, 2.36], why: 'The covered walk in front of the white blocks, all the way round the Inner Circle. It breaks only at the mouths of the radials' },
      { id: 'CP-L2', name: 'Outer colonnade', kind: 'colonnade', level: 0, heightM: 0, ring: { c: CPC, r: 0.296 }, label: false, why: 'The covered walk of the outer blocks, facing the Outer Circle' },
      { id: 'CP-L3', name: 'Roof terrace route (M62)', kind: 'terrace', level: 2, heightM: 12, ring: { c: CPC, r: 0.19, a0: -27, a1: 52 }, block: 'CP-01', design: 'a roof terrace route on two blocks; the broadcast roof of M62', crossAs: 'a steel service gantry between the two blocks, with a cable tray: 11 m (invented, an add patch)', access: [[-0.786, 2.119, 'the tower stair on the Barakhamba corner (M62)'], [-0.838, 2.355, 'a shop stair on the north block']], labelAt: [-0.77, 2.26], why: 'The roofs of CP are one terrace at 12 m. The route runs over two blocks on the east side, from the round tower by the Barakhamba mouth to the north block' },
      { id: 'CP-L4', name: 'Patal Bazaar', invented: true, kind: 'under', level: -1, heightM: -5, fromUnderground: 'way/1393736849', block: 'CP-04', labelAt: [-1.0, 1.96], access: [[-1.02, 1.945, 'stair mouth in the lawn, Outer Circle side'], [-0.975, 1.985, 'stair mouth, Janpath side'], [-1.06, 2.0, 'stair mouth by the sunken dome']], design: 'two rings of stalls under the park (hub)', why: 'The underground market of the design: phones, electronics, bargains. The phone unlock of M12' },
      { id: 'CP-L5', name: 'Patal Bazaar car park, two levels', invented: true, kind: 'under', level: -2, heightM: -9, fromUnderground: 'way/1393736859', block: 'CP-04', labelAt: [-1.13, 2.09], access: [[-1.135, 2.03, 'car ramp']], why: 'The underground car park for chases and hiding (M55)' },
      { id: 'CP-L6', name: 'Connaught Place Metro hall (built)', kind: 'under', level: -2, heightM: -12, fromUnderground: 'way/1158884368', block: 'CP-01', label: false, why: 'The Metro hall under Central Park, two levels: one of the three stations built in full' },
      subway(-94, 'Subway at Janpath'), subway(-122, 'Subway at Sansad Marg'), subway(204, 'Subway at Baba Kharak Singh Marg'), subway(148, 'Subway at Panchkuian Road'), subway(104, 'Subway at Chelmsford Road'), subway(58, 'Subway at Minto Road'), subway(-29, 'Subway at Barakhamba Road'), subway(-64, 'Subway at KG Marg'),
    ],
    routes: [
      { id: 'inner-lap', name: 'Chase loop: one lap of the Inner Circle', mode: 'car', via: [[-0.83, 2.2], [-0.955, 2.08], [-1.08, 2.2], [-0.955, 2.33], [-0.832, 2.215]], design: '0.8 km a lap' },
      { id: 'outer-lap', name: 'Chase loop: one lap of the Outer Circle', mode: 'car', via: [[-0.635, 2.2], [-0.955, 1.885], [-1.275, 2.2], [-0.955, 2.525], [-0.64, 2.23]], design: '2.0 km a lap' },
      { id: 'm02-hailey', name: 'M02: Barakhamba Road, then the Hailey lanes to the stepwell', mode: 'auto', via: [[-0.68, 2.06], [-0.3, 1.79], [-0.43, 1.47]], design: '1 km by auto' },
      { id: 'sc4-hailey', name: 'Shortcut 4: the Hailey lanes between KG Marg and Barakhamba Road', mode: 'auto', via: [[-0.5, 1.34], [-0.3, 1.5], [-0.03, 1.62]], design: 'kept open on purpose' },
      { id: 'm12-patal', name: 'M12: police headquarters to Patal Bazaar', mode: 'car', via: [[-1.45, 1.56], [-1.0, 1.9]], design: '0.7 km by car' },
    ],
    drawRoutes: ['sc4-hailey'],
    zones: [
      { id: 'Z-N', type: 'commercial_midrise (backdrop): hotels, railway offices', name: 'North of the Outer Circle', poly: [[-1.5, 2.5], [-0.5, 2.5], [-0.3, 2.6], [-0.3, 2.72], [-1.1, 2.6], [-1.6, 2.62]] },
      { id: 'Z-E', type: 'commercial_midrise: office towers', name: 'Barakhamba towers', poly: [[-0.5, 1.75], [-0.5, 2.5], [-0.3, 2.6], [0.3, 1.9], [0.3, 1.5], [-0.25, 1.5], [-0.25, 1.75]] },
      { id: 'Z-S', type: 'institutional: hotels and institutes (the belt to Lutyens)', name: 'Hotels and institutes', poly: [[-1.25, 1.5], [-1.25, 1.02], [-1.0, 0.92], [-0.2, 1.0], [0.3, 1.35], [0.3, 1.5], [-0.25, 1.5], [-0.25, 1.25], [-0.5, 1.25], [-0.5, 1.5]] },
      { id: 'Z-W', type: 'institutional: cathedral, post office, hospital', name: 'West of the circle', poly: [[-1.66, 1.9], [-1.5, 1.75], [-1.5, 2.5], [-1.6, 2.62]] },
      { id: 'Z-SW', type: 'institutional_offices (backdrop)', name: '', poly: [[-1.66, 1.9], [-1.51, 1.34], [-1.5, 1.25], [-1.5, 1.75]] },
      { id: 'Z-MID', type: 'commercial_midrise (backdrop)', name: 'Offices behind the circle', poly: [[-0.75, 1.5], [-0.5, 1.5], [-0.5, 2.0], [-0.75, 2.0]] },
    ],
    seams: [],
    districtBelts: [
      { to: 'RL', at: [-0.98, 1.0], widthM: 250, what: 'Janpath across Tolstoy Marg: shops stop, hedges and gates start. The owner asked for this one to be smooth: 250 m of hotels and institutes' },
      { to: 'RL', at: [-0.45, 1.06], widthM: 250, what: 'KG Marg across Tolstoy Marg: the same 250 m belt' },
      { to: 'ST', at: [-1.07, 2.62], widthM: 150, what: 'Chelmsford Road toward the station' },
      { to: 'IT', at: [0.27, 1.42], widthM: 150, what: 'Barakhamba Road and Mandi House: towers, then theatres and trees. The ground drops 5 m to ITO' },
    ],
    gates: [['Agrasen ki Baoli gate', -0.43, 1.47, 'the steps going down'], ['Jantar Mantar gate', -1.33, 1.47, 'observatory gate'], ['Central Park gate', -0.955, 2.325, 'park gate'], ['Car park ramp of Patal Bazaar', -1.135, 2.03, 'ramp down, two levels']],
    places: [['Connaught Place (Metro): stair mouth on the Inner Circle', -0.955, 2.088, 'real'], ['Rajmahal Cinema', -1.2, 1.995, 'invented'], ['Hanuman temple lane: bangle sellers (quiet ground)', -1.33, 2.04, 'real'], ['Pahadi Market: pavement stalls', -0.985, 1.74, 'invented'], ["Rafiq's auto stand: the neem tree (hub)", -0.99, 1.6, 'invented'], ['The round tower (M62)', -0.69, 2.07, 'invented'], ['Police headquarters', -1.46, 1.565, 'real'], ['Protest site: banners on the railings', -1.33, 1.38, 'real'], ['A bar (hub)', -1.07, 2.31, 'invented'], ['Minto Bridge underpass (floods)', -0.545, 2.43, 'real']],
    closureKinds: { wide: 'a boom and a guard hut at the service lane mouth', narrow: 'a row of chained bollards', leads: 'office, hotel and compound backdrop' },
    conflicts: [
      { what: 'Eight foot subways under the Outer Circle', bake: 'the bake has no foot subway as a way you can walk', design: 'eight, one at each radial mouth (drawn as design lines 67 m long)', needs: 'eight add patches: two stair mouths and a passage each. Until then the Outer Circle is crossed at the radial mouths' },
      { what: 'Patal Bazaar and its car park', bake: 'two underground footprints (market, car park) with no stair or ramp', design: 'three stair mouths in the lawn and one car ramp, two rings of stalls, a car park on two levels', needs: 'add patches for the stairs and the ramp; the stalls are an interior' },
      { what: 'Colonnade walks', bake: 'the colonnades are part of the building footprints, not ways', design: 'two rings under cover: 899 m round the Inner Circle (788 m under cover: the design says 800 m) and 1,859 m facing the Outer Circle', needs: 'a walkable strip 4 m deep along the block fronts when the blocks are built. No road change' },
      { what: 'M02: Barakhamba Road and the Hailey lanes', bake: '1.34 km from the Barakhamba mouth to the stepwell: the one-way roads force a turn at KG Marg', design: '1 km by auto', needs: 'nothing. Step 3 measures the drive time' },
    ],
    interchanges: [{ name: 'Minto Bridge rail underpass (baked)', at: [-0.545, 2.431], r: 0.25, what: '430 m, 7.6 m down: the flood of the monsoon state' }, { name: 'Ranjit Singh flyover (baked)', at: [-0.1, 2.2], r: 0.45, what: 'lifts Barakhamba Road traffic over the rail line, +8.9 m' }],
    insets: [['The circles: Inner, Middle, Outer and eight radials', -0.955, 2.205, 0.37], ['Patal Bazaar and the Janpath mouth', -1.04, 1.98, 0.2], ['Barakhamba mouth, the round tower, Shanti Market', -0.63, 2.14, 0.2], ['The cinema corner and the temple lane', -1.27, 2.02, 0.18],
      ['Minto Bridge underpass', -0.56, 2.45, 0.2], ['Jantar Mantar and the protest road', -1.38, 1.5, 0.22], ['The Hailey lanes and the stepwell', -0.33, 1.5, 0.22], ['The Janpath stand and Tolstoy Marg', -0.98, 1.64, 0.2], ['Mandi House and Mishti Market', 0.2, 1.62, 0.3], ['Panchkuian and Chelmsford mouths', -1.14, 2.45, 0.2]],
  },
  // ------------------------------------------------------------------------------------------------ 4. ITO and the riverfront
  IT: {
    no: 4, name: 'ITO and the riverfront', view: [-0.38, -1.0, 2.6, 3.56], px: 820, font: 20, title: 'The crossing, the flyovers, the tunnel, press row, the ruins and the river',
    names: [
      [/^Bahadur Shah Zafar Marg$/, 'Bahadur Shah Zafar Marg', 'real'], [/^Deen Dayal Upadhyay Road$/, 'DDU Marg', 'real'], [/^Mahatma Gandhi Marg$|^Ring Road$/, 'Ring Road', 'real'], [/^Jawaharlal Nehru Marg$/, 'JLN Marg', 'real'], [/^Tilak Marg$|^Tilak Road$/, 'Tilak Marg', 'real'],
      [/^Bhairon Marg$/, 'Bhairon Marg', 'real'], [/^Sikandra Road$/, 'Sikandra Road', 'real'], [/^Bhagwan Das Road$/, 'Bhagwan Das Road', 'real'], [/^Indraprastha Marg$|^Inderprastha Marg$|^Indra Prasth Marg$/, 'IP Marg', 'real'], [/^Vikas Marg$/, 'Vikas Marg', 'real'],
      [/^Sachivalaya Road Flyover/, 'IP flyover', 'real'], [/^Sachivalaya Road$/, 'Sachivalaya Road', 'real'], [/^ITO Flyover/, 'ITO flyover', 'real'], [/^Pragati Maidan Tunnel$|^Underpass$/, 'Pragati Maidan tunnel', 'real'], [/^Sher Shah Road$/, 'Sher Shah Road', 'real'],
      [/^Purana Quila Road$/, 'Purana Qila Road', 'real'], [/^Satyagraha Marg$/, 'Satyagraha Marg', 'real'], [/^Velodrome Road$/, 'Velodrome Road', 'real'], [/^Maharaja Ranjeet Singh Marg$|^Shivaji Flyover$/, 'Ranjit Singh flyover', 'real'],
      [/^Kotla Road$/, 'Kotla Road', 'real', 'colony road', null, 'open'], [/^Ansari Road$/, 'Ansari Road', 'real'], [/^Chaman Lal Marg$/, 'Chaman Lal Marg', 'real'], [/^Mathura Road$/, 'Mathura Road', 'real'], [/^Mir Dard Marg$/, 'Mir Dard Marg', 'real'], [/^Jahangir Road$/, 'Jahangir Road', 'real'],
    ],
    boxPatterns: [[[1.2, 2.5, 1.5, 2.75], /^service$/, 'forecourt road', 'open']], // the stadium approach from Bahadur Shah Zafar Marg
    footOnly: { 'IT-05': 'a memorial: quiet ground, on foot inside. Vehicles stop at its two gates, on the Ring Road and on Satyagraha Marg, both at the edge of the block' },
    layers: [
      { id: 'IT-L1', name: 'The skywalk', kind: 'bridge', level: 1, heightM: 7.7, fromBake: 'way/854903774', accessEnds: ['stairs and lift', 'stairs and lift'], design: 'the skywalk of the block anchor', why: 'The foot bridge over the crossing by the courts: the way across for the office crowd' },
      { id: 'IT-L2', name: 'Metro foot bridge', kind: 'bridge', level: 1, heightM: 7.1, fromBake: 'way/1448561131', label: false, accessEnds: ['stairs', 'stairs'], why: 'The foot bridge at the Supreme Court Metro gate' },
      { id: 'IT-L3', name: 'Nallah track to the river', kind: 'track', level: 0, heightM: -2, fromWater: [[1.196, 1.517], [1.825, 0.902], [1.876, 0.891]], labelAt: [1.5, 1.2], access: [[1.196, 1.517, 'steps down from the road by the crossing'], [1.825, 0.902, 'the culvert under the Ring Road: a two-wheeler fits'], [2.44, 0.846, 'the river bank']], design: 'the nallah route to the river (batch 2b brief)', why: 'The ITO nallah runs from the crossing to the river. A dry-season track on its bank, a culvert under the Ring Road, then open ground to the water. On foot and by two-wheeler. Under water in the monsoon state' },
      { id: 'IT-L4', name: 'Riverbank track and ghat steps', kind: 'track', level: 0, heightM: -3, pts: [[2.19, 3.15], [2.24, 2.7], [2.3, 2.25], [2.3, 1.82], [2.22, 1.72], [2.2, 1.25], [2.3, 0.88]], labelAt: [2.06, 2.92], access: [[2.19, 3.15, 'ghat steps behind Raj Ghat'], [2.3, 2.25, 'ghat steps below the power station ground'], [2.22, 1.72, 'under the Vikas Marg bridge']], design: 'the river bank at Raj Ghat (STAGE2 section 4, water)', why: 'A design line 20 m back from the bank, from the lawns behind Raj Ghat to the bridge and on to the nallah mouth. On foot. The bake fits it to the bank' },
    ],
    routes: [
      { id: 'press-row', name: 'Press row: Delhi Gate to the ITO crossing', mode: 'car', via: [[1.1, 2.98], [1.16, 1.68]], design: 'no length given' },
      { id: 'm45-home', name: 'M45: the thana to the Babu Colony gate', mode: 'car', via: [[1.36, 1.67], [1.11, 2.12]], design: '1.1 km by car' },
      { id: 'm53-jam', name: 'M53: Raj Ghat to the ITO crossing', mode: 'auto', via: [[1.76, 3.02], [1.16, 1.68]], design: '2 km by auto' },
      { id: 'sc3-tunnel', name: 'Shortcut 3: the tunnel, Ring Road to Purana Qila Road', mode: 'car', via: [[1.893, 0.285], [0.833, 0.315]], design: 'the tunnel against the ITO crossing' },
      { id: 'sc3-crossing', name: 'Shortcut 3, the other way: by the ITO crossing and Tilak Marg', mode: 'car', via: [[1.893, 0.285], [1.71, 1.68], [1.16, 1.66], [0.833, 0.315]], design: 'the tunnel against the ITO crossing' },
      { id: 'm03-foot', name: 'M03 on foot: the barricade to the Kotla ruins', mode: 'foot', via: [[1.17, 1.7], [1.45, 2.42]], design: 'the foot chase ends in the ruins' },
    ],
    drawRoutes: ['sc3-tunnel'],
    zones: [
      { id: 'Z-EXPO', type: 'institutional (backdrop): exhibition grounds', name: 'The exhibition grounds', poly: [[1.05, 0.0], [1.9, -0.05], [2.09, 0.23], [1.75, 0.95], [1.05, 0.95]] },
      { id: 'Z-FORT', type: 'heritage_fort_precinct', name: 'Purana Qila and the zoo', poly: [[1.25, -0.95], [1.9, -0.95], [1.9, -0.05], [1.25, -0.02]] },
      { id: 'Z-COURT', type: 'institutional_offices: courts', name: 'The courts and Tilak Marg', poly: [[0.5, -0.25], [1.0, -0.25], [1.05, 0.95], [1.0, 1.35], [0.5, 0.9]] },
      { id: 'Z-MANDI', type: 'government quarters, theatres, colleges', name: 'Babu Colony, theatres and colleges', poly: [[0.3, 1.35], [1.0, 1.35], [1.0, 2.75], [1.0, 3.0], [0.3, 3.05], [-0.25, 3.3], [-0.3, 2.72], [-0.3, 2.6], [0.3, 1.9]] },
      { id: 'Z-IP', type: 'institutional_offices (backdrop)', name: 'IP Estate offices', poly: [[1.5, 1.5], [1.72, 1.5], [1.72, 2.25], [1.5, 2.25]] },
      { id: 'Z-STAD', type: 'institutional (backdrop): stadiums', name: 'Kotla Stadium and the Ring Road front', poly: [[1.25, 2.5], [1.75, 2.5], [1.75, 3.0], [1.25, 3.0]] },
      { id: 'Z-RIVER', type: 'riverside: bund, memorial lawns, power station ground', name: 'The riverfront', poly: [[1.72, 0.4], [2.09, 0.23], [2.35, 1.07], [2.3, 2.5], [2.15, 3.5], [1.62, 3.5], [1.75, 3.25], [2.0, 3.25], [2.0, 3.0], [1.75, 3.0], [1.72, 2.25]] },
    ],
    seams: [['Z-RIVER', '*', 'the Ring Road bund'], ['Z-FORT', '*', 'the fort wall and the lake']],
    districtBelts: [
      { to: 'PD', at: [1.1, 3.0], widthM: 150, what: 'Delhi Gate stands in the road. Old fronts end, press buildings start' },
      { to: 'CP', at: [0.3, 1.42], widthM: 150, what: 'Mandi House: towers, then theatres and trees, then courts and offices' },
      { to: 'RL', at: [0.75, 0.45], widthM: 150, what: 'Tilak Marg past the Supreme Court: offices to princely houses round the hexagon' },
      { to: 'JP', at: [2.32, 1.69], widthM: 0, what: 'The Vikas Marg bridge: 600 m of open river. The river is the seam' },
    ],
    gates: [['Khooni Darwaza', 1.15, 2.55, 'a dark gate in the median'], ['Kotla ruins gate', 1.42, 2.42, 'ruins gate'], ['Raj Ghat gate', 1.82, 3.04, 'memorial gate: quiet ground inside'], ['Lake gate on Mathura Road', 1.062, -0.39, 'the way in to the lake under the fort gate'], ['Zoo service gate', 1.055, -0.48, 'service gate on Mathura Road'], ['High Court gate', 0.63, -0.3, 'set IT-S1'], ['Babu Colony gate', 1.1, 2.12, 'colony gate with a guard']],
    places: [['Thana Indraprastha (hub)', 1.34, 1.67, 'invented'], ["Bittu's morning stand at the Metro gate", 1.14, 1.71, 'invented'], ['NewsTez studio (M29)', 1.13, 2.3, 'invented'], ['Chai stall of M09', 1.12, 2.45, 'invented'], ['The newspaper lot', 1.17, 2.2, 'invented'], ['Kotla Stadium', 1.34, 2.62, 'invented'], ['Babu Colony', 1.02, 2.1, 'invented'], ['The black platform and its flame', 1.9, 3.1, 'real'], ['The court dome', 0.63, -0.36, 'real']],
    closureKinds: { wide: 'a compound gate with a guard hut and a boom', narrow: 'a locked service gate', leads: 'office, court and government quarters backdrop' },
    conflicts: [
      { what: 'Nallah track to the river', bake: 'a drain line 1.54 km long with a culvert under the Ring Road, and no path on its bank', design: 'a dry-season track on foot and by two-wheeler from the crossing to the river', needs: 'an add patch: a 2 m track on the bank and a culvert a two-wheeler fits through' },
      { what: 'Riverbank track and ghat steps', bake: 'nothing along the bank', design: 'a foot track 2.3 km long with three sets of steps', needs: 'an add patch, fitted to the bank when the river edge is built. The line here is a design line' },
      { what: 'Raj Ghat (IT-05)', bake: 'paths on foot only inside the block', design: 'two ways in for a vehicle', needs: 'nothing: a memorial is quiet ground. The rule is met at its edge by the gates on the Ring Road and on Satyagraha Marg. Listed as the one exception' },
      { what: 'The tunnel against the crossing (shortcut 3)', bake: '1.18 km through the tunnel against 5.5 km round by the ITO crossing, because of the one-way decks', design: 'a shortcut', needs: 'nothing. It is a strong shortcut: the tunnel closes in the monsoon state' },
      { what: 'M45: the thana to the Babu Colony gate', bake: '1.42 km', design: '1.1 km', needs: 'nothing. Step 3 measures the drive time' },
    ],
    interchanges: [{ name: 'ITO flyover on the Ring Road (baked)', at: [1.71, 1.68], r: 0.45, what: 'decks at +7.5 m over IP Marg and the bridge approach' }, { name: 'IP flyover (baked)', at: [1.72, 2.44], r: 0.5, what: 'the Ring Road deck and its ramps toward the river road' }, { name: 'Pragati Maidan tunnel (baked)', at: [1.2, 0.5], r: 0.8, what: '1.3 km at -7.8 m with five underpasses. It closes in the monsoon state' }, { name: 'Ranjit Singh flyover (baked)', at: [-0.05, 2.25], r: 0.45, what: 'Barakhamba Road traffic over the rail line' }],
    insets: [['The ITO crossing: skywalk, Metro gate, thana', 1.18, 1.66, 0.26], ['Ring Road: the ITO flyover and the Vikas Marg bridge approach', 1.88, 1.72, 0.42], ['The IP flyover and the Raj Ghat junction', 1.78, 2.6, 0.42], ['The tunnel mouths at the Ring Road and Bhairon Marg', 1.85, 0.2, 0.36],
      ['The tunnel under Mathura Road and Purana Qila Road', 1.0, 0.5, 0.36], ['Press row and Khooni Darwaza', 1.14, 2.5, 0.26], ['The Kotla ruins and the stadium', 1.45, 2.5, 0.28], ['Raj Ghat', 1.88, 3.1, 0.26], ['W-point: Tilak Marg, Sikandra Road, Bhagwan Das Road', 1.06, 1.36, 0.2], ['The lake gate and the zoo service gate', 1.15, -0.45, 0.3], ['The High Court set', 0.62, -0.34, 0.2], ['Delhi Gate: the join to Purani Dilli', 1.1, 3.0, 0.2]],
  },
  // ------------------------------------------------------------------------------------------------ 6. Kashmere Gate
  KG: {
    no: 6, name: 'Kashmere Gate', view: [-1.5, 5.06, 1.72, 6.82], px: 1000, font: 20, frame: true, title: 'The north door: the bus terminal, the gate, the yard, the ghat and the closed bridge',
    names: [
      [/^Shyama Prasad Mukherji Marg$/, 'SPM Marg', 'real'], [/^Ring Road$|^Mahatma Gandhi Marg$|^Mahatma Gandhi Road$/, 'Ring Road', 'real'], [/^Hanuman Mandir Flyover$/, 'Hanuman Mandir flyover', 'real'], [/^Lothiyan Road$|^Lothian Road$/, 'Lothian Road', 'real'],
      [/^Kela Ghat Marg$/, 'Kela Ghat Marg', 'real'], [/^Mori Gate Road$/, 'Mori Gate Road', 'real'], [/^Grand Trunk Road$/, 'GT Road', 'real'], [/^Naya Bazar Road$/, 'Naya Bazar Road', 'real'], [/^Shraddhanand Road$/, 'GB Road', 'real'], [/^Church Mission Road$/, 'Church Mission Road', 'real'],
      [/^Gokhale Road$/, 'Purza Bazaar', 'invented', 'bazaar street', 'KG-02', 'open', [-0.32, 5.85, 0.3, 6.05]], [/^Nityanand Marg$/, 'Nityanand Marg', 'real'], [/^Bhiku Ram Jain Marg$/, 'Boulevard Road', 'real'], [/^Circular Road$/, 'Circular Road', 'real'], [/^Yamuna Marg$/, 'Yamuna Marg', 'real'], [/^Ram Lal Chandhok Marg$|^ram lal Chandhok Marg$/, 'Chandhok Marg', 'real'],
    ],
    extend: [[-0.2, 6.45, 1.0, 6.74]], // up to the map edge: the naka and the approach deck of the closed bridge lie past the district outline
    edge: [
      { name: 'ISBT stack and the GT Road naka', what: 'works at an interchange', present: [[0.5, 6.72], [0.1, 6.7], [-0.35, 6.62]], labelAt: [0.45, 6.72], realLine: 'the ramp noses of the flyover stack and the naka across the Ring Road (ways 70202614 and 395885044 of the map data)', farthestTodayM: 3, fitted: true, note: 'At the naka the edge is 3 m from the ramp nose. East of it the edge runs on to the river bank, west of it along Sham Nath Marg (2 m). No change needed', backdrop: 'The highway running on north with moving light sprites; the roofs and water tanks of Civil Lines to the west; the river and the Metro depot sheds to the east' },
      { name: 'Civil Lines walls and the rail cutting', what: 'walls and a rail cutting', present: [[-0.35, 6.62], [-0.95, 6.45], [-1.45, 6.05], [-1.85, 5.55]], labelAt: [-1.2, 6.3], realLine: 'NOT FOUND in the map data. The line cuts through house plots 350 to 1,100 m from the nearest track. Only its last 200 m touch the railway (40 m)', farthestTodayM: 1100, fitted: false, note: 'The map data holds no compound walls, so a wall line cannot be fitted to 15 m. The only real straight line here is the railway from Old Delhi station to Subzi Mandi, 400 to 900 m inside the present edge. Owner decision 2 of 2B_NOTES.md', backdrop: 'Roofs, water tanks and trees over the compound walls; the ridge trees behind' },
    ],
    boxPatterns: [[[-0.45, 5.24, -0.02, 5.31], /^service$/, 'forecourt road', 'open']], // the forecourt road of Old Delhi station
    idNames: [[/^f39588504[34]\./, 'ISBT bridge', 'real', 'closed deck', null, 'closed'], [/^w1070593583\./, 'Yard lane', 'real', 'yard lane', 'KG-S1', 'set']],
    handDecks: [{ name: 'ISBT bridge to Shastri Park: closed for repair, runs on to the map edge', pts: [[0.91, 6.614], [1.25, 6.641], [1.6, 6.663]], labelAt: [1.22, 6.64] }],
    endsAt: [[[1.571, 5.485], 'the lower deck of the Loha Pul runs on east over the river into Jamna paar', 0.05], [[0.91, 6.61], 'the closed bridge runs on over the river as one hand-drawn span to the map edge (main_network.json H009)', 0.06], [[0.4, 6.4], 'the mouth of the closed bridge', 0.05]],
    added: [
      { id: 'KG-A1', name: 'Kashti Ghat', pattern: 'ghat road', widthM: 4, block: 'KG-03', pts: [[1.092, 5.535], [1.085, 5.552], [1.08, 5.566]], court: [1.058, 5.566, 0.044, 0.018], why: 'The ghat of the design: a 4 m road from the lane under the Ring Road down to the water, ending on a stone platform 44 by 18 m with the row of painted boats. The platform is the dead end. The cremation ghat beside it is quiet ground and has no road of ours' },
    ],
    layers: [
      { id: 'KG-L1', name: 'Red Line viaduct: skyline only, no station', kind: 'skyline', level: 2, heightM: 12, fromMetro: 'Red Line', labelAt: [-0.75, 5.93], why: 'The viaduct crosses the district 12 m up. It is seen, not ridden (decision 5 of step 1)' },
      { id: 'KG-L2', name: 'Station foot bridge', kind: 'bridge', level: 1, heightM: 9.3, fromBake: 'way/1287299130', label: false, accessEnds: ['platform 1', 'platforms 2 and 3'], why: 'Old Delhi station: platform 1 and the foot bridge to platforms 2 and 3' },
      { id: 'KG-L3', name: 'Station foot bridge, west', kind: 'bridge', level: 1, heightM: 8.8, fromBake: 'way/1287299124', label: false, accessEnds: ['platform 1', 'the far platforms'], why: 'The second foot bridge of the old station' },
    ],
    routes: [
      { id: 'm18-ghat', name: 'M18: escape by the ghat road, the bus terminal to Kashti Ghat', mode: 'auto', via: [[0.05, 6.08], [1.092, 5.535]], design: '1.5 km by scooter' },
      { id: 'station-gate', name: 'Old Delhi station to Kashmere Gate by Lothian Road', mode: 'auto', via: [[-0.15, 5.29], [0.42, 5.52], [-0.02, 5.9]], design: 'no length given' },
      { id: 'm10-phatak', name: 'M10: the last stretch of the chase, SPM Marg to the Yard Phatak', mode: 'foot', via: [[0.86, 5.3], [0.95, 5.327]], design: 'the chase ends at the Yard Phatak with the gate down' },
    ],
    drawRoutes: ['m18-ghat'],
    zones: [
      { id: 'Z-STN', type: 'rail_land', name: 'Old Delhi station and its yard', poly: [[-0.82, 5.25], [-0.25, 5.25], [-0.25, 5.5], [0, 5.5], [0, 5.25], [0.62, 5.25], [0.75, 5.5], [0.0, 5.55], [-0.82, 5.53]] },
      { id: 'Z-MORI', type: 'old_city_bazaar, wholesale and lodges (backdrop)', name: 'Mori Gate', poly: [[-1.3, 5.22], [-0.82, 5.25], [-0.82, 5.53], [-0.6, 5.6], [-1.3, 5.9]] },
      { id: 'Z-CIVIL', type: 'institutional: college and church compounds (backdrop)', name: 'College and church compounds', poly: [[-0.6, 5.6], [-0.25, 5.57], [-0.25, 6.25], [-0.6, 6.6], [-1.3, 5.9]] },
      { id: 'Z-QUD', type: 'park: gardens and the flyover stack', name: 'Qudsia Bagh and the stack', poly: [[-0.25, 6.25], [0.25, 6.25], [0.5, 6.54], [-0.6, 6.6]] },
      { id: 'Z-LOTH', type: 'commercial_midrise, colonial fronts', name: 'Lothian Road fronts', poly: [[0.0, 5.55], [0.75, 5.5], [0.75, 5.75], [0.25, 5.75], [0.25, 5.57]] },
      { id: 'Z-RIV', type: 'riverside: the bund, the ghats (quiet ground at the cremation ghat)', name: 'The river side', poly: [[0.25, 5.75], [0.75, 5.75], [1.25, 5.75], [1.6, 5.6], [1.25, 6.5], [0.5, 6.54], [0.25, 6.25]] },
    ],
    seams: [['Z-STN', '*', 'the station wall'], ['Z-RIV', '*', 'the Ring Road bund'], ['KG-S1', '*', 'the yard wall']],
    districtBelts: [
      { to: 'PD', at: [0.5, 5.27], widthM: 150, what: 'Lothian Road under the rail bridges: bazaar to colonial church and college fronts, then the bus terminal' },
      { to: 'JP', at: [1.52, 5.46], widthM: 0, what: 'The Loha Pul: rail yard to iron trusses to the east bank bund. The river is the seam' },
    ],
    gates: [['Kashmere Gate: the double-arched gate', -0.05, 5.93, 'city gate with cannon scars'], ['Old Delhi station front', -0.18, 5.3, 'the red towers'], ['Bus terminal entrance', 0.03, 6.1, 'terminal hall (hub)'], ['GT Road naka (exit X4)', 0.12, 6.64, 'a manned border: the player is turned back'], ['ISBT bridge mouth: closed for repair', 0.41, 6.39, 'works barricade at the junction'], ['Yard Phatak', 0.95, 5.327, 'level crossing on the yard lane'], ['Rani Jhansi flyover ramp: closed at its junction', -1.395, 5.533, 'yard wall, ramp closed']],
    places: [['Purana Yard: water tower and signal gantry', 1.0, 5.33, 'invented'], ['Yard Phatak: the level crossing on the yard lane', 0.93, 5.33, 'invented'], ['Bus bays under the flyover (M17, M18)', 0.1, 6.17, 'real'], ["Boatman's shed", 1.07, 5.556, 'invented'], ['Kashmere Gate Metro gate', -0.08, 6.0, 'real'], ['Booking hall, platform 1', -0.16, 5.33, 'real'], ['Parts shopfronts', -0.2, 5.955, 'invented']],
    closureKinds: { wide: 'a compound gate with a guard, or a lodge lane shut by a parked tempo', narrow: 'the lane narrows past a handcart and a water drum', leads: 'Civil Lines, Mori Gate and college compound backdrop', set: 'the yard wall and the Yard Phatak (opens in M49)' },
    conflicts: [
      { what: 'ISBT bridge to Shastri Park', bake: 'outside the pilot. In the map data: two unnamed approach decks and a river span with no bridge tag', design: 'one closed deck, shut at its mouth, drawn whole to the map edge (main_network.json: R0665, R0666 and the hand-drawn span H009)', needs: 'a works barricade at the mouth; the deck is scenery' },
      { what: 'Yard Phatak', bake: 'the yard lane (one service way, 148 m) crosses no track in the bake: the level crossing is not marked', design: 'a level crossing with a gate on the yard lane (M10, M49)', needs: 'a crossing patch on the yard lane where it meets the siding' },
      { what: 'Streets north of the pilot outline', bake: '33.4 km of streets are outside the bake', design: 'taken from the frame map data at true scale; they meet the baked graph at 20 nodes, the worst 15 m off', needs: 'the bake must take this strip in when the district is built. Widths are class defaults' },
      { what: 'M18: the bus terminal to Kashti Ghat', bake: '1.75 km by Lothian Road, Kela Ghat Marg and the lane under the Ring Road', design: '1.5 km by scooter', needs: 'nothing. Step 3 measures the drive time' },
    ],
    interchanges: [{ name: 'ISBT flyover stack (true scale, main_network.json)', at: [0.3, 6.25], r: 0.5, what: 'the flyover at +7.2 m, its loop L4 where the Ring Road turns back, and the mouth of the closed bridge' }, { name: 'Hanuman Mandir flyover (baked)', at: [0.97, 5.42], r: 0.3, what: 'the Ring Road deck over the SPM Marg junction' }, { name: 'Mori Gate junction (true scale, main_network.json)', at: [-0.795, 6.037], r: 0.2, what: 'a flat junction with slips' }],
    insets: [['The ISBT stack, the bus terminal and the bridge mouth', 0.2, 6.3, 0.4], ['The GT Road naka: exit X4', 0.1, 6.58, 0.2], ['Kashmere Gate and Purza Bazaar', -0.08, 5.92, 0.2], ['Old Delhi station forecourt', -0.15, 5.3, 0.2], ['Lothian Road under the rail bridges', 0.42, 5.5, 0.2],
      ['Kashti Ghat and the Hanuman Mandir flyover', 1.0, 5.5, 0.3], ['Purana Yard and the Yard Phatak', 0.98, 5.35, 0.24], ['Mori Gate junction', -0.8, 6.0, 0.22], ['The Rani Jhansi ramp arm, closed', -1.33, 5.5, 0.2], ['The Loha Pul approach', 1.4, 5.3, 0.3]],
  },
};

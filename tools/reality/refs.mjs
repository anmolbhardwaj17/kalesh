// Reference photos for the reality match (P2-069): free, dated photos of the real thing from Wikimedia Commons.
//   node harness/bin/reality.mjs refs-find <id ...>      search, download candidates and write a numbered contact sheet
//                                                       per object: harness/reports/reality/refs/<id>_candidates.jpg
//   node harness/bin/reality.mjs refs-pick <id> 2,5,7    keep those candidates: copies to harness/design/reference/reality/
//                                                       <id>/ (about 760 px JPEG) and records source URL, date, author and
//                                                       licence in harness/data/reality_refs.json (merged into the catalog)
// Dates come from the photo's EXIF DateTimeOriginal (else the upload date, marked basis upload). Photos before
// MIN_YEAR are left out (OWNER_EYE: old photos are never used for surfaces, signs or colours).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

export const MIN_YEAR = 2014;
const UA = 'kalesh-reference-research/1.0 (game reference board)';
const FREE = /^(CC BY|CC0|CC-BY|Public domain|PD|CC BY-SA|Attribution|GODL)/i;

/** Commons search words per catalog id (the real thing, in Delhi or the closest Indian city). */
export const QUERIES = {
  // P2-162: the crowd stand-ins and the street animals (people as they dress on a Delhi street today)
  crowd_man_a: { cats: ['People of Delhi', 'Chandni Chowk'], q: ['Chandni Chowk street people 2023', 'Delhi market crowd men 2022'], must: 'delhi|chandni|chowk' },
  crowd_woman_a: { cats: ['Women of Delhi', 'Chandni Chowk'], q: ['Delhi market women shopping 2023', 'Chandni Chowk women street'], must: 'delhi|chandni|chowk' },
  // P2-336: dented and scraped cars (the damage's look: bent metal with creases, chipped paint, scrape streaks)
  car_dents: { cats: ['Car accidents in India', 'Damaged automobiles', 'Automobile damage'], q: ['dented car bumper', 'car crash front damage India', 'car door scrape scratch', 'damaged car Delhi'], must: 'car|accident|crash|dent|damage|collision|wreck' },
  animal_pigeon: { cats: ['Columba livia in Delhi', 'Columba livia in India'], q: ['pigeons Delhi'], must: 'pigeon|columba' },
  animal_street_dog: { cats: ['Stray dogs in Delhi', 'Indian pariah dog'], q: ['street dog Delhi sleeping'], must: 'dog' },
  plot_bins: { cats: ['Waste containers in India'], q: ['dustbin Delhi street', 'garbage bin India street'], must: 'bin|waste|garbage|dust|trash|litter' },
  plot_booth: { cats: ['Kiosks in India'], q: ['parking booth India', 'parking attendant booth', 'toll booth India'], must: 'booth|kiosk|cabin|parking|toll' },
  plot_guard_hut: { cats: ['Sentry boxes'], q: ['security cabin India', 'guard post India gate'], must: 'india|delhi|mumbai|kolkata|bangalore|bengaluru|chennai|hyderabad|indian' },
  plot_barricade: { cats: ['Delhi Police'], q: ['police barricade Delhi', 'barricade Delhi road'], must: 'barricade|barrier' },
  plot_bench: { cats: ['Benches in India', 'Kartavya Path'], q: [] },
  plot_lamp_lantern: { cats: ['Kartavya Path', 'Lamp posts in India'], q: [] },
  plot_generator: { cats: [], q: ['diesel generator India', 'generator set India', 'DG set'], must: 'generator|genset|dg set' },
  plot_gate: { cats: ['Gates in Delhi'], q: [] },
  plot_stand_sign: { cats: ['Signs in Delhi'], q: [] },
  plot_fuel_kiosk: { cats: ['Petrol stations in India'], q: [] },
  parked_hatch: { cats: ['Car parks in India'], q: ['parked cars Delhi street', 'Maruti Swift India'], must: 'car|park|maruti|swift|hatch' },
  parked_scooter: { cats: ['Motor scooters in India'], q: [] },
  parked_auto: { cats: ['Bajaj RE'], q: ['auto rickshaw Delhi'], must: 'auto|rickshaw|bajaj' },
  parked_taxi: { cats: [], q: ['Delhi taxi', 'taxi New Delhi', 'Mumbai taxi Premier Padmini'], must: 'taxi|cab' },
  parked_erick: { cats: ['Electric rickshaws in India'], q: [] },
  wall_compound: { cats: ['Boundary walls in India', 'Walls in India'], q: [] },
  wall_railing: { cats: ['Railings in India', 'Fences in Delhi'], q: [] },
  wall_chain: { cats: ['Kartavya Path'], q: ['chain bollards India Gate', 'bollards chain Delhi'], must: '' },
  veg_tree_neem: { cats: ['Azadirachta indica in Delhi', 'Azadirachta indica in India'], q: [] },
  veg_tree_arjun: { cats: ['Terminalia arjuna in Delhi', 'Terminalia arjuna in India'], q: ['Terminalia arjuna Delhi'] },
  veg_bush_bougainvillea: { cats: ['Bougainvillea in India'], q: [] },
  veg_bush_hedge: { cats: ['Hedges in India', 'Kartavya Path'], q: [] },
  lamp_street_pole: { cats: ['Street lights in Delhi', 'Street lights in India'], q: [] },
  kit_shop: { cats: ['Chandni Chowk', 'Shops in Delhi'], q: [] },
  kit_door: { cats: ['Doors in Delhi', 'Old Delhi'], q: [], must: 'door|gate|haveli|entrance' },
  kit_shutpaint: { cats: ['Roller shutters in India', 'Roller shutters'], q: [], must: 'india|delhi|mumbai|kolkata|indian|shop' },
  kit_awning: { cats: ['Janpath', 'Markets in Delhi', 'Street vendors in Delhi'], q: [] },
  kit_board: { cats: ['Signs in India', 'Shops in Delhi'], q: [] },
  kit_vboard: { cats: ['Paharganj'], q: [], must: 'hotel|sign|bazaar|night|street' },
  kit_balcony: { cats: ['Balconies in India', 'Houses in Delhi'], q: [] },
  kit_ac: { cats: ['Air conditioners in India'], q: ['air conditioner units building India'], must: 'air|ac |conditioner|split' },
  kit_stair: { cats: ['Houses in Delhi', 'External staircases'], q: [], must: 'india|delhi|stair|indian' },
  kit_tank: { cats: ['Water tanks in India'], q: [] },
  infra_fly_t1_piers: { cats: ['Road bridges in Delhi'], q: ['flyover Delhi', 'ITO flyover'], must: 'flyover|overpass|bridge' },
  infra_fob_b4_fobs: { cats: ['Footbridges in India', 'Footbridges in Delhi'], q: ['foot over bridge Delhi', 'foot overbridge India'], must: 'bridge|fob|skywalk|overbridge' },
  infra_fob_b3_fobs: { cats: ['Footbridges in India'], q: ['skywalk Delhi', 'ITO skywalk', 'foot over bridge Delhi'], must: 'bridge|fob|skywalk|overbridge' },
  // P2-121: the princely houses round the C-Hexagon
  lm_hyderabad_house: { cats: ['Hyderabad House, New Delhi', 'Hyderabad House'], q: ['Hyderabad House New Delhi'], must: 'hyderabad house' },
  lm_baroda_house: { cats: ['Baroda House'], q: ['Baroda House New Delhi', 'Baroda House Northern Railway'], must: 'baroda house' },
  lm_patiala_house: { cats: ['Patiala House', 'Patiala House Courts Complex'], q: ['Patiala House New Delhi', 'Patiala House Court'], must: 'patiala house' },
  lm_jaipur_house: { cats: ['National Gallery of Modern Art, New Delhi', 'Jaipur House'], q: ['Jaipur House New Delhi', 'National Gallery of Modern Art New Delhi building'], must: 'jaipur house|gallery of modern art|ngma' },
  lm_bikaner_house: { cats: ['Bikaner House'], q: ['Bikaner House New Delhi'], must: 'bikaner house' },
  // P2-364: the buildings inside the Red Fort (their recipes beside red_fort.gd, built by red_fort_interior.gd)
  lm_fort_barrack: { cats: [], q: ['British barracks Red Fort', 'British barracks inside the Red Fort', 'Army quarter inside red fort', 'British Army Building in Red Fort', 'Museum at Red fort', 'Red Fort barracks museum'], must: 'barrack|army|museum|british|quarter' },
  lm_fort_naubat_khana: { cats: ['Naubat Khana (Red Fort)', 'Naqqar Khana (Red Fort)'], q: ['Naubat Khana Red Fort', 'Naqqar Khana Red Fort Delhi', 'Nakkar Khana Red Fort'], must: 'naubat|naqqar|nakkar|naqar|drum house' },
  lm_fort_diwan_i_aam: { cats: ['Diwan-i-Aam (Red Fort)', 'Diwan-i-Am (Red Fort)'], q: ['Diwan-i-Aam Red Fort', 'Diwan-e-Aam Red Fort Delhi', 'Diwan-i-Am Delhi'], must: 'diwan|dewan' },
  lm_fort_marble_palace: { cats: ['Rang Mahal (Red Fort)', 'Diwan-i-Khas (Red Fort)', 'Khas Mahal (Red Fort)', 'Mumtaz Mahal (Red Fort)'], q: ['Rang Mahal Red Fort', 'Diwan-i-Khas Red Fort', 'Khas Mahal Red Fort', 'Mumtaz Mahal Red Fort', 'Moti Masjid Red Fort', 'Hammam Red Fort Delhi'], must: 'mahal|khas|khaas|moti|hammam|burj|red fort' },
  lm_fort_chhatta_chowk: { cats: ['Chhatta Chowk'], q: ['Chhatta Chowk Red Fort', 'Chatta Chowk Delhi bazaar', 'Meena Bazaar Red Fort covered'], must: 'chhatta|chatta|meena|bazaar|bazar' },
  lm_fort_workshop: { cats: [], q: ['Diwan-i-Khas under repair work', 'Red Fort scaffolding', 'Red Fort repair work', 'Red Fort restoration', 'Red Fort conservation'], must: 'repair|scaffold|restor|conserv' },
  infra_sub_s4_theads: { cats: ['Underpasses in India'], q: ['pedestrian subway Delhi', 'India Gate subway'], must: 'subway|underpass|tunnel' },
  // P2-154: the golden street kinds (PD-01) that the owner's photos and Street View frames do not show up close
  traffic_signal: { cats: ['Traffic lights in Delhi', 'Traffic lights in India'], q: ['traffic signal Delhi', 'traffic light junction Delhi'], must: 'signal|traffic light|traffic lights' },
  electric_box: { cats: [], q: ['electric feeder pillar Delhi', 'electric distribution box street India', 'electricity meter box street Delhi'], must: 'box|pillar|panel|meter|transformer|electric' },
  police_booth: { cats: ['Delhi Traffic Police', 'Delhi Police'], q: ['police booth Delhi', 'traffic police booth Delhi', 'Delhi Traffic Police booth', 'police post New Delhi'], must: 'delhi|gurgaon|gurugram|noida' },
  tea_stall: { cats: ['Tea stalls in India', 'Tea stalls in Delhi'], q: ['chai stall Delhi', 'tea stall Delhi street'], must: 'tea|chai' },
  // (owner 2026-11-20: Delhi or NCR only; the Necklace Road photo was Hyderabad)
  dustbin_street: { cats: ['Waste containers in Delhi', 'Connaught Place, New Delhi'], q: ['dustbin Delhi', 'dustbin New Delhi', 'NDMC dustbin', 'MCD dustbin Delhi', 'litter bin Delhi', 'garbage bin Delhi'], must: 'delhi|ndmc|mcd|connaught|chandni|gurgaon|gurugram|noida' },
  bus_stop: { cats: ['Bus stops in Delhi'], q: ['DTC bus stop Delhi', 'bus shelter Delhi'], must: '' },
  road_bollard: { cats: ['Bollards in India'], q: ['bollards Delhi', 'steel bollards India', 'Chandni Chowk bollards'], must: 'bollard' },
  handcart: { cats: ['Handcarts in India', 'Pushcarts in India'], q: ['handcart Delhi', 'vegetable cart Delhi', 'thela Delhi'], must: 'cart|thela|vendor|hawker' },
  // P2-326: the platform car's visible running gear
  // P2-333: SUV head and tail lamp units close (lens, bowl, projector or bulb), dated photos for the lamp builder
  veh_lamp_head: { cats: ['Automobile headlamps', 'Projector headlamps', 'Headlamps of Toyota automobiles', 'Headlamps of Mahindra automobiles'], q: ['SUV headlight close up', 'headlamp projector close up car', 'Mahindra Scorpio headlight', 'Toyota Fortuner headlight', 'Tata Safari headlamp', 'car headlight reflector bulb close'], must: 'head ?light|head ?lamp|projector|scheinwerfer|phare' },
  veh_lamp_tail: { cats: ['Automobile taillights', 'Taillights', 'Automobile rear lights', 'Rear lights of automobiles'], q: ['taillight SUV', 'taillight', 'tail light', 'rear lamp cluster', 'SUV tail light close up', 'car tail lamp close up', 'Mahindra Scorpio tail light', 'Toyota Fortuner tail lamp', 'Tata Safari tail lamp', 'rear light cluster car'], must: 'tail ?light|tail ?lamp|rear light|taillight|rear lamp|rückleuchte|heckleuchte|feu arri' },
  veh_running_gear: { cats: [], q: ['brake disc caliper front wheel SUV', 'front suspension coil spring control arm 4x4', 'off-road suspension articulation flex', 'ladder frame chassis truck', 'underside chassis 4x4 differential axle', 'rear axle leaf spring pickup', 'live axle differential driveshaft', 'chassis rolling frame display truck', 'Land Cruiser chassis', 'Hilux suspension', 'Jeep Wrangler suspension axle', 'Mahindra Thar suspension'], must: 'frame|chassis|axle|suspension|underside|undercarriage|brake|caliper|skid plate|differential|driveshaft|articulation|control arm|leaf spring|coil spring' },
  // P2-156 round 2: the sheet cells that had only the owner's local Street View frames
  billboard_scaffold: { cats: ['Billboards in India', 'Billboards in Delhi'], q: ['billboard Delhi', 'hoarding Delhi road', 'billboard structure India'], must: 'billboard|hoarding|advert' },
  kit_cables: { cats: ['Chandni Chowk', 'Old Delhi'], q: ['Old Delhi wires', 'tangled wires Delhi', 'electric wires Chandni Chowk'], must: 'wire|cable|electric' },
  stall_tarp: { cats: ['Street vendors in Delhi', 'Sarojini Nagar Market'], q: ['street stall tarpaulin Delhi', 'roadside clothes stall Delhi', 'pavement vendor Delhi'], must: 'stall|vendor|market|bazaar|hawker' },
  traffic_cone: { cats: ['Traffic cones in India', 'Traffic cones'], q: ['traffic cone Delhi', 'traffic cone India road'], must: 'cone' },
  // P2-834: the CP colonnade kit (harness/design/areas/cp_kit_sheet.md): one search pool, kept per piece with
  // `refs-pick cp_column 3,7 --from cp_kit` (cp_column, cp_colonnade_bay, cp_shop_front, cp_window_bay, cp_cornice,
  // cp_parapet)
  cp_kit: { cats: ['Connaught Place, New Delhi', 'New normal days in Connaught Place, New Delhi during COVID-19 pandemic in Delhi'], q: ['Connaught Place colonnade', 'Connaught Place columns', 'Connaught Place block building', 'Connaught Place inner circle', 'Connaught Place corridor shops'], must: 'connaught|rajiv chowk' },
  // P2-975: the K5 compound wall, gate and bungalow family board (harness/design/families/K5.md): three search pools,
  // kept per piece with `refs-pick k5_wall_run 3,7 --from k5_kit` (k5_wall_run, k5_gate_pier, k5_gate, k5_guard_hut,
  // k5_bungalow_bay, k5_veranda_bay, k5_parapet, k5_roof_feature)
  k5_kit: { cats: [], q: ['a road in New Delhi Pinakpani', 'Lutyens bungalow New Delhi', 'bungalow gate New Delhi', 'compound wall New Delhi road', 'Akbar Road New Delhi', 'Prithviraj Road New Delhi', 'Tughlaq Road New Delhi', 'Safdarjung Road New Delhi'], must: 'delhi' },
  k5_kit_gov: { cats: ['Hyderabad House', 'Teen Murti Bhavan', 'Bikaner House, New Delhi', 'National Gallery of Modern Art, New Delhi', 'Gates of Rashtrapati Bhavan'], q: ['Rashtrapati Bhavan gate', 'Rashtrapati Bhavan wall', 'North Block gate New Delhi', 'Patiala House New Delhi', 'Baroda House New Delhi'], must: 'delhi|rashtrapati|hyderabad house|teen murti|bikaner|baroda|patiala|jaipur house|north block|south block' },
  k5_kit_cantt: { cats: ['Delhi Cantonment'], q: ['Delhi Cantonment road wall', 'Delhi Cantonment gate', 'farmhouse gate Chhatarpur', 'farmhouse Delhi wall', 'IIT Delhi gate', 'St. Stephen\'s College Delhi gate', 'St. James Church Delhi'], must: 'delhi|cantonment|chhatarpur|iit|stephen|kashmere' },
  k5_kit_roads: { cats: [], q: ['Roads in New Delhi in a sunny day', 'Ashoka Road in New Delhi', 'Janpath, a road in New Delhi', 'Chanakyapuri embassy gate', 'Teen Murti Marg', 'Krishna Menon Marg', 'Motilal Nehru Marg New Delhi', 'Lodhi Estate bungalow', 'sentry box New Delhi'], must: 'delhi|chanakyapuri|marg|lodhi' },
  k5_kit_lanes: { cats: [], q: ['Aurangzeb Road New Delhi', 'APJ Abdul Kalam Road', 'Rajaji Marg', 'Sardar Patel Marg New Delhi', 'Mother Teresa Crescent', 'Kamaraj Marg', 'bungalow Lutyens Delhi gate', 'guard post New Delhi', 'cantonment wall India', 'farmhouse entrance gate Delhi'], must: 'delhi|marg|crescent|cantonment|cantt' },
  // P2-952: the K2 mixed and commercial midrise family board (harness/design/families/K2.md): kept per piece with
  // `refs-pick k2_shop_front 3,7 --from k2_kit` (k2_shop_front, k2_ground_plain, k2_window_bay, k2_balcony_bay,
  // k2_corner, k2_parapet, k2_roof_room, k2_stair_door)
  k2_kit: { cats: ['Daryaganj', 'Karol Bagh', 'Laxmi Nagar'], q: ['Daryaganj Book Market in Daryaganj', 'Daryaganj street building', 'Karol Bagh market street', 'Ajmal Khan Road Karol Bagh', 'Laxmi Nagar Vikas Marg', 'Asaf Ali Road Delhi'], must: 'delhi|daryaganj|karol|laxmi' },
  k2_kit_hotel: { cats: ['Paharganj', 'Mahipalpur'], q: ['Hotels and shops near New Delhi railway station', 'Paharganj hotel building', 'Arakashan Road hotels', 'Mahipalpur hotel', 'Pahadi Dhiraj market', 'Sadar Bazaar Delhi building'], must: 'delhi|pahar|mahipal|arakashan|sadar' },
  k2_kit_colony: { cats: ['Lajpat Nagar', 'Sarojini Nagar Market', 'Nehru Place'], q: ['Lajpat Nagar market building', 'Sarojini Nagar market', 'Kamla Nagar market Delhi', 'Rajouri Garden market', 'Tilak Nagar market Delhi', 'Shahpur Jat building', 'Delhi street building balcony', 'Mukherjee Nagar Delhi'], must: 'delhi|lajpat|sarojini|kamla|rajouri|tilak|shahpur|mukherjee|nehru place' },
  // P2-953: the K1 old city shop house family board (harness/design/families/K1.md): kept per piece with
  // `refs-pick k1_shop_bay 3,7 --from k1_kit` (k1_shop_bay, k1_haveli_door, k1_window_bay, k1_balcony_bay, k1_corner,
  // k1_parapet, k1_mumty, k1_katra_gate)
  k1_kit: { cats: ['Chandni Chowk', 'Chawri Bazar', 'Kinari Bazaar', 'Sitaram Bazar'], q: ['Old Delhi Bazaar', 'Chandni Chowk street building', 'Chawri Bazaar Delhi', 'Old Delhi street shops'], must: 'delhi|chandni|chawri|kinari|sitaram|sita ram|shahjahanabad' },
  k1_kit_lanes: { cats: ['Havelis in Delhi', 'Ballimaran', 'Nai Sarak', 'Khari Baoli'], q: ['Haveli Old Delhi', 'gali Old Delhi', 'katra Old Delhi', 'Ballimaran street', 'Nai Sarak Delhi', 'Khari Baoli market', 'Old Delhi rooftop', 'Old Delhi balcony'], must: 'delhi|haveli|ballimaran|nai sarak|khari|chandni|gali|katra' },
  k1_kit_pahar: { cats: ['Main Bazar, Paharganj', 'Mehrauli'], q: ['Main Bazar Paharganj', 'Paharganj street', 'Mehrauli bazaar street', 'Ajmeri Gate road', 'GB Road Delhi', 'Kashmere Gate market', 'Matia Mahal Delhi', 'Jama Masjid street shops'], must: 'delhi|pahar|mehrauli|ajmeri|kashmere|matia|jama' },
  // P2-954: the K3 office slab family board (harness/design/families/K3.md): kept per piece with
  // `refs-pick k3_window_band 1,8 --from k3_kit` (k3_window_band, k3_sunshade_bay, k3_ground_glass, k3_ground_plain,
  // k3_stair_core, k3_parapet, k3_plant_room, k3_porch_gate). The pool's candidates.json was written by hand from title
  // listings (P2-952 knowledge line), numbered as the board's K3-NN rows
  k3_kit: { cats: [], q: ['Shastri Bhawan', 'Udyog Bhawan', 'Nirman Bhawan', 'Vikas Minar', 'Shakti Sadan ITO', 'Barakhamba Road', 'AIIMS Delhi building', 'Reserve Bank of India, Delhi'], must: 'delhi|bhawan|ito|barakhamba|aiims' },
  k3_kit_transit: { cats: [], q: ['Hazrat Nizamuddin railway station', 'ISBT Kashmere Gate', 'Pragati Maidan hall', 'Office of the Ministry of Petroleum and Natural Gas', 'State Trading Corporation building, New Delhi', 'Statesman House Barakhamba'], must: 'delhi|nizamuddin|isbt|pragati|ministry|barakhamba' },
  // P2-955: the K4 government flats and quarters family board (harness/design/families/K4.md): kept per piece with
  // `refs-pick k4_window_bay 2,1 --from k4_kit` (k4_front_yard_gate, k4_ground_flat, k4_window_bay, k4_balcony_bay,
  // k4_end_wall, k4_parapet, k4_tank_stand, k4_stair_core); candidates.json written by hand as for k3_kit
  k4_kit: { cats: ['Lodhi Art District'], q: ['Lodhi Colony street', 'Lodhi Colony mural', 'Railway Board Colony, Moti Bagh', 'Dwarka Delhi flats', 'Kidwai Nagar', 'RK Puram sector', 'Sarojini Nagar'], must: 'delhi|lodhi|lodi|moti bagh|dwarka|kidwai|puram|sarojini' },
  // P2-1002: the K8 self built brick family board (harness/design/families/K8.md): kept per piece with
  // `refs-pick k8_window_bay 9,6 --from k8_kit` (k8_shop_room, k8_ground_room, k8_window_bay, k8_balcony_bay,
  // k8_column_edge, k8_parapet, k8_roof_shed, k8_lane_door); candidates.json written by hand as for k3_kit
  k8_kit: { cats: ['Streets in Delhi', 'Houses in Delhi', 'Slums in Delhi'], q: ['Madanpur Khadar', '3rd Pusta Main Market', 'Munirka', 'Tughlaqabad Fort colony', 'Jamia Nagar', 'Buiobuione Street photography of daily life in Delhi', 'Mehrauli village', 'Shahpur Jat'], must: 'delhi|madanpur|pusta|munirka|tughl|jamia|mehrauli|shahpur' },
  // P2-1002: the K9 heritage wall and ruin family board (harness/design/families/K9.md): kept per piece with
  // `refs-pick k9_wall_run 1,4 --from k9_kit` (k9_ticket_kiosk, k9_wall_run, k9_arcade_niche, k9_jharokha, k9_bastion,
  // k9_merlons, k9_chhatri, k9_gateway); candidates.json written by hand as for k3_kit
  // P2-1018: the K7 glass tower and mall family board (harness/design/families/K7.md): kept per piece with
  // `refs-pick k7_curtain_wall 4,7 --from k7_kit` (k7_retail_glass, k7_podium_panel, k7_curtain_wall, k7_spandrel_bay,
  // k7_corner_fin, k7_crown, k7_plant_screen, k7_porte_cochere); candidates.json written by hand as for k3_kit
  k7_kit: { cats: ['Nehru Place', 'Buildings in Gurgaon', 'Buildings in Noida', 'Shopping malls in Delhi', 'Aerocity, Delhi'], q: ['Cyber City Gurgaon', 'Gurgaon towers', 'Select Citywalk Saket', 'Saket mall', 'DLF Mall of India Noida', 'Ambience Mall Gurgaon', 'Terminal 3 Delhi airport', 'Noida skyline', 'Noida Expressway', 'Noida office building', 'Sahilister Gurugram'], must: 'delhi|gurg|gurug|noida|saket|nehru|dwarka|aerocity|cyber|haryana' },
  k9_kit: { cats: [], q: ['Walls and entry gates of Red Fort in Delhi', 'Garden and walls in Red Fort', 'Red Fort wall', 'Purana Qila', 'Bada Darwaza Purana Qila', 'Feroz Shah Kotla', 'Delhi Gate Daryaganj', 'Kashmiri Gate Delhi', 'Tughlaqabad Fort', 'Rajon Ki Baoli', 'Azim Khan Tomb Mehrauli'], must: 'delhi|red fort|qila|kotla|gate|tughl|baoli|mehrauli' },
  // P2-803: the people bench (harness/data/benches/people.json): one dated Delhi street photo per sample. Search only:
  // the kept photos go to harness/design/reference/people/ (people.json there), not to the reality catalog
  bench_people_kurta: { cats: ['Kurta', 'People of Old Delhi'], q: ['kurta pyjama Delhi street', 'man white kurta Chandni Chowk', 'Jama Masjid men kurta street'], must: 'delhi|chandni|chowk|jama' },
  bench_people_shirt: { cats: ['People of Delhi'], q: ['middle aged man shirt Delhi market', 'shopkeeper Delhi street', 'man Chandni Chowk market'], must: 'delhi|chandni|chowk' },
  bench_people_salwar: { cats: ['Salwar kameez', 'Women of Delhi'], q: ['salwar kameez Delhi', 'woman dupatta Delhi market', 'women shopping Chandni Chowk', 'Sarojini Nagar women'], must: 'delhi|chandni|chowk|sarojini|lajpat' },
  bench_people_elder_woman: { cats: ['Elderly women of India', 'Old women in India'], q: ['old woman Delhi street', 'elderly woman Old Delhi', 'old lady Delhi market'], must: 'delhi|chandni|chowk' },
  bench_people_western: { cats: ['People of Delhi'], q: ['young woman jeans Delhi', 'college students Delhi street', 'young people Connaught Place', 'girl jeans Delhi market'], must: 'delhi|connaught|sarojini|chandni' },
};

const strip = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();

async function api(params) {
  const u = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ format: 'json', origin: '*', ...params });
  // Commons throttles bursts ("too many requests"): one call every 1.5 s, long back-off on a refusal
  for (let i = 0; i < 4; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    try { const r = await fetch(u, { headers: { 'User-Agent': UA } }); if (r.ok) { const t = await r.text(); if (t.startsWith('{')) return JSON.parse(t); } } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 15000 * (i + 1)));
  }
  return {};
}

/** The date of a Commons file: EXIF original if there is one, else the upload date. */
export function photoDate(meta, uploaded) {
  const d = strip(meta?.DateTimeOriginal?.value);
  const m = /(\d{4})[-:](\d{2})[-:](\d{2})/.exec(d) || /(\d{4})/.exec(d);
  if (m && Number(m[1]) > 1990) return { date: m[2] ? `${m[1]}-${m[2]}-${m[3]}` : m[1], year: Number(m[1]), basis: 'exif' };
  const u = /(\d{4})-(\d{2})-(\d{2})/.exec(uploaded || '');
  return u ? { date: `${u[1]}-${u[2]}-${u[3]}`, year: Number(u[1]), basis: 'upload' } : { date: null, year: 0, basis: 'none' };
}

/** Searches and downloads up to `max` candidates per id; returns the candidate list and writes a contact sheet. */
export async function findRefs(id, { root, max = 12 } = {}) {
  const spec = QUERIES[id];
  if (!spec) throw new Error(`refs: no search words for ${id} (add them to tools/reality/refs.mjs QUERIES)`);
  const qs = [...(spec.cats || []).map((c) => `cat:${c}`), ...(spec.q || [])];
  const must = spec.must ? new RegExp(spec.must, 'i') : null;
  const dir = path.join(root, 'harness', 'reports', 'reality', 'refs', id);
  fs.mkdirSync(dir, { recursive: true });
  const seen = new Map();
  for (const f of fs.readdirSync(dir)) if (/^c\d+\.jpg$/.test(f)) fs.unlinkSync(path.join(dir, f));
  for (const q of qs) {
    // 'cat:<Category name>' lists a curated Commons category (newest first); anything else is a full text search
    const info = { prop: 'imageinfo', iiprop: 'url|extmetadata|timestamp|size', iiurlwidth: 900 };
    const j = q.startsWith('cat:')
      ? await api({ action: 'query', generator: 'categorymembers', gcmtitle: `Category:${q.slice(4)}`, gcmtype: 'file', gcmlimit: 40, gcmsort: 'timestamp', gcmdir: 'desc', ...info })
      : await api({ action: 'query', generator: 'search', gsrsearch: `${q} filetype:bitmap`, gsrnamespace: 6, gsrlimit: 20, ...info });
    for (const p of Object.values(j.query?.pages || {})) {
      const ii = p.imageinfo?.[0];
      if (!ii || seen.has(p.title)) continue;
      const m = ii.extmetadata || {};
      const lic = strip(m.LicenseShortName?.value);
      if (!FREE.test(lic)) continue;
      const desc = strip(m.ImageDescription?.value);
      if (must && !must.test(`${p.title} ${desc} ${strip(m.Categories?.value)}`)) continue;
      const d = photoDate(m, ii.timestamp);
      if (d.year < MIN_YEAR) continue;
      if (ii.width < 500) continue;
      seen.set(p.title, { title: p.title.replace(/^File:/, ''), url: ii.descriptionurl, thumb: ii.thumburl, date: d.date, basis: d.basis, author: strip(m.Artist?.value).slice(0, 60), lic, q, desc: desc.slice(0, 160) });
    }
    if (seen.size >= max * 2) break;
  }
  const list = [...seen.values()].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, max);
  // a contact sheet of 8 (two rows) is enough to pick from
  const out = [];
  for (const [i, c] of list.entries()) {
    const f = path.join(dir, `c${i}.jpg`);
    try {
      if (!fs.existsSync(f)) {
        const r = await fetch(c.thumb, { headers: { 'User-Agent': UA } });
        if (!r.ok) continue;
        await sharp(Buffer.from(await r.arrayBuffer())).resize(760, 760, { fit: 'inside' }).jpeg({ quality: 76 }).toFile(f);
      }
      out.push({ n: i, file: f, ...c });
    } catch { /* skip a broken file */ }
  }
  fs.writeFileSync(path.join(dir, 'candidates.json'), JSON.stringify(out, null, 1));
  // contact sheet: 4 across, numbered
  const cw = 400, chh = 260;
  const comps = [];
  for (const [k, c] of out.entries()) {
    const img = await sharp(c.file).resize(cw, chh - 22, { fit: 'cover' }).toBuffer();
    const lab = Buffer.from(`<svg width="${cw}" height="22"><rect width="100%" height="100%" fill="#222"/><text x="6" y="16" font-family="Helvetica" font-size="13" fill="#ff0">${c.n}</text><text x="30" y="16" font-family="Helvetica" font-size="12" fill="#eee">${String(c.date)} ${c.title.slice(0, 44).replace(/[<&]/g, '')}</text></svg>`);
    comps.push({ input: lab, left: (k % 4) * cw, top: Math.floor(k / 4) * chh }, { input: img, left: (k % 4) * cw, top: Math.floor(k / 4) * chh + 22 });
  }
  const sheet = path.join(root, 'harness', 'reports', 'reality', 'refs', `${id}_candidates.jpg`);
  if (out.length) await sharp({ create: { width: 4 * cw, height: Math.ceil(out.length / 4) * chh, channels: 3, background: '#111' } }).composite(comps).jpeg({ quality: 72 }).toFile(sheet);
  return { id, candidates: out.length, sheet: out.length ? sheet : null };
}

/** Keeps candidates n of an id: copies them into the reference folder and records them. */
export function pickRefs(id, ns, { root, from = id, append = false }) {
  const dir = path.join(root, 'harness', 'reports', 'reality', 'refs', from);
  const cands = JSON.parse(fs.readFileSync(path.join(dir, 'candidates.json'), 'utf8'));
  const keep = path.join(root, 'harness', 'design', 'reference', 'reality', id);
  fs.mkdirSync(keep, { recursive: true });
  const refsFile = path.join(root, 'harness', 'data', 'reality_refs.json');
  const all = fs.existsSync(refsFile) ? JSON.parse(fs.readFileSync(refsFile, 'utf8')) : { _doc: '', refs: {} };
  all._doc = 'Reference photos of the reality match (P2-069, tools/reality/refs.mjs): per catalog id the kept photos (file in harness/design/reference/reality/<id>/, the Commons page, the date with its basis: exif = taken, upload = uploaded, author, licence). Merged into harness/data/reality_catalog.json.';
  if (!append || !all.refs[id]) all.refs[id] = [];
  for (const n of ns) {
    const c = cands.find((x) => x.n === n);
    if (!c) throw new Error(`refs-pick ${id}: no candidate ${n}`);
    const f = path.join(keep, `${from === id ? '' : from + '_'}${String(n).padStart(2, '0')}.jpg`);
    fs.copyFileSync(c.file, f);
    all.refs[id].push({ file: path.relative(root, f).split(path.sep).join('/'), url: c.url, date: c.date, basis: c.basis, author: c.author, lic: c.lic, title: c.title });
  }
  fs.writeFileSync(refsFile, JSON.stringify(all, null, 2) + '\n');
  return all.refs[id];
}

/** Adds one named Commons file (its title, with or without "File:") to an object's kept photos. */
export async function addRef(id, title, { root }) {
  const t = title.startsWith('File:') ? title : `File:${title}`;
  const j = await api({ action: 'query', titles: t, prop: 'imageinfo', iiprop: 'url|extmetadata|timestamp|size', iiurlwidth: 900 });
  const p = Object.values(j.query?.pages || {})[0];
  const ii = p?.imageinfo?.[0];
  if (!ii) throw new Error(`refs-add: no Commons file ${t}`);
  const m = ii.extmetadata || {};
  const d = photoDate(m, ii.timestamp);
  const keep = path.join(root, 'harness', 'design', 'reference', 'reality', id);
  fs.mkdirSync(keep, { recursive: true });
  const refsFile = path.join(root, 'harness', 'data', 'reality_refs.json');
  const all = fs.existsSync(refsFile) ? JSON.parse(fs.readFileSync(refsFile, 'utf8')) : { refs: {} };
  const list = (all.refs[id] ||= []);
  const f = path.join(keep, `add_${String(list.length).padStart(2, '0')}.jpg`);
  const r = await fetch(ii.thumburl, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`refs-add: download failed ${r.status}`);
  await sharp(Buffer.from(await r.arrayBuffer())).resize(760, 760, { fit: 'inside' }).jpeg({ quality: 76 }).toFile(f);
  list.push({ file: path.relative(root, f).split(path.sep).join('/'), url: ii.descriptionurl, date: d.date, basis: d.basis, author: strip(m.Artist?.value).slice(0, 60), lic: strip(m.LicenseShortName?.value), title: p.title.replace(/^File:/, '') });
  fs.writeFileSync(refsFile, JSON.stringify(all, null, 2) + '\n');
  return list;
}

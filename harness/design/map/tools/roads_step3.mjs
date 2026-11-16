// P2-186 step 3 (THE STITCH): what the stitch changes in the district tables, in one place.
// The tables of batches 2a to 2d (roads_district.mjs, roads_district_2b/2c/2d.mjs) are left as they were written. This file patches them when a district is built:
//  1. the parked owner defaults that touch a district sheet (edge stretches fitted or renamed, the Khadar tracks block, M43's last leg, the Yellow Line past Qutub);
//  2. the notes and conflicts that those defaults close.
// The edge itself is written in roads_edge_data.mjs, the main network in roads_main.mjs, the Metro in roads_metro.mjs. To reverse a default: see roads/FINAL_MAP.md, "Defaults applied".
import { EDGE } from './roads_edge_data.mjs';

const line = (name) => (EDGE.find((s) => s.name === name) || { p: [] }).p;
/** old stretch name -> what it is now */
const STRETCH = {
  'Civil Lines walls and the rail cutting': { name: 'Civil Lines walls and the Subzi Mandi rail cutting', what: 'compound walls, then a rail cutting', fitted: true,
    realLine: 'the first three runs are compound walls (none in the map data): they are judged by rule 17.5 and lie 200 to 300 m beyond Nityanand Marg and Boulevard Road. The last two runs lie on the north side of the cutting of the railway toward Subzi Mandi, 12 m beyond the outer track, to the Rani Jhansi Road bridge',
    note: 'Step 3, parked default of batch 2b, applied in part. The default said: fit the whole stretch to the railway toward Subzi Mandi, 400 to 900 m inside the old line. The railway that lies there is the yard between Old Delhi station and Sadar Bazar. Drive-through streets run up to 600 m north of it (Nityanand Marg, Boulevard Road, GT Road), so an edge on that railway would put them outside the map. The line is fitted to the railway only west of them, where the cutting runs on toward Subzi Mandi' },
  'The rail yards and Idgah hill': { name: 'Rani Jhansi Road and Idgah hill', what: 'a road, a hill and compound walls', fitted: true,
    realLine: 'the west side of Rani Jhansi Road of the map data (12 m beyond it) from the rail bridge to the Idgah Road junction, then Faiz Road below the Idgah hill. The last two runs stay 350 m beyond the statue junction (rule 17.5)',
    note: 'Step 3, parked default of batch 2b, applied: fitted to Rani Jhansi Road and the Idgah wall, and renamed. The edge moves in by up to 200 m between the Idgah and the yards and out by up to 300 m at the rail bridge. Backdrop only' },
  'The Barapullah nallah and the ring railway': { name: 'The ring railway embankment and the Barapullah nallah', what: 'a rail embankment, then a drain', fitted: true,
    realLine: 'west of Mathura Road: the south side of the ring railway embankment of the map data, 15 m beyond the outer track. East of Mathura Road: the old line, beyond exit X2 and the Bhogal road',
    note: 'Step 3, parked default of batch 2c (question 2), applied. The edge moves in by up to 413 m at its west end and out by up to 120 m between x 1.4 and 2.0, where the railway ran outside the old line. The ring railway is now inside the map as far as Mathura Road' },
  'The rail embankment behind Laxmi Nagar': { name: 'Colony walls behind Mother Dairy Road', what: 'colony walls', fitted: true,
    realLine: 'none in the map data: colony walls beyond the loop road. The railway crosses the line once, by the rail bridge of Mother Dairy Road', note: 'Step 3, parked default of batch 2c (question 3), applied: the line is kept and takes its true name. Judged by rule 17.5: 40 to 493 m beyond Mother Dairy Road and Vikas Marg' },
  'The east bund: roofs below the road': { name: 'The east bund: roofs below the road', fitted: true, note: 'Step 3, parked default of batch 2c (question 4), applied: the north corner is pulled in to 350 m from Pushta Road. The edge moved by up to 330 m. Judged by rule 17.5' },
  'Golf course, Siri forest and colony gates': { name: 'Golf course, Siri forest and colony gates', fitted: true, note: 'Step 3, parked default of batch 2d (question 2), applied: the south half is pulled in to 350 m from Aurobindo Marg. The edge moved by up to 850 m. The north half is as it was: the Hauz Khas Metro gate needs it. Judged by rule 17.5 (the map data holds no colony walls)' },
  'South Extension walls': { name: 'South Extension walls', note: 'Judged by rule 17.5: 272 to 468 m beyond the Ring Road and Bhishma Pitamah Marg. Step 3 added one run north, from its old end to the rail embankment, where the next stretch now starts' },
};

export function applyStep3(TABLES) {
  for (const T of Object.values(TABLES)) {
    for (const s of T.edge || []) { const m = STRETCH[s.name]; if (!m) continue; Object.assign(s, m); const whole = line(m.name); if (whole.length) s.present = whole; delete s.proposed; delete s.proposedLabelAt; delete s.proposedName; delete s.farthestTodayM; }
    if (T.shapes) T.shapes = T.shapes.filter((sh) => !/^Proposed/.test(sh.label || ''));
    if (T.legendExtra) T.legendExtra = T.legendExtra.filter((q) => !/Proposed change/.test(q[1]));
  }
  // Hauz Khas and Mehrauli: the Aravalli stretch now ends where the golf course stretch starts
  { const s = ((TABLES.HM || {}).edge || []).find((q) => q.name === 'Aravalli scrub and farm walls'); if (s) s.present = [[-5.6, -7.12], [-3.45, -7.25], [-2.7, -7.25], [-2.25, -7.0], [-1.9, -6.62]]; }
  // the Yellow Line stays in its tunnel past the Qutub complex (parked default of batch 2d, question 1)
  if (TABLES.HM) { const L = (TABLES.HM.layers || []).find((q) => q.id === 'HM-L6'); if (L) { L.name = 'Yellow Line viaduct, 9 m up (west of its portal)'; L.why = 'The Yellow Line on its viaduct beside MG Road, from roads/metro.json. Step 3: it stays in its tunnel past the Qutub complex and comes up 900 m further west, where the viaduct meets MG Road. Qutub Minar station is an underground gate'; }
    TABLES.HM.conflicts = (TABLES.HM.conflicts || []).map((c) => (/Yellow Line viaduct at Qutub/.test(c.what) ? { what: 'The Yellow Line at Qutub', bake: 'roads/metro.json (step 3): underground past the complex, portal at -2.935, -5.953, viaduct from there beside MG Road', design: 'Qutub Minar is a hero landmark: nothing stands in front of it', needs: 'done in step 3 (parked default). Qutub Minar is an underground gate with a stair and a lift on the forecourt road' } : c)); }
  // M43's last leg leaves the elevated road at Bhishma Pitamah Marg (parked default of batch 2c, question 5)
  if (TABLES.SS) { const T = TABLES.SS; const r = (T.routes || []).find((q) => q.id === 'm43-under'); if (r) { r.name = 'M43, last leg: from Bhishma Pitamah Marg under the deck to the nallah lane, over Chhota Phatak, into Rangrez Gali'; r.design = '1.98 km by auto (step 3: the chase leaves the elevated road at Bhishma Pitamah Marg; it was 1 km from the stadium ramp, which the one-way roads cannot give)'; }
    const o = (T.routes || []).find((q) => q.id === 'm43-rangrez'); if (o) o.design = 'not used since step 3: 5.27 km by the one-way roads from the stadium ramp'; T.drawRoutes = ['m43-under'];
    T.conflicts = (T.conflicts || []).map((c) => (/^M43/.test(c.what) ? { ...c, design: '1.98 km by auto from Bhishma Pitamah Marg (step 3, parked default)', needs: 'the mission is retimed in STAGE3_PLAY.md: the chase leaves the elevated road at Bhishma Pitamah Marg, runs under the deck and along the nallah lane, and crosses the tracks at Chhota Phatak' } : c)); }
  // the Khadar tracks block stands one tile east (parked default of batch 2c, question 1)
  if (TABLES.JP) TABLES.JP.conflicts = (TABLES.JP.conflicts || []).map((c) => (/Khadar tracks \(JP-H2\)/.test(c.what) ? { what: 'Khadar tracks (JP-H2)', bake: 'not in the bake', design: 'dirt tracks on the floodplain beside the basti. Step 3 moved the block one tile east (x 3.0 to 3.25), onto the east bank between the channel and the bund', needs: 'an add patch for the four tracks. The block rectangle no longer lies on the water' } : c));
  return TABLES;
}

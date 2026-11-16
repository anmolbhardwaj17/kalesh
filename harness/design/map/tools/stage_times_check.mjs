// P2-205: do STAGE2_DISTRICTS.md and STAGE3_PLAY.md show the times of roads/FINAL_MAP.md section 6?
// Reads the tables of section 6 (the timed trips, the loops, every mission leg, on foot and by boat) as the record, then every place the two stage documents
// quote a final time: the mission table, the trips table, the loops table, the summary and target lines, the Upper Ridge Road and M44 in Stage 2.
// Prints each difference and the count. Exit code 1 if there is any. Run: node harness/design/map/tools/stage_times_check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { mapDir } from './svg.mjs';

const read = (f) => fs.readFileSync(path.join(mapDir, f), 'utf8');
const FM = read('roads/FINAL_MAP.md'), S2 = read('STAGE2_DISTRICTS.md'), S3 = read('STAGE3_PLAY.md');
const cells = (line) => line.split('|').slice(1, -1).map((c) => c.trim());
const tableAfter = (doc, heading) => { const i = doc.indexOf(heading); if (i < 0) throw new Error('not found: ' + heading); const lines = doc.slice(i).split('\n'); const out = []; let started = false;
  for (const l of lines.slice(1)) { if (l.startsWith('|')) { started = true; out.push(cells(l)); } else if (started) break; } return out.slice(2); }; // drop the header and the rule
const missingTables = []; const tableAt = (doc, header) => { const i = doc.indexOf(header); if (i < 0) { missingTables.push(header); return []; } const out = []; for (const l of doc.slice(i).split('\n')) { if (!l.startsWith('|')) break; out.push(cells(l)); } return out.slice(2); }; // the table whose header line starts so
const sec6 = FM.slice(FM.indexOf('## 6. Drive times'), FM.indexOf('## 7. Decisions taken'));
const num = (s) => (s == null || s === '' ? null : Number(String(s).replace(/\*/g, '')));

// ---- the record: FINAL_MAP.md section 6
const trips = new Map(tableAfter(sec6, '### The timed trips').map((c) => [c[0], { km: num(c[1]), car: num(c[2]), scooter: num(c[4]), auto: num(c[5]) }]));
const loops = new Map(tableAfter(sec6, '### The loops').map((c) => [c[0], { km: num(c[2]), min: num(c[3]) }]));
const legs = new Map(tableAfter(sec6, '### Every mission leg').map((c) => [c[0].replace(/\*/g, ''), { by: c[1], km: num(c[5]), min: num(c[6]) }]));
const fob = new Map(tableAfter(sec6, '### On foot and by boat').map((c) => [c[0].split(' ')[0] + '.' + c[1], { km: num(c[3]), min: num(c[4]), other: num(c[5]) }]));
const m01 = /The M01 pair: by the gali ([\d.]+) km, ([\d.]+) min; held to the main roads ([\d.]+) km, ([\d.]+) min/.exec(sec6);

const diffs = []; let checked = 0;
const noteMissing = () => { while (missingTables.length) diffs.push(`STAGE3: the table that starts "${missingTables.shift()}" is not there (the final times are not shown)`); };
const same = (where, what, doc, want) => { checked++; if (doc == null || want == null || Math.abs(Number(doc) - Number(want)) > 1e-9) diffs.push(`${where}: ${what}: the document says ${doc}, section 6 says ${want}`); };

// ---- STAGE3: the mission table, leg by leg, and the foot routes and the boat line
const mrows = S3.split('\n').filter((l) => /^\| M\d\d \|/.test(l)).map(cells).filter((c) => c.length === 6);
const seen = new Set();
for (const c of mrows) { const id = c[0]; seen.add(id); const re = /(auto|car|scooter), ([\d.]+) km, ([\d.]+) min \(design/g; let m, k = 0;
  while ((m = re.exec(c[4]))) { k++; const f = legs.get(`${id} leg ${k}`); if (!f) { diffs.push(`STAGE3 ${id} leg ${k}: not in section 6`); continue; } if (f.by !== m[1]) diffs.push(`STAGE3 ${id} leg ${k}: by ${m[1]}, section 6 says ${f.by}`); same('STAGE3 mission table', `${id} leg ${k} km`, m[2], f.km); same('STAGE3 mission table', `${id} leg ${k} min`, m[3], f.min); }
  for (const [key] of legs) if (key.startsWith(id + ' leg ') && Number(key.split(' ')[2]) > k) diffs.push(`STAGE3 ${id}: ${key} of section 6 is missing`);
  const foot = /on foot, .*?: ([\d.]+) km, ([\d.]+) min at a jog \(([\d.]+) min at the chase pace\)/.exec(c[4]); const fr = fob.get(id + '.foot');
  if (fr) { if (!foot) diffs.push(`STAGE3 ${id}: the foot route of section 6 is missing`); else { same('STAGE3 mission table', `${id} on foot km`, foot[1], fr.km); same('STAGE3 mission table', `${id} on foot min`, foot[2], fr.min); same('STAGE3 mission table', `${id} on foot chase min`, foot[3], fr.other); } }
  const boat = /by boat, .*?: ([\d.]+) km, ([\d.]+) min by the fisherman's boat \(([\d.]+) min by the police boat/.exec(c[4]); const br = fob.get(id + '.boat');
  if (br) { if (!boat) diffs.push(`STAGE3 ${id}: the boat line of section 6 is missing`); else { same('STAGE3 mission table', `${id} by boat km`, boat[1], br.km); same('STAGE3 mission table', `${id} by boat min`, boat[2], br.min); same('STAGE3 mission table', `${id} police boat min`, boat[3], br.other); } } }
for (const [key] of legs) if (!seen.has(key.split(' ')[0])) diffs.push(`STAGE3: mission ${key.split(' ')[0]} of section 6 has no row`);

// ---- STAGE3: the trips table (the four Final columns)
const trows = tableAt(S3, '| Trip | Signed: km |');
for (const c of trows) { const f = trips.get(c[0]); if (!f) { diffs.push(`STAGE3 trips: ${c[0]} is not in section 6`); continue; } same('STAGE3 trips', `${c[0]} km`, num(c[7]), f.km); same('STAGE3 trips', `${c[0]} car`, num(c[8]), f.car); same('STAGE3 trips', `${c[0]} scooter`, num(c[9]), f.scooter); same('STAGE3 trips', `${c[0]} auto`, num(c[10]), f.auto); }
if (trows.length !== trips.size) diffs.push(`STAGE3 trips: ${trows.length} rows, section 6 has ${trips.size}`);

// ---- STAGE3: the loops table (the final column: label: km, min; ...)
const LOOPNAME = { 'CP Inner Circle': ['CP Inner Circle, one lap'], 'CP Outer Circle with 8 radials': ['CP Outer Circle, one lap'], 'India Gate hexagon': ['India Gate hexagon, one lap'], 'Station over and under': ['Station over and under'], 'ITO figure of eight': ['ITO figure of eight'], 'Old city wall': ['Old city wall'], 'River loop, north': ['River loop, north'], 'Airport loop': ['Airport loop'], 'The spine': ['The spine'], 'The far loop': ['The far loop', 'The far loop with the airport'], '**The Ridge run**': ['The Ridge run, one way', 'The Ridge run as a loop'] };
for (const c of tableAt(S3, '| Loop | Length in the design |')) { const names = LOOPNAME[c[0]]; if (!names) { diffs.push(`STAGE3 loops: ${c[0]} has no loop in section 6`); continue; } const got = [...c[2].matchAll(/([\d.]+) km, ([\d.]+) min/g)]; if (got.length !== names.length) { diffs.push(`STAGE3 loops: ${c[0]} shows ${got.length} numbers, section 6 has ${names.length}`); continue; }
  names.forEach((n, i) => { const f = loops.get(n); same('STAGE3 loops', `${n} km`, got[i][1], f && f.km); same('STAGE3 loops', `${n} min`, got[i][2], f && f.min); }); }

// ---- STAGE3: the lines that quote a final time
const e2e = trips.get('End to end: Kashmere Gate to Cyber City'), e2e2 = trips.get('End to end: Laxmi Nagar to Cyber City'), ito = trips.get('Bittu: home to the ITO stand'), cp = trips.get('Bittu: home to the CP stand');
const autoLegs = [...legs].filter(([, v]) => v.by === 'auto').sort((a, b) => b[1].min - a[1].min);
const LINES = [
  [/End to end by car is ([\d.]+) minutes\*\* on the final road map \(Kashmere Gate to Cyber City, ([\d.]+) km\)/, [e2e.car, e2e.km], 'summary, end to end'],
  [/The longest is ([\d.]+) minutes \((M\d\d)\)\. Neither|The longest is ([\d.]+) minutes \((M\d\d)\)\. Target met/, [autoLegs[0][1].min], 'summary, longest auto leg'],
  [/Home to the ITO stand is ([\d.]+) minutes by auto/, [ito.auto], 'summary, home to ITO'],
  [/Driving the empty auto from home to CP is ([\d.]+) minutes/, [cp.auto], 'summary, home to CP'],
  [/\| \*\*([\d.]+) min, ([\d.]+) km\*\* \(the design: [\d.]+ min\)\. Laxmi Nagar to Cyber City: \*\*([\d.]+) min\*\*/, [e2e.car, e2e.km, e2e2.car], 'targets, end to end'],
  [/\*\*Longest auto leg ([\d.]+) min\*\*/, [autoLegs[0][1].min], 'targets, longest auto leg'],
  [/Home to ITO stand \*\*([\d.]+) min\*\*\. Home to CP stand by Metro \*\*about 2 min\*\*\. Home to CP stand driven: ([\d.]+) min/, [ito.auto, cp.auto], 'targets, Bittu'],
  [/The Upper Ridge Road is kept: ([\d.]+) km on the final road map/, [trips.get('The Upper Ridge Road, statue to Sardar Patel Marg').km], 'how met, the Ridge'],
  [/14 minutes becomes ([\d.]+) on the final road map/, [legs.get('M26 leg 1').min], 'M26'],
  [/CP to ITO is ([\d.]+) km of real, built city\. An auto takes ([\d.]+) minutes/, [trips.get('CP to ITO').km, trips.get('CP to ITO').auto], 'Bittu, CP to ITO'],
  [/His morning stand is the ITO Metro gate\.\*\* ([\d.]+) minutes from his door/, [ito.auto], 'Bittu, morning stand'],
  [/\(([\d.]+) minutes from CP to the Red Fort, round the walled city\)/, [trips.get('CP to the Red Fort').auto], 'map size'],
  [/fastest way from the hail to the station is ([\d.]+) km, ([\d.]+) min/, [m01 && Number(m01[1]), m01 && Number(m01[2])], 'shortcut, M01'],
  [/\| Upper Ridge Road \| ([\d.]+) km \|/, [trips.get('The Upper Ridge Road, statue to Sardar Patel Marg').km], 'beats, the Ridge'],
];
for (const [re, want, what] of LINES) { const m = re.exec(S3); if (!m) { diffs.push(`STAGE3 ${what}: the line is not there`); continue; } const got = m.slice(1).filter((v) => v != null && /^[\d.]+$/.test(v)); want.forEach((w, i) => same('STAGE3 ' + what, 'number ' + (i + 1), got[i], w)); }

// ---- STAGE2: the Upper Ridge Road and M44
const ridge = trips.get('The Upper Ridge Road, statue to Sardar Patel Marg');
const r2 = /\*\*The Upper Ridge Road \(decision 9: kept\)\.\*\* ([\d.]+) km on the final road map from the Hanuman statue to Sardar Patel Marg\. ([\d.]+) minutes by car, ([\d.]+) by auto/.exec(S2);
if (!r2) diffs.push('STAGE2 the Upper Ridge Road: the line is not there'); else { same('STAGE2 the Upper Ridge Road', 'km', r2[1], ridge.km); same('STAGE2 the Upper Ridge Road', 'car', r2[2], ridge.car); same('STAGE2 the Upper Ridge Road', 'auto', r2[3], ridge.auto); }
const m44 = /he drives ([\d.]+) minutes down the forest road to the mouth of the forest track, and ([\d.]+) more up the track to Malcha Mahal/.exec(S2);
if (!m44) diffs.push('STAGE2 M44: the line is not there'); else { same('STAGE2 M44', 'leg 1 min', m44[1], legs.get('M44 leg 1').min); same('STAGE2 M44', 'leg 2 min', m44[2], legs.get('M44 leg 2').min); }

// ---- any time of the design left where a final one belongs
for (const [doc, name] of [[S2, 'STAGE2'], [S3, 'STAGE3']]) for (const re of [/on the recommended layout\. *\n/, /Same roads, same speeds, same tool/, /After \(this design\)/]) if (re.test(doc)) diffs.push(`${name}: a line still gives the design's times as the times: ${re}`);

noteMissing();
for (const d of diffs) console.log('DIFFERENCE', d);
console.log(`checked ${checked} numbers: ${legs.size} mission legs, ${trips.size} trips, ${loops.size} loops, ${fob.size} foot routes and boat lines of FINAL_MAP.md section 6 against STAGE2_DISTRICTS.md and STAGE3_PLAY.md`);
console.log(`${diffs.length} differences`);
process.exit(diffs.length ? 1 : 0);

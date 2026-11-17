// P2-208: does harness/data/milestones.json place every mission where STAGE3_PLAY.md section 3 does?
// The record is the "Plays in (blocks)" column of section 3. For each of M01 to M67 the milestone must carry the same
// `blocks` in the same order, every block must be a row of block_sheet.json, `districts` must name exactly the districts
// of those blocks (STAGE2_DISTRICTS.md), and the summary must not name a dropped place or the real name of a place the
// map design renamed (MAP_DESIGN.md "Names"; the list below is the subset a mission summary used).
// Prints each mismatch and the count. Exit code 1 if there is any. Run: node harness/design/map/tools/milestones_places_check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const S3 = read('harness/design/map/STAGE3_PLAY.md');
const sec = S3.slice(S3.indexOf('## 3. Every mission, placed'), S3.indexOf('## 4.'));
const cells = (l) => l.split('|').slice(1, -1).map((c) => c.trim());
const record = new Map(sec.split('\n').filter((l) => /^\| M\d\d \|/.test(l)).map(cells).filter((c) => c.length === 6).map((c) => [c[0], c[3].split(',').map((s) => s.trim())]));
const sheet = new Set(JSON.parse(read('harness/design/map/block_sheet.json')).blocks.map((b) => b.id));
const ms = JSON.parse(read('harness/data/milestones.json')).milestones;
const DN = { PD: 'Purani Dilli', ST: 'Station', CP: 'Connaught Place', IT: 'ITO and the riverfront', RL: 'Raisina and Lutyens', KG: 'Kashmere Gate', JP: 'Jamna paar', SS: 'South spine', HM: 'Hauz Khas and Mehrauli', AR: 'Airport road', GG: 'Gurugram', RG: 'The Ridge' };
// Dropped places (DEFERRED.md "Places and districts") and real names the map design replaced (MAP_DESIGN.md "Names").
const BANNED = ['Karol Bagh', 'Gaffar', 'Sadar Bazar', 'Vasant Kunj', 'Shahdara', 'Seelampur', 'Noida', 'Film City', 'Lajpat', 'Okhla', 'Chhatarpur', 'Saket', 'Tughlaqabad', 'Nehru Place',
  'Khan Market', 'Delhi Gymkhana', 'Gadodia', 'Khari Baoli', 'Aerocity', 'Cyber Hub', 'Mahipalpur', 'Palika', 'Kinari', 'Dariba', 'Chawri', 'Nai Sarak', 'INA Market', 'Dilli Haat', 'Shakarpur', 'Hauz Khas Village', 'Rajiv Chowk', 'Jhandewalan'];

const bad = [];
if (record.size !== 67) bad.push(`STAGE3 section 3: ${record.size} mission rows, 67 expected`);
for (const [id, blocks] of record) {
  const m = ms.find((x) => x.id === id);
  if (!m) { bad.push(`${id}: not in milestones.json`); continue; }
  if (JSON.stringify(m.blocks) !== JSON.stringify(blocks)) bad.push(`${id}: blocks ${JSON.stringify(m.blocks)}, STAGE3 says ${JSON.stringify(blocks)}`);
  for (const b of blocks) if (!sheet.has(b)) bad.push(`${id}: block ${b} is not in block_sheet.json`);
  const want = [...new Set(blocks.map((b) => DN[b.split('-')[0]]))];
  if (JSON.stringify(m.districts) !== JSON.stringify(want)) bad.push(`${id}: districts ${JSON.stringify(m.districts)}, the blocks give ${JSON.stringify(want)}`);
  for (const w of BANNED) if ((m.summary || '').includes(w)) bad.push(`${id}: the summary names "${w}" (dropped or renamed)`);
}
for (const m of ms) if (/^M\d\d$/.test(m.id) && !record.has(m.id)) bad.push(`${m.id}: in milestones.json, not in STAGE3 section 3`);
for (const b of bad) console.log(b);
console.log(`${record.size} missions checked against STAGE3_PLAY.md section 3: ${bad.length} mismatches`);
process.exit(bad.length ? 1 : 0);

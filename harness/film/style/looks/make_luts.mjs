// Writes the two Kalesh look LUTs (crime.cube, clean.cube, 33 points a side) beside this file from the curves of the
// old reel grade (harness/cine/grade.mjs), so the cutroom finish grades with exactly what the reels used. The looks
// that name them are crime.json and clean.json here. harness/cine/grade.test.mjs fails when a committed .cube drifts
// from its curve. Run: node harness/film/style/looks/make_luts.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LUTS } from '../../../cine/grade.mjs';

export const LOOKS_DIR = path.dirname(fileURLToPath(import.meta.url));
export const LUT_SIZE = 33;

/** { id: .cube text } for each old reel grade. */
export const lutTexts = () => Object.fromEntries(Object.entries(LUTS).map(([id, fn]) => [id, fn(LUT_SIZE)]));

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const [id, text] of Object.entries(lutTexts())) {
    fs.writeFileSync(path.join(LOOKS_DIR, `${id}.cube`), text);
    console.log(`wrote ${id}.cube (${text.length} bytes)`);
  }
}

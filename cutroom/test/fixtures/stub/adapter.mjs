// Stub adapter for the contract tests: subjects lists two clips, scout and capture return paths without making files.
// It reads nothing outside this folder, so the tests need no engine.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));

export function subjects() {
  return { subjects: [{ id: 'street_day', what: 'a busy street by day' }, { id: 'roof_dusk', what: 'roofs at dusk' }], banned: [] };
}

export function scout(plan, shapes) {
  return plan.shots.flatMap((s) => shapes.map((shape) => ({ shot: s.id, shape, still: path.join(DIR, 'out', 'scout', `${s.id}_${shape}.png`), numbers: {} })));
}

export function capture(plan, { level, shape }) {
  return plan.shots.map((s) => ({ shot: s.id, level, shape, file: path.join(DIR, 'out', level, `${s.id}_${shape}.mp4`) }));
}

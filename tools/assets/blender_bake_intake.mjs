// The asset intake's judgement of a baked model (P2-823): the same measurement (Godot's importer, intake.gd) and the
// same rules (intake_lib.mjs judgeIntake) as tools/assets/intake.mjs, but nothing is copied into the library and the
// kind's own intake report is left alone (the verdict goes into the bake's bake.json). A baked model enters the game
// only through `node tools/assets/intake.mjs <glb> --kind <kind> ...`.
import fs from 'node:fs';
import { FILES, measureModel, colourInputs, wearRanges, surfaceSets } from './intake.mjs';
import { judgeIntake, tilingOfGlb, classLines } from './intake_lib.mjs';

const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

/** Judges `glb` as library kind `kindId`; `source` {licence, url, author, source}. Returns the verdict (plus `error`
 * when the kind is unknown or Godot cannot read the file). */
export async function intakeVerdict(kindId, glb, source = {}) {
  const lib = readJ(FILES.library, null);
  const kind = lib?.kinds?.find((k) => k.id === kindId);
  if (!kind) return { ok: false, reasons: [`${kindId} is not in the asset library (harness/data/asset_library.json)`], warnings: [], checks: [] };
  const materialIds = new Set(Object.keys(readJ(FILES.materials, { materials: {} }).materials || {}));
  const sizes = readJ(FILES.sizes, null);
  // (P2-949) the bake's maker class (blender_bake or blender_model); a CC-BY scan needs its game/data/credits.json line
  const meta = {
    licence: source.licence || null,
    source: source.source || (source.licence === 'CC0-1.0' ? 'cc0_library' : null),
    url: source.url || null, author: source.author || null, blockout: !!source.blockout,
  };
  const credits = readJ(FILES.credits, { lines: [] });
  let measure;
  try { measure = await measureModel(glb); } catch (e) { return { ok: false, reasons: [`Godot could not import ${glb}: ${e.message}`], warnings: [], checks: [] }; }
  const colour = colourInputs();
  // (P2-1004) the wear states beside the bake are what the game draws: judged too
  const wear = await wearRanges(glb, kindId);
  // (P2-1055) the tiling slots judged against their library surface set
  measure.tiling = tilingOfGlb(fs.readFileSync(glb));
  const v = judgeIntake(kind, measure, { meta, materialIds, sizes, credits, materials: colour.materials, exceptions: colour.exceptions, wearRanges: wear, surfaceSets: surfaceSets() });
  return { ok: v.ok, reasons: v.reasons, warnings: v.warnings, checks: v.checks, measured: v.measured, engine: measure.engine || null, classes: classLines(v.summary, v.summary?.texelClasses) };
}

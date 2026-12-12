// Grading of the offline production library (harness/cine, P2-488): the two LUTs of the reels until the grade presets
// task (P2-503) makes the grades shared data (game/data/cine/grades.json) for the game and the cut. Pure: the LUTs as
// .cube text and the ffmpeg arguments of one grade, no node imports (harness/bin/motion_lib.mjs, which the Remotion
// composition bundles, reads the LUT names from here). Tested by grade.test.mjs.
// P2X-007: the cutroom finish grades from look files instead. These two curves are written as the Kalesh looks
// harness/film/style/looks/{crime,clean}.cube by make_luts.mjs there; the generic LUT maths (.cube text, parsing,
// the bake with a grade) is cutroom/src/lut.mjs. This file stays for the old reel path until it is retired.

/**
 * The crime-thriller grade as a 3D LUT (.cube text): deeper blacks (a toe), a gentle S curve, greens and blues pulled
 * toward a desaturated olive and slate, shadows warmed toward blood red brown, highlights toward cream.
 */
export function crimeLut(size = 33) {
  const lines = ['TITLE "kalesh crime"', `LUT_3D_SIZE ${size}`];
  const sc = (x) => { const s = x * x * (3 - 2 * x); return 0.55 * s + 0.45 * x; };
  for (let b = 0; b < size; b++) for (let g = 0; g < size; g++) for (let r = 0; r < size; r++) {
    let R = r / (size - 1); let G = g / (size - 1); let B = b / (size - 1);
    const L = 0.2126 * R + 0.7152 * G + 0.0722 * B;
    // desaturate toward luma (greens and blues most)
    const greenish = Math.max(0, G - Math.max(R, B)); const blueish = Math.max(0, B - R);
    const desat = 0.32 + 0.4 * Math.min(1, greenish * 3) + 0.25 * Math.min(1, blueish * 2);
    R += (L - R) * desat; G += (L - G) * desat; B += (L - B) * desat;
    // toe: crush the blacks; S curve
    const toe = (x) => Math.max(0, (x - 0.035) / 0.965);
    R = sc(toe(R)); G = sc(toe(G)); B = sc(toe(B));
    // split tone: shadows to red brown, highlights to cream
    const l2 = 0.2126 * R + 0.7152 * G + 0.0722 * B;
    const sh = (1 - l2) ** 2; const hi = l2 ** 2;
    R += 0.05 * sh + 0.03 * hi; G += -0.012 * sh + 0.012 * hi; B += -0.03 * sh - 0.035 * hi;
    lines.push([R, G, B].map((x) => Math.min(1, Math.max(0, x)).toFixed(5)).join(' '));
  }
  return `${lines.join('\n')}\n`;
}

/** A clean grade for bright progress reels: a gentle S curve and a touch of warmth, colours kept. */
export function cleanLut(size = 33) {
  const lines = ['TITLE "kalesh clean"', `LUT_3D_SIZE ${size}`];
  const sc = (x) => { const s = x * x * (3 - 2 * x); return 0.25 * s + 0.75 * x; };
  for (let b = 0; b < size; b++) for (let g = 0; g < size; g++) for (let r = 0; r < size; r++) {
    const R = sc(r / (size - 1)) * 1.01; const G = sc(g / (size - 1)); const B = sc(b / (size - 1)) * 0.985;
    lines.push([R, G, B].map((x) => Math.min(1, Math.max(0, x)).toFixed(5)).join(' '));
  }
  return `${lines.join('\n')}\n`;
}

export const LUTS = { crime: crimeLut, clean: cleanLut };

/** The names of the grades a reel may pick (edit.json grade.lut). */
export const LUT_NAMES = Object.keys(LUTS);

/** ffmpeg arguments that grade `input` through the .cube file `lutFile` (or copy it ungraded when null) into `out`. */
export function gradeArgs(input, lutFile, out) {
  const vf = lutFile ? `lut3d=file='${lutFile}':interp=tetrahedral` : 'null';
  return ['-i', input, '-vf', vf, '-an', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-pix_fmt', 'yuv420p', '-g', '1', out];
}

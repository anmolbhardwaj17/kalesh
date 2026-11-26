// Crown and shrub forms (P2-436, the look judge PD-01 2026-11-25: "the same tree repeated, 32 of 50 to 56 of 74 trees
// with an identical twin in view"). The game moves the leaf masses of a crown, leans it and tints it per form
// (game/world/vegetation/foliage.gdshader, vegetation.gd FORMS), and widens a shrub by its width factor. This pass gives
// every tree and shrub of the planting a form, and every shrub a width, so that plants that look alike (one species or
// kind, height within 7 percent, crown or width within 9 percent: a little wider than the clone check's own limits,
// tools/walk/walk.mjs LIMITS) within `radius` of each other take different forms: the form used least among those
// neighbours, ties by a seeded order. Pure and deterministic: the same planting gives the same forms.
import { hash01 } from './model.ts';

/** Forms per species and kind (the game's vegetation.gd FORMS). */
export const FORMS = 16;
/** Neighbours further apart than this (m) never share a view at the walk's 2 and 15 m poses. */
export const FORM_RADIUS = 90;
/** Look-alike limits of the pass (ratios). */
export const ALIKE = { h: 0.07, spread: 0.09 };
/** Shrub width factor range (times the kind's width). */
export const WIDEN: [number, number] = [0.8, 1.25];

export interface FormItem {
  /** species or kind */
  k: number;
  x: number;
  z: number;
  h: number;
  /** crown radius over height (trees) or the width factor (shrubs) */
  spread: number;
}

/** A seeded width factor for a shrub at (x, z). */
export function widthOf(x: number, z: number, seed = 91): number {
  const u = hash01(Math.round(x * 13), Math.round(z * 13), seed);
  return Math.round((WIDEN[0] + (WIDEN[1] - WIDEN[0]) * u) * 100) / 100;
}

const alike = (a: FormItem, b: FormItem) =>
  a.k === b.k && Math.abs(a.h / b.h - 1) <= ALIKE.h && Math.abs(a.spread / b.spread - 1) <= ALIKE.spread;

/** The forms of a list of plants (index order), each in [0, FORMS). */
export function assignForms(items: FormItem[], { forms = FORMS, radius = FORM_RADIUS, seed = 17 } = {}): number[] {
  const out = new Array<number>(items.length).fill(-1);
  const cell = radius;
  const grid = new Map<string, number[]>();
  const key = (x: number, z: number) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  // a fixed order over the ground (west to east in strips), so a tree's neighbours are mostly placed before it
  const order = items.map((_, i) => i).sort((a, b) => {
    const A = items[a] as FormItem;
    const B = items[b] as FormItem;
    return Math.floor(A.z / 40) - Math.floor(B.z / 40) || A.x - B.x || A.z - B.z;
  });
  const used = new Array<number>(forms);
  for (const i of order) {
    const it = items[i] as FormItem;
    used.fill(0);
    const cx = Math.floor(it.x / cell);
    const cz = Math.floor(it.z / cell);
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gz = cz - 1; gz <= cz + 1; gz++) {
      for (const j of grid.get(`${gx},${gz}`) ?? []) {
        const o = items[j] as FormItem;
        const d = Math.hypot(o.x - it.x, o.z - it.z);
        if (d > radius || !alike(it, o)) continue;
        // a near look-alike weighs more than a far one
        used[out[j] as number] = (used[out[j] as number] as number) + (d < radius / 3 ? 3 : 1);
      }
    }
    const start = Math.floor(hash01(Math.round(it.x * 10), Math.round(it.z * 10), seed) * forms);
    let best = start;
    for (let q = 0; q < forms; q++) {
      const f = (start + q * 7) % forms;
      if ((used[f] as number) < (used[best] as number)) best = f;
    }
    out[i] = best;
    const k = key(it.x, it.z);
    if (!grid.has(k)) grid.set(k, []);
    (grid.get(k) as number[]).push(i);
  }
  return out;
}

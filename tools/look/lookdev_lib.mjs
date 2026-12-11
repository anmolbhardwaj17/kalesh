// P2-825: the pure parts of the look-dev stage tool (tools/look/lookdev.mjs): the argument check, the camera poses
// of the five cells, the sheet layout and the photo pick. No game, no files written; unit tested in lookdev.test.mjs.

export const USAGE = `node tools/look/lookdev.mjs <asset id> [options]

Draws an asset library prop on the look-dev stage (scene lookdev, game/scenes/lookdev/) in the four fixed lights of
game/data/lookdev.json (12:00 sun, 12:00 open shade, 18:30 dusk, 22:00 under one street lamp), five cells each (four
angles at 3 m: front, three quarter east, three quarter west, back three quarter; one at 10 m), with the grey ball,
the chrome ball, the 24 patch chart and the 1.75 m figure on the stage, and the dated Delhi photo on the sheet.
One game run (shoot.mjs, the heavy lock), then the sheet:
  harness/reports/lookdev/<id>/<date>.jpg   (1600 px wide; raw shots in harness/reports/shots/lookdev_<id>_*.png)

  --photo <file>       the photo on the sheet (default: the first dated photo of the id in harness/data/reality_refs.json)
  --compare <old id>   draw a second asset on its own stage in the same run; its rows sit under the new one's
  --size w,h           the asset's width and height in metres for the framing (default: game/data/props_street.json)
  --date <YYYY-MM-DD>  the sheet's date (default: today)
  --out <file.jpg>     the sheet path (default above)
  --aim <y,d[,fov[,eye]]>  the near cells stand d m off on the ground and look up at y m, through a fov degree lens
                       when given (a tall mast's head: 8.8,5,28); eye: their eye height (default 1.6 m), level with
                       y for a square on elevation with no lens taper (a 3 by 3 stack: 4.8,10,60,4.8)
  --compare-size w,h, --compare-aim y,d[,fov[,eye]]  the same for the --compare asset (a single bay beside its
                       stack: --compare-size 3,3.2 --compare-aim 1.6,4,50,1.6)
  --light-cal          the light calibration on (game arg --light-cal=on, P2-831): the sheet says light rig: calibrated
  --sheet-only         no game run: draw the sheet again from the shots already taken

A Blender bake (P2-830, tools/assets/blender_bake.mjs) is the id <kind>__bake (the baked glb's own maps) or
<kind>__bake_<new|used|old> (with a wear state), drawn from harness/reports/blender_bake/<kind>/; old beside new:
  node tools/look/lookdev.mjs handcart__bake_used --compare handcart --light-cal
  --help               this text`;

const VALUE_FLAGS = ['photo', 'compare', 'size', 'date', 'out', 'aim', 'compare-size', 'compare-aim'];
const BOOL_FLAGS = ['sheet-only', 'help', 'light-cal'];
const ID_RE = /^[a-z0-9_]+$/;

// argv (after the script) -> {ok: true, id, photo, compare, size, date, out, sheetOnly, help} or {ok: false, error}
export function parseLookdevArgs(argv) {
  const o = { ok: true, id: null, photo: null, compare: null, size: null, date: null, out: null, aim: null, 'compare-size': null, 'compare-aim': null, sheetOnly: false, help: false, lightCal: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      const key = eq >= 0 ? a.slice(2, eq) : a.slice(2);
      if (BOOL_FLAGS.includes(key)) {
        if (eq >= 0) return { ok: false, error: `--${key} takes no value` };
        if (key === 'help') o.help = true; else if (key === 'light-cal') o.lightCal = true; else o.sheetOnly = true;
      } else if (VALUE_FLAGS.includes(key)) {
        const v = eq >= 0 ? a.slice(eq + 1) : argv[++i];
        if (v === undefined || v === '' || (eq < 0 && v.startsWith('--'))) return { ok: false, error: `--${key} needs a value` };
        o[key] = v;
      } else return { ok: false, error: `unknown flag ${a}` };
    } else if (o.id === null) o.id = a;
    else return { ok: false, error: `one asset id only (got ${o.id} and ${a})` };
  }
  if (o.help) return o;
  if (!o.id) return { ok: false, error: 'an asset id is needed' };
  for (const [k, v] of [['asset id', o.id], ['--compare', o.compare]]) if (v !== null && !ID_RE.test(v)) return { ok: false, error: `${k} "${v}" is not an id (a to z, 0 to 9, _)` };
  if (o.compare === o.id) return { ok: false, error: '--compare names the same asset' };
  // (P2-968) --compare-size and --compare-aim frame the --compare asset as --size and --aim frame the first
  for (const k of ['size', 'compare-size']) {
    if (o[k] === null) continue;
    const s = o[k].split(',').map(Number);
    if (s.length !== 2 || s.some((x) => !(x > 0) || x > 60)) return { ok: false, error: `--${k} "${o[k]}" is not w,h in metres` };
    o[k] = s;
  }
  for (const k of ['aim', 'compare-aim']) {
    if (o[k] === null) continue;
    const s = o[k].split(',').map(Number);
    if ((s.length < 2 || s.length > 4) || !(s[0] > 0 && s[0] <= 40) || !(s[1] >= 1 && s[1] <= 30) || (s.length >= 3 && !(s[2] >= 10 && s[2] <= 60)) || (s.length === 4 && !(s[3] > 0 && s[3] <= 40))) return { ok: false, error: `--${k} "${o[k]}" is not y,d[,fov[,eye]] in metres and degrees (the height the near cells look at, their distance, a narrower lens, their eye height)` };
    o[k] = s;
  }
  if ((o['compare-size'] !== null || o['compare-aim'] !== null) && o.compare === null) return { ok: false, error: '--compare-size and --compare-aim need --compare' };
  o.compareSize = o['compare-size'];
  o.compareAim = o['compare-aim'];
  delete o['compare-size'];
  delete o['compare-aim'];
  if (o.date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(o.date)) return { ok: false, error: `--date "${o.date}" is not YYYY-MM-DD` };
  if (o.out !== null && !/\.jpe?g$/i.test(o.out)) return { ok: false, error: '--out must be a .jpg' };
  return o;
}

// The vertical field of view of every cell (degrees): wide enough at 3 m for a cart, its refs and the figure.
export const FOV = 60;
export const NEAR_M = 3;
export const FAR_M = 10;
// The five cells: [id, label, azimuth from the front (degrees, + toward east), near or far].
export const VIEWS = [
  ['front', 'front', 0, 'near'],
  ['q3e', '3/4 east', 40, 'near'],
  ['q3w', '3/4 west', -40, 'near'],
  ['back', 'back 3/4', 150, 'near'],
  ['far', 'far', 25, 'far'],
];

// The camera poses of the five cells for an asset `size` [w, h] (m) standing at `origin` [x, y, z] (y: the strip top).
// The near distance is 3 m from the asset's middle, or more when the asset would not fit the frame; the far 10 m, or
// three times the near.
// (P2-1011) `mount` > 0: a ceiling fitting hung `mount` m over the stage (its top there): the near cells look at it
// from 2 m (1.6 m out, 1.2 m under it: the close range of the rules), the far cell from a standing eye on the walk
// (1.7 m) 10 m off, as a player sees it.
// (P2-1011) `aim` [y, d, fov?]: the near cells stand d m off on the ground (eye 1.6 m) and look up at y m over the
// stage, through a narrower lens when fov is given (a tall mast's head and glass: lamp_street_pole --aim 8.8,5,28).
// (P2-968) aim[3]: the near cells' eye height instead of 1.6 m (level with y: a stacked facade square on, its
// verticals parallel, not tapered by a lens looking up).
export function posesFor(size, origin = [0, 0.15, 0], mount = 0, aim = null) {
  const [w, h] = size;
  const t = Math.tan((FOV * Math.PI) / 360);
  const near = Math.max(NEAR_M, (h * 1.25) / (2 * t), w * 1.0);
  const far = Math.max(FAR_M, near * 3);
  const ty = mount > 0 ? origin[1] + mount - h / 2 : origin[1] + Math.min(Math.max(h * 0.45, 0.35), 2.0);
  return VIEWS.map(([id, label, az, kind]) => {
    const hung = mount > 0 && kind === 'near';
    const aimed = !!aim && kind === 'near';
    const d = hung ? 1.6 : aimed ? aim[1] : kind === 'near' ? near : far;
    const a = (az * Math.PI) / 180;
    const eye = aimed ? (aim[3] ?? 1.6) : mount > 0 ? (kind === 'near' ? ty - origin[1] - 1.2 : 1.7) : kind === 'near' ? Math.max(1.6, ty + 0.4) : Math.max(1.7, ty + 0.6);
    const r = (x) => Math.round(x * 1000) / 1000;
    const shown = hung ? 2 : d;
    const tyv = aimed ? origin[1] + aim[0] : ty;
    return {
      id, label: `${label} ${Math.round(shown * 10) / 10} m`, distM: r(shown),
      pos: [r(origin[0] + Math.sin(a) * d), r(origin[1] + eye), r(origin[2] + Math.cos(a) * d)],
      target: [r(origin[0]), r(tyv), r(origin[2])],
      fov: aimed && aim[2] ? aim[2] : FOV,
    };
  });
}

// The sheet: rows of lights (and, with --compare, the old asset's row under each), five cells each, a label column
// on the left, a header with the title and the photo. All in pixels, `width` wide.
export function sheetLayout({ rows, cols = 5, width = 1600, aspect = 16 / 9, labelW = 150, gap = 4, headerH = 300, captionH = 24 }) {
  if (!(rows > 0) || !(cols > 0)) throw new Error('sheetLayout: rows and cols must be positive');
  const cellW = Math.floor((width - labelW - gap * (cols + 1)) / cols);
  const cellH = Math.round(cellW / aspect);
  const top = headerH + captionH;
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) cells.push({ row: r, col: c, x: labelW + gap + c * (cellW + gap), y: top + gap + r * (cellH + gap), w: cellW, h: cellH });
  }
  const height = top + gap + rows * (cellH + gap);
  const labels = Array.from({ length: rows }, (_, r) => ({ row: r, x: 0, y: top + gap + r * (cellH + gap), w: labelW, h: cellH }));
  const captions = Array.from({ length: cols }, (_, c) => ({ col: c, x: labelW + gap + c * (cellW + gap), y: headerH, w: cellW, h: captionH }));
  return { width, height, cellW, cellH, cells, labels, captions, header: { x: 0, y: 0, w: width, h: headerH } };
}

// The photo for the sheet: the first dated reference of the id ({file, date, author, lic, title, crop}) or null.
export function photoFor(id, refs) {
  const list = (refs && refs.refs && refs.refs[id]) || [];
  return list.find((r) => r && r.file && r.date) || null;
}

// The asset's [w, h] for the framing: --size, else its row in props_street.json, else 1 by 1 m.
export function sizeFor(id, propsStreet, override = null) {
  if (override) return override;
  const it = ((propsStreet && propsStreet.items) || []).find((x) => x.id === id);
  if (it && Array.isArray(it.size) && it.size.length === 2) return it.size.map(Number);
  return [1, 1];
}

// Shot names of one run: lookdev_<asset>_<light>_<view>.
export const shotName = (asset, light, view) => `lookdev_${asset}_${light}_${view}`;

export const xmlEscape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

// (P2-830) The library kind of an asset id: a Blender bake id <kind>__bake[_<state>] names its kind.
export const BAKE_RE = /^([a-z0-9_]+?)__bake(?:_(new|used|old))?$/;
// (P2-1004) <kind>__wear_<new|used|old>: the library's Blender-made model of the kind, drawn in that wear state.
export const WEAR_RE = /^([a-z0-9_]+?)__wear_(new|used|old)$/;
// (P2-836) <kind>__kitrun_<new|used|old>: a run of the piece kit (kits.json pieces) that holds the kind, each piece its bake.
export const KITRUN_RE = /^([a-z0-9_]+?)__kitrun_(new|used|old)$/;
// (P2-1039) electric_pole__strip_<new|used|old>: the wire mass street strip (game/data/lookdev_wire_strip.json), every
// piece its bake in that state, framed by STRIP_VIEWS, judged beside the whole of add_01.
export const STRIP_RE = /^(electric_pole)__strip_(new|used|old)$/;
// (P2-1060) <kind>__stack_<new|used|old>: a storey bay's bake stacked into a facade, 3 bays across by 3 storeys
// (game/scenes/lookdev/lookdev_stack.gd), so a floor band reads as on a building.
export const STACK_RE = /^([a-z0-9_]+?)__stack_(new|used|old)$/;
export function kindOf(id) {
  const m = BAKE_RE.exec(String(id)) || WEAR_RE.exec(String(id)) || KITRUN_RE.exec(String(id)) || STRIP_RE.exec(String(id)) || STACK_RE.exec(String(id));
  return m ? m[1] : String(id);
}
/** (P2-1060) The row label of an asset on a sheet: the stack and the single bay say what they are, else new or old. */
export function rowTag(id, isNew, anyStack) {
  if (STACK_RE.test(String(id))) return { tag: 'stacked', what: `3 x 3 bays, ${STACK_RE.exec(String(id))[2]}` };
  if (anyStack) return { tag: 'one bay', what: bakeOf(id) && bakeOf(id).state ? `Blender bake, ${bakeOf(id).state}` : 'Blender bake' };
  return { tag: isNew ? 'new' : 'old', what: null };
}
export function bakeOf(id) {
  const m = BAKE_RE.exec(String(id));
  return m ? { kind: m[1], state: m[2] || '' } : null;
}

// (P2-1011) The mount height of a kind that hangs under a ceiling, from its kind script's text (PIVOT the ceiling's,
// MOUNT_Y), else 0. Pure.
export function mountOf(kindScript) {
  const src = String(kindScript || '');
  if (!/const PIVOT := "mount centre, under the ceiling"/.test(src)) return 0;
  const m = /const MOUNT_Y := ([0-9.]+)/.exec(src);
  return m ? Number(m[1]) : 3;
}

// (P2-1039) The five cells of the wire strip, round its middle pole at `origin` (its foot on the walk top; the road to
// +Z, the fronts 6.5 m behind at -Z): the pole head and its clamp bands from 3 m on the walk, the shaft's coil, riser
// and the feeder pillar from 3 m, the bays and the drops overhead from 10 m on the road, the street along from 10 m,
// and the whole strip with both fronts from 25 m across the road. [id, label, eye offset, target offset, fov].
export const STRIP_VIEWS = [
  ['head', 'pole head 3 m', [0.4, 1.6, 3.0], [0, 7.2, -0.2], 55],
  ['shaft', 'shaft 3 m', [1.6, 1.6, 2.6], [-0.6, 2.6, -0.4], 60],
  ['bays', 'bays 10 m', [6.0, 1.7, 8.4], [-5.0, 6.8, -1.5], 60],
  ['along', 'street along 10 m', [-10.0, 1.7, 3.2], [4.0, 6.2, -2.0], 60],
  ['far', 'strip 25 m', [2.0, 1.7, 25.0], [0, 6.2, -3.0], 55],
];
export function stripPoses(origin = [0, 0.15, 0.55]) {
  const r = (x) => Math.round(x * 1000) / 1000;
  return STRIP_VIEWS.map(([id, label, e, t, fov]) => ({
    id, label, distM: r(Math.hypot(e[0] - t[0], e[2] - t[2])),
    pos: [r(origin[0] + e[0]), r(origin[1] + e[1]), r(origin[2] + e[2])],
    target: [r(origin[0] + t[0]), r(origin[1] + t[1]), r(origin[2] + t[2])],
    fov,
  }));
}

// Registry rule check (P2-069): every prop kind should be one shared definition reused wherever it appears. This scan
// lists the near-duplicate definitions in the game code: the same object word (bench, lamp, railing, bin, booth, tree,
// car ...) defined as a function, a match arm or a mesh builder in more than one file. It reports, it never edits.
//   node harness/bin/reality.mjs dupes [--json]
import fs from 'node:fs';
import path from 'node:path';

/** Object words and the name parts that mean them (whole parts of a snake_case name). */
export const WORDS = {
  bench: ['bench'], bin: ['bin', 'bins', 'dustbin'], booth: ['booth', 'kiosk', 'hut', 'cabin'], lamp: ['lamp', 'lantern', 'bulkhead'],
  railing: ['railing', 'rail', 'railings', 'balustrade', 'parapet'], fence: ['fence', 'grille', 'grill'], gate: ['gate'], bollard: ['bollard', 'bollards', 'chain'],
  tree: ['tree', 'trees', 'palm'], bush: ['bush', 'shrub', 'hedge'], awning: ['awning', 'canopy'], tank: ['tank'], ac: ['ac'], stair: ['stair', 'stairs', 'steps'],
  board: ['board', 'sign', 'signs', 'flex', 'banner'], barricade: ['barricade', 'barrier'], cart: ['cart', 'thela'], kerb: ['kerb', 'curb'], pole: ['pole', 'mast'],
  car: ['car', 'hatch', 'sedan', 'suv', 'taxi', 'van'], auto: ['auto', 'rickshaw', 'erick'], two_wheeler: ['scooter', 'moto', 'bike'], wheel: ['wheel', 'wheels', 'tyre'],
  pier: ['pier', 'column', 'pillar'], shutter: ['shutter', 'shutpaint'], window: ['window'], door: ['door'], flag: ['flag'], wall: ['wall', 'walls'], person: ['person', 'people', 'figure', 'walker'],
};

const DEF = [
  /^(?:static )?func ([a-z_][a-z0-9_]*)\(/,       // a builder function
  /^\t+"([a-z][a-z0-9_]*)"(?:, "[a-z0-9_]+")*:/,   // a match arm (a kind)
];

/** The definitions in one source text: {name, line, how}. */
export function definitions(src) {
  const out = [];
  src.split('\n').forEach((l, i) => {
    for (const [k, re] of DEF.entries()) {
      const m = re.exec(l);
      if (m) out.push({ name: m[1], line: i + 1, how: k === 0 ? 'func' : 'arm' });
    }
  });
  return out;
}

/** The object words a name stands for (by its snake_case parts; leading underscores dropped). */
export function wordsOf(name) {
  if (/^_(enter|exit)_tree$|_tree$/.test(name) && !/^(tree|_tree)$/.test(name)) return [];
  const parts = name.replace(/^_+/, '').split('_');
  return Object.entries(WORDS).filter(([, ps]) => ps.some((p) => parts.includes(p))).map(([w]) => w);
}

/** Groups: word -> [{file, line, name, how}], kept only where the word is defined in 2 or more files. */
export function duplicates(files) {
  const by = {};
  for (const { file, src } of files) for (const d of definitions(src)) for (const w of wordsOf(d.name)) (by[w] ||= []).push({ file, line: d.line, name: d.name, how: d.how });
  const out = {};
  for (const [w, list] of Object.entries(by)) { const fs_ = new Set(list.map((x) => x.file)); if (fs_.size >= 2) out[w] = list; }
  return out;
}

/** The folders that build visible objects (characters, AI, camera, core and the test course are left out). */
export const SCAN_DIRS = ['game/world', 'game/scenes/standin', 'game/render', 'game/vehicles'];

/** Scans the object builders of game/ (GDScript, skipping tests, debug, tools and bench code) under root. */
export function scanGame(root) {
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!['tests', 'debug', 'bench', '.godot', 'tiles', 'test_tiles', 'tools'].includes(e.name)) walk(p); }
      else if (e.name.endsWith('.gd')) files.push({ file: path.relative(root, p).split(path.sep).join('/'), src: fs.readFileSync(p, 'utf8') });
    }
  };
  for (const d of SCAN_DIRS) if (fs.existsSync(path.join(root, d))) walk(path.join(root, d));
  return duplicates(files);
}

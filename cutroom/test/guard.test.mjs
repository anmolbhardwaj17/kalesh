// The lift guard: cutroom must stand alone. No project word or path anywhere in the package (skills/vendor is
// skipped: vendored public skills are kept as they came), and no import that climbs out of the package.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Built from parts so this file does not hold the words it looks for.
const WORDS = [['ka', 'lesh'], ['har', 'ness/'], ['ga', 'me/'], ['go', 'dot'], ['del', 'hi']].map((p) => p.join(''));
// out/: a project's made files (gitignored), which hold the absolute paths of the machine that made them.
const SKIP = new Set(['node_modules', '.git', 'out']);
const SKIP_PATHS = [path.join('skills', 'vendor')];
const BINARY = /\.(png|jpe?g|webp|gif|mp4|mov|webm|wav|mp3|ogg|flac|ttf|otf|woff2?|cube|zip)$/i;

/** Every text file under root, minus the skipped folders: relative paths. */
export function packageFiles(root) {
  const out = [];
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const r = rel ? path.join(rel, e.name) : e.name;
      if (e.isDirectory()) { if (!SKIP.has(e.name) && !SKIP_PATHS.includes(r)) walk(r); }
      else if (!BINARY.test(e.name)) out.push(r);
    }
  };
  walk('');
  return out.sort();
}

/** Hits of the project words in file names and contents: [{ file, line, word }]. */
export function projectWordHits(root) {
  const hits = [];
  const re = new RegExp(WORDS.map((w) => w.replace(/[/.]/g, '\\$&')).join('|'), 'gi');
  for (const f of packageFiles(root)) {
    for (const m of f.split(path.sep).join('/').matchAll(re)) hits.push({ file: f, line: 0, word: m[0] });
    fs.readFileSync(path.join(root, f), 'utf8').split('\n').forEach((l, i) => {
      for (const m of l.matchAll(re)) hits.push({ file: f, line: i + 1, word: m[0] });
    });
  }
  return hits;
}

/** Relative imports that resolve outside root, and bare imports of anything but node: builtins and vitest. */
export function escapingImports(root) {
  const bad = [];
  const re = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g;
  for (const f of packageFiles(root).filter((x) => /\.(mjs|js|cjs|ts)$/.test(x))) {
    for (const m of fs.readFileSync(path.join(root, f), 'utf8').matchAll(re)) {
      const spec = m[1];
      if (spec.startsWith('.')) {
        const to = path.resolve(root, path.dirname(f), spec);
        if (path.relative(root, to).startsWith('..')) bad.push({ file: f, spec });
      } else if (!spec.startsWith('node:') && spec !== 'vitest') bad.push({ file: f, spec });
    }
  }
  return bad;
}

describe('lift guard', () => {
  it('finds 0 project words or paths in the package', () => {
    const files = packageFiles(PKG);
    const hits = projectWordHits(PKG);
    console.log(`guard: ${hits.length} project words or paths in ${files.length} files of cutroom/ (skills/vendor skipped)`);
    expect(files.length).toBeGreaterThan(10);
    expect(hits.map((h) => `${h.file}:${h.line} ${h.word}`)).toEqual([]);
  });

  it('has no import that leaves the package and no runtime dependency', () => {
    expect(escapingImports(PKG)).toEqual([]);
    const pkg = JSON.parse(fs.readFileSync(path.join(PKG, 'package.json'), 'utf8'));
    expect(pkg.dependencies ?? {}).toEqual({});
  });

  it('catches a planted word in any case, in a name or a line, and skips skills/vendor', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-guard-'));
    try {
      fs.mkdirSync(path.join(tmp, 'src'));
      fs.mkdirSync(path.join(tmp, 'skills', 'vendor'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'src', 'a.mjs'), `const x = 1;\n// see ${WORDS[3].toUpperCase()} docs\n`);
      fs.writeFileSync(path.join(tmp, 'src', `${WORDS[4]}_notes.md`), 'clean\n');
      fs.writeFileSync(path.join(tmp, 'skills', 'vendor', 'x.md'), `${WORDS[0]}\n`);
      const FROM = ['fr', 'om'].join(''); // kept apart so this file's own scan does not read the plant as an import
      fs.writeFileSync(path.join(tmp, 'src', 'b.mjs'), `import x ${FROM} '../../outside.mjs';\nimport y ${FROM} 'left-pad';\n`);
      const hits = projectWordHits(tmp);
      expect(hits.map((h) => `${h.file.split(path.sep).join('/')}:${h.line}`).sort()).toEqual(['src/a.mjs:2', `src/${WORDS[4]}_notes.md:0`]);
      expect(escapingImports(tmp).map((b) => b.spec)).toEqual(['../../outside.mjs', 'left-pad']);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

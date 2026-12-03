// Scratch roots for tests (P2-1007). copyToScratch copies repo-relative files from the repo into a scratch HARNESS_ROOT;
// when the list holds harness/data/asset_library.json it also copies what the library's look-dev records point at (each
// sheet and its reader.json, lookdevFiles), so asset_library.mjs check on the scratch root sees the same files as on
// the repo. A record whose file is missing in the repo itself is not copied: the check still names it.
import fs from 'node:fs';
import path from 'node:path';
import { lookdevFiles } from './lookdev_lock_lib.mjs';

const LIB = 'harness/data/asset_library.json';

/** Copies each repo-relative path of `rels` (and the library's look-dev files) from `repo` into `root`; returns every
 * path copied. A path in `rels` that is not in the repo throws; a look-dev file missing in the repo is skipped. */
export function copyToScratch(repo, root, rels) {
  const put = (rel) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.copyFileSync(path.join(repo, rel), path.join(root, rel));
  };
  const done = [];
  for (const rel of rels) { put(rel); done.push(rel); }
  if (rels.includes(LIB)) {
    const lib = JSON.parse(fs.readFileSync(path.join(repo, LIB), 'utf8'));
    for (const rel of lookdevFiles(lib)) {
      if (done.includes(rel) || !fs.existsSync(path.join(repo, rel))) continue;
      put(rel);
      done.push(rel);
    }
  }
  return done;
}

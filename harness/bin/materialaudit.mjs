#!/usr/bin/env node
// P2-083: prints the material audit of a verify report (scenario material_audit) and writes
// harness/reports/material_audit.json.
//   node harness/bin/materialaudit.mjs [report.json]        (default harness/reports/latest.json)
//   --materials   also the table of every material seen per view (share of the frame, near detail)
// Run the audit first: node harness/bin/verify.mjs --only material_audit --no-checks
// Exit code 1 when the audit has problems the registry (game/data/materials.json) does not list as debt.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const withMaterials = args.includes('--materials');
const file = args.find((a) => !a.startsWith('--')) || path.join(ROOT, 'harness/reports/latest.json');
const report = JSON.parse(fs.readFileSync(file, 'utf8'));
const sc = report.scenarios && report.scenarios.material_audit;
if (!sc || !sc.summary || !sc.summary.audit) {
  console.error(`${file} holds no material_audit run (node harness/bin/verify.mjs --only material_audit --no-checks)`);
  process.exit(2);
}
const audit = sc.summary.audit;
const group = (list) => {
  const by = new Map();
  for (const p of list) {
    const k = `${p.kind}|${p.material}|${p.why}`;
    if (!by.has(k)) by.set(k, { kind: p.kind, material: p.material, id: p.id, why: p.why, mesh: p.mesh, node: p.node, pos: p.pos, views: [] });
    by.get(k).views.push(p.view);
  }
  return [...by.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.material.localeCompare(b.material));
};
const problems = group(audit.problems);
const debt = group(audit.debt);
const line = (p) => `  ${p.kind.padEnd(13)} ${p.material}${p.id ? ` (${p.id})` : ''}\n      ${p.why}\n      mesh ${p.mesh}, node ${p.node}\n      at ${JSON.stringify(p.pos)} in ${[...new Set(p.views)].join(', ')}`;
console.log(`material audit: ${Object.keys(audit.views).length} views, ${problems.length} problems, ${debt.length} debt items (${report.commit || 'no commit'})`);
if (problems.length) {
  console.log('\nPROBLEMS (fail the build):');
  for (const p of problems) console.log(line(p));
}
if (debt.length) {
  console.log('\nDEBT (listed in game/data/materials.json with its follow-up):');
  for (const p of debt) console.log(`  ${p.kind.padEnd(13)} ${p.material} (${p.id}): ${p.why}  [${[...new Set(p.views)].length} views]`);
}
if (withMaterials) {
  for (const [name, v] of Object.entries(audit.views)) {
    console.log(`\n${name}  (blocks ${v.blocks}, sky ${v.sky}, mixed ${v.mixed})`);
    for (const m of v.materials) {
      console.log(`  ${(m.share * 100).toFixed(1).padStart(5)}%  near ${String(m.near).padStart(5)}  detail ${m.near ? m.detail.toFixed(4) : '   -  '}  ${m.exempt ? 'exempt ' : ''}${m.id || '(unregistered)'}  ${m.material}`);
    }
  }
}
const outFile = path.join(ROOT, 'harness/reports/material_audit.json');
fs.writeFileSync(outFile, JSON.stringify({ at: report.finishedAt, commit: report.commit, ok: problems.length === 0, problems, debt, views: audit.views }, null, 1));
console.log(`\n${problems.length ? 'MATERIAL AUDIT: FAIL' : 'MATERIAL AUDIT: OK'}  (${path.relative(ROOT, outFile)})`);
process.exit(problems.length ? 1 : 0);

#!/usr/bin/env node
// Car converter (P2-566): a car download that is not a GLB (.fbx, .obj with its .mtl, .blend, .gltf, or a .zip/.rar
// holding one, plus texture archives beside it) into one GLB with embedded textures in assets_inbox/vehicles_raw, the
// object hierarchy kept, metres, Y up. Blender (background, tools/vehicles/convert_blender.py) imports and exports;
// this script unpacks, picks the model, checks the result with gltf-transform and reports by name each missing texture
// and a size off the car's sheet (never fixed quietly). The body intake then takes the GLB as any other
// (node tools/vehicles/build.mjs --body <id>, after a parts map tools/vehicles/bodies/<id>.parts.json).
//   node tools/vehicles/convert.mjs <file> [--length <m> | --sheet <body id>] [--scale <f>] [--textures <x>]... [--drop <re>] [--out <glb>]
//   node tools/vehicles/convert.mjs --help     (the full usage; a wrong flag prints it and exits 2)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';
import { cleanName, expectedSize, fbxIsAscii, judge, kindOf, mayWrite, notes, outPath, parseArgs, pickModel, sizeOf, textureArchives, unpackCommands, unpackDir, USAGE, UsageError } from './convert_lib.mjs';
import { rawPath } from './body/map.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '../..');
const PY = path.join(HERE, 'convert_blender.py');
const MARK = 'kalesh_convert';

function blenderBin() {
  if (process.env.KALESH_BLENDER) return process.env.KALESH_BLENDER;
  for (const p of ['/opt/homebrew/bin/blender', '/Applications/Blender.app/Contents/MacOS/Blender', '/usr/local/bin/blender'])
    if (fs.existsSync(p)) return p;
  return 'blender';
}

function has(tool) {
  return spawnSync('/bin/sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).status === 0;
}

/** Unpacks an archive beside itself (never deletes it); answers the folder or throws a named reason. */
function unpack(archive) {
  const dir = unpackDir(archive);
  fs.mkdirSync(dir, { recursive: true });
  const tried = [];
  for (const [tool, args] of unpackCommands(archive, dir)) {
    if (!has(tool)) { tried.push(`${tool} (not installed)`); continue; }
    const r = spawnSync(tool, args, { encoding: 'utf8', maxBuffer: 64 << 20 });
    if (r.status === 0 && walk(dir).length) {
      console.log(`unpacked ${path.basename(archive)} with ${tool} into ${dir}`);
      return dir;
    }
    tried.push(`${tool} (${(r.stderr || r.stdout || '').trim().split('\n').pop() || 'exit ' + r.status})`);
  }
  throw new Error(`cannot_unpack:${path.basename(archive)}: tried ${tried.join('; ')}${kindOf(archive).ext === '.rar' ? '. Install unar (brew install unar) or unpack it by hand beside the file' : ''}`);
}

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.isFile()) out.push({ path: p, size: fs.statSync(p).size });
  }
  return out;
}

/** The converter's mark in a GLB's asset extras (read from the JSON chunk only). */
function isOurs(glb) {
  try {
    const fd = fs.openSync(glb, 'r');
    const head = Buffer.alloc(20);
    fs.readSync(fd, head, 0, 20, 0);
    const len = head.readUInt32LE(12);
    const json = Buffer.alloc(len);
    fs.readSync(fd, json, 0, len, 20);
    fs.closeSync(fd);
    return !!JSON.parse(json.toString('utf8')).asset?.extras?.[MARK];
  } catch {
    return false;
  }
}

function findInput(f) {
  if (fs.existsSync(f)) return path.resolve(f);
  const r = rawPath(f);
  if (fs.existsSync(r)) return r;
  throw new UsageError(`no such file: ${f} (looked here and in assets_inbox/vehicles_raw)`);
}

function sheetOf(id) {
  const f = path.join(ROOT, 'game/data/vehicles/platform/bodies', `${id}.json`);
  if (!fs.existsSync(f)) throw new UsageError(`--sheet ${id}: no body file ${path.relative(ROOT, f)}`);
  return JSON.parse(fs.readFileSync(f, 'utf8')).sheet;
}

/** gltf-transform look at the written GLB: parts, textures, size; stamps the converter's mark into asset extras. */
async function check(glb, mark) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(glb);
  const root = doc.getRoot();
  let tris = 0;
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
    const idx = p.getIndices();
    tris += (idx ? idx.getCount() : p.getAttribute('POSITION').getCount()) / 3;
  }
  const mats = root.listMaterials();
  const textured = mats.filter((m) => m.getBaseColorTexture()).length;
  const b = getBounds(root.listScenes()[0]);
  const size = b.max.map((v, i) => +(v - b.min[i]).toFixed(3));
  const asset = root.getAsset();
  asset.extras = { ...(asset.extras || {}), [MARK]: mark };
  await io.write(glb, doc);
  return {
    nodes: root.listNodes().length, parts: root.listNodes().filter((n) => n.getMesh()).length, meshes: root.listMeshes().length,
    tris: Math.round(tris), materials: mats.length, textured, textures: root.listTextures().length,
    size_xyz: size, mb: +(fs.statSync(glb).size / 1048576).toFixed(1),
  };
}

export async function main(argv) {
  let o;
  try {
    o = parseArgs(argv);
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    console.error(`convert: ${e.message}\n${USAGE}`);
    return 2;
  }
  if (o.help) { console.log(USAGE); return 0; }
  let input, expected, out;
  try {
    input = findInput(o.files[0]);
    const k = kindOf(input).kind;
    if (!k) throw new UsageError(`${path.basename(input)}: not a model or archive (.fbx .obj .blend .gltf .glb .zip .rar)`);
    if (k === 'gltf' && input.toLowerCase().endsWith('.glb')) throw new UsageError(`${path.basename(input)} is already a GLB: the intake takes it as it is`);
    expected = expectedSize(o, o.sheet ? sheetOf(o.sheet) : null);
    out = outPath(input, o);
    const w = mayWrite(out, { exists: fs.existsSync(out), ours: fs.existsSync(out) && isOurs(out) }, o);
    if (!w.ok && !o.dry) throw new UsageError(w.why);
  } catch (e) {
    console.error(`convert: ${e.message}`);
    return 2;
  }
  try {
    let model = input;
    const texDirs = [];
    if (kindOf(input).kind === 'archive') {
      const dir = unpack(input);
      model = pickModel(walk(dir), o);
      texDirs.push(dir);
      // archives inside the download (a Textures.zip next to the model) hold its textures: unpacked once, one level
      for (const f of walk(dir).filter((x) => kindOf(x.path).kind === 'archive')) texDirs.push(unpack(f.path));
    }
    texDirs.push(path.dirname(model), path.dirname(input));
    const siblings = fs.readdirSync(path.dirname(input)).map((f) => path.join(path.dirname(input), f));
    for (const a of textureArchives(input, siblings)) texDirs.push(unpack(a));
    for (const t of o.textures) {
      const p = path.resolve(t);
      if (!fs.existsSync(p)) throw new Error(`textures_not_found:${t}`);
      texDirs.push(fs.statSync(p).isDirectory() ? p : unpack(p));
    }
    const kind = kindOf(model).kind;
    if (kind === 'fbx') {
      const head = Buffer.alloc(32);
      const fd = fs.openSync(model, 'r');
      fs.readSync(fd, head, 0, 32, 0);
      fs.closeSync(fd);
      if (fbxIsAscii(head)) throw new Error(`ascii_fbx:${path.basename(model)} is an ASCII FBX, which Blender cannot import: use the download's .obj or .blend, or save it as binary FBX (Autodesk FBX Converter)`);
    }
    console.log(`convert ${path.basename(input)}${model !== input ? ` (model ${path.relative(path.dirname(input), model)})` : ''} -> ${o.dry ? '(dry run)' : out}`);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-convert-'));
    const tmpOut = path.join(tmp, `${cleanName(path.basename(out, '.glb'))}.glb`);
    const job = { input: model, kind, output: tmpOut, report: path.join(tmp, 'report.json'), tex_dirs: [...new Set(texDirs)], scale: o.scale || null, drop: o.drop || null, dry: o.dry };
    fs.writeFileSync(path.join(tmp, 'job.json'), JSON.stringify(job));
    // --disable-autoexec: a downloaded .blend never runs its own scripts or drivers; the system Python env stays off
    const args = ['--background', '--factory-startup', '--disable-autoexec', ...(kind === 'blend' ? [model] : []), '--python-exit-code', '1', '--python', PY, '--', path.join(tmp, 'job.json')];
    const t0 = Date.now();
    const r = spawnSync(blenderBin(), args, { encoding: 'utf8', maxBuffer: 256 << 20 });
    if (r.status !== 0 || !fs.existsSync(job.report)) {
      const tail = `${r.stdout || ''}\n${r.stderr || ''}`.trim().split('\n').slice(-25).join('\n');
      throw new Error(`blender_failed (exit ${r.status}${r.error ? ', ' + r.error.message : ''}):\n${tail}`);
    }
    const report = JSON.parse(fs.readFileSync(job.report, 'utf8'));
    const problems = judge(report, expected);
    const size = sizeOf(report.bounds);
    console.log(`  blender ${report.blender}: ${report.objects} objects (${report.meshes} meshes, ${report.root_count} roots), ${report.materials} materials, images ok ${report.images.ok.length} packed ${report.images.packed.length} relinked ${report.images.relinked.length} missing ${report.images.missing.length}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    if (size) console.log(`  size ${size.length} x ${size.width} x ${size.height} m (length x width x height)${expected ? `, ${expected.from}: ${expected.length} m long` : ''}`);
    for (const n of notes(report)) console.log(`  note: ${n}`);
    if (!o.dry) {
      const licence = [...new Set(texDirs)].flatMap((d) => fs.readdirSync(d)).filter((f) => /licen[cs]e|readme|credit|copyright/i.test(f));
      const stats = await check(tmpOut, { tool: 'tools/vehicles/convert.mjs', source: path.basename(input), model: path.basename(model), blender: report.blender, problems, licence_files: licence });
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.copyFileSync(tmpOut, out);
      console.log(`  glb: ${stats.parts} parts (${stats.nodes} nodes, ${stats.meshes} meshes), ${stats.tris} triangles, ${stats.materials} materials (${stats.textured} with a colour texture), ${stats.textures} textures, ${stats.size_xyz.join(' x ')} m (x y z, Y up), ${stats.mb} MB`);
      if (licence.length) console.log(`  licence files: ${licence.join(', ')} (put the credit in the parts map's source block)`);
      console.log(`  wrote ${out}`);
    }
    fs.rmSync(tmp, { recursive: true, force: true });
    for (const p of problems) console.log(`  PROBLEM ${p}`);
    if (problems.length) console.log(`convert: ${problems.length} problem(s)${o.dry ? '' : ', the GLB is written for a look'}${o.keepGoing ? ' (--keep-going)' : ''}`);
    return problems.length && !o.keepGoing ? 3 : 0;
  } catch (e) {
    console.error(`convert: FAILED ${e.message}`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  process.exit(await main(process.argv.slice(2)));
}

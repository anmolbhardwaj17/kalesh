// The style pack's parts and where each lives. A pack is a folder; by default every part sits in it (text.json, the
// font and card files beside it, sounds.json, looks/, music/). An optional <style>/pack.json points a part elsewhere,
// so a project can keep one source for a file another tool also reads (its text styles, its font folder, its music):
//   {
//     "text":   "../data/text_styles.json",   the text styles file (kind textstyles)          default <style>/text.json
//     "fonts":  "../fonts",                   the folder the text styles' font files are in   default the text file's folder
//     "images": "cards",                      the folder the text styles' card images are in  default the text file's folder
//     "sounds": "sounds.json",                the sound map (ids to files, relative to it)    default <style>/sounds.json
//     "looks":  "looks",                      the looks folder (<id>.json and their LUTs)     default <style>/looks
//     "music":  "../music",                   the music folder (a config's own music wins)    default <style>/music
//     "rules":  ["../RULES.md"]               the house rule files the pack follows (each must exist)
//   }
// Paths are relative to the style folder. stylePack(dir) resolves them: { dir, file, text, fonts, images, sounds, looks,
// music, rules, errors }; an error names its field. The folders a pointer names must exist; a missing default is fine.
import fs from 'node:fs';
import path from 'node:path';
import { validate, formatErrors } from './schemas.mjs';

export const PACK_FILE = 'pack.json';
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };

/** The resolved parts of the style pack in dir. */
export function stylePack(dir) {
  const out = { dir, file: null, raw: null, errors: [] };
  const file = dir ? path.join(dir, PACK_FILE) : null;
  let raw = {};
  if (file && fs.existsSync(file)) {
    out.file = file;
    try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { out.errors.push(`style pack: ${file} does not parse: ${e.message.split('\n')[0]}`); raw = {}; }
    const v = validate('stylepack', raw);
    if (!v.ok) { out.errors.push(...formatErrors('style pack', v.errors)); raw = {}; }
    out.raw = raw;
  }
  const at = (p) => path.resolve(dir || '.', p);
  out.text = raw.text ? at(raw.text) : path.join(dir || '.', 'text.json');
  const textDir = path.dirname(out.text);
  out.fonts = raw.fonts ? at(raw.fonts) : textDir;
  out.images = raw.images ? at(raw.images) : textDir;
  out.sounds = raw.sounds ? at(raw.sounds) : path.join(dir || '.', 'sounds.json');
  out.looks = raw.looks ? at(raw.looks) : path.join(dir || '.', 'looks');
  out.music = raw.music ? at(raw.music) : path.join(dir || '.', 'music');
  out.rules = (raw.rules || []).map(at);
  if (raw.text && !isFile(out.text)) out.errors.push(`style pack: text no file at ${raw.text}`);
  for (const k of ['fonts', 'images', 'looks', 'music']) if (raw[k] && !isDir(out[k])) out.errors.push(`style pack: ${k} no folder at ${raw[k]}`);
  if (raw.sounds && !isFile(out.sounds)) out.errors.push(`style pack: sounds no file at ${raw.sounds}`);
  (raw.rules || []).forEach((r, i) => { if (!isFile(out.rules[i])) out.errors.push(`style pack: rules[${i}] no file at ${r}`); });
  return out;
}

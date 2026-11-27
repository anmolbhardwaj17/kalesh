// P2-511 pass cache: the module loader hook of track.mjs. Appends the URL of every module the pass loads to the log
// file (the hooks run on the loader thread, so they write their own file).
import fs from 'node:fs';

let log = '';

export function initialize(data) {
  log = data?.log ?? '';
}

export async function load(url, context, next) {
  if (log && url.startsWith('file:')) fs.appendFileSync(log, `${url}\n`);
  return next(url, context);
}

// A new piece: <pieces>/<id>/piece.json, the tracked record of a piece. It holds the format id and a copy of the
// row's stage list taken when the piece was made, so a later change to the row does not move a piece in flight.
//   { "id", "format", "format_title", "untested", "made", "stages": [...], "shapes": [...], "length_s", "brief": "brief.json" }
// The showrunner writes brief.json next to it at the treatment stage; the board walks the stages from here.
import fs from 'node:fs';
import path from 'node:path';

export const PIECE_ID = /^[a-z0-9][a-z0-9_-]*$/;
export const PIECE_FILE = 'piece.json';

/** The piece record for an id and a format row. */
export function pieceRecord(id, row, made = new Date().toISOString()) {
  return {
    id,
    format: row.id,
    format_title: row.title,
    untested: Boolean(row.untested),
    made,
    stages: [...row.stages],
    shapes: row.shapes.map((s) => s.size),
    length_s: row.length_s,
    brief: 'brief.json',
  };
}

/** Makes the piece folder; throws with the reason on a bad id or a folder that is already there. */
export function makePiece(piecesDir, id, row) {
  if (!PIECE_ID.test(id)) throw new Error(`piece id must match ${PIECE_ID.source}, got ${JSON.stringify(id)}`);
  const dir = path.join(piecesDir, id);
  if (fs.existsSync(dir)) throw new Error(`piece ${id} is already there: ${dir}`);
  fs.mkdirSync(dir, { recursive: true });
  const record = pieceRecord(id, row);
  const file = path.join(dir, PIECE_FILE);
  fs.writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
  return { dir, file, record };
}

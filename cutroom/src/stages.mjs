// The stages of a piece: who runs each one, the one file it must write, the stages it reads and how its file is checked.
// A format row lists the stages it runs (src/schemas.mjs STAGES order); the board adds fix (once, after a critic fail)
// and ends at ready, or shelved after a second critic fail.
//   STAGE_DEFS[stage]        { who, file | plates, kind, inputs, job, run }
//     who      a crew role (crew/roles.json) or "producer" (runs a command, no agent)
//     inputs   the stages whose files this stage reads; only the ones the piece runs count. A file older than any
//              of its inputs is stale
//   outputPath(stage, ctx)   where the file lives: <pieces>/<id>/<file>, plates manifests in <output>/plates/
//   checkOutput(stage, doc, ctx)  [{ path, message }]: the schema of its kind, then that it belongs to this piece
// Round 2 (the fix round) writes its verdicts beside round 1's: preflight_2.json and critic_2.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from './schemas.mjs';
import { validateSchema } from './schema.mjs';
import { validateBrief } from './formats.mjs';

export const PRODUCER = 'producer';
/** Stages whose file is a verdict. A maker never writes one. */
export const VERDICTS = ['preflight', 'critic'];
export const FIX = 'fix';
export const ROLES_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'crew', 'roles.json');

export const STAGE_DEFS = {
  treatment: { who: 'showrunner', file: 'brief.json', kind: 'brief', inputs: [], job: 'Write brief.json: the idea in one sentence, the hook (frame 0 and the first 2 s), the structure on the track, what lands on the drop, the candidate lines and the chosen one.' },
  scout: { who: PRODUCER, file: 'scout.json', kind: 'scout', inputs: ['treatment'], run: (c) => ['scout', '--piece', c.id] },
  plan: { who: 'dp', file: 'plan.json', kind: 'plan', inputs: ['treatment', 'scout'], job: 'Write plan.json from the scout stills and their numbers: the line through the piece, each shot with lens, move, light, blocking and why it exists.' },
  previs: { who: PRODUCER, plates: 'previs', kind: 'plates', inputs: ['plan'], run: (c) => ['capture', '--piece', c.id, '--level', 'previs', '--shape', c.shape] },
  animatic: { who: 'editor', file: 'animatic.json', kind: 'edit', inputs: ['treatment', 'plan', 'previs'], job: 'Write animatic.json, an edit list with "stage": "animatic": the rough cut on the previs plates, on the beat. Picture only.' },
  plates: { who: PRODUCER, plates: 'final', kind: 'plates', inputs: ['plan', 'animatic'], run: (c) => ['capture', '--piece', c.id, '--level', 'final', '--shape', c.shape] },
  edit: { who: 'editor', file: 'edit.json', kind: 'edit', inputs: ['treatment', 'plan', 'animatic', 'plates'], job: 'Write edit.json, the cut on the final plates, from the animatic. Picture only.' },
  sound: { who: 'sound', file: 'sound.json', kind: 'sound', inputs: ['treatment', 'edit'], job: 'Write sound.json, the cue sheet: the music edit, the bed, hits on cuts, whooshes, the riser into the drop, the one silence.' },
  finish: { who: 'finisher', file: 'delivery.json', kind: 'delivery', inputs: ['treatment', 'scout', 'edit', 'sound'], job: 'Write delivery.json: one look, the titles, the end card, the masters per platform, the cover and the caption.' },
  preflight: { who: PRODUCER, file: 'preflight.json', kind: 'preflight', inputs: ['treatment', 'finish'], run: (c) => ['check', c.id, '--write'] },
  critic: { who: 'critic', file: 'critic.json', kind: 'critic', inputs: ['treatment', 'finish', 'preflight'], job: 'Write critic.json: judge only the output; a time or frame on every fault, then pass or fail.' },
  fix: { who: 'showrunner', file: 'fix.json', kind: 'fix', inputs: ['treatment', 'preflight', 'critic'], job: 'Write fix.json from the critic\'s notes: each line names the stage to redo and what to change. The fix round runs once; a second critic fail shelves the piece.' },
};

/** The file of a stage in a round: round 2 verdicts are written beside round 1's. */
export function fileName(stage, round = 1) {
  const d = STAGE_DEFS[stage];
  if (round === 2 && VERDICTS.includes(stage)) return d.file.replace(/\.json$/, '_2.json');
  return d.file;
}

/** Where a stage's file lives. ctx: { pieceDir, output, id, shape }. */
export function outputPath(stage, ctx, round = 1) {
  const d = STAGE_DEFS[stage];
  if (d.plates) return path.join(ctx.output, 'plates', `${ctx.id}_${d.plates}_${ctx.shape}.json`);
  return path.join(ctx.pieceDir, fileName(stage, round));
}

const SMALL = {
  scout: {
    type: 'object',
    required: ['kind', 'piece', 'log', 'clips'],
    properties: {
      kind: { const: 'scout' },
      piece: { type: 'string' },
      log: { type: 'string', minLength: 1 },
      clips: { type: 'array', minItems: 1, items: { type: 'string' } },
    },
  },
  plates: {
    type: 'object',
    required: ['kind', 'piece', 'level', 'shape', 'plates'],
    properties: {
      kind: { const: 'plates' },
      piece: { type: 'string' },
      level: { enum: ['previs', 'final'] },
      shape: { type: 'string' },
      plates: { type: 'array', minItems: 1, items: { type: 'object' } },
    },
  },
  preflight: {
    type: 'object',
    additionalProperties: false,
    required: ['kind', 'piece', 'verdict', 'checks'],
    properties: {
      kind: { const: 'preflight' },
      piece: { type: 'string' },
      made: { type: 'string' },
      verdict: { enum: ['pass', 'fail'] },
      checks: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['id', 'pass'],
          properties: { id: { type: 'string', minLength: 1 }, pass: { type: 'boolean' }, stage: { type: 'string' }, value: {}, limit: {}, note: { type: 'string' }, case: { type: 'string', minLength: 1 } },
        },
      },
    },
  },
  critic: {
    type: 'object',
    additionalProperties: false,
    required: ['kind', 'piece', 'verdict', 'notes'],
    properties: {
      kind: { const: 'critic' },
      piece: { type: 'string' },
      verdict: { enum: ['pass', 'fail'] },
      scores: { type: 'object' },
      notes: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['at', 'note'],
          properties: { at: { type: 'string', minLength: 1 }, note: { type: 'string', minLength: 3 } },
        },
      },
    },
  },
  fix: {
    type: 'object',
    additionalProperties: false,
    required: ['kind', 'piece', 'redo'],
    properties: {
      kind: { const: 'fix' },
      piece: { type: 'string' },
      redo: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['stage', 'note'],
          properties: { stage: { type: 'string' }, note: { type: 'string', minLength: 3 } },
        },
      },
    },
  },
};

/** Stages a fix list may send back: every stage the piece runs but the verdicts and the fix itself. */
export const redoable = (stages) => stages.filter((s) => !VERDICTS.includes(s) && s !== FIX);

/** The errors of a stage's file. ctx: { id, rows (format rows), shape, stages }. */
export function checkOutput(stage, doc, ctx) {
  const d = STAGE_DEFS[stage];
  if (d.kind === 'brief') {
    const r = validateBrief(doc, ctx.rows);
    if (!r.ok) return r.errors;
    return doc.id === ctx.id ? [] : [{ path: 'id', message: `must be the piece id ${ctx.id}, got ${doc.id}` }];
  }
  const errors = SMALL[d.kind] ? validateSchema(SMALL[d.kind], doc) : validate(d.kind, doc).errors;
  if (errors.length) return errors;
  if (doc.piece !== ctx.id) return [{ path: 'piece', message: `must be the piece id ${ctx.id}, got ${doc.piece}` }];
  const e = [];
  if (stage === 'animatic' && doc.stage !== 'animatic') e.push({ path: 'stage', message: `must be animatic, got ${doc.stage ?? '(none)'}` });
  if (stage === 'edit' && doc.stage === 'animatic') e.push({ path: 'stage', message: 'is animatic: the edit stage writes the cut' });
  if (d.plates && doc.level !== d.plates) e.push({ path: 'level', message: `must be ${d.plates}, got ${doc.level}` });
  if (d.plates && doc.shape !== ctx.shape) e.push({ path: 'shape', message: `must be ${ctx.shape}, got ${doc.shape}` });
  if (stage === 'preflight') {
    const failed = doc.checks.filter((c) => !c.pass).length;
    if ((failed > 0) !== (doc.verdict === 'fail')) e.push({ path: 'verdict', message: `is ${doc.verdict} but ${failed} check${failed === 1 ? '' : 's'} failed` });
  }
  if (stage === 'critic' && doc.verdict === 'fail' && !doc.notes.length) e.push({ path: 'notes', message: 'a fail names at least one fault with its time or frame' });
  if (stage === FIX) {
    const ok = redoable(ctx.stages);
    doc.redo.forEach((r, i) => { if (!ok.includes(r.stage)) e.push({ path: `redo[${i}].stage`, message: `must be a stage this piece runs (${ok.join(', ')}), got ${r.stage}` }); });
  }
  return e;
}

/** The crew rows: { roles: { <id>: { title, agent, skills, never } } }. */
export function loadRoles(file = ROLES_FILE) {
  return JSON.parse(fs.readFileSync(file, 'utf8')).roles;
}

/** The package folder, and the prefix a role's agent takes once synced into a project (bin/sync-agents.mjs). */
export const PACKAGE_DIR = path.resolve(path.dirname(ROLES_FILE), '..');
export const AGENT_PREFIX = 'cutroom-';

/** A role's agent: { name (the synced agent's name), file (the package file, absolute) }, or null when it has none. */
export function agentOf(role, roles = loadRoles()) {
  const r = roles[role];
  if (!r || !r.agent) return null;
  return { name: `${AGENT_PREFIX}${role}`, file: path.join(PACKAGE_DIR, r.agent) };
}

// Stage panels that retire by themselves (P2-223). harness/data/stages.json lists the stages (grey test, golden street, ...).
// A stage is open until every one of its tasks is done or skipped AND its sign-off is recorded in state.json. The dashboard
// shows the first open stage's panel on Overview; a finished stage folds to one line in Map health and the next open stage
// takes its place. Pure functions, no file access except loadStages. Record a sign-off with `task.mjs stagesignoff <id> "<words>"`.
import fs from 'node:fs';

const CLOSED = new Set(['done', 'skipped']);
const byNum = (id) => String(id).split('-').map((x) => (/^\d+$/.test(x) ? x.padStart(5, '0') : x)).join('-');

/** The stages of a stages.json path ([] when the file is missing). A row needs an id; the rest has defaults. */
export function loadStages(file) {
  let data;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return []; }
  return (Array.isArray(data?.stages) ? data.stages : []).filter((s) => s && typeof s.id === 'string' && s.id)
    .map((s) => ({ panel: 'tasks', tasks: [], signoff: null, ...s, label: s.label || s.id }));
}

/** The tasks of a stage: the listed ids (any status) plus open tasks whose title matches openTitle, in id order. Ids that are not in the backlog come back as `missing`. */
export function stageTasks(stage, tasks) {
  const want = new Set(stage.tasks || []);
  // P2-263: ids the owner moved to another task (stage.carried.tasks, carried by stage.carried.by) never count for the stage.
  const carried = new Set(stage.carried?.tasks || []);
  const re = stage.openTitle ? new RegExp(stage.openTitle, 'i') : null;
  const list = (tasks || []).filter((t) => !carried.has(t.id) && (want.has(t.id) || (re && !CLOSED.has(t.status) && re.test(t.title || ''))))
    .map((t) => ({ id: t.id, title: t.title, status: t.status, priority: t.priority ?? null }))
    .sort((a, b) => byNum(a.id).localeCompare(byNum(b.id)));
  const have = new Set(list.map((t) => t.id));
  return { list, missing: [...want].filter((id) => !have.has(id)) };
}

/** One stage's state: { id, label, panel, open (count), total, missing, allDone, signed, signedAt, quote, state, line, ... }.
 *  state is 'retired' (all done and signed, or all done and no sign-off needed), 'awaiting_signoff' (all done, not signed) or 'open'.
 *  A stage with no tasks at all is open (nothing proves it finished); a missing task id keeps it open. */
export function stageState(stage, tasks, state) {
  const { list, missing } = stageTasks(stage, tasks);
  const open = list.filter((t) => !CLOSED.has(t.status));
  const allDone = list.length > 0 && open.length === 0 && missing.length === 0;
  const sig = stage.signoff ? state?.[stage.signoff] || null : null;
  const needsSignoff = !!stage.signoff;
  const signed = needsSignoff ? !!sig : true;
  const st = allDone && signed ? 'retired' : allDone ? 'awaiting_signoff' : 'open';
  const date = sig?.at ? String(sig.at).slice(0, 10) : null;
  return {
    id: stage.id, label: stage.label, panel: stage.panel, blurb: stage.blurb || '', signoffWords: stage.signoffWords || stage.label.toLowerCase(),
    tasks: list, missing, total: list.length, open: open.length, allDone, needsSignoff, signed: needsSignoff ? signed : null,
    signedAt: sig?.at || null, quote: sig?.quote || null, state: st,
    line: st === 'retired' ? `${stage.label}: passed${needsSignoff ? `, signed ${date || 'on record'}` : ''}` : null,
  };
}

/** What the dashboard needs: { current, queued, retired, all }. current = the first stage that is not retired (the Overview panel);
 *  queued = the open stages after it; retired = the folded lines for Map health, in list order. */
export function stagePanels(stages, tasks, state) {
  const all = (stages || []).map((s) => stageState(s, tasks, state));
  const live = all.filter((s) => s.state !== 'retired');
  return { current: live[0] || null, queued: live.slice(1), retired: all.filter((s) => s.state === 'retired'), all };
}

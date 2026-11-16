// The Rules tab list (P2-219): every rule of harness/data/rules.json as one compact row for the dashboard, enforced ones too,
// so the tab can filter by status and class and search. Pure: no file access.
const files = (r) => (Array.isArray(r.src) ? r.src : []);
const srcText = (s) => (s.file ? `${String(s.file).split('/').pop()}:${s.line}` : s.ref || '');

export function ruleRow(r) {
  return {
    id: r.id,
    text: String(r.text || ''),
    class: r.class || 'other',
    scope: r.scope || '',
    status: r.status,
    task: r.task || null,
    checks: Array.isArray(r.enforced_by) ? r.enforced_by : [],
    judgedBy: r.judged_by || null,
    lastCaught: r.last_caught || null,
    note: r.note || null,
    src: files(r).map(srcText).filter(Boolean),
  };
}

// The /api/rules payload: the registry summary (counts, pending by task) plus every rule, and the class names with their words.
export function rulesPayload(summary, reg) {
  const { open, ...rest } = summary;
  return { ...rest, classes: reg.classes || {}, all: (reg.rules || []).map(ruleRow) };
}

// JSON as the hand-made data files of game/data are laid out (P2-335): objects one key a line, arrays of numbers
// (or of such arrays) on one line ([1.917, 1.48, 4.662], [[-2.2, 0.6], [0, 0.9]]), two space indents, a closing newline. The body
// intake rewrites a body file this way, so its diff is only what changed.
// a scalar, or an array of numbers (or of such arrays): strings in an array go one a line, as the files have them
const isNum = (v) => v === null || typeof v === 'number' || typeof v === 'boolean' || (Array.isArray(v) && v.every(isNum));
const isPlain = (v) => v === null || typeof v !== 'object' || (Array.isArray(v) && v.every(isNum));
const inline = (v) => (Array.isArray(v) ? `[${v.map(inline).join(', ')}]` : JSON.stringify(v));

export function pretty(v, ind = '') {
  if (isPlain(v)) return inline(v);
  const next = ind + '  ';
  if (Array.isArray(v)) return `[\n${v.map((x) => next + pretty(x, next)).join(',\n')}\n${ind}]`;
  const keys = Object.keys(v);
  if (!keys.length) return '{}';
  return `{\n${keys.map((k) => `${next}${JSON.stringify(k)}: ${pretty(v[k], next)}`).join(',\n')}\n${ind}}`;
}

/**
 * A top-level key of a JSON file's text set to a value, the rest of the text untouched (a hand-made file keeps its own
 * layout): the key's lines are replaced when it is there (two space indent, as the files have it), else it is added
 * before the closing brace.
 */
export function setTopKey(text, key, value) {
  const lines = text.replace(/\s*$/, '').split('\n');
  const head = `  ${JSON.stringify(key)}: `;
  const body = head + pretty(value, '  ');
  const i = lines.findIndex((l) => l.startsWith(head));
  if (i < 0) {
    const last = lines.length - 1;
    lines[last - 1] = lines[last - 1].replace(/,?$/, ',');
    lines.splice(last, 0, body);
    return lines.join('\n') + '\n';
  }
  // the key's value ends at the next line with a two space indent that starts a key or closes the object
  let j = i;
  if (/[{[]$/.test(lines[i].trim())) {
    while (j + 1 < lines.length && !/^ {2}[}\]]/.test(lines[j + 1])) j++;
    j++;
  }
  const comma = /,\s*$/.test(lines[j]);
  lines.splice(i, j - i + 1, body + (comma ? ',' : ''));
  return lines.join('\n') + '\n';
}

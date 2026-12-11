// A small JSON Schema validator: the subset the cutroom schemas use, no dependency.
// Keywords: type, required, properties, additionalProperties, items, minItems, maxItems, uniqueItems, enum, const,
// minimum, maximum, exclusiveMinimum, exclusiveMaximum, minLength, maxLength, pattern, $ref (#/$defs/<name>), $defs,
// anyOf (the errors of the closest branch: one whose type fits the value, then the one with the fewest errors).
// Extra keyword: "x-refuse" on a property schema forbids the property with its own message
// (the edit list uses it to say cuts are derived, never typed).
// Every error names the field as a path: shots[2].lens.focal_mm.

const typeOf = (v) => {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
  return typeof v;
};

const typeOk = (want, v) => {
  const got = typeOf(v);
  if (want === got) return true;
  if (want === 'number' && got === 'integer') return true;
  return false;
};

const join = (base, key) => (typeof key === 'number' ? `${base}[${key}]` : base ? `${base}.${key}` : key);

function resolveRef(root, ref) {
  const m = /^#\/\$defs\/(.+)$/.exec(ref);
  if (!m || !root.$defs || !root.$defs[m[1]]) throw new Error(`schema: unknown $ref ${ref}`);
  return root.$defs[m[1]];
}

function walk(root, schema, value, at, errors) {
  if (schema.$ref) schema = resolveRef(root, schema.$ref);
  const field = at || '(root)';
  if (schema.anyOf) {
    const tries = schema.anyOf.map((s) => {
      const sub = s.$ref ? resolveRef(root, s.$ref) : s;
      const errs = [];
      walk(root, sub, value, at, errs);
      const wants = sub.type === undefined ? null : Array.isArray(sub.type) ? sub.type : [sub.type];
      return { errs, fits: !wants || wants.some((w) => typeOk(w, value)) };
    });
    if (!tries.some((t) => t.errs.length === 0)) {
      const best = [...tries].sort((a, b) => Number(b.fits) - Number(a.fits) || a.errs.length - b.errs.length)[0];
      errors.push(...best.errs);
    }
  }
  if (schema.type !== undefined) {
    const wants = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!wants.some((w) => typeOk(w, value))) {
      errors.push({ path: field, message: `must be ${wants.join(' or ')}, got ${typeOf(value)}` });
      return;
    }
  }
  if (schema.const !== undefined && JSON.stringify(value) !== JSON.stringify(schema.const)) {
    errors.push({ path: field, message: `must be ${JSON.stringify(schema.const)}` });
  }
  if (schema.enum && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) {
    errors.push({ path: field, message: `must be one of ${schema.enum.map((e) => JSON.stringify(e)).join(', ')}, got ${JSON.stringify(value)}` });
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push({ path: field, message: `must be at least ${schema.minimum}, got ${value}` });
    if (schema.maximum !== undefined && value > schema.maximum) errors.push({ path: field, message: `must be at most ${schema.maximum}, got ${value}` });
    if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) errors.push({ path: field, message: `must be above ${schema.exclusiveMinimum}, got ${value}` });
    if (schema.exclusiveMaximum !== undefined && value >= schema.exclusiveMaximum) errors.push({ path: field, message: `must be below ${schema.exclusiveMaximum}, got ${value}` });
  }
  if (typeof value === 'string') {
    const n = [...value].length;
    if (schema.minLength !== undefined && n < schema.minLength) errors.push({ path: field, message: `must have at least ${schema.minLength} characters, got ${n}` });
    if (schema.maxLength !== undefined && n > schema.maxLength) errors.push({ path: field, message: `must have at most ${schema.maxLength} characters, got ${n}` });
    if (schema.pattern !== undefined && !new RegExp(schema.pattern, 'u').test(value)) errors.push({ path: field, message: `must match ${schema.pattern}, got ${JSON.stringify(value)}` });
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push({ path: field, message: `must have at least ${schema.minItems} items, got ${value.length}` });
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push({ path: field, message: `must have at most ${schema.maxItems} items, got ${value.length}` });
    if (schema.uniqueItems) {
      const seen = new Set();
      value.forEach((v, i) => {
        const k = JSON.stringify(v);
        if (seen.has(k)) errors.push({ path: join(at, i), message: `repeats an earlier item ${k}` });
        seen.add(k);
      });
    }
    if (schema.items) value.forEach((v, i) => walk(root, schema.items, v, join(at, i), errors));
  }
  if (typeOf(value) === 'object') {
    const props = schema.properties || {};
    for (const key of schema.required || []) {
      if (!(key in value)) errors.push({ path: join(at, key), message: 'is required' });
    }
    for (const [key, v] of Object.entries(value)) {
      const sub = props[key];
      if (sub && sub['x-refuse']) { errors.push({ path: join(at, key), message: sub['x-refuse'] }); continue; }
      if (sub) walk(root, sub, v, join(at, key), errors);
      else if (schema.additionalProperties === false) errors.push({ path: join(at, key), message: 'is not a known field' });
      else if (typeof schema.additionalProperties === 'object') walk(root, schema.additionalProperties, v, join(at, key), errors);
    }
  }
}

/** Validates value against schema. Returns a list of { path, message }; empty when valid. */
export function validateSchema(schema, value) {
  const errors = [];
  walk(schema, schema, value, '', errors);
  return errors;
}

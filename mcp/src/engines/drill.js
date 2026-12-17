// Drill Designer engine: loads the browser modules of tt-exercises-vis
// (engines/drill, see scripts/build-engines.sh) into a sandbox with a tiny
// document stub and serializes the SVG they draw.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../engines/drill');
const MODULES = ['i18n', 'notation', 'geometry', 'resolver', 'replies', 'sequence', 'examples', 'renderer'];

function makeElement(namespaceURI, tagName) {
  return {
    namespaceURI,
    tagName,
    attrs: {},
    children: [],
    style: {},
    textContent: '',
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return Object.hasOwn(this.attrs, k) ? this.attrs[k] : null; },
    appendChild(c) { this.children.push(c); return c; },
  };
}

function escapeXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Serializes the stub element tree the renderer builds (attributes, children, text). */
export function serialize(el) {
  const attrs = Object.entries(el.attrs).map(([k, v]) => ` ${k}="${escapeXml(v)}"`).join('');
  const inner = el.children.map(serialize).join('') + (el.textContent ? escapeXml(el.textContent) : '');
  return inner ? `<${el.tagName}${attrs}>${inner}</${el.tagName}>` : `<${el.tagName}${attrs}/>`;
}

/** One sandbox per language: i18n keeps the language as module state. */
function load(lang) {
  const ctx = {
    navigator: { language: lang },
    localStorage: { getItem: () => null, setItem: () => {} },
    document: {
      createElementNS: (ns, name) => makeElement(ns, name),
      createElement: (name) => makeElement(null, name),
      documentElement: { setAttribute() {} },
      querySelectorAll: () => [],
      dispatchEvent() {},
      title: '',
    },
    CustomEvent: function CustomEvent() {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const m of MODULES) {
    vm.runInContext(fs.readFileSync(path.join(DIR, `${m}.js`), 'utf8'), ctx, { filename: `${m}.js` });
  }
  return ctx.TTV;
}

const sandboxes = new Map();
function ttv(lang) {
  if (!sandboxes.has(lang)) sandboxes.set(lang, load(lang));
  return sandboxes.get(lang);
}

function errorOf(T, res, where) {
  return {
    ...where,
    code: res.code,
    message: T.i18n.error(res.code, res.arg, res.suggestion),
    suggestion: res.suggestion || null,
  };
}

/**
 * Checks a drill without drawing it.
 * input: { rows: [{a, b?}] } or { sequence: {a, b?} }, language 'de' | 'en'.
 * Returns { valid, errors: [{row?, player?, code, message, suggestion}] }.
 */
export function checkDrill({ rows, sequence, language = 'de' }) {
  const T = ttv(language);
  const errors = [];
  if (sequence) {
    const v = T.sequence.validate(sequence.a || '', sequence.b || '');
    if (!v.valid) errors.push(errorOf(T, v, {}));
  } else {
    (rows || []).forEach((row, i) => {
      for (const [player, cell] of [['A', row.a], ['B', row.b]]) {
        const v = T.notation.validateCell(cell || '');
        if (!v.valid) errors.push(errorOf(T, v, { row: i + 1, player }));
      }
    });
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Draws a drill the same way the Drill Designer does.
 * Returns { svg, rows, warnings, errors }; svg is null when nothing can be drawn.
 */
export function renderDrill({ rows, sequence, multiball = false, language = 'de' }) {
  const T = ttv(language);
  const check = checkDrill({ rows, sequence, language });
  if (!check.valid) return { svg: null, steps: 0, warnings: [], errors: check.errors };

  let parsed;
  let groups = null;
  if (sequence) {
    const built = T.sequence.build(sequence.a || '', sequence.b || '');
    parsed = built.rows;
    groups = built.groups.length ? built.groups : null;
  } else {
    parsed = [];
    (rows || []).forEach((row, i) => {
      const a = T.notation.parseCell(row.a || '');
      const b = multiball ? { type: 'empty' } : T.notation.parseCell(row.b || '');
      if (a.type === 'empty' && b.type === 'empty') return;
      parsed.push({ a, b, src: i });
    });
  }
  if (parsed.length === 0) return { svg: null, steps: 0, warnings: [], errors: [] };

  const res = T.resolver.resolveWithIssues(parsed, {
    inferReplies: Boolean(sequence) && !multiball,
    repeatGroups: groups,
  });
  const opts = multiball ? { multiball: true, feeder: 'B' } : {};
  if (groups) opts.repeatGroups = groups;
  const root = T.renderer.render(res.rows, opts);
  // The app draws on a white card; standalone (chat clients, dark themes) it needs its own background.
  root.setAttribute('style', 'background:#ffffff');
  const svg = serialize(root);

  const warnings = (res.issues || []).map((is) => ({
    row: parsed[is.row] && parsed[is.row].src !== undefined ? parsed[is.row].src + 1 : null,
    player: is.player,
    message: T.i18n.originWarn(is.got, is.expected),
  }));
  return { svg, steps: res.rows.length, warnings, errors: [] };
}

/** The example drills of the Drill Designer in one language. */
export function drillExamples(language = 'de') {
  const T = ttv(language);
  return T.examples.EXAMPLES.map((ex, i) => ({
    name: T.i18n.exampleName(i),
    multiball: Boolean(ex.multiball),
    rows: (language === 'en' && ex.rowsEn ? ex.rowsEn : ex.rows).map((r) => ({ a: r.a || '', b: r.b || '' })),
  }));
}

/** The notation reference (README of the Drill Designer) as Markdown. */
export function drillNotation(language = 'de') {
  return fs.readFileSync(path.join(DIR, `notation.${language === 'en' ? 'en' : 'de'}.md`), 'utf8');
}

// League play in Lower Saxony: the glossary and the deadlines that /spielbetrieb/ shows, read from
// the same JSON files (written by scripts/glossar.py and scripts/fristen.py). SPIELBETRIEB_DIR points
// at site/spielbetrieb (mounted read-only in the container).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = process.env.SPIELBETRIEB_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '../../site/spielbetrieb');
export const SPIELBETRIEB_URL = 'https://tt.flocksserver.de/spielbetrieb/';
export const GLOSSARY_URL = `${SPIELBETRIEB_URL}glossar/`;
export const SCOPE = 'The WO (Wettspielordnung of the DTTB) applies in all of Germany. The AB (Ausführungsbestimmungen) are those of the TTVN, the table tennis association of Lower Saxony (Niedersachsen): they and all deadlines here apply only in Lower Saxony. Explanations are summaries, not the rule text; only the original text is binding.';

const cache = new Map();
function load(file) {
  if (!cache.has(file)) cache.set(file, JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8')));
  return cache.get(file);
}

const fold = (s) => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFKD').replace(/[̀-ͯ]/g, '');

/** Terms matching the query, best first: name, alias, explanation, paragraph. */
export function lookupTerms({ query, origin, limit = 5 }) {
  const data = load('glossar.json');
  const byId = new Map(data.terms.map((t) => [t.id, t]));
  const q = fold(query.trim());
  const rank = (t) => {
    const name = fold(t.begriff);
    if (name === q || t.aliase.some((a) => fold(a) === q)) return 0;
    if (name.startsWith(q)) return 1;
    if (name.includes(q)) return 2;
    if (t.aliase.some((a) => fold(a).includes(q))) return 3;
    if (t.fundstellen.some((f) => fold(f).startsWith(q))) return 4;
    if (fold(t.erklaerung).includes(q)) return 5;
    return -1;
  };
  const hits = data.terms.filter((t) => !origin || t.herkunft === origin)
    .map((t) => [rank(t), t]).filter(([r]) => r >= 0)
    .sort((a, b) => a[0] - b[0] || a[1].begriff.length - b[1].begriff.length);
  return {
    stand: data.stand,
    total: hits.length,
    terms: hits.slice(0, limit).map(([, t]) => ({
      term: t.begriff,
      kind: t.art,
      origin: t.herkunft,
      scope: t.herkunft === 'AB' ? 'Lower Saxony only (TTVN)' : 'nationwide (DTTB)',
      explanation: t.erklaerung,
      aliases: t.aliase,
      paragraphs: t.fundstellen,
      related: Object.fromEntries(Object.entries(t.beziehungen)
        .map(([label, ids]) => [label, ids.map((id) => byId.get(id)?.begriff).filter(Boolean)])),
      url: `${GLOSSARY_URL}#b-${t.id}`,
    })),
  };
}

const iso = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
const md = (y, s) => new Date(Date.UTC(y, Number(s.slice(0, 2)) - 1, Number(s.slice(3, 5))));

/** Next (or running) occurrence of a deadline on or after `from` (UTC date). */
export function nextOccurrence(f, from) {
  if (f.termine) {
    const d = f.termine.map((s) => new Date(`${s}T00:00Z`)).find((x) => x >= from);
    return d ? { start: d, end: d } : null;
  }
  for (const y of [from.getUTCFullYear() - 1, from.getUTCFullYear(), from.getUTCFullYear() + 1]) {
    const start = md(y, f.von);
    let end = f.bis ? md(y, f.bis) : start;
    if (end < start) end = md(y + 1, f.bis);
    if (end >= from) return { start, end };
  }
  return null;
}

/** Deadlines that run or start within `days` from `from` (ISO date, default today). */
export function upcomingDeadlines({ group, from, days = 60 }) {
  const data = load('fristen.json');
  const start = from ? new Date(`${from}T00:00Z`) : new Date(`${iso(new Date())}T00:00Z`);
  const until = new Date(start.getTime() + days * 864e5);
  const items = data.fristen.filter((f) => !group || f.gruppe === group)
    .map((f) => ({ f, occ: nextOccurrence(f, start) }))
    .filter(({ occ }) => occ && occ.start <= until)
    .sort((a, b) => a.occ.start - b.occ.start || a.occ.end - b.occ.end);
  return {
    stand: data.stand,
    from: iso(start),
    until: iso(until),
    deadlines: items.map(({ f, occ }) => ({
      start: iso(occ.start),
      end: iso(occ.end),
      addressee: f.rolle,
      group: f.gruppe,
      title: f.titel,
      deadline: f.frist,
      ...(f.wenn ? { when: f.wenn } : {}),
      ...(f.folge ? { consequence: f.folge } : {}),
      ...(f.zustaendig ? { responsible: f.zustaendig } : {}),
      paragraph: f.fundstelle,
    })),
    calendars: data.kalender.map((k) => ({ addressee: k.rolle || 'all', url: `${SPIELBETRIEB_URL}ics/${k.file}` })),
  };
}

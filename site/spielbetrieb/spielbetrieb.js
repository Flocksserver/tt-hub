// Deadlines of league play in Lower Saxony (WO of the DTTB + AB of the TTVN), from fristen.json
// (scripts/fristen.py). Every deadline recurs each season; movable ones (Karfreitag) list their days.

const lang = () => window.TTShell?.getLang() ?? (document.documentElement.lang === "en" ? "en" : "de");
const t = (de, en) => (lang() === "en" ? en : de);

const GROUPS = [
  { id: "", de: "Alle", en: "All" },
  { id: "verein", de: "Verein", en: "Club" },
  { id: "verband", de: "Verbände", en: "Associations" },
  { id: "veranstalter", de: "Veranstalter", en: "Organisers" },
  { id: "hinweis", de: "Hinweise", en: "Notes" },
];
const SHORT = { "Deutscher Tischtennis-Bund (DTTB)": "DTTB" };
const ROLE_EN = { Verein: "Club", Verband: "Association", Veranstalter: "Organiser", "": "All deadlines",
  "Deutscher Tischtennis-Bund (DTTB)": "DTTB" };

const DAY = 864e5;
let data = null;
let group = "";

const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const md = (y, s) => new Date(y, Number(s.slice(0, 2)) - 1, Number(s.slice(3, 5)));
const fmt = (d, opts) => d.toLocaleDateString(lang() === "en" ? "en-GB" : "de-DE", opts);

/** Next (or running) occurrence of a deadline: { start, end } as dates. */
function next(f, from = today()) {
  if (f.termine) {
    const d = f.termine.map((s) => new Date(`${s}T00:00`)).find((d) => d >= from);
    return d && { start: d, end: d };
  }
  for (const y of [from.getFullYear() - 1, from.getFullYear(), from.getFullYear() + 1]) {
    const start = md(y, f.von);
    let end = f.bis ? md(y, f.bis) : start;
    if (end < start) end = md(y + 1, f.bis);            // range over the turn of the year
    if (end >= from) return { start, end };
  }
  return null;
}

function when({ start, end }) {
  if (+start === +end) return fmt(start, { day: "numeric", month: "long" });
  return `${fmt(start, { day: "numeric", month: start.getMonth() === end.getMonth() ? undefined : "long" })}–${fmt(end, { day: "numeric", month: "long" })}`;
}

function relative({ start, end }) {
  const now = today();
  if (end < now) return t("vorbei", "passed");
  if (start <= now && now <= end) return t(`läuft bis ${fmt(end, { day: "numeric", month: "long" })}`, `open until ${fmt(end, { day: "numeric", month: "long" })}`);
  const days = Math.round((start - now) / DAY);
  if (days === 0) return t("heute", "today");
  if (days === 1) return t("morgen", "tomorrow");
  return t(`in ${days} Tagen`, `in ${days} days`);
}

/** Link to a paragraph of the rules page: "WO H 2.1.2" -> regelwerk/#WO-H-2.1.2 */
const ruleLink = (ref, cls) => {
  const a = document.createElement("a");
  a.className = cls ?? "";
  a.href = `regelwerk/#${ref.trim().replace(/\s*\((\d+)\)$/, "--$1").replace(/\s+/g, "-")}`;
  a.textContent = ref;
  return a;
};
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function details(f) {
  const dl = el("dl", "facts");
  for (const [key, de, en] of [["frist", "Frist laut Text", "Deadline as written"], ["wenn", "Wenn", "When"],
    ["folge", "Folge bei Verstoß", "If missed"], ["zustaendig", "Zuständig", "Responsible"], ["fundstelle", "Fundstelle", "Source"]]) {
    if (!f[key]) continue;
    const dd = el("dd", null, key === "fundstelle" ? null : f[key]);
    if (key === "fundstelle") dd.append(ruleLink(f[key]));
    dl.append(el("dt", null, t(de, en)), dd);
  }
  return dl;
}

function item(f, occ) {
  const li = el("li", `deadline g-${f.gruppe}${occ.end < today() ? " is-past" : ""}`);
  const date = el("div", "d-date");
  date.append(el("strong", null, when(occ)), el("span", null, relative(occ)));
  const body = el("details", "d-body");
  const sum = el("summary");
  sum.append(el("span", "d-role", f.rolle === "Hinweis" ? t("Hinweis", "Note") : SHORT[f.rolle] ?? f.rolle), el("span", "d-title", f.titel));
  if (f.fundstelle) sum.append(ruleLink(f.fundstelle, "d-src"));
  body.append(sum, details(f));
  li.append(date, body);
  return li;
}

function renderNext() {
  const list = document.getElementById("next");
  const items = data.fristen.map((f) => ({ f, occ: next(f) })).filter((x) => x.occ)
    .sort((a, b) => a.occ.end - b.occ.end).slice(0, 3);
  list.replaceChildren(...items.map(({ f, occ }) => item(f, occ)));
}

function renderCalendars() {
  const base = new URL("ics/", location.href);
  const list = document.getElementById("calendars");
  list.replaceChildren(...data.kalender.map((k) => {
    const https = new URL(k.file, base).href;
    const webcal = https.replace(/^https?:/, "webcal:");
    const li = el("li", "calendar");
    const name = k.rolle ? (lang() === "en" ? ROLE_EN[k.rolle] ?? k.rolle : SHORT[k.rolle] ?? k.rolle) : t("Alle Fristen", "All deadlines");
    const head = el("div");
    head.append(el("strong", null, name), el("span", "tt-muted", t(`${k.count} Termine`, `${k.count} dates`)));
    const actions = el("div", "tt-actions");
    const a = (href, label, cls = "tt-btn tt-btn--sm") => { const x = el("a", cls, label); x.href = href; return x; };
    actions.append(
      a(webcal, t("Abonnieren", "Subscribe"), "tt-btn tt-btn--sm tt-btn--primary"),
      a(`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`, "Google"),
      a(https, ".ics"),
    );
    li.append(head, actions);
    return li;
  }));
}

function renderFilters() {
  const box = document.getElementById("filters");
  box.replaceChildren(...GROUPS.map((g) => {
    const b = el("button", "tt-chip", g[lang()]);
    b.type = "button";
    b.setAttribute("aria-pressed", String(g.id === group));
    b.addEventListener("click", () => { group = g.id; renderFilters(); renderMonths(); });
    return b;
  }));
}

function renderMonths() {
  const from = new Date(today().getFullYear(), today().getMonth(), 1);
  const until = new Date(from.getFullYear() + 1, from.getMonth(), 1);
  const rows = data.fristen.filter((f) => !group || f.gruppe === group)
    .map((f) => ({ f, occ: next(f, from) })).filter((x) => x.occ && x.occ.start < until)
    .sort((a, b) => a.occ.start - b.occ.start || a.occ.end - b.occ.end);
  const months = new Map();
  for (const r of rows) {
    const key = `${r.occ.start.getFullYear()}-${r.occ.start.getMonth()}`;
    if (!months.has(key)) months.set(key, { date: r.occ.start, rows: [] });
    months.get(key).rows.push(r);
  }
  const out = [...months.values()].map(({ date, rows }) => {
    const sec = el("section", "month");
    sec.append(el("h3", null, fmt(date, { month: "long", year: "numeric" })));
    const ol = el("ol", "month-list");
    ol.append(...rows.map(({ f, occ }) => item(f, occ)));
    sec.append(ol);
    return sec;
  });
  document.getElementById("months").replaceChildren(...(out.length ? out : [el("p", "tt-muted", t("Keine Fristen.", "No deadlines."))]));
}

function renderStand() {
  const d = new Date(`${data.stand}T00:00`);
  document.getElementById("stand").textContent = t(
    `Automatisch aus WO und AB ausgelesen, Stand ${fmt(d, { day: "numeric", month: "long", year: "numeric" })}. Ohne Gewähr: Fehler beim Auslesen sind möglich.`,
    `Read automatically from WO and AB, as of ${fmt(d, { day: "numeric", month: "long", year: "numeric" })}. No guarantee: reading errors are possible.`);
}

function render() {
  if (!data) return;
  renderNext(); renderCalendars(); renderFilters(); renderMonths(); renderStand();
}

data = await (await fetch("fristen.json")).json();
render();
window.addEventListener("tt-lang", render);

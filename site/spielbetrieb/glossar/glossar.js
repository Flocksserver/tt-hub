// Glossary of league play: concepts of the WO (DTTB) and the AB of the TTVN (Lower Saxony) from
// ../glossar.json (scripts/glossar.py). Search, filters and links between related terms; #b-<id>
// deep-links to a term.

const lang = () => window.TTShell?.getLang() ?? (document.documentElement.lang === "en" ? "en" : "de");
const t = (de, en) => (lang() === "en" ? en : de);

const KINDS = {
  Vorgang: ["Vorgang", "Procedure"], Struktur: ["Struktur", "Structure"], Veranstaltung: ["Veranstaltung", "Event"],
  Dokument: ["Dokument", "Document"], Organisation: ["Organisation", "Organisation"], Status: ["Status", "Status"],
  Wertung: ["Wertung", "Scoring"], Ort_Material: ["Ort & Material", "Venue & equipment"], Mannschaft: ["Mannschaft", "Team"],
  Funktion: ["Funktion", "Role"], Sanktion: ["Sanktion", "Penalty"],
};
const kindLabel = (k) => (KINDS[k] ?? [k, k])[lang() === "en" ? 1 : 0];

let data, byId;
const state = { q: "", origin: "", kind: "" };

const fold = (s) => s.toLowerCase().replace(/ß/g, "ss").normalize("NFKD").replace(/[̀-ͯ]/g, "");
const letter = (s) => { const c = fold(s)[0] ?? "#"; return /[a-z]/.test(c) ? c.toUpperCase() : "#"; };
const ruleLink = (ref) => {
  const a = document.createElement("a");
  a.href = `../regelwerk/#${ref.trim().replace(/\s*\((\d+)\)$/, "--$1").replace(/\s+/g, "-")}`;
  a.textContent = ref;
  return a;
};
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function origin(term) {
  return term.herkunft === "AB"
    ? el("span", "badge badge--ab", t("AB · nur Niedersachsen", "AB · Lower Saxony only"))
    : el("span", "badge", t("WO · bundesweit", "WO · nationwide"));
}

function entry(term) {
  const art = el("article", "term");
  art.id = `b-${term.id}`;
  const head = el("header");
  head.append(el("h3", null, term.begriff), el("span", "kind", kindLabel(term.art)), origin(term));
  art.append(head, el("p", "text", term.erklaerung));
  if (term.aliase.length) art.append(el("p", "aliases", `${t("Auch", "Also")}: ${term.aliase.join(" · ")}`));
  const rel = Object.entries(term.beziehungen);
  if (rel.length || term.fundstellen.length) {
    const more = el("details", "more");
    more.append(el("summary", null, t("Fundstellen und Zusammenhänge", "Sources and related terms")));
    const dl = el("dl", "facts");
    if (term.fundstellen.length) {
      const dd = el("dd", "src links");
      dd.append(...term.fundstellen.map(ruleLink));
      dl.append(el("dt", null, t("Fundstellen", "Sources")), dd);
    }
    for (const [label, ids] of rel) {
      const dd = el("dd", "links");
      for (const id of ids) {
        const other = byId.get(id);
        if (!other) continue;
        const a = el("a", null, other.begriff);
        a.href = `#b-${id}`;
        dd.append(a);
      }
      dl.append(el("dt", null, label), dd);
    }
    more.append(dl);
    art.append(more);
  }
  return art;
}

function rank(term, q) {
  const name = fold(term.begriff);
  if (name.startsWith(q)) return 0;
  if (name.includes(q)) return 1;
  if (term.aliase.some((a) => fold(a).includes(q))) return 2;
  if (fold(term.erklaerung).includes(q)) return 3;
  if (term.fundstellen.some((f) => fold(f).includes(q))) return 4;
  return -1;
}

function renderList() {
  const q = fold(state.q.trim());
  let terms = data.terms.filter((x) => (!state.origin || x.herkunft === state.origin) && (!state.kind || x.art === state.kind));
  if (q) terms = terms.map((x) => [rank(x, q), x]).filter(([r]) => r >= 0).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  document.getElementById("count").textContent = t(`${terms.length} von ${data.terms.length} Begriffen`, `${terms.length} of ${data.terms.length} terms`);
  const list = document.getElementById("list");
  const az = document.getElementById("az");
  if (q) {
    az.hidden = true;
    list.replaceChildren(...(terms.length ? terms.map(entry) : [el("p", "tt-muted", t("Kein Begriff gefunden.", "No term found."))]));
    return;
  }
  const groups = new Map();
  for (const x of terms) {
    const l = letter(x.begriff);
    if (!groups.has(l)) groups.set(l, []);
    groups.get(l).push(x);
  }
  az.hidden = groups.size < 2;
  az.replaceChildren(...[...groups.keys()].map((l) => { const a = el("a", null, l); a.href = `#az-${l}`; return a; }));
  list.replaceChildren(...[...groups].map(([l, xs]) => {
    const sec = el("section", "letter");
    const h = el("h2", null, l);
    h.id = `az-${l}`;
    sec.append(h, ...xs.map(entry));
    return sec;
  }));
}

function chips(boxId, options, key) {
  const box = document.getElementById(boxId);
  box.replaceChildren(...options.map(([value, label]) => {
    const b = el("button", "tt-chip", label);
    b.type = "button";
    b.setAttribute("aria-pressed", String(state[key] === value));
    b.addEventListener("click", () => { state[key] = state[key] === value && value ? "" : value; renderFilters(); renderList(); });
    return b;
  }));
}

function renderFilters() {
  chips("origins", [["", t("Alle", "All")], ["WO", t("WO · bundesweit", "WO · nationwide")], ["AB", t("AB · nur Niedersachsen", "AB · Lower Saxony only")]], "origin");
  const counts = new Map();
  for (const x of data.terms) counts.set(x.art, (counts.get(x.art) ?? 0) + 1);
  chips("kinds", [["", t("Alle Arten", "All kinds")], ...[...counts].sort((a, b) => b[1] - a[1]).map(([k]) => [k, kindLabel(k)])], "kind");
}

function showTarget() {
  const m = location.hash.match(/^#b-(.+)$/);
  if (!m || !byId.has(m[1])) return;
  let node = document.getElementById(`b-${m[1]}`);
  if (!node) { Object.assign(state, { q: "", origin: "", kind: "" }); document.getElementById("q").value = ""; renderFilters(); renderList(); node = document.getElementById(`b-${m[1]}`); }
  node.scrollIntoView({ block: "start" });
  node.classList.remove("flash"); void node.offsetWidth; node.classList.add("flash");
}

function render() {
  if (!data) return;
  const q = document.getElementById("q");
  q.placeholder = t("Begriff suchen, z. B. Sperrvermerk, Ersatzspieler, WO H 4", "Search, e.g. Sperrvermerk, Ersatzspieler, WO H 4");
  renderFilters(); renderList();
  const d = new Date(`${data.stand}T00:00`).toLocaleDateString(lang() === "en" ? "en-GB" : "de-DE", { day: "numeric", month: "long", year: "numeric" });
  document.getElementById("stand").textContent = t(
    `${data.terms.length} Begriffe, automatisch aus WO und AB erschlossen, Stand ${d}. Ohne Gewähr.`,
    `${data.terms.length} terms, extracted automatically from WO and AB, as of ${d}. No guarantee.`);
}

data = await (await fetch("../glossar.json")).json();
byId = new Map(data.terms.map((x) => [x.id, x]));
const qs = new URLSearchParams(location.search).get("q");
if (qs) { state.q = qs; document.getElementById("q").value = qs; }
render();
showTarget();
document.getElementById("q").addEventListener("input", (e) => { state.q = e.target.value; renderList(); });
window.addEventListener("hashchange", showTarget);
window.addEventListener("tt-lang", () => { render(); });

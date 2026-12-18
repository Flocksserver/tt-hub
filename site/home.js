// TT-Hub start page: live tournament planner, drill composer, command palette.
// Everything runs in the browser; links open the tools set up, without any names in them.

// The tools live on the hub under /turnier/ and /training/; a local preview links to the live hub.
const TOOLS = ["localhost", "127.0.0.1"].includes(location.hostname) ? "https://tt.flocksserver.de/" : `${location.origin}/`;
const MATCH_GENERATOR = `${TOOLS}turnier/`;
const DRILL_DESIGNER = `${TOOLS}training/`;

const lang = () => window.TTShell?.getLang() ?? (document.documentElement.lang === "en" ? "en" : "de");
const t = (de, en) => (lang() === "en" ? en : de);

const TITLES = {
  de: "TT-Hub – Werkzeuge für Tischtennis-Vereine",
  en: "TT-Hub – Tools for table tennis clubs",
};

// ---- Links into the tools carry the language -------------------------------
const appLinks = [...document.querySelectorAll("a[data-app]")].map((a) => ({ a, de: a.getAttribute("href") }));
function syncLinks() {
  document.title = TITLES[lang()];
  for (const { a, de } of appLinks) {
    const url = new URL(lang() === "en" && a.dataset.hrefEn ? a.dataset.hrefEn : de, TOOLS);
    url.searchParams.set("lang", lang());
    a.href = url.href;
  }
}

// ---- Tournament planner -----------------------------------------------------
const planner = document.getElementById("planner");
const viz = document.getElementById("roundViz");
const readout = document.getElementById("readout");

function clampInput(input) {
  const min = Number(input.min), max = Number(input.max);
  const v = Math.round(Number(input.value));
  const value = Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min;
  input.value = value;
  return value;
}

/** One round: how many tables play doubles or singles and how many sit out. */
export function roundOf(type, players, tables) {
  if (type === "singles") {
    const singles = Math.min(tables, Math.floor(players / 2));
    return { doubles: 0, singles, bye: players - 2 * singles };
  }
  const doubles = Math.min(tables, Math.floor(players / 4));
  const rest = players - 4 * doubles;
  const singles = Math.min(tables - doubles, Math.floor(rest / 2));
  return { doubles, singles, bye: rest - 2 * singles };
}

function plannerValues() {
  const f = planner.elements;
  return {
    type: f.type.value,
    players: clampInput(f.players),
    tables: clampInput(f.tables),
    rounds: clampInput(f.rounds),
  };
}

function renderPlanner() {
  const v = plannerValues();
  const r = roundOf(v.type, v.players, v.tables);
  const MAX = 12;
  const parts = [];
  const tables = [...Array(r.doubles).fill(4), ...Array(r.singles).fill(2)];
  for (const n of tables.slice(0, MAX)) {
    parts.push(`<span class="rv-table${n === 2 ? " single" : ""}">${'<span class="rv-dot"></span>'.repeat(n)}</span>`);
  }
  if (tables.length > MAX) parts.push(`<span class="rv-more">+${tables.length - MAX}</span>`);
  if (r.bye > 0) {
    parts.push(`<span class="rv-bye">${'<span class="rv-dot"></span>'.repeat(Math.min(r.bye, 8))}${r.bye > 8 ? ` +${r.bye - 8}` : ""} ${t("Pause", "bye")}</span>`);
  }
  viz.innerHTML = parts.join("");

  const free = v.tables - r.doubles - r.singles;
  const what = [];
  if (r.doubles) what.push(`<b>${r.doubles}</b> ${t(r.doubles === 1 ? "Doppel" : "Doppel", r.doubles === 1 ? "doubles match" : "doubles matches")}`);
  if (r.singles) what.push(`<b>${r.singles}</b> ${t("Einzel", r.singles === 1 ? "singles match" : "singles matches")}`);
  let text = `${t("Pro Runde", "Each round")}: ${what.join(", ") || "–"}. `;
  text += r.bye === 0
    ? t("Alle spielen.", "Everybody plays.")
    : t(`${r.bye} ${r.bye === 1 ? "setzt" : "setzen"} aus, reihum verteilt.`, `${r.bye} sit${r.bye === 1 ? "s" : ""} out, in turn.`);
  if (free > 0) text += " " + t(`${free} ${free === 1 ? "Tisch bleibt" : "Tische bleiben"} frei.`, `${free} table${free === 1 ? "" : "s"} free.`);
  readout.innerHTML = text;
}

planner.addEventListener("input", renderPlanner);
planner.addEventListener("change", renderPlanner);
planner.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-step]");
  if (!btn) return;
  const input = btn.parentElement.querySelector("input");
  input.value = Number(input.value) + Number(btn.dataset.step);
  clampInput(input);
  renderPlanner();
});
planner.addEventListener("submit", (e) => {
  e.preventDefault();
  const v = plannerValues();
  const url = new URL(MATCH_GENERATOR);
  url.search = new URLSearchParams({
    type: v.type, players: v.players, rounds: v.rounds, tables: v.tables,
    uneven: "all_play", lang: lang(),
  });
  location.href = url.href;
});

// ---- Drill composer ---------------------------------------------------------
const composer = document.getElementById("composer");
const chips = document.getElementById("drillChips");
const EXAMPLES = [
  { de: ["Falkenberg", "RHT aus RH in RH, VHT aus RH in RH, VHT aus VH in RH"],
    en: ["Falkenberg", "BHT from BH to BH, FHT from BH to BH, FHT from FH to BH"] },
  { de: ["Topspin-Serie", "VHT aus VH diagonal, VHT aus Mitte in RH, RHT aus RH in VH"],
    en: ["Topspin series", "FHT from FH diagonal, FHT from middle to BH, BHT from BH to FH"] },
];
let composerPristine = true;

function renderComposer() {
  chips.innerHTML = "";
  for (const ex of EXAMPLES) {
    const [name, seq] = ex[lang()];
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tt-chip";
    b.textContent = name;
    b.addEventListener("click", () => {
      composer.elements.seq.value = seq;
      composerPristine = false;
      composer.elements.seq.focus();
    });
    chips.append(b);
  }
  if (composerPristine) composer.elements.seq.value = EXAMPLES[0][lang()][1];
}
composer.elements.seq.addEventListener("input", () => { composerPristine = false; });
composer.addEventListener("submit", (e) => {
  e.preventDefault();
  const seq = composer.elements.seq.value.trim().slice(0, 2000);
  if (!seq) return;
  const url = new URL(DRILL_DESIGNER);
  url.search = new URLSearchParams({ seq, lang: lang() });
  location.href = url.href;
});

// ---- Copy buttons -------------------------------------------------------------
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-copy]");
  if (!btn) return;
  const el = document.getElementById(btn.dataset.copy);
  const text = (el.querySelector(`[data-l="${lang()}"]`) ?? el).textContent.trim();
  try {
    await navigator.clipboard.writeText(text);
    const old = btn.innerHTML;
    btn.textContent = t("Kopiert ✓", "Copied ✓");
    setTimeout(() => { btn.innerHTML = old; }, 1600);
  } catch (_) { /* clipboard blocked: the URL stays visible */ }
});

// ---- Command palette ----------------------------------------------------------
const palette = document.getElementById("palette");
const pInput = document.getElementById("paletteInput");
const pList = document.getElementById("paletteList");

function entries() {
  const mg = (q) => `${MATCH_GENERATOR}?${new URLSearchParams({ ...q, lang: lang() })}`;
  const dd = (q) => `${DRILL_DESIGNER}?${new URLSearchParams({ ...q, lang: lang() })}`;
  return [
    { pillar: "turnier", label: t("Turnier auslosen", "Draw a tournament"), hint: "Match Generator", href: mg({}), kw: "turnier tournament doppel einzel auslosen laufzettel" },
    { pillar: "turnier", label: t("Doppel-Vereinsmeisterschaft, 22 Leute", "Club doubles, 22 players"), hint: "Match Generator", href: mg({ type: "doubles", players: 22, rounds: 6, tables: 6, sheet: "route_cards" }), kw: "vereinsmeisterschaft doppel championship" },
    { pillar: "turnier", label: t("Schleifchenturnier, 16 Leute", "Fun tournament, 16 players"), hint: "Match Generator", href: mg({ type: "doubles", players: 16, rounds: 5, tables: 4, sheet: "route_cards" }), kw: "weihnachten schleifchen spaß fun holiday" },
    { pillar: "turnier", label: t("Schiedsrichterzettel drucken", "Print referee sheets"), hint: "Match Generator", href: mg({ sheet: "referee_sheets" }), kw: "schiedsrichter referee zettel pdf" },
    { pillar: "training", label: t("Übung zeichnen", "Draw a drill"), hint: t("Übungsdesigner", "Drill Designer"), href: dd({}), kw: "training übung drill zeichnen grafik" },
    { pillar: "training", label: t("Falkenberg-Übung", "Falkenberg drill"), hint: t("Übungsdesigner", "Drill Designer"), href: dd({ seq: EXAMPLES[0][lang()][1] }), kw: "falkenberg topspin" },
    { pillar: "training", label: t("Live-Zeichnen: Code eingeben", "Live drawing: enter code"), hint: t("Mit deinem Assistenten", "With your assistant"), href: "/live/", kw: "live code assistent sprache voice mcp zeichnen" },
    { pillar: "training", label: t("Trainingskarte drucken", "Print a training card"), hint: t("Übungsdesigner", "Drill Designer"), href: dd({}), kw: "karte card drucken print a4" },
    { pillar: "regeln", label: t("Regelwerk WO/AB lesen (Niedersachsen)", "Read the rules WO/AB (Lower Saxony)"), hint: t("Spielbetrieb", "League play"), href: "/spielbetrieb/regelwerk/", kw: "wo ab wettspielordnung ausführungsbestimmungen regelwerk regeln rules go gebührenordnung rudo durchführungsbestimmungen ttvn niedersachsen" },
    { pillar: "regeln", label: t("Fristen im Spielbetrieb (Niedersachsen)", "League deadlines (Lower Saxony)"), hint: t("Spielbetrieb", "League play"), href: "/spielbetrieb/", kw: "fristen termine stichtag kalender ics mannschaftsmeldung wechsel deadline calendar ttvn niedersachsen" },
    { pillar: "regeln", label: t("Glossar Spielbetrieb (WO/AB)", "League glossary (WO/AB)"), hint: t("Spielbetrieb", "League play"), href: "/spielbetrieb/glossar/", kw: "glossar begriffe erklärung definition sperrvermerk ersatzspieler stammspieler glossary terms" },
    { pillar: "regeln", label: t("WO/AB(C) im App Store", "WO/AB(C) on the App Store"), hint: t("Spielbetrieb", "League play"), href: "https://apps.apple.com/de/app/wo-ab-c/id1517831094", kw: "wo ab regeln rules ios iphone wettspielordnung" },
    { pillar: "regeln", label: t("WO/AB(C) bei Google Play", "WO/AB(C) on Google Play"), hint: t("Spielbetrieb", "League play"), href: "https://play.google.com/store/apps/details?id=ttvn.flocksserver.de.ttvn_jahrbuch_app", kw: "wo ab regeln rules android wettspielordnung" },
    { pillar: "", label: t("MCP-Server für KI-Assistenten", "MCP server for AI assistants"), hint: "MCP", href: "#start", kw: "mcp ki ai agent claude chatgpt" },
    { pillar: "", label: t("Feedback geben", "Send feedback"), hint: "E-Mail", href: "mailto:flocksserver@gmail.com?subject=Feedback%20TT-Hub", kw: "feedback mail fehler bug idee" },
  ];
}

let selected = 0;
let shown = [];
function renderPalette() {
  const q = pInput.value.trim().toLowerCase();
  shown = entries().filter((e) => !q || `${e.label} ${e.hint} ${e.kw}`.toLowerCase().includes(q));
  selected = Math.min(selected, Math.max(0, shown.length - 1));
  pList.innerHTML = "";
  if (!shown.length) {
    pList.innerHTML = `<li class="empty">${t("Nichts gefunden.", "Nothing found.")}</li>`;
    return;
  }
  shown.forEach((e, i) => {
    const li = document.createElement("li");
    li.id = `pal-${i}`;
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", String(i === selected));
    if (e.pillar) li.dataset.pillar = e.pillar;
    const a = document.createElement("a");
    a.href = e.href;
    a.tabIndex = -1;
    const dot = document.createElement("span");
    dot.className = "dot";
    const label = document.createElement("span");
    label.textContent = e.label;
    const hint = document.createElement("small");
    hint.textContent = e.hint;
    a.append(dot, label, hint);
    a.addEventListener("click", () => palette.close());
    li.append(a);
    pList.append(li);
  });
  pInput.setAttribute("aria-activedescendant", `pal-${selected}`);
  pList.children[selected]?.scrollIntoView({ block: "nearest" });
}

function openPalette() {
  if (palette.open) return;
  pInput.placeholder = t("Turnier, Übung, Regeln …", "Tournament, drill, rules …");
  pInput.value = "";
  selected = 0;
  renderPalette();
  palette.showModal();
  pInput.focus();
}

pInput.addEventListener("input", () => { selected = 0; renderPalette(); });
pInput.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    if (!shown.length) return;
    selected = (selected + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length;
    renderPalette();
  } else if (e.key === "Enter") {
    e.preventDefault();
    const e2 = shown[selected];
    if (!e2) return;
    palette.close();
    location.href = e2.href;
  }
});
palette.addEventListener("click", (e) => { if (e.target === palette) palette.close(); });
document.querySelectorAll("[data-open-palette]").forEach((b) => b.addEventListener("click", openPalette));
document.addEventListener("keydown", (e) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "");
  if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
    e.preventDefault();
    openPalette();
  }
});
// ⌘ on Apple devices, Ctrl elsewhere
if (!/Mac|iPhone|iPad/.test(navigator.platform)) {
  document.querySelectorAll(".search-btn kbd").forEach((k) => { k.textContent = "Ctrl K"; });
}

// ---- Language ------------------------------------------------------------------
function syncAll() {
  syncLinks();
  renderPlanner();
  renderComposer();
  if (palette.open) renderPalette();
}
window.addEventListener("tt-lang", syncAll);
syncAll();

// The rules page: anchors (#WO-H-2.1.2, with fallback to the enclosing paragraph), search with the
// CSS Custom Highlight API, contents that follow the reading position.

const lang = () => window.TTShell?.getLang() ?? (document.documentElement.lang === "en" ? "en" : "de");
const t = (de, en) => (lang() === "en" ? en : de);
const doc = document.getElementById("doc");
const q = document.getElementById("q");
const hits = document.getElementById("hits");

// ---- blocks of the AB: the band marks them, an info button on the first row explains it ----------
const pop = document.createElement("div");
pop.id = "ab-pop";
pop.className = "ab-pop";
if ("popover" in HTMLElement.prototype) pop.popover = "auto";
document.body.append(pop);
let popFor = null;
let popY = 0;

function abText() {
  pop.replaceChildren();
  const strong = document.createElement("strong");
  strong.textContent = t("Ausführungsbestimmungen (AB) des TTVN", "Ausführungsbestimmungen (AB) of the TTVN");
  const p = document.createElement("span");
  p.textContent = t("Gilt nur in Niedersachsen. Die Wettspielordnung (WO) darum herum gilt bundesweit; andere Landesverbände haben eigene AB.",
    "Applies only in Lower Saxony. The surrounding Wettspielordnung (WO) applies nationwide; other regional associations have their own AB.");
  pop.append(strong, p);
}

function showPop(btn) {
  if (popFor === btn && pop.matches?.(":popover-open")) { pop.hidePopover(); return; }
  abText();
  popFor = btn;
  popY = scrollY;
  if (pop.showPopover) pop.showPopover(); else pop.hidden = false;
  const r = btn.getBoundingClientRect();
  const w = pop.offsetWidth;
  pop.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w))}px`;
  pop.style.top = `${r.bottom + 6}px`;
}
addEventListener("scroll", () => { if (pop.matches?.(":popover-open") && Math.abs(scrollY - popY) > 40) pop.hidePopover(); }, { passive: true });

for (const row of doc.querySelectorAll(".row.ab")) {
  if (row.previousElementSibling?.classList.contains("ab")) continue;
  row.classList.add("ab-start");
  const b = document.createElement("button");
  b.type = "button";
  b.className = "ab-info";
  b.textContent = "i";
  b.setAttribute("aria-label", "AB des TTVN – gilt nur in Niedersachsen");
  b.title = "AB des TTVN – gilt nur in Niedersachsen";
  b.addEventListener("click", (e) => { e.stopPropagation(); showPop(b); });
  row.append(b);
}

// ---- anchors -------------------------------------------------------------------------------
/** "WO H 2.1.2", "AB A 19.1 a.c", "WO D 1.4 (2)" -> element id */
export const anchorOf = (ref) => ref.trim().replace(/\s*\((\d+)\)$/, "--$1").replace(/\s+/g, "-");
const REF = /^(WO|AB)\s+[A-M](\s+\d+(\.\d+)*(\s+[a-z](\.[a-z])?)?)?(\s*\(\d+\))?$/i;

function resolve(id) {
  let a = decodeURIComponent(id);
  while (a) {
    const el = document.getElementById(a);
    if (el) return el;
    a = a.includes("--") ? a.slice(0, a.lastIndexOf("--")) : a.includes("-") ? a.slice(0, a.lastIndexOf("-")) : "";
  }
  return null;
}

function show(el) {
  if (!el) return;
  openToc(el.id);
  el.scrollIntoView({ block: "start" });
  el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
}

function onHash() {
  const id = location.hash.slice(1);
  if (!id) return;
  const el = resolve(id);
  if (el && el.id !== decodeURIComponent(id)) history.replaceState(null, "", `#${el.id}`);
  show(el);
}

// ---- contents ------------------------------------------------------------------------------
const tocLinks = new Map([...document.querySelectorAll(".rw-toc a")].map((a) => [a.getAttribute("href").slice(1), a]));
const marks = [...doc.querySelectorAll("h2[id], .headerRow[id], .subheaderRow[id]")].filter((el) => tocLinks.has(el.id));
let active = null;

function openToc(id) {
  const target = resolve(id);
  if (!target) return;
  // the last contents entry at or before the target
  let mark = null;
  for (const m of marks) { if (m.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_PRECEDING) break; mark = m; }
  setActive(mark);
}

function setActive(mark) {
  const link = mark && tocLinks.get(mark.id);
  if (!link || link === active) return;
  active?.classList.remove("is-active");
  link.classList.add("is-active");
  active = link;
  for (const d of link.closest("nav").querySelectorAll("details[open]")) if (!d.contains(link)) d.open = false;
  const box = link.closest("details");
  if (box) box.open = true;
  if (matchMedia("(min-width: 961px)").matches) link.scrollIntoView({ block: "nearest" });
}

let ticking = false;
addEventListener("scroll", () => {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    const y = 140;
    let mark = null;
    for (const m of marks) { if (m.getBoundingClientRect().top > y) break; mark = m; }
    setActive(mark);
  });
}, { passive: true });

// ---- search --------------------------------------------------------------------------------
const supported = "highlights" in CSS;
let ranges = [];
let current = -1;
let nodes = null;

function textNodes() {
  if (nodes) return nodes;
  nodes = [];
  const walker = document.createTreeWalker(doc, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.nodeValue.trim()) nodes.push(n);
  return nodes;
}

function search(term) {
  ranges = [];
  current = -1;
  const needle = term.trim().toLowerCase();
  if (needle.length >= 2) {
    for (const n of textNodes()) {
      const hay = n.nodeValue.toLowerCase();
      for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + needle.length)) {
        const r = new Range();
        r.setStart(n, i);
        r.setEnd(n, i + needle.length);
        ranges.push(r);
      }
    }
  }
  if (supported) {
    CSS.highlights.set("rw-hit", new Highlight(...ranges));
    CSS.highlights.delete("rw-current");
  }
  render();
}

function go(step) {
  if (!ranges.length) return;
  current = (current + step + ranges.length) % ranges.length;
  const r = ranges[current];
  if (supported) CSS.highlights.set("rw-current", new Highlight(r));
  const row = r.startContainer.parentElement.closest(".row, h2, div") ?? r.startContainer.parentElement;
  const top = r.getBoundingClientRect().top + scrollY - 180;
  scrollTo({ top });
  openToc(row.closest("[id]")?.id ?? "");
  render();
}

function render() {
  q.placeholder = t("Im Regelwerk suchen oder Fundstelle, z. B. WO H 2.1.2", "Search the rules or a paragraph, e.g. WO H 2.1.2");
  if (q.value.trim().length < 2) { hits.textContent = ""; return; }
  hits.textContent = ranges.length
    ? `${current >= 0 ? current + 1 : "–"} / ${ranges.length}`
    : t("keine Treffer", "no matches");
}

let timer;
q.addEventListener("input", () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const v = q.value.trim();
    if (REF.test(v)) { const el = resolve(anchorOf(v)); if (el) { history.replaceState(null, "", `#${el.id}`); show(el); } }
    search(v);
  }, 180);
});
q.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); clearTimeout(timer); if (!ranges.length || q.value.trim() !== q.dataset.last) { search(q.value); q.dataset.last = q.value.trim(); } go(e.shiftKey ? -1 : 1); }
  if (e.key === "Escape") { q.value = ""; search(""); }
});
document.getElementById("next").addEventListener("click", () => go(1));
document.getElementById("prev").addEventListener("click", () => go(-1));
addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "f" && document.activeElement !== q) { e.preventDefault(); q.focus(); q.select(); }
});

// mobile: close the contents after a jump
document.querySelector(".rw-toc nav").addEventListener("click", (e) => {
  if (e.target.closest("a") && matchMedia("(max-width: 960px)").matches) document.getElementById("toc-box").open = false;
});
if (matchMedia("(min-width: 961px)").matches) document.getElementById("toc-box").open = true;

const qs = new URLSearchParams(location.search).get("q");
if (qs) { q.value = qs; search(qs); go(1); }
render();
addEventListener("hashchange", onHash);
addEventListener("tt-lang", render);
onHash();

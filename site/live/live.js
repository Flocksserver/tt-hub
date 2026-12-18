// Enter the six-digit code of a live drawing (MCP tool drill_live_start) and open it in the Drill Designer.
const input = document.getElementById("code");
const msg = document.getElementById("liveMsg");
const form = document.getElementById("liveForm");
const lang = () => window.TTShell?.getLang() ?? (document.documentElement.lang === "en" ? "en" : "de");
const t = (de, en) => (lang() === "en" ? en : de);

const digits = (s) => String(s).replace(/\D/g, "").slice(0, 6);
const pretty = (d) => (d.length > 3 ? `${d.slice(0, 3)} ${d.slice(3)}` : d);

function say(text, error = false) {
  msg.textContent = text;
  msg.classList.toggle("is-error", error);
  input.setAttribute("aria-invalid", error ? "true" : "false");
}

let busy = false;
async function open() {
  const code = digits(input.value);
  if (code.length !== 6) { say(t("Der Code hat sechs Ziffern.", "The code has six digits."), true); return; }
  if (busy) return;
  busy = true;
  say(t("Suche …", "Looking …"));
  try {
    const r = await fetch(`/mcp/live/${code}`, { cache: "no-store" });
    if (r.status === 404) { say(t("Diesen Code gibt es nicht (mehr). Frag deinen Assistenten nach einem neuen.", "This code does not exist (any more). Ask your assistant for a new one."), true); return; }
    if (!r.ok) throw new Error(String(r.status));
    location.href = `/training/?${new URLSearchParams({ live: code, lang: lang() })}`;
  } catch {
    say(t("Keine Verbindung. Bitte gleich noch einmal versuchen.", "No connection. Please try again in a moment."), true);
  } finally {
    busy = false;
  }
}

input.addEventListener("input", () => {
  const d = digits(input.value);
  input.value = pretty(d);
  if (d.length === 6) open();
  else say("");
});
form.addEventListener("submit", (e) => { e.preventDefault(); open(); });

// /live/?code=482917 fills in the code
const preset = digits(new URLSearchParams(location.search).get("code") || "");
if (preset) { input.value = pretty(preset); if (preset.length === 6) open(); }

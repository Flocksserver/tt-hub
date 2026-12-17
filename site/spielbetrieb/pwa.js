// Service worker for offline use and the install button of the Spielbetrieb web app.
const lang = () => window.TTShell?.getLang() ?? (document.documentElement.lang === "en" ? "en" : "de");
const t = (de, en) => (lang() === "en" ? en : de);
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

const nav = document.querySelector(".subnav");
const box = document.createElement("span");
box.className = "pwa";
nav?.append(box);
let deferred = null;
let offline = false;

function render() {
  box.replaceChildren();
  if (offline) {
    const ok = document.createElement("span");
    ok.className = "pwa-ok";
    ok.textContent = t("✓ offline verfügbar", "✓ available offline");
    box.append(ok);
  }
  if (standalone) return;
  if (deferred || ios) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tt-btn tt-btn--sm";
    b.textContent = t("Als App installieren", "Install as app");
    b.addEventListener("click", async () => {
      if (deferred) {
        deferred.prompt();
        await deferred.userChoice;
        deferred = null;
        render();
      } else {
        hint.hidden = !hint.hidden;
      }
    });
    const hint = document.createElement("span");
    hint.className = "pwa-hint";
    hint.hidden = true;
    hint.textContent = t("In Safari: Teilen-Symbol → „Zum Home-Bildschirm“.", "In Safari: Share icon → “Add to Home Screen”.");
    box.append(b, hint);
  }
}

addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; render(); });
addEventListener("appinstalled", () => { deferred = null; render(); });
addEventListener("tt-lang", render);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.type === "status") { offline = e.data.offline; render(); }
  });
  navigator.serviceWorker.register("/spielbetrieb/sw.js", { scope: "/spielbetrieb/" }).then(async () => {
    const reg = await navigator.serviceWorker.ready;
    const ask = () => reg.active?.postMessage("status");
    ask();
    setTimeout(ask, 4000);
  }).catch(() => {});
}
render();

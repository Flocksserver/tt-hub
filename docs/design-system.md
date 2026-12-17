# Design-System

Alle Werkzeuge sollen sich wie eine Anwendung anfühlen. Die Grundlage liegt in `site/shell/`.
Die Werkzeuge kopieren diesen Ordner (siehe unten).
Live-Referenz mit allen Bausteinen, hell und dunkel: [`site/design.html`](../site/design.html).

| Datei | Inhalt |
|---|---|
| `tokens.css` | Farben, Schrift, Abstände, Radien, Schatten; Hell- und Dunkelmodus; Akzent je Bereich |
| `ui.css` | Bausteine mit `tt-`-Präfix: Seitenkopf, Karte, Buttons, Chips, Felder, Tabs, Hinweise, Papier |
| `tt-shell.js` | `<tt-header>` (Navigation, Sprache) und `<tt-footer>` (Rechtliches, Buy me a coffee) |
| `fonts/` | Roboto 400/500/700, selbst gehostet (Latin-Teilmenge, Apache 2.0) |

## Grundsätze

- **Ein Akzent je Bereich:**
  - Training ist blau, Turnier grün, Regeln bernsteinfarben.
  - Ein Werkzeug setzt ihn einmal mit `<body data-pillar="…">`.
  - Primäre Buttons, Tabs, Fokus und Chips nehmen ihn dann über `--accent`.
- **Gleicher Seitenaufbau:**
  - `<tt-header active="…">`;
  - darunter ein `tt-hero` mit `tt-tag` (Bereich), Titel und einem Satz;
  - Inhalt in `tt-card`;
  - am Ende `<tt-footer>`.
- **Dunkelmodus folgt dem System.** Grafiken (Übungen, Vorschauen) liegen auf `tt-paper`, also auch dunkel auf Weiß.
- **Keine fremden Server:** Die Schrift ist selbst gehostet; es gibt keine Font-CDNs und keine Skripte von Dritten.
  „Buy me a coffee“ ist ein einfacher Link.
- **Berührbar:** Buttons und Felder sind mindestens 44 px hoch, der Fokus ist immer sichtbar.
- **Zweisprachig:** Texte gibt es auf Deutsch und Englisch; die Sprache schaltet die Kopfzeile um.

## Werte

| Gruppe | Tokens |
|---|---|
| Schrift | `--tt-font` (Roboto); Größen `--tt-text-xs` 13 · `-sm` 14 · `--tt-text` 16 · `-lg` 18 · `--tt-h3` 18 · `--tt-h2` 22–28 · `--tt-h1` 28–40 · `--tt-display` 32–54 |
| Abstand | 4er-Raster `--tt-s1` 4 … `--tt-s8` 72 |
| Form | `--tt-radius` 12 (Karten), `--tt-radius-sm` 8 (Felder), Buttons 10, Chips/Tags rund |
| Breite | `--tt-max` 1120 (Startseite), `--tt-max-tool` 960 (Werkzeuge) |
| Flächen | `--tt-bg`, `--tt-surface`, `--tt-surface-2`, `--tt-line`, `--tt-line-strong`, `--tt-paper` |
| Text | `--tt-ink`, `--tt-muted`, `--tt-on-accent` |
| Status | `--tt-danger`, `--tt-warn`, `--tt-success` (je mit `-soft`) |

## Einbinden

Vanilla-Werkzeuge (Drill Designer):

```html
<link rel="stylesheet" href="shell/tokens.css">
<link rel="stylesheet" href="shell/ui.css">
<script type="module" src="shell/tt-shell.js"></script>
…
<body data-pillar="training">
  <tt-header active="training"></tt-header>
  <section class="tt-hero">…</section>
  <main class="tt-main"><div class="tt-wrap tt-wrap--tool"><section class="tt-card">…</section></div></main>
  <tt-footer></tt-footer>
```

**Flutter (Match Generator):** Das Theme übernimmt dieselben Werte.
- `lib/ui/TTTheme.dart` legt die Werte für Hell und Dunkel fest.
- Roboto ist als Asset eingebunden.
- Kopf- und Fußzeile (`<tt-footer compact>`) liegen im HTML um die App herum.

**Shell aktualisieren:** `site/shell/` in das Werkzeug kopieren, nach `src/shell/` bzw. `website/web/shell/`.
Danach die Werte im Flutter-Theme mit `tokens.css` abgleichen.

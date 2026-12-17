# Vision: Tischtennis-Werkzeuge unter einem Dach

Name: **TT-Hub**.

## Idee

Kostenlose Werkzeuge für Tischtennis-Vereine, -Trainer und -Turnierleiter.
Alle laufen im Browser oder als App und brauchen keine Anmeldung.
Sie stammen von einem Entwickler und bilden zusammen eine erkennbare Marke.

Es gibt drei Bereiche, die sich am Vereinsalltag orientieren:

| Bereich  | Frage des Nutzers                       | Werkzeug heute                      | Technik                          |
|----------|-----------------------------------------|-------------------------------------|----------------------------------|
| Training | „Wie zeichne ich diese Übung?“          | Drill Designer (`tt-exercises-vis`) | Vanilla JS, GitHub Pages         |
| Turnier  | „Wer spielt wann mit wem?“              | Match Generator                     | Flutter Web + Rust/WASM, GH Pages |
| Regeln   | „Was steht in der WO/AB?“               | WO/AB(C)-App                        | Kotlin Multiplatform, iOS/Android |

`tt-qa-frontend`, `woabgraph` und `click-tt-csv-ics` sind vorerst nicht dabei.
`woabgraph` wird gerade nebenher als Konzept-Visualisierung erprobt.

## Grundsätze

1. **Werkzeug zuerst.** Jedes Werkzeug funktioniert sofort, ohne Konto, ohne Cookie-Banner und ohne Installation.
2. **Eigenständige Apps, gemeinsame Hülle.** Jedes Werkzeug bleibt ein eigenes Repo mit eigener Technik und eigenem Release-Zyklus. Gemeinsam sind
   Kopfzeile, Fußzeile, Farben, Schrift und Sprachumschalter. Die Hülle (`shell/tt-shell.js`)
   wird mit einem `<script>`-Tag eingebunden und läuft deshalb in Flutter, Svelte und Vanilla JS gleichermaßen.
3. **Statisch, wo möglich.** Alles Statische liegt auf GitHub Pages oder einem einfachen Webserver.
   Der eigene Server wird nur für Dinge gebraucht, die wirklich einen Server brauchen:
   Statistik, später Konten und Speicherung, `ytplayer.html` für die App.
4. **Deutsch zuerst, Englisch dazu.** Zielgruppe sind deutsche Vereine, die Werkzeuge sind aber international nutzbar.
5. **Druck ist ein Ziel, kein Nebenprodukt.** In der Halle zählt Papier:
   Laufzettel, Schiedsrichterzettel, Trainingskarten.

## Informationsarchitektur

```
tt.flocksserver.de/                Startseite (dieses Repo)
├── #training  → Drill Designer    tt.flocksserver.de/training/
├── #turnier   → Match Generator   tt.flocksserver.de/turnier/
├── #regeln    → WO/AB(C)-App      App Store / Google Play
├── /blog/     → Anleitungen + Neuigkeiten (aus altem Jekyll-Blog übernommen)
├── /ueber/    → Über mich + Projekte (alte Homepage-Inhalte)
├── /mcp       → MCP-Server für KI-Agenten (siehe docs/agents.md)
└── /.well-known/ai-catalog.json, poppy.json, /llms.txt

flocksserver.de/                   alte Homepage bleibt
├── /impressum.html, /datenschutz.html   (TT-Hub verlinkt dorthin)
└── /ytplayer.html                 MUSS bleiben (WO/AB-iOS-App)
```

Die Werkzeuge laufen auf dem Hub unter `tt.flocksserver.de/training/` und `tt.flocksserver.de/turnier/`; Header und kompakter Footer bleiben beim Wechsel stehen (View Transitions).
Das ist erst nötig, wenn die Hülle überall eingebaut ist.
Bis dahin verlinkt die Startseite auf die bestehenden Adressen.

## UX der Startseite

- **Hero:** ein Satz, was das ist, plus drei große Kacheln (Training, Turnier, Regeln). Ein Klick führt direkt ins Werkzeug.
- **Kachel je Werkzeug:** Vorschaubild, ein Satz Nutzen, 2–3 Stichpunkte, ein Hauptknopf „Öffnen“.
- **„Typische Aufgaben“:** Einstiege über Situationen statt über Werkzeuge,
  z. B. „Vereinsmeisterschaft Doppel mit 22 Leuten“ führt zum Match Generator,
  „Übung fürs Training aufmalen“ zum Drill Designer,
  „Regel nachschlagen“ zur App.
  Daraus werden später Blog-Anleitungen, die auch Suchmaschinen finden.
- **Vertrauen:** „Kostenlos · ohne Anmeldung · Open Source · keine Tracker“, darunter Links zu GitHub.
- **Rückmeldung:** ein Feedback-Link (Mail oder GitHub-Issue) in jeder Fußzeile.

## Design-System (klein)

- **Markenfarbe:** Flocksserver-Grün `#33cc00`. Es wird schon in der WO/AB-App und im Match Generator verwendet.
  Als Textfarbe dient das dunklere `#1f7a00` (Kontrast ≥ 4.5:1).
- **Bereichsfarben** als Akzent, nie als Fläche hinter Text:
  Training blau `#1d4ed8` (Spieler A im Drill Designer),
  Turnier grün,
  Regeln orange `#d97f00` (TTVN-Nähe).
- **Schrift:** Systemschrift, damit nichts von Google Fonts nachgeladen wird (Datenschutz).
- **Gestaltung:** Karten mit Radius 12, leichte Schatten, viel Weißraum.
  Dunkelmodus über `prefers-color-scheme`.
- **Tokens** liegen in `site/shell/tokens.css`. Die Werkzeuge übernehmen davon nach und nach so viel, wie ihre Technik zulässt.

## Login, Statistik, Keycloak

| Phase | Was | Warum |
|-------|-----|-------|
| 1 | **Kein Login.** Statistik mit selbst gehostetem Umami, Plausible oder GoatCounter, ohne Cookies | Wir sehen, welche Werkzeuge wie oft genutzt werden, ohne Hürde, ohne Banner und mit wenig DSGVO-Aufwand |
| 2 | **Freiwilliges Konto** nur für Speichern und Teilen (Drill-Sammlungen, Turniere wieder öffnen, Vereinsbereich) | Ein Konto lohnt sich erst, wenn es dem Nutzer etwas bringt |
| 3 | **Gemeinsame Anmeldung (SSO)** über alle Werkzeuge | Erst sinnvoll, wenn mindestens zwei Werkzeuge Daten speichern |

- **Keycloak: nein.** Es braucht etwa 1 GB RAM, regelmäßige Updates und viel Konfiguration, und das alles für eine Person, die es betreibt.
- **Wenn SSO nötig wird:** Pocket ID (nur Passkeys, sehr klein), Authentik oder Zitadel.
  Für Phase 2 reicht Anmeldung per Passkey oder E-Mail-Link direkt im jeweiligen Backend.
- **„Wissen, wer das nutzt“:** Das ergibt sich aus der Statistik plus einer freiwilligen Angabe, z. B. „Euer Verein? Schreibt uns“.
  Eine Pflicht-Anmeldung würde die meisten Nutzer abschrecken.

## Querverbindungen (Mehrwert der Suite)

- **Drill Designer → Trainingsplan:** Mehrere Übungen werden als PDF oder Karten gedruckt.
- **Match Generator → Druck:** Laufzettel und Schiedsrichterzettel. Das gibt es schon.
- **Regeln:** Paragraphen werden direkt verlinkbar, z. B. „WO E 3.1“ als Deep Link in App bzw. Web.
- **Blog → Werkzeug:** Jede Anleitung endet mit einem Knopf, der ins passende Werkzeug führt.

## Für KI-Agenten

Agenten sollen die Werkzeuge genauso nutzen können wie Menschen. Ein Beispiel: „Plane ein Doppelturnier für 22 Leute und druck die Laufzettel“.
Dafür gibt es zwei Teile:

- **Auffindbarkeit:** `llms.txt`, `/.well-known/ai-catalog.json` und `/.well-known/poppy.json`.
- **Schnittstelle:** ein öffentlicher MCP-Server unter `/mcp` mit Server Card.
  Er bietet Tools für Turnierplan, Turnier-PDFs, Drill-Grafik und Drill-Prüfung.
  Er nutzt denselben Code wie die Web-Apps, braucht keine Anmeldung und speichert nichts.

Eine A2A Agent Card kommt erst, wenn es einen eigenen Agenten gibt.
Details, Tool-Schnittstellen und Fahrplan stehen in [docs/agents.md](docs/agents.md).

## Rechte

Die WO gehört dem DTTB, die AB dem TTVN. Die App ist mit dem TTVN abgestimmt.
Sie unter eigener Marke zu verlinken ist unkritisch, die Inhalte selbst zu zeigen, z. B. im Web oder als Graph, braucht das OK des Verbands.

## Fahrplan

1. **Startseite + Hülle** (dieses Repo). Ein statischer Prototyp ist fertig. → Abstimmen, dann alte Homepage-Inhalte übernehmen.
2. **Hülle in die Werkzeuge einbauen:** Drill Designer (einfach, Vanilla JS) und Match Generator (`web/index.html` des Flutter-Builds).
3. **Statistik** auf dem neuen Server.
4. **Blog-Anleitungen** zu typischen Aufgaben.
5. **MCP-Server + Agenten-Discovery** (siehe [docs/agents.md](docs/agents.md)), sobald der Server steht.
6. **Optionale Konten**, wenn ein konkretes Speicher-Feature ansteht.

## Offene Entscheidungen

- **Server:** neuer VPS oder Update des alten. Das Deploy-Paket in [`deploy/`](deploy/README.md) läuft auf jedem Linux-Server mit Docker.

## Entschieden

- **Adresse:** `tt.flocksserver.de` (17.12.2026). Die alte Homepage auf `flocksserver.de` bleibt.
- **Hosting:** Startseite und MCP-Server zusammen auf dem Server, hinter Caddy.
  Der MCP-Server braucht ohnehin einen Server, und GitHub Pages ginge für das private Repo nur mit Bezahl-Plan.

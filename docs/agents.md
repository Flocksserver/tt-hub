# TT-Hub für KI-Agenten

Ziel: Was TT-Hub anbietet, soll nicht nur für Menschen im Browser nutzbar sein, sondern auch für KI-Agenten.
Ein Assistent soll z. B. sagen können: „Plane mir ein Doppelturnier für 22 Leute mit 6 Runden und
druck die Schiedsrichterzettel“, und dafür direkt unsere Werkzeuge nutzen.
Dafür braucht es zwei Teile:

1. **Auffindbarkeit:** Dateien, die Agenten verraten, was es hier gibt und wie man es anspricht.
2. **Schnittstelle:** ein MCP-Server, der die Werkzeuge als Tools anbietet.

## Standards und was wir damit machen

Stand der Recherche: 17.12.2026. Die meisten Standards sind noch Entwürfe und werden sich ändern.

| Standard | Ort | Status | Bei uns |
|---|---|---|---|
| [llms.txt](https://llmstxt.org/) | `/llms.txt` | Community-Format v2.1 | **fertig:** `site/llms.txt` |
| [AI Catalog](https://github.com/Agent-Card/ai-catalog) / [ARD](https://agenticresourcediscovery.org/spec/) | `/.well-known/ai-catalog.json` | Entwurf (ARD v0.91), von MCP als Einstieg empfohlen | **bereit:** `site/.well-known/ai-catalog.json` |
| [MCP Server Card](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/seps/2127-mcp-server-cards.md) (SEP-2127) | `<MCP-URL>/server-card`, verlinkt aus dem AI Catalog | angenommene MCP-Erweiterung (experimentell) | **bereit:** liefert der MCP-Server aus, `agents/server-card.json` ist die geprüfte Kopie |
| [Poppy](https://personalagentprotocol.org/docs/1.0/spec) (Personal Agent Protocol) | `/.well-known/poppy.json` | Version 1.0 | **bereit:** `site/.well-known/poppy.json`. Ohne Login gültig, da öffentliche APIs auch ohne Anmeldung angeboten werden dürfen |
| [A2A Agent Card](https://a2a-protocol.org/latest/specification/) | `/.well-known/agent-card.json` | Version 1.0 | **vorerst nicht:** Eine Agent Card beschreibt einen *Agenten*, mit dem man sich unterhält (A2A-Endpunkt). Wir bieten Werkzeuge an, keinen Agenten. Eine Agent Card ohne A2A-Endpunkt wäre falsch. Sinnvoll erst, falls es einen eigenen Regel-Assistenten gibt. |
| WebMCP (Tools direkt in der Web-Seite für Browser-Agenten) | im Seiten-JavaScript | früher Entwurf | **beobachten:** könnte später Drill Designer und Match Generator im Browser für Agenten bedienbar machen |

Alle Standards gibt es auf beiden Domains, `tt.flocksserver.de` und `flocksserver.de`: `llms.txt`, `ai-catalog.json`, `poppy.json` sowie der MCP-Server mit Server Card (`/mcp`, `/mcp/server-card`). Unter `flocksserver.de` leitet Caddy `/mcp` an denselben Server weiter; die kanonische Adresse bleibt `tt.flocksserver.de`. So findet ein Agent alles, auch wenn man ihm nur die Hauptdomain nennt. Die Startseite zeigt Beispiel-Prompts dafür.

**Gemeinsamer Nenner ist MCP.** AI Catalog und Poppy zeigen beide auf denselben MCP-Server.
Die Server Card beschreibt ihn. llms.txt erklärt die Werkzeuge in Textform für Sprachmodelle.

### Wo die Dateien liegen

- **Domain:** `tt.flocksserver.de`. `/.well-known/…` funktioniert nur an der Wurzel einer Domain, die Subdomain erfüllt das.
- `site/.well-known/ai-catalog.json` und `site/.well-known/poppy.json`, `site/llms.txt`: Teil der Startseite. `site/robots.txt` erlaubt alles und verweist auf sie.
- Die Server Card liefert der MCP-Server selbst unter `/mcp/server-card`; `agents/server-card.json` ist die geprüfte Kopie.
  Caddy gibt dieselbe Karte auch unter dem älteren Pfad `/.well-known/mcp/server-card.json` aus, den manche Scanner noch lesen.
- **Nichts Totes ankündigen:** Startseite und MCP-Server gehen über [`deploy/`](../deploy/README.md) gemeinsam live.
  Die Dateien verweisen also nie auf einen Endpunkt, der nicht antwortet.
- Caddy liefert `ai-catalog.json` mit `application/ai-catalog+json` und beide Dateien mit `Access-Control-Allow-Origin: *`.

## MCP-Server

**Stand:** v0.1 gebaut in [`mcp/`](../mcp/README.md), mit Tests und Dockerfile, noch nicht im Netz.

- **Endpunkt:** `https://tt.flocksserver.de/mcp`, Streamable HTTP, zustandslos, ohne Anmeldung.
- **Server Card:** `GET /mcp/server-card` mit `Content-Type: application/mcp-server-card+json` und
  `Access-Control-Allow-Origin: *`.
- **Technik:** Node.js mit dem offiziellen MCP-SDK v2 (`@modelcontextprotocol/server`), ein Docker-Container hinter Caddy.
  Protokollversionen 2025-11-25, 2025-06-18 und 2025-03-26; die neue zustandslose Revision 2026-07-28 kann der HTTP-Transport des SDK noch nicht.
  Ein Laufzeitsystem für alles:
  - **Turnier:** `social_tournament` über das bestehende WASM-Modul aus `tournament_cards_client/wasm`
    (`create_plan`, `create_pdf`, nur zusätzlich für Node gebaut).
    Damit liefert der Server exakt dieselben Ergebnisse wie die Web-App.
  - **Drills:** die Module des Drill Designers (`notation`, `resolver`, `sequence`, `renderer`).
    Sie laufen heute schon ohne Browser in den Node-Tests.
- **Datenschutz:** Es wird nichts gespeichert. Spielernamen gehen nur durch die Anfrage.
  Logs enthalten keine Inhalte, nur Tool-Name, Dauer und Status.
- **Schutz:** Rate-Limit pro IP in Caddy, Obergrenzen für die Eingaben wie in der Web-App
  (Spieler, Runden, Tische), Zeitlimit pro Aufruf.

### Tools

Alle Tools außer den beiden Live-Tools haben `readOnlyHint: true`, weil sie nichts verändern.

| Tool | Eingabe | Ausgabe |
|---|---|---|
| `tournament_plan` | `type` (`doubles`/`singles`), `players`, `rounds`, `tables`, `uneven` (`all_play`/`doubles_only`/`valid_only`), `distribute` (`fill`/`even`), `language` (`de`/`en`), optional `player_names` | Strukturiertes JSON: Runden, Tische, Paarungen, Freilose und die Fairness-Statistik (wiederholte Begegnungen, Partner, Freilose) |
| `tournament_sheets` | wie `tournament_plan`, zusätzlich `sheet` (`route_cards`/`referee_sheets`) | PDF als eingebettete Ressource (`application/pdf`) |
| `drill_render` | `rows` (`[{a, b?}]`) **oder** `sequence` (`{a, b?}`), `multiball`, `language` | SVG-Grafik (`image/svg+xml`) plus Hinweise (z. B. Plausibilität) |
| `drill_check` | wie `drill_render` | Fehler je Zeile mit Vorschlag („meinten Sie ‚Mitte‘?“), ohne Grafik |
| `drill_live_start` | optional `language` | Sechsstelliger Code (zum Ansagen, z. B. „482 917“) und Link; die Seite tt.flocksserver.de/live nimmt den Code entgegen |
| `drill_live_status` | `code`, optional `wait_seconds` (bis 20) | Ob eine Seite die Live-Zeichnung zeigt, etwa um „ich sehe, du bist drin“ zu bestätigen; wartet auf Wunsch, bis sich eine verbindet |
| `drill_live_update` | `code` plus eine Änderung: `add_rows`, `replace_last_row`, `remove_last_rows` oder ganz neu `rows`/`sequence`; optional `title`, `multiball` | Ändert die Zeichnung auf jeder Seite, die den Code offen hat (Server-Sent Events); nur die Änderung wird geschickt, der Server kennt den Rest; fehlerhafte Übungen werden nicht geschickt |
| `rules_text` | `ref` (Fundstelle, z. B. `WO H 2.1.2`, `H 2.1.2`, `AB A 14 j`) | Wortlaut der Ziffer mit Unterziffern und den AB des TTVN dazu, je Block mit Link ins Regelwerk; AB als „nur Niedersachsen“ markiert, bei unbekannter Ziffer die übergeordnete |
| `rules_glossary` | `query` (Begriff, Alias oder Fundstelle), optional `origin` (`WO`/`AB`), `limit` | Kurze Erklärung, Aliase, Fundstellen, verwandte Begriffe, Link ins Glossar; AB-Begriffe als „nur Niedersachsen“ markiert |
| `league_deadlines` | optional `group` (`verein`/`verband`/`veranstalter`/`hinweis`), `from` (Datum), `days` | Fristen im Zeitraum mit Fundstelle und den Kalender-Abos; gilt nur für Niedersachsen |

**Ressourcen** (zum Nachlesen für den Agenten):
- `tt-hub://drills/notation/de` und `…/en`: die Grammatik der Kurzschreibweise
- `tt-hub://drills/examples`: der Beispielkatalog
- `tt-hub://tournament/options`: Erklärung der Optionen und Grenzen

**Prompts** (Vorlagen, die Clients anbieten können):
- `plan_club_tournament`: fragt Spielerzahl, Tische und Zeit ab und ruft dann `tournament_plan` auf
- `design_drill`: macht aus einem Trainingsziel eine Übung in Kurzschreibweise, prüft sie und zeichnet sie

**Regeln (WO/AB):** keine Tools, bis der TTVN zustimmt. Danach z. B. `rules_search` und `rules_section`.

**Deep-Links:** Ergebnisse enthalten einen Link, der Turnier bzw. Übung in der Web-App öffnet
(Match Generator und Drill Designer verstehen die Parameter in der URL). Spielernamen kommen nicht in Links.

## Fahrplan

1. **Jetzt:** `llms.txt` liegt in der Startseite, die übrigen Dateien sind vorbereitet und validiert
   (Server Card gegen `schema.json` der MCP-Erweiterung, Katalog-Einträge gegen das ARD-Schema).
2. **Adresse entschieden:** `tt.flocksserver.de`; Deploy-Paket (Caddy + MCP per Docker Compose) in `deploy/`.
3. **MCP-Server v0.1** in `mcp/`: **erledigt.** Turnier- und Drill-Tools, Ressourcen, Prompts,
   20 Tests (Engines und End-to-End mit dem MCP-Client des SDK), Docker-Image, CI-Workflow (Tests plus Docker-Build mit Smoke-Test).
4. **Live schalten:** sobald der Server steht, `deploy/` dort starten und den DNS-Eintrag von `tt.flocksserver.de` auf ihn zeigen lassen.
   Optional Eintrag in der offiziellen MCP-Registry (`server.json`).
5. **Danach:** Deep-Links in die Web-Apps, WebMCP beobachten, A2A nur mit eigenem Agenten,
   Regel-Tools nach Zustimmung des TTVN.

## Live-Zeichnen

Für Sprachgespräche, wenn der Nutzer sagt, die Übung soll live gemalt werden. Das Ergebnis von `drill_live_start`
gibt dem Assistenten den Ablauf vor, Schritt für Schritt mit Warten auf die Antwort:

1. „Öffne tt.flocksserver.de/live auf deinem Handy, Tablet oder Laptop.“ – warten, bis der Nutzer da ist.
2. Den Code Ziffer für Ziffer ansagen. tt.flocksserver.de/live leitet auf die Code-Eingabe des Übungsdesigners
   (`/training/?live=`); nach der sechsten Ziffer zeigt er die Live-Zeichnung als reine Anzeige mit Export.
3. „Hab ich eingegeben“ → `drill_live_status` (mit `wait_seconds`) → „Super, ich sehe, du bist drin!“, sonst den Code
   noch einmal ansagen oder den direkten Link geben.
4. Nach jedem Satz ruft der Assistent `drill_live_update` auf, bevor er antwortet, und schickt nur die Änderung (neue Zeile, Korrektur der letzten, Rückgängig). Der Aufruf bleibt so kurz, egal wie lang die Übung wird; die Seite zeichnet in etwa 0,1 s neu.
   Der Server protokolliert je Live-Zeichnung nur Zeiten und Zeilenzahl (keine Inhalte), um Wartezeiten zu finden.

Nach 12 Änderungen einer Live-Zeichnung bekommt der Assistent einmal den Hinweis, dass TT-Hub kostenlos ist und
sich der Autor über einen Kaffee freut (buymeacoffee.com/flocksservK); die Server-Anweisungen erlauben ihm das
auch sonst bei längerer oder häufiger Nutzung, einmal je Gespräch und nie als Bedingung.

- Codes haben sechs Ziffern, weil man sie leicht ansagen und auf dem Handy eintippen kann.
- Eine Live-Zeichnung liegt nur im Arbeitsspeicher des MCP-Dienstes, enthält nur die Übung (keine Namen) und
  verfällt 4 Stunden nach der letzten Änderung, spätestens beim nächsten Deploy. Höchstens 1000 gleichzeitig.
- Die Seite liest `GET /mcp/live/<code>` (Stand, 404 bei unbekanntem Code) und `GET /mcp/live/<code>/events`
  (Server-Sent Events `drill` und `end`). Über stdio gibt es die Live-Tools nicht, weil keine Seite folgen könnte.

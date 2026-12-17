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
| [AI Catalog](https://github.com/Agent-Card/ai-catalog) / [ARD](https://agenticresourcediscovery.org/spec/) | `/.well-known/ai-catalog.json` | Entwurf (ARD v0.91), von MCP als Einstieg empfohlen | **vorbereitet:** `agents/well-known/ai-catalog.json` |
| [MCP Server Card](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/seps/2127-mcp-server-cards.md) (SEP-2127) | `<MCP-URL>/server-card`, verlinkt aus dem AI Catalog | angenommene MCP-Erweiterung (experimentell) | **vorbereitet:** `agents/server-card.json`, wird vom MCP-Server ausgeliefert |
| [Poppy](https://personalagentprotocol.org/docs/1.0/spec) (Personal Agent Protocol) | `/.well-known/poppy.json` | Version 1.0 | **vorbereitet:** `agents/well-known/poppy.json`. Ohne Login gültig, da öffentliche APIs auch ohne Anmeldung angeboten werden dürfen |
| [A2A Agent Card](https://a2a-protocol.org/latest/specification/) | `/.well-known/agent-card.json` | Version 1.0 | **vorerst nicht:** Eine Agent Card beschreibt einen *Agenten*, mit dem man sich unterhält (A2A-Endpunkt). Wir bieten Werkzeuge an, keinen Agenten. Eine Agent Card ohne A2A-Endpunkt wäre falsch. Sinnvoll erst, falls es einen eigenen Regel-Assistenten gibt. |
| WebMCP (Tools direkt in der Web-Seite für Browser-Agenten) | im Seiten-JavaScript | früher Entwurf | **beobachten:** könnte später Drill Designer und Match Generator im Browser für Agenten bedienbar machen |

**Gemeinsamer Nenner ist MCP.** AI Catalog und Poppy zeigen beide auf denselben MCP-Server.
Die Server Card beschreibt ihn. llms.txt erklärt die Werkzeuge in Textform für Sprachmodelle.

### Warum die Dateien noch nicht live sind

- **Domain-Wurzel nötig:** `/.well-known/…` funktioniert nur an der Wurzel einer Domain.
  Unter `flocksserver.github.io/tt-hub/` (GitHub-Pages-Projektseite) geht das nicht.
  TT-Hub muss also auf `flocksserver.de` (oder einer eigenen Subdomain) laufen. Das hängt am neuen Server.
- **Nichts Totes ankündigen:** Die vorbereiteten Dateien verweisen auf `https://flocksserver.de/mcp`.
  Sie kommen erst nach `site/.well-known/`, wenn der MCP-Server dort antwortet.
  `llms.txt` braucht keinen Server und kann sofort mit der Startseite live gehen.
- **Domain im Inhalt:** Läuft TT-Hub unter einer anderen Domain, müssen `domain` in poppy.json,
  die URLs und der `identifier` (`urn:air:<domain>:…`) angepasst werden.

## MCP-Server

**Stand:** v0.1 gebaut in [`mcp/`](../mcp/README.md), mit Tests und Dockerfile, noch nicht im Netz.

- **Endpunkt:** `https://flocksserver.de/mcp`, Streamable HTTP, zustandslos, ohne Anmeldung.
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

Alle Tools haben `readOnlyHint: true`, weil sie nichts verändern.

| Tool | Eingabe | Ausgabe |
|---|---|---|
| `tournament_plan` | `type` (`doubles`/`singles`), `players`, `rounds`, `tables`, `uneven` (`all_play`/`doubles_only`/`valid_only`), `distribute` (`fill`/`even`), `language` (`de`/`en`), optional `player_names` | Strukturiertes JSON: Runden, Tische, Paarungen, Freilose und die Fairness-Statistik (wiederholte Begegnungen, Partner, Freilose) |
| `tournament_sheets` | wie `tournament_plan`, zusätzlich `sheet` (`route_cards`/`referee_sheets`) | PDF als eingebettete Ressource (`application/pdf`) |
| `drill_render` | `rows` (`[{a, b?}]`) **oder** `sequence` (`{a, b?}`), `multiball`, `language` | SVG-Grafik (`image/svg+xml`) plus Hinweise (z. B. Plausibilität) |
| `drill_check` | wie `drill_render` | Fehler je Zeile mit Vorschlag („meinten Sie ‚Mitte‘?“), ohne Grafik |

**Ressourcen** (zum Nachlesen für den Agenten):
- `tt-hub://drills/notation/de` und `…/en`: die Grammatik der Kurzschreibweise
- `tt-hub://drills/examples`: der Beispielkatalog
- `tt-hub://tournament/options`: Erklärung der Optionen und Grenzen

**Prompts** (Vorlagen, die Clients anbieten können):
- `plan_club_tournament`: fragt Spielerzahl, Tische und Zeit ab und ruft dann `tournament_plan` auf
- `design_drill`: macht aus einem Trainingsziel eine Übung in Kurzschreibweise, prüft sie und zeichnet sie

**Regeln (WO/AB):** keine Tools, bis der TTVN zustimmt. Danach z. B. `rules_search` und `rules_section`.

**Später:** Ergebnisse enthalten einen Link, der Turnier bzw. Übung in der Web-App öffnet.
Dafür müssen Match Generator und Drill Designer Parameter in der URL verstehen.

## Fahrplan

1. **Jetzt:** `llms.txt` liegt in der Startseite, die übrigen Dateien sind vorbereitet und validiert
   (Server Card gegen `schema.json` der MCP-Erweiterung, Katalog-Einträge gegen das ARD-Schema).
2. **Neuer Server steht:** TT-Hub auf `flocksserver.de`, damit `llms.txt` live ist.
3. **MCP-Server v0.1** in `mcp/`: **erledigt.** Turnier- und Drill-Tools, Ressourcen, Prompts,
   20 Tests (Engines und End-to-End mit dem MCP-Client des SDK), Docker-Image, CI-Workflow (Tests plus Docker-Build mit Smoke-Test).
4. **Live schalten:** `ai-catalog.json` und `poppy.json` nach `site/.well-known/`, Server Card unter `/mcp/server-card`.
   Optional Eintrag in der offiziellen MCP-Registry (`server.json`).
5. **Danach:** Deep-Links in die Web-Apps, WebMCP beobachten, A2A nur mit eigenem Agenten,
   Regel-Tools nach Zustimmung des TTVN.

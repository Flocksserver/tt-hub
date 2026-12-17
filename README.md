# tt-hub

Landing page and shared shell for the flocksserver table tennis tools
(Drill Designer, Match Generator, WO/AB(C)). See [VISION.md](VISION.md) (German).

## Layout

- `site/spielbetrieb/` – deadlines of league play in Lower Saxony (WO + AB of the TTVN) with iCalendar feeds;
  refresh the data with `python3 scripts/fristen.py <woabgraph>/vis/ics`
- `site/spielbetrieb/glossar/` – glossary of the WO/AB terms (AB = Lower Saxony only); refresh with
  `python3 scripts/glossar.py <woabgraph>/extract_claude/out/graph.json`. The MCP tools `rules_glossary` and
  `league_deadlines` read the same files.
- `site/spielbetrieb/regelwerk/` – WO with the AB of the TTVN from the eBook of the WO/AB(C) app, with an anchor per paragraph;
  rebuild with `python3 scripts/regelwerk.py <app>/android/src/main/assets/eBookApp.html` (needs `bs4`). The MCP tool
  `rules_text` reads `ziffern.json`.
- `/spielbetrieb/` is also an installable web app (`manifest.webmanifest`, `sw.js`): rules, deadlines and glossary
  work offline; bump `CACHE` in `sw.js` when the precache list changes.
- `site/index.html` + `site/home.js` – start page (dashboard with tournament planner, drill composer,
  command palette ⌘K), German and English in one file (`data-l="de|en"`)
- `site/shell/tokens.css` – shared design tokens (colors, type, spacing, dark mode, pillar accents)
- `site/shell/ui.css` – shared components (`tt-` prefix); live reference at `site/design.html`,
  rules in [docs/design-system.md](docs/design-system.md) (German)
- `site/shell/fonts/` – self-hosted Roboto (Latin subset, Apache 2.0)
- `site/shell/tt-shell.js` – `<tt-header>` / `<tt-footer>` web components with a
  language switch; embeddable in any tool with one `<script type="module">` tag
- `site/assets/` – previews of the tools
- `site/llms.txt` – overview for language models
- `mcp/` – MCP server for the tools (tournaments, drills), see [mcp/README.md](mcp/README.md)
- `site/.well-known/` – agent discovery (AI Catalog, Poppy), see [docs/agents.md](docs/agents.md) (German)
- `agents/server-card.json` – checked copy of the MCP Server Card the server serves
- `deploy/` – Caddy + MCP server with Docker Compose for `tt.flocksserver.de`, see [deploy/README.md](deploy/README.md)

## Run locally

```bash
python3 -m http.server 8766 --directory site
```

No build step, no dependencies.

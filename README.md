# tt-hub

Landing page and shared shell for the flocksserver table tennis tools
(Drill Designer, Match Generator, WO/AB(C)). See [VISION.md](VISION.md) (German).

## Layout

- `site/index.html` – landing page, German and English in one file (`data-l="de|en"`)
- `site/shell/tokens.css` – shared design tokens (colors, radius, fonts, dark mode)
- `site/shell/tt-shell.js` – `<tt-header>` / `<tt-footer>` web components with a
  language switch; embeddable in any tool with one `<script type="module">` tag
- `site/assets/` – previews of the tools
- `site/llms.txt` – overview for language models
- `mcp/` – MCP server for the tools (tournaments, drills), see [mcp/README.md](mcp/README.md)
- `agents/` – prepared agent discovery files (AI Catalog, Poppy, MCP Server Card);
  go live once the MCP server runs, see [docs/agents.md](docs/agents.md) (German)

## Run locally

```bash
python3 -m http.server 8766 --directory site
```

No build step, no dependencies.

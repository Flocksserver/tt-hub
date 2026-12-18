# TT-Hub MCP server

[MCP](https://modelcontextprotocol.io) server that makes the TT-Hub table tennis tools usable for AI agents.
It is public, needs no sign-in and stores nothing. The engines are the same code the web apps run:

- **Tournaments:** [social_tournament](https://crates.io/crates/social_tournament), compiled to WASM from
  [tournament_cards_client/wasm](https://github.com/Flocksserver/tournament_cards_client/tree/master/wasm).
  It is the engine of the [Match Generator](https://tt.flocksserver.de/turnier/).
- **Drills:** the modules of the [Drill Designer](https://tt.flocksserver.de/training/).

## Tools, resources, prompts

| Tool | What it does |
|---|---|
| `tournament_plan` | Social tournament (doubles or singles): rounds, tables, pairings, byes and fairness statistics (structured output) |
| `tournament_sheets` | Route cards or referee sheets as PDF (embedded resource) |
| `drill_render` | Drill in shorthand → SVG diagram, plus hints |
| `drill_check` | Validates a drill; returns errors with suggestions (structured output) |
| `drill_live_start` | Starts a live drawing: a six-digit code to say, opened at tt.flocksserver.de/live (HTTP only) |
| `drill_live_status` | Whether a page shows the live drawing (optionally waits for one to connect) |
| `drill_live_update` | Changes a live drawing on every page that follows it: add steps, replace the last one, undo, or replace the whole drill (HTTP only) |
| `rules_text` | Wording of a paragraph ("WO H 2.1.2", "AB A 14 j") with its sub-units and the AB of the TTVN on it, with links (structured output) |
| `rules_glossary` | Explains a term of the WO (DTTB) / AB of the TTVN with paragraphs and related terms; AB terms apply in Lower Saxony only (structured output) |
| `league_deadlines` | Deadlines of league play in Lower Saxony in a period, with the calendar feeds (structured output) |

Resources:

| URI | Content |
|---|---|
| `tt-hub://drills/notation/{de,en}` | Drill grammar |
| `tt-hub://drills/examples/{de,en}` | Example drills |
| `tt-hub://tournament/options` | Tournament parameters and limits |

Prompts: `plan_club_tournament`, `design_drill`.

Tournament and drill results link to the web app with the same setup (`appUrl` in the structured output of `tournament_plan`), so a plan made by an agent can be refined and printed there. Player names are not put into links.

All tools are read-only. Limits:

| Parameter | Limit |
|---|---|
| Players | 200 |
| Rounds | 50 |
| Tables | 100 |
| Drill rows | 30 |

A tournament call runs in its own worker thread and stops after 20 s.
At most `TOURNAMENT_WORKERS` calls run at once; up to 16 more wait, after that the tool answers "busy".

## Run

```bash
npm run engines   # needs git, Rust with wasm32-unknown-unknown, wasm-pack
npm ci
npm test
npm start         # Streamable HTTP on http://127.0.0.1:8080/mcp
```

The server answers on these paths:

| Path | What it serves |
|---|---|
| `POST /mcp` | MCP over Streamable HTTP, stateless: one server instance per request |
| `GET /mcp/server-card` | [MCP Server Card](https://github.com/modelcontextprotocol/experimental-ext-server-card) (`application/mcp-server-card+json`, CORS `*`) |
| `GET /health` | liveness check |

Environment variables:

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8080` | Port the server listens on |
| `HOST` | `127.0.0.1` | Bind address. The Docker image sets `0.0.0.0` |
| `PUBLIC_URL` | `http://localhost:PORT/mcp` | Public URL of the endpoint; goes into the Server Card |
| `TOURNAMENT_WORKERS` | `2` | Tournament calculations at the same time |
| `ALLOWED_HOSTS` | host of `PUBLIC_URL`, `localhost`, `127.0.0.1` | Comma-separated `Host` header allowlist; other hosts get 403 |

Local clients can use stdio instead:

```json
{ "mcpServers": { "tt-hub": { "command": "node", "args": ["/path/to/tt-hub/mcp/src/stdio.js"] } } }
```

## Docker

```bash
docker build -t tt-hub-mcp .
docker run --rm -p 8080:8080 -e PUBLIC_URL=https://tt.flocksserver.de/mcp tt-hub-mcp
```

The first stage builds the engines from the commits pinned in `scripts/build-engines.sh`.
To update an engine, change the pin, run `npm run engines` and `npm test`.

## Protocol versions

The server speaks MCP `2025-11-25`, `2025-06-18` and `2025-03-26`.
That is the set that `NodeStreamableHTTPServerTransport` of SDK 2.5 accepts.
The stateless revision `2026-07-28` is not supported yet.
`agents/server-card.json` must equal `serverCard('https://tt.flocksserver.de/mcp')`; a test checks this.

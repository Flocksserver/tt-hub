# Deploy TT-Hub

The landing page (`site/`) and the MCP server (`mcp/`) run together on one server, behind [Caddy](https://caddyserver.com)
with automatic HTTPS:

| Path | Served by |
|---|---|
| `/`, `/shell/…`, `/assets/…`, `/llms.txt`, `/.well-known/…` | Caddy (static files from `site/`) |
| `/mcp`, `/mcp/server-card` | MCP server container |

Because both start together, the discovery files never point to an endpoint that does not answer.

## Requirements

- A Linux server with Docker Engine and the Compose plugin; about 1 GB RAM.
  The first build compiles the engines with Rust and takes a few minutes.
- Ports 80 and 443 open (TCP; UDP 443 for HTTP/3).
- DNS: `tt.flocksserver.de` points to the server.
  Today it resolves to the old server (151.236.22.66), so switch the record when the new server is ready.
  Caddy can only get a certificate once the record points to it.

## Start

```bash
git clone https://github.com/Flocksserver/tt-hub.git
cd tt-hub/deploy
cp .env.example .env
docker compose up -d --build
```

Check:

```bash
curl -fsS https://tt.flocksserver.de/mcp/server-card
docker compose ps
docker compose logs -f
```

## Update

```bash
cd tt-hub && git pull
cd deploy && docker compose up -d --build
```

Changes to `site/` are live at once, because Caddy reads the folder directly.
To update an engine, change its pin in `mcp/scripts/build-engines.sh`; the next build picks it up.

## Settings (`.env`)

| Variable | Default | Meaning |
|---|---|---|
| `DOMAIN` | `tt.flocksserver.de` | Public host name; goes into the server card and the Host allowlist of the MCP server |
| `SITE_ADDRESS` | `tt.flocksserver.de` | Caddy site address. `:80` serves plain HTTP for any host (tests only) |
| `TOURNAMENT_WORKERS` | `2` | Tournament calculations at the same time; up to 16 more wait, after that requests get "busy" |

## Hardening

- **MCP container:**
  - read-only file system and no Linux capabilities;
  - `no-new-privileges`;
  - at most 768 MB RAM and 2 CPUs;
  - only reachable through Caddy.
- **Tournament calculations:** each runs in its own worker thread and stops after 20 s.
  Only `TOURNAMENT_WORKERS` run at the same time.
- **Caddy:**
  - HSTS, `nosniff`, a referrer policy and a permissions policy;
  - no `Server` header;
  - certificates renew automatically.
- **Not part of this setup:** the firewall, SSH hardening and system updates of the server itself.

## The old homepage

`flocksserver.de` with `impressum.html`, `datenschutz.html` and `ytplayer.html` stays as it is.
TT-Hub links to the imprint and privacy pages there.
**`ytplayer.html` must stay reachable over HTTPS**, because the WO/AB iOS app uses it.

If the old homepage moves to the same server later, add a second site block to the `Caddyfile`:

```
flocksserver.de, www.flocksserver.de {
	root * /srv/homepage
	file_server
}
```

Then mount the folder in `compose.yaml`.

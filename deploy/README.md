# Deploy TT-Hub

The landing page (`site/`) and the MCP server (`mcp/`) run together on one server, behind [Caddy](https://caddyserver.com)
with automatic HTTPS:

| Path | Served by |
|---|---|
| `/`, `/shell/…`, `/assets/…`, `/llms.txt`, `/.well-known/…` | Caddy (static files from `site/`) |
| `/mcp`, `/mcp/server-card` | MCP server container |
| `flocksserver.de` (old homepage, `www.` redirects there) | Caddy (static files from `HOMEPAGE_DIR`) |

Because both start together, the discovery files never point to an endpoint that does not answer.

## Requirements

- A Linux server with Docker Engine and the Compose and buildx plugins; about 1 GB RAM.
  Today: Hetzner CPX02 (1 vCPU, 1 GB, 2 GB swap), `5.222.132.137` / `2a01:4f9:c018:812d::1`, user `marcel`.
- Ports 80 and 443 open (TCP; UDP 443 for HTTP/3).
- DNS: `flocksserver.de`, `www.flocksserver.de` and `tt.flocksserver.de` point to the server.
  Caddy can only get a certificate once a record points to it.

## Deploy from your computer (small servers)

`deploy.sh` builds the engines locally (Rust and wasm-pack needed there), copies `deploy/`, `site/` and `mcp/`
with rsync and starts everything with `Dockerfile.prebuilt`, so the server never compiles Rust:

```bash
deploy/deploy.sh marcel@5.222.132.137 -i ~/.ssh/tt_hub
```

On the first run `.env` is created from `.env.example`; set the small-server values there.

## Start on the server itself

```bash
git clone https://github.com/Flocksserver/tt-hub.git
cd tt-hub/deploy
cp .env.example .env
docker compose up -d --build
```

The default `Dockerfile` compiles the engines with Rust; that takes a few minutes and more than 1 GB RAM.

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
| `MCP_DOCKERFILE` | `Dockerfile` | `Dockerfile.prebuilt` uses engines built beforehand (`deploy.sh`) |
| `MCP_MEM_LIMIT`, `MCP_CPUS` | `768m`, `2` | Limits of the MCP container; `400m` and `1` on a 1 GB server |
| `HOMEPAGE_DIR` | `./homepage` | Folder of the old homepage on the server |
| `HOMEPAGE_ADDRESS`, `HOMEPAGE_WWW` | `flocksserver.de`, `www.flocksserver.de` | Caddy addresses of the homepage and its www redirect |
| `HOMEPAGE_TLS`, `CERTS_DIR` | `auto`, `./certs` | `files`: use `CERTS_DIR/flocksserver.de/{fullchain,privkey}.pem` instead of ACME |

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

`flocksserver.de` (old homepage with `impressum.html` and `datenschutz.html`) runs on the same server.
The files are not part of this repository: they live in `HOMEPAGE_DIR` on the server
(a backup of the old server is on Marcel's Mac).
**`ytplayer.html` must stay reachable over HTTPS**, because the WO/AB iOS app uses it.

To move servers without a gap, the old certificate of `flocksserver.de` is used at first (`HOMEPAGE_TLS=files`,
valid until 2027-02-01). Once DNS points to the new server, switch to `HOMEPAGE_TLS=auto`.

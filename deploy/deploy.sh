#!/bin/sh
# Deploys TT-Hub to a server with Docker: builds the engines here, copies the bundle,
# starts Caddy and the MCP server there. The server needs Docker with compose and buildx
# and a deploy/.env (see .env.example); it is created from .env.example on the first run.
#   deploy/deploy.sh marcel@5.222.132.137 [ssh options]
set -eu
TARGET=${1:?usage: deploy.sh user@host [ssh options]}
shift
ROOT=$(cd "$(dirname "$0")/.." && pwd)
DIR=tt-hub

(cd "$ROOT/mcp" && npm run --silent engines)

# --inplace keeps the inode of the bind-mounted Caddyfile, so Caddy sees the new version
rsync -az --inplace --delete -e "ssh $*" \
  --exclude node_modules --exclude .cache --exclude .env --exclude .git \
  "$ROOT/deploy" "$ROOT/site" "$ROOT/mcp" "$TARGET:$DIR/"

ssh "$@" "$TARGET" "set -e
cd $DIR/deploy
[ -f .env ] || cp .env.example .env
docker compose up -d --build --wait --wait-timeout 120
docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
docker image prune -f >/dev/null
docker compose ps --format 'table {{.Service}}\t{{.Status}}'"

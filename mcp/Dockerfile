# TT-Hub MCP server. Build context: this folder (mcp/).
#   docker build -t tt-hub-mcp .
#   docker run --rm -p 8080:8080 -e PUBLIC_URL=https://tt.flocksserver.de/mcp tt-hub-mcp

# 1. Engines: social_tournament as WASM and the Drill Designer modules, from pinned commits.
FROM rust:1-slim AS engines
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates curl \
 && rm -rf /var/lib/apt/lists/* \
 && rustup target add wasm32-unknown-unknown \
 && cargo install wasm-pack --version 0.13.1 --locked
WORKDIR /build
COPY scripts/build-engines.sh scripts/
RUN sh scripts/build-engines.sh

# 2. Runtime
FROM node:22-alpine
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src src
COPY --from=engines /build/engines engines
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --start-interval=2s CMD wget -qO- http://127.0.0.1:8080/health || exit 1
CMD ["node", "src/http.js"]

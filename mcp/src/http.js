// Streamable HTTP entry point: stateless, one MCP server per request.
//
//   POST/GET/DELETE /mcp        MCP endpoint
//   GET /mcp/server-card        MCP Server Card (SEP-2127)
//   GET /mcp/live/<code>[/events]  live drawings for the Drill Designer (live.js)
//   GET /health                 liveness
//
// Environment:
//   PORT           default 8080
//   HOST           default 127.0.0.1 (use 0.0.0.0 in a container)
//   PUBLIC_URL     public URL of the MCP endpoint, default http://localhost:PORT/mcp
//   ALLOWED_HOSTS  comma-separated Host header names, default: the host of PUBLIC_URL, localhost, 127.0.0.1
import { createServer as createHttpServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { hostHeaderValidation, NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import { createServer, SERVER_INFO } from './server.js';
import { handleLiveRequest, liveStore } from './live.js';

// What NodeStreamableHTTPServerTransport accepts (SDK 2.5); 2026-07-28 is rejected by it.
export const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];

export function serverCard(publicUrl) {
  const site = new URL('/', publicUrl).href;
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
    name: 'de.flocksserver/tt-hub',
    title: SERVER_INFO.title,
    version: SERVER_INFO.version,
    description: 'Table tennis tools: fair social tournament schedules with PDF sheets, drill diagrams from shorthand, league rules WO/AB with glossary and deadlines (Lower Saxony).',
    websiteUrl: site,
    icons: [{ src: new URL('assets/favicon.svg', site).href, mimeType: 'image/svg+xml' }],
    remotes: [{ type: 'streamable-http', url: publicUrl, supportedProtocolVersions: PROTOCOL_VERSIONS }],
  };
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id',
};

export function startHttpServer({
  port = Number(process.env.PORT || 8080),
  host = process.env.HOST || '127.0.0.1',
  publicUrl = process.env.PUBLIC_URL,
  allowedHosts = process.env.ALLOWED_HOSTS,
  log = console.log,
  live = liveStore,
} = {}) {
  const url = publicUrl || `http://localhost:${port}/mcp`;
  const hosts = allowedHosts
    ? allowedHosts.split(',').map((h) => h.trim()).filter(Boolean)
    : [...new Set([new URL(url).hostname, 'localhost', '127.0.0.1'])];
  const validateHost = hostHeaderValidation(hosts);
  const card = JSON.stringify(serverCard(url), null, 2);

  const httpServer = createHttpServer(async (req, res) => {
    const started = Date.now();
    res.on('finish', () => log(`${req.method} ${req.url} ${res.statusCode} ${Date.now() - started}ms`));
    const path = new URL(req.url, 'http://x').pathname;

    if (path === '/health') {
      res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
      return;
    }
    if (!validateHost(req, res)) return;
    for (const [k, v] of Object.entries(CORS)) res.setHeader(k, v);
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }
    if (handleLiveRequest(req, res, path, live)) return;
    if (path === '/mcp/server-card' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/mcp-server-card+json', 'Cache-Control': 'public, max-age=3600' }).end(card);
      return;
    }
    if (path !== '/mcp') {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('not found');
      return;
    }
    try {
      const server = createServer({ live });
      const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      res.on('close', () => {
        transport.close();
        server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res);
    } catch (e) {
      log(`error: ${e && e.stack ? e.stack : e}`);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain' }).end('internal error');
    }
  });

  return new Promise((resolve) => {
    httpServer.listen(port, host, () => {
      log(`TT-Hub MCP ${SERVER_INFO.version} on http://${host}:${httpServer.address().port}/mcp (public ${url})`);
      resolve(httpServer);
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = await startHttpServer();
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

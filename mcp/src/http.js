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
    description: 'Table tennis tools: fair social tournament schedules with PDF sheets, drill diagrams from shorthand, live drawing while the user talks, league rules WO/AB with glossary and deadlines (Lower Saxony).',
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

const MAX_BODY = 1024 * 1024;

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/**
 * What a JSON-RPC message asks for, for the request log: the method, the tool and the client
 * name, never arguments (" initialize claude-ai", " tools/call drill_live_update").
 */
export function rpcSummary(body) {
  const one = (m) => {
    if (!m || typeof m.method !== 'string') return 'response';
    if (m.method === 'tools/call') return `tools/call ${String(m.params?.name ?? '').slice(0, 40)}`;
    if (m.method === 'initialize') return `initialize ${String(m.params?.clientInfo?.name ?? '?').replace(/\s+/g, '_').slice(0, 40)}`;
    return m.method.slice(0, 40);
  };
  return ` ${(Array.isArray(body) ? body : [body]).map(one).join(',')}`;
}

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
  live.log = log;

  const httpServer = createHttpServer(async (req, res) => {
    const started = Date.now();
    let rpc = '';
    res.on('finish', () => log(`${req.method} ${req.url} ${res.statusCode} ${Date.now() - started}ms${rpc}`));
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
    let body;
    if (req.method === 'POST') {
      try {
        body = JSON.parse(await readBody(req));
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' })
          .end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32700, message: 'Parse error' }, id: null }));
        return;
      }
      rpc = rpcSummary(body);
    }
    try {
      const server = createServer({ live });
      const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      res.on('close', () => {
        transport.close();
        server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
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

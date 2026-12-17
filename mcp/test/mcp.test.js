// End to end: the HTTP server with a real MCP client.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { PROTOCOL_VERSIONS, serverCard, startHttpServer } from '../src/http.js';

let httpServer;
let base;
let client;

before(async () => {
  httpServer = await startHttpServer({ port: 0, log: () => {} });
  base = `http://127.0.0.1:${httpServer.address().port}`;
  client = new Client({ name: 'tt-hub-test', version: '0.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));
});

after(async () => {
  await client.close();
  await new Promise((r) => httpServer.close(r));
});

test('negotiates a protocol version the server card lists', () => {
  assert.ok(PROTOCOL_VERSIONS.includes(client.getNegotiatedProtocolVersion()), client.getNegotiatedProtocolVersion());
});

test('lists the tools, resources and prompts', async () => {
  const tools = (await client.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(tools, ['drill_check', 'drill_render', 'league_deadlines', 'rules_glossary', 'rules_text', 'tournament_plan', 'tournament_sheets']);
  const resources = (await client.listResources()).resources.map((r) => r.uri).sort();
  assert.deepEqual(resources, [
    'tt-hub://drills/examples/de', 'tt-hub://drills/examples/en',
    'tt-hub://drills/notation/de', 'tt-hub://drills/notation/en',
    'tt-hub://tournament/options',
  ]);
  const prompts = (await client.listPrompts()).prompts.map((p) => p.name).sort();
  assert.deepEqual(prompts, ['design_drill', 'plan_club_tournament']);
});

test('tournament_plan returns structured rounds and a readable summary', async () => {
  const r = await client.callTool({ name: 'tournament_plan', arguments: { type: 'doubles', players: 16, rounds: 5, tables: 4, language: 'en' } });
  assert.ok(!r.isError, JSON.stringify(r.content));
  assert.equal(r.structuredContent.rounds.length, 5);
  assert.equal(r.structuredContent.statistics.repeatedEncounters, 0);
  assert.match(r.content[0].text, /Perfect: nobody meets anybody twice/);
  assert.equal(r.structuredContent.appUrl,
    'https://tt.flocksserver.de/turnier/?type=doubles&players=16&rounds=5&tables=4&uneven=all_play&distribute=fill&lang=en');
  assert.ok(r.content[0].text.includes(r.structuredContent.appUrl));
});

test('tournament_plan rejects invalid input', async () => {
  const r = await client.callTool({ name: 'tournament_plan', arguments: { type: 'doubles', players: 1000, rounds: 5, tables: 4 } });
  assert.equal(r.isError, true);
});

test('tournament_sheets embeds a PDF', async () => {
  const r = await client.callTool({ name: 'tournament_sheets', arguments: { type: 'singles', players: 6, rounds: 3, tables: 3, sheet: 'route_cards', player_names: ['A', 'B', 'C', 'D', 'E', 'F'] } });
  assert.ok(!r.isError, JSON.stringify(r.content));
  const pdf = r.content.find((c) => c.type === 'resource').resource;
  assert.equal(pdf.mimeType, 'application/pdf');
  assert.equal(Buffer.from(pdf.blob, 'base64').subarray(0, 5).toString(), '%PDF-');
});

test('drill_render returns an SVG image', async () => {
  const r = await client.callTool({ name: 'drill_render', arguments: { rows: [{ a: 'FHT from FH to middle', b: 'Block to BH' }], language: 'en' } });
  assert.ok(!r.isError, JSON.stringify(r.content));
  const img = r.content.find((c) => c.type === 'image');
  assert.equal(img.mimeType, 'image/svg+xml');
  assert.match(Buffer.from(img.data, 'base64').toString(), /^<svg/);
  assert.ok(r.content[1].text.includes('https://tt.flocksserver.de/training/?a=FHT+from+FH+to+middle&b=Block+to+BH&lang=en'));
});

test('drill_render reports notation errors as tool errors', async () => {
  const r = await client.callTool({ name: 'drill_render', arguments: { rows: [{ a: 'VHT in Mittte' }] } });
  assert.equal(r.isError, true);
  assert.match(r.content[0].text, /Mitte/);
});

test('drill_check needs exactly one of rows and sequence', async () => {
  const r = await client.callTool({ name: 'drill_check', arguments: {} });
  assert.equal(r.isError, true);
});

test('resources and prompts resolve', async () => {
  const notation = await client.readResource({ uri: 'tt-hub://drills/notation/en' });
  assert.match(notation.contents[0].text, /Notation/);
  const examples = JSON.parse((await client.readResource({ uri: 'tt-hub://drills/examples/de' })).contents[0].text);
  assert.ok(examples.length > 3);
  const prompt = await client.getPrompt({ name: 'design_drill', arguments: { goal: 'footwork' } });
  assert.match(prompt.messages[0].content.text, /drill_check/);
});

test('serves the server card, matching agents/server-card.json for the public URL', async () => {
  const res = await fetch(`${base}/mcp/server-card`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/mcp-server-card+json');
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  assert.match((await res.json()).remotes[0].url, /\/mcp$/);
  const published = JSON.parse(fs.readFileSync(new URL('../../agents/server-card.json', import.meta.url)));
  assert.deepEqual(serverCard('https://tt.flocksserver.de/mcp'), published);
});

test('rejects foreign Host headers', async () => {
  const status = await new Promise((resolve, reject) => {
    http.get(`${base}/mcp/server-card`, { headers: { Host: 'evil.example' } }, (res) => { res.resume(); resolve(res.statusCode); }).on('error', reject);
  });
  assert.equal(status, 403);
});

test('rules_glossary explains a term and marks AB terms as Lower Saxony only', async () => {
  const r = await client.callTool({ name: 'rules_glossary', arguments: { query: 'Sperrvermerk' } });
  assert.ok(!r.isError, JSON.stringify(r.content));
  assert.equal(r.structuredContent.terms[0].term, 'Sperrvermerk');
  assert.match(r.structuredContent.terms[0].url, /\/spielbetrieb\/glossar\/#b-sperrvermerk$/);
  assert.match(r.structuredContent.terms[0].paragraphs[0].url, /\/spielbetrieb\/regelwerk\/#(WO|AB)-/);
  assert.match(r.content[0].text, /Lower Saxony/);
  const ab = await client.callTool({ name: 'rules_glossary', arguments: { query: 'a', origin: 'AB', limit: 3 } });
  assert.ok(ab.isError || ab.structuredContent.terms.every((t) => t.origin === 'AB' && /Lower Saxony/.test(t.scope)));
});

test('league_deadlines lists the deadlines of a period', async () => {
  const r = await client.callTool({ name: 'league_deadlines', arguments: { group: 'verein', from: '2026-12-01', days: 31 } });
  assert.ok(!r.isError, JSON.stringify(r.content));
  const d = r.structuredContent.deadlines;
  assert.ok(d.length > 0 && d.every((x) => x.group === 'verein' && x.end >= '2026-12-01' && x.start <= '2027-01-01'));
  assert.ok(d.some((x) => x.paragraph === 'WO H 2.1.2'), JSON.stringify(d.map((x) => x.paragraph)));
  assert.ok(r.structuredContent.calendars.some((c) => c.url.endsWith('/ics/fristen-verein.ics')));
});

test('rules_text returns the wording with the AB on it and falls back to the enclosing paragraph', async () => {
  const r = await client.callTool({ name: 'rules_text', arguments: { ref: 'H 2.1.2' } });
  assert.ok(!r.isError, JSON.stringify(r.content));
  assert.equal(r.structuredContent.found, 'WO H 2.1.2');
  assert.match(r.structuredContent.blocks[0].text, /Zeitfenster/);
  assert.match(r.structuredContent.blocks[0].url, /regelwerk\/#WO-H-2\.1\.2$/);
  const ab = await client.callTool({ name: 'rules_text', arguments: { ref: 'AB A 14 j' } });
  assert.equal(ab.structuredContent.blocks[0].origin, 'AB');
  assert.match(ab.content[0].text, /Lower Saxony only/);
  const near = await client.callTool({ name: 'rules_text', arguments: { ref: 'WO H 2.1.2.9' } });
  assert.equal(near.structuredContent.found, 'WO H 2.1.2');
  assert.equal(near.structuredContent.exact, false);
  const none = await client.callTool({ name: 'rules_text', arguments: { ref: 'XY 1' } });
  assert.ok(none.isError);
});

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
  assert.deepEqual(tools, ['drill_check', 'drill_live_start', 'drill_live_status', 'drill_live_update', 'drill_render', 'league_deadlines', 'rules_glossary', 'rules_text', 'tournament_plan', 'tournament_sheets']);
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

/** Reads Server-Sent Events of a GET until `count` events of `name` arrived. */
function readEvents(url, name, count) {
  return new Promise((resolve, reject) => {
    const events = [];
    const req = http.get(url, (res) => {
      if (res.statusCode !== 200) { reject(new Error(`status ${res.statusCode}`)); return; }
      let buf = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        buf += chunk;
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i);
          buf = buf.slice(i + 2);
          const ev = /^event: (.+)$/m.exec(block);
          const data = /^data: (.+)$/m.exec(block);
          if (ev && ev[1] === name) events.push(JSON.parse(data[1]));
          if (events.length === count) { req.destroy(); resolve(events); return; }
        }
      });
    });
    req.on('error', (e) => { if (events.length < count) reject(e); });
  });
}

test('live drawing: start, follow the event stream, update', async () => {
  const start = await client.callTool({ name: 'drill_live_start', arguments: { language: 'de' } });
  assert.ok(!start.isError, JSON.stringify(start.content));
  const { code, spoken, url } = start.structuredContent;
  assert.match(code, /^\d{6}$/);
  assert.equal(spoken, `${code.slice(0, 3)} ${code.slice(3)}`);
  assert.equal(url, `https://tt.flocksserver.de/training/?live=${code}&lang=de`);
  assert.match(start.content[0].text, /tt\.flocksserver\.de\/live/);

  const before = await (await fetch(`${base}/mcp/live/${code}`)).json();
  assert.equal(before.version, 0);
  assert.equal(before.drill, null);

  // the first event is the current state, the second the update
  const stream = readEvents(`${base}/mcp/live/${code}/events`, 'drill', 2);
  await new Promise((r) => setTimeout(r, 100));
  const up = await client.callTool({ name: 'drill_live_update', arguments: { code: spoken, rows: [{ a: 'VHT aus VH in Mitte', b: 'Block in RH' }], title: 'Test' } });
  assert.ok(!up.isError, JSON.stringify(up.content));
  assert.equal(up.content[0].text, 'Shown (1 step).');
  const [first, second] = await stream;
  assert.equal(first.version, 0);
  assert.deepEqual(second.drill, { mode: 'table', rows: [{ a: 'VHT aus VH in Mitte', b: 'Block in RH' }], multiball: false, title: 'Test' });

  const seq = await client.callTool({ name: 'drill_live_update', arguments: { code, sequence: { a: 'VH Mitte RH' }, multiball: true } });
  assert.ok(!seq.isError, JSON.stringify(seq.content));
  const after = await (await fetch(`${base}/mcp/live/${code}`)).json();
  assert.deepEqual(after.drill, { mode: 'sequence', seqA: 'VH Mitte RH', seqB: '', multiball: true, title: 'Test' }); // the title is kept
  assert.equal(after.version, 2);
});

test('live drawing: errors are not sent, unknown codes are refused', async () => {
  const { structuredContent: { code } } = await client.callTool({ name: 'drill_live_start', arguments: {} });
  const bad = await client.callTool({ name: 'drill_live_update', arguments: { code, rows: [{ a: 'VHT aus VH in Nirgendwo' }] } });
  assert.equal(bad.isError, true);
  assert.match(bad.content[0].text, /Not sent/);
  assert.equal((await (await fetch(`${base}/mcp/live/${code}`)).json()).version, 0);

  const other = code === '999999' ? '999998' : '999999';
  const unknown = await client.callTool({ name: 'drill_live_update', arguments: { code: other, rows: [{ a: 'VHT aus VH in Mitte' }] } });
  assert.equal(unknown.isError, true);
  assert.match(unknown.content[0].text, /drill_live_start/);
  const notACode = await client.callTool({ name: 'drill_live_update', arguments: { code: 'abc', rows: [{ a: 'VHT aus VH in Mitte' }] } });
  assert.match(notACode.content[0].text, /six digits/);

  assert.equal((await fetch(`${base}/mcp/live/${other}`)).status, 404);
  assert.equal((await fetch(`${base}/mcp/live/${other}/events`)).status, 404);
  assert.equal((await fetch(`${base}/mcp/live/${code}`, { method: 'POST' })).status, 405);
});

test('live drawing: the start guides the user, the status sees the page connect', async () => {
  const start = await client.callTool({ name: 'drill_live_start', arguments: { language: 'de' } });
  const { code } = start.structuredContent;
  const text = start.content[0].text;
  assert.match(text, /open tt\.flocksserver\.de\/live/);
  assert.ok(text.includes(code.split('').join(' ')), 'code digit by digit');
  assert.match(text, /drill_live_status/);

  const none = await client.callTool({ name: 'drill_live_status', arguments: { code } });
  assert.equal(none.structuredContent.connected, false);
  assert.match(none.content[0].text, /No page shows/);

  // the page connects while the assistant waits
  const waiting = client.callTool({ name: 'drill_live_status', arguments: { code, wait_seconds: 5 } });
  await new Promise((r) => setTimeout(r, 200));
  const stream = readEvents(`${base}/mcp/live/${code}/events`, 'drill', 1);
  const t0 = Date.now();
  const seen = await waiting;
  assert.ok(Date.now() - t0 < 2000, 'returns as soon as the page connects');
  assert.equal(seen.structuredContent.connected, true);
  assert.match(seen.content[0].text, /I can see you're in/);
  await stream;
});

test('live drawing: a longer session is reminded once of the coffee link', async () => {
  const { structuredContent: { code } } = await client.callTool({ name: 'drill_live_start', arguments: {} });
  const texts = [];
  for (let i = 0; i < 13; i++) {
    const r = await client.callTool({ name: 'drill_live_update', arguments: { code, rows: [{ a: 'VHT aus VH in Mitte' }] } });
    texts.push(r.content[0].text);
  }
  const reminded = texts.map((t, i) => (t.includes('buymeacoffee.com/flocksservK') ? i + 1 : 0)).filter(Boolean);
  assert.deepEqual(reminded, [12]);
});

test('live drawing: steps are added, corrected and undone without resending the drill', async () => {
  const { structuredContent: { code } } = await client.callTool({ name: 'drill_live_start', arguments: {} });
  const call = (args) => client.callTool({ name: 'drill_live_update', arguments: { code, ...args } });
  const drill = async () => (await (await fetch(`${base}/mcp/live/${code}`)).json()).drill;

  const first = await call({ add_rows: [{ a: 'Aufschlag kurz in RH', b: 'Schupf in RH' }], title: 'Eröffnung' });
  assert.match(first.content[0].text, /^Saved \(1 step\), but nobody has opened it yet: code \d{3} \d{3} at tt\.flocksserver\.de\/live\/\.$/);
  await call({ add_rows: [{ a: 'VHT aus RH in Mitte', b: 'Block in VH' }, { a: 'VHT aus VH in RH' }] });
  assert.deepEqual((await drill()).rows.map((r) => r.a), ['Aufschlag kurz in RH', 'VHT aus RH in Mitte', 'VHT aus VH in RH']);
  await call({ replace_last_row: { a: 'VHT aus VH in Mitte', b: 'frei' } });
  assert.deepEqual((await drill()).rows.at(-1), { a: 'VHT aus VH in Mitte', b: 'frei' });
  await call({ remove_last_rows: 2 });
  const d = await drill();
  assert.deepEqual(d, { mode: 'table', rows: [{ a: 'Aufschlag kurz in RH', b: 'Schupf in RH' }], multiball: false, title: 'Eröffnung' });

  const hinted = await call({ add_rows: [{ a: 'VHT aus VH in RH', b: 'Block in RH' }] });
  assert.match(hinted.content[0].text, /^Saved \(2 steps\).*\nHint row 2, player A: /);
  const quiet = await call({ add_rows: [{ a: 'VHT in Mitte' }] });
  assert.doesNotMatch(quiet.content[0].text, /Hint/, 'hints of earlier steps are not repeated');
  await call({ remove_last_rows: 2 });

  const bad = await call({ replace_last_row: { a: 'VHT in Nirgendwo' } });
  assert.equal(bad.isError, true);
  assert.equal((await drill()).rows.length, 1);
  const two = await call({ add_rows: [{ a: 'VHT in RH' }], remove_last_rows: 1 });
  assert.match(two.content[0].text, /only one of/);
  const nothing = await call({});
  assert.match(nothing.content[0].text, /Nothing to change/);

  await call({ sequence: { a: 'VH Mitte RH' } });
  const seqAdd = await call({ add_rows: [{ a: 'VHT in RH' }] });
  assert.match(seqAdd.content[0].text, /is a sequence/);
  await call({ multiball: true });
  assert.deepEqual(await drill(), { mode: 'sequence', seqA: 'VH Mitte RH', seqB: '', multiball: true, title: 'Eröffnung' });
});

test('the request log names the JSON-RPC method and tool, never arguments', async () => {
  const { rpcSummary } = await import('../src/http.js');
  assert.equal(rpcSummary({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'drill_live_update', arguments: { code: '123456' } } }), ' tools/call drill_live_update');
  assert.equal(rpcSummary({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'Some Client' } } }), ' initialize Some_Client');
  assert.equal(rpcSummary([{ jsonrpc: '2.0', method: 'notifications/initialized' }, { jsonrpc: '2.0', id: 2, result: {} }]), ' notifications/initialized,response');
  const r = await fetch(`${base}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: '{nope' });
  assert.equal(r.status, 400);
});

test('the discovery files cover every tool', async () => {
  // tool prefix → what its description must mention; a new kind of tool needs an entry here
  const topics = { tournament: /tournament/, drill_live: /live/, drill: /drill/, rules_text: /rules/, rules_glossary: /glossary/, league: /deadlines/ };
  const read = (f) => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
  const llms = read('site/llms.txt');
  const descriptions = {
    'poppy.json': JSON.parse(read('site/.well-known/poppy.json')).apis[0].description,
    'ai-catalog.json': JSON.parse(read('site/.well-known/ai-catalog.json')).entries[0].description,
    'server card': serverCard('https://tt.flocksserver.de/mcp').description,
  };
  for (const { name } of (await client.listTools()).tools) {
    assert.ok(llms.includes(`\`${name}\``), `llms.txt names ${name}`);
    const topic = Object.keys(topics).find((t) => name.startsWith(t));
    assert.ok(topic, `no topic for ${name}`);
    for (const [file, text] of Object.entries(descriptions)) assert.match(text, topics[topic], `${file} covers ${name}`);
  }
});

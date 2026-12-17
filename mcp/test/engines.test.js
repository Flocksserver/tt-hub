import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkDrill, drillExamples, renderDrill, serialize } from '../src/engines/drill.js';
import { LIMITS, plan, sheets, TournamentError } from '../src/engines/tournament.js';

test('22 players, 6 rounds of doubles: perfect, one table plays a single', async () => {
  const r = await plan({ type: 'doubles', players: 22, rounds: 6, tables: 6 });
  assert.equal(r.rounds.length, 6);
  assert.equal(r.statistics.repeatedEncounters, 0);
  for (const round of r.rounds) {
    const played = round.matches.flatMap((m) => [...m.sideA, ...m.sideB]);
    assert.equal(new Set(played).size, 22, 'everybody plays exactly once per round');
  }
});

test('player names are used in the given order', async () => {
  const r = await plan({ type: 'singles', players: 4, rounds: 3, tables: 2, language: 'en', player_names: ['Ann', 'Bob', 'Cy', 'Di'] });
  const names = new Set(r.rounds.flatMap((x) => x.matches.flatMap((m) => [...m.sideA, ...m.sideB])));
  assert.deepEqual([...names].sort(), ['Ann', 'Bob', 'Cy', 'Di']);
});

test('wrong number of names is rejected', async () => {
  await assert.rejects(plan({ type: 'singles', players: 4, rounds: 1, tables: 2, player_names: ['A', 'B'] }), TournamentError);
});

test('engine errors become TournamentError', async () => {
  await assert.rejects(plan({ type: 'doubles', players: 8, rounds: 2, tables: 0 }), /table/);
});

test('sheets are a PDF', async () => {
  const pdf = await sheets({ type: 'doubles', players: 8, rounds: 3, tables: 2, sheet: 'referee_sheets', language: 'en' });
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
});

test('drill renders to SVG, German and English', () => {
  const de = renderDrill({ rows: [{ a: 'VHT aus VH in Mitte', b: 'Block in RH' }, { a: 'RHT aus RH in RH', b: 'frei' }] });
  assert.deepEqual(de.errors, []);
  assert.equal(de.steps, 2);
  assert.match(de.svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(de.svg, /<\/svg>$/);
  const en = renderDrill({ sequence: { a: 'FHT to BH, BHT to FH' }, language: 'en' });
  assert.deepEqual(en.errors, []);
  assert.ok(en.svg.includes('<path'));
});

test('drill errors carry a suggestion', () => {
  const r = checkDrill({ rows: [{ a: 'VHT aus VH in Mittte' }] });
  assert.equal(r.valid, false);
  assert.equal(r.errors[0].row, 1);
  assert.equal(r.errors[0].player, 'A');
  assert.equal(r.errors[0].suggestion, 'Mitte');
});

test('every example drill renders without errors', () => {
  for (const lang of ['de', 'en']) {
    for (const ex of drillExamples(lang)) {
      const r = renderDrill({ rows: ex.rows, multiball: ex.multiball, language: lang });
      assert.deepEqual(r.errors, [], `${lang} ${ex.name}`);
      assert.ok(r.svg, `${lang} ${ex.name}`);
    }
  }
});

test('serializer escapes text and attributes', () => {
  const el = { tagName: 't', attrs: { a: '"<&>' }, children: [], textContent: '<b> & c' };
  assert.equal(serialize(el), '<t a="&quot;&lt;&amp;&gt;">&lt;b&gt; &amp; c</t>');
});

test('too many parallel tournament calls are queued, then refused', async () => {
  const saved = { workers: LIMITS.workers, queue: LIMITS.queue };
  Object.assign(LIMITS, { workers: 1, queue: 1 });
  try {
    const p = { type: 'doubles', players: 16, rounds: 4, tables: 4 };
    const results = await Promise.allSettled([plan(p), plan(p), plan(p)]);
    assert.deepEqual(results.map((r) => r.status), ['fulfilled', 'fulfilled', 'rejected']);
    assert.match(results[2].reason.message, /busy/);
    assert.equal((await plan(p)).rounds.length, 4, 'slots are released again');
  } finally {
    Object.assign(LIMITS, saved);
  }
});

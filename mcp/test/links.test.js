import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drillDesignerUrl, matchGeneratorUrl } from '../src/links.js';

test('match generator link carries the setup, not the names', () => {
  const url = new URL(matchGeneratorUrl({ type: 'singles', players: 6, rounds: 3, tables: 3, uneven: 'valid_only', distribute: 'even', sheet: 'referee_sheets', language: 'de', player_names: ['A', 'B', 'C', 'D', 'E', 'F'] }));
  assert.deepEqual(Object.fromEntries(url.searchParams), { type: 'singles', players: '6', rounds: '3', tables: '3', distribute: 'even', sheet: 'referee_sheets', lang: 'de' });
});

test('drill designer link: rows, sequence, multiball', () => {
  const rows = new URL(drillDesignerUrl({ rows: [{ a: 'VHT in RH', b: 'Block' }, { a: 'RHT in VH', b: '' }] }));
  assert.deepEqual(rows.searchParams.getAll('a'), ['VHT in RH', 'RHT in VH']);
  assert.deepEqual(rows.searchParams.getAll('b'), ['Block', '']);
  const seq = new URL(drillDesignerUrl({ sequence: { a: 'VH Mitte RH', b: 'x' }, multiball: true }));
  assert.equal(seq.search, '?seq=VH+Mitte+RH&mb=1');
  const many = new URL(drillDesignerUrl({ rows: Array.from({ length: 12 }, () => ({ a: 'VHT', b: '' })) }));
  assert.equal(many.searchParams.getAll('a').length, 10);
});

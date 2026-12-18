import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLiveStore, normalizeCode, spokenCode } from '../src/live.js';

test('codes: six digits, said and typed with spaces or dashes', () => {
  assert.equal(normalizeCode('482917'), '482917');
  assert.equal(normalizeCode(' 482 917 '), '482917');
  assert.equal(normalizeCode('482-917'), '482917');
  assert.equal(normalizeCode('48291'), null);
  assert.equal(normalizeCode('4829170'), null);
  assert.equal(normalizeCode('abcdef'), null);
  assert.equal(normalizeCode(undefined), null);
  assert.equal(spokenCode('482917'), '482 917');
});

test('a live drawing tells its listeners and expires after the last update', () => {
  let t = 0;
  const store = createLiveStore({ now: () => t, ttlMs: 1000 });
  const { code } = store.start();
  assert.match(code, /^[1-9]\d{5}$/);
  const seen = [];
  store.subscribe(code, (e) => seen.push(e.type === 'drill' ? e.state.version : e.type));
  assert.equal(store.get(code).viewers, 1);

  t = 900;
  assert.equal(store.update(code, { mode: 'table', rows: [] }).version, 1);
  t = 1800; // 900 after the update: still alive
  assert.equal(store.get(code).version, 1);
  t = 1900;
  assert.equal(store.get(code), null);
  assert.equal(store.update(code, {}), null);
  assert.deepEqual(seen, [1, 'end']);
  assert.equal(store.subscribe(code, () => {}), null);
});

test('the oldest live drawing makes room when there are too many', () => {
  let t = 0;
  const store = createLiveStore({ now: () => t, max: 2 });
  const a = store.start().code;
  t = 1;
  const b = store.start().code;
  t = 2;
  store.update(a, {}); // a is now newer than b
  t = 3;
  const c = store.start().code;
  assert.equal(store.size, 2);
  assert.equal(store.get(b), null);
  assert.ok(store.get(a) && store.get(c));
});

test('waiting for a viewer resolves when a page subscribes, or after the timeout', async () => {
  const store = createLiveStore();
  const { code } = store.start();
  assert.equal((await store.waitForViewer(code, 0)).viewers, 0);
  assert.equal((await store.waitForViewer(code, 20)).viewers, 0);
  const waiting = store.waitForViewer(code, 5000);
  setTimeout(() => store.subscribe(code, () => {}), 10);
  const t0 = Date.now();
  assert.equal((await waiting).viewers, 1);
  assert.ok(Date.now() - t0 < 1000);
  assert.equal(await store.waitForViewer('123', 10), null);
});

test('the log has timings and sizes, not the drill', () => {
  let t = 0;
  const lines = [];
  const store = createLiveStore({ now: () => t, log: (l) => lines.push(l) });
  const { code } = store.start();
  t = 2500;
  store.subscribe(code, () => {});
  t = 4000;
  store.update(code, { mode: 'table', rows: [{ a: 'VHT aus VH in Mitte', b: '' }] }, 'add');
  assert.deepEqual(lines, [
    `live ${code} start (1 open)`,
    `live ${code} page opened +2.5s after start`,
    `live ${code} v1 add 1 rows +4.0s (4.0s since start) 1 viewers`,
  ]);
  assert.ok(!lines.join().includes('VHT'));
});

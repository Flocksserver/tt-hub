// Runs one call of the tournament WASM engine off the main thread.
import { createRequire } from 'node:module';
import { parentPort, workerData } from 'node:worker_threads';

const require = createRequire(import.meta.url);
const engine = require('../../engines/tournament/tournament_cards_generator.js');

try {
  const { fn, args } = workerData;
  const result = engine[fn](...args);
  parentPort.postMessage({ ok: true, result });
} catch (e) {
  parentPort.postMessage({ ok: false, error: e && e.message ? e.message : String(e) });
}

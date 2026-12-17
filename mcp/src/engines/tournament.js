// Match Generator engine: social_tournament compiled to WASM (engines/tournament,
// see scripts/build-engines.sh), the same code the Match Generator website runs.
// Every call runs in its own worker thread so a hard case cannot block the server.
import { Worker } from 'node:worker_threads';

export const LIMITS = {
  players: 200,
  rounds: 50,
  tables: 100,
  nameLength: 40,
  timeoutMs: 20000,
  // A public server must not start one CPU-heavy worker per request.
  workers: Number(process.env.TOURNAMENT_WORKERS || 2),
  queue: Number(process.env.TOURNAMENT_QUEUE || 16),
};

const TYPES = { doubles: 0, singles: 1 };
const UNEVEN = { all_play: 0, doubles_only: 1, valid_only: 2 };
const DISTRIBUTE = { fill: 0, even: 1 };
const SHEETS = { route_cards: 0, referee_sheets: 1 };

export class TournamentError extends Error {}

let active = 0;
const waiting = [];

async function acquire() {
  if (active < LIMITS.workers) {
    active++;
    return;
  }
  if (waiting.length >= LIMITS.queue) throw new TournamentError('The server is busy. Try again in a minute.');
  await new Promise((resolve) => waiting.push(resolve)); // the slot is handed over by release()
}

function release() {
  const next = waiting.shift();
  if (next) next();
  else active--;
}

async function run(fn, args, timeoutMs = LIMITS.timeoutMs) {
  await acquire();
  try {
    return await runWorker(fn, args, timeoutMs);
  } finally {
    release();
  }
}

function runWorker(fn, args, timeoutMs) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./tournament-worker.js', import.meta.url), { workerData: { fn, args } });
    const timer = setTimeout(() => {
      worker.terminate();
      reject(new TournamentError(`No schedule within ${timeoutMs / 1000} s. Try fewer players or rounds.`));
    }, timeoutMs);
    worker.once('message', (msg) => {
      clearTimeout(timer);
      worker.terminate();
      if (msg.ok) resolve(msg.result);
      else reject(new TournamentError(msg.error));
    });
    worker.once('error', (e) => {
      clearTimeout(timer);
      reject(new TournamentError(e.message));
    });
  });
}

function args(p) {
  const names = p.player_names || [];
  if (names.length && names.length !== p.players) {
    throw new TournamentError(`player_names has ${names.length} names, but players is ${p.players}.`);
  }
  return [
    TYPES[p.type],
    p.players,
    p.rounds,
    UNEVEN[p.uneven ?? 'all_play'],
    p.tables,
    DISTRIBUTE[p.distribute ?? 'fill'],
    p.language ?? 'de',
    names,
  ];
}

/** Schedule and fairness statistics, parsed from the engine's JSON. */
export async function plan(p) {
  const json = await run('create_plan', args(p));
  return JSON.parse(json);
}

/** Route cards or referee sheets as PDF bytes. */
export async function sheets(p) {
  const [type, ...rest] = args(p);
  const bytes = await run('create_pdf', [type, SHEETS[p.sheet], ...rest]);
  return Buffer.from(bytes);
}

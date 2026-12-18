// Live drawings: an assistant updates a drill while the user talks, a page shows it at once.
//
// A live drawing is identified by a six-digit code that is easy to say and to type on a phone.
// It lives in memory only (lost on restart) and expires some hours after its last update.
// It holds nothing but the drill, so a guessed code shows a drill and nothing else.
//
//   GET /mcp/live/<code>          the current drill as JSON, 404 for an unknown code
//   GET /mcp/live/<code>/events   Server-Sent Events: "drill" on every update, "end" when it expires
import { randomInt } from 'node:crypto';

export const LIVE_TTL_MS = 4 * 60 * 60 * 1000;
export const LIVE_MAX = 1000;
const HEARTBEAT_MS = 25_000;

/** "482 917", "482-917", " 482917 " → "482917"; null when it is not six digits. */
export function normalizeCode(code) {
  const digits = String(code ?? '').replace(/[\s.\-–]/g, '');
  return /^\d{6}$/.test(digits) ? digits : null;
}

/** "482917" → "482 917", the way it is said and shown. */
export function spokenCode(code) {
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}

export function createLiveStore({ now = () => Date.now(), ttlMs = LIVE_TTL_MS, max = LIVE_MAX, log = () => {} } = {}) {
  const lives = new Map();
  const joinWaiters = new Map(); // code → Set of callbacks for the next page that opens it

  function expire() {
    const t = now();
    for (const [code, live] of lives) {
      if (live.expires <= t) end(code, live);
    }
  }

  function end(code, live) {
    lives.delete(code);
    for (const listener of live.listeners) listener({ type: 'end' });
    live.listeners.clear();
  }

  function snapshot(code, live) {
    return { code, version: live.version, drill: live.drill, updated: new Date(live.updated).toISOString(), viewers: live.listeners.size };
  }

  const store = {
    log,

    /** A new live drawing; the oldest one makes room when there are too many. */
    start() {
      expire();
      if (lives.size >= max) {
        const [oldest] = [...lives.entries()].sort((a, b) => a[1].updated - b[1].updated);
        end(...oldest);
      }
      let code;
      do code = String(randomInt(100000, 1000000)); while (lives.has(code));
      const t = now();
      lives.set(code, { drill: null, version: 0, started: t, updated: t, expires: t + ttlMs, listeners: new Set() });
      store.log(`live ${code} start (${lives.size} open)`);
      return snapshot(code, lives.get(code));
    },

    /** The current state, or null for an unknown or expired code. */
    get(code) {
      expire();
      const live = lives.get(normalizeCode(code));
      return live ? snapshot(normalizeCode(code), live) : null;
    },

    /** Replaces the drill and tells every viewer; null for an unknown or expired code. */
    update(code, drill, op = 'replace') {
      expire();
      const c = normalizeCode(code);
      const live = lives.get(c);
      if (!live) return null;
      const t = now();
      // timing only, no content: how long the assistant takes between two updates
      const steps = drill?.mode === 'table' ? `${drill.rows.length} rows` : drill?.mode ?? 'empty';
      store.log(`live ${c} v${live.version + 1} ${op} ${steps} +${((t - live.updated) / 1000).toFixed(1)}s (${((t - live.started) / 1000).toFixed(1)}s since start) ${live.listeners.size} viewers`);
      live.drill = drill;
      live.version += 1;
      live.updated = t;
      live.expires = t + ttlMs;
      const state = snapshot(c, live);
      for (const listener of live.listeners) listener({ type: 'drill', state });
      return state;
    },

    /** Calls listener on every update; returns the unsubscribe function, null for an unknown code. */
    subscribe(code, listener) {
      expire();
      const c = normalizeCode(code);
      const live = lives.get(c);
      if (!live) return null;
      live.listeners.add(listener);
      store.log(`live ${c} page opened +${((now() - live.started) / 1000).toFixed(1)}s after start`);
      const waiters = joinWaiters.get(c);
      if (waiters) {
        joinWaiters.delete(c);
        for (const done of waiters) done();
      }
      return () => live.listeners.delete(listener);
    },

    /**
     * Resolves with the state as soon as a page shows the live drawing, or after ms;
     * null for an unknown code.
     */
    async waitForViewer(code, ms) {
      const c = normalizeCode(code);
      const state = this.get(c);
      if (!state || state.viewers > 0 || ms <= 0) return state;
      await new Promise((resolve) => {
        const timer = setTimeout(finish, ms);
        function finish() {
          clearTimeout(timer);
          joinWaiters.get(c)?.delete(finish);
          resolve();
        }
        if (!joinWaiters.has(c)) joinWaiters.set(c, new Set());
        joinWaiters.get(c).add(finish);
      });
      return this.get(c);
    },

    get size() {
      return lives.size;
    },
  };
  return store;
}

/** The store of this process, shared by all MCP requests and the event streams. */
export const liveStore = createLiveStore();

/**
 * Handles GET /mcp/live/<code>[/events]. Returns false when the path is not a live path.
 */
export function handleLiveRequest(req, res, path, store = liveStore) {
  const m = /^\/mcp\/live\/([^/]+)(\/events)?$/.exec(path);
  if (!m) return false;
  if (req.method !== 'GET') {
    res.writeHead(405, { Allow: 'GET', 'Content-Type': 'text/plain' }).end('method not allowed');
    return true;
  }
  const state = store.get(m[1]);
  if (!state) {
    res.writeHead(404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      .end(JSON.stringify({ error: 'unknown or expired code' }));
    return true;
  }
  if (!m[2]) {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(state));
    return true;
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store',
    'X-Accel-Buffering': 'no',
  });
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  res.write('retry: 3000\n\n');
  const unsubscribe = store.subscribe(state.code, (e) => {
    if (e.type === 'drill') send('drill', e.state);
    else {
      send('end', {});
      res.end();
    }
  });
  // the current drill right away, with the viewer counted
  send('drill', store.get(state.code));
  const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
  res.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe?.();
  });
  return true;
}

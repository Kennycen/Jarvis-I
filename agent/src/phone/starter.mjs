// @ts-check
// The starter: while Jarvis is closed it answers on the phone's address, with the same page, and opens Jarvis when a
// linked phone asks. That is all it can do. It reads the list of linked phones and the certificate and writes nothing;
// without a linked phone it doesn't listen at all. phonestarter.mjs runs it; macOS keeps that running (main.rs,
// phone_starter) only while the phone remote is on.
//
// Jarvis has the address first: when it opens it asks the starter to let go (control.mjs), and the starter is then done.
// macOS starts a fresh one, which waits until the address is free again: so after an update the new version runs.
import https from 'node:https';
import { HEADERS, bearer, json, pageFiles } from './files.mjs';
import { fromHere } from './here.mjs';
import { listenNear } from './listen.mjs';
import { listDevices, verify } from './pairing.mjs';

export const LET_GO = '/starter/let-go';
/** A web page can't send this one to another address without being let to, so only a program on this Mac asks. */
export const LET_GO_HEADER = 'x-jarvis-starter';
const OPENING_MS = 45_000; // Jarvis not here by then: the phone says it is off again


/**
 * store: the linked phones (only read). tls(): the certificate, or null when there is none yet. open(): opens Jarvis.
 * onAway(): it let go and is done. retryMs: how often it looks whether the address is free. awayMs: how long after
 * letting go it is done, so that Jarvis has the address by then.
 * @param {{ port: number, host?: string, staticDir: string, fontsDir?: string | null, sharedDir?: string | null,
 *   store: { read(): Promise<any> }, tls: () => { key: string, cert: string } | null, open: () => Promise<unknown>,
 *   onAway?: () => void, retryMs?: number, awayMs?: number, now?: () => number }} o
 */
export function createStarter({ port, host = undefined, staticDir, fontsDir = null, sharedDir = null, store, tls, open, onAway = () => {}, retryMs = 1500, awayMs = 5000, now = Date.now }) {
  /** @type {import('node:https').Server | null} */ let server = null;
  /** @type {NodeJS.Timeout | undefined} */ let timer;
  let done = false, openingAt = 0;
  const reading = { read: () => store.read(), write: async () => {} };
  const page = pageFiles({ staticDir, fontsDir, sharedDir });
  const starting = () => openingAt > 0 && now() - openingAt < OPENING_MS;

  /** @param {import('node:http').IncomingMessage} req @param {import('node:http').ServerResponse} res */
  async function onRequest(req, res) {
    const url = new URL(req.url ?? '/', 'https://phone.local'), at = `${req.method} ${url.pathname}`;
    if (at === `POST ${LET_GO}`) {
      if (!fromHere(req.socket.remoteAddress) || !req.headers[LET_GO_HEADER]) return json(res, 404, { error: 'not found' });
      res.writeHead(204, HEADERS); res.end(() => letGo());
      return;
    }
    if (at === 'POST /pair') return json(res, 503, { error: 'Jarvis is closed on your Mac. Open it there to link this phone.' });
    if ((req.method === 'GET' || req.method === 'HEAD') && !url.pathname.startsWith('/api/')) return page(req, res, url);
    if (!url.pathname.startsWith('/api/')) return json(res, 404, { error: 'not found' });
    if (!(await verify(reading, bearer(req)).catch(() => null))) return json(res, 401, { error: "This phone isn't linked." });
    if (at === 'GET /api/hello') return json(res, 200, { ok: true, off: true, ...(starting() ? { starting: true } : {}) });
    if (at !== 'POST /api/start') return json(res, 503, { error: 'Jarvis is closed.', off: true });
    if (!starting()) {
      openingAt = now();
      try { await open(); } catch { openingAt = 0; return json(res, 500, { error: "Jarvis didn't open on your Mac." }); }
    }
    return json(res, 202, { ok: true });
  }

  const again = () => { if (!done) timer = setTimeout(take, retryMs); };
  async function take() {
    const cert = (await listDevices(reading).catch(() => [])).length ? tls() : null;
    if (done) return;
    if (!cert) return again();
    /** @type {import('node:https').Server} */ let s;
    try { s = https.createServer(cert, (req, res) => { onRequest(req, res).catch(() => { if (!res.headersSent) json(res, 500, { error: 'Something went wrong.' }); }); }); } catch { return again(); }
    s.on('tlsClientError', () => {});
    try { await listenNear(s, { port, host }); } catch { s.close(); return again(); } // Jarvis has it, or another app
    s.on('error', () => { if (server === s) server = null; close(s); again(); });
    if (done) close(s); else server = s;
  }
  /** @param {import('node:https').Server | null} s */
  const close = (s) => { s?.close(); s?.closeAllConnections(); };
  function stop() { done = true; clearTimeout(timer); const s = server; server = null; close(s); }
  function letGo() { if (done) return; stop(); setTimeout(onAway, awayMs); }

  return { start() { take(); }, stop, holding: () => !!server };
}

/**
 * Asks whoever has the port to let go of it. True when it was the starter, which then has.
 * @param {number} port @returns {Promise<boolean>}
 */
export function askToLetGo(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    // Its certificate is our own, made on this Mac, and nothing is told here that anyone could use.
    const req = https.request({ host, port, path: LET_GO, method: 'POST', headers: { [LET_GO_HEADER]: '1' }, rejectUnauthorized: false, agent: false, timeout: 2000 }, (res) => { res.resume(); resolve(res.statusCode === 204); });
    req.on('timeout', () => req.destroy()); req.on('error', () => resolve(false));
    req.end();
  });
}

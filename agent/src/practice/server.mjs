// @ts-check
// Serves the practice page to the browser on this computer, and hears from it what it received. Only this computer can
// reach it, only with the code in the address, and it is closed when the test is over.
import { randomBytes } from 'node:crypto';
import http from 'node:http';
import { practicePage } from './page.mjs';

/** @typedef {import('./exercises.mjs').Got} Got */
const MAX_BODY = 64 * 1024;
const strings = (/** @type {any} */ v) => (Array.isArray(v) ? v.map(String) : []);

/** @param {{ page?: (nonce: string) => string }} [o] */
export async function startServer({ page = practicePage } = {}) {
  const code = randomBytes(16).toString('hex'), nonce = randomBytes(16).toString('hex');
  let next = '', shown = '', origin = '';
  /** @type {Map<string, Got>} */
  const all = new Map();
  const heard = (/** @type {string} */ what, /** @type {any} */ o) => {
    if (what === 'shown') shown = String(o.id);
    else all.set(String(o.id), { clicks: strings(o.clicks), fields: Object.fromEntries(Object.entries(o.fields ?? {}).map(([k, v]) => [k, String(v)])), lines: strings(o.lines) });
  };
  const server = http.createServer((req, res) => {
    const say = (/** @type {number} */ status, body = '', /** @type {Record<string, string>} */ more = {}) => { res.writeHead(status, { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...more }); res.end(body); };
    // A page elsewhere can't use it, not even through another name for this computer.
    if (`http://${req.headers.host}` !== origin || (req.headers.origin && req.headers.origin !== origin)) return say(403);
    if (!req.url?.startsWith(`/${code}/`)) return say(404);
    const what = req.url.slice(code.length + 2);
    if (req.method === 'GET' && !what) {
      return say(200, page(nonce), { 'content-type': 'text/html; charset=utf-8', 'referrer-policy': 'no-referrer',
        'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` });
    }
    if (req.method === 'GET' && what === 'next') return say(200, JSON.stringify({ id: next }), { 'content-type': 'application/json' });
    if (req.method !== 'POST' || !['got', 'shown'].includes(what)) return say(404);
    /** @type {Buffer[]} */ const parts = [];
    let size = 0;
    req.on('data', (d) => { size += d.length; if (size <= MAX_BODY) parts.push(d); });
    req.on('end', () => {
      if (size > MAX_BODY) return say(413);
      try { heard(what, JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch { return say(400); }
      say(204);
    });
  });
  await new Promise((resolve, reject) => { server.on('error', reject); server.listen(0, '127.0.0.1', () => resolve(null)); });
  origin = `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}`;
  return {
    url: `${origin}/${code}/`,
    /** Which exercise the page shows from now on. @param {string} id */
    show(id) { next = id; all.delete(id); },
    /** Whether the page shows it, within this time. @param {string} id @param {number} ms @param {AbortSignal} [signal] */
    async seen(id, ms, signal) {
      for (const end = Date.now() + ms; Date.now() < end && !signal?.aborted; await new Promise((r) => { setTimeout(r, 20); })) if (shown === id) return true;
      return false;
    },
    /** @param {string} id @returns {Got} */
    got: (id) => all.get(id) ?? { clicks: [], fields: {}, lines: [] },
    close: () => new Promise((/** @type {(v: void) => void} */ r) => { server.closeAllConnections(); server.close(() => r()); }),
  };
}

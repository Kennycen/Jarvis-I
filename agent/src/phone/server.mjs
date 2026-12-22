// The phone remote's server, on the home network only (sidekick.mjs starts it when Settings → Phone is on). It serves
// the phone page (apps/phone), trades a pairing code for a device token (pairing.mjs), and talks to paired phones
// over a WebSocket, or by long polling when the phone's browser won't open one on a self-signed certificate (Safari
// can refuse it even after the page itself was allowed). Everything but the page and /pair needs a device token.
//
// in (phone → here):  {type:'ask',text} {type:'audio',data,mime} {type:'answer',id,yes,text?} {type:'quick',name}
//                     {type:'tap',x,y} {type:'view',on} {type:'ping',t}
// out (here → phone): feed.mjs messages, {kind:'history',items,taps,name,state} first, {kind:'frame',jpeg} about
//                     once a second while its screen view is on, {kind:'heard'} {kind:'notice'} {kind:'pong'}
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { redeem, verify } from './pairing.mjs';
import { QUOTA_MSG } from './transcribe.mjs';

export const PHONE_PORT = 8443;
const OUT = new Set(['agent', 'say', 'you', 'live', 'ask', 'ask_done', 'card', 'notice', 'state']);
const HISTORY = 50;
const MAX_MSG = 8 * 1024 * 1024; // a minute of recorded speech, as base64, fits
const MAX_AUDIO_B64 = 7 * 1024 * 1024;
const POLL_WAIT_MS = 25_000, POLL_GONE_MS = 60_000, PING_MS = 20_000;
const SLOW_SOCKET = 1.5 * 1024 * 1024; // a phone this far behind skips screen frames until it catches up
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json',
};
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; connect-src 'self' wss: https:; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self'; font-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-cache',
};
const bearer = (req) => /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '')?.[1] ?? '';
const json = (res, code, body) => { res.writeHead(code, { ...HEADERS, 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const parts = [];
    req.on('data', (b) => { size += b.length; if (size > limit) { reject(Object.assign(new Error('too big'), { status: 413 })); req.destroy(); } else parts.push(b); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8') || '{}')); } catch { reject(Object.assign(new Error('bad json'), { status: 400 })); } });
    req.on('error', reject);
  });
}

/**
 * hooks: { ask(text, via), audio(buf, mime) -> Promise<string>, answer(id, yes, text?), quick(name), tap(x, y),
 *          capture() -> Promise<Buffer>, paired?(device), state?() -> object }
 * taps(): whether phone taps click (Settings → Phone). tls: { key, cert }, or null for plain HTTP (tests only).
 */
export async function startPhone({ port = PHONE_PORT, host = '0.0.0.0', staticDir, fontsDir = null, store, tls, hooks, taps = () => false, frameMs = 1000, log = () => {} }) {
  const clients = new Set();
  const history = new Map(); // id → message, oldest first
  const sessions = new Map(); // long-poll sid → client
  const pairTries = new Map(); // address → [times]

  const remember = (m) => {
    const keep = m.kind === 'say' || m.kind === 'you' || (m.kind === 'agent' && m.final);
    if (!keep || !m.id) return;
    history.delete(m.id); history.set(m.id, m);
    while (history.size > HISTORY) history.delete(history.keys().next().value);
  };
  const hello = (c) => ({ kind: 'history', items: [...history.values()], taps: !!taps(), name: c.device.name, state: hooks.state?.() ?? {} });
  function join(c) { clients.add(c); c.send(hello(c)); log('phone_join', { device: c.device.id, via: c.via }); }
  function leave(c) { if (clients.delete(c)) { log('phone_leave', { device: c.device.id, via: c.via }); frames(); } }

  // ---------- screen frames ----------
  let frameTimer = null, capturing = false;
  const viewing = () => [...clients].filter((c) => c.view);
  function frames() {
    if (!viewing().length) { clearTimeout(frameTimer); frameTimer = null; return; }
    if (frameTimer || capturing) return;
    frameTimer = setTimeout(tick, 0);
  }
  async function tick() {
    frameTimer = null;
    if (!viewing().length) return;
    capturing = true;
    try {
      const shot = await hooks.capture();
      const jpeg = Buffer.isBuffer(shot) ? shot : shot?.jpeg;
      for (const c of clients) c.heldFor = '';
      if (jpeg) { const msg = { kind: 'frame', jpeg: jpeg.toString('base64') }; for (const c of viewing()) c.send(msg, { frame: true }); }
    } catch (/** @type {any} */ e) {
      // No picture for a moment (a password field that can't be hidden, Private mode): say why once and try again.
      if (e?.held && e.held !== 'access') { for (const c of viewing()) if (c.heldFor !== e.held) { c.heldFor = e.held; c.send({ kind: 'notice', text: String(e.message).slice(0, 240) }); } }
      else for (const c of viewing()) { c.view = false; c.send({ kind: 'notice', text: `I can't show the screen: ${String(e?.message ?? e).slice(0, 160)}`, view: false }); }
    } finally { capturing = false; }
    if (viewing().length && !frameTimer) frameTimer = setTimeout(tick, frameMs);
  }

  // ---------- what a phone sends ----------
  async function handle(c, m) {
    if (!m || typeof m !== 'object') return;
    switch (m.type) {
      case 'ask': {
        const t = String(m.text ?? '').trim().slice(0, 4000);
        if (t) await hooks.ask(t, 'phone');
        return;
      }
      case 'audio': {
        if (typeof m.data !== 'string' || !m.data || m.data.length > MAX_AUDIO_B64) return c.send({ kind: 'notice', text: 'That recording was too long. Keep it under a minute.' });
        c.send({ kind: 'heard', busy: true });
        let text;
        try { text = String(await hooks.audio(Buffer.from(m.data, 'base64'), String(m.mime ?? 'audio/wav'))).trim(); } catch (e) {
          c.send({ kind: 'heard', busy: false });
          const said = ['QUOTA', 'NO_KEY', 'KEY'].includes(e?.code) ? e.message || QUOTA_MSG : "I couldn't make that out. Try again, or type it."; // those say what to do
          return c.send({ kind: 'say', id: `q${Date.now().toString(36)}`, text: said, at: Date.now() });
        }
        c.send({ kind: 'heard', busy: false, text });
        if (text) await hooks.ask(text, 'phone');
        return;
      }
      case 'answer':
        if (typeof m.id === 'string' && m.id.length < 40) hooks.answer(m.id, m.yes === true, typeof m.text === 'string' ? m.text.slice(0, 2000) : undefined);
        return;
      case 'quick': return void (await hooks.quick(String(m.name ?? '').slice(0, 40)));
      case 'tap':
        if (!taps()) return c.send({ kind: 'notice', text: 'Phone taps are off. Switch on "Let phone taps click" in Jarvis → Settings → Phone.' });
        return void (await hooks.tap(Number(m.x), Number(m.y)));
      case 'view': c.view = m.on === true; c.heldFor = ''; return frames();
      case 'ping': return c.send({ kind: 'pong', t: m.t ?? null });
      default:
    }
  }
  const run = (c, m) => handle(c, m).catch((e) => { log('phone_error', { type: m?.type, error: String(e?.message ?? e).slice(0, 160) }); c.send({ kind: 'notice', text: 'That didn\'t work on the Mac. Try again.' }); });

  // ---------- HTTP: the page, pairing, and long polling ----------
  const authed = async (req) => verify(store, bearer(req)).catch(() => null);
  function serveFile(req, res, url) {
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/index.html';
    const [root, sub] = rel.startsWith('/fonts/') && fontsDir ? [fontsDir, rel.slice(7)] : [staticDir, rel.slice(1)];
    const file = path.resolve(root, sub);
    if (!file.startsWith(path.resolve(root) + path.sep) || !TYPES[path.extname(file)]) return json(res, 404, { error: 'not found' });
    fs.readFile(file, (err, data) => {
      if (err) return json(res, 404, { error: 'not found' });
      res.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[path.extname(file)] });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
  }
  function pairAllowed(addr) {
    const now = Date.now(), recent = (pairTries.get(addr) ?? []).filter((t) => now - t < 60_000);
    recent.push(now); pairTries.set(addr, recent);
    return recent.length <= 10;
  }
  function pollClient(device) {
    const c = {
      device, via: 'poll', view: false, queue: [], waiter: null, seen: Date.now(),
      send(msg, { frame = false } = {}) {
        if (frame) c.queue = c.queue.filter((x) => x.kind !== 'frame'); // only the newest frame waits
        c.queue.push(msg);
        if (c.queue.length > 200) c.queue.splice(0, c.queue.length - 200);
        c.flush();
      },
      flush() { if (c.waiter && c.queue.length) { const w = c.waiter; c.waiter = null; w(c.queue.splice(0)); } },
      close() { if (c.waiter) { const w = c.waiter; c.waiter = null; w([]); } },
    };
    return c;
  }
  async function onRequest(req, res) {
    const url = new URL(req.url, 'https://phone.local');
    try {
      if ((req.method === 'GET' || req.method === 'HEAD') && !url.pathname.startsWith('/api/')) return serveFile(req, res, url);
      if (req.method === 'POST' && url.pathname === '/pair') {
        if (!pairAllowed(req.socket.remoteAddress ?? '')) return json(res, 429, { error: 'Too many tries. Wait a minute.' });
        const b = await readBody(req, 2048);
        const d = await redeem(store, String(b.code ?? ''), String(b.name ?? ''));
        if (!d) return json(res, 401, { error: "That code didn't work. Make a new one in Jarvis → Settings → Phone." });
        hooks.paired?.(d);
        return json(res, 200, { token: d.token, id: d.id });
      }
      if (!url.pathname.startsWith('/api/')) return json(res, 404, { error: 'not found' });
      const device = await authed(req);
      if (!device) return json(res, 401, { error: 'This phone isn\'t paired.' });
      if (req.method === 'GET' && url.pathname === '/api/hello') return json(res, 200, { ok: true, name: device.name, taps: !!taps() });
      if (req.method === 'POST' && url.pathname === '/api/session') {
        const sid = randomBytes(16).toString('base64url'), c = pollClient(device);
        sessions.set(sid, c); join(c);
        return json(res, 200, { sid });
      }
      const c = sessions.get(url.searchParams.get('sid') ?? '');
      if (!c || c.device.id !== device.id) return json(res, 410, { error: 'session ended' });
      c.seen = Date.now();
      if (req.method === 'GET' && url.pathname === '/api/poll') {
        if (c.queue.length) return json(res, 200, { msgs: c.queue.splice(0) });
        c.close(); // an older poll from this phone ends empty
        const t = setTimeout(() => c.close(), POLL_WAIT_MS);
        c.waiter = (msgs) => { clearTimeout(t); c.seen = Date.now(); json(res, 200, { msgs }); };
        req.on('close', () => { if (!res.writableEnded) { clearTimeout(t); c.waiter = null; } });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/send') {
        const m = await readBody(req, MAX_MSG);
        res.writeHead(204, HEADERS); res.end();
        return run(c, m);
      }
      if (req.method === 'POST' && url.pathname === '/api/bye') { sessions.delete(url.searchParams.get('sid')); c.close(); leave(c); res.writeHead(204, HEADERS); return res.end(); }
      return json(res, 404, { error: 'not found' });
    } catch (e) {
      if (!res.headersSent) json(res, e?.status ?? 500, { error: e?.status ? e.message : 'Something went wrong.' });
    }
  }

  const server = tls ? https.createServer({ key: tls.key, cert: tls.cert }, onRequest) : http.createServer(onRequest);
  server.headersTimeout = 30_000; server.requestTimeout = 0; // long polls hold a request open

  // ---------- WebSocket ----------
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MSG });
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'https://phone.local');
    const refuse = (code, why) => { socket.write(`HTTP/1.1 ${code} ${why}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); socket.destroy(); };
    if (url.pathname !== '/ws') return refuse(404, 'Not Found');
    verify(store, url.searchParams.get('t') ?? '').catch(() => null).then((device) => {
      if (!device) return refuse(401, 'Unauthorized');
      wss.handleUpgrade(req, socket, head, (ws) => {
        const c = {
          device, via: 'ws', view: false, alive: true,
          send(msg, { frame = false } = {}) {
            if (ws.readyState !== 1 || (frame && ws.bufferedAmount > SLOW_SOCKET)) return;
            ws.send(JSON.stringify(msg));
          },
          close() { ws.terminate(); },
          ping() { try { ws.ping(); } catch {} },
        };
        ws.on('message', (data) => { let m; try { m = JSON.parse(String(data)); } catch { return; } run(c, m); });
        ws.on('pong', () => { c.alive = true; });
        ws.on('close', () => leave(c));
        ws.on('error', () => {});
        join(c);
      });
    });
  });
  const pinger = setInterval(() => {
    for (const c of [...clients]) if (c.via === 'ws') { if (!c.alive) { c.close(); continue; } c.alive = false; c.ping(); }
    for (const [sid, c] of sessions) if (!c.waiter && Date.now() - c.seen > POLL_GONE_MS) { sessions.delete(sid); leave(c); }
  }, PING_MS);
  pinger.unref?.();

  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, () => { server.off('error', reject); resolve(); }); });
  log('phone_listen', { port: server.address().port });

  return {
    port: server.address().port,
    /** Sends a feed message to every paired phone that's connected (and keeps replies for the next one to join). */
    broadcast(msg) {
      if (!msg || !OUT.has(msg.kind)) return;
      remember(msg);
      for (const c of clients) c.send(msg);
    },
    /** Tells every phone the current settings (after "Let phone taps click" or the Live state changes). */
    refresh() { for (const c of clients) c.send({ kind: 'state', taps: !!taps(), state: hooks.state?.() ?? {} }); },
    /** Disconnects a removed device straight away. */
    drop(deviceId) {
      for (const c of [...clients]) if (c.device.id === deviceId) { c.send({ kind: 'notice', text: 'This phone was removed in Jarvis.', unpaired: true }); c.close(); leave(c); }
      for (const [sid, c] of sessions) if (c.device.id === deviceId) sessions.delete(sid);
    },
    viewers: () => viewing().length,
    connected: () => clients.size,
    async close() {
      clearInterval(pinger); clearTimeout(frameTimer);
      for (const c of [...clients]) { c.close(); clients.delete(c); }
      sessions.clear();
      wss.close();
      await new Promise((r) => { server.close(() => r()); server.closeAllConnections?.(); });
    },
  };
}

// The phone remote's server, on the home network only (sidekick.mjs starts it when Settings → Phone is on). It serves
// the phone page (apps/phone), trades a pairing code for a device token (pairing.mjs), and talks to paired phones
// over a WebSocket, or by long polling when the phone's browser won't open one on a self-signed certificate (Safari
// can refuse it even after the page itself was allowed). Everything but the page and /pair needs a device token.
//
// in (phone → here):  {type:'ask',text,chat?,attach?} {type:'audio',data,mime,chat?,attach?} {type:'voice',on: phone|mac|off} {type:'answer',id,yes,text?} {type:'quick',name}
//                     {type:'chats',q?} {type:'forget',id,q?} {type:'forget',all:true} {type:'chat',id} (null: the one of now) {type:'new'} {type:'mode',mode}
//                     {type:'power',on:false} {type:'view',on,big?,video?} {type:'seen',n} {type:'ping',t}, and by hand (hand.mjs): {type:'tap',x,y,how?}
//                     {type:'scroll',x,y,dx,dy} {type:'type',text} {type:'key',key}
// out (here → phone): feed.mjs messages, {kind:'history',items,taps,name,state} first, {kind:'chats',items,q?}
//                     {kind:'chat',id,title,at,now,items}, {kind:'frame',jpeg} while its screen view is on and the
//                     screen changes; with video: {kind:'video',codec,desc,w,h}, then binary messages (film.mjs); {kind:'speech'} to the phone that asked (voiceroute.mjs), {kind:'heard'}
//                     {kind:'notice'} {kind:'pong'}
// A photo or file comes first, by POST /api/attach?name=…&photo=1 (its bytes), and waits here for the question it goes with.
import { randomBytes } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import { WebSocketServer } from 'ws';
import { HEADERS, bearer, json, pageFiles } from './files.mjs';
import { findChats } from './findchats.mjs';
import { listenNear } from './listen.mjs';
import { redeem, verify } from './pairing.mjs';
import { fromHere } from './here.mjs';
import { BLOCK, checkPhoneAction } from '../safety/safety.mjs';
import { PHONE_PORT } from './port.mjs';
import { QUOTA_MSG } from './transcribe.mjs';
import { createViewers } from './viewers.mjs';

const OUT = new Set(['agent', 'say', 'you', 'live', 'ask', 'ask_done', 'card', 'notice', 'state']);
const HISTORY = 50;
const MAX_MSG = 8 * 1024 * 1024; // a minute of recorded speech, as base64, fits
const MAX_AUDIO_B64 = 7 * 1024 * 1024;
const ATTACH_MS = 10 * 60_000;
const POLL_WAIT_MS = 25_000, POLL_GONE_MS = 60_000, PING_MS = 20_000;
const WHOLE_MS = 1500; // a change too small to be noticed (a letter typed) shows after this at the latest
const SLOW_SOCKET = 64 * 1024; // the last screen frame is still on its way to this phone: the next waits for it
function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const parts = [];
    req.on('data', (b) => { size += b.length; if (size > limit) { reject(Object.assign(new Error('too big'), { status: 413 })); req.destroy(); } else parts.push(b); });
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
}
async function readBody(req, limit) {
  const b = await readRaw(req, limit);
  try { return JSON.parse(b.toString('utf8') || '{}'); } catch { throw Object.assign(new Error('bad json'), { status: 400 }); }
}

/**
 * hooks: { ask(text, via, { chat?, device, voice: 'phone' | 'mac' | 'off', file?: { id, name, photo, data } }), audio(buf, mime) -> Promise<string>, answer(id, yes, text?), quick(name), hand(action),
 *          capture({ fresh, big }) -> Promise<Buffer | { jpeg?, same?, wait? }>, film?: film.mjs' start (without it: no video), left?(), mode?(mode), chats?(), chat?(id | null), forget?(id | null: all of them),
 *          fresh?(), off?(), phones?(count, looking), paired?(device), state?() -> object }
 * sharedDir: where the overlay's drawing of the orb and of answers is (files.mjs, nothing else from there).
 * taps(): whether phone taps click (Settings → Phone). tls: { key, cert }, or null for plain HTTP (tests only).
 */
export async function startPhone({ port = PHONE_PORT, host = undefined, staticDir, fontsDir = null, sharedDir = null, store, tls, hooks, taps = () => false, frameMs = 200, log = () => {} }) {
  const clients = new Set();
  const history = new Map(); // id → message, oldest first
  const sessions = new Map(); // long-poll sid → client
  const pairTries = new Map(); // address → [times]
  const attached = new Map(); // device id → what waits for its question: one at a time, and not for long

  const remember = (m) => {
    const keep = m.kind === 'say' || m.kind === 'you' || (m.kind === 'agent' && m.final);
    if (!keep || !m.id) return;
    history.delete(m.id); history.set(m.id, m);
    while (history.size > HISTORY) history.delete(history.keys().next().value);
  };
  /** The chat of now: what is saved of it, then what was said since. */
  async function current() {
    const c = await Promise.resolve(hooks.chat?.(null)).catch(() => null);
    return { id: null, title: '', ...c, now: true, items: [...(c?.items ?? []), ...[...history.values()].filter((m) => !c?.items?.length || !(m.at <= c.at))] };
  }
  let told = '';
  const count = () => { const n = clients.size, looking = watching().length > 0; if (told !== (told = `${n} ${looking}`)) hooks.phones?.(n, looking); };
  async function join(c) {
    clients.add(c); count();
    // First of all; what is said while it is read comes after it.
    const early = []; const send = c.send; c.send = (m, o) => { early.push([m, o]); return true; };
    const { items } = await current();
    c.send = send; c.send({ kind: 'history', items, taps: !!taps(), name: c.device.name, state: hooks.state?.() ?? {} });
    for (const [m, o] of early) if (!items.some((i) => i === m)) c.send(m, o);
    log('phone_join', { device: c.device.id, via: c.via });
  }
  function leave(c) { film?.drop(c); if (clients.delete(c)) { log('phone_leave', { device: c.device.id, via: c.via }); frames(); } }

  // ---------- screen frames ----------
  let frameTimer = null, capturing = false, last = null, wholeAt = 0, looked = false;
  const watching = () => [...clients].filter((c) => c.view), viewing = () => watching().filter((c) => !c.video); // with video: not these pictures
  const film = hooks.film ? createViewers({ start: hooks.film, log: (o) => log('phone_video', o), onGone: (list) => { for (const c of list) { c.video = false; c.needs = true; c.send({ kind: 'video', off: true }); } frames(); } }) : null;
  function frames() {
    count();
    if (watching().length) looked = true; else if (looked) { looked = false; hooks.left?.(); }
    if (!viewing().length) { clearTimeout(frameTimer); frameTimer = null; last = null; return; }
    if (frameTimer || capturing) return;
    frameTimer = setTimeout(tick, 0);
  }
  async function tick() {
    frameTimer = null;
    if (!viewing().length) return;
    capturing = true;
    let wait = 0;
    try {
      // A phone that has none yet, or missed one, needs a whole picture even when nothing changed.
      const needs = viewing().filter((c) => c.needs), fresh = needs.length > 0 || Date.now() - wholeAt > WHOLE_MS;
      const shot = await hooks.capture({ fresh, big: viewing().some((c) => c.big) });
      const jpeg = Buffer.isBuffer(shot) ? shot : shot?.jpeg;
      wait = shot?.wait ?? 0;
      for (const c of clients) c.heldFor = '';
      if (jpeg) {
        wholeAt = Date.now();
        const same = !!last && last.equals(jpeg), msg = { kind: 'frame', jpeg: jpeg.toString('base64') };
        last = jpeg;
        for (const c of viewing()) if (!same || c.needs) c.needs = c.send(msg, { frame: true }) === false;
      }
    } catch (/** @type {any} */ e) {
      // No picture for a moment (a password field that can't be hidden, Private mode): say why once and try again.
      wait = 1000;
      if (e?.held && e.held !== 'access') { for (const c of viewing()) { c.needs = true; if (c.heldFor !== e.held) { c.heldFor = e.held; c.send({ kind: 'notice', text: String(e.message).slice(0, 240) }); } } }
      else for (const c of viewing()) { c.view = false; c.send({ kind: 'notice', text: `I can't show the screen: ${String(e?.message ?? e).slice(0, 160)}`, view: false }); }
    } finally { capturing = false; }
    if (viewing().length && !frameTimer) frameTimer = setTimeout(tick, Math.min(frameMs * 5, Math.max(frameMs, wait))); else frames();
  }

  // ---------- what a phone sends ----------
  function letGo(id) { clearTimeout(attached.get(id)?.timer); attached.delete(id); }
  /** What goes with a request from this phone besides its words. */
  function along(c, m) {
    c.asked = Date.now();
    const f = attached.get(c.device.id), file = f && f.id === m.attach ? { id: f.id, name: f.name, photo: f.photo, data: f.data } : null;
    if (file) letGo(c.device.id);
    return { chat: chatId(m), device: c.device.id, voice: c.voice ?? 'phone', ...(file ? { file } : {}) };
  }
  /** The chats, or those with the words of q. They are read again each time the list is opened, not for every letter. */
  async function chatList(c, q) {
    if (!q || !c.rows) c.rows = (await hooks.chats?.()) ?? [];
    c.send({ kind: 'chats', items: findChats(c.rows, q), ...(q ? { q } : {}) });
  }
  const chatId = (m) => (typeof m.chat === 'string' && m.chat ? m.chat.slice(0, 40) : null);
  async function handle(c, m) {
    if (!m || typeof m !== 'object') return;
    switch (m.type) {
      case 'ask': {
        const t = String(m.text ?? '').trim().slice(0, 4000);
        if (t) await hooks.ask(t, 'phone', along(c, m));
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
        if (text) await hooks.ask(text, 'phone', along(c, m));
        return;
      }
      case 'answer':
        if (typeof m.id === 'string' && m.id.length < 40) hooks.answer(m.id, m.yes === true, typeof m.text === 'string' ? m.text.slice(0, 2000) : undefined);
        return;
      case 'quick': return void (await hooks.quick(String(m.name ?? '').slice(0, 40)));
      case 'tap': case 'scroll': case 'type': case 'key': {
        if (!taps()) return c.send({ kind: 'notice', text: 'To work the Mac from here, switch on "Let phone taps click" on your Mac, on the Phone page.' });
        const { type: kind, x, y, how, dx, dy, text, key } = m;
        await hooks.hand(Object.fromEntries(Object.entries({ kind, x, y, how, dx, dy, text, key }).filter(([, v]) => v !== undefined)));
        wholeAt = 0; // what it did shows at once
        return;
      }
      case 'voice': if (['phone', 'mac', 'off'].includes(m.on)) c.voice = m.on; return;
      case 'mode': if (typeof m.mode === 'string') await hooks.mode?.(m.mode.slice(0, 20)); return;
      case 'chats': return chatList(c, typeof m.q === 'string' ? m.q.slice(0, 100) : '');
      case 'forget': {
        if (m.all !== true && typeof m.id !== 'string') return;
        await hooks.forget?.(m.all === true ? null : m.id.slice(0, 40));
        c.rows = null;
        return chatList(c, typeof m.q === 'string' ? m.q.slice(0, 100) : '');
      }
      case 'chat': {
        if (typeof m.id !== 'string') return void c.send({ kind: 'chat', ...(await current()) });
        const chat = await hooks.chat?.(m.id.slice(0, 40));
        return void c.send(chat ? { kind: 'chat', ...chat } : { kind: 'notice', text: "That chat isn't there any more." });
      }
      case 'new': return void (await hooks.fresh?.());
      case 'power': if (m.on === false) await hooks.off?.(); return; // switching on is the starter's (starter.mjs)
      case 'view':
        c.view = m.on === true; c.big = m.big === true; c.needs = true; c.heldFor = '';
        c.video = c.view && m.video === true && !!film && !!c.sendBytes;
        // Already on: it only fills the phone now, or doesn't any more, and the video is the same.
        if (!c.video) film?.drop(c); else if (!film.has(c)) film.add(c);
        return frames();
      case 'seen': return film?.seen(c, m.n);
      case 'ping': return c.send({ kind: 'pong', t: m.t ?? null });
      default:
    }
  }
  const run = (c, m) => handle(c, m).catch((e) => { log('phone_error', { type: m?.type, error: String(e?.message ?? e).slice(0, 160) }); c.send({ kind: 'notice', text: 'That didn\'t work on the Mac. Try again.' }); });

  // ---------- HTTP: the page, pairing, and long polling ----------
  const authed = async (req) => verify(store, bearer(req)).catch(() => null);
  const serveFile = pageFiles({ staticDir, fontsDir, sharedDir });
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
        return true;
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
      if (req.method === 'POST' && url.pathname === '/api/attach') {
        const size = Number(req.headers['content-length'] ?? 0), v = checkPhoneAction({ kind: 'file', size });
        if (v.level === BLOCK) return json(res, 413, { error: v.reason });
        const data = await readRaw(req, size), id = randomBytes(8).toString('base64url');
        letGo(device.id);
        attached.set(device.id, { id, data, name: String(url.searchParams.get('name') ?? '').slice(0, 300), photo: url.searchParams.get('photo') === '1', timer: setTimeout(() => attached.delete(device.id), ATTACH_MS).unref() });
        return json(res, 200, { id });
      }
      if (req.method === 'POST' && url.pathname === '/api/session') {
        const sid = randomBytes(16).toString('base64url'), c = pollClient(device);
        sessions.set(sid, c); await join(c);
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
            if (ws.readyState !== 1 || (frame && ws.bufferedAmount > SLOW_SOCKET)) return false;
            ws.send(JSON.stringify(msg));
            return true;
          },
          sendBytes(buf) { if (ws.readyState !== 1) return false; ws.send(buf); return true; },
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

  // How far a phone gets, once a minute at most: that it reached this Mac, and whether it took the certificate.
  const said = new Map();
  const once = (what, data) => { const k = `${what}${JSON.stringify(data)}`; if (Date.now() - (said.get(k) ?? 0) > 60_000) { said.set(k, Date.now()); log(what, data); } };
  const outside = (s) => !fromHere(s?.remoteAddress);
  server.on('tlsClientError', (e, s) => { if (outside(s)) once('phone_refused', { why: String(e?.code ?? e?.message ?? e).slice(0, 80) }); });
  server.on('secureConnection', (s) => { if (outside(s)) once('phone_trusts', {}); });
  await listenNear(server, { port, host, onReach: (by) => once('phone_reach', { by }) });
  log('phone_listen', { port: server.address().port });

  return {
    port: server.address().port,
    /** Sends a feed message to every paired phone that's connected (and keeps replies for the next one to join). */
    broadcast(msg) {
      if (!msg || !OUT.has(msg.kind)) return;
      remember(msg);
      for (const c of clients) c.send(msg);
    },
    /** A message for one phone, on the page that asked last. */
    tell(deviceId, msg) { [...clients].filter((c) => c.device.id === deviceId).sort((a, b) => (b.asked ?? 0) - (a.asked ?? 0))[0]?.send(msg); },
    /** Tells every phone the current settings (after "Let phone taps click" or the Live state changes). */
    refresh() { for (const c of clients) c.send({ kind: 'state', taps: !!taps(), state: hooks.state?.() ?? {} }); },
    /** Another conversation is on now: every phone shows that one. */
    async switched() { history.clear(); const chat = await current(); for (const c of clients) c.send({ kind: 'chat', ...chat }); },
    /** Disconnects a removed device straight away. */
    drop(deviceId) {
      for (const c of [...clients]) if (c.device.id === deviceId) { c.send({ kind: 'notice', text: 'This phone was removed in Jarvis.', unpaired: true }); c.close(); leave(c); }
      for (const [sid, c] of sessions) if (c.device.id === deviceId) sessions.delete(sid);
      letGo(deviceId);
    },
    viewers: () => watching().length,
    connected: () => clients.size,
    async close() {
      clearInterval(pinger); clearTimeout(frameTimer); film?.close(); if (looked) hooks.left?.();
      for (const c of [...clients]) { c.close(); clients.delete(c); }
      count();
      sessions.clear();
      for (const id of [...attached.keys()]) letGo(id);
      wss.close();
      await new Promise((r) => { server.close(() => r()); server.closeAllConnections?.(); });
    },
  };
}

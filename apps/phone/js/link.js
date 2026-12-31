// The line to Jarvis on the Mac: linking this phone once, then a WebSocket, or long polling when the browser won't open
// one (Safari on a home-made certificate). The messages are described in agent/src/phone/server.mjs.
'use strict';
(() => {
  const J = window.Jarvis, { keep, toast } = J;
  const POLL_ONLY = 'jarvis.pollOnly', WAITS = new Set(['ask', 'answer', 'quick', 'audio']);
  let token = keep.get('token'), on = () => {}, state = () => {}, unlinked = () => {};
  let conn = null, tries = 0, retry = 0, wsFails = 0;
  // Jarvis being closed or opened from here: until then (a time) no answer is part of it, not a lost link.
  let shown = '', until = 0;
  const TURNING = new Set(['starting', 'stopping']);
  const show = (s) => { shown = s; state(s); };
  const turn = (s, ms) => { until = Date.now() + ms; show(s); };
  const outbox = []; // written while there is no link, sent when it is back
  const auth = () => ({ Authorization: `Bearer ${token}` });

  function send(msg) {
    if (msg.type === 'power') return power(msg);
    if (conn?.ready) return conn.send(msg);
    if (!WAITS.has(msg.type)) return;
    outbox.push(msg); if (outbox.length > 10) outbox.shift();
    toast('No link to your Mac yet. This goes as soon as it is back.');
  }
  function connected(t) { conn = t; t.ready = true; tries = 0; show('on'); while (outbox.length) t.send(outbox.shift()); }
  function lost() {
    if (conn) conn.ready = false;
    conn = null; clearTimeout(retry);
    if (TURNING.has(shown) && Date.now() < until) { retry = setTimeout(open, 700); return; }
    show('lost'); retry = setTimeout(open, Math.min(15, 2 ** tries++) * 1000);
  }
  /** The Mac answers, but only its starter (agent/src/phone/starter.mjs): Jarvis is closed, or on its way. */
  function closed(starting) {
    tries = 0; clearTimeout(retry);
    if (starting) { if (shown !== 'starting') turn('starting', 45_000); } else show('off');
    retry = setTimeout(open, starting ? 700 : 2500);
  }
  async function power(msg) {
    if (!msg.on) {
      if (!conn?.ready) return;
      conn.send(msg); turn('stopping', 15_000);
      setTimeout(() => { if (conn?.ready && shown === 'stopping') show('on'); }, 15_000); // it stayed
      return;
    }
    turn('starting', 45_000); clearTimeout(retry);
    const r = await fetch('/api/start', { method: 'POST', headers: auth() }).catch(() => null);
    if (r?.status === 401) return drop(GONE);
    if (r && !r.ok) { toast((await r.json().catch(() => ({}))).error || "Jarvis didn't open on your Mac."); return closed(false); }
    clearTimeout(retry); retry = setTimeout(open, 700);
  }
  function drop(note) { keep.set('token', null); token = null; conn?.close(); conn = null; clearTimeout(retry); unlinked(note); }
  const GONE = 'This phone was unlinked. Make a new code on your Mac to link it again.';

  async function open() {
    clearTimeout(retry);
    if (!token || conn) return;
    if (!tries && shown !== 'off' && !TURNING.has(shown)) show('connecting');
    // A wrong token answers 401 here, where a WebSocket would only say that it closed.
    let hello;
    try { hello = await fetch('/api/hello', { headers: auth(), cache: 'no-store' }); } catch { return lost(); }
    if (hello.status === 401) return drop(GONE);
    if (!hello.ok) return lost();
    const { off, starting } = await hello.json().catch(() => ({}));
    if (off) return closed(!!starting);
    if (sessionStorage.getItem(POLL_ONLY) || !('WebSocket' in window)) return poll();
    let opened = false;
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?t=${encodeURIComponent(token)}`);
    ws.binaryType = 'arraybuffer';
    const t = { ready: false, closed: false, fast: true, send: (m) => ws.readyState === 1 && ws.send(JSON.stringify(m)), close: () => { t.closed = true; ws.close(); } };
    const giveUp = setTimeout(() => { if (!opened) ws.close(); }, 6000);
    ws.onopen = () => { opened = true; clearTimeout(giveUp); wsFails = 0; connected(t); };
    ws.onmessage = (e) => { if (typeof e.data !== 'string') return on({ kind: 'film', data: e.data }); let m; try { m = JSON.parse(e.data); } catch { return; } on(m); };
    ws.onclose = () => {
      clearTimeout(giveUp);
      if (t.closed) return;
      if (!opened && ++wsFails >= 2) { sessionStorage.setItem(POLL_ONLY, '1'); conn = null; return poll(); }
      if (conn === t || !opened) lost();
    };
  }
  async function poll() {
    let sid;
    try {
      const r = await fetch('/api/session', { method: 'POST', headers: auth() });
      if (r.status === 401) return drop(GONE);
      sid = (await r.json()).sid;
    } catch { return lost(); }
    const t = {
      ready: false, closed: false,
      send: (m) => fetch(`/api/send?sid=${sid}`, { method: 'POST', headers: { ...auth(), 'Content-Type': 'application/json' }, body: JSON.stringify(m) }).catch(() => {}),
      close: () => { t.closed = true; fetch(`/api/bye?sid=${sid}`, { method: 'POST', headers: auth() }).catch(() => {}); },
    };
    connected(t);
    while (!t.closed && conn === t) {
      let r;
      try { r = await fetch(`/api/poll?sid=${sid}`, { headers: auth(), cache: 'no-store' }); } catch { if (!t.closed) lost(); return; }
      if (r.status === 401) return drop(GONE);
      if (r.status === 410) { conn = null; return poll(); }
      const j = await r.json().catch(() => ({ msgs: [] }));
      for (const m of j.msgs ?? []) on(m);
    }
  }

  J.link = {
    linked: () => !!token,
    /** Whether the line is a WebSocket: video needs one. */
    fast: () => !!conn?.fast,
    /** on(msg): what the Mac sends. state(kind): on, connecting, lost, off, starting or stopping. unlinked(note): back to the first page. */
    start(o) { ({ on, state, unlinked } = o); open(); },
    send, retry: () => { tries = 0; shown = ''; open(); },
    unlink: drop,
    /** Sends a photo or file ahead of its question. Resolves to its id, or throws with what to say. */
    async attach(body, name, photo) {
      const r = await fetch(`/api/attach?name=${encodeURIComponent(name.slice(-200))}&photo=${photo ? 1 : 0}`, { method: 'POST', headers: auth(), body });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error);
      return j.id;
    },
    /** Trades a code for a place on the Mac's list. Resolves to what went wrong, or ''. */
    async pair(code, name) {
      try {
        const r = await fetch('/pair', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) return j.error || "That didn't work. Make a new code on your Mac and try again.";
        token = j.token; keep.set('token', token);
        return '';
      } catch { return "Your Mac doesn't answer. Check that this phone is on the same Wi-Fi."; }
    },
  };
  if (J.demo) return;
  addEventListener('online', open);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tries = 0; open(); } });
})();

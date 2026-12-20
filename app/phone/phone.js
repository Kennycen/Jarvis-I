// The phone remote's page: pairing, then a chat with Jarvis on the Mac (typed or held-to-talk), its yes/no questions,
// quick buttons, and a live view of the screen that can be tapped. Talks to phone/server.mjs over a WebSocket, or by
// long polling when the browser won't open one (Safari on a self-signed certificate). Protocol: see server.mjs.
'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const TOKEN = 'jarvis.token', SPEAK = 'jarvis.speak', POLL_ONLY = 'jarvis.pollOnly';
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let token = localStorage.getItem(TOKEN);
  let taps = false, wantView = false, linkName = '';

  // ---------- the orb: a dot-matrix face, like the app icon ----------
  // state: idle | listen | think | speak | off. level: the mic's loudness while listening (0–1).
  const orbs = [];
  function makeOrb(canvas) {
    const o = { canvas, ctx: canvas.getContext('2d'), state: 'idle', level: 0 };
    orbs.push(o);
    return o;
  }
  function drawOrb(o, t) {
    const { ctx, canvas } = o, W = canvas.width, N = 15, cell = W / N, R = N / 2;
    ctx.clearRect(0, 0, W, W);
    for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) {
      const x = (gx + 0.5 - R) / R, y = (gy + 0.5 - R) / R, d = Math.hypot(x, y);
      if (d > 1) continue;
      let b = 0.42 + 0.2 * (1 - d);
      if (o.state === 'idle') b += 0.08 * Math.sin(t / 900 - d * 2);
      else if (o.state === 'listen') b += 0.25 + o.level * 0.7 * Math.max(0, 1 - Math.abs(d - (t / 260) % 1.2));
      else if (o.state === 'think') b += 0.35 * Math.max(0, Math.cos(Math.atan2(y, x) - t / 260));
      else if (o.state === 'speak') b += 0.3 * Math.max(0, Math.sin(t / 120 + gy));
      else if (o.state === 'off') b = 0.16;
      // The face: two eyes and a smile, a little darker, as on the icon.
      const eye = Math.hypot(Math.abs(x) - 0.34, y + 0.22) < 0.15;
      const smile = y > 0.14 && y < 0.55 && Math.abs(Math.hypot(x, y + 0.02) - 0.44) < 0.1 && Math.abs(x) < 0.42;
      if ((eye || smile) && o.state !== 'off') b *= o.state === 'listen' && smile ? 0.5 + o.level * 0.4 : 0.26;
      const a = Math.min(1, Math.max(0.1, b));
      ctx.fillStyle = `rgba(120, 255, 226, ${a})`;
      const p = cell * 0.16;
      ctx.fillRect(gx * cell + p, gy * cell + p, cell - p * 2, cell - p * 2);
    }
  }
  let lastFrame = 0;
  function animate(t) {
    if (t - lastFrame > 45) { lastFrame = t; for (const o of orbs) if (o.canvas.offsetParent) drawOrb(o, REDUCED ? 0 : t); }
    requestAnimationFrame(animate);
  }
  const talkOrb = makeOrb($('orb'));
  makeOrb($('pair-orb'));
  requestAnimationFrame(animate);

  // ---------- small things ----------
  let toastTimer = null;
  function toast(text, ms = 3800) {
    const t = $('toast');
    t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms);
  }
  const IDLE = 'Hold to talk';
  function status(text, orbState = 'idle') { $('status').textContent = text; talkOrb.state = orbState; }
  function linkState(kind, text) {
    const l = $('link');
    l.classList.toggle('on', kind === 'on'); l.classList.toggle('off', kind === 'off');
    $('link-text').textContent = text;
  }
  function banner(text) { const b = $('banner'); b.hidden = !text; b.textContent = text || ''; }
  const auth = () => ({ Authorization: `Bearer ${token}` });

  // ---------- pairing ----------
  function guessName() {
    const ua = navigator.userAgent;
    return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android phone' : 'Phone';
  }
  function showPair(note = '') {
    $('app').hidden = true; $('pair').hidden = false;
    const code = new URLSearchParams(location.search).get('code');
    if (code) $('pair-code').value = code;
    if (!$('pair-name').value) $('pair-name').value = guessName();
    $('pair-err').textContent = note;
  }
  $('pair-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const go = $('pair-go');
    go.disabled = true; $('pair-err').textContent = '';
    try {
      const r = await fetch('/pair', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: $('pair-code').value, name: $('pair-name').value.trim() }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { $('pair-err').textContent = j.error || "That didn't work. Make a new code in Jarvis and try again."; return; }
      token = j.token;
      localStorage.setItem(TOKEN, token);
      history.replaceState(null, '', '/');
      start();
    } catch { $('pair-err').textContent = "Can't reach your Mac. Check this phone is on the same Wi-Fi."; } finally { go.disabled = false; }
  });
  function unpair(note) {
    localStorage.removeItem(TOKEN); token = null;
    conn?.close(); conn = null;
    showPair(note);
  }

  // ---------- the connection ----------
  // One transport at a time: { send(msg), close() }. A WebSocket first; long polling after two that never open.
  let conn = null, tries = 0, retryTimer = null, wsFails = 0;
  const outbox = []; // asks and answers typed while disconnected, sent on reconnect
  function send(msg) {
    if (conn?.ready) return conn.send(msg);
    if (['ask', 'answer', 'quick', 'audio'].includes(msg.type)) { outbox.push(msg); if (outbox.length > 10) outbox.shift(); toast("Not connected yet. I'll send it when I'm back."); }
  }
  function connected(t) {
    conn = t; t.ready = true; tries = 0;
    banner(''); linkState('on', linkName ? `Linked as ${linkName}` : 'Linked');
    while (outbox.length) t.send(outbox.shift());
  }
  function lost() {
    if (conn) conn.ready = false;
    conn = null;
    linkState('off', 'Not connected');
    const wait = Math.min(15, 2 ** tries++);
    banner(`Can't reach your Mac. Trying again in ${wait} s…`);
    clearTimeout(retryTimer); retryTimer = setTimeout(open, wait * 1000);
  }
  async function open() {
    clearTimeout(retryTimer);
    if (!token || conn) return;
    linkState('', 'Connecting…');
    // A bad token answers 401 here, where a WebSocket would only say it closed.
    let hello;
    try { hello = await fetch('/api/hello', { headers: auth(), cache: 'no-store' }); } catch { return lost(); }
    if (hello.status === 401) return unpair('This phone was unlinked. Pair it again with a new code.');
    if (!hello.ok) return lost();
    if (sessionStorage.getItem(POLL_ONLY) || !('WebSocket' in window)) return openPoll();
    let opened = false;
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?t=${encodeURIComponent(token)}`);
    const t = { kind: 'ws', ready: false, send: (m) => ws.readyState === 1 && ws.send(JSON.stringify(m)), close: () => { t.closed = true; ws.close(); } };
    const giveUp = setTimeout(() => { if (!opened) ws.close(); }, 6000);
    ws.onopen = () => { opened = true; clearTimeout(giveUp); wsFails = 0; connected(t); };
    ws.onmessage = (e) => { try { onMsg(JSON.parse(e.data)); } catch {} };
    ws.onclose = () => {
      clearTimeout(giveUp);
      if (t.closed) return;
      if (!opened && ++wsFails >= 2) { sessionStorage.setItem(POLL_ONLY, '1'); conn = null; return openPoll(); }
      if (conn === t || !opened) lost();
    };
  }
  async function openPoll() {
    let sid;
    try {
      const r = await fetch('/api/session', { method: 'POST', headers: auth() });
      if (r.status === 401) return unpair('This phone was unlinked. Pair it again with a new code.');
      sid = (await r.json()).sid;
    } catch { return lost(); }
    const t = {
      kind: 'poll', ready: false,
      send: (m) => fetch(`/api/send?sid=${sid}`, { method: 'POST', headers: { ...auth(), 'Content-Type': 'application/json' }, body: JSON.stringify(m) }).catch(() => {}),
      close: () => { t.closed = true; fetch(`/api/bye?sid=${sid}`, { method: 'POST', headers: auth() }).catch(() => {}); },
    };
    connected(t);
    while (!t.closed && conn === t) {
      let r;
      try { r = await fetch(`/api/poll?sid=${sid}`, { headers: auth(), cache: 'no-store' }); } catch { if (!t.closed) lost(); return; }
      if (r.status === 401) return unpair('This phone was unlinked. Pair it again with a new code.');
      if (r.status === 410) { conn = null; return openPoll(); }
      const j = await r.json().catch(() => ({ msgs: [] }));
      for (const m of j.msgs ?? []) onMsg(m);
    }
  }
  addEventListener('online', () => { if (!conn && token) open(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (wantView) send({ type: 'view', on: false }); return; }
    if (!conn && token) open();
    else if (wantView) send({ type: 'view', on: true });
  });

  // ---------- what the Mac sends ----------
  const log = $('log'), shown = new Set(), replies = new Map();
  const nearBottom = () => log.scrollHeight - log.scrollTop - log.clientHeight < 80;
  function add(el, stick = nearBottom()) { $('empty').hidden = true; log.append(el); if (stick) log.scrollTop = log.scrollHeight; return el; }
  function bubble(cls, text, id) {
    if (id && shown.has(id)) return null;
    if (id) shown.add(id);
    const el = document.createElement('div');
    el.className = `msg ${cls}`; el.textContent = text;
    return add(el);
  }
  function reply(id) {
    let r = replies.get(id);
    if (!r) {
      const el = document.createElement('div');
      el.className = 'msg msg-j typing';
      const body = document.createElement('span'), work = document.createElement('small');
      work.className = 'work';
      el.append(body, work);
      r = { el, body, work, text: '' };
      replies.set(id, r); shown.add(id);
      add(el);
    }
    return r;
  }
  function speakOut(text) {
    if (!$('opt-speak').checked || !('speechSynthesis' in window) || !text) return;
    const u = new SpeechSynthesisUtterance(text.replace(/[*_#`>]/g, ''));
    const v = speechSynthesis.getVoices().find((x) => /en-GB/i.test(x.lang)) ?? null;
    if (v) u.voice = v;
    u.rate = 1.02;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }
  function card(jpeg) {
    const el = document.createElement('div'), img = new Image();
    el.className = 'msg msg-card';
    img.alt = 'A card Jarvis drew on your screen';
    img.src = `data:image/jpeg;base64,${jpeg}`;
    el.append(img);
    add(el, true);
  }
  let frameUrl = null;
  function frame(jpeg) {
    const bin = atob(jpeg), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' }));
    const img = $('screen-img');
    img.onload = () => { if (frameUrl && frameUrl !== url) URL.revokeObjectURL(frameUrl); frameUrl = url; };
    img.src = url;
  }
  function setTaps(on) {
    taps = !!on;
    $('screen-note').textContent = taps ? 'Tap the picture to click there on your Mac.' : 'Watching your screen. Taps are off.';
    $('taps-note').textContent = taps ? 'Taps on the screen view click on your Mac.' : 'Taps on the screen view are off. To use them, switch on "Let phone taps click" in Jarvis on your Mac (Settings → Phone).';
  }
  function onMsg(m) {
    switch (m.kind) {
      case 'history':
        log.querySelectorAll('.msg').forEach((x) => x.remove()); shown.clear(); replies.clear();
        $('empty').hidden = false;
        for (const it of m.items ?? []) onMsg({ ...it, old: true });
        linkName = m.name || ''; setTaps(m.taps);
        if (conn) linkState('on', linkName ? `Linked as ${linkName}` : 'Linked');
        if (wantView && !document.hidden) send({ type: 'view', on: true });
        log.scrollTop = log.scrollHeight;
        return;
      case 'state': if ('taps' in m) setTaps(m.taps); return;
      case 'you': bubble('msg-you', m.text, m.id); return;
      case 'say': if (bubble('msg-j', m.text, m.id) && !m.old) speakOut(m.text); return;
      case 'agent': {
        if (m.state === 'start') { reply(m.id); status('Thinking', 'think'); return; }
        if (m.delta) { const r = reply(m.id); r.text += m.delta; r.body.textContent = r.text; r.work.textContent = ''; if (nearBottom()) log.scrollTop = log.scrollHeight; status('Answering', 'speak'); return; }
        if (m.tool) { reply(m.id).work.textContent = m.tool; status(m.tool.replace(/^./, (c) => c.toUpperCase()), 'think'); return; }
        if (m.final) {
          if (m.old && shown.has(m.id)) return;
          const r = reply(m.id);
          r.el.classList.remove('typing'); r.work.textContent = '';
          r.text = m.text || r.text; r.body.textContent = r.text || (m.error ? '' : 'Done.');
          if (m.error) { r.el.classList.add('err'); if (!m.text) r.body.textContent = m.error; }
          if (!m.old) { status(IDLE); speakOut(r.text); }
        }
        return;
      }
      case 'live':
        if (m.state === 'closed') status(IDLE);
        else if (m.heard) status(`Heard: ${m.heard}`.slice(0, 60), 'listen');
        return;
      case 'ask': askSheet(m); return;
      case 'ask_done': if (asking === m.id) closeSheet(); return;
      case 'card': card(m.jpeg); return;
      case 'frame': if (wantView) frame(m.jpeg); return;
      case 'heard':
        if (m.busy) status('Listening back…', 'think');
        else if ('text' in m) status(m.text ? IDLE : "I didn't catch that", 'idle');
        else status(IDLE);
        return;
      case 'notice':
        toast(m.text);
        if (m.view === false) setView(false, false);
        if (m.unpaired) unpair('This phone was unlinked in Jarvis.');
        return;
      default:
    }
  }

  // ---------- asking: type, or hold the orb ----------
  $('say-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const t = $('say-text').value.trim();
    if (!t) return;
    send({ type: 'ask', text: t });
    $('say-text').value = '';
    status('Sent', 'think');
  });

  // Recording as 16 kHz mono WAV, so every phone sends the same thing whatever its browser records natively.
  const MAX_SECONDS = 60;
  let rec = null, held = false;
  async function startTalk() {
    if (rec) return;
    held = true; $('talk').classList.add('held');
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }); } catch {
      held = false; $('talk').classList.remove('held');
      return toast('Allow the microphone for this page to talk. You can still type.');
    }
    if (!held) { stream.getTracks().forEach((t) => t.stop()); return toast('Microphone ready. Hold the orb while you talk.'); }
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    await ac.resume().catch(() => {});
    const src = ac.createMediaStreamSource(stream), node = ac.createScriptProcessor(4096, 1, 1), chunks = [];
    node.onaudioprocess = (e) => {
      const d = e.inputBuffer.getChannelData(0);
      chunks.push(new Float32Array(d));
      let s = 0; for (let i = 0; i < d.length; i += 16) s += d[i] * d[i];
      talkOrb.level = Math.min(1, Math.sqrt(s / (d.length / 16)) * 6);
    };
    src.connect(node); node.connect(ac.destination);
    rec = { ac, stream, src, node, chunks, at: Date.now(), cap: setTimeout(stopTalk, MAX_SECONDS * 1000) };
    status('Listening', 'listen');
    navigator.vibrate?.(15);
  }
  function stopTalk() {
    held = false; $('talk').classList.remove('held');
    const r = rec; rec = null;
    if (!r) return;
    clearTimeout(r.cap);
    r.node.disconnect(); r.src.disconnect(); r.stream.getTracks().forEach((t) => t.stop());
    const rate = r.ac.sampleRate; r.ac.close().catch(() => {});
    talkOrb.level = 0;
    if (Date.now() - r.at < 400) { status(IDLE); return toast('Hold the orb while you talk, then let go.'); }
    const wav = toWav(r.chunks, rate, 16000);
    send({ type: 'audio', data: b64(wav), mime: 'audio/wav' });
    status('Sending', 'think');
  }
  function toWav(chunks, from, to) {
    const len = chunks.reduce((n, c) => n + c.length, 0), all = new Float32Array(len);
    let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
    const ratio = from / to, n = Math.floor(len / ratio), out = new DataView(new ArrayBuffer(44 + n * 2));
    const str = (at, s) => { for (let i = 0; i < s.length; i++) out.setUint8(at + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); out.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, to, true);
    out.setUint32(28, to * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      // Averaging each step's samples (not just picking one) keeps the speech clear when shrinking 48 kHz to 16.
      const a = Math.floor(i * ratio), b = Math.min(len, Math.floor((i + 1) * ratio));
      let s = 0; for (let j = a; j < b; j++) s += all[j];
      const v = Math.max(-1, Math.min(1, s / Math.max(1, b - a)));
      out.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
    }
    return new Uint8Array(out.buffer);
  }
  function b64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  const talk = $('talk');
  talk.addEventListener('pointerdown', (e) => { e.preventDefault(); talk.setPointerCapture?.(e.pointerId); startTalk(); });
  for (const ev of ['pointerup', 'pointercancel']) talk.addEventListener(ev, () => { if (held || rec) stopTalk(); });
  talk.addEventListener('contextmenu', (e) => e.preventDefault());
  talk.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); startTalk(); } });
  talk.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') stopTalk(); });

  // ---------- quick buttons and the screen view ----------
  document.querySelectorAll('.q[data-q]').forEach((b) => b.addEventListener('click', () => {
    send({ type: 'quick', name: b.dataset.q });
    navigator.vibrate?.(10);
    if (b.dataset.q === 'stop_talking') { if ('speechSynthesis' in window) speechSynthesis.cancel(); status(IDLE); }
  }));
  function setView(on, tell = true) {
    wantView = on;
    $('view-btn').setAttribute('aria-pressed', String(on));
    $('screen').hidden = !on;
    if (!on) $('screen-img').removeAttribute('src');
    if (tell) send({ type: 'view', on });
  }
  $('view-btn').addEventListener('click', () => setView(!wantView));
  // Where on the Mac's screen the tap landed, as 0–1 across and down the picture (it's letterboxed by object-fit).
  $('screen-img').addEventListener('click', (e) => {
    const img = e.currentTarget, r = img.getBoundingClientRect();
    if (!img.naturalWidth) return;
    const scale = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
    const w = img.naturalWidth * scale, h = img.naturalHeight * scale, left = r.left + (r.width - w) / 2, top = r.top + (r.height - h) / 2;
    const x = (e.clientX - left) / w, y = (e.clientY - top) / h;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    if (!taps) return toast('Taps are off. To click from here, switch on "Let phone taps click" in Jarvis on your Mac (Settings → Phone).');
    send({ type: 'tap', x, y });
    const mark = $('tap-mark'), fr = img.parentElement.getBoundingClientRect();
    mark.style.left = `${e.clientX - fr.left}px`; mark.style.top = `${e.clientY - fr.top}px`;
    mark.classList.remove('go'); void mark.offsetWidth; mark.classList.add('go');
  });

  // ---------- yes/no from the Mac ----------
  let asking = null;
  function askSheet(m) {
    asking = m.id;
    $('sheet-q').textContent = m.prompt || m.placeholder || 'Jarvis has a question.';
    const yesNo = Array.isArray(m.choices) && m.choices.length === 2;
    $('sheet-btns').hidden = !yesNo; $('sheet-form').hidden = yesNo;
    if (yesNo) { $('sheet-yes').textContent = m.choices[0]; $('sheet-no').textContent = m.choices[1]; }
    else { $('sheet-input').value = ''; $('sheet-input').placeholder = m.placeholder || ''; }
    $('sheet').hidden = false;
    navigator.vibrate?.([20, 40, 20]);
  }
  function closeSheet() { asking = null; $('sheet').hidden = true; }
  $('sheet-yes').addEventListener('click', () => { if (asking) send({ type: 'answer', id: asking, yes: true }); closeSheet(); });
  $('sheet-no').addEventListener('click', () => { if (asking) send({ type: 'answer', id: asking, yes: false }); closeSheet(); });
  $('sheet-form').addEventListener('submit', (e) => { e.preventDefault(); if (asking) send({ type: 'answer', id: asking, yes: true, text: $('sheet-input').value }); closeSheet(); });

  // ---------- options ----------
  const menu = $('menu');
  $('menu-btn').addEventListener('click', () => { menu.hidden = false; $('menu-btn').setAttribute('aria-expanded', 'true'); });
  const closeMenu = () => { menu.hidden = true; $('menu-btn').setAttribute('aria-expanded', 'false'); };
  $('menu-close').addEventListener('click', closeMenu);
  menu.addEventListener('click', (e) => { if (e.target === menu) closeMenu(); });
  $('opt-speak').checked = localStorage.getItem(SPEAK) === '1';
  $('opt-speak').addEventListener('change', (e) => {
    localStorage.setItem(SPEAK, e.target.checked ? '1' : '0');
    // iOS only speaks after a tap has started speech once: this is that tap.
    if (e.target.checked && 'speechSynthesis' in window) speechSynthesis.speak(new SpeechSynthesisUtterance(' '));
  });
  $('unpair').addEventListener('click', () => {
    if (!confirm('Unlink this phone? To use it again you will need a new code from Jarvis on your Mac.')) return;
    closeMenu(); unpair('Unlinked. To remove it from the Mac too, use Jarvis → Settings → Phone.');
  });

  // ---------- go ----------
  function start() {
    $('pair').hidden = true; $('app').hidden = false;
    status(IDLE); setTaps(false);
    open();
  }
  if (token && !new URLSearchParams(location.search).get('code')) start(); else showPair();
})();

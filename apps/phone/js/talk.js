// Talking to the orb: hold it and speak, or tap it for hands-free. The recording goes to the Mac as 16 kHz mono WAV, so
// every phone sends the same thing whatever its browser records.
'use strict';
(() => {
  const J = window.Jarvis, orb = J.$('orb');
  const TAP_MS = 280, MAX_SECONDS = 60, RATE = 16_000;
  const IDLE_MS = 3 * 60_000, TAIL_MS = 350; // hands-free: how long without a word, and the echo of what was just said
  let rec = null, held = false, at = 0, heard = false, free = null, wanted = 0, open = 0;
  const shut = () => { if (--open <= 0) { open = 0; J.voice.session('playback'); } };

  /** The microphone, handing on a piece of sound about every tenth of a second. null: it isn't allowed. */
  async function listen(piece) {
    open++; J.voice.session('play-and-record');
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }); } catch {
      shut();
      J.toast('Allow the microphone for this page, then try the orb again. You can also type.');
      return null;
    }
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    await ac.resume().catch(() => {});
    const src = ac.createMediaStreamSource(stream), node = ac.createScriptProcessor(4096, 1, 1);
    node.onaudioprocess = (e) => {
      const d = new Float32Array(e.inputBuffer.getChannelData(0));
      let s = 0; for (let i = 0; i < d.length; i += 16) s += d[i] * d[i];
      piece(d, Math.sqrt(s / (d.length / 16)));
    };
    src.connect(node); node.connect(ac.destination);
    return { rate: ac.sampleRate, close() { node.onaudioprocess = null; node.disconnect(); src.disconnect(); stream.getTracks().forEach((t) => t.stop()); ac.close().catch(() => {}); shut(); } };
  }
  const glow = (v) => J.app.loud(Math.min(1, v * 6));
  async function deliver(chunks, rate) {
    const chat = J.past.into(), sound = { type: 'audio', data: b64(wav(chunks, rate)), mime: 'audio/wav' };
    J.app.set({ busy: true, step: 'Working out what you said' });
    const attach = await J.attach.take();
    J.link.send({ ...sound, ...(chat ? { chat } : {}), ...(attach ? { attach } : {}) });
  }

  // ---------- hands-free: talk, pause, hear the answer, talk again ----------
  async function hands(on) {
    const me = ++wanted;
    free?.mic.close(); free?.lock?.release().catch(() => {}); free = null; J.app.loud(0);
    if (!on) { J.app.set({ recording: false }); return true; }
    const pause = J.pause(); let chunks = [], before = [], deaf = 0, last = performance.now();
    const mic = await listen((d, v) => {
      const now = performance.now();
      if (!J.app.mayHear()) { deaf = now + TAIL_MS; last = now; }
      if (now < deaf) { if (pause.on) { pause.reset(); J.app.set({ recording: false }); } chunks = []; before = []; return glow(0); }
      glow(v);
      const was = pause.on, what = pause.hear(v, (d.length / mic.rate) * 1000);
      before = [...before, d].slice(-6); // the first sound of a word comes before it is loud
      if (what === 'start') { chunks = [...before]; J.app.set({ recording: true, handsLine: '' }); } else if (was) chunks.push(d);
      if (what === 'end' || what === 'drop') { const said = chunks; chunks = []; last = now; J.app.set({ recording: false }); if (what === 'end') deliver(said, mic.rate); }
      if (!pause.on && now - last > IDLE_MS) J.app.endHands('Hands-free is off: I heard nothing for three minutes.');
    });
    if (!mic) return false;
    if (me !== wanted) { mic.close(); return false; }
    free = { mic, lock: await navigator.wakeLock?.request('screen').catch(() => null) };
    if (me !== wanted) free?.lock?.release().catch(() => {});
    return true;
  }

  // ---------- hold to talk ----------
  async function start() {
    if (held) return;
    held = true; heard = false; at = performance.now();
    if (free) return; // hands-free is on: a touch ends it
    J.app.hush();
    if (J.demo) return void later();
    const chunks = [], mic = await listen((d, v) => { chunks.push(d); glow(v); });
    if (!mic) { held = false; return J.app.set({ recording: false }); }
    if (!held) return mic.close();
    rec = { mic, chunks, cap: setTimeout(stop, MAX_SECONDS * 1000) };
    later();
  }
  // Only a hold shows as listening: a tap is something else.
  const later = () => setTimeout(() => { if (held) { heard = true; J.app.set({ recording: true }); J.buzz(15); } }, Math.max(0, TAP_MS - (performance.now() - at)));

  function stop() {
    if (!held && !rec) return;
    const tap = performance.now() - at < TAP_MS;
    held = false;
    const r = rec; rec = null;
    if (r) { clearTimeout(r.cap); r.mic.close(); }
    J.app.loud(0); J.app.set({ recording: false });
    if (tap) return J.app.tapped();
    if (J.demo) return void (heard && J.link.send({ type: 'audio' }));
    if (r?.chunks.length && !free) deliver(r.chunks, r.mic.rate);
  }
  function wav(chunks, from) {
    const len = chunks.reduce((n, c) => n + c.length, 0), all = new Float32Array(len);
    let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
    const ratio = from / RATE, n = Math.floor(len / ratio), out = new DataView(new ArrayBuffer(44 + n * 2));
    const str = (p, s) => { for (let i = 0; i < s.length; i++) out.setUint8(p + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); out.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, RATE, true);
    out.setUint32(28, RATE * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      // The middle of each step's samples, not just one of them: speech stays clear when 48 kHz becomes 16.
      const a = Math.floor(i * ratio), b = Math.min(len, Math.floor((i + 1) * ratio));
      let s = 0; for (let j = a; j < b; j++) s += all[j];
      const v = Math.max(-1, Math.min(1, s / Math.max(1, b - a)));
      out.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
    }
    return new Uint8Array(out.buffer);
  }
  function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }

  J.talk = { hands };
  orb.addEventListener('pointerdown', (e) => { if (!J.app.canTalk()) return; e.preventDefault(); orb.setPointerCapture?.(e.pointerId); start(); });
  for (const ev of ['pointerup', 'pointercancel']) orb.addEventListener(ev, stop);
  orb.addEventListener('contextmenu', (e) => e.preventDefault());
  const key = (e) => e.key === ' ' || e.key === 'Enter';
  orb.addEventListener('keydown', (e) => { if (key(e)) { e.preventDefault(); if (!e.repeat && J.app.canTalk()) start(); } });
  orb.addEventListener('keyup', (e) => { if (key(e)) stop(); });
})();

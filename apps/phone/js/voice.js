// Jarvis's voice on this phone: the sound the Mac sends for answers to what was asked here, or the phone's own voice when
// the Mac has none. And a short tone when Jarvis has a question or is done with something long.
'use strict';
(() => {
  const J = window.Jarvis;
  let ac = null, id = '', at = 0, over = true, own = false, odd = null, primed = false;
  const playing = new Set();
  const speaking = (on) => J.app.set({ speaking: on });

  /** Phones only play sound after a touch, so every touch makes sure of it. */
  function unlock() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }); } catch { return; } J.voice.session('playback'); }
    if (ac.state !== 'running') ac.resume().catch(() => {});
    if (!primed && 'speechSynthesis' in window) { primed = true; speechSynthesis.speak(new SpeechSynthesisUtterance('')); }
  }
  for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(ev, unlock, { passive: true });

  function quiet() {
    for (const s of playing) { s.onended = null; try { s.stop(); } catch {} }
    playing.clear(); over = true; own = false; odd = null; at = 0;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    speaking(false);
  }
  function sound(m) {
    if (m.id !== id) { quiet(); id = m.id; }
    if (!ac) return;
    let b = Uint8Array.from(atob(m.pcm), (c) => c.charCodeAt(0));
    if (odd !== null) { const j = new Uint8Array(b.length + 1); j[0] = odd; j.set(b, 1); b = j; odd = null; }
    if (b.length % 2) { odd = b[b.length - 1]; b = b.subarray(0, -1); }
    const n = b.length / 2;
    if (!n) return;
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), buf = ac.createBuffer(1, n, m.rate || 24_000), to = buf.getChannelData(0);
    for (let i = 0; i < n; i++) to[i] = v.getInt16(i * 2, true) / 0x8000;
    const s = ac.createBufferSource();
    s.buffer = buf; s.connect(ac.destination);
    at = Math.max(at, ac.currentTime + 0.08); s.start(at); at += buf.duration;
    over = false; playing.add(s); speaking(true);
    s.onended = () => { playing.delete(s); if (over && !playing.size) speaking(false); };
  }

  J.voice = {
    quiet, unlock,
    /** play-and-record while the microphone is open, playback (also when the phone is set to silent) otherwise. */
    session(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch {} },
    on(m) {
      if (m.stop) return quiet();
      if (m.own) { own = true; return; }
      if (m.pcm) sound(m);
      if (m.end && m.id === id) { over = true; if (!playing.size) speaking(false); }
    },
    /** An answer is there in full: read out here when the Mac can't. */
    answer(words) {
      if (!own || !words || !('speechSynthesis' in window)) return;
      own = false;
      const u = new SpeechSynthesisUtterance(words.replace(/[*_#`>|]/g, '')), v = speechSynthesis.getVoices().find((x) => /en-GB/i.test(x.lang));
      if (v && !/[^\u0000-\u024F\u2000-\u206F]/.test(words)) u.voice = v;
      u.onstart = () => speaking(true); u.onend = u.onerror = () => speaking(false);
      speechSynthesis.speak(u);
    },
    tone(notes = [660, 880]) {
      if (ac?.state !== 'running') return;
      notes.forEach((f, i) => {
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.13;
        o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.24);
      });
    },
  };
})();

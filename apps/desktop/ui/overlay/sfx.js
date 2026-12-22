// The HUD sound kit, synthesised live with Web Audio and modelled on the Mark II helmet in Iron Man (2008): clean
// sine chirps, a servo whirr with a metallic ring, and quiet data chatter under typed text. Everything goes through
// one quiet master with a gentle compressor, a "helmet" send (three short comb delays, so tones ring like they're
// inside a shell) and a small room. Silent until the first click or key press.
(() => {
  const R = window.Jarvis;
  const KEY = 'jarvis-sound';
  const GAP = { hop: 0.12, stomp: 0.2, bonk: 0.14, pip: 0.08, snore: 1, blip: 0.045, tick: 0.2, key: 0.03, scribble: 0.06, ping: 0.08 };
  let live = null, enabled = true, unlocked = false;
  // Before the rename the setting was kept as 'roamie-sound': read it when there's no new one yet.
  try { enabled = (localStorage.getItem(KEY) ?? localStorage.getItem('roamie-sound')) !== 'off'; } catch {}
  const last = {};

  const rig = (ac, dest) => {
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.12;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 9000; lp.Q.value = 0.4;
    const out = ac.createGain();
    out.gain.value = 0.5;
    out.connect(lp); lp.connect(comp); comp.connect(dest);
    // The helmet: comb filters whose feedback makes a short metallic ring, high-passed so it never booms.
    const metal = ac.createGain();
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 900;
    for (const [ms, fb] of [[3.1, 0.62], [4.7, 0.55], [7.3, 0.4]]) {
      const d = ac.createDelay(0.05), g = ac.createGain(), o = ac.createGain();
      d.delayTime.value = ms / 1000; g.gain.value = fb; o.gain.value = 0.22;
      metal.connect(d); d.connect(g); g.connect(d); d.connect(o); o.connect(hp);
    }
    hp.connect(out);
    // A small room: a generated decaying noise burst, so nothing sounds dry.
    const room = ac.createConvolver();
    const len = Math.floor(ac.sampleRate * 0.35), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const ch = ir.getChannelData(c); for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
    room.buffer = ir;
    const wet = ac.createGain();
    wet.gain.value = 0.16; room.connect(wet); wet.connect(out);
    const nb = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.6), ac.sampleRate);
    const ch = nb.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    return { ac, out, metal, room, noise: nb };
  };

  // Where a voice goes: always the master, plus some of the helmet ring and the room.
  const send = (X, node, ring, wet = 1) => {
    node.connect(X.out);
    if (ring) { const g = X.ac.createGain(); g.gain.value = ring; node.connect(g); g.connect(X.metal); }
    if (wet) { const g = X.ac.createGain(); g.gain.value = wet; node.connect(g); g.connect(X.room); }
  };
  // One enveloped voice. f1 glides; detune thickens a confirm with a second, slightly-off copy.
  const tone = (X, t, { type = 'sine', f0, f1, dur, vol = 0.2, attack = 0.002, ring = 0.3, wet = 1, detune = 0 }) => {
    const { ac } = X;
    const o = ac.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.detune.value = detune;
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); send(X, g, ring, wet);
    o.start(t); o.stop(t + dur + 0.05);
  };
  const hiss = (X, t, { dur, vol = 0.1, type = 'bandpass', f0 = 3000, f1, q = 1, ring = 0.2 }) => {
    const { ac } = X;
    const s = ac.createBufferSource(); s.buffer = X.noise;
    const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.01, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); send(X, g, ring);
    s.start(t); s.stop(t + dur + 0.05);
  };
  // Servo: a buzzy tone through a narrow filter, its pitch rising and then settling back a little.
  const servo = (X, t, { dur = 0.38, lo = 160, hi = 420, vol = 0.05 }) => {
    const { ac } = X;
    const o = ac.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(lo, t);
    o.frequency.exponentialRampToValueAtTime(hi, t + dur * 0.55);
    o.frequency.exponentialRampToValueAtTime(hi * 0.78, t + dur);
    const f = ac.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 5;
    f.frequency.setValueAtTime(lo * 6, t); f.frequency.exponentialRampToValueAtTime(hi * 6, t + dur * 0.6);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.04);
    g.gain.setValueAtTime(vol, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); send(X, g, 0.6);
    o.start(t); o.stop(t + dur + 0.05);
  };
  const chirp = (X, t, f = 1, vol = 0.07) => {
    tone(X, t, { f0: 2900 * f, f1: 2300 * f, dur: 0.03, vol, ring: 0.35 });
    hiss(X, t, { dur: 0.012, vol: vol * 0.35, f0: 7000, q: 2 });
  };
  const confirm = (X, t, vol = 0.12) => {
    tone(X, t, { f0: 1568, dur: 0.07, vol });
    tone(X, t + 0.075, { f0: 2349, dur: 0.16, vol });
    tone(X, t + 0.075, { f0: 2349, dur: 0.16, vol: vol * 0.4, detune: 12 });
  };
  const engage = (X, t, k = 1) => {
    servo(X, t, { dur: 0.38 * k, vol: 0.05 });
    hiss(X, t, { dur: 0.3 * k, vol: 0.05, f0: 1200, f1: 6000, q: 1.5 });
    tone(X, t + 0.2 * k, { f0: 1760, dur: 0.06, vol: 0.12 });
    tone(X, t + 0.27 * k, { f0: 2640, dur: 0.09, vol: 0.12 });
  };
  const needs = (X, t, vol = 0.12) => {
    for (const d of [0, 0.2]) {
      tone(X, t + d, { type: 'triangle', f0: 880, dur: 0.08, vol });
      tone(X, t + d + 0.085, { type: 'triangle', f0: 660, dur: 0.1, vol });
    }
  };
  const thump = (X, t, vol = 0.2) => { tone(X, t, { f0: 150, f1: 70, dur: 0.12, vol, ring: 0 }); hiss(X, t, { dur: 0.05, vol: vol * 0.4, type: 'lowpass', f0: 600, ring: 0 }); };

  const SOUNDS = {
    // Typing a reply: one tiny chirp every few letters, its pitch wandering like data.
    blip: (X, t, f = 1) => chirp(X, t, f),
    key: (X, t, f = 1) => chirp(X, t, 1.15 * f, 0.04),
    tick: (X, t) => tone(X, t, { f0: 3400, dur: 0.018, vol: 0.035, ring: 0.2 }),
    scribble: (X, t) => hiss(X, t, { dur: 0.04, vol: 0.04, f0: 6000, q: 2 }),
    pip: (X, t) => tone(X, t, { f0: 2637, dur: 0.04, vol: 0.09 }),
    ping: (X, t) => tone(X, t, { f0: 3136, f1: 3300, dur: 0.06, vol: 0.07 }),
    focus: (X, t) => { for (let i = 0; i < 3; i++) tone(X, t + i * 0.08, { f0: 3520, dur: 0.02, vol: 0.05 }); },
    // Panels and tools.
    toolstart: (X, t) => { tone(X, t, { f0: 1760, dur: 0.05, vol: 0.1 }); tone(X, t + 0.055, { f0: 2349, dur: 0.06, vol: 0.09 }); },
    expand: (X, t) => engage(X, t),
    done: (X, t) => confirm(X, t),
    error: (X, t) => { tone(X, t, { type: 'triangle', f0: 523, dur: 0.1, vol: 0.13 }); tone(X, t + 0.12, { type: 'triangle', f0: 392, dur: 0.18, vol: 0.13 }); },
    remind: (X, t) => needs(X, t),
    upset: (X, t) => needs(X, t, 0.08),
    listen: (X, t) => { tone(X, t, { f0: 1100, f1: 1650, dur: 0.08, vol: 0.1 }); tone(X, t + 0.09, { f0: 2475, dur: 0.1, vol: 0.09 }); },
    heard: (X, t) => { tone(X, t, { f0: 2475, f1: 1650, dur: 0.07, vol: 0.08 }); },
    shutter: (X, t) => { hiss(X, t, { dur: 0.04, vol: 0.12, type: 'highpass', f0: 4000 }); tone(X, t + 0.02, { f0: 2093, dur: 0.05, vol: 0.08 }); },
    scan: (X, t) => { tone(X, t, { f0: 900, f1: 2600, dur: 0.5, vol: 0.04, attack: 0.03 }); hiss(X, t, { dur: 0.5, vol: 0.02, f0: 2000, f1: 8000, q: 3 }); },
    page: (X, t) => hiss(X, t, { dur: 0.14, vol: 0.06, f0: 5000, f1: 1800, q: 1.2 }),
    crunch: (X, t) => { for (let i = 0; i < 3; i++) tone(X, t + i * 0.05, { f0: 2093 - i * 300, dur: 0.035, vol: 0.06 }); },
    gulp: (X, t) => tone(X, t, { f0: 1200, f1: 2400, dur: 0.07, vol: 0.08 }),
    // Presence: the boot (low hum, servo, rising chirps) and the power-down.
    materialize: (X, t) => {
      tone(X, t, { f0: 55, f1: 110, dur: 0.9, vol: 0.16, attack: 0.3, ring: 0 });
      servo(X, t + 0.1, { dur: 0.6, lo: 120, hi: 360, vol: 0.04 });
      hiss(X, t + 0.05, { dur: 0.7, vol: 0.035, f0: 800, f1: 8000, q: 1.2 });
      [1318.5, 1760, 2349, 3136].forEach((f, i) => tone(X, t + 0.55 + i * 0.07, { f0: f, dur: 0.1, vol: 0.08 }));
    },
    dematerialize: (X, t) => {
      [3136, 2349, 1760].forEach((f, i) => tone(X, t + i * 0.06, { f0: f, dur: 0.07, vol: 0.07 }));
      hiss(X, t + 0.05, { dur: 0.4, vol: 0.04, f0: 6000, f1: 700, q: 1.4 });
      tone(X, t + 0.15, { f0: 180, f1: 50, dur: 0.4, vol: 0.12, ring: 0 });
    },
    crt_on: (X, t) => SOUNDS.materialize(X, t),
    crt_off: (X, t) => SOUNDS.dematerialize(X, t),
    wake: (X, t) => { servo(X, t, { dur: 0.25, lo: 140, hi: 300, vol: 0.03 }); tone(X, t + 0.15, { f0: 2349, dur: 0.07, vol: 0.07 }); },
    yawn: (X, t) => { servo(X, t, { dur: 0.5, lo: 300, hi: 160, vol: 0.025 }); },
    snore: (X, t) => tone(X, t, { f0: 90, f1: 80, dur: 0.6, vol: 0.04, attack: 0.25, ring: 0 }),
    hmm: (X, t) => { for (let i = 0; i < 5; i++) chirp(X, t + i * 0.06, [1, 0.9, 1.1, 0.95, 1.05][i], 0.04); },
    // The orb's moments: a ring flare (wave, hype, motivate), a soft acknowledgement (boop, pop).
    wave: (X, t) => { tone(X, t, { f0: 2093, dur: 0.06, vol: 0.09 }); tone(X, t + 0.07, { f0: 2637, dur: 0.1, vol: 0.09 }); },
    hype: (X, t) => { servo(X, t, { dur: 0.3, lo: 200, hi: 520, vol: 0.04 }); [1760, 2349, 2794].forEach((f, i) => tone(X, t + 0.12 + i * 0.06, { f0: f, dur: 0.07, vol: 0.08 })); },
    motivate: (X, t) => { tone(X, t, { f0: 880, f1: 2640, dur: 0.3, vol: 0.06 }); tone(X, t + 0.3, { f0: 3136, dur: 0.1, vol: 0.07 }); },
    boop: (X, t) => { tone(X, t, { f0: 1760, f1: 2349, dur: 0.06, vol: 0.1 }); },
    pop: (X, t) => { servo(X, t, { dur: 0.18, lo: 400, hi: 180, vol: 0.03 }); tone(X, t + 0.1, { f0: 2637, dur: 0.05, vol: 0.07 }); },
    poof: (X, t) => hiss(X, t, { dur: 0.2, vol: 0.05, f0: 5000, f1: 1200, q: 1.2 }),
    // Body: being picked up, flung, knocked into an edge, landing.
    grab: (X, t) => servo(X, t, { dur: 0.16, lo: 220, hi: 420, vol: 0.035 }),
    whoosh: (X, t) => { hiss(X, t, { dur: 0.24, vol: 0.06, f0: 2400, f1: 600, q: 1.2 }); servo(X, t, { dur: 0.24, lo: 380, hi: 200, vol: 0.02 }); },
    bonk: (X, t) => { thump(X, t, 0.18); tone(X, t + 0.02, { f0: 1975, f1: 1760, dur: 0.25, vol: 0.05, ring: 0.8 }); },
    hop: (X, t) => tone(X, t, { f0: 1320, f1: 1760, dur: 0.04, vol: 0.05 }),
    stomp: (X, t) => thump(X, t, 0.14),
    drop: (X, t) => hiss(X, t, { dur: 0.3, vol: 0.04, f0: 6000, f1: 1500, q: 1.4 }),
    land: (X, t) => thump(X, t, 0.16),
    jump: (X, t) => servo(X, t, { dur: 0.2, lo: 200, hi: 560, vol: 0.035 }),
  };

  const start = () => { if (!live) { const ac = new AudioContext(); live = rig(ac, ac.destination); } live.ac.resume(); unlocked = true; };
  if (window.JARVIS_AUTOSOUND) start();
  addEventListener('pointerdown', start, { capture: true });
  addEventListener('keydown', start, { capture: true });

  R.sfx = {
    names: Object.keys(SOUNDS),
    play(name, arg) {
      const fn = SOUNDS[name];
      if (!fn || !enabled || !unlocked || !live || live.ac.state !== 'running') return;
      const now = live.ac.currentTime;
      if (now - (last[name] ?? -1) < (GAP[name] ?? 0.09)) return;
      last[name] = now;
      fn(live, now + 0.005, arg);
    },
    // Offline render, used to check length and loudness of each sound.
    async render(name, secs = 1.2, arg) {
      const ac = new OfflineAudioContext(1, Math.ceil(44100 * secs), 44100);
      SOUNDS[name](rig(ac, ac.destination), 0.01, arg);
      return (await ac.startRendering()).getChannelData(0);
    },
    get enabled() { return enabled; },
    set enabled(v) { enabled = v; try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch {} },
    bindToggle(btn) {
      const sync = () => btn.setAttribute('aria-pressed', String(enabled));
      btn.addEventListener('click', () => { R.sfx.enabled = !enabled; sync(); if (enabled) R.sfx.play('pip'); });
      sync();
    },
  };
})();

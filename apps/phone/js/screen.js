// The Mac's screen: showing its pictures, filling the phone with it, zooming in, and working the Mac with fingers.
// A finger only does something in full screen, and only when "Let phone taps click" is on at the Mac.
'use strict';
(() => {
  const J = window.Jarvis, { $, zoom } = J;
  const glass = $('glass'), img = $('screen-img'), mark = $('tap-mark');
  let z = zoom.fit(), url = null, taps = false, can = new Set(), full = false;
  const box = () => ({ w: glass.clientWidth, h: glass.clientHeight }), pic = () => ({ w: img.naturalWidth || 16, h: img.naturalHeight || 10 });
  const draw = () => { img.style.transform = full && z.s > 1 ? `translate(${z.x}px, ${z.y}px) scale(${z.s})` : ''; };

  function click(kind, p) {
    const at = zoom.at(z, p, box(), pic());
    if (!at || !img.src) return;
    if (!taps) return J.toast('To click from here, switch on "Let phone taps click" on your Mac, on the Phone page.', 5200);
    if (kind !== 'tap' && !can.has('control')) return;
    J.link.send({ type: 'tap', ...at, ...(kind === 'tap' ? {} : { how: kind === 'hold' ? 'right' : 'double' }) });
    mark.style.translate = `${p.x}px ${p.y}px`;
    mark.classList.remove('go'); void mark.offsetWidth; mark.classList.add('go');
    J.buzz();
  }
  // Two fingers make many small movements: they go to the Mac a few times a second, joined up.
  let far = null;
  function scroll(d) {
    const p = zoom.at(z, d, box(), pic()), by = zoom.part(z, d.dx, d.dy, box(), pic());
    if (!far) { if (!p) return; far = { ...p, dx: 0, dy: 0 }; setTimeout(() => { const f = far; far = null; J.link.send({ type: 'scroll', ...f }); }, 60); }
    Object.assign(far, p ?? {}); far.dx = Math.max(-1, Math.min(1, far.dx + by.dx)); far.dy = Math.max(-1, Math.min(1, far.dy + by.dy));
  }
  const hand = J.gestures({
    on(kind, d) {
      if (kind === 'pinch') { z = zoom.pinch(z, d, d.by, box(), pic()); return draw(); }
      if (kind === 'pan') { z = zoom.pan(z, d.dx, d.dy, box(), pic()); return draw(); }
      if (kind === 'scroll') { if (taps && can.has('control')) scroll(d); return; }
      click(kind, d);
    },
  });
  const at = (e) => { const r = glass.getBoundingClientRect(); return [e.pointerId, e.clientX - r.left, e.clientY - r.top]; };
  glass.addEventListener('pointerdown', (e) => { if (!full) return; e.preventDefault(); glass.setPointerCapture?.(e.pointerId); hand.down(...at(e)); });
  glass.addEventListener('pointermove', (e) => { if (full) hand.move(...at(e)); });
  glass.addEventListener('pointerup', (e) => { if (full) hand.up(...at(e)); });
  glass.addEventListener('pointercancel', () => hand.cancel());
  glass.addEventListener('contextmenu', (e) => e.preventDefault());
  glass.addEventListener('wheel', (e) => { if (!full) return; e.preventDefault(); const r = glass.getBoundingClientRect(); z = zoom.pinch(z, { x: e.clientX - r.left, y: e.clientY - r.top }, Math.exp(-e.deltaY / 240), box(), pic()); draw(); }, { passive: false });
  glass.addEventListener('click', () => { if (!full) J.app.set({ full: true }); });
  new ResizeObserver(() => { if (z.s > 1) z = zoom.pan(z, 0, 0, box(), pic()); draw(); }).observe(glass);

  const keys = $('keys'), keysBtn = $('keys-btn');
  const showKeys = (on) => { keys.hidden = !on; keysBtn.setAttribute('aria-pressed', String(on)); };
  keysBtn.addEventListener('click', () => { showKeys(keys.hidden); if (!keys.hidden) $('keys-text').focus(); });
  // Pressing a key must not take the phone's keyboard away.
  keys.addEventListener('pointerdown', (e) => { if (e.target.closest('[data-key]')) e.preventDefault(); });
  keys.addEventListener('click', (e) => { const k = e.target.closest('[data-key]')?.dataset.key; if (k) { J.link.send({ type: 'key', key: k }); J.buzz(); } });
  keys.addEventListener('submit', (e) => { e.preventDefault(); const i = $('keys-text'); if (i.value) { J.link.send({ type: 'type', text: i.value }); i.value = ''; } });

  J.screen = {
    frame(jpeg) {
      const bin = atob(jpeg), buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      const next = URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' })), old = url;
      url = next; img.onload = () => { if (old) URL.revokeObjectURL(old); };
      img.alt = "Your Mac's screen, live"; img.src = next;
    },
    blank() { img.removeAttribute('src'); img.alt = ''; if (url) URL.revokeObjectURL(url); url = null; },
    /** Whether it fills the phone now. */
    full(on) { if (on === full) return; full = on; z = zoom.fit(); if (!on) showKeys(false); draw(); },
    /** What the Mac allows from here. */
    may(m) { if ('taps' in m) taps = !!m.taps; if (m.can) can = new Set(m.can); keysBtn.hidden = !(taps && can.has('control')); $('taps-note').textContent = taps ? 'In full screen, your finger works the Mac.' : 'To work the Mac with your finger, switch on "Let phone taps click" on the Mac, on the Phone page.'; },
  };
})();

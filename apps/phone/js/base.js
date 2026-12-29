// What every other script of the phone page uses: the shared namespace, finding elements, notes that go away by
// themselves, and what this phone remembers.
'use strict';
(() => {
  const J = (window.Jarvis ??= {});
  J.$ = (id) => document.getElementById(id);
  J.demo = new URLSearchParams(location.search).has('demo');
  J.calm = matchMedia('(prefers-reduced-motion: reduce)');
  /** An element with its class and text. What comes from the Mac only ever goes in as text. */
  J.el = (tag, cls = '', text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  J.icon = (name) => {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use');
    s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', `#i-${name}`); s.append(u);
    return s;
  };
  let timer = 0;
  J.toast = (text, ms = 3800) => {
    const t = J.$('toast');
    // In front of an open sheet too: what is outside it can't be seen or read out.
    (document.querySelector('dialog[open]') ?? document.body).append(t);
    t.textContent = text; t.hidden = false;
    clearTimeout(timer); timer = setTimeout(() => { t.hidden = true; }, ms);
  };
  // The sample page never touches what the real one keeps.
  const kept = new Map();
  J.keep = {
    get: (k) => (J.demo ? kept.get(k) ?? null : localStorage.getItem(`jarvis.${k}`)),
    set: (k, v) => { if (J.demo) kept.set(k, v); else if (v === null) localStorage.removeItem(`jarvis.${k}`); else localStorage.setItem(`jarvis.${k}`, v); },
  };
  // The ring around what a keyboard is on: only once one is used. Browsers also draw it around the first thing in a menu
  // that was opened by touch, where it looks like a choice.
  document.addEventListener('keydown', (e) => { if (e.key === 'Tab' || e.key.startsWith('Arrow')) document.documentElement.dataset.keys = ''; }, true);
  document.addEventListener('pointerdown', () => { delete document.documentElement.dataset.keys; }, true);
  J.buzz = (p = 10) => navigator.vibrate?.(p);
})();

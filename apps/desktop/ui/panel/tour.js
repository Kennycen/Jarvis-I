// The short tour of this window: it lights up one part of Home at a time and says what it is for. It opens by itself the
// first time only (the agent remembers, panelTour); "Show me around" in the header brings it back. Loaded before panel.js.
// stops() and place() only turn state and sizes into answers, so tests can run them without a page.
(() => {
  'use strict';

  // at: what to light up. Keep it to a handful, and each text to two or three short sentences.
  function stops(state) {
    const keys = state.voice?.on && state.voice.keys, mic = !!state.voice;
    return [
      !state.model
        ? { id: 'ask', at: '.cmd-ask', title: 'First, give me an AI', text: 'I need an AI to think with. After this tour, press “Add a free key” here: Gemini is free to start. Or sign in with Claude or ChatGPT on the AI models page.' }
        : { id: 'ask', at: '.cmd-ask', title: 'Ask me anything', text: `Type here and press ${state.os === 'mac' ? 'Return' : 'Enter'}${keys ? `, or hold ${keys} in any app and talk` : ''}. This window closes, so I can see what you were looking at and help with it.` },
      { id: 'talk', at: '#cmd-talk', title: 'Two ways to talk', text: `Classic: ${mic ? 'you ask, I answer, and it works with any AI' : 'you type, I answer'}. Live call: we talk freely, like on the phone. A call needs a Gemini or OpenAI key.` },
      { id: 'who', at: '#cmd-who', title: 'Who does what', text: 'Your main AI thinks and does the tasks. In a Live call, the Live call AI talks with you and hands longer tasks to your main AI. The voice only reads out. One company can do it all, or they can share.' },
      { id: 'mode', at: '.cmd-three .cmd-row:first-child', title: 'You decide how much I do', text: 'In Guide I only show you where to click. In Background I work in your apps for you. In Drive I use your pointer. I always ask before I send, delete or pay.' },
      { id: 'pages', at: '.side', title: 'Everything else is in this list', text: 'Start with “What I can do”: it has words to try for each thing. The pages below it are settings. You can leave them as they are.' },
      { id: 'stop', at: '.cmd-now', title: 'Stop me at any time', text: 'While I work, this line says what I’m doing and has a Stop button. Pressing Esc twice stops me too, in any app. To see this again, press “Show me around”.' },
    ];
  }

  // By itself only the first time, on Home, and never over work, a call or another message.
  const mayOpen = (state, page) => !!state?.tour && page === 'home' && !state.busy && !state.listening && !state.planWelcome && !state.intro;

  // Where the card goes: under the lit part, else above it, else beside it. With no room anywhere it sits at the bottom
  // of the window. t: the lit part's box; card and view: { w, h }.
  function place(t, card, view, gap = 14, edge = 12) {
    const keep = (v, size, room) => Math.round(Math.max(edge, Math.min(v, room - size - edge)));
    const x = keep(t.left, card.w, view.w), y = keep(t.top, card.h, view.h);
    if (t.bottom + gap + card.h <= view.h - edge) return { x, y: Math.round(t.bottom + gap) };
    if (t.top - gap - card.h >= edge) return { x, y: Math.round(t.top - gap - card.h) };
    if (t.right + gap + card.w <= view.w - edge) return { x: Math.round(t.right + gap), y };
    if (t.left - gap - card.w >= edge) return { x: Math.round(t.left - gap - card.w), y };
    return { x: keep((view.w - card.w) / 2, card.w, view.w), y: keep(view.h, card.h, view.h) };
  }

  // root: the <dialog> in index.html. find(selector): the part to light up, or null when it isn't shown. view(): the
  // window's size. done(): it was finished or skipped.
  function create({ root, find, view, done }) {
    const $ = (id) => root.querySelector(`#${id}`);
    let list = [], i = 0, open = false;

    function draw() {
      const s = list[i], last = i === list.length - 1;
      if ($('tour-h').textContent !== s.title) { $('tour-h').textContent = s.title; $('tour-p').textContent = s.text; }
      $('tour-n').textContent = `${i + 1} of ${list.length}`;
      $('tour-back').hidden = i === 0; $('tour-skip').hidden = last;
      $('tour-next').textContent = last ? 'Done' : 'Next';
      find(s.at)?.scrollIntoView({ block: 'nearest' });
      move();
    }
    // Also after the window changed size, or Home was drawn again.
    function move() {
      const part = open && find(list[i].at);
      if (!part) return;
      const r = part.getBoundingClientRect(), v = view(), pad = 5, hole = $('tour-hole'), card = $('tour-card');
      const t = { left: Math.max(3, r.left - pad), top: Math.max(3, r.top - pad), right: Math.min(v.w - 3, r.right + pad), bottom: Math.min(v.h - 3, r.bottom + pad) };
      Object.assign(hole.style, { left: `${t.left}px`, top: `${t.top}px`, width: `${t.right - t.left}px`, height: `${t.bottom - t.top}px` });
      const p = place(t, { w: card.offsetWidth || 0, h: card.offsetHeight || 0 }, v);
      Object.assign(card.style, { left: `${p.x}px`, top: `${p.y}px` });
    }
    function go(step) { i = Math.max(0, Math.min(list.length - 1, i + step)); draw(); }
    function stop() { if (!open) return; open = false; root.close(); }
    function end() { stop(); done(); }

    $('tour-next').addEventListener('click', () => (i === list.length - 1 ? end() : go(1)));
    $('tour-back').addEventListener('click', () => { go(-1); if (i === 0) $('tour-next').focus(); });
    $('tour-skip').addEventListener('click', end);
    root.addEventListener('cancel', (e) => { e.preventDefault(); end(); });
    // Esc leaves the tour, not the window. The arrows step through it.
    root.addEventListener('keydown', (e) => {
      if (!['Escape', 'ArrowRight', 'ArrowLeft'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') end(); else go((e.key === 'ArrowRight') === (root.ownerDocument.documentElement.dir !== 'rtl') ? 1 : -1);
    });

    return {
      get open() { return open; },
      start(state) {
        if (open) return;
        list = stops(state).filter((s) => find(s.at)); i = 0;
        if (!list.length) return;
        open = true; root.showModal(); draw(); $('tour-next').focus();
      },
      move, stop,
    };
  }

  window.JarvisTour = { stops, place, mayOpen, create };
})();

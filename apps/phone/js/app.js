// The phone page as a whole: what is going on, and drawing it. Jarvis.view (view.js) works out what shows from the state
// here; what the Mac says comes in through message().
'use strict';
(() => {
  const J = window.Jarvis, { $, el, keep } = J;
  const app = $('app'), text = $('say-text'), orbBtn = $('orb'), orb = J.orb.make(orbBtn.firstElementChild);
  const S = { link: 'connecting', busy: false, step: '', inApp: false, screenPick: null, full: false, hands: false, recording: false, speaking: false, typed: false, along: false, focused: false, empty: true, old: null, name: '', address: 'sir', mode: null, handsLine: '' };
  let can = new Set(), watching = '', settled = 0, since = 0, taps = false;
  const MODES = [['guide', 'Guide', 'Shows you where to click. Never clicks or types itself.'], ['dry-run', 'Dry run', 'Marks where it would click and type, and does nothing.'], ['background', 'Background', 'Works in your apps without moving your pointer.'], ['drive', 'Drive', 'Uses your real pointer. Move the mouse or type to pause it.']];
  const TROUBLE = {
    connecting: ['Connecting to your Mac', '', ''],
    lost: ["Your Mac doesn't answer", 'Check that it is awake, and that this phone is on the same Wi-Fi.', 'Try again'],
    off: ['Jarvis is off', 'Your Mac is on, but Jarvis is closed.', 'Start Jarvis'],
    starting: ['Starting Jarvis', 'This takes a few seconds.', ''],
    stopping: ['Turning Jarvis off', '', ''],
  };
  const IDEAS = ['Check my email', "What's on my screen?", "What's next today?"];
  const hour = () => { const h = new Date().getHours(); return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

  function render() {
    const v = J.view(S), bad = TROUBLE[S.link];
    app.dataset.place = v.place;
    app.toggleAttribute('data-full', v.place === 'full'); app.toggleAttribute('data-hands', v.place === 'talk');
    // The top.
    const dot = app.querySelector('.dot'); dot.className = `dot ${S.link === 'on' ? 'on' : ['connecting', 'starting', 'stopping'].includes(S.link) ? '' : 'bad'}`;
    const mode = MODES.find(([id]) => id === S.mode);
    $('mode-name').textContent = S.link === 'on' ? (can.has('mode') && mode ? mode[1] : S.name ? `Linked as ${S.name}` : 'Linked') : S.link === 'connecting' ? 'Connecting' : v.closed ? bad[0] : 'No link';
    $('mode-btn').disabled = !(S.link === 'on' && can.has('mode'));
    $('past-btn').hidden = !can.has('chats'); $('past-btn').disabled = S.link !== 'on';
    $('view-btn').setAttribute('aria-pressed', String(v.screen)); $('view-btn').disabled = S.link !== 'on';
    // The Mac's screen.
    const showing = v.screen || v.place === 'full';
    $('screen').hidden = !showing;
    J.screen.full(v.place === 'full');
    look(showing ? (v.place === 'full' ? 'big' : 'small') : '');
    $('full-line').textContent = v.line; $('full-stop').hidden = !v.stop;
    // A new chat, or what is wrong.
    $('hello').hidden = !S.empty;
    $('hello-title').textContent = bad ? bad[0] : `${hour()}, ${S.address}.`;
    $('hello-note').textContent = bad ? bad[1] : can.has('hands') ? 'Hold the orb to talk, or tap it to talk hands-free.' : 'Hold the orb to talk.';
    $('hello-act').hidden = !bad?.[2]; $('hello-act').textContent = bad?.[2] ?? '';
    $('ideas').hidden = !!bad;
    // The line over the message bar: what Jarvis does with a way to stop it, or what is wrong with a way out.
    const trouble = bad && !S.empty, reading = !bad && S.old && !v.line;
    $('work').hidden = v.place === 'talk' || !(v.line || trouble || reading);
    $('work-line').textContent = trouble ? bad[0] : reading ? `From ${S.old.day}` : v.line;
    $('work-note').textContent = trouble ? bad[1] : reading ? 'Write here to carry on with it.' : '';
    $('stop').hidden = !v.stop;
    $('work-act').hidden = !((trouble && bad[2]) || reading); $('work-act').textContent = reading ? 'Back to now' : bad?.[2] ?? '';
    text.disabled = v.closed;
    text.placeholder = S.link === 'off' ? 'Start Jarvis to write' : v.closed ? bad[0] : 'Message Jarvis';
    $('send').hidden = !v.send; $('add-btn').hidden = !can.has('files');
    // Hands-free.
    $('hands').hidden = v.place !== 'talk'; $('hands-stop').hidden = !v.stop;
    $('hands-line').textContent = v.line && v.orb !== 'listen' ? v.line : S.handsLine || 'Just talk. I answer when you stop.';
    orb.set(S.hands && v.orb === 'rest' ? 'listen' : v.orb);
    orbBtn.setAttribute('aria-label', S.link !== 'on' ? 'Jarvis is not connected' : S.hands ? 'End hands-free' : can.has('hands') ? 'Hold to talk, tap for hands-free' : 'Hold to talk');
    $('power').hidden = !can.has('power') || S.link !== 'on';
    J.app.place();
  }

  /** Asks the Mac for its screen: '' (not now), small, or big, which is sharper. */
  function look(how) {
    if (how === watching) return;
    watching = how; askView(!!how);
    if (!how) J.screen.blank();
  }
  function askView(on) { J.link.send({ type: 'view', on, big: watching === 'big', ...(J.screen.video() ? { video: true } : {}) }); }

  // ---------- what the Mac says ----------
  function about(m) {
    if (m.state?.can) can = new Set(m.state.can);
    if (m.state?.address) S.address = m.state.address;
    if (m.state?.mode) S.mode = m.state.mode;
    if ('taps' in m) taps = !!m.taps;
    J.screen.may({ taps, can: [...can] });
    drawModes(); drawVoice(m.state?.speaks);
  }
  function message(m) {
    const aside = !!S.old && !m.old; // an old chat is being read: what is said now belongs to another one
    switch (m.kind) {
      case 'history': case 'chat':
        J.chat.clear();
        for (const it of m.items ?? []) J.chat.on({ ...it, old: true });
        J.past.reading(m.kind === 'chat' ? m : null);
        if (m.kind === 'history') { S.name = m.name || ''; about(m); watching = ''; S.busy = !!m.state?.busy; J.link.send({ type: 'voice', on: keep.get('voice') ?? 'phone' }); }
        render();
        if (m.kind === 'chat') J.past.shown(m);
        return;
      case 'state': about(m); return render();
      case 'chats': return J.past.list(m);
      case 'you': case 'say': if (!aside) J.chat.on(m); return;
      case 'agent': {
        clearTimeout(settled);
        const t = aside ? m.final && (m.text || m.error) : J.chat.on(m);
        if (m.old) return;
        if (m.state === 'start') since = Date.now();
        if (m.state === 'start') set({ busy: true, step: '', speaking: false });
        if (m.tool) set({ busy: true, step: m.tool.replace(/^./, (c) => c.toUpperCase()), inApp: S.inApp || !!m.app || /^working in/i.test(m.tool) });
        if (m.delta && (S.step !== 'Answering' || !S.busy)) set({ busy: true, step: 'Answering' });
        if (m.final) {
          // The screen stays a moment, so the last thing it did can be seen.
          settled = setTimeout(() => set({ inApp: false }), 2600);
          if (S.busy && Date.now() - since > 8000 && (keep.get('voice') ?? 'phone') !== 'phone') J.voice.tone([880, 660]);
          set({ busy: false, step: '' }); J.voice.answer(t);
        }
        return;
      }
      case 'speech': return J.voice.on(m);
      case 'speaking': return set({ speaking: !!m.on });
      case 'listening': return set({ handsLine: m.words ?? '' });
      case 'live': if (m.state === 'closed') set({ busy: false }); return;
      case 'ask': return J.sheets.ask(m);
      case 'ask_done': return J.sheets.asked(m.id);
      case 'card': if (!aside) J.chat.picture(m.jpeg); return;
      case 'frame': if (watching) J.screen.frame(m.jpeg); return;
      case 'video': if (watching) J.screen.config(m); return;
      case 'film': if (watching) J.screen.film(m.data); return;
      case 'heard':
        if (m.busy) set({ busy: true, step: 'Working out what you said' });
        else { set({ busy: false, step: '' }); if (S.hands) set({ handsLine: m.text || '' }); else if (m.text === '') J.toast("I didn't catch that. Try again, or type it."); }
        return;
      case 'notice':
        J.toast(m.text);
        if (m.view === false) set({ screenPick: 'closed', full: false });
        if (m.unpaired) J.link.unlink('This phone was unlinked on your Mac.');
        return;
      default:
    }
  }
  function linkState(link) {
    if (link !== 'on') Object.assign(S, { full: false, hands: false, speaking: false, busy: false, inApp: false, step: '' });
    if (link !== 'on') { watching = ''; J.screen.blank(); J.talk.hands(false); J.voice.quiet(); }
    set({ link });
  }

  // ---------- what the user does ----------
  function set(patch) { let changed = false; for (const k of Object.keys(patch)) if (S[k] !== patch[k]) { S[k] = patch[k]; changed = true; } if (changed) render(); }
  async function ask(words) {
    const id = J.past.into(), attach = await J.attach.take();
    if (attach === null) { text.value = words; grow(); return set({ typed: !!words }); } // it didn't reach the Mac: the words stay
    J.link.send({ type: 'ask', text: words, ...(id ? { chat: id } : {}), ...(attach ? { attach } : {}) });
    set({ screenPick: null });
  }
  const grow = () => { text.style.height = 'auto'; text.style.height = `${Math.min(136, Math.max(44, text.scrollHeight))}px`; };
  text.addEventListener('input', () => { grow(); set({ typed: !!text.value.trim() }); });
  text.addEventListener('focus', () => set({ focused: true }));
  // A moment later: touching a button takes the focus first, and the button must not move away from under the finger.
  text.addEventListener('blur', () => setTimeout(() => set({ focused: document.activeElement === text }), 200));
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('say').requestSubmit(); } });
  $('say').addEventListener('submit', (e) => {
    e.preventDefault();
    const words = text.value.trim() || J.attach.words();
    if (!words || !J.view(S).send) return;
    text.value = ''; grow(); set({ typed: false }); ask(words);
  });
  for (const i of IDEAS) { const b = el('button', '', i); b.type = 'button'; b.addEventListener('click', () => ask(i)); $('ideas').append(b); }
  const halt = () => { hush(); J.link.send({ type: 'quick', name: 'stop_talking' }); };
  $('stop').addEventListener('click', halt); $('full-stop').addEventListener('click', halt); $('hands-stop').addEventListener('click', halt);
  const act = () => { if (S.link === 'off') J.link.send({ type: 'power', on: true }); else if (S.link === 'lost') J.link.retry(); else if (S.old) J.past.back(); };
  $('hello-act').addEventListener('click', act); $('work-act').addEventListener('click', act);
  $('view-btn').addEventListener('click', () => set({ screenPick: J.view(S).screen ? 'closed' : 'open' }));
  $('screen-close').addEventListener('click', () => { set({ screenPick: 'closed' }); $('view-btn').focus(); });
  $('full-btn').addEventListener('click', () => { set({ full: true }); $('full-close').focus(); });
  // Back in the chat the screen stays above it: that is what they were looking at.
  $('full-close').addEventListener('click', () => { set({ full: false, screenPick: 'open' }); $('full-btn').focus(); });
  $('hands-end').addEventListener('click', () => hands(false));
  async function hands(on) {
    set({ hands: on, handsLine: '' });
    if (!on) orbBtn.focus({ preventScroll: true });
    if (J.demo) return J.link.send({ type: 'hands', on });
    if (!(await J.talk.hands(on)) && on) set({ hands: false });
  }
  function hush() { J.voice.quiet(); }

  $('more-btn').addEventListener('click', () => J.sheets.open('more-sheet'));
  $('add-btn').addEventListener('click', () => J.sheets.open('add-sheet'));
  $('mode-btn').addEventListener('click', () => J.sheets.open('mode-sheet'));
  document.querySelector('.tray').addEventListener('click', (e) => { const q = e.target.closest('[data-q]')?.dataset.q; if (q) { J.link.send({ type: 'quick', name: q }); J.buzz(); } });
  $('add-sheet').addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    J.sheets.close('add-sheet'); J.attach.pick(f, 'photo' in e.target.dataset); e.target.value = ''; text.focus();
  });
  $('power').addEventListener('click', async () => { if (await J.sheets.sure('Turn Jarvis off? You can start it again from here.', 'Turn off', 'Keep on')) J.link.send({ type: 'power', on: false }); });
  $('unlink').addEventListener('click', async () => { if (await J.sheets.sure('Unlink this phone? To use it again you need a new code from your Mac.', 'Unlink', 'Keep linked')) J.link.unlink('This phone is unlinked. It stays on the list on your Mac until you remove it there.'); });
  function drawModes() {
    $('modes').replaceChildren(...MODES.map(([id, name, what]) => {
      const b = el('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(id === S.mode)); b.tabIndex = id === (S.mode ?? 'guide') ? 0 : -1; b.append(el('b', '', name), el('small', '', what));
      b.addEventListener('click', () => { J.sheets.close('mode-sheet'); if (id !== S.mode) J.link.send({ type: 'mode', mode: id }); });
      return b;
    }));
  }
  $('modes').addEventListener('keydown', (e) => {
    const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key], all = [...$('modes').children], at = all.indexOf(document.activeElement);
    if (by && at >= 0) { e.preventDefault(); all[(at + by + all.length) % all.length].focus(); }
  });
  function drawVoice(speaks) {
    const now = speaks ?? keep.get('voice') ?? 'phone';
    for (const r of document.querySelectorAll('[name="voice"]')) r.checked = r.value === now;
  }
  $('voice-pick').addEventListener('change', (e) => {
    keep.set('voice', e.target.value); J.link.send({ type: 'voice', on: e.target.value });
    if (e.target.value !== 'phone') J.voice.quiet();
  });

  // ---------- room: the phone's keyboard, turning, and where the orb goes ----------
  const vv = window.visualViewport;
  const room = () => { app.style.setProperty('--vh', `${Math.round(vv?.height ?? innerHeight)}px`); app.style.top = `${Math.round(vv?.offsetTop ?? 0)}px`; J.app.place(false); };
  vv?.addEventListener('resize', room); vv?.addEventListener('scroll', room); addEventListener('resize', room);

  J.app = {
    set, ask, message, hush,
    place: (glide = true) => { if (!app.hidden) J.orb.travel(orbBtn, orb, app.dataset.place, glide); },
    loud: (v) => { orb.level = v; },
    canTalk: () => S.link === 'on',
    /** The screen again from the start: the video broke. */
    lookAgain: () => { if (S.link === 'on' && watching) { askView(false); askView(true); } },
    /** Hands-free listens only when it is the user's turn: not over Jarvis's own voice, and a question is answered by touch. */
    mayHear: () => S.link === 'on' && !S.busy && !S.speaking && !J.sheets.asking,
    endHands: (why) => { if (S.hands) hands(false); if (why) J.toast(why); },
    /** A tap on the orb: hands-free on or off. */
    tapped: () => (can.has('hands') ? hands(!S.hands) : J.toast('Hold the orb while you talk, then let go.')),
  };
  new ResizeObserver(() => J.app.place(false)).observe(app);
  document.addEventListener('visibilitychange', () => { if (document.hidden) J.app.endHands(); if (S.link === 'on' && watching) askView(!document.hidden); });
  document.fonts?.ready.then(() => J.app.place(false));

  // ---------- linking, and off we go ----------
  const pairOrb = J.orb.make($('pair-orb').firstElementChild);
  function first(note = '') {
    app.hidden = true; $('pair').hidden = false; pairOrb.fit(132);
    const code = new URLSearchParams(location.search).get('code'), ua = navigator.userAgent;
    if (code) $('pair-code').value = code;
    if (!$('pair-name').value) $('pair-name').value = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android phone' : 'Phone';
    $('pair-err').textContent = note;
  }
  function go() { $('pair').hidden = true; app.hidden = false; room(); render(); J.link.start({ on: message, state: linkState, unlinked: first }); }
  $('pair-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('pair-go').disabled = true;
    const wrong = await J.link.pair($('pair-code').value, $('pair-name').value.trim());
    $('pair-go').disabled = false; $('pair-err').textContent = wrong;
    if (!wrong) { history.replaceState(null, '', J.demo ? '?demo' : '/'); go(); }
  });
  drawModes(); drawVoice(); J.screen.may({ taps: false, can: [] });
  if (J.link.linked() && !new URLSearchParams(location.search).get('code')) go(); else first();
})();

// The panel that opens from the menu bar or tray icon: one window of any size, a list of pages beside the open one.
// Home is the command centre (command.js), What I can do is the list of abilities (features.js), Recent is what I did;
// the rest are settings. A page with no title of its own gets one from TITLES.
// The sidecar owns every value: it sends the whole state when the panel opens and after each change, and the
// panel sends back the same actions the menu used ({type:'menu', id}). Opened in a plain browser it shows a
// labelled preview with sample data instead.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const TAURI = window.__TAURI__?.core?.invoke;
  const invoke = TAURI ?? preview();
  const send = (msg) => invoke('sidecar_send', { msg }).catch(() => {});
  // back: the keyboard returns to the app they were in (not when something else of mine opens next).
  const hide = (back = false) => invoke('panel_hide', { back }).catch(() => {});
  // An action from the menu's list. away: it happens on the desktop, so the panel steps aside first.
  const act = (id, away = false) => { if (away) hide(); send({ type: 'menu', id, via: 'panel' }); };

  let state = null, tab = 'home', deferred = false;
  // What's open in the panel itself: a key field (provider id, 'fish' or 'gemini'), the row action waiting for its
  // Confirm, each long list's page (pg) and how many rows fit on one (per, measured), Memory's tab and its search.
  const ui = { key: null, kind: {}, arm: null, add: { label: '', url: '', key: '', images: false }, addSent: null, note: { app: '', text: '' }, noteSent: null, pg: {}, per: {}, base: {}, rec: null, mtab: 'facts', tabs: {}, q: '', fq: '', bindShown: new Set(), more: {}, aloud: false }; // more: the "More …" parts that are open; aloud: they want answers read aloud, and no voice can yet
  let armTimer = 0;
  const disarm = () => { clearTimeout(armTimer); if (ui.arm) { ui.arm = null; return true; } return false; };

  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'on') for (const [ev, f] of Object.entries(v)) n.addEventListener(ev, f);
      else if (k.startsWith('aria-') || k === 'role' || k === 'list' || k.startsWith('data-')) n.setAttribute(k, String(v));
      else n[k] = v;
    }
    n.append(...kids.flat().filter((c) => c != null && c !== false));
    return n;
  };
  const btn = (label, onclick, { kind = 'ghost', k, disabled, wide, aria, title } = {}) =>
    el('button', { className: `px btn ${kind}${wide ? ' wide' : ''}`, type: 'button', textContent: label, disabled, title, 'data-k': k, 'aria-label': aria, on: { click: onclick } });
  const link = (label, onclick, { k, danger, aria, disabled } = {}) =>
    el('button', { className: `link${danger ? ' danger' : ''}`, type: 'button', textContent: label, 'data-k': k, 'aria-label': aria, disabled, on: { click: onclick } });
  // A row's action, played out: the row steps out, then the action goes. Re-rendering brings the list in line.
  // A block opening in place grows into its room and fades in; closing, the reverse. Marked with data-anim (its id).
  const shown = (n) => !n.hidden && n.getClientRects().length > 0;
  function grow(n, open) {
    if (REDUCED.matches || !shown(n)) return Promise.resolve();
    const h = n.offsetHeight, gap = parseFloat(getComputedStyle(n.parentElement).rowGap) || 0;
    n.classList.remove('appear', 'vanish'); void n.offsetWidth; n.classList.add(open ? 'appear' : 'vanish');
    const shut = { height: '0px', marginTop: `${-gap}px` }, full = { height: `${h}px`, marginTop: '0px' };
    n.style.overflow = 'hidden';
    return n.animate(open ? [shut, full] : [full, shut], { duration: open ? 200 : 160, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: open ? 'none' : 'forwards' })
      .finished.catch(() => {}).then(() => { n.style.overflow = ''; if (open) n.classList.remove('appear'); });
  }
  // Closes the open block `id` (animated), then runs then().
  const shutBlock = (id, then) => { const n = document.querySelector(`.pane [data-anim="${CSS.escape(id)}"]`); return n && shown(n) ? grow(n, false).then(then) : then(); };
  // The key field under a row: opens (closing another first), or closes if it's the one open.
  function toggleKey(id) {
    const prev = ui.key;
    if (prev === id) return closeKey();
    const open = () => { ui.key = id; render(`key-${id}`); };
    return prev ? shutBlock(`key-${prev}`, open) : open();
  }
  function closeKey() {
    const id = ui.key;
    if (!id) return;
    shutBlock(`key-${id}`, () => { if (ui.key === id) { ui.key = null; render(`addkey:${id}`); } });
  }
  // A row being removed dissolves out, then leaves the list at once (the rows below step up as it goes, so no empty
  // gap waits for the sidecar). Until the new state drops it, every redraw keeps it out, so it never blinks back; if
  // the removal didn't happen after a few seconds, it returns.
  const gone = new Map(); // the row's action key → when to give up on it
  const rowOf = (k) => document.querySelector(`.pane [data-k="${CSS.escape(k)}"]`)?.closest('li');
  const keepGone = () => { for (const [k, until] of gone) { if (Date.now() > until) gone.delete(k); else rowOf(k)?.classList.add('gone'); } };
  const leave = (from, id) => {
    const k = from.dataset.k, row = from.closest('li');
    if (k) gone.set(k, Date.now() + 4000);
    row?.classList.add('leaving');
    setTimeout(() => { row?.classList.add('gone'); act(id); }, REDUCED.matches ? 0 : 190);
    setTimeout(() => { if (k && gone.delete(k) && rowOf(k)) render(); }, 4100);
  };
  // Asks first in the same spot: the first press turns it into Confirm (for 4 s), the second does it.
  const armed = (label, yes, k, id, aria) => {
    const on = ui.arm === k;
    const b = el('button', { className: 'link danger arm', type: 'button', 'data-k': k, 'aria-pressed': String(on), 'aria-label': on ? `Confirm: ${aria}` : aria },
      el('span', { className: 'no', textContent: label, 'aria-hidden': 'true' }), el('span', { className: 'yes', textContent: yes, 'aria-hidden': 'true' }));
    b.addEventListener('click', () => {
      if (ui.arm === k) { disarm(); b.setAttribute('aria-pressed', 'false'); return leave(b, id); }
      clearTimeout(armTimer); ui.arm = k; render(k);
      armTimer = setTimeout(() => { if (ui.arm === k) { ui.arm = null; render(); } }, 4000);
    });
    return b;
  };
  // A row's tick (done) or X (forget, drop) asks first, like Quit: pressed, it turns into Confirm in place while the
  // row's other button steps aside; pressed again it goes, left alone for 4 s it goes back.
  const PIX = { tick: 'M2 7.5l3.2 3.2L12 4', x: 'M3 3l8 8M11 3l-8 8' };
  const pix = (name) => `<svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${PIX[name]}"/></svg>`;
  // Asking, it has no tooltip: the word on it says what it does.
  const armIcon = (b, on) => { b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? `Confirm: ${b.dataset.aria}` : b.dataset.aria); if (on) b.removeAttribute('data-tip'); else b.dataset.tip = b.dataset.name; };
  const calmIcons = () => { for (const o of document.querySelectorAll('.pane .ibtn[aria-pressed="true"]')) armIcon(o, false); };
  function iconArmed(icon, tip, k, id, aria) {
    const no = el('span', { className: 'no', 'aria-hidden': 'true' });
    no.innerHTML = pix(icon);
    const b = el('button', { className: `link ibtn${icon === 'x' ? ' danger' : ''}`, type: 'button', 'data-k': k, 'data-name': tip, 'data-aria': aria },
      no, el('span', { className: 'yes', textContent: 'Confirm', 'aria-hidden': 'true' }));
    armIcon(b, ui.arm === k);
    b.addEventListener('click', () => {
      if (ui.arm === k) { disarm(); return leave(b, id); }
      const text = document.querySelector('.pane .arm[aria-pressed="true"]');
      disarm(); calmIcons(); if (text) render(k);
      const me = document.querySelector(`.pane [data-k="${CSS.escape(k)}"]`) ?? b;
      ui.arm = k; armIcon(me, true); hideTip();
      armTimer = setTimeout(() => { if (ui.arm !== k) return; ui.arm = null; const n = document.querySelector(`.pane [data-k="${CSS.escape(k)}"]`); if (n) armIcon(n, false); }, 4000);
    });
    return b;
  }
  // No title: the section is alone in its tab, which names it.
  const group = (title, desc, n, ...kids) => el('div', { className: 'group' },
    el('div', { className: 'ghead' }, title ? el('h2', {}, title, n != null ? el('span', { className: 'n', textContent: String(n) }) : null) : null, desc ? el('p', { textContent: desc }) : null),
    ...kids);
  // A page's tabs (Memory, Model, Appearance, Listening): one part of the page at a time. tabs: [id, label]; pick(id) switches.
  const tabRow = (label, panel, tabs, on, pick) => el('div', { className: 'tabs', role: 'tablist', 'aria-label': label }, tabs.map(([id, text]) => el('button', {
    className: 'tab', type: 'button', role: 'tab', id: `tab-${id}`, 'aria-selected': String(on === id), 'aria-controls': panel, tabIndex: on === id ? 0 : -1, 'data-k': `tab-${id}`,
    on: { click: () => { if (on !== id) { pick(id); disarm(); render(`tab-${id}`); } } },
  }, text)));
  // The tab picked on a page: the one kept from before when it's still offered, else the first.
  const pageTab = (page, tabs, first = tabs[0][0]) => (tabs.some(([id]) => id === ui.tabs[page]) ? ui.tabs[page] : first);
  const tabPanel = (id, on, ...kids) => el('div', { className: 'tabpanel', role: 'tabpanel', id, 'aria-labelledby': `tab-${on}` }, ...kids);
  const toggle = (label, hint, on, onflip, k) => el('div', { className: 'setting' },
    el('span', { id: `lbl-${k}` }, label, hint ? el('small', { textContent: hint, className: hint.length > 52 ? 'wrap' : '' }) : null), // a long hint wraps instead of running off the row
    el('button', { className: 'px switch', type: 'button', role: 'switch', 'aria-checked': String(!!on), 'aria-labelledby': `lbl-${k}`, 'data-k': k, on: { click: onflip } }));
  // tips: { value: text } shown in a tooltip on hover or keyboard focus, and read out as the option's description.
  const picks = (label, list, value, pick, k, tips = null) => el('div', { className: 'picks', role: 'radiogroup', 'aria-label': label },
    list.map(([v, text]) => el('button', {
      className: 'px chord', type: 'button', role: 'radio', 'aria-checked': String(v === value), tabIndex: v === value ? 0 : -1, 'data-k': `${k}:${v}`,
      'data-tip': tips?.[v] ?? null, 'aria-describedby': tips?.[v] ? `tip-${k}-${v}` : null,
      on: { click: () => v !== value && pick(v) },
    }, el('span', { className: 'px cap', textContent: text }), tips?.[v] ? el('span', { className: 'sr-only', id: `tip-${k}-${v}`, textContent: tips[v] }) : null)));

  // Choices that need a word of explanation: a card each, with what it means in sight. list: { id, name, tag, text, more }.
  const cards = (label, list, value, pick, k) => el('div', { className: 'ways', role: 'radiogroup', 'aria-label': label }, list.map((c) => el('button', {
    className: 'px way', type: 'button', role: 'radio', 'aria-checked': String(c.id === value), tabIndex: c.id === value ? 0 : -1, 'data-k': `${k}:${c.id}`, on: { click: () => c.id !== value && pick(c.id) },
  }, el('b', {}, c.name, c.tag ? el('i', { textContent: ` ${c.tag}` }) : null), c.text ? el('span', { textContent: c.text }) : null, c.more ? el('small', { textContent: c.more }) : null)));
  // The part of a page few people need: closed until asked for.
  const opens = (id, label, ...kids) => {
    const k = `more-${id}`, open = !!ui.more[id];
    const flip = () => { if (!open) { ui.more[id] = true; return render(k); } ui.more[id] = false; shutBlock(k, () => render(k)); };
    return el('div', { className: 'opens' }, el('button', { className: 'link', type: 'button', 'data-k': k, 'aria-expanded': String(open), textContent: label, on: { click: flip } }),
      open ? el('div', { className: 'reveal', 'data-anim': k }, ...kids) : null);
  };

  // ---- tooltip: one box, by whatever has a data-tip under the pointer or keyboard focus ----
  // It can be hovered (it sits right against its control), Esc closes it, and it never covers its control.
  let tipFor = null, tipTimer = 0;
  const tipBox = () => $('tip');
  function showTip(target, own = null) {
    clearTimeout(tipTimer);
    const t = tipBox(), text = own ?? target.dataset.tip;
    if (!text) return;
    if (tipFor !== target) { t.textContent = text; t.classList.remove('in'); void t.offsetWidth; t.classList.add('in'); }
    tipFor = target; t.hidden = false;
    const r = target.getBoundingClientRect(), gut = 12;
    // Fit the text, up to 300px (or the window): a one-word tip gets a small card.
    t.style.maxWidth = `${Math.min(300, innerWidth - gut * 2)}px`;
    const w = t.offsetWidth, h = t.offsetHeight, below = r.bottom + 6 + h <= innerHeight - 8;
    // Beside a page's icon (a narrow window), so it doesn't cover the next one.
    const beside = !!target.closest('.side');
    const x = Math.round(beside ? r.right + 10 : Math.min(Math.max(r.left, gut), innerWidth - gut - w)), y = Math.round(beside ? r.top + (r.height - h) / 2 : below ? r.bottom + 6 : r.top - 6 - h);
    t.style.left = `${x}px`; t.style.top = `${y}px`;
    // The frame can be what "fixed" is measured from (its open/close effects): correct by where it actually landed.
    const at = t.getBoundingClientRect();
    t.style.left = `${x + (x - Math.round(at.left))}px`; t.style.top = `${y + (y - Math.round(at.top))}px`;
  }
  function hideTip(soon = false) {
    clearTimeout(tipTimer);
    if (soon) { tipTimer = setTimeout(() => hideTip(), 120); return; }
    tipFor = null; const t = tipBox(); if (t) t.hidden = true;
  }
  // A description cut to one line ("…") shows in full: on hover, and when its row's control has keyboard focus.
  const clipped = (n) => (n && n.scrollWidth > n.clientWidth ? n.textContent : null);
  document.addEventListener('pointerover', (e) => {
    const d = e.target.closest?.('.setting > span small, .ghead p');
    if (d) { const full = clipped(d); if (full) d.dataset.tip = full; else delete d.dataset.tip; }
  }, true);
  document.addEventListener('pointerover', (e) => { const x = e.target.closest?.('[data-tip]'); if (x) showTip(x); else if (e.target.closest?.('#tip')) clearTimeout(tipTimer); });
  document.addEventListener('pointerout', (e) => { if (e.target.closest?.('[data-tip], #tip') && !e.relatedTarget?.closest?.('[data-tip], #tip')) hideTip(true); });
  document.addEventListener('focusin', (e) => {
    const x = e.target.closest?.('[data-tip]');
    if (x && x.matches(':focus-visible')) return showTip(x);
    const full = !x && e.target.matches?.(':focus-visible') ? clipped(e.target.closest?.('.setting')?.querySelector(':scope > span small')) : null;
    if (full) showTip(e.target, full); else hideTip();
  });
  document.addEventListener('focusout', () => hideTip(true));

  const ago = (at) => {
    const s = Math.max(0, (Date.now() - at) / 1000);
    if (s < 45) return 'now';
    if (s < 3600) return `${Math.round(s / 60)}m`;
    if (s < 86400) return `${Math.round(s / 3600)}h`;
    return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  };
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');
  const tokens = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
  // Why pick each voice model.
  const WHY_LONG = {
    'drama-3': 'The most expressive: whispers, laughs and real excitement. It talks slower, with pauses between sentences.',
    's2.1-pro': 'A natural, quicker pace. Feelings only come through lightly.',
  };
  // A spoken reply is about 200 characters (1 to 3 short sentences), so 100 replies are about 20,000. The offer's
  // last day is shown in Pacific time, as Fish states it (it ends Dec 1, 00:00 PT).
  const price = (c) => {
    const per100 = (perM) => `$${(perM * 0.02).toFixed(2)}`;
    const promo = c.promo && Date.now() < Date.parse(c.promo.until)
      ? ` (${per100(c.promo.perM)} until ${new Date(Date.parse(c.promo.until) - 1).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'America/Los_Angeles' })})` : '';
    return `$${c.perM} per million characters: about ${per100(c.perM)} per 100 short replies${promo}. Billed to your Fish Audio account.`;
  };
  // Gemini's two: a reply is about 12 seconds of speech, so 100 replies are about 20 minutes.
  const QUALITY = {
    'gemini-3.8-flash-lite-tts': { name: 'Standard', text: 'Quick. Good for everyday answers.' },
    'gemini-3.8-flash-tts': { name: 'Best', text: 'Studio quality, with more feeling.' },
  };
  // next: the price from a day on, said ahead of it.
  const geminiPrice = (c, now = Date.now()) => {
    const per100 = (x) => `$${(x * 120).toFixed(2)}`, from = c.next && Date.parse(`${c.next.from}T00:00:00`);
    if (from && now >= from) return `About ${per100(c.next.per10s)} per 100 short replies,`;
    return `About ${per100(c.per10s)} per 100 short replies${from ? ` (${per100(c.next.per10s)} from ${new Date(from).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })})` : ''},`;
  };
  const where = () => (state?.os === 'mac' ? 'your Keychain' : state?.os === 'win' ? 'Windows, encrypted for your account' : state?.os === 'linux' ? 'your keyring' : 'this computer');

  // ---------------------------------------------------------------- header
  function head() {
    const s = state.status;
    $('led').className = `led${s.state === 'ready' ? ' on' : s.state === 'busy' ? ' busy' : s.state === 'stuck' ? ' bad' : ''}`;
    const now = $('now'), live = state.voiceMode === 'live' && !state.liveNeedsKey; // in Live, Gemini or OpenAI is who they talk with
    now.replaceChildren(el('b', { className: s.state === 'stuck' && !state.listening ? 'late' : '', textContent: state.listening === 'call' ? 'In a call' : state.listening ? 'Listening' : s.state === 'busy' ? 'Working' : s.state === 'off' ? 'No AI connected yet' : s.text }), s.state === 'ready' && live && state[`${state.liveProvider ?? 'gemini'}Key`] ? `${state.listening === 'call' ? '' : ' for a call'} with ${state.liveProvider === 'openai' ? 'OpenAI' : 'Gemini'}`
      : state.model && (s.state !== 'stuck' || state.listening) ? ` with ${state.model.name}` : '');
    now.title = now.textContent;
    updateButton();
    react();
    // The list marks a page that needs you: no account to answer with, or an update.
    mark('model', s.state === 'off' ? 'not signed in' : state.outages?.length ? 'out of credit or usage' : null);
    mark('general', state.update.available ? 'update ready' : null);
  }
  // The update button: Check for updates, then Update to x (it downloads, installs and restarts), then Done. The General
  // page has it always; the header only while there's something to install. "Up to date" shows for a few seconds after a check.
  const FRESH = 6000;
  let freshTimer = 0;
  const updateNow = () => act(state?.update?.available ? 'install_update' : 'update');
  function updateLook() {
    const u = state.update, v = u.available;
    const fresh = u.result?.ok && Date.now() - (u.result.at ?? 0) < FRESH;
    return u.done ? ['Done', `Jarvis ${u.done} is installed. Restarting`, 'ghost', true]
      : u.installing ? ['Updating…', `Installing Jarvis ${v}`, 'ghost', true]
      : v ? (u.page ? [`Get ${v}`, `Open the download page for Jarvis ${v}`, 'primary', false] : [`Update to ${v}`, `Install Jarvis ${v} and restart`, 'primary', false])
      : u.checking ? ['Checking…', 'Checking for updates', 'ghost', true]
      : u.result?.off ? ['Updates off', 'Updates are off in this build', 'ghost', true]
      : fresh ? ['Up to date', `Jarvis ${state.version} is up to date`, 'ghost', true]
      : u.result ? ['Check again', "Couldn't check for updates. Check again", 'ghost', false]
      : ['Check for updates', 'Check for updates', 'ghost', false];
  }
  function updateButton() {
    const u = state.update, b = $('head-update'), [label, aria, , off] = updateLook();
    b.hidden = !(u.available || u.installing || u.done); b.textContent = label; b.disabled = off;
    b.setAttribute('aria-label', aria);
    const left = u.result?.ok ? FRESH - (Date.now() - (u.result.at ?? 0)) : 0;
    clearTimeout(freshTimer);
    if (left > 0 && tab === 'general') freshTimer = setTimeout(() => state && render(), left + 50);
  }
  $('head-update').addEventListener('click', updateNow);
  function mark(page, why) {
    const b = $(`nav-${page}`);
    b.classList.toggle('flag', !!why);
    let sr = b.querySelector('.sr-only');
    if (why && !sr) b.append(sr = el('span', { className: 'sr-only' }));
    if (sr) { if (why) sr.textContent = ` (${why})`; else sr.remove(); }
  }

  // ---------------------------------------------------------------- live Jarvis
  // The same orb renderer as on the desktop and in the setup guide, drawn small in the header (reacting to what's
  // going on). One loop draws it, only while the panel is up and its canvas is on screen.
  const LED = [[2, 8, 16], [11, 53, 80], [79, 166, 204], [111, 214, 255], [228, 248, 255]];
  const live = new Set();
  let pointer = null; // the cursor in page px, for their eyes
  addEventListener('pointermove', (e) => { pointer = [e.clientX, e.clientY]; }, { passive: true });
  document.addEventListener('mouseleave', () => { pointer = null; });
  const ACT_SECS = { hype: 2.8, upset: 3.4, wave: 3.1, remind: 3.1, motivate: 3.1 };
  const POSES = {
    think: (t) => ({ arms: 1, tl: [-0.08, 0.5 + Math.sin(t * 2) * 0.03], tr: [0.98, 0.34], mouth: Math.sin(t * 0.9) > 0.6 ? 'o' : 'flat', brow: 'raised' }),
    concerned: () => ({ arms: 0.7, tl: [-0.45, 0.95], tr: [0.45, 0.95], mouth: 'frown', brow: 'raised' }),
  };
  // A Jarvis on a canvas of w×h CSS px: the one on screen at half scale (the app's unit, every dot half size), so
  // each size shows at its real size.
  const ZOOM = 0.5, UNIT = 340;
  function liveJarvis(canvas, w, h, { look = 'jarvis', y = 0.56, form = 'default' } = {}) {
    if (!window.Jarvis?.ditherKit) return null;
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
    const ctx = canvas.getContext('2d');
    const z = ZOOM, unit = UNIT;
    w /= z; h /= z;
    const env = {
      w, h, dpr, t: 0, unit, transparent: true, spawn: { x: w / 2, y: h * y },
      safe: { left: 0, right: 0, top: 0, bottom: 0 }, mouse: { x: w / 2, y: h * y, inside: false, active: false }, sleepy: 0, reduced: REDUCED.matches,
    };
    let K = null, clock = 0, actUntil = 0;
    const me = {
      pose: null, look, form,
      kit: Jarvis.ditherKit({
        id: 'panel', label: 'Panel', matrix: true, pixel: 1.3, glow: 0.55, speed: 80, pal: LED,
        // busy: no acts of its own; pose: whatever's going on, except while it's acting something out.
        plugin: (kit) => { K = kit; return { busy: () => true, pose: () => (clock < actUntil ? null : POSES[me.pose]?.(clock) ?? null) }; },
      }).create(env),
      act(name) { if (!K || REDUCED.matches) return; K.startAct(name); actUntil = clock + (ACT_SECS[name] ?? 3); },
      setLook(l) { if (l === me.look) return; me.look = l; me.kit.setLook(l); },
      setForm(f) { if (f === me.form) return; me.form = f; me.kit.setForm(f); },
      appear(v = 'materialize') { me.kit.appear(REDUCED.matches ? 'crt' : v, w / 2, h * y); },
      step(dt) {
        clock += dt; env.t += dt; env.reduced = REDUCED.matches;
        // Eyes on the cursor, wherever it is in the panel; looking ahead when it's away.
        const r = canvas.getBoundingClientRect();
        if (pointer) Object.assign(env.mouse, { x: (pointer[0] - r.left) / z, y: (pointer[1] - r.top) / z, inside: true, active: true });
        else Object.assign(env.mouse, { x: w * 1.6, y: h * y, inside: true, active: true });
        me.kit.update(dt, env);
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(dpr * z, 0, 0, dpr * z, 0, 0);
        ctx.save(); me.kit.draw(ctx, env); ctx.restore();
      },
    };
    me.kit.setLook(look); me.kit.setForm(form); me.kit.resize(env);
    me.kit.mover.anchor = { x: w / 2, y: h * y, r: 1.5 };
    me.kit.vanish(null, true);
    live.add({ me, canvas });
    return me;
  }
  let lastFrame = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(1 / 30, (now - (lastFrame || now)) / 1000); lastFrame = now;
    if (document.hidden || $('frame').classList.contains('shut')) return;
    for (const { me, canvas } of live) if (canvas.isConnected && canvas.offsetParent) me.step(dt);
  }
  requestAnimationFrame(loop);

  // The header's Jarvis, reacting to what's going on. A short line beside it when something changes.
  const avatar = liveJarvis($('avatar'), 100, 74, { y: 0.55 });
  const QUIPS = { jarvis: 'At your service.' };
  let quipTimer = 0, seen = { look: null, update: null, opened: 0 };
  function quip(text, secs = 2.6) {
    const q = $('saying'), n = $('now');
    clearTimeout(quipTimer);
    q.textContent = text; q.classList.add('on'); n.classList.add('quiet');
    quipTimer = setTimeout(() => { q.classList.remove('on'); n.classList.remove('quiet'); }, secs * 1000);
  }
  function react() {
    if (!avatar) return;
    avatar.pose = state.busy ? 'think' : ['off', 'stuck'].includes(state.status.state) ? 'concerned' : null;
    if (seen.look && state.look !== seen.look) { avatar.setLook(state.look); avatar.act('wave'); quip(QUIPS[state.look] ?? 'Hi!'); }
    else avatar.setLook(state.look);
    avatar.setForm(state.size);
    if (state.update.available && state.update.available !== seen.update && seen.look) { avatar.act('hype'); quip(`Jarvis ${state.update.available} is here!`); }
    seen.look = state.look; seen.update = state.update.available;
  }

  // ---------------------------------------------------------------- What I can do
  // The list from features.js, a tab per kind; searching looks through all of them. Try it puts the words in Home's field.
  function featuresPage() {
    const groups = window.JarvisFeatures.features(state), t = pageTab('features', groups.map((g) => [g.id, g.label]));
    return [
      el('div', { className: 'find' }, el('span', { className: 'px field' },
        el('input', { type: 'search', id: 'find-features', value: ui.fq, placeholder: 'Search, like “calendar” or “shortcut”', 'aria-label': 'Search what I can do', autocomplete: 'off', spellcheck: false, dir: 'auto',
          on: { input: (e) => { ui.fq = e.target.value; refreshFeatures(); }, keydown: (e) => { if (e.key === 'Escape' && ui.fq) { e.preventDefault(); e.stopPropagation(); e.target.value = ui.fq = ''; refreshFeatures(); } } } }))),
      featureList(groups, t),
    ];
  }
  function featureList(groups, t) {
    const q = ui.fq.trim(), rows = q ? window.JarvisFeatures.find(groups, q) : groups.find((g) => g.id === t).items;
    const list = rows.length ? el('ul', { className: 'list feats', 'aria-label': q ? `Results for ${q}` : null }, rows.map(featureRow))
      : el('p', { className: 'empty', textContent: `Nothing here for “${q}”. Ask me on Home: I may still be able to help.` });
    return el('div', { className: 'featbox', id: 'featbox' },
      q ? null : tabRow('What I can do', 'feat-panel', groups.map((g) => [g.id, g.label]), t, (id) => { ui.tabs.features = id; }),
      q ? list : tabPanel('feat-panel', t, list),
      el('p', { className: 'sr-only', role: 'status', textContent: q ? `${rows.length} found` : '' }));
  }
  function featureRow(x) {
    const go = () => (x.say ? (show('home'), command.fill(x.say)) : x.act ? act(x.act, true) : openPage(x.page, x.tab));
    return el('li', { className: 'item feat' },
      el('span', { className: 'text' }, x.name,
        el('small', { textContent: x.text }),
        x.missing ? el('small', { className: 'needs', textContent: `${x.missing}.` }) : x.say ? el('small', { className: 'quote', textContent: `“${x.say}”` }) : null),
      x.plain ? null : btn(x.go, go, { kind: 'ghost mini', k: `feat:${x.id}`, aria: x.say ? `Try “${x.say}”` : `${x.go}: ${x.name}` }));
  }
  // Searching redraws just the list, so the field keeps its focus and caret.
  function refreshFeatures() {
    const groups = window.JarvisFeatures.features(state);
    $('featbox')?.replaceWith(featureList(groups, pageTab('features', groups.map((g) => [g.id, g.label]))));
  }
  // ---------------------------------------------------------------- Recent
  function activity() {
    return [
      el('div', { className: 'links' },
        link('Show my list', () => act('list', true), { k: 'list', aria: 'Show my list of reminders on the screen' }),
        state.os === 'mac' ? null : link(`Show ${state.name}`, () => act('show', true), { k: 'show' })),
      callNotes(),
      ...recentList(),
    ];
  }
  // The summaries of the calls in this conversation: what the chat was told about them, to read or to forget.
  function callNotes() {
    const notes = state.callNotes ?? [];
    if (!notes.length) return null;
    const when = (at) => { const t = ago(at); return t === 'now' ? 'Just now' : /[mh]$/.test(t) ? `${t} ago` : t; };
    const box = group('From our calls', 'What I tell the chat about them. New conversation clears it.', null,
      [...notes].reverse().map((n) => el('p', { className: 'why wrap', dir: 'auto', textContent: `${when(n.at)}: ${n.text}` })),
      el('div', { className: 'links' }, armed('Forget', 'Confirm', 'forgetcalls', 'forgetcalls', 'Forget the summaries of our calls')));
    box.classList.add('calls'); // as long as they are: with them the page scrolls
    return box;
  }
  function recentList() {
    const { box, nav } = paged('recent', state.recent, (r) => el('li', { className: `item ${r.kind}` },
      el('span', { className: 'mark', 'aria-hidden': 'true' }),
      el('span', { className: 'text', dir: 'auto', textContent: r.kind === 'ask' ? `“${r.text}”` : r.text, title: r.text }),
      el('span', { className: 'meta', textContent: ago(r.at) })), { label: 'Recent' });
    return [
      el('div', { className: 'group paged' }, box),
      foot(state.usage ? el('p', { className: 'usage', textContent: `Today: ${state.usage.requests} request${state.usage.requests === 1 ? '' : 's'} · ${tokens(state.usage.tokens)} tokens` }) : null, nav),
    ];
  }

  // ---------------------------------------------------------------- pages of a long list
  // As many rows as fit (measured after drawing, see fit()), the rest a page away with the arrows in the footer.
  const EMPTY = 'Nothing yet…';
  // pin: the index of a row that must stay in view (an open key field), whatever page that puts it on.
  function paged(key, items, row, { label, empty = EMPTY, id, pin = -1 } = {}) {
    const per = ui.per[key] ?? 8, pages = Math.max(1, Math.ceil(items.length / per));
    if (pin >= 0) ui.pg[key] = Math.floor(pin / per);
    const pg = ui.pg[key] = Math.min(Math.max(0, ui.pg[key] ?? 0), pages - 1);
    const shown = items.slice(pg * per, pg * per + per);
    const box = el('div', { className: 'pagebox', 'data-pager': key, id },
      shown.length ? el('ul', { className: 'list', 'aria-label': label }, shown.map(row)) : el('p', { className: 'empty', textContent: empty }));
    return { box, nav: pages > 1 ? pager(key, pg, pages, label) : null };
  }
  function pager(key, pg, pages, label) {
    const go = (d) => {
      ui.pg[key] = pg + d; disarm();
      // Keep focus on an arrow that still works at the end of the list.
      const edge = pg + d === 0 || pg + d === pages - 1;
      refresh(`${key}:${edge ? (d < 0 ? 'next' : 'prev') : d < 0 ? 'prev' : 'next'}`);
    };
    return el('div', { className: 'pager', role: 'group', 'aria-label': `${label}: page ${pg + 1} of ${pages}` },
      btn('‹', () => go(-1), { kind: 'ghost mini', k: `${key}:prev`, disabled: pg === 0, aria: 'Previous page' }),
      el('span', { className: 'pnum', textContent: `${pg + 1} / ${pages}`, 'aria-hidden': 'true' }),
      btn('›', () => go(1), { kind: 'ghost mini', k: `${key}:next`, disabled: pg === pages - 1, aria: 'Next page' }));
  }
  // The page's footer: something about the whole list on the left, the arrows on the right; none when both are empty.
  const foot = (left, nav, id) => (left || nav ? el('div', { className: 'pfoot', id }, el('div', { className: 'pfoot-l' }, left), nav) : null);
  // How many rows fit in each list's box now; true when that changed (so it's drawn again). A plain row sets the
  // size; a taller one (an open key field, a note under the row) takes its extra room off the page.
  function fit() {
    let changed = false;
    for (const box of document.querySelectorAll(`#pane-${tab} .pagebox`)) {
      const rows = [...box.querySelectorAll('.list > li')].filter((r) => r.offsetHeight > 0); // not one being removed (hidden)
      if (!rows.length || !box.clientHeight) continue;
      const open = (r) => r.classList.contains('open');
      const shut = rows.filter((r) => !open(r));
      const unit = Math.min(...(shut.length ? shut : rows).map((r) => r.offsetHeight));
      const over = (list) => list.reduce((n, r) => n + Math.max(0, r.offsetHeight - unit), 0);
      // Regression: a taller row on one page (Ollama's note) made that page smaller, which moved every page and showed
      // rows twice. For the same box, the size without open rows only ever shrinks, so the pages hold still.
      const k = box.dataset.pager, h = box.clientHeight, seen = ui.base[k];
      let base = Math.floor((h - over(shut)) / unit);
      if (seen?.h === h && seen.unit === unit) base = Math.min(base, seen.n);
      ui.base[k] = { h, unit, n: base };
      const per = Math.max(3, base - Math.ceil(over(rows.filter(open)) / unit));
      if (per !== ui.per[box.dataset.pager]) { ui.per[box.dataset.pager] = per; changed = true; }
    }
    return changed;
  }

  // ---------------------------------------------------------------- Memory
  // Two tabs, What I remember and Commitments, each a page at a time; Get to know me at the end of the tab row.
  function memory() {
    const on = ['commits', 'notes'].includes(ui.mtab) ? ui.mtab : 'facts';
    return [
      el('div', { className: 'mhead' },
        tabRow('Memory', 'mem-panel', [['facts', 'What I remember'], ['commits', 'Commitments'], ['notes', 'App notes']], on, (id) => { ui.mtab = id; }),
        link('Get to know me', () => act('intro', true), { k: 'intro', disabled: state.intro })),
      ...(on === 'commits' ? commitList() : on === 'notes' ? noteList() : factList()),
    ];
  }
  // ---------------------------------------------------------------- Abilities
  // What I can do beyond talking, a tab each: skills I know, tasks I can repeat, apps I'm connected to, and what I do on my own.
  const ABILITY_TABS = [['skills', 'Skills'], ['macros', 'Macros'], ['connections', 'Connections'], ['routines', 'Routines']];
  function abilitiesPage() {
    const t = pageTab('abilities', ABILITY_TABS);
    const head = el('div', { className: 'mhead' }, tabRow('Abilities', 'ab-panel', ABILITY_TABS, t, (id) => { ui.tabs.abilities = id; }));
    const { body, foot: end } = t === 'macros' ? macrosTab() : t === 'connections' ? connectionsTab() : t === 'routines' ? routinesTab() : skillList();
    return [head, tabPanel('ab-panel', t, ...body), end];
  }
  // How-tos I learned (by asking me to remember how, or on my own after a long task that worked). View opens the file;
  // Remove, like the other Abilities tabs (Forget is for what I remember about them).
  function skillList() {
    const k = state.skills ?? [];
    const { box, nav } = paged('skills', k, (x) => el('li', { className: 'item mem' },
      el('span', { className: 'text', dir: 'auto', title: x.description }, x.name, el('small', { textContent: x.description })),
      el('span', { className: 'row-btns' },
        link('View', () => act(`skill:view:${x.slug}`, true), { k: `skill:view:${x.slug}`, aria: `View the skill ${x.name}` }),
        x.readonly ? null : armed('Remove', 'Confirm', `skill:forget:${x.slug}`, `skill:forget:${x.slug}`, `Remove the skill ${x.name}`))),
    { label: 'Skills', empty: `None yet. Say “remember how to do this” after I've done something.` });
    return { body: [el('div', { className: 'group paged' }, box)], foot: foot(k.length ? el('p', { className: 'usage', textContent: `${k.length} skill${k.length === 1 ? '' : 's'}` }) : null, nav) };
  }
  // Macros: tasks I did once that I can repeat without thinking (agent/src/core/macros.mjs). Saved from the last task
  // here, by asking me, or when I offer it.
  function macrosTab() {
    const m = state.macros;
    if (!m) return { body: [el('p', { className: 'empty', textContent: "I can't work in other apps on this computer, so there is nothing to repeat." })], foot: null };
    // Saved under its new name (or gone): the field closes.
    if (ui.macro && !m.list.some((x) => x.id === ui.macro.id && x.name === ui.macro.was)) {
      const k = `macro:rename:${ui.macro.id}`;
      ui.macro = null;
      queueMicrotask(() => document.querySelector(`.pane [data-k="${k}"]`)?.focus());
    }
    const steps = (x) => `${x.steps.join(', ')}${x.more ? ', then I look and finish it' : ''}`;
    const rename = (x) => {
      const save = () => { const name = ui.macro.name.trim(); if (!name || name === x.name) { ui.macro = null; return render(`macro:rename:${x.id}`); } document.querySelector('[data-k="macro:save-name"]')?.focus(); /* the page isn't redrawn while a field has the keyboard */ send({ type: 'macro_rename', id: x.id, name }); };
      return el('li', { className: 'item renaming' }, el('div', { className: 'keyform' },
        el('span', { className: 'px field' }, el('input', { id: 'macro-name', value: ui.macro.name, 'aria-label': `New name for ${x.name}`, type: 'text', autocomplete: 'off', dir: 'auto', maxLength: 60,
          on: { input: (e) => { ui.macro.name = e.target.value; }, keydown: (e) => { if (e.key === 'Enter') save(); else if (e.key === 'Escape') { e.stopPropagation(); ui.macro = null; render(`macro:rename:${x.id}`); } } } })),
        btn('Save', save, { k: 'macro:save-name' })));
    };
    const { box, nav } = paged('macros', m.list, (x) => (ui.macro?.id === x.id ? rename(x) : el('li', { className: 'item mem' },
      el('span', { className: 'text', dir: 'auto', title: steps(x) }, x.name, el('small', { textContent: steps(x) })),
      el('span', { className: 'row-btns' },
        link('Run', () => act(`macro:run:${x.id}`, true), { k: `macro:run:${x.id}`, aria: `Run ${x.name}` }),
        link('Rename', () => { ui.macro = { id: x.id, was: x.name, name: x.name }; render(); $('macro-name')?.select(); }, { k: `macro:rename:${x.id}`, aria: `Rename ${x.name}` }),
        armed('Remove', 'Confirm', `macro:remove:${x.id}`, `macro:remove:${x.id}`, `Remove the macro ${x.name}`)))),
    { label: 'Macros', empty: 'None yet. Ask me to do something in an app, then save it here.' });
    return {
      body: [
        el('div', { className: 'group' }, el('div', { className: 'ghead' }, el('p', { className: 'wrap', textContent: 'Tasks I repeat when you say “run” and the name. I still ask before sending, deleting or paying.' })),
          m.last ? el('div', { className: 'setting lasttask' }, el('span', { dir: 'auto', title: steps(m.last) }, m.last.name, el('small', { textContent: `Your last task: ${steps(m.last)}` })),
            el('span', { className: 'row-btns' }, btn('Save as macro', () => act('macro:save'), { k: 'macro:save', aria: `Save “${m.last.name}” as a macro` }))) : null,
          toggle('Offer to save tasks', 'When you ask for the same thing twice.', m.offers, () => act('macrooffers'), 'macrooffers')),
        el('div', { className: 'group paged' }, box),
      ],
      foot: foot(m.list.length ? el('p', { className: 'usage', textContent: `${m.list.length} of 40` }) : null, nav),
    };
  }
  function factList() {
    const f = state.facts, q = ui.q.trim().toLowerCase();
    const hits = q ? f.filter((x) => x.text.toLowerCase().includes(q)) : f;
    const { box, nav } = paged('facts', hits, (x) => el('li', { className: 'item mem' },
      el('span', { className: 'text', dir: 'auto', textContent: x.text, title: x.text }),
      el('span', { className: 'row-btns icons' }, iconArmed('x', 'Forget', `forget:${x.id}`, `forget:${x.id}`, `Forget: ${x.text}`))), { label: 'What I remember', empty: q ? `No match for "${ui.q.trim()}".` : EMPTY, id: 'facts-box' });
    // Search once there's more than a page: it looks through all of them, and the pages follow the matches.
    const search = f.length > (ui.per.facts ?? 8) || q ? el('div', { className: 'find' }, el('span', { className: 'px field' },
      el('input', { type: 'search', id: 'find-facts', value: ui.q, placeholder: `Search ${f.length} memories`, 'aria-label': 'Search what I remember', autocomplete: 'off', spellcheck: false,
        on: { input: (e) => { ui.q = e.target.value; ui.pg.facts = 0; refreshFacts(); }, keydown: (e) => { if (e.key === 'Escape' && ui.q) { e.preventDefault(); e.stopPropagation(); e.target.value = ui.q = ''; refreshFacts(); } } } }))) : null;
    return [
      el('div', { className: 'group paged', role: 'tabpanel', id: 'mem-panel', 'aria-labelledby': 'tab-facts' }, search, box),
      foot(f.length ? armed('Forget everything', `Forget all ${f.length}`, 'forget-all', 'forgetall:yes', `Forget all ${f.length} things I remember`) : null, nav, 'facts-foot'),
    ];
  }
  // Searching redraws just the list and its footer, so the search field keeps its focus and caret.
  function refreshFacts() {
    const [panel, ft] = factList(), box = $('facts-box');
    if (!box) return render();
    box.replaceWith(panel.querySelector('#facts-box'));
    const old = $('facts-foot');
    if (old && ft) old.replaceWith(ft); else if (old) old.remove(); else if (ft) $('mem-panel').after(ft);
    if (fit()) refreshFacts();
  }
  function commitList() {
    const { box, nav } = paged('commits', state.commitments, (x) => el('li', { className: 'item mem' },
      el('span', { className: 'text', dir: 'auto', title: x.text }, x.text, x.when ? el('small', { className: x.overdue ? 'late' : '', textContent: x.overdue ? `Overdue · ${x.when}` : x.when }) : null),
      el('span', { className: 'row-btns icons' },
        iconArmed('tick', 'Done', `done:${x.id}`, `done:${x.id}`, `Done: ${x.text}`),
        iconArmed('x', 'Drop', `drop:${x.id}`, `drop:${x.id}`, `Drop: ${x.text}`))), { label: 'Commitments' });
    const n = state.commitments.length;
    return [el('div', { className: 'group paged', role: 'tabpanel', id: 'mem-panel', 'aria-labelledby': 'tab-commits' }, box), foot(n ? el('p', { className: 'usage', textContent: `${n} open` }) : null, nav)];
  }
  // App notes: short wishes for one app, sent only while I look at or work in it. Added here or by asking me.
  function noteList() {
    const n = ui.note, all = (state.appNotes ?? []).flatMap((a) => a.notes.map((text) => ({ app: a.app, text })));
    // Saved: it is in the list now, so the field is free for the next one.
    if (ui.noteSent && all.some((x) => x.text === ui.noteSent)) { n.text = ''; ui.noteSent = null; }
    const { box, nav } = paged('notes', all, (x) => { const id = `appnote:remove:${encodeURIComponent(x.app)}:${encodeURIComponent(x.text)}`; return el('li', { className: 'item mem' },
      el('span', { className: 'text', dir: 'auto', title: x.text }, x.text, el('small', { textContent: x.app })),
      el('span', { className: 'row-btns icons' }, iconArmed('x', 'Remove', id, id, `Remove the note for ${x.app}: ${x.text}`))); },
    { label: 'App notes', empty: 'None yet. For example, Mail: “Sign with Best, Sam”.' });
    const save = () => {
      const app = n.app.trim(), text = n.text.trim();
      if (!app) return $('note-app').focus();
      if (!text) return $('note-text').focus();
      ui.noteSent = text; send({ type: 'app_note', app, text });
    };
    const field = (prop, label, placeholder, maxLength, apps) => el('span', { className: `px field note-${prop}` }, el('input', {
      id: `note-${prop}`, value: n[prop], 'aria-label': label, placeholder, type: 'text', autocomplete: 'off', dir: 'auto', maxLength, ...(apps ? { list: 'note-apps' } : {}),
      on: { input: (e) => { n[prop] = e.target.value; }, keydown: (e) => { if (e.key === 'Enter') save(); } } }));
    return [el('div', { className: 'group paged', role: 'tabpanel', id: 'mem-panel', 'aria-labelledby': 'tab-notes' },
      el('div', { className: 'keyform noteform' }, field('app', 'App', 'App, like Mail', 80, true), field('text', 'Note', 'How I should do things there', 200), btn('Add', save, { k: 'note:add' }),
        el('datalist', { id: 'note-apps' }, [...new Set([...(state.private?.apps ?? []).map((a) => a.name), ...(state.appNotes ?? []).map((a) => a.app)])].map((v) => el('option', { value: v })))),
      box),
    foot(el('p', { className: 'usage', textContent: 'Up to 10 apps, 5 notes each. Only used in that app.' }), nav)];
  }
  // A page arrow: the search field (if it has focus) is kept by redrawing only the list.
  const refresh = (focusKey) => (tab === 'memory' && ui.mtab === 'facts' && document.activeElement?.id === 'find-facts' ? refreshFacts() : render(focusKey));

  // ---------------------------------------------------------------- Settings
  // A masked key field that opens in place. id: a provider, or a voice service ('fish', 'gemini'). kinds: the kinds of key it takes
  // (Kimi and Xiaomi: a plan key or a pay-per-token key), picked above the field; onsave gets the kind's id.
  function keyForm(id, label, onsave, kinds = null) {
    const kind = kinds?.find((x) => x.id === ui.kind[id]) ?? kinds?.[0];
    const name = kind?.label ?? label;
    const input = el('input', { type: 'password', id: `key-${id}`, autocomplete: 'off', spellcheck: false, placeholder: `${name} key`, 'aria-label': `${name} API key`, maxLength: 1000 });
    const save = () => { const v = input.value.trim(); if (!v) return input.focus(); onsave(v, kind?.id); input.value = ''; closeKey(); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); else if (e.key === 'Escape') { e.stopPropagation(); closeKey(); } });
    const row = el('div', { className: 'keyform', hidden: ui.key !== id, 'data-anim': `key-${id}` }, el('span', { className: 'px field' }, input), btn('Save', save, { k: `save:${id}` }));
    // Where the key comes from. The panel closes when the browser opens, so it says to come back.
    const page = kind?.id ?? id, free = page === 'gemini';
    const from = state.keyPages?.includes(page) ? el('p', { className: 'why wrap' }, link(free ? 'Get a free key' : 'Get a key', () => act(`keypage:${page}`), { k: `keypage:${page}`, aria: `Get ${free ? 'a free ' : 'an API key for '}${free ? `${name} key` : name} (opens your browser)` }),
      ` Copy it there, then come back and paste it here.${free ? ' Google limits how much you can use for free.' : ''}`) : null;
    if (!kinds) {
      if (!from) return row;
      row.hidden = false; delete row.dataset.anim;
      return el('div', { className: 'keykinds', hidden: ui.key !== id, 'data-anim': `key-${id}` }, row, from);
    }
    row.hidden = false; delete row.dataset.anim;
    return el('div', { className: 'keykinds', hidden: ui.key !== id, 'data-anim': `key-${id}` },
      picks(`${label} key type`, kinds.map((x) => [x.id, x.label]), kind.id, (v) => { ui.kind[id] = v; render(`kind-${id}:${v}`); }, `kind-${id}`,
        Object.fromEntries(kinds.map((x) => [x.id, x.billing]))),
      row, from);
  }

  // OpenAI asks apps to use its own words on the button.
  const signIn = (p) => link(p.id === 'openai' ? 'Continue with ChatGPT' : 'Sign in', () => act(`login:${p.id}`), { k: `login:${p.id}`, aria: p.id === 'openai' ? 'Continue with ChatGPT, to use your ChatGPT plan' : `Sign in to ${p.label}`, disabled: !!state.loggingIn });
  const manageUsage = (k) => link('Manage usage', () => act('usage:openai'), { k, aria: 'Manage usage of your ChatGPT plan (opens your browser)' });
  const connect = (s) => link('Connect', () => act(`local:connect:${s.id}`), { k: `local:connect:${s.id}`, aria: `Connect ${s.label}` });
  const addKey = (p) => link(ui.key === p.id ? 'Cancel' : 'Add key', () => toggleKey(p.id), { k: `addkey:${p.id}`, aria: `Add ${p.label} API key` });

  // A connected account's key: replace it (saving under the same kind overwrites it), or add one next to a sign-in.
  const changeKey = (p) => link(ui.key === p.id ? 'Cancel' : p.keySaved ? 'Change key' : 'Add key', () => toggleKey(p.id),
    { k: `addkey:${p.id}`, aria: `${p.keySaved ? 'Change the' : 'Add a'} ${p.label} API key` });

  // Settings, one page per concern.
  const SIZE_TIPS = { default: 'My full size.', small: 'Half my size, so I take less of your screen.', cursor: 'I become a little arrow pointer, like your cursor.' };
  // The runnable models, one optgroup per signed-in provider, values 'provider:modelId'; `current` is the selected one ('' for none).
  const modelOptgroups = (current) => state.providers.filter((p) => p.on).map((p) => el('optgroup', { label: p.label },
    p.models.map((m) => el('option', { value: `${p.id}:${m.id}`, textContent: m.name, selected: `${p.id}:${m.id}` === current }))));
  // The model a 'provider:modelId' names (undefined when it isn't listed), and its display name (the raw id when it isn't).
  const findModel = (v) => {
    const i = v.indexOf(':');
    return i < 0 ? undefined : state.providers.find((p) => p.id === v.slice(0, i))?.models.find((x) => x.id === v.slice(i + 1));
  };
  const modelName = (v) => findModel(v)?.name ?? v;
  // A model select with a first option `first` (value ''), for the value `current`; onpick gets the select element.
  const modelSelect = (aria, k, current, first, onpick) => el('span', { className: 'px field select' },
    el('select', { 'aria-label': aria, 'data-k': k, on: { change: (e) => onpick(e.target) } },
      el('option', { value: '', textContent: first, selected: !current }),
      modelOptgroups(current)));
  // Effort: how hard a model thinks before it answers. A model's `levels` are the thinking levels it supports (none: it
  // can't think). The stops are Off, then those levels; the automatic value ('') starts at the app default, 'low'.
  const EFFORT_NAMES = { off: 'Off', low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra', max: 'Max', ultra: 'Ultra' };
  const EFFORT_HINT = 'Higher is smarter but slower.';
  const effortStops = (m) => (m?.levels?.length ? ['off', ...m.levels.filter((x) => x !== 'off')] : null);
  // Where a slider starts: the slot's level when its model has it, else low, else the model's lowest level.
  const effortStart = (stops, v) => stops.indexOf(stops.includes(v) ? v : stops.includes('low') ? 'low' : stops[1]);
  // Max and Ultra can take a minute before the first word (GPT-6.2 Sol on Max: 37-52 s), so the hint says so.
  const effortNote = (level) => (level === 'max' || level === 'ultra' ? 'Much slower: answers can take a minute.' : EFFORT_HINT);
  const effortHint = () => el('p', { className: 'why wrap effort-hint', textContent: EFFORT_HINT });
  // The Effort slider for a slot ('default', a job kind, 'backup1' or 'backup2') running `value` ('provider:modelId').
  // Nothing when no model is chosen; a note when the model can't think. hint: show the explanation under it.
  function effortRow(slot, value, hint = false, only = false) {
    const m = findModel(value);
    if (!m) return null;
    const stops = effortStops(m);
    if (!stops) return el('p', { className: 'effort-none', textContent: "This model doesn't think." });
    const ticks = el('div', { className: 'effort-ticks', 'aria-hidden': 'true' }, stops.map((s, i) => { const t = el('span', { textContent: EFFORT_NAMES[s] ?? s }); t.style.setProperty('--i', i); return t; }));
    ticks.style.setProperty('--n', stops.length);
    // Moving the thumb (input) highlights its stop; letting go (change) sends it.
    const hintEl = hint ? effortHint() : null, whose = only ? `Only for ${m.name}. ` : ''; // only: say that it isn't for the others
    const show = (i) => {
      if (hintEl) hintEl.textContent = `${whose}${effortNote(stops[i])}`;
      range.style.setProperty('--p', i / (stops.length - 1));
      range.setAttribute('aria-valuetext', EFFORT_NAMES[stops[i]] ?? stops[i]);
      [...ticks.children].forEach((t, j) => t.classList.toggle('on', j === i));
    };
    const range = el('input', {
      type: 'range', className: 'effort-range', min: 0, max: stops.length - 1, step: 1, value: effortStart(stops, state.efforts?.[slot] ?? ''),
      'data-k': `effort_${slot}`, 'aria-label': `Effort for ${m.name}`,
      on: { input: (e) => show(Number(e.target.value)), change: (e) => act(`effort_${slot}:${stops[Number(e.target.value)]}`) },
    });
    show(Number(range.value));
    return el('div', { className: 'effort' }, el('p', { className: 'sub', textContent: 'Effort' }), range, ticks, hintEl);
  }
  // Out of credit or usage: what happened and what to do, on top of the AI models page until it works again.
  function outageNotice() {
    if (!state.outages?.length) return null;
    return el('div', { className: 'outages', role: 'status' }, ...state.outages.map((o) => el('div', { className: 'outage' },
      el('p', {}, el('b', { textContent: o.title }), ` ${o.help}`),
      o.plan ? manageUsage(`usage:${o.use}`) : o.pay ? link('Add credit', () => act(`billing:${o.id}`), { k: `billing:${o.id}:${o.use}`, aria: `Open the page to add credit: ${o.title}` }) : null)));
  }
  function modelPage() {
    const on = state.providers.filter((p) => p.on);
    const pick = state.chosen ?? state.model; // not the one a job is borrowing
    const model = pick ? `${pick.provider}:${pick.id}` : '';
    const select = on.length ? el('span', { className: 'px field select' },
      el('select', { 'aria-label': 'Model', 'data-k': 'model', on: { change: (e) => act(`model:${e.target.value}`) } },
        model ? null : el('option', { value: '', textContent: 'Pick a model', disabled: true, selected: true }),
        modelOptgroups(model))) : null;
    // The accounts, then each local server (Ollama, LM Studio, the ones added) and the Add a server row.
    const servers = state.localServers ?? [];
    if (ui.addSent != null && servers.length > ui.addSent) { ui.addSent = null; ui.add = { label: '', url: '', key: '', images: false }; if (ui.key === ADD) ui.key = null; }
    const accounts = [...state.providers.filter((p) => p.id !== 'local' && (p.on || p.method)), ...servers.map((x) => ({ ...x, server: true })), { id: ADD, add: true }];
    const { box, nav } = paged('accounts', accounts, (p) => (p.add ? addServerRow() : p.server ? serverRow(p) : el('li', { className: `acct${ui.key === p.id ? ' open' : ''}` },
      el('div', { className: 'setting' },
        // Connected: a lit dot by the name, its word in a tooltip (and for screen readers).
        el('span', { className: 'acct-name' }, p.label, p.on ? el('span', { className: 'led on', role: 'img', 'aria-label': p.method === 'local' ? 'Connected' : 'Signed in', 'data-tip': p.method === 'local' ? 'Connected' : 'Signed in' }) : null),
        p.on ? el('span', { className: 'row-btns' },
          p.id === 'openai' && p.signedIn && ui.key !== p.id ? manageUsage('usage:account') : null,
          p.key ? changeKey(p) : null,
          ui.key === p.id ? null : armed(p.signedIn && !p.keySaved ? 'Sign out' : 'Remove', 'Confirm', `signout:${p.id}`, `signout:${p.id}`, `Remove ${p.label} from Jarvis`))
          : state.loggingIn === p.id ? el('span', { className: 'waiting', textContent: 'Signing in…' })
          : p.method === 'oauth' ? (p.key ? el('span', { className: 'links' }, signIn(p), addKey(p)) : signIn(p))
          : addKey(p)),
      p.method === 'key' || p.key ? keyForm(p.id, p.label, (key, kind) => send({ type: 'panel_key', provider: p.id, kind, key }), p.kinds) : null)),
    { label: 'Accounts', pin: accounts.findIndex((p) => p.id === ui.key) });
    // Tabs, so each part fits the window: the model you talk to, hybrid models, subagents, backups and the accounts. The
    // middle three need a signed-in account; with none, the page opens on Accounts.
    const hybrid = hybridGroup(), crew = subagentGroup(), backups = fallbackGroup();
    const tabs = [['default', 'Who does what'], ['accounts', 'Accounts'], hybrid ? ['hybrid', 'Per job'] : null, crew ? ['crew', 'Helpers'] : null, backups ? ['backups', 'Backups'] : null].filter(Boolean);
    const t = pageTab('model', tabs, on.length ? 'default' : 'accounts');
    const notice = outageNotice(), head = el('div', { className: 'mhead' }, tabRow('AI models', 'model-panel', tabs, t, (id) => { ui.tabs.model = id; }));
    if (t === 'accounts') return [...(notice ? [notice] : []), head, tabPanel('model-panel', t, el('div', { className: 'group paged' }, el('div', { className: 'ghead' }, el('p', { textContent: 'Use your Claude or ChatGPT plan, or add an API key.' })), box)), foot(null, nav)];
    return [...(notice ? [notice] : []), head, tabPanel('model-panel', t, ...(t === 'hybrid' ? [hybrid] : t === 'crew' ? [crew] : t === 'backups' ? [backups] : [...whoDoesWhat(select, model)]))];
  }
  // The jobs, by the same names as on Home: the main AI, the Live call AI and the voice, and what each of them does.
  function whoDoesWhat(select, model) {
    const C = window.JarvisCommand, words = C.jobWords(state), live = state.voiceMode === 'live' && !state.liveNeedsKey, liveWith = state.liveProvider === 'openai' ? 'openai' : 'gemini';
    const speaks = live ? (liveWith === 'openai' ? state.openaiVoice : state.liveVoice) : state.replies === 'voice' ? TTS_NAMES[state.tts] : 'Text only';
    return [
      el('div', { className: 'spread who-now' }, el('p', {}, state.whoDoes?.line ? el('b', { textContent: state.whoDoes.line }) : null, ` We talk in ${live ? 'a Live call' : 'Classic'} now.`), link('Change how we talk', () => show('home', true), { k: 'who-talk' })),
      group('Main AI', words.main, null,
      select ?? el('p', { className: 'empty', textContent: 'Sign in on the Accounts tab first.' }),
      window.JarvisCommand.onChatgptPlan(state) ? el('div', { className: 'spread' }, el('p', { className: 'why', textContent: 'Using ChatGPT plan' }), manageUsage('usage:model')) : null,
      effortRow('default', model, true, true),
      toggle('Lite mode', 'For small or local models. Fewer features.', state.lite, () => act('lite'), 'lite')),
      group('Live call AI', live ? words.call : 'Talks with you in a Live call, and does quick things like opening an app. Not in use now.', null,
        picks('Live call AI', [['gemini', 'Gemini'], ['openai', 'OpenAI']], liveWith, (x) => act(`liveprovider:${x}`), 'liveprovider'),
        el('p', { className: 'why wrap' }, 'Only these two can make calls, whatever your main AI is. ', state[`${liveWith}Key`] ? null : link(`Add ${liveWith === 'openai' ? 'an OpenAI' : 'a Gemini'} key`, () => openKey(liveWith), { k: 'live-key' }))),
      group('Voice', words.voice, null, el('div', { className: 'setting' }, el('span', { textContent: speaks ?? 'Text only' }), link('Change on the Speaking page', () => show('speaking', true), { k: 'who-voice' }))),
    ];
  }
  // Hybrid models: a fast default for chatting, and the jobs that switch to a model picked here, then back. Shown once
  // an account is signed in. Each job's value is '' (the default model) or 'provider:modelId'.
  function hybridGroup() {
    const h = state.hybrid;
    if (!h || !state.providers.some((p) => p.on)) return null;
    // The master switch: off leaves only the title, description and switch; on shows the job rows as well.
    const on = !!h.on;
    return el('div', { className: 'group' },
      el('div', { className: 'ghead' }, el('p', { className: 'wrap', textContent: 'Your main AI does every kind of job. Here you can give some of them to another AI.' }),
        on && h.active ? el('p', { className: 'why', role: 'status', textContent: `Using ${modelName(h.active)} for this job` }) : null),
      toggle('Use another AI for some jobs', 'Or name one when you ask: "use Opus for this".', on, () => act('hybrid'), 'hybrid'),
      on ? el('div', { className: 'setting' },
        el('span', { id: 'lbl-heavyall' }, 'Set all jobs to'),
        modelSelect('Set all jobs to', 'heavyall', '', 'Choose…', (sel) => { if (sel.value) { act(`heavyall:${sel.value}`); sel.value = ''; } })) : null,
      on ? h.jobs.map((j) => el('div', { className: 'slot' },
        el('div', { className: 'setting' },
          el('span', { id: `lbl-heavy-${j.kind}` }, j.label),
          modelSelect(`${j.label} model`, `heavy_${j.kind}`, j.value, 'Main AI', (sel) => act(`heavy_${j.kind}:${sel.value}`))),
        j.value ? effortRow(j.kind, j.value) : null)) : null);
  }
  // If a limit is reached: up to two backup models, tried in order when a model hits its limit. Shown once an account
  // is signed in. state.fallbacks.slots are the first and second backup ('' or 'provider:modelId').
  function fallbackGroup() {
    const f = state.fallbacks;
    if (!f || !state.providers.some((p) => p.on)) return null;
    // The master switch: off leaves only the title, description and switch; on shows the backups and their status.
    const on = !!f.on;
    const slots = f.slots ?? ['', ''];
    const limits = (f.limited ?? []).map((x) => el('p', { className: 'why', role: 'status', textContent: x.until
      ? `${x.label} is at its limit until ${new Date(x.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
      : `${x.label} is at its limit; I'll try it again soon` }));
    const chain = state.model && slots.some(Boolean) ? `Order: ${[state.model.name, ...slots.filter(Boolean).map(modelName)].join(' → ')}` : null;
    const row = (i, label) => el('div', { className: 'slot' },
      el('div', { className: 'setting' },
        el('span', { id: `lbl-fallback-${i}` }, label),
        modelSelect(label, `fallback_${i}`, slots[i - 1] ?? '', 'None', (sel) => act(`fallback_${i}:${sel.value}`))),
      slots[i - 1] ? effortRow(`backup${i}`, slots[i - 1]) : null);
    return el('div', { className: 'group' },
      el('div', { className: 'ghead' }, el('p', { className: 'wrap', textContent: 'Take over when an AI reaches its limit. Up to two, tried in order.' }),
        on ? limits : null,
        on && f.using ? el('p', { className: 'why', role: 'status', textContent: `Using ${modelName(f.using)} for now` }) : null),
      toggle('Use backup models', 'Switch when a model hits its limit.', on, () => act('backups'), 'backups'),
      on ? row(1, 'First backup') : null,
      on ? row(2, 'Second backup') : null,
      on && chain ? el('p', { className: 'why wrap', textContent: chain }) : null);
  }
  // Subagents: specialists the chat hands background work to. Each runs on the model picked here; one with no model
  // follows the model hybrid models set for its kind of job (when those are on), else it is not on the crew.
  // The Codex (headless) engine for a subagent: its models, or one disabled option that says why it can't run here.
  const codexOptgroup = (cx, current) => el('optgroup', { label: 'Codex (headless)' }, cx?.ok
    ? cx.models.map((m) => el('option', { value: `codex:${m.id}`, textContent: `${m.name} (Codex)`, selected: `codex:${m.id}` === current }))
    : [el('option', { value: '', disabled: true, textContent: `Codex unavailable: ${cx?.reason ?? 'not checked yet.'}` })]);
  // A subagent's engine and model in one pick: a signed-in provider's model (API or Claude Code), or Codex.
  const crewSelect = (c, first, cx) => {
    const sel = modelSelect(`${c.label} engine and model`, `crew_${c.id}`, c.value, first, (x) => act(`crew_${c.id}:${x.value}`));
    sel.querySelector('select').append(codexOptgroup(cx, c.value));
    return sel;
  };
  function subagentGroup() {
    const sa = state.subagents;
    if (!sa || (!state.providers.some((p) => p.on) && !sa.codex?.ok)) return null;
    const on = !!sa.on, hybridOn = !!(state.hybrid && state.hybrid.on);
    return el('div', { className: 'group' },
      el('div', { className: 'ghead' }, el('p', { className: 'wrap', textContent: 'Extra AIs that work in the background, while your main AI stays free for you.' })),
      toggle('Use helpers', 'Up to three at once. They report back.', on, () => act('subagents'), 'subagents'),
      on ? el('div', { className: 'setting' },
        el('span', { id: 'lbl-delegate' }, 'Hand off'),
        picks('Hand off', [['ask', 'When I ask'], ['auto', 'On its own too']], sa.delegate ?? 'ask', (x) => act(`delegate_${x}`), 'delegate')) : null,
      on ? el('p', { className: 'why wrap', textContent: sa.delegate === 'auto' ? 'I also hand off long jobs myself.' : 'Only when you ask for a helper.' }) : null,
      on ? sa.crew.map((c) => el('div', { className: 'slot' },
        el('div', { className: 'setting' },
          el('span', { id: `lbl-crew-${c.id}` }, c.label, el('small', { className: 'wrap', textContent: c.via === 'hybrid' ? `${c.hint} Uses ${modelName(c.uses)}.` : c.hint })),
          crewSelect(c, hybridOn ? 'Same as Per job' : 'Off', sa.codex)),
        c.value ? effortRow(`sub_${c.id}`, c.value) : null)) : null);
  }
  // A local server: connected (a lit dot) or not, its address if it was added, and why its models aren't in the
  // Model menu (not running, or none can see images). Ollama and LM Studio disconnect; added ones are removed.
  function serverRow(x) {
    const remove = armed(x.custom ? 'Remove' : 'Disconnect', 'Confirm', `local:remove:${x.id}`, `local:remove:${x.id}`, `${x.custom ? 'Remove' : 'Disconnect'} ${x.label}`);
    return el('li', { className: 'acct' },
      el('div', { className: 'setting' },
        // An added server's address is in its name's tooltip, so every row stays one line.
        el('span', { className: 'acct-name' }, el('span', { className: 'acct-label', 'data-tip': x.baseUrl ?? null, tabIndex: x.baseUrl ? 0 : null, 'aria-describedby': x.baseUrl ? `addr-${x.id}` : null }, x.label, x.baseUrl ? el('span', { className: 'sr-only', id: `addr-${x.id}`, textContent: x.baseUrl }) : null),
          x.on ? el('span', { className: 'led on', role: 'img', 'aria-label': 'Connected', 'data-tip': 'Connected' }) : null),
        el('span', { className: 'row-btns' }, x.on ? remove : x.custom ? el('span', { className: 'links' }, connect(x), remove) : connect(x))),
      x.note ? el('p', { className: 'empty note', textContent: x.note }) : null);
  }
  // Any other OpenAI-compatible server (llama.cpp, vLLM, oMLX…): a name, its address, a key if it needs one, and
  // whether its models can see images (most servers don't say). Saved once it answers; the sidecar says if it didn't.
  const ADD = 'local-add';
  function addServerRow() {
    const a = ui.add, open = ui.key === ADD;
    const field = (id, prop, label, o = {}) => el('span', { className: 'px field' }, el('input', {
      id, value: a[prop], 'aria-label': label, placeholder: o.placeholder ?? label, type: o.type ?? 'text', autocomplete: 'off', spellcheck: false, maxLength: o.max ?? 200,
      on: { input: (e) => { a[prop] = e.target.value; }, keydown: (e) => { if (e.key === 'Enter') save(); else if (e.key === 'Escape') { e.stopPropagation(); closeKey(); } } } }));
    const save = () => {
      const label = a.label.trim(), url = a.url.trim();
      if (!label) return $(`${ADD}-name`)?.focus() ?? $(`key-${ADD}`)?.focus();
      if (!url) return $(`${ADD}-url`)?.focus();
      ui.addSent = (state.localServers ?? []).length;
      send({ type: 'panel_local_add', label, baseUrl: url, key: a.key.trim(), images: a.images });
    };
    return el('li', { className: `acct${open ? ' open' : ''}` },
      el('div', { className: 'setting' },
        el('span', { className: 'acct-label', 'data-tip': 'llama.cpp, vLLM, oMLX or any OpenAI-compatible server.' }, 'Another server'),
        el('span', { className: 'row-btns' }, link(open ? 'Cancel' : 'Add server', () => toggleKey(ADD), { k: `addkey:${ADD}`, aria: open ? 'Cancel adding a server' : 'Add a server' }))),
      open ? el('div', { className: 'addserver', 'data-anim': `key-${ADD}` },
        el('div', { className: 'keyform' }, field(`key-${ADD}`, 'label', 'Server name', { placeholder: 'Name', max: 40 }), field(`${ADD}-url`, 'url', 'Server address', { placeholder: 'http://127.0.0.1:8080', max: 500 })),
        el('div', { className: 'keyform' }, field(`${ADD}-key`, 'key', 'API key (optional)', { type: 'password', max: 1000 }), btn('Save', save, { k: `save:${ADD}` })),
        toggle('Its models can see images', 'Most servers don\'t say, so tell me.', a.images, () => { a.images = !a.images; render(`img:${ADD}`); }, `img:${ADD}`)) : null);
  }
  function appearancePage() {
    return [group('Appearance', 'How big I am on your screen.', null, picks('Size', state.sizes, state.size, (x) => act(`size:${x}`), 'size', SIZE_TIPS)), addressGroup()];
  }
  // What JARVIS calls them now and then (persona.mjs): sir, ma'am or their first name.
  function addressGroup() {
    const name = state.firstName, a = state.address ?? 'sir';
    const list = [['sir', 'Sir'], ["ma'am", "Ma'am"], ...(name ? [[name, name]] : []), ...(!['sir', "ma'am", name].includes(a) ? [[a, a]] : [])];
    return group('What I call you', null, null, picks('What I call you', list, a, (x) => act(`address:${x}`), 'address'));
  }
  // VoiceStudio on this computer: whether it's ready (or exactly why not), its engine, and Check again.
  function studioRow() {
    const vs = state.studio ?? { checking: true };
    const status = vs.checking ? 'Checking VoiceStudio…' : vs.ok ? `Connected${vs.engine ? ` · ${vs.engine}` : ''}` : vs.message || "VoiceStudio isn't available.";
    return [
      el('div', { className: 'setting' },
        el('span', {}, 'VoiceStudio', el('small', { className: vs.ok || vs.checking ? '' : 'bad', textContent: status, role: vs.ok || vs.checking ? null : 'alert' })),
        el('span', { className: 'row-btns' }, link('Check again', () => act('voicestudio_check'), { k: 'voicestudio_check', aria: 'Check VoiceStudio again' }))),
      vs.ok && !vs.voices?.length ? el('p', { className: 'why wrap', textContent: 'Save a voice in VoiceStudio (clone or design one) to pick it here.' }) : null,
    ];
  }
  const TTS_NAMES = { gemini: 'Gemini', openai: 'OpenAI', mac: 'Mac voice', fish: 'Fish Audio', voicestudio: 'VoiceStudio' };
  // Only what the way in use needs, and only ever one voice to pick: the call's (which also reads aloud what they type),
  // or in Classic the one that answers. What a choice means is always in sight.
  function speakingPage() {
    const C = window.JarvisCommand, live = state.voiceMode === 'live', calls = live && !state.liveNeedsKey, liveWith = state.liveProvider === 'openai' ? 'openai' : 'gemini';
    const select = (label, k, p, onpick) => el('div', { className: 'setting' }, el('span', { id: `lbl-${k}`, textContent: label }),
      el('span', { className: 'px field select' }, el('select', { 'aria-labelledby': `lbl-${k}`, 'data-k': k, on: { change: (e) => onpick(e.target.value, e.target) } },
        p.groups.map((g) => { const o = el('optgroup', { label: g.label }); o.append(...g.items.map((i) => el('option', { value: i.value, textContent: i.label, selected: i.value === p.value }))); return o; }))));
    const ways = C.talkWays(state).map((w) => ({ id: w.id, name: w.name, text: w.text, more: w.id === 'classic' ? `Your main AI answers. ${w.with}` : !w.ready || w.provider === liveWith ? w.with : `Needs ${liveWith === 'openai' ? 'an OpenAI' : 'a Gemini'} key.` }));
    const callVoices = C.callVoicePicker(state), hasKey = !!state[`${liveWith}Key`];
    return [
      group('How we talk', null, null, cards('How we talk', ways, state.voiceMode ?? 'classic', (x) => act(`voicemode_${x}`), 'voicemode')),
      live ? group('Live call', `I always answer out loud, and you see the words too.${state.liveWatch ? ' I see your screen while the call lasts, about once a second. Passwords stay hidden.' : ''}`, null,
        el('div', { className: 'setting' }, el('span', { textContent: 'Talk with' }), picks('Talk with', [['gemini', 'Gemini'], ['openai', 'OpenAI']], liveWith, (x) => act(`liveprovider:${x}`), 'liveprovider')),
        el('p', { className: 'why wrap', textContent: "Gemini has a free tier, with limits. OpenAI is billed to your OpenAI account; a ChatGPT plan doesn't cover it." }),
        // The key goes on the AI models page: one saved here would also change the voice that reads aloud.
        hasKey ? null : el('p', { className: 'why wrap late', role: 'alert' }, `Live calls need ${liveWith === 'openai' ? 'an OpenAI' : 'a Gemini'} API key${calls ? '' : ', so we talk in Classic for now'}. `,
          link('Add it on the AI models page', () => openKey(liveWith), { k: 'live-key' })),
        hasKey && callVoices.groups[0].items.length ? select('Voice', 'callvoice', callVoices, act) : null,
        ...(calls ? typedRows(C) : []),
        hasKey && liveWith === 'gemini' ? opens('call', 'More call options',
          state.liveDuplex ? null : el('p', { className: 'sub', textContent: 'Which Gemini you talk to' }),
          state.liveDuplex ? null : el('p', { className: 'why wrap', textContent: `${C.callWords(state)} Not sure? Keep the recommended one.` }),
          state.liveDuplex ? null : cards('Which Gemini you talk to', C.callModels(state), state.liveModel, (x) => act(`livemodel:${x}`), 'livemodel'),
          toggle('Listen while I talk', `I keep hearing you while I speak. Uses another Gemini model${state.liveDuplex ? ', so there is none to pick here' : ''}. Best in English, about 5 free calls a day, and tasks can start a little later.`, !!state.liveDuplex, () => act('liveduplex'), 'liveduplex')) : null) : null,
      calls ? null : group('When I answer', null, null, ...answerRows(C, select)),
    ];
  }
  // With calls on, what they type has no voice of its own: it's read aloud in the call's, or not. Two voices from before
  // stay until they say so (the other one can be free, or another account's).
  function typedRows(C) {
    const on = state.replies === 'voice', two = on && !state.voiceSame, other = state.tts === 'gemini' ? state.geminiVoice : state.tts === 'mac' ? `the ${state.macName ?? 'Mac voice'}` : TTS_NAMES[state.tts];
    return [
      toggle('Also read aloud when you type', `When you type instead of calling, I write my answer. With this on, you hear it too${two ? '' : ', in the same voice'}.`, on, () => act(on ? 'replies:text' : C.aloudPick(state)), 'aloud'),
      two ? el('p', { className: 'why wrap' }, `My answers are still read aloud by ${other}. `, link('Use the call voice', () => act('output:same'), { k: 'onevoice' })) : null,
    ];
  }
  // Classic: text, or read aloud too; then the voice, and under More voice options its quality and the services' keys.
  function answerRows(C, select) {
    if (state.replies === 'voice') ui.aloud = false;
    const aloud = state.replies === 'voice' || !!ui.aloud, tts = TTS_NAMES[state.tts] ? state.tts : 'fish', local = tts === 'voicestudio', ready = local || !!state[`${tts}Key`];
    const addVoice = () => { ui.more.voice = true; render('more-voice'); };
    const say = (x) => {
      if (x === 'text') { ui.aloud = false; return state.replies === 'text' ? render('replies:text') : act('replies:text'); }
      const id = C.aloudPick(state);
      if (id) return act(id);
      ui.aloud = ui.more.voice = true; render('replies:voice');
    };
    const quality = tts === 'gemini' && ready ? (state.geminiModels ?? []).map((c) => ({ id: c.id, ...QUALITY[c.id] ?? { name: c.name }, more: `${geminiPrice(c)} with ${c.name}.` })) : [];
    const fish = tts === 'fish' && ready ? (state.fishModels ?? []).map((c) => ({ id: c.id, name: c.name, text: WHY_LONG[c.id], more: price(c) })) : [];
    return [
      cards('How I answer', [{ id: 'text', name: 'Show my answer as text' }, { id: 'voice', name: 'Show it and read it aloud' }], aloud ? 'voice' : 'text', say, 'replies'),
      aloud ? el('div', { className: 'reveal', 'data-anim': 'aloud' },
        select('Voice', 'answervoice', C.answerPicker(state), (v, box) => { if (v !== 'add:voice') return act(v); box.value = C.answerPicker(state).value; addVoice(); }),
        ready ? null : el('p', { className: 'why wrap late', role: 'alert' }, 'This voice needs a key. Add it below, or pick another voice.'),
        local ? el('div', { className: 'reveal', 'data-anim': 'studio' }, studioRow()) : null,
        opens('voice', 'More voice options',
          quality.length ? el('p', { className: 'sub', textContent: 'Voice quality' }) : null,
          quality.length ? cards('Voice quality', quality, state.geminiModel, (x) => act(`geminimodel:${x}`), 'geminimodel') : null,
          quality.length ? el('p', { className: 'why wrap', textContent: 'Billed to your Google AI Studio account, after its free tier.' }) : null,
          fish.length ? el('p', { className: 'sub', textContent: 'Fish Audio voice model' }) : null,
          fish.length ? cards('Fish Audio voice model', fish, state.fishModel, (x) => act(`fishmodel:${x}`), 'fishmodel') : null,
          fish.length && state.fishFree ? el('p', { className: 'why wrap late', textContent: "No credit left, so it's on Fish's free tier." }) : null,
          tts === 'mac' ? el('p', { className: 'why wrap', textContent: state.os === 'win' ? 'Add more voices in Windows: Settings → Time & language → Speech → Add voices. Then open this page again.' : 'Get more and better Mac voices in System Settings → Accessibility → Spoken Content → System Voice.' }) : null,
          local ? el('p', { className: 'sub', textContent: 'How much it speaks' }) : null,
          local ? picks('How much it speaks', [['short', 'Short'], ['medium', 'Medium'], ['full', 'Everything']], state.voice?.studioSpeak ?? 'short', (x) => act(`studiospeak_${x}`), 'studiospeak') : null,
          local ? el('p', { className: 'why wrap', textContent: 'VoiceStudio is slow. The full answer always shows as text.' }) : null,
          el('p', { className: 'sub', textContent: 'Voice services' }),
          el('p', { className: 'why wrap', textContent: 'When you save a key here, I switch to that voice.' }),
          ['gemini', 'openai', 'fish'].flatMap(keyRows))) : null,
    ];
  }
  // A voice service's key: where it is, and Add, Change or Remove with its field. Gemini and OpenAI can speak with the
  // key the AI already has (the AI models page), until the voice gets one of its own.
  const KEY_FOR = { gemini: '30 voices. Has a free tier.', openai: 'Ten voices. Billed to your OpenAI account.', fish: 'One expressive voice. Billed to your Fish Audio account.' };
  function keyRows(tts) {
    const T = TTS_NAMES[tts], hasKey = !!state[`${tts}Key`], shared = hasKey && !!state[`${tts}Shared`], a = tts === 'openai' ? 'an' : 'a';
    return [
      el('div', { className: 'setting' },
        el('span', {}, `${T} key`, el('small', { textContent: shared ? 'Shared with the AI models page' : hasKey ? `Saved in ${where()}` : KEY_FOR[tts] })),
        el('span', { className: 'row-btns' },
          link(ui.key === tts ? 'Cancel' : shared ? 'Use another' : hasKey ? 'Change' : 'Add', () => toggleKey(tts), { k: `addkey:${tts}`, aria: hasKey ? `Change the ${T} key` : `Add ${a} ${T} key` }),
          hasKey && !shared && ui.key !== tts ? armed('Remove', 'Confirm', `${tts}key-remove`, `${tts}key_remove`, `Remove the ${T} key`) : null)),
      keyForm(tts, T, (key) => send({ type: `panel_${tts}key`, key })),
    ];
  }
  // Which mic I listen on (from #59, by overspend1): automatic (the system's default, or on a Mac the built-in mic while
  // that's a Bluetooth headset, which would drop to call-quality sound), or one picked here, kept while it's unplugged.
  function micPicker(v) {
    if (!v.mics?.length) return null;
    const gone = v.mic && !v.mics.some((m) => m.id === v.mic);
    return el('div', { className: 'reveal', 'data-anim': 'mic' },
      el('p', { className: 'sub', textContent: 'Microphone' }),
      el('span', { className: 'px field select' },
        el('select', { 'aria-label': 'Microphone', 'data-k': 'mic', on: { change: (e) => act(`mic:${e.target.value}`) } },
          el('option', { value: '', textContent: v.micAuto ? `Automatic (${v.micAuto})` : 'Automatic', selected: !v.mic }),
          v.mics.map((m) => el('option', { value: m.id, textContent: m.name, selected: m.id === v.mic })),
          gone ? el('option', { value: v.mic, textContent: 'Picked mic (unplugged, using automatic)', selected: true }) : null)));
  }
  // The language I listen for (macOS). 'auto' follows the Mac's own languages; a locale id names one. langOnline: true when
  // Apple's servers recognise it (the audio leaves this Mac); null when unknown, which is what Arabic and Hebrew do today.
  const SPEAK_LANGS = [['auto', 'Automatic (my Mac\'s languages)'], ['en-US', 'English'], ['ar-SA', 'العربية · Arabic'], ['he-IL', 'עברית · Hebrew'],
    ['es-ES', 'Español · Spanish'], ['fr-FR', 'Français · French'], ['de-DE', 'Deutsch · German'], ['it-IT', 'Italiano · Italian'],
    ['pt-BR', 'Português · Portuguese'], ['ja-JP', '日本語 · Japanese'], ['ko-KR', '한국어 · Korean'], ['zh-CN', '中文 · Chinese'], ['hi-IN', 'हिन्दी · Hindi']];
  const SPEAK_ONLINE = 'This language goes to Apple\'s servers. Add it under Dictation in System Settings to keep it on this Mac.';
  // The Speak in select, shown on a Mac while voice control is on, with the online hint under it when it applies.
  function speakPicker(v) {
    const lang = v.lang ?? 'auto';
    const online = v.langOnline === true || (['ar-SA', 'he-IL'].includes(lang) && v.langOnline == null);
    return el('div', { className: 'reveal', 'data-anim': 'speakin' },
      el('p', { className: 'sub', textContent: 'Speak in' }),
      el('p', { className: 'why wrap', textContent: 'The language you talk to me in.' }),
      el('span', { className: 'px field select' },
        el('select', { 'aria-label': 'Language I speak', 'data-k': 'speechlang', on: { change: (e) => act(`speechlang:${e.target.value}`) } },
          SPEAK_LANGS.map(([code, label]) => el('option', { value: code, textContent: label, dir: 'auto', selected: code === lang })))),
      online ? el('p', { className: 'why wrap', role: 'status', textContent: SPEAK_ONLINE }) : null);
  }
  // Wayland: the commands to bind to keys in the desktop's settings (no app may hold its own shortcuts there).
  // A command shows only after copying it failed, so it can be copied by hand.
  const BIND_ROWS = [['talk', 'Talk to me'], ['summon', 'Show or hide me'], ['ask', 'Ask me'], ['list', 'Your list'], ['panel', 'This panel']];
  // Talking to me, and when the mic opens without a key.
  function listeningPage() {
    const v = state.voice;
    if (!v) return [group('Listening', 'Voice input isn’t available on this computer.', null)];
    const needs = (hint) => (v.on ? hint : 'Needs Voice control on');
    const tabs = [['talking', 'Talking'], ['handsfree', 'Hands-free']], t = pageTab('listening', tabs);
    const head = el('div', { className: 'mhead' }, tabRow('Listening', 'listen-panel', tabs, t, (id) => { ui.tabs.listening = id; }));
    return [head, tabPanel('listen-panel', t, t === 'talking'
      ? group(null, 'Speak instead of typing.', null,
        toggle('Voice control', v.download
          ? (v.download.status === 'downloading' ? `Downloading the voice model… ${v.download.pct}%` : v.download.status === 'error' ? 'The download failed' : `Needs a ${v.download.size} download`)
          : v.keys ? `Hold ${v.keys} to talk` : 'Press your talk shortcut to talk', v.on, () => act('voice'), 'voice'),
        v.download && v.download.status !== 'downloading' ? el('div', { className: 'links' }, link(v.download.status === 'error' ? 'Retry the download' : `Download (${v.download.size})`, () => act('voicedl'), { k: 'voicedl' })) : null,
        v.mac && v.on && v.keys ? el('div', { className: 'reveal', 'data-anim': 'tapsends' },
          el('p', { className: 'sub', textContent: 'When you tap to talk' }),
          el('p', { className: 'why wrap', textContent: v.tapSends ? 'Tap again to send. I listen for up to 3 minutes.' : 'I send when you stop. I wait longer if you’re in the middle of a sentence.' }),
          picks('When you tap to talk', [['off', 'Send when I stop'], ['on', 'Send when I tap again']], v.tapSends ? 'on' : 'off', (x) => act(`tapsends:${x}`), 'tapsends')) : null,
        micPicker(v),
        v.mac ? toggle('Mute Mac while talking', 'Other sounds go quiet while you talk', v.mute, () => act('mutetalk'), 'mutetalk') : null,
        v.mac && v.on ? speakPicker(v) : null)
      : group(null, 'When the mic opens without a key.', null,
        v.wake ? toggle('Hands-free conversation', needs(`Say “Hey ${v.wakeName || 'Jarvis'}” once, then just keep talking. Say “that’s all” when you’re done.`), v.handsFree, () => act(`handsfree:${v.handsFree ? 'off' : 'on'}`), 'handsfree') : null,
        v.wake ? el('p', { className: 'sub', textContent: 'Or set each part yourself' }) : null,
        toggle('Auto-listen', needs(v.listenEvery ? 'Mic opens after every spoken reply.' : 'Mic opens when I ask you something.'), v.autoListen, () => act('autolisten'), 'autolisten'),
        v.autoListen && v.listenChoices ? el('div', { className: 'reveal', 'data-anim': 'listen-more' },
          toggle('After every reply', needs('Not just questions, so you can keep talking.'), v.listenEvery, () => act('listenevery'), 'listenevery'),
          el('p', { className: 'sub', textContent: 'Mic waits for you' }),
          picks('Mic waits for you', v.listenChoices.map((s) => [String(s), `${s} s`]), String(v.listenSecs), (x) => act(`listensecs:${x}`), 'listensecs')) : null,
        toggle('Listen after reminders', needs('Mic opens after a reminder, so you can say “snooze 10 minutes”.'), v.snoozeListen, () => act('snoozelisten'), 'snoozelisten'),
        v.wake ? toggle('Wake word', needs(`Say “Hey ${v.wakeName || 'Jarvis'}” to talk. Mic stays on.`), v.wakeWord, () => act('wakeword'), 'wakeword') : null,
        v.wake ? el('div', { className: 'setting' }, el('span', {}, 'Wake word name', el('small', { textContent: `Hey ${v.wakeName || 'Jarvis'}` })),
          link('Change', () => act('wakename'), { k: 'wakename', aria: 'Change the wake word name' })) : null))];
  }
  // The keys that work from anywhere. On Wayland no app may hold its own, so it lists the commands to bind instead.
  const SHORTCUT_LABELS = { summon: 'Show or hide me', snap: 'Ask about an area', list: 'Your list' };
  function shortcutsPage() {
    const b = state.bind, sc = state.shortcuts, w = state.writeKeys;
    if (b) {
      return [group('Shortcuts', 'Add these as custom shortcuts in your keyboard settings, with any keys you like.', null,
        BIND_ROWS.filter(([k]) => b[k]).map(([k, label]) => el('div', { className: 'setting' },
          el('span', {}, label, ui.bindShown.has(k) ? el('small', { className: 'cmd', textContent: b[k] }) : null),
          link('Copy', () => send({ type: 'copy_bind', which: k }), { k: `bind-${k}`, aria: `Copy the command for ${label.toLowerCase()}` }))))];
    }
    if (!sc) return [group('Shortcuts', 'This computer doesn’t allow shortcuts that work from anywhere.', null)];
    return [
      sc.talk ? group('Talk', 'Hold two keys to talk. Tap them to talk hands-free.', null,
        picks('Talk keys', sc.talk.pairs, sc.talk.value, (x) => act(`talk:${x}`), 'talk',
          Object.fromEntries(sc.talk.pairs.map(([id, keys]) => [id, `Hold ${keys} to talk. If they’re your typing keys, the two swap.`])))) : null,
      sc.highlight ? group('Highlight', 'Hold two keys and move the cursor round something to show me.', null,
        el('div', { className: 'setting' }, el('span', {}, sc.highlight.words ?? 'Off',
          el('small', { className: 'wrap', textContent: sc.highlight.note })))) : null,
      w ? group('Type to me', 'Tap two keys together to open a text box by the cursor.', null,
        picks('Type-to-ask keys', [...w.pairs, ['off', 'Off']], w.value, (x) => act(`write:${x}`), 'write',
          Object.fromEntries([...w.pairs.map(([id, keys]) => [id, `Tap ${keys} together, anywhere, to type to me.`]),
            ['off', 'No tap opens the text box, so the keys stay free for other apps. You can still type to me on Home.']]))) : null,
      group('Other keys', 'Press Change, then the new keys. Esc cancels.', null,
        sc.keys.map(({ id, words }) => {
          const rec = ui.rec === id, label = SHORTCUT_LABELS[id] ?? id;
          return el('div', { className: `setting${rec ? ' recording' : ''}` },
            el('span', {}, label, el('small', { textContent: rec ? 'Press the new keys…' : words, 'aria-live': rec ? 'polite' : null })),
            link(rec ? 'Cancel' : 'Change', () => { ui.rec = rec ? null : id; render(`rec-${id}`); }, { k: `rec-${id}`, aria: rec ? `Stop changing the keys for ${label.toLowerCase()}` : `Change the keys for ${label.toLowerCase()}` }));
        })),
    ];
  }
  // Things I do on my own through the day.
  function routinesTab() {
    const f = state.focus, mt = state.meetings;
    return { body: [
      group(null, 'Things I do on my own through the day.', null,
        mt ? toggle('Meeting alerts', mt.asking ? 'macOS is asking whether I may see your calendar. Choose Allow Full Access.' : 'Before anything in your calendar with a start time, I tell you and show a card. No AI sees your calendar.', mt.on, () => act('meetingalerts'), 'meetingalerts') : null,
        mt?.denied ? el('div', { className: 'setting', role: 'status' }, el('span', {}, 'I can’t see your calendar', el('small', { className: 'wrap', textContent: `In System Settings, under Calendars, give Jarvis full access. ${mt.on ? 'The alerts then go on by themselves.' : 'Then switch this on again.'}` })), link('Open settings', () => act('calendaraccess'), { k: 'calendaraccess', aria: 'Open the calendar permission in System Settings' })) : null,
        mt?.on ? el('div', { className: 'setting' }, el('span', { textContent: 'Tell me this long before' }), picks('Tell me this long before', mt.leads.map((n) => [String(n), `${n} min`]), String(mt.lead), (x) => act(`meetinglead:${x}`), 'meetinglead')) : null,
        state.brief ? toggle('Morning briefing', 'The first time you talk to me each day, I start with what’s due.', state.brief.on, () => act('morningbrief'), 'morningbrief') : null,
        state.brief?.on && state.brief.canTodoist ? toggle('Include Todoist', 'I read your Todoist window (opening it if needed). Stay signed in.', state.brief.todoist, () => act('brieftodoist'), 'brieftodoist') : null,
        f ? el('div', { className: 'setting' },
          el('span', {}, f.until ? 'Focus block running' : 'Focus distractions',
            el('small', { className: 'wrap', textContent: f.until ? `Until ${new Date(f.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}${f.task ? ` · ${f.task}` : ''}` : `Say “focus for 30 minutes”. I watch for: ${f.list.slice(0, 4).join(', ')}${f.list.length > 4 ? '…' : ''}` })),
          f.until ? link('Stop', () => act('focusstop'), { k: 'focusstop', aria: 'Stop the focus block' }) : link('Edit', () => act('distractions'), { k: 'distractions', aria: 'Edit the distraction list' })) : null),
      jobGroup(),
    ] };
  }
  // Work an agent does at set times. They're made by asking (schedule_job); here they're run, paused or removed.
  function jobGroup() {
    const jobs = state.jobs ?? [];
    return group('Scheduled jobs', 'Work an agent does for you at set times. Ask me to schedule one.', jobs.length || null,
      jobs.length ? el('ul', { className: 'list', 'aria-label': 'Scheduled jobs' }, jobs.map((j) => el('li', { className: 'item mem' },
        el('span', { className: 'text', dir: 'auto', title: j.title }, j.title,
          el('small', { textContent: `${j.next}${j.repeat ? ` · ↻ ${j.repeat}` : ''}` }),
          j.last ? el('small', { className: j.bad ? 'late' : '', textContent: j.last, title: j.last }) : null),
        el('span', { className: 'row-btns' },
          link('Run now', () => act(`job:run:${j.id}`), { k: `job:run:${j.id}`, aria: `Run ${j.title} now` }),
          link(j.paused ? 'Resume' : 'Pause', () => act(`job:${j.paused ? 'resume' : 'pause'}:${j.id}`), { k: `job:pause:${j.id}`, aria: `${j.paused ? 'Resume' : 'Pause'} ${j.title}` }),
          armed('Remove', 'Confirm', `job:remove:${j.id}`, `job:remove:${j.id}`, `Remove ${j.title}`))))) : el('p', { className: 'empty', textContent: 'No scheduled jobs yet.' }));
  }
  // Apps and services I use through their MCP servers. They're added by asking me (I find the server, ask before
  // connecting, and take any key in the chat input); here they're switched off, signed in to or removed.
  const CONN_STATE = { connected: (x) => `Connected · ${x.toolCount} tool${x.toolCount === 1 ? '' : 's'}`, 'needs-login': () => 'Needs sign-in', 'needs-key': (x) => `Needs a key${x.error ? ` (${x.error.replace(/^needs /, '')})` : ''}`,
    error: (x) => `Not working: ${x.error ?? 'no answer'}`, off: () => 'Off', connecting: () => 'Connecting…', idle: () => 'Not connected yet' };
  function connectionsTab() {
    const list = state.connections ?? [];
    const { box, nav } = paged('connections', list, (x) => {
      const bad = x.state === 'error' || x.state === 'needs-key' || x.state === 'needs-login';
      return el('li', { className: 'acct' }, el('div', { className: 'setting' },
        el('span', { id: `lbl-mcp-${x.name}` }, el('span', { className: 'acct-name' }, x.name, x.state === 'connected' ? el('span', { className: 'led on', role: 'img', 'aria-label': 'Connected', 'data-tip': 'Connected' }) : null),
          el('small', { className: bad ? 'late' : '', textContent: (CONN_STATE[x.state] ?? CONN_STATE.idle)(x), title: x.where })),
        el('span', { className: 'row-btns' },
          x.state === 'needs-login' ? link('Sign in', () => act(`mcp:login:${x.name}`, true), { k: `mcp:login:${x.name}`, aria: `Sign in to ${x.name}` }) : null,
          armed('Remove', 'Confirm', `mcp:remove:${x.name}`, `mcp:remove:${x.name}`, `Remove the ${x.name} connection and its keys`),
          el('button', { className: 'px switch', type: 'button', role: 'switch', 'aria-checked': String(!!x.enabled), 'aria-labelledby': `lbl-mcp-${x.name}`, 'data-k': `mcp:sw:${x.name}`,
            on: { click: () => act(`mcp:${x.enabled ? 'off' : 'on'}:${x.name}`) } }))));
    }, { label: 'Connections', empty: 'No apps connected yet.' });
    return {
      body: [group(null, 'Apps like Linear and Notion I can use for you.', null), el('div', { className: 'group paged' }, box), outsideGroup()],
      foot: foot(btn('Connect an app', () => act('askconnect', true), { k: 'askconnect' }), nav),
    };
  }
  // The other way round: AI apps on this computer that may use me (agent/src/connections/outside.mjs).
  function outsideGroup() {
    const o = state.outside;
    if (!o) return null;
    const copy = (id, name) => link(name, () => act(`outside:copy:${id}`), { k: `outside:copy:${id}`, aria: `Copy the setup for ${name}` });
    return el('div', { className: 'group' },
      toggle('Let other AI apps use Jarvis', !o.on ? 'Off. Apps like Claude Code can’t reach me.' : !o.running ? 'Not running. Switch it off and on again.'
        : o.clients.length ? `Allowed now: ${o.clients.join(', ')}.` : 'On. I ask you about each app the first time.', o.on, () => act(`outside:${o.on ? 'off' : 'on'}`), 'outside'),
      o.on ? el('div', { className: 'setting' },
        el('span', {}, 'Copy the setup for', el('small', { className: 'wrap', textContent: 'Paste it in a terminal, or in mcp.json for Cursor. They can’t change the mode or answer for you.' })),
        el('span', { className: 'row-btns' }, copy('claude', 'Claude Code'), copy('codex', 'Codex'), copy('cursor', 'Cursor'))) : null);
  }
  // ---------------------------------------------------------------- Phone
  // The phone remote (the sidecar's phone/): off until switched on; then a QR code links a phone, linked phones are
  // listed with Remove, and phone taps only click once "Let phone taps click" is on.
  function phonePage() {
    const p = state.phone ?? { enabled: false, devices: [] }, devices = p.devices ?? [];
    // On, running, nothing linked and no code showing: make one, once per visit to the page.
    if (p.enabled && p.running && !p.pairing && !devices.length && !ui.phoneCode) { ui.phoneCode = true; act('phone:code'); }
    const when = (at) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    const seen = (at) => { const a = ago(at); return a === 'now' ? 'just now' : /[mh]$/.test(a) ? `${a} ago` : `on ${a}`; };
    return [
      group('Phone', 'Ask me, talk to me and see your screen from your phone, on the same Wi-Fi.', null,
        toggle('Phone remote', !p.enabled ? 'Off. Nothing listens until you switch it on.' : p.running ? `On at ${p.address}${p.connected ? `, ${p.connected} connected now` : ''}` : 'Not running', p.enabled, () => act(`phone:${p.enabled ? 'off' : 'on'}`), 'phone'),
        p.enabled ? el('p', { className: 'why wrap', textContent: state.phoneNotesBy === 'this Mac' ? 'Voice notes from your phone are turned into words on this Mac.' : state.phoneNotesBy ? `Voice notes from your phone are turned into words by ${state.phoneNotesBy}.` : 'Voice notes need a Gemini or OpenAI key. Typing works without one.' }) : null,
        p.error ? el('p', { className: 'bad-line', role: 'alert', textContent: p.error }) : null,
        p.enabled ? toggle('Let phone taps click', ['guide', 'dry-run'].includes(state.mode) ? 'Off for now: Jarvis is in a mode that never clicks.' : 'Touching the screen view on your phone works this computer: clicking, scrolling and typing.', p.taps, () => act(`phone:taps:${p.taps ? 'off' : 'on'}`), 'phone-taps') : null,
        p.enabled ? starterLine(p.starter) : null),
      p.enabled && p.running ? phonePair(p) : null,
      devices.length ? group('Linked phones', null, devices.length, el('ul', { className: 'list' }, devices.map((d) => el('li', { className: 'acct' }, el('div', { className: 'setting' },
        el('span', {}, d.name, el('small', { textContent: `Linked ${when(d.pairedAt)}. Last seen ${seen(d.lastSeen)}.` })),
        armed('Remove', 'Confirm', `phone:remove:${d.id}`, `phone:remove:${d.id}`, `Remove ${d.name}: it stops working at once`)))))) : null,
    ];
  }
  /** Whether the phone can start Jarvis while it is closed: macOS lists what does that under Login Items. */
  function starterLine(s) {
    if (!s?.supported) return null;
    if (s.on) return el('p', { className: 'why wrap', textContent: 'When I am closed, a linked phone can start me again, as long as this Mac is awake and you are signed in.' });
    return el('div', { className: 'links' }, el('p', { className: 'why wrap', textContent: 'A phone can’t start me while I am closed. To allow it, switch Jarvis on in System Settings, under Login Items.' }),
      link('Open Login Items', () => act('phone:login'), { k: 'phone:login' }));
  }
  function phonePair(p) {
    if (!p.pairing) return group('Link a phone', null, null, el('div', { className: 'links' }, link('Show a code to scan', () => act('phone:code'), { k: 'phone:code' })));
    const by = ui.phoneNumber && p.pairing.byNumber ? p.pairing.byNumber : p.pairing;
    const qr = el('div', { className: 'qr', role: 'img', 'aria-label': `QR code to link a phone: ${by.url}` });
    qr.innerHTML = by.qr; // made by the sidecar (the qrcode package), never from the network
    const until = new Date(p.pairing.expiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return group('Link a phone', null, null,
      el('div', { className: 'qrrow' }, qr, el('ol', { className: 'steps' },
        el('li', { textContent: "Point your phone's camera at the code and open the link." }),
        el('li', { textContent: "The first time, your phone warns the connection isn't private. That's expected: this computer made its own certificate. Tap Show Details, then Visit Website (on Android: Advanced, then Proceed)." }),
        el('li', { textContent: 'Tap Link this phone. To keep it handy, add the page to your Home Screen.' }))),
      el('p', { className: 'hint', textContent: `No camera? Open ${by.url.split('/?')[0]} on the phone and type the code ${p.pairing.code}. It works until ${until}.` }),
      el('div', { className: 'links' }, link('New code', () => act('phone:code'), { k: 'phone:code' }),
        p.pairing.byNumber ? link(ui.phoneNumber ? 'Back to the first code' : 'Page keeps loading? Try another code', () => { ui.phoneNumber = !ui.phoneNumber; render(); }, { k: 'phone:number' }) : null));
  }
  // What I may do, and when I start.
  function generalPage() {
    return [
      group('General', 'What I may do, and when I start.', null,
        toggle('Sound effects', null, state.sound, () => act('sound'), 'sound'),
        state.notch != null ? group('Where I appear', 'Beside your cursor, or from the top of the screen.', null,
          picks('Where I appear', [['off', 'Beside the cursor'], ['drop', 'Capsule'], ...(state.notchReal ? [['spread', 'Notch']] : [])], state.notch, (x) => act(`notch_${x}`), 'notch',
            { off: 'Everything beside your cursor, as usual.', spread: 'Everything in the notch, widening sideways.', drop: state.notchReal ? 'Everything in a capsule that drops from the notch.' : 'Everything in a capsule at the top of the screen.' })) : null,
        state.gameMode != null ? toggle('Game mode', 'In a fullscreen game, I move to a panel at the edge of the screen.', state.gameMode, () => act('gamemode'), 'gamemode') : null,
        toggle('Allow file edits and commands', 'Clicking and typing in apps goes by the mode, not by this.', state.actions, () => act('actions'), 'actions'),
        state.actions ? toggle('Skip Allow prompts', `Go ahead without most questions, also when a step needs your mouse. ${state.os === 'mac' ? 'Deleting in Outlook, Mail, Gmail, Notes and Finder goes ahead when it can be undone. ' : ''}I still ask before I send, pay, quit, delete for good or type a password.`, state.skipAllow, () => act('skipallow'), 'skipallow') : null,
        state.steadyPointer != null ? toggle('Steady pointer', 'For a head pointer, eye tracker or joystick. In Drive mode, small drift no longer pauses me. A real move still does.', state.steadyPointer, () => act('steadypointer'), 'steadypointer') : null,
        state.learnSkills != null ? toggle('Learn skills', 'After a long task that worked, I keep the how-to for next time.', state.learnSkills, () => act('learnskills'), 'learnskills') : null,
        state.lately != null ? toggle('Know what you were just doing', 'With a question, I also get the names and pages of what was in front in the last 10 minutes. Not in Private mode, and never from hidden apps. Off forgets it at once.', state.lately, () => act('lately'), 'lately') : null,
        state.camera != null ? toggle('Use the camera', 'Only when you ask, like “what am I holding?”. The light beside the camera shows when it’s on. I don’t save the pictures.', state.camera, () => act('camera'), 'camera') : null,
        state.shareTalk != null ? toggle('Calls and chats share what we said', 'After a call I keep a short summary for the chat, and a new call knows the latest of today’s chat.', state.shareTalk, () => act('sharetalk'), 'sharetalk') : null,
        state.login ? toggle('Open at login', null, state.login.on, () => act('login'), 'login') : null,
        state.sync ? el('div', { className: 'setting' },
          el('span', {}, 'Sync memory', el('small', { title: state.sync.dir, textContent: !state.sync.dir ? 'Share reminders and memory with your other computer' : state.sync.error ? `Not syncing: ${state.sync.error}` : `Via ${state.sync.dir.split(/[\\/]/).filter(Boolean).pop()}${state.sync.at ? ` · ${new Date(state.sync.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}` })),
          state.sync.dir ? [state.sync.paused ? link('Sync anyway', () => act('syncallow'), { k: 'syncallow', danger: true, aria: 'Sync anyway, removing those items on every computer' }) : null,
            link('Stop', () => act('syncstop'), { k: 'syncstop', aria: 'Stop syncing memory' })] : link('Set up', () => act('syncsetup'), { k: 'syncsetup', aria: 'Set up memory sync' })) : null),
      alwaysGroup(),
      hiddenGroup(),
      // Help (it was on the About page): the setup guide, the logs and a diagnostics file to send.
      group('Help', null, null,
        el('div', { className: 'links' },
          link('Show me around', showAround, { k: 'tour' }),
          link('Setup guide', () => act('setup', true), { k: 'setup' }),
          link('Show logs', () => act('logs'), { k: 'logs' }),
          link('Save diagnostics', () => act('diagnostics'), { k: 'diagnostics', aria: 'Save a diagnostics file to send when something goes wrong' }),
          // Only once there is one: the latest error anyone saw, in full, for pasting into a report.
          state.problem ? link('Copy last error', copyProblem, { k: 'copy-problem' }) : null,
          // "Test clicking and typing" (agent/src/practice): eleven exercises on a page of its own (14 in Drive), and how each went.
          !state.practice ? null : state.practice.running ? link('Stop the test', () => act('practice:stop'), { k: 'practice' })
            : link('Test clicking and typing', () => act('practice'), { k: 'practice', aria: 'Test clicking and typing. Opens a page in your browser and takes about a minute' })),
        practiceList()),
      aboutGroup(),
    ];
  }
  const WENT = { worked: 'worked', failed: "didn't work", false: "didn't work, and I didn't notice" };
  function practiceList() {
    const p = state.practice;
    if (!p) return null;
    return el('div', { className: 'practice', role: 'status' },
      p.running || p.note ? el('p', { textContent: p.running ? 'Testing. Leave the mouse and keyboard alone for a minute.' : p.note }) : null,
      p.rows.length ? el('ul', {}, p.rows.map((r) => el('li', { className: r.result === 'worked' ? '' : 'bad', textContent: `${r.label}: ${WENT[r.result]}` }))) : null);
  }
  // Where they pressed "Always allow here" on a question; each can be taken back.
  function alwaysGroup() {
    const list = state.alwaysAllow ?? [];
    if (!list.length) return null;
    return group('Always allowed', 'You picked “Always allow here” for these, so I no longer ask.', list.length,
      list.map((a, i) => { const what = `${a.kind === 'send' ? 'Sending' : 'Deleting'} in ${a.name}`; return el('div', { className: 'setting' }, el('span', { dir: 'auto', textContent: what }), link('Ask again', () => act(`askagain:${i}`), { k: `askagain:${i}`, aria: `Ask me again: ${what}` })); }));
  }
  // Apps I never see, read or click (macOS). Only open apps can be picked, so the list says so.
  function hiddenGroup() {
    const h = state.hidden;
    if (!h) return null;
    return group('Hidden apps', 'I never read or click in these, and they are blacked out of every picture.', h.apps.length || null,
      h.apps.map((a) => el('div', { className: 'setting' }, el('span', { dir: 'auto', textContent: a.name }), link('Show again', () => act(`unhide:${a.id}`), { k: `unhide:${a.id}`, aria: `Let me see ${a.name} again` }))),
      el('div', { className: 'setting' },
        el('span', {}, 'Hide an app', el('small', { className: 'wrap', textContent: 'It has to be open to be in the list. To hide one website, open it in Safari and choose File, Add to Dock: that makes it an app of its own.' })),
        el('span', { className: 'px field select' }, el('select', { 'aria-label': 'Hide an app', 'data-k': 'hide', disabled: !h.open.length, on: { change: (e) => e.target.value && act(`hide:${e.target.value}`) } },
          el('option', { value: '', textContent: h.open.length ? 'Pick an app' : 'No other app open', selected: true }),
          h.open.map((a) => el('option', { value: a.id, textContent: a.name }))))));
  }
  // The version with its update button, and Quit: here and not beside the window's Close, which only hides the panel.
  function aboutGroup() {
    const u = state.update, [label, aria, kind, off] = updateLook();
    const failed = u.result && !u.result.ok && !u.available && !u.checking;
    return group('Version and quitting', null, null,
      el('div', { className: 'setting' }, el('span', {}, `Jarvis ${state.version}`, failed ? el('small', { className: 'wrap late', textContent: u.result.error ?? "Couldn't check for updates." }) : null),
        btn(label, updateNow, { kind: `${kind} mini`, k: 'update', disabled: off, aria })),
      el('div', { className: 'setting' }, el('span', {}, 'Quit Jarvis', el('small', { className: 'wrap', textContent: 'Turns me off until you open me again. Closing this window only hides it.' })),
        armed('Quit', 'Confirm', 'quit', 'quit', 'Quit Jarvis')));
  }
  // ---------------------------------------------------------------- Second brain
  // A folder of their notes the chat works from (secondbrain.mjs): an existing one, its locations found by name and
  // any of them chosen by hand, or a new one made from a parent folder and a name. The sidecar checks every path
  // (inside the home folder) and says what's there; folders are chosen in the system's dialog (pick_folder, main.rs).
  const SB_LOCS = [
    ['root', 'Root', 'Its rules (AGENTS.md); relative file paths start here'],
    ['raw', 'Raw evidence', 'Unedited proof: I read it, never change it', '_raw'],
    ['context', 'Context (wiki)', 'Summarised memory, words only', '_context'],
    ['research', 'Research', 'Write-ups built from the context', '_research'],
    ['projects', 'Projects', 'Each one self-contained', 'projects'],
    ['agents', 'Agents folder', 'Its skills/ folder is listed beside your skills', '.agents'],
  ];
  const SB_STATUS = { found: 'Found', missing: 'Missing', 'will create': 'Will create' };
  const sepOf = (p) => (/^[a-z]:\\/i.test(p) || (p.includes('\\') && !p.includes('/')) ? '\\' : '/');
  const joinPath = (dir, name) => (dir && name ? `${dir.replace(/[\\/]+$/, '')}${sepOf(dir)}${name}` : '');
  // The page's own copy of what's being set: the mode, the locations typed or found, the ones chosen by hand (never
  // refilled), the new one's parent and name, and the sidecar's last check (seq: only the latest answer counts).
  function sbInit() {
    const b = state.secondBrain ?? {}, saved = b.saved ?? {}, using = b.using ?? {};
    const form = Object.fromEntries(SB_LOCS.map(([k]) => [k, saved[k] || using[k] || '']));
    // A new one starts as ~/Desktop/<First> OS (the sidecar's name for it, the setup guide's default too); both can be changed.
    ui.sb = { savedKey: JSON.stringify(b.saved ?? null), mode: 'existing', form, over: new Set(SB_LOCS.map(([k]) => k).filter((k) => k !== 'root' && saved[k])), parent: b.home ? joinPath(b.home, 'Desktop') : '', name: b.name || 'Second Brain', status: null, found: {}, seq: 0, fill: false };
    if (form.root) sbCheck();
  }
  function sbCheck(fill = false) {
    const sb = ui.sb;
    sb.seq += 1; if (fill) sb.fill = true;
    send({ type: 'secondbrain', op: 'check', mode: sb.mode, form: sb.form, seq: sb.seq });
  }
  // Create: root is parent + name, and each location not chosen by hand is its default name in it.
  function sbDefaults() {
    const sb = ui.sb, root = joinPath(sb.parent, sb.name.trim());
    sb.form.root = root;
    for (const [k, , , name] of SB_LOCS) if (k !== 'root' && !sb.over.has(k)) sb.form[k] = root ? joinPath(root, name) : '';
  }
  function sbMode(m) {
    const sb = ui.sb;
    if (sb.mode === m) return;
    sb.mode = m; sb.over.clear(); sb.status = null;
    if (m === 'create') sbDefaults(); else { const b = state.secondBrain ?? {}; for (const [k] of SB_LOCS) sb.form[k] = b.saved?.[k] || b.using?.[k] || ''; }
    render(`sbmode:${m}`);
    if (sb.form.root) sbCheck(m === 'existing');
  }
  const pickFor = (title, start) => invoke('pick_folder', { title, start: start || state.secondBrain?.using?.root || null }).catch(() => null);
  async function sbChoose(k) {
    const sb = ui.sb, label = SB_LOCS.find(([x]) => x === k)[1];
    const dir = await pickFor(k === 'root' ? 'Choose your second brain folder' : `Choose the ${label.toLowerCase()} folder`, sb.form[k] || sb.form.root);
    if (!dir) return;
    sb.form[k] = dir;
    if (k === 'root') { for (const [x] of SB_LOCS) if (x !== 'root' && !sb.over.has(x)) sb.form[x] = ''; } else sb.over.add(k);
    render(`sbpick:${k}`); sbCheck(k === 'root');
  }
  async function sbParent() {
    const dir = await pickFor('Choose where to make your second brain', ui.sb.parent);
    if (!dir) return;
    ui.sb.parent = dir; sbDefaults(); render('sbparent'); sbCheck();
  }
  // Back to what's found in the root (existing) or the default name (create).
  function sbAuto(k) {
    const sb = ui.sb;
    sb.over.delete(k);
    if (sb.mode === 'create') sbDefaults(); else sb.form[k] = sb.found?.[k] || '';
    render(`sbpick:${k}`); sbCheck();
  }
  let sbTimer = 0;
  function onBrain(m) {
    const sb = ui.sb;
    if (!sb) return;
    if (m.op === 'created') { ui.sb = null; return; } // the new state brings it in as the one in use
    if (m.op !== 'check' || m.seq !== sb.seq) return;
    sb.status = m.status; sb.found = m.found ?? {};
    if (sb.fill && sb.mode === 'existing') {
      sb.fill = false;
      for (const [k] of SB_LOCS) if (k !== 'root' && !sb.over.has(k)) sb.form[k] = sb.found[k] || '';
      return sbCheck();
    }
    if (tab === 'secondbrain') render();
  }
  function sbRow(k, label, hint) {
    const sb = ui.sb, st = sb.status?.[k], p = sb.form[k];
    const create = sb.mode === 'create', over = sb.over.has(k);
    const line = !p ? (k === 'root' ? (create ? 'Choose a parent folder and a name' : 'Choose a folder') : create ? 'Not made' : 'None found in the root. I look again at each new chat.')
      : st ? (st.status === 'bad' ? st.why : `${SB_STATUS[st.status] ?? ''}${over ? ' · chosen by hand' : ''}`) : 'Checking…';
    const bad = st && p && (st.status === 'bad' || st.status === 'missing');
    return el('div', { className: 'setting' },
      el('span', { id: `lbl-sb-${k}` }, label, el('small', { title: p || hint, textContent: p || hint }),
        el('small', { className: `wrap${bad ? ' late' : st?.status === 'found' || st?.status === 'will create' ? ' ok' : ''}`, textContent: line }),
        st?.warn && p ? el('small', { className: 'wrap late', textContent: st.warn }) : null),
      el('span', { className: 'links' },
        over ? link(create ? 'Default' : 'Auto', () => sbAuto(k), { k: `sbauto:${k}`, aria: `${label}: back to ${create ? 'the default name' : 'what is found in the root'}` }) : null,
        create && k === 'root' ? null : link('Choose folder…', () => sbChoose(k), { k: `sbpick:${k}`, aria: `Choose the ${label} folder` })));
  }
  function secondBrainPage() {
    // Saved, cleared or made (the saved setting changed): start again from it.
    if (!ui.sb || ui.sb.savedKey !== JSON.stringify(state.secondBrain?.saved ?? null)) sbInit();
    const sb = ui.sb, b = state.secondBrain ?? {}, create = sb.mode === 'create';
    const nameField = el('span', { className: 'px field' }, el('input', {
      id: 'sb-name', value: sb.name, placeholder: 'Second brain', 'aria-label': 'Name of the new second brain folder', type: 'text', autocomplete: 'off', spellcheck: false, maxLength: 80,
      on: { input: (e) => { sb.name = e.target.value.replace(/[\\/:]/g, ''); sbDefaults(); clearTimeout(sbTimer); sbTimer = setTimeout(() => sbCheck(), 250); } } }));
    const using = b.using?.root;
    const save = () => send({ type: 'secondbrain', op: create ? 'create' : 'save', form: sb.form });
    return [
      group('Second brain', 'A folder of your notes I work from: its rules, files and skills.', null,
        el('div', { className: 'setting' },
          el('span', {}, 'In use', el('small', { title: using || '', textContent: using || (b.missing ? `Can't find ${b.saved?.root}` : 'None yet') }),
            b.found?.length ? el('small', { className: 'wrap', textContent: `Found: ${b.found.join(', ')}` }) : null),
          b.saved ? link('Clear', () => act('secondbrainclear'), { k: 'secondbrainclear', aria: 'Stop using the second brain folder' }) : null),
        picks('How to start', [['existing', 'Use an existing folder'], ['create', 'Create a new one']], sb.mode, sbMode, 'sbmode',
          { existing: 'Choose its folder; I find the rest by name.', create: 'Pick where and a name; I make the folders and starter files.' })),
      create ? group('New one', 'Made with AGENTS.md and the index files. Nothing there already is written over.', null,
        el('div', { className: 'setting' },
          el('span', {}, 'Parent folder', el('small', { title: sb.parent, textContent: sb.parent || 'Where to make it' })),
          link('Choose folder…', sbParent, { k: 'sbparent', aria: 'Choose the folder to make the second brain in' })),
        el('div', { className: 'keyform' }, nameField)) : null,
      group('Locations', 'Outside the root is fine while it is in your home folder.', null, SB_LOCS.map(([k, label, hint]) => sbRow(k, label, hint))),
      foot(el('span', { className: 'links' },
        btn(create ? 'Create' : 'Save', save, { k: 'sbsave', kind: 'primary', disabled: !sb.form.root || SB_LOCS.some(([k]) => sb.status?.[k]?.status === 'bad') })), null),
    ];
  }
  // ---------------------------------------------------------------- What's new
  // One change per row, from whatsnew.json (written with each commit): this update's first, lit, then the rest.
  // This update: everything since the version they updated from (whatsNewFrom), else this version's own.
  let news = null;
  fetch('whatsnew.json').then((r) => r.json()).then((d) => { news = Array.isArray(d?.updates) ? d.updates : []; })
    .catch(() => { news = []; }).finally(() => { if (state && tab === 'whatsnew') render(); });
  const KIND = { new: 'New', improved: 'Improved', fixed: 'Fixed', removed: 'Removed' };
  const later = (a, b) => {
    const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
    return false;
  };
  function whatsNewPage() {
    if (!news) return [];
    const from = state.whatsNewFrom, now = state.version;
    const fresh = (u) => u.version == null || (from ? later(u.version, from) && !later(u.version, now) : u.version === now);
    const all = news.flatMap((u) => (u.items ?? []).map((it) => ({ ...it, version: u.version, date: u.date, fresh: fresh(u) })));
    all.sort((a, b) => b.fresh - a.fresh);
    const lit = all.filter((r) => r.fresh).length;
    const day = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    const { box, nav } = paged('whatsnew', all, (r) => el('li', { className: `item wn${r.fresh ? ' fresh' : ''}` },
        el('div', { className: 'wn-top' },
          el('span', { className: 'wn-title', textContent: r.title }),
          el('span', { className: `wn-kind k-${r.kind}`, textContent: KIND[r.kind] ?? r.kind })),
        el('span', { className: 'wn-date', textContent: `${day(r.date)} · ${r.version ? `v${r.version}` : 'Not out yet'}` }),
        el('p', { className: 'wn-text', textContent: r.text }),
        r.fresh ? el('span', { className: 'sr-only', textContent: 'In this update.' }) : null),
    { label: "What's new", empty: 'Nothing here yet.' });
    return [
      el('div', { className: 'group paged' }, el('div', { className: 'ghead' },
        el('h2', {}, "What's new", el('span', { className: 'n', textContent: `v${now}` })),
        el('p', { textContent: lit ? `The lit ${lit === 1 ? 'one is' : `${lit} are`} what's new in this update.` : 'Everything I changed lately, newest first.' })), box),
      foot(null, nav),
    ];
  }

  // ---------------------------------------------------------------- render
  const PANES = { home: () => [], features: featuresPage, activity, speaking: speakingPage, listening: listeningPage, shortcuts: shortcutsPage, phone: phonePage, model: modelPage, memory, abilities: abilitiesPage, secondbrain: secondBrainPage, appearance: appearancePage, general: generalPage, whatsnew: whatsNewPage };
  // What each page is for, on top of it. The pages left out say it in their own first section.
  const TITLES = {
    features: ['What I can do', 'Try it puts the words in your ask field on Home, where you can change them first.'],
    activity: ['Recent', 'What you asked and what I did, newest first.'],
    speaking: ['Speaking', 'How I answer you, and the voice I use.'],
    listening: ['Listening', 'How I hear you, and when the microphone opens.'],
    shortcuts: ['Shortcuts', 'Keys that reach me from any app.'],
    model: ['AI models', 'Which AI does what, and the accounts they use.'],
    memory: ['Memory', 'What I know about you and what you planned. Remove anything you like.'],
    abilities: ['Abilities', 'What I learned, tasks I can repeat, and the apps I can use.'],
  };
  // A page's title, unless its first section already says the same.
  function titled(nodes) {
    const t = TITLES[tab];
    if (!t || nodes[0]?.querySelector?.('h2')?.textContent === t[0]) return nodes;
    return [el('div', { className: 'ghead page-head' }, el('h2', { textContent: t[0] }), el('p', { textContent: t[1] })), ...nodes];
  }
  // After the first sign-in with ChatGPT, once: what it uses and where to see it. Stays until it's answered.
  function planNote() {
    const d = $('plan-note');
    if (state.planWelcome && !d.open) d.showModal(); else if (!state.planWelcome && d.open) d.close();
  }
  // Got it or Esc: read, so it never shows again. Esc closes this and not the window behind it.
  const planRead = () => { if (state) state.planWelcome = false; $('plan-note').close(); act('plan_ok'); };
  $('plan-ok').addEventListener('click', planRead);
  $('plan-manage').addEventListener('click', () => { planRead(); act('usage:openai'); });
  $('plan-note').addEventListener('cancel', (e) => { e.preventDefault(); planRead(); });
  $('plan-note').addEventListener('keydown', (e) => { if (e.key === 'Escape') e.stopPropagation(); });
  // focusKey: what to focus after (a data-k, or an element id); otherwise whatever had focus keeps it.
  function render(focusKey, animate = false) {
    if (!state) return;
    planNote();
    if (tab === 'home') { head(); command.update(state); settle(); return; }
    const active = document.activeElement;
    // Never rebuild under someone typing a key: catch up when they leave the field.
    if (!focusKey && !animate && active?.tagName === 'INPUT' && active.closest('.pane')) { deferred = true; return; }
    deferred = false;
    const keep = focusKey ?? active?.dataset?.k ?? (active?.id?.startsWith('key-') ? active.id : null);
    hideTip();
    const scroll = $('pane-' + tab).closest('.body').scrollTop;
    head();
    const pane = $(`pane-${tab}`);
    const same = render.tab === tab; render.tab = tab;
    const before = new Set([...pane.querySelectorAll('[data-anim]')].filter(shown).map((n) => n.dataset.anim));
    // A page with a list fits it to the room left and pages it; any other page scrolls.
    const draw = () => { pane.replaceChildren(...titled(PANES[tab]().flat().filter(Boolean)));
    pane.classList.toggle('paged', !!pane.querySelector('.pagebox') && !pane.querySelector('.calls')); keepGone(); };
    draw();
    // Lists show as many rows as fit: drawn once to measure, again if a different number fits.
    if (fit()) draw();
    pane.closest('.body').scrollTop = scroll;
    settle();
    if (same && !animate) for (const n of pane.querySelectorAll('[data-anim]')) if (shown(n) && !before.has(n.dataset.anim)) grow(n, true);
    // Rows fill in one after another (a page's worth; the rest come with the last), only when it opens or
    // the tab changes, never on the updates that arrive while it's open.
    pane.classList.toggle('enter', animate);
    if (animate) {
      let i = 0;
      for (const n of pane.children) { n.style.setProperty('--i', Math.min(i++, 10)); for (const li of n.querySelectorAll('.list > li')) li.style.setProperty('--i', Math.min(i++, 10)); }
      clearTimeout(render.t); render.t = setTimeout(() => pane.classList.remove('enter'), 600);
    }
    if (keep) (document.querySelector(`.pane [data-k="${CSS.escape(keep)}"]`) ?? document.getElementById(keep))?.focus();
  }
  document.addEventListener('focusout', (e) => { if (deferred && e.target.tagName === 'INPUT') setTimeout(() => deferred && render(), 0); });
  // Less air before a scrollbar with nothing under it (room.js). Home scrolls inside, between the ask field and Stop.
  const settle = () => window.JarvisRoom.settle(tab === 'home' ? $('cmd-scroll') : $(`pane-${tab}`));
  // The window can be any size: as many rows as fit, once the drag rests; the rest follows at once.
  let resizeTimer = 0;
  addEventListener('resize', () => { if (state) settle(); tour.move(); clearTimeout(resizeTimer); resizeTimer = setTimeout(() => state && render(), 120); });

  // copy: the app has the full error behind this line; Copy details puts it on the clipboard (and the note stays
  // up longer, to leave time to press it).
  const copyProblem = () => send({ type: 'copy_problem', from: 'panel' });
  let noteTimer = 0;
  function note(text, bad = false, copy = false) {
    const n = $('note');
    n.replaceChildren(el('span', { textContent: text, title: text }), ...(copy ? [link('Copy details', copyProblem, { k: 'note-copy' })] : []));
    n.removeAttribute('title'); n.className = `note${bad ? ' bad' : ''}`; n.hidden = false;
    clearTimeout(noteTimer); noteTimer = setTimeout(() => { n.hidden = true; }, copy ? 20000 : bad ? 9000 : 5000);
  }

  // ---------------------------------------------------------------- sidebar and keys
  const command = window.JarvisCommand.create({
    root: $('command'), el, act,
    ask: (text) => invoke('panel_ask', { text }).then(() => true, () => { note("That didn't send. Try again.", true); return false; }),
    openSettings: (page, key) => (page === 'model' && ['gemini', 'openai'].includes(key) ? openKey(key) : (page === 'speaking' && (ui.more.voice = ui.aloud = true), openPage(page, key))),
  });
  // The AI models page with a provider's key field open.
  function openKey(id) { ui.tabs.model = 'accounts'; show('model', true); ui.key = id; render(`key-${id}`); }
  // A page, on one of its tabs when named.
  function openPage(page, on) { if (on && page === 'memory') ui.mtab = on; else if (on) ui.tabs[page] = on; show(page, true); }
  $('close-panel').addEventListener('click', () => hide(true));
  // The header moves the window, like a title bar, and a double click on it fills the screen or goes back. That's done
  // when the button comes up: the second press starts no drag, or the system would take it and no click would end.
  $('head').addEventListener('mousedown', (e) => { if (e.button === 0 && e.detail < 2 && !e.target.closest('button')) invoke('drag_window').catch(() => {}); });
  $('head').addEventListener('mouseup', (e) => { if (e.button === 0 && e.detail === 2 && !e.target.closest('button')) invoke('zoom_panel').catch(() => {}); });

  // The short tour (tour.js): by itself the first time the window opens, then from Show me around.
  const tour = window.JarvisTour.create({
    root: $('tour'), view: () => ({ w: innerWidth, h: innerHeight }), done: () => { $('cmd-scroll').scrollTop = 0; command.focus(); },
    find: (at) => { const n = document.querySelector(at); return n && shown(n) ? n : null; },
  });
  let tourTimer = 0;
  function firstTour() {
    clearTimeout(tourTimer);
    // After the window has switched on, so it doesn't light up a window still opening.
    if (window.JarvisTour.mayOpen(state, tab)) tourTimer = setTimeout(() => {
      if (!window.JarvisTour.mayOpen(state, tab) || $('frame').matches('.shut, .shutting')) return;
      state.tour = false; act('tour_seen'); tour.start(state);
    }, 450);
  }
  const showAround = () => { if (!state) return; show('home'); tour.start(state); };
  $('show-around').addEventListener('click', showAround);

  const TABS = Object.keys(PANES);
  const navi = (t) => $(`nav-${t}`);
  function show(name, focus = false) {
    // Pages that became Abilities tabs (and Memory's old Skills tab) open that tab.
    if (ABILITY_TABS.some(([id]) => id === name)) { ui.tabs.abilities = name; name = 'abilities'; }
    if (!PANES[name]) name = name === 'settings' ? 'model' : 'home';
    const changed = name !== tab;
    if (!changed && !focus) return;
    tab = name;
    disarm(); ui.key = null; ui.rec = null; ui.phoneCode = false;
    for (const t of TABS) {
      if (t === name) navi(t).setAttribute('aria-current', 'page'); else navi(t).removeAttribute('aria-current');
      $(`pane-${t}`).hidden = t !== name;
    }
    $('pane-' + name).closest('.body').scrollTop = 0;
    render(null, changed);
    const t = navi(name);
    if (changed) { t.classList.remove('ping'); void t.offsetWidth; t.classList.add('ping'); }
    if (name === 'home' && focus) command.focus(); else if (focus) t.focus();
  }
  // In a narrow window the list shows only icons (panel.css), so each page's name becomes its tooltip.
  const NARROW = matchMedia('(max-width: 639px)');
  const names = () => { for (const t of TABS) { if (NARROW.matches) navi(t).dataset.tip = navi(t).querySelector('.nl').textContent; else delete navi(t).dataset.tip; } };
  NARROW.addEventListener('change', names); names();
  document.querySelector('.side').addEventListener('animationend', (e) => e.target.classList.remove('ping'));
  for (const t of TABS) navi(t).addEventListener('click', () => show(t));
  // Up and down walk the sidebar (Home and End jump to its ends); Tab goes on into the page.
  document.querySelector('.side').addEventListener('keydown', (e) => {
    const i = TABS.indexOf(e.target.dataset?.page);
    if (i < 0) return;
    const n = TABS.length;
    const j = e.key === 'ArrowDown' ? (i + 1) % n : e.key === 'ArrowUp' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (j >= 0) { e.preventDefault(); show(TABS[j]); navi(TABS[j]).focus(); }
  });
  // Changing a shortcut on the Shortcuts page: the next key with Control, Option (Alt) or Command (Win) is the new one.
  const KEY_CODE = /^(Key[A-Z]|Digit\d|F\d{1,2}|Space|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash)$/;
  document.addEventListener('keydown', (e) => {
    const which = ui.rec;
    if (!which) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.key === 'Escape') { ui.rec = null; render(`rec-${which}`); return; }
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key) || !KEY_CODE.test(e.code)) return;
    const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Command'].filter(Boolean);
    if (!mods.some((x) => x !== 'Shift')) { note(state.os === 'mac' ? 'Hold Control, Option or Command too.' : 'Hold Ctrl or Alt too.', true); return; }
    ui.rec = null;
    act(`shortcut:${which}:${[...mods, e.code].join('+')}`);
    render(`rec-${which}`);
  }, true);
  // Radio groups: arrows move the choice, like the setup guide's.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented && tipFor) { e.preventDefault(); hideTip(); return; }
    if (e.key === 'Escape' && !e.defaultPrevented) { const was = ui.arm; if (ui.key) closeKey(); else if (disarm()) render(was ?? undefined); else hide(true); return; }
    const tl = e.target.closest?.('[role="tablist"]');
    if (tl && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault();
      const all = [...tl.querySelectorAll('[role="tab"]')], i = all.indexOf(e.target);
      all[(i + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length]?.click();
      return;
    }
    const g = e.target.closest?.('[role="radiogroup"]');
    if (!g || !['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const all = [...g.querySelectorAll('[role="radio"]')], i = all.indexOf(e.target);
    const next = all[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length];
    next?.click();
    // Focus follows the choice (the group may be redrawn when the new state arrives).
    const k = next?.dataset.k;
    if (k) { next.focus(); setTimeout(() => document.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus(), 200); }
  });
  // The recent list's "2m ago" stays true while it's open.
  setInterval(() => { if (tab === 'activity' && !document.hidden) render(); }, 30000);

  // Switching on and off. main.rs calls these as it shows the window and before it hides it. One listener, and it
  // only acts on the animation that's playing now: a close cut short (the window hides on the last frame, which
  // pauses it) must never finish later and blank the panel it just reopened.
  const body = $('frame');
  body.addEventListener('animationend', (e) => {
    if (e.target !== body) return;
    if (e.animationName === 'crt-on' && body.classList.contains('opening')) { body.classList.remove('opening'); tour.move(); } // the parts have their real places now
    else if (e.animationName === 'crt-off' && body.classList.contains('shutting')) { body.classList.remove('shutting'); body.classList.add('shut'); }
  });
  window.__panelOpen = () => {
    show('home'); ui.fq = '';
    body.classList.remove('shut', 'shutting', 'opening');
    // Jarvis switches on with the panel, and waves if it's been a while.
    if (avatar) { avatar.kit.vanish(null, true); setTimeout(() => { avatar.appear(); if (Date.now() - seen.opened > 10 * 60e3) setTimeout(() => avatar.act('wave'), 500); seen.opened = Date.now(); }, REDUCED.matches ? 0 : 120); }
    setTimeout(() => tab === 'home' && !tour.open && command.focus(), 0);
    firstTour();
    if (REDUCED.matches) return render(null, false);
    void body.offsetWidth;
    body.classList.add('opening');
    render(null, true);
  };
  window.__panelShut = () => {
    disarm(); ui.key = null; command.stop(); clearTimeout(tourTimer); tour.stop();
    body.classList.remove('opening');
    if (REDUCED.matches) { body.classList.add('shut'); return; }
    body.classList.add('shutting');
  };
  // A click anywhere else puts an armed Confirm back.
  document.addEventListener('pointerdown', (e) => {
    if (ui.arm && !e.target.closest?.('.arm[aria-pressed="true"], .ibtn[aria-pressed="true"]')) {
      const text = document.querySelector('.pane .arm[aria-pressed="true"]');
      disarm(); calmIcons(); if (text) render(); // a tick or X goes back in place, so it can ease back
    }
  }, true);

  window.__panel = (m) => {
    if (m.kind === 'state') {
      const first = !state; state = m.state;
      if (ui.arm && !document.querySelector(`[data-k="${CSS.escape(ui.arm)}"]`)) ui.arm = null;
      render(null, first);
      if (m.state.tab) show(m.state.tab, true); // opened for a reason (asked with nothing signed in: the AI models page)
      if (tour.open) tour.move(); else firstTour();
    }
    else if (m.kind === 'voice') { if (m.type === 'final' && tab === 'home') hide(true); else command.voice(m); } // heard: out of the way of the answer
    else if (m.kind === 'note') note(m.text, m.bad, m.copy);
    else if (m.kind === 'brain') onBrain(m);
    else if (m.kind === 'copied' && m.which === 'problem') note(m.ok ? 'Copied the error details. Paste them into your report.' : "Couldn't copy the error details. Try Save diagnostics.", !m.ok);
    else if (m.kind === 'copied') {
      if (!m.ok && state?.bind?.[m.which]) { ui.bindShown.add(m.which); render(`bind-${m.which}`); }
      note(m.ok ? 'Copied. Paste it into a new custom shortcut.' : "Couldn't copy it. Select the command and copy it instead.", !m.ok);
    }
  };
  send({ type: 'panel_open' });
  // The first show: the window was made hidden, so the switch-on is played here (main.rs's call may land
  // before this script has run).
  window.__panelOpen();

  // ---------------------------------------------------------------- browser preview
  function preview() {
    // The browser preview's voices.
    const VOICES_SAMPLE = {
      openaiKey: false, openaiShared: false, openaiVoice: 'cedar', openaiVoices: [{ id: 'cedar', name: 'Cedar' }, { id: 'marin', name: 'Marin' }],
      macKey: true, macVoice: 'Daniel', macVoices: [{ id: 'Daniel', name: 'Daniel · British English' }, { id: 'Samantha', name: 'Samantha · American English' }], liveProvider: 'gemini', liveModel: 'gemini-3.8-live', liveModels: [{ id: 'gemini-3.8-live', name: 'Gemini 3.8 Live' }, { id: 'gemini-live-1', name: 'Gemini Live 1', trial: true }], liveDuplex: false, liveWatch: true, steadyPointer: false, phoneNotesBy: 'Gemini',
    };
    document.title = 'Jarvis panel (preview with sample data)';
    const at = Date.now(), q = new URLSearchParams(location.search);
    const CLAUDE_LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'];
    const s = {
      version: '0.9.0', os: /Win/.test(navigator.platform) ? 'win' : 'mac',
      status: { state: 'ready', text: 'Ready' }, busy: false, canNew: true, keyPages: ['gemini', 'anthropic', 'openai', 'moonshot', 'kimi-code'],
      model: { provider: 'anthropic', id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', providerLabel: 'Anthropic' },
      providers: [
        { id: 'anthropic', label: 'Anthropic', on: true, method: 'oauth', key: true, signedIn: true, models: [{ id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', levels: CLAUDE_LEVELS }, { id: 'claude-sonnet-5', name: 'Claude Sonnet 5', levels: CLAUDE_LEVELS }] },
        { id: 'openai', label: 'OpenAI', on: false, method: 'oauth', key: true, models: [] },
        { id: 'gemini', label: 'Gemini', on: true, method: 'key', key: true, keySaved: true, models: [{ id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', levels: ['high'] }] },
        { id: 'moonshot', label: 'Kimi (Moonshot)', on: false, method: 'key', models: [], kinds: [
          { id: 'kimi-code', label: 'Kimi Code', billing: 'Uses your Kimi Code plan. Create the key in the Kimi Code Console.' },
          { id: 'moonshot', label: 'Moonshot', billing: 'Pay-per-token from platform.moonshot.ai.' }] },
        { id: 'local', label: 'Local models', on: q.has('local'), method: 'local', models: q.has('local') ? [{ id: 'local/ollama/qwen3-vl:8b', name: 'qwen3-vl:8b (Ollama)', levels: [] }] : [] },
        ...['xAI', 'GLM (Z.ai)', 'MiniMax', 'Xiaomi', 'DeepSeek', 'Sakana', 'OpenRouter', 'Hugging Face'].map((label) => ({ id: label.toLowerCase().replace(/\W/g, ''), label, on: false, method: 'key', models: [] })),
      ],
      // ?local: Ollama connected, LM Studio not running, and an added server whose models can't see images.
      localServers: [
        { id: 'ollama', label: 'Ollama', custom: false, baseUrl: null, on: q.has('local'), note: '' },
        { id: 'lmstudio', label: 'LM Studio', custom: false, baseUrl: null, on: q.has('local'), note: q.has('local') ? "LM Studio isn't running." : '' },
        ...(q.has('local') ? [{ id: 'gpu-box', label: 'GPU box', custom: true, baseUrl: 'http://192.168.1.40:8000/v1', on: true, note: 'None marked as seeing images. Re-add to change.' }] : []),
      ],
      loggingIn: null,
      recent: [
        { at: at - 20e3, kind: 'did', text: 'Saved to memory' },
        { at: at - 25e3, kind: 'did', text: 'Searched the web' },
        { at: at - 30e3, kind: 'ask', text: "what's a good name for the new release?" },
        { at: at - 9 * 60e3, kind: 'bad', text: "Couldn't finish: read budget.xlsx" },
        { at: at - 9.2 * 60e3, kind: 'did', text: 'Looked at your screen' },
        { at: at - 9.4 * 60e3, kind: 'ask', text: 'what does this error mean' },
      ],
      practice: { running: q.get('practice') === 'on', note: q.get('practice') === 'done' ? '2 of 4 worked.' : '', rows: q.has('practice') ? [{ id: 'longer-label', label: 'Choosing between two buttons with similar names', result: 'worked' },
        { id: 'half-done', label: 'Saying what was done when a step fails', result: 'failed' }, { id: 'long-message', label: 'Filling in a long message', result: 'worked' }, { id: 'new-line', label: 'Adding a line in the right place', result: 'false' }] : [] },
      lately: true, camera: true, shareTalk: true, callNotes: q.has('calls') ? [{ at: at - 3 * 3600e3, text: 'You asked for flights to Rome on Friday morning. I found two before 10:00. Still open: which one to take.' }, { at: at - 6 * 60e3, text: 'You asked me to book a table at Luigi for tonight. The form is filled in but not sent. Still open: how many people are coming.' }].map((c) => (q.get('calls') === 'long' ? { ...c, text: c.text.repeat(7).slice(0, 800) } : c)) : [], // &calls=long: as long as they get
      usage: { requests: 14, tokens: 31240 },
      facts: [{ id: 'f1', text: 'Prefers short answers in the morning' }, { id: 'f2', text: 'Working on the Jarvis 1.0 launch, due end of month' }, { id: 'f3', text: 'Has a cat called Miso' }],
      commitments: [{ id: 'c1', text: 'Send the launch email', when: 'Fri 7 Nov, 10:00', overdue: false }, { id: 'c2', text: 'Book the dentist', when: 'Mon 3 Nov, 09:00', overdue: true }],
      jobs: [{ id: 'j1a2b3c', title: 'Tech news', paused: false, next: 'Thu 6 Nov, 08:00', repeat: 'weekdays', last: 'Last: Summed up 6 stories on AI chips and a Mac update', bad: false },
        { id: 'j4d5e6f', title: 'Tidy Downloads', paused: true, next: 'Paused', repeat: 'Fri', last: "Didn't run: Allow File Edits & Commands is off", bad: true }],
      skills: [{ slug: 'export-figma-frames', name: 'Export Figma frames', description: 'When they want frames out of Figma as PNGs at 2x.' },
        { slug: 'weekly-invoice', name: 'Weekly invoice', description: 'When making the Friday invoice in Numbers from the hours sheet.' }], learnSkills: true,
      connections: [{ name: 'linear', remote: true, where: 'https://mcp.linear.app/mcp', enabled: true, state: 'connected', toolCount: 23, error: null },
        { name: 'notion', remote: true, where: 'https://mcp.notion.com/mcp', enabled: true, state: 'needs-login', toolCount: 0, error: 'Requires login.' },
        { name: 'everything', remote: false, where: 'npx -y @modelcontextprotocol/server-everything', enabled: true, state: 'error', toolCount: 0, error: 'spawn npx ENOENT' },
        { name: 'files', remote: false, where: 'npx -y @modelcontextprotocol/server-filesystem ~/Desktop', enabled: false, state: 'off', toolCount: 0, error: null }],
      name: 'JARVIS', look: 'jarvis', looks: [['jarvis', 'JARVIS']],
      size: 'default', sizes: [['default', 'Default'], ['small', 'Small'], ['cursor', 'Cursor']],
      replies: 'voice', fishKey: true, fishModel: 'drama-3', fishFree: false,
      // ?tts=gemini: Gemini as the voice, its key saved.
      tts: new URLSearchParams(location.search).get('tts') === 'gemini' ? 'gemini' : 'fish', geminiKey: new URLSearchParams(location.search).get('tts') === 'gemini', geminiVoice: 'Kore',
      geminiVoices: [['Zephyr', 'Bright'], ['Puck', 'Upbeat'], ['Charon', 'Informative'], ['Kore', 'Firm']].map(([id, style]) => ({ id, style })),
      // &shared: speaking with the AI's Gemini key, none saved for the voice.
      ...VOICES_SAMPLE, geminiShared: new URLSearchParams(location.search).has('shared'), geminiModel: 'gemini-3.8-flash-lite-tts',
      geminiModels: [{ id: 'gemini-3.8-flash-lite-tts', name: 'Gemini 3.8 Flash-Lite', per10s: 0.0015, next: { from: '2027-01-01', per10s: 0.003 } }, { id: 'gemini-3.8-flash-tts', name: 'Gemini 3.8 Flash', per10s: 0.00225, next: { from: '2027-01-01', per10s: 0.0045 } }],
      fishModels: [{ id: 'drama-3', name: 'Drama 3', perM: 50, promo: { perM: 10, until: '2026-12-01T08:00:00Z' } }, { id: 's2.1-pro', name: 'S2.1 Pro', perM: 15 }],
      // Hybrid models: a job on a model picked here (the sidecar sends these; active is the one a heavy job is on right now).
      hybrid: { on: true, jobs: [
        { kind: 'code', label: 'Coding and commands', value: '' },
        { kind: 'computer', label: 'Computer use', value: 'anthropic:claude-sonnet-5' },
        { kind: 'web', label: 'Web research', value: '' },
        { kind: 'draw', label: 'Drawing', value: '' },
        { kind: 'agents', label: 'Background agents', value: '' } ], active: '' },
      // Subagents: Scout has its own model, Builder follows hybrid's coding model (none set here, so it is off the crew).
      subagents: { on: true, delegate: 'auto', crew: [
        { id: 'scout', label: 'Scout', hint: 'Web research.', value: 'gemini:gemini-3.8-flash', via: 'own', uses: 'gemini:gemini-3.8-flash' },
        { id: 'builder', label: 'Builder', hint: 'Code, pages and scripts.', value: '', via: 'hybrid', uses: 'anthropic:claude-sonnet-5' },
        { id: 'writer', label: 'Writer', hint: 'Documents, slides and copy.', value: '', via: '', uses: '' } ] },
      // If a limit is reached: backups 1 and 2 (the Gemini model is free while Claude is at its limit, so it's in use).
      fallbacks: { on: true, slots: ['gemini:gemini-3.8-flash', ''], limited: [{ label: 'Claude', until: at + 40 * 60e3 }], using: 'gemini:gemini-3.8-flash' },
      // Effort per slot: '' is automatic (low); computer use is set to High, and backup 1 (Gemini, which only thinks at High) too.
      efforts: { default: '', computer: 'high', code: '', agents: '', draw: '', web: '', backup1: 'high', backup2: '' },
      voice: { on: true, keys: '⌃⌥', ready: true, mac: true, lang: 'auto', langOnline: null, studioSpeak: 'short', tapSends: false, mute: true, autoListen: q.has('listen'), listenEvery: false, handsFree: false, listenSecs: 8, listenChoices: [3, 5, 8, 10, 15], mics: [{ id: 'BuiltIn', name: 'MacBook Pro Microphone' }, { id: 'airpods', name: 'AirPods Pro' }], mic: '', micAuto: 'MacBook Pro Microphone', wake: !q.has('nowake'), wakeWord: false, wakeName: 'Jarvis', download: null }, askKeys: '⌥⌘', brief: { on: true, todoist: false, canTodoist: true }, meetings: { on: q.has('meetings'), lead: 10, leads: [5, 10, 15, 30], asking: false, denied: q.get('meetings') === 'denied' }, focus: { until: null, task: '', list: ['YouTube', 'Reddit', 'X', 'Steam', 'Netflix'], custom: false }, sync: { dir: '', at: null, error: null, paused: false }, secondBrain: { saved: null, using: null, missing: false, found: [], home: '/Users/you' }, shortcuts: { talk: { value: 'control+option', pairs: [['control+option', 'Control+Option'], ['option+command', 'Option+Command'], ['control+command', 'Control+Command'], ['control+shift', 'Control+Shift'], ['option+shift', 'Option+Shift']] }, keys: [{ id: 'summon', words: 'Control+Option+S' }, { id: 'snap', words: 'Control+Option+A' }, { id: 'list', words: 'Control+Option+L' }] }, writeKeys: { value: 'option+command', pairs: [['option+command', 'Option+Command'], ['control+command', 'Control+Command'], ['control+shift', 'Control+Shift'], ['option+shift', 'Option+Shift']] },
      sound: true, notch: q.has('notch') || q.has('capsule') ? 'drop' : null, notchReal: q.has('notch'), actions: false, skipAllow: false, login: { on: true }, mode: q.get('mode') ?? 'background',
      private: q.get('os') === 'win' ? null : { app: q.get('private') === '1' ? { id: 'com.apple.Safari', name: 'Safari' } : null, apps: [['com.google.Chrome', 'Google Chrome'], ['com.apple.mail', 'Mail'], ['com.apple.Safari', 'Safari']].map(([id, name]) => ({ id, name })) },
      hidden: q.get('os') === 'win' ? null : { apps: [{ id: 'com.example.bank', name: 'My Bank' }], open: [['com.google.Chrome', 'Google Chrome'], ['com.apple.mail', 'Mail']].map(([id, name]) => ({ id, name })) },
      whoDoes: { line: 'Claude does it all.', tasks: true, worker: '' },
      whoGets: { text: 'Your questions and screen pictures go to Anthropic. Your voice stays on this Mac. Fish Audio reads replies out.', lines: [] },
      macros: { offers: true, last: { request: 'open Notes and start a shopping list', name: 'open Notes and start a shopping list', steps: ['open Notes', 'click “New Note”', 'click “Checklist”'] },
        list: [{ id: 'm1', name: 'Morning mail', steps: ['open Mail', 'click “Inbox”', 'choose “Unread” in “Filter”'], more: false, runs: 4 }, { id: 'm2', name: 'New invoice', steps: ['open https://app.example.com', 'click “Invoices”', 'click “New”'], more: true, runs: 1 }] },
      outside: { on: q.has('outside'), running: q.has('outside'), clients: q.get('outside') === 'used' ? ['Claude Code', 'Codex'] : [] },
      appNotes: [{ app: 'Mail', notes: ['Sign emails with “Best, Sam”', 'Keep replies under five lines'] }, { app: 'Notes', notes: ['New notes go in the Inbox folder'] }],
      modes: [{ id: 'guide', label: 'Guide', short: 'Shows you where to click. Never clicks or types itself.' }, { id: 'dry-run', label: 'Dry run', short: 'Marks where it would click and type, and does nothing.' }, { id: 'background', label: 'Background', short: 'Works in your apps without moving your pointer.' }, { id: 'drive', label: 'Drive', short: 'Uses your real pointer. Move the mouse or type to pause it.' }],
      update: { available: new URLSearchParams(location.search).has('update') && new URLSearchParams(location.search).get('update') !== 'failed' ? '0.9.1' : null, installing: false, checking: false, result: null },
      intro: false, tour: q.has('tour'), // ?tour: the first time the window opens
      // ?phone: the phone remote on, with a code showing and one linked phone.
      phone: q.has('phone') ? { enabled: true, running: true, error: null, address: '192.168.1.20', port: 8443, taps: false, connected: 1,
        devices: [{ id: 'd1', name: "Kenny's iPhone", pairedAt: at - 3 * 86400e3, lastSeen: at - 5 * 60e3 }],
        pairing: { code: 'ABCD2345', url: 'https://192.168.1.20:8443/?code=ABCD2345', expiresAt: at + 300e3, qr: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21" shape-rendering="crispEdges"><path d="M0 0h7v7H0zM14 0h7v7h-7zM0 14h7v7H0zM9 2h2v2H9zM9 9h3v3H9zM15 15h3v3h-3z"/></svg>' } }
        : { enabled: false, running: false, error: null, address: null, port: 8443, taps: false, connected: 0, devices: [], pairing: null },
    };
    // ?outage=credit or limit: the notice when an account has run out.
    if (q.has('outage')) {
      const credit = q.get('outage') !== 'limit', title = credit ? 'Claude is out of credit.' : 'Claude has reached its usage limit.';
      s.status = { state: 'stuck', text: title.slice(0, -1) };
      s.outages = [{ id: 'anthropic', use: 'answers', kind: credit ? 'credit' : 'limit', title, help: credit ? 'Add credit to that account, or pick another model.' : 'It works again at 4:10 pm. Until then, pick another model.', pay: credit },
        { id: 'gemini', use: 'live', kind: 'limit', title: 'Gemini Live has reached its usage limit.', help: "It didn't say when it works again. Try later, or talk in Classic.", pay: false }];
    }
    if (q.has('nobody')) { s.model = null; s.status = { state: 'off', text: 'Not signed in' }; s.recent = []; s.canNew = false; s.geminiKey = false; for (const p of s.providers) Object.assign(p, { on: false, models: [] }); }
    if (q.has('live')) Object.assign(s, { voiceMode: 'live', liveVoice: 'Kore', geminiKey: true, whoDoes: { line: 'Gemini and Claude share the work.', tasks: true, worker: '' } });
    if (q.has('nokey')) Object.assign(s, { voiceMode: 'live', geminiKey: false, openaiKey: false, liveNeedsKey: true });
    // ?tts=openai or ?tts=mac: that service speaks. ?openai: only an OpenAI key, so Live is with OpenAI.
    if (['openai', 'mac'].includes(q.get('tts'))) Object.assign(s, { tts: q.get('tts'), openaiKey: true });
    if (q.has('openai')) Object.assign(s, { openaiKey: true, openaiShared: true, geminiKey: false, fishKey: false, tts: 'openai', liveProvider: 'openai' });
    const sameNow = () => { s.liveVoice ??= s.geminiVoice; return s.tts === s.liveProvider && (s.tts === 'openai' || s.geminiVoice === s.liveVoice); };
    s.voiceSame = sameNow();
    // ?plan: signed in with ChatGPT and answering on that plan. ?plan=new: right after the first sign-in.
    if (q.has('plan')) {
      const oa = s.providers.find((p) => p.id === 'openai');
      Object.assign(oa, { on: true, signedIn: true, models: [{ id: 'gpt-6-luna', name: 'GPT-6 Luna', levels: [] }] });
      s.model = { provider: 'openai', id: 'gpt-6-luna', name: 'GPT-6 Luna', providerLabel: 'OpenAI' }; s.chosen = null; s.planWelcome = q.get('plan') === 'new';
    }
    if (q.has('busy')) Object.assign(s, { busy: true, busySince: at - 4000, status: { state: 'busy', text: 'Reading notes.md' } });
    if (q.has('empty')) Object.assign(s, { macros: { list: [], last: null, offers: true }, recent: [], facts: [], appNotes: [], commitments: [], jobs: [], skills: [], connections: [], usage: null });
    if (q.has('many')) {
      const things = ['Prefers short answers', 'Drinks oat flat whites', 'Works late on Thursdays', 'Has a cat called Miso', 'Training for a 10k in March', 'Learning Japanese', 'Uses Figma for design', 'Ships on Fridays', 'Allergic to peanuts', 'Sister is called Ana'];
      s.facts = Array.from({ length: 100 }, (_, i) => ({ id: `f${i}`, text: `${things[i % things.length]}${i >= things.length ? ` (${Math.floor(i / things.length) + 1})` : ''}` }));
      s.commitments = Array.from({ length: 14 }, (_, i) => ({ id: `c${i}`, text: `Follow up on item ${i + 1}`, when: 'Fri 7 Nov, 10:00', overdue: i < 2 }));
      s.recent = Array.from({ length: 30 }, (_, i) => ({ ...s.recent[i % s.recent.length], at: at - i * 70e3 }));
    }
    // ?problem: an error was shown earlier (General's Help gets Copy last error). ?note=bad: a failed save, with Copy details.
    // ?update=failed: the last check for updates failed (the button's tooltip says why).
    if (q.has('problem') || q.get('note') === 'bad') s.problem = { code: 'E30', at };
    if (q.get('note') === 'bad') setTimeout(() => window.__panel({ kind: 'note', text: "That key didn't save (E30). Try again.", bad: true, copy: true }), 400);
    if (q.get('update') === 'failed') s.update.result = { ok: false, error: "Couldn't check for updates. Check your internet." };
    if (q.has('checking')) s.update.checking = true;
    // ?studio: VoiceStudio is the voice provider (?studio=off: it isn't running; ?studio=engine: its engine isn't ready; ?studio=empty: no saved voices).
    const STUDIO = {
      on: { ok: true, engine: 'OmniVoice', voices: [{ id: 'a642d572', name: 'Ben' }, { id: 'fa08aff1', name: 'British · Female · Young Adult · High' }], voice: 'fa08aff1' },
      empty: { ok: true, engine: 'KittenTTS', voices: [], voice: null },
      off: { ok: false, reason: 'offline', message: 'Run VoiceStudio first.' },
      engine: { ok: false, reason: 'engine', message: "VoiceStudio's voice engine isn't ready (CosyVoice): not installed. Pick or install an engine in VoiceStudio, then press Check again." },
    };
    if (q.has('studio')) Object.assign(s, { tts: 'voicestudio', studio: STUDIO[q.get('studio')] ?? STUDIO.on });
    if (q.has('uptodate')) s.update.result = { ok: true, at: Date.now() + 60e3 };
    // ?v=0.1.36&from=0.1.35: What's new as it looks just after updating from one version to the other.
    if (q.get('v')) s.version = q.get('v');
    if (q.get('from')) s.whatsNewFrom = q.get('from');
    if (q.get('tab')) setTimeout(() => { if (q.get('mtab')) ui.mtab = q.get('mtab'); if (q.get('atab')) ui.tabs.abilities = q.get('atab'); show(q.get('tab')); render(); }, 0);
    setTimeout(() => window.__panel({ kind: 'state', state: s }), 0);
    return async (cmd, args) => {
      if (cmd === 'pick_folder') return '/Users/you/Documents/Notes';
      if (cmd !== 'sidecar_send') return null;
      console.log('[preview] would send', JSON.stringify(args.msg));
      // A look change comes back as new state, as from the sidecar, so Jarvis's reaction can be seen.
      if (args.msg?.type === 'copy_problem') setTimeout(() => window.__panel({ kind: 'copied', which: 'problem', ok: q.get('copy') !== 'fail' }), 150);
      const id = args.msg?.id ?? '';
      // The command centre's pickers.
      const again = () => { s.voiceSame = sameNow(); setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); };
      const on = s.providers.find((p) => id.startsWith(`model:${p.id}:`)), md = on?.models.find((x) => id === `model:${on.id}:${x.id}`);
      if (md) { s.model = { provider: on.id, id: md.id, name: md.name, providerLabel: on.label }; again(); }
      const [, kind, voiceId] = id.match(/^output:(\w+):?(.*)$/) ?? [];
      const wasSame = sameNow();
      if (kind === 'live') { s.liveVoice = voiceId; s.liveProvider = 'gemini'; if (wasSame) s.geminiVoice = voiceId; again(); }
      else if (id === 'output:same') { s.replies = 'voice'; s.tts = s.liveProvider; if (s.tts === 'gemini') s.geminiVoice = s.liveVoice; again(); }
      else if (kind === 'live-openai') { s.openaiVoice = voiceId; s.liveProvider = 'openai'; again(); }
      else if (kind) { s.replies = kind === 'text' ? 'text' : 'voice'; if (kind !== 'text') s.tts = kind; if (voiceId && ['gemini', 'openai', 'mac'].includes(kind)) s[`${kind}Voice`] = voiceId; again(); }
      for (const k of ['openaivoice', 'macvoice', 'liveprovider', 'livemodel', 'geminimodel']) if (id.startsWith(`${k}:`)) { s[{ openaivoice: 'openaiVoice', macvoice: 'macVoice', liveprovider: 'liveProvider', livemodel: 'liveModel', geminimodel: 'geminiModel' }[k]] = id.slice(k.length + 1); again(); }
      if (id.startsWith('mic:') && s.voice) { s.voice.mic = id.slice(4); again(); }
      for (const [act, from, to] of [['hide:', 'open', 'apps'], ['unhide:', 'apps', 'open']]) if (id.startsWith(act) && s.hidden) { const a = s.hidden[from].find((x) => x.id === id.slice(act.length)); s.hidden[from] = s.hidden[from].filter((x) => x !== a); s.hidden[to].push(a); again(); }
      if (id.startsWith('private:') && s.private) { s.private.app = s.private.apps.find((a) => a.id === id.slice(8)) ?? null; again(); }
      if (id.startsWith('appnote:remove:')) { const [app, text] = id.slice(15).split(':').map(decodeURIComponent); s.appNotes = s.appNotes.map((a) => (a.app === app ? { ...a, notes: a.notes.filter((t) => t !== text) } : a)).filter((a) => a.notes.length); again(); }
      if (args?.msg?.type === 'app_note') { const { app, text } = args.msg, has = s.appNotes.find((a) => a.app === app); if (has) has.notes.push(text); else s.appNotes.push({ app, notes: [text] }); again(); }
      if (id.startsWith('macro:remove:')) { s.macros.list = s.macros.list.filter((m) => m.id !== id.slice(13)); again(); }
      if (id === 'macro:save') { s.macros.list.push({ id: `m${s.macros.list.length + 5}`, ...s.macros.last, more: false, runs: 0 }); s.macros.last = null; again(); }
      if (id === 'macrooffers') { s.macros.offers = !s.macros.offers; again(); }
      if (args?.msg?.type === 'macro_rename') { const m = s.macros.list.find((x) => x.id === args.msg.id); if (m) m.name = args.msg.name; again(); }
      if (id === 'outside:on' || id === 'outside:off') { s.outside.on = s.outside.running = id === 'outside:on'; s.outside.clients = []; again(); }
      for (const [k, v] of [['liveduplex', 'liveDuplex'], ['steadypointer', 'steadyPointer']]) if (id === k) { s[v] = !s[v]; again(); }
      if (id === 'voice' && s.voice) { s.voice.on = !s.voice.on; again(); }
      if (id.startsWith('voicemode_')) { s.voiceMode = id.slice(10); again(); }
      if (id.startsWith('replies:')) { s.replies = id.slice(8); again(); }
      if (id === 'tour_seen') { s.tour = false; again(); }
      if (id === 'stop') { Object.assign(s, { busy: false, status: { state: 'ready', text: 'Ready' } }); again(); }
      if (id === 'talk') { s.listening = s.listening ? null : s.voiceMode === 'live' ? 'call' : 'mic'; again(); }
      if (id.startsWith('size:')) { s.size = id.slice(5); setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); }
      if (id.startsWith('tts:')) { s.tts = id.slice(4); s.studio = s.tts === 'voicestudio' ? STUDIO[q.get('studio')] ?? STUDIO.on : null; setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); }
      if (id.startsWith('studiovoice:') && s.studio) { s.studio.voice = id.slice(12) === 'default' ? null : id.slice(12); setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); }
      if (id === 'secondbrainclear') { s.secondBrain = { saved: null, using: null, missing: false, found: [] }; setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); }
      // The Second brain page's checks and saves, answered with sample results (everything there, or to be made).
      const sbm = args.msg;
      if (sbm?.type === 'secondbrain' && sbm.op === 'check') {
        const status = Object.fromEntries(Object.entries(sbm.form).map(([k, v]) => [k, v ? { path: v, status: sbm.mode === 'create' ? 'will create' : 'found' } : { path: '', status: 'unset' }]));
        const r = sbm.form.root, found = r && sbm.mode !== 'create' ? { raw: `${r}/_raw`, context: `${r}/_context`, research: '', projects: `${r}/projects`, agents: `${r}/.agents` } : {};
        setTimeout(() => window.__panel({ kind: 'brain', op: 'check', seq: sbm.seq, status, found }), 80);
      }
      if (sbm?.type === 'secondbrain' && (sbm.op === 'save' || sbm.op === 'create')) {
        s.secondBrain = { saved: { ...sbm.form }, using: { ...sbm.form }, missing: false, found: ['raw', 'context (wiki)', 'projects', 'skills'] };
        setTimeout(() => window.__panel({ kind: 'state', state: s }), 120);
      }
      if (id === 'lite') { s.lite = !s.lite; setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); }
      if (id === 'meetingalerts') { s.meetings.on = !s.meetings.on; setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); }
      if (id.startsWith('meetinglead:')) { s.meetings.lead = Number(id.slice(12)); setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); }
      if (id === 'hybrid') { s.hybrid.on = !s.hybrid.on; setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); }
      if (id === 'backups') { s.fallbacks.on = !s.fallbacks.on; setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); }
      if (id.startsWith('effort_')) { const at = id.indexOf(':'); s.efforts[id.slice(7, at)] = id.slice(at + 1); setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); }
      if (s.voice && ['autolisten', 'listenevery'].includes(id)) { const k = id === 'autolisten' ? 'autoListen' : 'listenEvery'; s.voice[k] = !s.voice[k]; s.voice.handsFree = s.voice.wakeWord && s.voice.autoListen && s.voice.listenEvery; setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); }
      if (s.voice && id.startsWith('handsfree:')) { const on = id === 'handsfree:on'; Object.assign(s.voice, { handsFree: on, wakeWord: on, autoListen: on, ...(on ? { listenEvery: true } : {}) }); setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); }
      if (s.voice && id.startsWith('tapsends:')) { s.voice.tapSends = id === 'tapsends:on'; setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); }
      if (s.voice && id.startsWith('speechlang:')) { s.voice.lang = id.slice(11); s.voice.langOnline = ['ar-SA', 'he-IL'].includes(s.voice.lang) ? true : null; setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); }
      if (s.voice && id.startsWith('listensecs:')) { s.voice.listenSecs = Number(id.slice(11)); setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); }
      // Removing a row (a skill, connection, job, fact or commitment) comes back as new state, as from the sidecar.
      const gone = [[/^skill:forget:(.+)$/, 'skills', (x, v) => x.slug === v], [/^mcp:remove:(.+)$/, 'connections', (x, v) => x.name === v], [/^job:remove:(.+)$/, 'jobs', (x, v) => x.id === v],
        [/^forget:(.+)$/, 'facts', (x, v) => x.id === v], [/^(?:done|drop):(.+)$/, 'commitments', (x, v) => x.id === v]].find(([re]) => re.test(id));
      if (gone) { const v = id.match(gone[0])[1]; s[gone[1]] = s[gone[1]].filter((x) => !gone[2](x, v)); setTimeout(() => window.__panel({ kind: 'state', state: s }), Number(q.get('lag') ?? 120)); }
      if (id.startsWith('look:')) { s.look = id.slice(5); s.name = s.looks.find(([v]) => v === s.look)?.[1] ?? s.name; setTimeout(() => window.__panel({ kind: 'state', state: s }), 120); }
      return null;
    };
  }
})();

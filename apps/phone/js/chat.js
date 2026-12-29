// The conversation: what the user said, what Jarvis did on the way, and his answers, laid out by the overlay's
// markdown.js. Text from the Mac is only ever put in as text.
'use strict';
(() => {
  const J = window.Jarvis, { $, el, icon } = J;
  const log = $('log'), msgs = $('msgs'), jump = $('jump');
  const shown = new Set(), replies = new Map();
  let follow = true, before = '';

  // ---------- an answer, laid out ----------
  function spans(list) {
    return list.map((s) => {
      if (s.t === 'text') return document.createTextNode(s.s);
      if (s.t === 'code') return el('code', '', s.s);
      const e = el({ b: 'strong', i: 'em', s: 's', a: 'a' }[s.t] ?? 'span');
      if (s.t === 'a') { e.href = s.href; e.target = '_blank'; e.rel = 'noopener noreferrer'; }
      e.append(...spans(s.c));
      return e;
    });
  }
  function block(b) {
    const put = (tag, c) => { const e = el(tag); e.dir = 'auto'; e.append(...spans(c)); return e; };
    switch (b.t) {
      case 'h': return put('h3', b.c);
      case 'ul': case 'ol': {
        const l = el(b.t);
        if (b.t === 'ol' && b.start > 1) l.start = b.start;
        for (const it of b.items) { const li = put('li', it.c); if (it.sub) li.append(block({ ...it.sub })); l.append(li); }
        return l;
      }
      case 'quote': { const q = el('blockquote'); q.append(...b.c.map(block)); return q; }
      case 'code': { const p = el('pre'); p.tabIndex = 0; p.append(el('code', '', b.s)); return p; }
      case 'hr': return el('hr');
      case 'table': {
        const t = el('table'), row = (cells, tag) => { const r = el('tr'); r.append(...cells.map((c) => put(tag, c))); return r; }, w = el('div', 'table');
        t.append(row(b.head, 'th'), ...b.rows.map((r) => row(r, 'td'))); w.tabIndex = 0; w.append(t);
        return w;
      }
      case 'src': { const p = el('p', 'hint'); p.append('Sources: ', ...spans(b.c)); return p; }
      default: return put('p', b.c);
    }
  }
  function words(box, text, streaming) {
    box.replaceChildren(...J.md.blocks(text).map(block));
    if (!streaming) return;
    const caret = el('i', 'caret'); caret.setAttribute('aria-hidden', 'true');
    let host = box.lastElementChild ?? box;
    while (host.lastElementChild && /^(UL|OL|LI|BLOCKQUOTE|PRE|DIV|TABLE|TR)$/.test(host.tagName)) host = host.lastElementChild;
    host.append(caret);
  }

  // ---------- following the newest, unless the user scrolled up ----------
  const down = () => log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  const toEnd = () => { log.scrollTop = log.scrollHeight; };
  log.addEventListener('scroll', () => { follow = down(); if (follow) jump.hidden = true; J.app?.place(false); }, { passive: true });
  jump.addEventListener('click', () => { follow = true; jump.hidden = true; toEnd(); });
  new ResizeObserver(() => { if (follow) toEnd(); }).observe(log);
  const settle = () => { if (follow) toEnd(); else if (log.scrollHeight - log.clientHeight > 60) jump.hidden = false; };

  function add(e, mine = false) {
    if (mine) follow = true;
    msgs.append(e); settle(); J.app?.set({ empty: false });
    return e;
  }
  function you(text, id, picture, file) {
    if (id && shown.has(id)) return;
    if (id) shown.add(id);
    const e = el('p', 'you', text); e.dir = 'auto'; if (id) e.dataset.id = id;
    if (picture) { const i = new Image(); i.src = picture; i.alt = 'The photo you sent'; e.prepend(i); } else if (file) { const f = el('span', 'file', file); f.dir = 'auto'; f.prepend(icon('file')); e.prepend(f); }
    before = text;
    add(e, true);
  }

  // ---------- Jarvis ----------
  function reply(id) {
    let r = replies.get(id);
    if (r) return r;
    const box = el('article', 'him'), steps = el('details', 'steps now'), sum = el('summary'), list = el('ul'), body = el('div', 'words'), acts = el('div', 'acts');
    steps.open = true; steps.hidden = true; steps.append(sum, list);
    const act = (name, label, run) => { const b = el('button', 'icon'); b.type = 'button'; b.setAttribute('aria-label', label); b.append(icon(name)); b.addEventListener('click', (e) => { e.stopPropagation(); run(); }); acts.append(b); };
    box.dataset.id = id;
    r = { box, steps, sum, list, body, acts, text: '', n: 0, asked: before };
    act('copy', 'Copy this answer', () => { const t = r.text; (navigator.clipboard?.writeText(t) ?? Promise.reject(new Error('no clipboard'))).then(() => J.toast('Copied.'), () => J.toast("This phone didn't let me copy. Hold the text to select it.")); });
    if (r.asked) act('again', 'Ask again', () => J.app.ask(r.asked));
    acts.hidden = true;
    box.append(steps, body, acts);
    // Older answers show their two buttons when touched.
    box.addEventListener('click', () => { if (!String(getSelection())) box.classList.toggle('show'); });
    replies.set(id, r); shown.add(id);
    add(box);
    return r;
  }
  function stepTo(r, text) {
    for (const li of r.list.querySelectorAll('.now')) li.classList.remove('now');
    if (!text) return;
    const s = text.replace(/^./, (c) => c.toUpperCase());
    r.steps.hidden = false; r.n++; r.list.append(el('li', 'now', s)); settle();
  }
  function done(r) {
    stepTo(r, '');
    r.box.removeAttribute('aria-busy');
    r.steps.classList.remove('now'); r.steps.open = false;
    r.sum.replaceChildren(r.n === 1 ? '1 step' : `${r.n} steps`, icon('down'));
    for (const e of msgs.querySelectorAll('.last')) e.classList.remove('last');
    r.box.classList.add('last'); r.acts.hidden = false;
  }

  J.chat = {
    you,
    clear() { msgs.replaceChildren(); shown.clear(); replies.clear(); follow = true; jump.hidden = true; before = ''; J.app?.set({ empty: true }); },
    /** Goes to one message and marks it for a moment. */
    show(id) {
      const e = [...msgs.children].find((x) => x.dataset.id === id);
      if (!e) return;
      follow = false; e.scrollIntoView({ block: 'start' });
      e.classList.add('found'); setTimeout(() => e.classList.remove('found'), 2400);
    },
    picture(jpeg) {
      const box = el('div', 'him'), f = el('figure'), i = new Image();
      i.alt = 'A card Jarvis drew on your Mac'; i.src = `data:image/jpeg;base64,${jpeg}`; i.onload = settle;
      f.append(i); box.append(f); add(box);
    },
    /** A message of kind you, say or agent. Returns the whole answer once it is there. */
    on(m) {
      if (m.kind === 'you') { you(m.text, m.id, m.picture ?? J.attach.picture(m.attach), m.file); return null; }
      if (m.kind === 'say') { if (m.id && shown.has(m.id)) return null; const r = reply(m.id ?? `s${shown.size}`); r.text = m.text; words(r.body, m.text, false); done(r); settle(); return m.text; }
      if (m.final && m.old && shown.has(m.id)) return null;
      const r = reply(m.id);
      if (m.state === 'start') r.box.setAttribute('aria-busy', 'true');
      if (m.tool) stepTo(r, m.tool);
      if (m.delta) { r.text += m.delta; stepTo(r, ''); words(r.body, r.text, true); settle(); }
      if (!m.final) return null;
      r.text = m.text || r.text || (m.error ? m.error : 'Done.');
      if (m.error) r.box.classList.add('bad');
      words(r.body, r.text, false); done(r); settle();
      return r.text;
    },
  };
})();

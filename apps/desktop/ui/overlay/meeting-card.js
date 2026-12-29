// The card for a meeting that starts soon: its name, time and place, with Join where there's a link. At the top of the
// top-right corner, above the steps and the background agents (agent-home.js places them). The agent decides what shows and
// for how long (agent/src/planner/meetings.mjs); a button sends the meeting's number, never a link.
// API: Jarvis.meetingCard.set({ items: [{ id, title, when, place, join }] }) .el .rect()   no items: it goes
(() => {
  const R = window.Jarvis;
  /** What a screen reader hears for one meeting. */
  R.meetingWords = (i) => [i.title, i.when, i.place].filter(Boolean).join(', ');
  if (typeof document === 'undefined') return;

  const style = document.createElement('style');
  style.textContent = `
.mt-list { list-style: none; margin: 0; padding: 0; max-height: 45vh; overflow-y: auto; }
.mt-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; column-gap: 10px; padding: 9px 12px 9px 14px; }
.mt-row + .mt-row { border-top: 1px solid rgba(111, 214, 255, .09); }
.mt-title { font-size: 13.5px; line-height: 1.35; font-weight: 600; color: var(--ink); overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.mt-when { font-size: 12px; line-height: 1.4; color: var(--ink-2); overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.mt-foot { display: flex; justify-content: flex-end; padding: 0 12px 11px 14px; }
`;
  document.head.appendChild(style);
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const button = (cls, text, label, click) => { const b = mk('button', cls, text); b.type = 'button'; b.setAttribute('aria-label', label); b.addEventListener('click', click); return b; };

  const el = mk('section', 'ah mt gone'), inner = mk('div', 'ah-in'), head = mk('div', 'ah-head'), dot = mk('span', 'ah-dot'), name = mk('span', 'ah-count', 'Coming up');
  const list = mk('ul', 'mt-list'), foot = mk('div', 'mt-foot'), live = mk('div', 'ah-live');
  el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Meeting coming up'); dot.setAttribute('aria-hidden', 'true'); live.setAttribute('aria-live', 'polite');
  foot.append(button('ah-chip', 'Dismiss', 'Dismiss the meeting alert', () => R.sendMeeting?.({ do: 'dismiss' })));
  head.append(dot, name); inner.append(head, list, foot); el.append(inner, live);

  let goneT = 0;
  function row(i) {
    const li = mk('li', 'mt-row'), text = mk('div'), title = mk('div', 'mt-title', i.title), when = mk('div', 'mt-when');
    const place = mk('bdi', '', i.place); // a place in another script doesn't turn the time around
    title.dir = 'auto'; when.append(i.when, ...(i.place ? [' · ', place] : []));
    text.append(title, when); li.append(text);
    if (i.join) li.append(button('ah-chip yes', 'Join', `Join ${i.title}`, () => R.sendMeeting?.({ do: 'join', id: i.id })));
    return li;
  }
  R.meetingCard = {
    el,
    set(m) {
      const items = (m.items ?? []).filter((i) => i?.title);
      clearTimeout(goneT);
      if (!items.length) {
        live.textContent = ''; el.classList.remove('on');
        goneT = setTimeout(() => { el.classList.add('gone'); list.replaceChildren(); }, 270);
        return;
      }
      if (el.classList.contains('gone')) R.sfx?.play('page');
      list.replaceChildren(...items.map(row));
      live.textContent = items.map(R.meetingWords).join('. ');
      el.classList.remove('gone'); void el.offsetWidth; el.classList.add('on');
    },
    rect() { if (el.classList.contains('gone')) return null; const r = el.getBoundingClientRect(); return r.width ? [r.left, r.top, r.width, r.height] : null; },
  };
})();

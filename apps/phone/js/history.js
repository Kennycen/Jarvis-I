// Past chats: the list by day, finding one, reading it, and carrying on with it by writing in it. The Mac keeps them;
// this phone keeps none, and the Mac does the finding (agent/src/phone/findchats.mjs).
'use strict';
(() => {
  const J = window.Jarvis, { $, el, icon } = J;
  let chats = [], open = null, goTo = null, timer = 0;
  const find = $('past-find'), q = () => find.value.trim(), ask = (more = {}) => J.link.send({ type: 'chats', ...(q() ? { q: q() } : {}), ...more });
  const DAY = 86_400_000, start = (t) => new Date(t).setHours(0, 0, 0, 0);
  function when(t) {
    const days = Math.round((start(Date.now()) - start(t)) / DAY);
    return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? new Date(t).toLocaleDateString('en-GB', { weekday: 'long' }) : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  }
  function draw() {
    const list = $('past-list');
    list.replaceChildren();
    let day = '';
    for (const c of chats) {
      const d = when(c.at);
      if (d !== day) { list.append(el('h3', '', d)); day = d; }
      const row = el('div', 'chat'), b = el('button'), bin = el('button', 'icon'); b.type = bin.type = 'button';
      const name = el('span', '', c.title); name.dir = 'auto'; b.append(name);
      if (c.hit && c.hit.text !== c.title) { const s = el('small', '', c.hit.text); s.dir = 'auto'; b.append(s); }
      if (c.id === (open?.id ?? chats.find((x) => x.now)?.id)) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', () => { goTo = c.hit ? { chat: c.id, id: c.hit.id } : null; J.link.send({ type: 'chat', id: c.id }); J.sheets.close('past'); });
      bin.append(icon('bin')); bin.setAttribute('aria-label', `Delete “${c.title}”`);
      bin.addEventListener('click', () => forget(c));
      row.append(b, bin); list.append(row);
    }
    if (!chats.length) list.append(el('p', '', q() ? 'No chat has those words.' : 'Your chats with Jarvis will be here.'));
    else if (!q()) { const all = el('button', 'wipe', 'Delete all chats'); all.type = 'button'; all.addEventListener('click', () => forget(null)); list.append(all); }
  }
  /** Deletes one chat, or all of them, after a "sure?". */
  async function forget(c) {
    const name = c && (c.title.length > 60 ? `${c.title.slice(0, 58).trim()}…` : c.title);
    const yes = await J.sheets.sure(c ? `Delete “${name}” for good? It goes from your Mac too.` : 'Delete all your chats for good? They go from your Mac too.', c ? 'Delete' : 'Delete all', c ? 'Keep it' : 'Keep them');
    if (yes) {
      ask({ type: 'forget', ...(c ? { id: c.id } : { all: true }) });
      if (open && (!c || c.id === open.id)) J.past.back();
    }
    J.sheets.open('past');
  }
  find.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(ask, 160); });
  $('past-btn').addEventListener('click', () => { find.value = ''; ask(); draw(); J.sheets.open('past'); });
  $('new-chat').addEventListener('click', () => { open = null; J.sheets.close('past'); J.link.send({ type: 'new' }); });

  J.past = {
    /** An answer to letters that have changed since is no use. */
    list(m) { if ((m.q ?? '') !== q()) return; chats = m.items; draw(); },
    /** The chat that was opened is on the page: go to what was found in it. */
    shown(m) { const g = goTo; goTo = null; if (g && (m.id === g.chat || m.now)) J.chat.show(g.id); },
    /** An old one is being read: writing in it carries on with it. */
    reading(m) { open = m && !m.now ? { id: m.id, title: m.title, day: when(m.at) } : null; J.app.set({ old: open }); },
    back() { J.link.send({ type: 'chat', id: null }); },
    /** The chat a message belongs to, when it isn't the one of now. */
    into: () => { const id = open?.id; open = null; J.app.set({ old: null }); return id; },
  };
})();

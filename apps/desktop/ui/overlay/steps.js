// The steps of a longer task ("do x, then y, then z"), ticking off as each finishes: a small panel at the top of the
// top-right corner, above the background agents (agent-home.js places both). It stays there while Jarvis moves about.
// A click on its header folds it to one line with the step being done; it stays folded until opened again.
// API: Jarvis.steps.set({ steps: [{ text, state, why }], final }) .el .rect()   state: '' | 'now' | 'ok' | 'bad'
(() => {
  const R = window.Jarvis;
  // What the header says: how far it is, and the step to show when folded.
  R.stepsLine = (steps, final) => {
    const n = (s) => steps.filter((x) => x.state === s).length, ok = n('ok'), bad = n('bad'), all = steps.length;
    const at = steps.find((s) => s.state === 'now') ?? steps.find((s) => !s.state);
    const head = !final ? at?.text ?? 'Finishing' : bad ? `${ok} done, ${bad} skipped` : ok === all ? 'All done' : `${ok} of ${all} done`;
    return { head, count: `${ok + bad}/${all}`, part: all ? (ok + bad) / all : 0 };
  };
  if (typeof document === 'undefined') return;

  const css = `
.st-head { all: unset; box-sizing: border-box; position: relative; width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) auto 10px; align-items: center; column-gap: 9px; padding: 8px 12px 9px 14px; cursor: pointer; }
.st-head:hover { background: rgba(111, 214, 255, .07); }
.st-head:focus-visible { outline: 2px solid var(--accent); outline-offset: -3px; }
.st-title { font-size: 12.5px; line-height: 1.35; font-weight: 600; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.st-count { font-size: 11px; line-height: 1.35; font-variant-numeric: tabular-nums; color: var(--ink-2); }
.st-fold { color: var(--ink-3); transition: transform .18s var(--ease); }
.st[data-open="true"] .st-fold { transform: rotate(180deg); }
.st-bar { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: rgba(111, 214, 255, .14); }
.st-bar i { display: block; height: 100%; width: 100%; background: var(--accent); transform-origin: left; transition: transform .3s var(--ease); }
.st-bar:dir(rtl) i { transform-origin: right; }
.st-body { display: grid; grid-template-rows: 0fr; visibility: hidden; transition: grid-template-rows .18s var(--ease), visibility 0s linear .18s; }
.st[data-open="true"] .st-body { grid-template-rows: 1fr; visibility: visible; transition: grid-template-rows .18s var(--ease), visibility 0s; }
.st-list { list-style: none; margin: 0; padding: 0; min-height: 0; overflow: hidden; }
.st-row { display: grid; grid-template-columns: 14px minmax(0, 1fr); column-gap: 9px; padding: 3px 12px 3px 14px; font-size: 12px; line-height: 18px; color: var(--ink-3); }
.st-row:first-child { padding-top: 8px; }
.st-row:last-child { padding-bottom: 9px; }
.st-row svg { width: 14px; height: 18px; display: block; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.st-words { overflow-wrap: anywhere; }
.st-row[data-state="now"] { color: var(--ink); background: rgba(111, 214, 255, .09); }
.st-row[data-state="now"] svg { color: var(--accent); }
.st-row[data-state="ok"] svg { color: var(--ink-2); }
.st-row[data-state="bad"] svg, .st-why { color: var(--note); }
.st-why { display: block; font-size: 11px; line-height: 15px; }
.st-row[data-state="now"] .dot { animation: st-now 1.4s ease-in-out infinite; }
@keyframes st-now { 50% { opacity: .3; } }
@media (prefers-reduced-motion: reduce) { .st-bar i, .st-body, .st[data-open="true"] .st-body, .st-fold { transition: none; } .st-row[data-state="now"] .dot { animation: none; } }
@media (forced-colors: active) { .st-bar i { background: Highlight; } }
`;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
  const mk = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  // Told apart by shape, not only by colour: an empty ring, a ring with a dot, a tick, a cross.
  const MARK = {
    '': '<circle cx="7" cy="9" r="4.5"/>', now: '<circle cx="7" cy="9" r="5.5"/><circle class="dot" cx="7" cy="9" r="2" fill="currentColor"/>',
    ok: '<path d="M2.5 9.5l3 3 6-7"/>', bad: '<path d="M3.5 5.5l7 7M10.5 5.5l-7 7"/>',
  };
  const SAID = { '': 'to do', now: 'doing this now', ok: 'done', bad: 'skipped' };

  const el = mk('section', 'ah st gone'), inner = mk('div', 'ah-in'), head = mk('button', 'st-head'), title = mk('span', 'st-title'), count = mk('span', 'st-count');
  const bar = mk('span', 'st-bar'), fill = mk('i'), body = mk('div', 'st-body'), list = mk('ol', 'st-list'), live = mk('div', 'ah-live');
  el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Steps of this task');
  live.setAttribute('aria-live', 'polite'); head.type = 'button'; title.dir = 'auto'; bar.setAttribute('aria-hidden', 'true');
  list.id = 'st-list'; head.setAttribute('aria-controls', 'st-list');
  bar.append(fill); head.append(title, count);
  head.insertAdjacentHTML('beforeend', '<svg class="st-fold" width="10" height="6" viewBox="0 0 10 6" aria-hidden="true" focusable="false"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>');
  head.append(bar); body.append(list); inner.append(head, body); el.append(inner, live);

  const KEY = 'jarvis.stepsFolded';
  let open = true, steps = [], hideT = 0, goneT = 0, over = false, ending = false;
  try { open = localStorage.getItem(KEY) !== '1'; } catch {}
  const paintOpen = () => { el.dataset.open = String(open); head.setAttribute('aria-expanded', String(open)); };
  paintOpen();
  head.addEventListener('click', () => { open = !open; try { localStorage.setItem(KEY, open ? '0' : '1'); } catch {} paintOpen(); if (ending) leave(4000); });
  // Read it as long as the pointer or the keyboard is on it.
  el.addEventListener('pointerenter', () => { over = true; });
  el.addEventListener('pointerleave', () => { over = false; });

  function leave(ms) {
    clearTimeout(hideT);
    hideT = setTimeout(() => {
      if (over || el.contains(document.activeElement)) return leave(1500);
      ending = false;
      el.classList.remove('on');
      goneT = setTimeout(() => { el.classList.add('gone'); steps = []; }, 270);
    }, ms);
  }
  function row(s) {
    const li = mk('li', 'st-row'), words = mk('span', 'st-words'), said = mk('span', 'ah-live');
    li.dataset.state = s.state || '';
    li.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 14 18" aria-hidden="true" focusable="false">${MARK[s.state] ?? MARK['']}</svg>`);
    words.dir = 'auto'; words.textContent = s.text;
    said.textContent = ` (${SAID[s.state] ?? SAID['']})`; words.append(said);
    if (s.state === 'bad' && s.why) { const why = mk('span', 'st-why'); why.dir = 'auto'; why.textContent = s.why; words.append(why); }
    li.append(words);
    return li;
  }
  R.steps = {
    el,
    set(e) {
      const next = (e.steps ?? []).filter((s) => s?.text);
      if (!next.length) return;
      const same = steps.length === next.length && steps.every((s, i) => s.text === next[i].text), turned = (to) => same && next.some((s, i) => s.state === to && steps[i].state !== to);
      if (turned('bad')) R.sfx?.play('error'); else if (turned('ok')) R.sfx?.play('tick'); else if (!same) R.sfx?.play('page');
      steps = next;
      const line = R.stepsLine(steps, !!e.final);
      title.textContent = title.title = line.head; count.textContent = line.count; fill.style.transform = `scaleX(${line.part})`;
      head.setAttribute('aria-label', `${line.head}. ${line.count.replace('/', ' of ')} steps finished.`);
      list.replaceChildren(...steps.map(row));
      if (live.textContent !== line.head) live.textContent = line.head;
      clearTimeout(hideT); clearTimeout(goneT);
      el.classList.remove('gone'); void el.offsetWidth; el.classList.add('on');
      ending = !!e.final;
      // Something skipped takes longer to read.
      if (ending) leave(steps.some((s) => s.state === 'bad') ? 10_000 : 4500);
    },
    rect() { if (el.classList.contains('gone')) return null; const r = el.getBoundingClientRect(); return r.width ? [r.left, r.top, r.width, r.height] : null; },
  };
})();

// What a visual can show in rows: cells and a timeline. Each thing keeps its state as plain data (core.js copies it per step) and draws one state.
(() => {
  const K = window.JarvisKit, { el, thing, setMarks, MEANINGS } = K;

  // A number, maybe with a unit: never broken over two rows.
  const NUMBER = /^\S*\d\S*( \S{1,4})?$/, wide = K.widths = new Map(); // wide: a value → its longest word, in text sizes
  const longest = (v, f) => { if (!wide.has(v)) wide.set(v, Math.max(0, ...v.split(/\s+/).map((q) => K.textW(q, `600 100px ${f}`) / 100))); return wide.get(v); };
  /** Whether a word has too little room in its cell. A Latin one may be hyphenated once, others not at all. */
  const squeezed = (cell) => {
    const e = cell.children[1], v = e.textContent, css = getComputedStyle(e);
    return !!v && !e.classList.contains('number') && longest(v, css.fontFamily) * parseFloat(css.fontSize) > (e.clientWidth - 2 * parseFloat(css.paddingLeft)) * (/^[\u0000-\u024f\s]*$/.test(v) ? 1.5 : 1) + 1;
  };
  /** Rows or grids of values, to compare, swap and mark. */
  K.api.cells = (values, { label, columns } = {}) => {
    const list = [...values], root = el('figure', 'cells'), row = el('div', 'row');
    if (label) root.append(el('figcaption', '', label));
    root.append(row); row.setAttribute('role', 'list');
    if (columns) { row.classList.add('grid'); row.style.setProperty('--columns', columns); }
    const nodes = list.map(() => { const c = el('div', 'cell'); c.setAttribute('role', 'listitem'); const sign = el('span', 'sign'); sign.setAttribute('aria-hidden', 'true'); c.append(sign, el('span', 'value', ''), el('span', 'note', '')); return c; });
    row.append(...nodes);
    const t = thing(root, { order: list.map((v, id) => ({ id, v: String(v) })), marks: {}, notes: {} }, (s, { still, ms }) => {
      const was = still ? null : new Map(nodes.map((n) => [n, n.getBoundingClientRect()]));
      s.order.forEach(({ id, v }, i) => {
        const c = nodes[id], m = s.marks[i];
        if (row.children[i] !== c) row.insertBefore(c, row.children[i] ?? null);
        if (m) c.dataset.mark = m; else delete c.dataset.mark;
        c.children[0].textContent = m ? MEANINGS[m] : ''; c.children[1].textContent = v; c.children[1].classList.toggle('number', NUMBER.test(v)); c.children[2].textContent = s.notes[i] ?? '';
      });
      was?.forEach((a, c) => { const b = c.getBoundingClientRect(), dx = a.x - b.x, dy = a.y - b.y; if (Math.abs(dx) + Math.abs(dy) > 1) c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: ms, easing: 'ease-in-out' }); });
    }, list.length);
    // A list reads as one row: it only takes more when it would get too small (core.js, resize).
    if (!columns) { t.shapes = 2; t.lay = (way) => row.classList.toggle('one', !way); t.over = () => row.offsetWidth > root.parentElement.clientWidth + 1; }
    else {
      const tight = () => row.scrollWidth > row.clientWidth + 1;
      t.over = () => tight() || nodes.some(squeezed);
      t.wrong = () => (tight() ? [`“${nodes.map((c) => c.children[1].textContent).reduce((a, b) => (b.length > a.length ? b : a), '')}” has no room in ${columns} columns: use fewer columns or shorter values.`] : []);
    }
    const known = (i) => { if (!(Number.isInteger(i) && i >= 0 && i < list.length)) throw new Error(`There is no cell ${i}: this one has ${list.length}, counted from 0.`); };
    return {
      mark(i, m) { setMarks(t.state.marks, i, m, known); },
      swap(i, j) { known(i); known(j); const o = t.state.order; [o[i], o[j]] = [o[j], o[i]]; [list[i], list[j]] = [list[j], list[i]]; },
      set(i, v) { known(i); t.state.order[i].v = String(v); list[i] = v; },
      note(i, words) { known(i); if (words == null || words === '') delete t.state.notes[i]; else t.state.notes[i] = String(words); },
      get values() { return [...list]; },
    };
  };

  /** What happened when, from top to bottom. */
  K.api.timeline = (items) => {
    const root = el('ol', 'timeline');
    const rows = items.map(({ when, text }) => { const li = el('li'), sign = el('span', 'sign'); sign.setAttribute('aria-hidden', 'true'); li.append(el('span', 'when', when), sign, el('span', 'what', text)); root.append(li); return li; });
    const t = thing(root, { marks: {} }, (s) => rows.forEach((li, i) => { const m = s.marks[i]; if (m) li.dataset.mark = m; else delete li.dataset.mark; li.children[1].textContent = m ? MEANINGS[m] : ''; }), items.length);
    return { mark: (i, m) => setMarks(t.state.marks, i, m, (n) => { if (!rows[n]) throw new Error(`There is no moment ${n}: this timeline has ${rows.length}, counted from 0.`); }) };
  };
})();

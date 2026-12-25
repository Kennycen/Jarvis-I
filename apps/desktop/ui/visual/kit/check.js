// Looks at every step for what would read badly: words on top of each other, cut off or too small, too much at once. The
// answers go back to the AI that wrote the program (agent/src/visuals/desk.mjs), so they say what to change.
(() => {
  const K = window.JarvisKit;
  const SMALLEST = 13, ROOM = 330, SAID = 12;
  const short = (s) => { const t = s.replace(/\s+/g, ' ').trim(); return `“${t.length > 40 ? `${t.slice(0, 39)}…` : t}”`; };

  /** Every piece of text on the board, where it really is: { words, r, size, el }. */
  function texts() {
    const out = [], walk = document.createTreeWalker(K.fit, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let n; (n = walk.nextNode());) {
      const e = n.parentElement;
      // Not on the page in this step: Chrome still gives hidden drawn words a size.
      if (!n.data.trim() || e.closest('style, title, [hidden], [aria-hidden="true"]')) continue;
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const by = e.getScreenCTM ? Math.hypot(e.getScreenCTM().a, e.getScreenCTM().b) : 1; // a drawing's own units
      const size = parseFloat(getComputedStyle(e).fontSize) * by, mid = (r.top + r.bottom) / 2, half = e.getScreenCTM ? Math.min(r.height, size * 1.15) / 2 : r.height / 2;
      // Drawn words by the height of their letters: WebKit counts the empty space above and below them too.
      out.push({ words: n.data, r: { left: r.left, right: r.right, width: r.width, top: mid - half, bottom: mid + half }, size, el: e });
    }
    return out;
  }
  const over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3;
  // The browser sets a formula itself: a power sits close to its letter.
  const together = (a, b) => { const m = a.closest('math'); return m && m === b.closest('math'); };

  function look() {
    const found = [], all = texts(), b = K.board.getBoundingClientRect();
    for (const t of all) {
      if (t.size < SMALLEST - 0.2) found.push(`${short(t.words)} is too small to read: at least ${SMALLEST} px.`);
      if (t.r.left < b.left - 1 || t.r.right > b.right + 1) found.push(`${short(t.words)} is outside the picture: use fewer or shorter words.`);
      const box = !t.el.closest('.under') && t.el.closest('[data-box]')?.firstElementChild.getBoundingClientRect(); // a shape, then the words in it
      if (box && (t.r.left < box.left - 1 || t.r.right > box.right + 1 || t.r.top < box.top - 3 || t.r.bottom > box.bottom + 3)) found.push(`${short(t.words)} is cut off: use fewer words.`);
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (all[i].el !== all[j].el && !together(all[i].el, all[j].el) && over(all[i].r, all[j].r)) found.push(`${short(all[i].words)} and ${short(all[j].words)} are on top of each other: give one a free place.`);
    for (const t of K.things) if (!t.el.hasAttribute('hidden') && t.wrong) found.push(...t.wrong());
    if (K.fit.offsetHeight > Math.max(K.board.clientHeight - 23, ROOM)) found.push("There is too much at once: it doesn't fit. Show less, or spread it over more steps.");
    return found;
  }

  K.check = () => {
    if (K.failed) return [K.failed];
    if (!K.things.length) return ['Nothing is drawn.'];
    const at = K.at, found = new Map(); // what → the first step it's in
    K.shots.forEach((s, n) => {
      K.show(n);
      if (s.line.length > K.LINE) found.set(`the line has ${s.line.length} letters: at most ${K.LINE}.`, n);
      for (const p of look()) if (!found.has(p)) found.set(p, n);
    });
    K.go(at);
    const said = [...found].slice(0, SAID).map(([p, n]) => (K.steps.length ? `Step ${n + 1}: ${p}` : p));
    return [...said, ...K.tryEnds()];
  };
})();

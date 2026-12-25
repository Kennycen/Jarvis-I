// What the drawn things (boxes, charts, scenes) share: SVG elements, how wide words are, and how much room there is.
(() => {
  const K = window.JarvisKit, NS = 'http://www.w3.org/2000/svg';
  /** An SVG element. Words go in as text. */
  const svg = (tag, set = {}, words) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(set)) if (v != null) e.setAttribute(k, v); if (words != null) e.textContent = String(words); return e; };

  const pen = document.createElement('canvas').getContext('2d'), SANS = '"Saira", "Jarvis Arabic", system-ui, sans-serif';
  const font = (px, weight = 500) => `${weight} ${px}px ${SANS}`;
  const textW = (words, f) => { pen.font = f; return pen.measureText(words).width; };
  /** Words → rows no wider than w. A long word that is much too wide is broken; a little too wide
   *  (loose), it sticks out and its box grows. Numbers and short words are never broken: "20-12" reads as something else.
   *  They stick out, and whoever asked sees that. */
  const breaks = (word) => word.length > 5 && !/\d/.test(word);
  function wrapRows(words, w, f, loose = 1.35) {
    const rows = [], parts = String(words).split(/\s+/).filter(Boolean).flatMap((word) => {
      const out = [];
      while (breaks(word) && textW(word, f) > w * loose) { let n = word.length - 1; while (n > 2 && textW(`${word.slice(0, n)}-`, f) > w) n--; if (word.length - n < 3) n = word.length - 3; out.push(`${word.slice(0, n)}-`); word = word.slice(n); }
      return [...out, word];
    });
    for (const p of parts) { const last = rows.at(-1); if (last != null && !last.endsWith('-') && textW(`${last} ${p}`, f) <= w) rows[rows.length - 1] = `${last} ${p}`; else rows.push(p); }
    return rows.length ? rows : [''];
  }
  /** The text size now, and the width and height a drawing can have. It takes the height there is, but never so much that
   *  a smaller text size wouldn't make it smaller too. */
  function room(node, least, most) {
    const em = parseFloat(K.fit.style.fontSize) || 15, w = node.parentElement.clientWidth;
    return { em, w, h: Math.min(most, Math.max(least, (K.board.clientHeight - 24) / em)) * em, px: Math.min(17, Math.max(13, em * 0.85)) };
  }
  const size = (node, w, h, uw = w, uh = h) => { node.setAttribute('viewBox', `0 0 ${uw} ${uh}`); node.setAttribute('width', w); node.setAttribute('height', h); };
  Object.assign(K, { svg, font, textW, wrapRows, room, size });
})();

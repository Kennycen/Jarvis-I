// The kit's steps: k.step(line, change) makes one, and the bar under the picture goes through them. Each step's change
// runs once, at the start; what it leaves is copied, so going back is showing the copy before.
(() => {
  const K = window.JarvisKit, { el, foot } = K;
  const MOST = 60, LINE = 140;

  K.api.step = (line, change) => {
    const n = K.steps.length + 1;
    if (n > MOST) throw new Error(`More than ${MOST} steps: show a smaller example.`);
    K.calm();
    try { change?.(); } catch (e) { throw new Error(`Step ${n}: ${e?.message ?? e}`); }
    K.steps.push({ line: String(line ?? ''), states: K.copy() });
  };
  K.LINE = LINE;

  const said = el('p', 'line'), bar = el('div', 'bar');
  said.setAttribute('aria-live', 'polite');
  const button = (cls, words, press) => { const b = el('button', cls, words); b.type = 'button'; b.addEventListener('click', press); return b; };
  const back = button('back', 'Back', () => by(-1)), play = button('play', 'Play', () => (timer ? stop() : begin())), next = button('next', 'Next', () => by(1));
  const count = el('span', 'count'), label = el('label', '', 'Speed'), speed = el('input');
  Object.assign(speed, { type: 'range', min: 0.5, max: 2, step: 0.25, id: 'speed' }); speed.value = 1; label.htmlFor = 'speed';
  const pace = el('span', 'pace');
  pace.append(label, speed);
  bar.append(back, play, next, count, pace);
  foot.append(said, bar);

  let timer = null;
  function stop() { clearTimeout(timer); timer = null; play.textContent = 'Play'; }
  const last = () => K.shots.length - 1;
  // Long enough to read the line.
  const time = () => Math.max(1400, K.shots[K.at].line.split(/\s+/).length * 260) / speed.value;
  function tick() { timer = setTimeout(() => { go(K.at + 1, true); if (K.at < last()) tick(); else stop(); }, time()); }
  function begin() { if (K.at >= last()) go(0); play.textContent = 'Pause'; tick(); }
  function by(d) { stop(); go(K.at + d, true); }

  function go(n, move = false) {
    K.at = Math.max(0, Math.min(last(), n));
    K.show(K.at, { move, ms: 450 / speed.value });
    said.textContent = K.shots[K.at].line; said.dir = 'auto';
    count.textContent = `${K.at + 1} of ${K.shots.length}`;
    // Not `disabled`: that would take the keyboard away from the button just pressed.
    back.setAttribute('aria-disabled', K.at === 0); next.setAttribute('aria-disabled', K.at === last());
  }
  Object.assign(K, { go, stop, ready: () => { foot.hidden = !K.steps.length; bar.hidden = K.steps.length < 2; } });
  Object.defineProperty(K, 'count', { get: () => K.shots.length });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || bar.hidden) return;
    const on = e.target?.closest?.('input, select, button')?.tagName;
    const ahead = document.documentElement.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && on !== 'INPUT' && on !== 'SELECT') { e.preventDefault(); by(e.key === ahead ? 1 : -1); }
    else if (e.key === ' ' && !on) { e.preventDefault(); play.click(); }
  });
})();

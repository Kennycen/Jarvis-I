// The page of a visual's window. It holds the sealed frame, tells the shell it's still alive, and passes the check's
// result on. What comes out of the frame was written by an AI: only the messages below are read, and as plain data.
// In: window.__visual({ do: open | load | show, … }). Out: visual_say({ what: ready | alive | asleep | awake | checked | closed | full }).
(() => {
  const KIT = ['../overlay/flowlines.js', '../overlay/charts.js', 'kit/core.js', 'kit/steps.js', 'kit/things.js', 'kit/picture.js', 'kit/boxes.js', 'kit/chart.js', 'kit/formula.js', 'kit/scene.js', 'kit/check.js'], CSS = ['kit/kit.css'];
  const say = (msg) => window.__TAURI__?.core.invoke('visual_say', { msg }).catch(() => {});
  const read = (files) => Promise.all(files.map((f) => fetch(f).then((r) => r.text()))).then((t) => t.join('\n'));
  const files = Promise.all([read(KIT), read(CSS)]);
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  let up = null, coming = null; // the frame on show, and the one being checked: { id, el, answered }
  const mine = (source) => [up, coming].find((f) => f && f.el.contentWindow === source);

  async function load({ id, program, lang }) {
    coming?.el.remove();
    const f = (coming = { id, el: document.createElement('iframe'), answered: true });
    f.el.setAttribute('sandbox', 'allow-scripts');
    f.el.setAttribute('referrerpolicy', 'no-referrer');
    f.el.className = 'coming';
    const [kit, css] = await files;
    if (coming !== f) return;
    f.el.srcdoc = Jarvis.visualFrame.page({ kit, css, program, lang, reduced: still.matches, fonts: '' });
    document.getElementById('stage').append(f.el);
  }
  function show({ id }) {
    if (coming?.id !== id) return;
    up?.el.remove();
    up = coming; coming = null;
    up.el.className = '';
  }
  window.__visual = (m) => ({ load, show })[m.do]?.(m);

  addEventListener('message', (e) => {
    const f = mine(e.source);
    if (!f || e.source !== f.el.contentWindow || !e.data || typeof e.data !== 'object') return;
    if (e.data.pong) f.answered = true;
    if (e.data.checked && Array.isArray(e.data.problems)) say({ what: 'checked', id: f.id, problems: e.data.problems.slice(0, 20).map((p) => String(p).slice(0, 300)) });
  });
  // Alive means every frame answered the last question too, not only this page.
  function beat() {
    const all = [up, coming].filter((f) => f?.el.contentWindow);
    if (all.every((f) => f.answered)) say({ what: 'alive' });
    for (const f of all) { f.answered = false; f.el.contentWindow.postMessage({ ping: true }, '*'); }
  }
  setInterval(beat, 1000);
  document.addEventListener('visibilitychange', () => say({ what: document.hidden ? 'asleep' : 'awake' }));
  say({ what: 'ready' });
})();

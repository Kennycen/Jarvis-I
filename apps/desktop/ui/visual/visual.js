// The page of a visual's window. It holds the sealed frame, tells the shell it's still alive, and passes the check's
// result on. What comes out of the frame was written by an AI: only the messages below are read, and as plain data.
// In: window.__visual({ do: open (drawing: what is being made) | load (id, title, program, lang) | show (id) | idle }). Out: visual_say({ what: ready | alive | asleep | awake | checked | closed | full }).
(() => {
  const KIT = ['../overlay/flowlines.js', '../overlay/charts.js', 'kit/core.js', 'kit/steps.js', 'kit/things.js', 'kit/picture.js', 'kit/boxes.js', 'kit/chart.js', 'kit/formula.js', 'kit/scene.js', 'kit/check.js'], CSS = ['kit/kit.css'];
  const say = (msg) => window.__TAURI__?.core.invoke('visual_say', { msg }).catch(() => {});
  const read = (files) => Promise.all(files.map((f) => fetch(f).then((r) => r.text()))).then((t) => t.join('\n'));
  // The fonts go into the frame as text: it can't fetch anything.
  const FONTS = [['Saira', 'saira', 'font-weight:100 900;font-stretch:50% 125%'], ['Martian Mono', 'martian-mono', 'font-weight:100 800'],
    ['Jarvis Arabic', 'readex-pro-arabic', 'font-weight:160 700;unicode-range:U+0600-06FF,U+0750-077F,U+08A0-08FF,U+FB50-FDFF,U+FE70-FEFF,U+200C-200F,U+2010-2011,U+204F']];
  const data = (blob) => new Promise((yes) => { const r = new FileReader(); r.onload = () => yes(String(r.result).replace(/^data:[^,]*/, 'data:font/woff2;base64')); r.readAsDataURL(blob); });
  const fonts = Promise.all(FONTS.map(async ([name, file, more]) => `@font-face{font-family:"${name}";src:url(${await data(await fetch(`../shared/fonts/${file}.woff2`).then((r) => r.blob()))}) format("woff2");${more}}`)).then((all) => all.join('')).catch(() => '');
  const files = Promise.all([read(KIT), read(CSS), fonts]);
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  const $ = (id) => document.getElementById(id);

  let up = null, coming = null; // the frame on show, and the one being checked: { id, el, title, answered }
  const mine = (source) => [up, coming].find((f) => f && f.el.contentWindow === source);

  function open({ drawing }) {
    $('drawing').textContent = `Drawing ${drawing}…`;
    $('drawing').hidden = false;
    document.body.classList.toggle('empty', !up);
  }
  const idle = () => { $('drawing').hidden = true; };
  async function load({ id, title, program, lang }) {
    coming?.el.remove();
    const f = (coming = { id, title, el: document.createElement('iframe'), answered: true });
    f.el.setAttribute('sandbox', 'allow-scripts');
    f.el.setAttribute('referrerpolicy', 'no-referrer');
    f.el.className = 'coming';
    const [kit, css, fonts] = await files;
    if (coming !== f && up !== f) return; // another one came, or this one is shown already
    f.el.srcdoc = Jarvis.visualFrame.page({ kit, css, program, lang, reduced: still.matches, fonts });
    $('stage').append(f.el);
  }
  function show({ id }) {
    if (coming?.id !== id) return;
    up?.el.remove();
    up = coming; coming = null;
    up.el.className = '';
    $('title').textContent = document.title = up.title ?? '';
    document.body.classList.remove('empty');
    idle();
  }
  window.__visual = (m) => ({ open, load, show, idle })[m.do]?.(m);

  const close = () => say({ what: 'closed' });
  $('close').addEventListener('click', close);
  $('full').addEventListener('click', () => say({ what: 'full' }));
  $('head').addEventListener('mousedown', (e) => { if (e.button === 0 && e.detail < 2 && !e.target.closest('button')) window.__TAURI__?.core.invoke('drag_window').catch(() => {}); });
  $('head').addEventListener('dblclick', (e) => { if (!e.target.closest('button')) say({ what: 'full' }); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  addEventListener('message', (e) => {
    const f = mine(e.source);
    if (!f || e.source !== f.el.contentWindow || !e.data || typeof e.data !== 'object') return;
    if (e.data.pong) f.answered = true;
    if (e.data.esc && f === up) close(); // Esc, while the frame has the keyboard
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

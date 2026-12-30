// The live cameras' window. It gets more cameras than it shows, tries them, and puts the next one in the place of one that is
// off, blocked or only a recording. Each plays in a page of its own from the agent (agent/src/livecams/player.mjs), around YouTube's player.
// In: window.__cams({ do: open (finding) | show (id, want, player, cams) | more (id, cams) | idle }).
// Out: cams_say({ what: ready | cam (id, cam, ok, why: recording | blocked | net | offline | slow) | settled (id, up) | others | full | closed }).
(() => {
  // One that works needs 1 to 3 seconds, but one start in four hangs, and a fresh player mostly frees it (measured, 29 December 2026).
  // A camera that is off hangs too, and gives no answer at all.
  const AGAIN = 3500, TRIES = 3;
  const HURRY = 4000; // so the last one doesn't hold up the others, when there is another to try or they are enough to look at
  const say = (msg) => window.__TAURI__?.core.invoke('cams_say', { msg }).catch(() => {});
  const $ = (id) => document.getElementById(id), wall = $('wall');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ICON = { sound: 'M2 6v4h3l4 3V3L5 6zM11.5 5.5a3.5 3.5 0 0 1 0 5M13.5 3.5a6.5 6.5 0 0 1 0 9', big: 'M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4' };
  function button(icon, label) {
    const b = el('button'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.setAttribute('aria-pressed', 'false');
    svg.setAttribute('viewBox', '0 0 16 16'); svg.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICON[icon]); svg.append(p); b.append(svg);
    return b;
  }

  let run = null; // { id, player, queue, tiles }
  const told = (t, m) => t.frame?.contentWindow?.postMessage(m, new URL(run.player).origin);

  function tile() {
    const box = el('section', 'cam wait'), view = el('div', 'view'), bar = el('div', 'bar'), name = el('h2', 'name'), time = el('span', 'time');
    const sound = button('sound', 'Sound'), big = button('big', 'Make it big'), t = { box, view, name, time, sound, big, say: el('p', 'say'), cam: null, frame: null, late: 0, hurry: null, state: 'empty' };
    name.dir = 'auto'; t.say.setAttribute('role', 'status');
    view.append(t.say); bar.append(el('span', 'live', 'LIVE'), name, time, sound, big); box.append(view, bar);
    sound.addEventListener('click', () => hear(t, sound.getAttribute('aria-pressed') !== 'true'));
    big.addEventListener('click', () => enlarge(t, !box.classList.contains('big')));
    return t;
  }
  // One at a time, and only when they ask: a camera must not talk over Jarvis.
  function hear(t, on) {
    for (const x of run.tiles) { const now = on && x === t; if (x.sound.getAttribute('aria-pressed') === String(now)) continue; x.sound.setAttribute('aria-pressed', String(now)); told(x, { sound: now }); }
  }
  function enlarge(t, on) {
    wall.classList.toggle('one', on);
    for (const x of run.tiles) {
      const here = x === t && on;
      x.box.classList.toggle('big', here); x.big.setAttribute('aria-pressed', String(here));
      if (x === t) { x.big.title = on ? 'Show all' : 'Make it big'; x.big.setAttribute('aria-label', x.big.title); }
      if (x.state === 'live' && (x !== t || !on)) told(x, { play: !on }); // nobody sees the others: no use of the internet for them
    }
    if (on && t.sound.getAttribute('aria-pressed') !== 'true') hear(t, false);
  }

  const clock = (tz) => { try { return tz ? new Intl.DateTimeFormat([], { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format() : ''; } catch { return ''; } };
  const clocks = () => { for (const t of run?.tiles ?? []) { t.time.textContent = clock(t.cam?.tz); t.time.title = t.cam?.tz ? 'The time there' : ''; } };

  function next(t) {
    clearTimeout(t.late); clearTimeout(t.hurry); t.hurry = null; t.frame?.remove(); t.frame = null;
    t.sound.setAttribute('aria-pressed', 'false');
    const cam = run.queue.shift();
    t.cam = cam ?? null; t.state = cam ? 'trying' : 'empty';
    t.box.className = `cam wait${cam ? '' : ' none'}${t.box.classList.contains('big') ? ' big' : ''}`;
    t.name.replaceChildren(cam?.name ?? '', ...(cam?.place ? [el('small', '', cam.place)] : []));
    t.sound.hidden = t.big.hidden = !cam;
    t.say.textContent = cam ? `Connecting to ${cam.name}…` : 'No camera here right now';
    clocks();
    if (!cam) return;
    load(t, 1);
  }
  function load(t, nth) {
    const cam = t.cam, f = el('iframe');
    t.frame?.remove(); t.frame = f;
    f.title = cam.name; f.allow = 'autoplay; encrypted-media; fullscreen';
    // It can't take the window to another page.
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-presentation');
    f.src = `${run.player}#${cam.id}`;
    t.late = setTimeout(() => (nth < TRIES ? load(t, nth + 1) : failed(t, 'offline')), AGAIN);
    t.view.append(f);
  }
  function failed(t, why) { say({ what: 'cam', id: run.id, cam: t.cam.id, ok: false, why }); next(t); settle(); }
  const live = () => run.tiles.filter((t) => t.state === 'live');
  /** Tells the agent once nothing is being tried any more. */
  function settle() {
    const trying = run.tiles.filter((t) => t.state === 'trying');
    if (trying.length === 1 && run.tiles.length > 1 && live().length === run.tiles.length - 1) { const t = trying[0]; t.hurry ??= setTimeout(() => failed(t, 'slow'), HURRY); }
    if (trying.length) return;
    say({ what: 'settled', id: run.id, up: live().map((t) => t.cam.id) });
    if (run.over) idle();
  }
  function lay() {
    const n = wall.childElementCount;
    wall.style.setProperty('--across', n > 1 ? 2 : 1);
    if (n < 2) wall.classList.remove('one');
    const ups = live();
    $('title').textContent = document.title = run?.tiles.length === 1 && run.tiles[0].cam ? run.tiles[0].cam.name : 'Live around the world';
    $('others').hidden = !ups.length;
  }
  /** The search is over: only the cameras that play stay, now and when one goes off later. */
  function idle() {
    $('finding').hidden = true;
    if (run) run.over = true;
    if (!run || !live().length) return;
    for (const t of run.tiles.filter((x) => x.state === 'empty')) t.box.remove();
    run.tiles = run.tiles.filter((t) => t.state !== 'empty');
    if (wall.classList.contains('one') && !wall.querySelector('.big')) enlarge(run.tiles[0], false); // the big one is gone
    lay();
  }

  function show({ id, want, player, cams }) {
    for (const t of run?.tiles ?? []) { clearTimeout(t.late); clearTimeout(t.hurry); }
    wall.replaceChildren(); wall.classList.remove('one');
    run = { id, player, queue: [...cams], tiles: Array.from({ length: want }, tile) };
    for (const t of run.tiles) { wall.append(t.box); next(t); }
    lay(); settle();
  }
  function more({ id, cams }) {
    if (run?.id !== id) return;
    run.over = false;
    run.queue.push(...cams);
    for (const t of run.tiles) if (t.state === 'empty') next(t);
    lay(); settle();
  }
  function open({ finding }) { $('finding').textContent = finding ? `Looking for ${finding}…` : 'Looking for cameras…'; $('finding').hidden = false; $('others').hidden = true; }
  window.__cams = (m) => ({ open, show, more, idle })[m.do]?.(m);

  addEventListener('message', (e) => {
    const t = run?.tiles.find((x) => x.frame && x.frame.contentWindow === e.source);
    if (!t || e.origin !== new URL(run.player).origin || e.data?.cam !== t.cam.id) return;
    if (e.data.state !== 'playing') return ['recording', 'blocked', 'net'].includes(e.data.state) ? failed(t, e.data.state) : undefined;
    if (t.state !== 'trying') return;
    clearTimeout(t.late); clearTimeout(t.hurry); t.hurry = null; t.state = 'live'; t.box.classList.remove('wait');
    say({ what: 'cam', id: run.id, cam: t.cam.id, ok: true });
    lay(); settle();
  });

  const close = () => say({ what: 'closed' });
  $('close').addEventListener('click', close);
  $('others').addEventListener('click', () => say({ what: 'others' }));
  $('full').addEventListener('click', () => say({ what: 'full' }));
  $('head').addEventListener('mousedown', (e) => { if (e.button === 0 && e.detail < 2 && !e.target.closest('button')) window.__TAURI__?.core.invoke('drag_window').catch(() => {}); });
  $('head').addEventListener('dblclick', (e) => { if (!e.target.closest('button')) say({ what: 'full' }); });
  addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; const b = run?.tiles.find((t) => t.box.classList.contains('big')); if (b) enlarge(b, false); else close(); });
  setInterval(clocks, 10_000);
  say({ what: 'ready' });
})();
